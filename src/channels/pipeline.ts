import { randomUUID } from 'node:crypto';
import { query, transaction } from '../db.js';
import { providerAgent, mockAgent, guestQuestions, inferDates } from '../services/agent.js';
import { MetaAdapter } from './meta.js';
import { ZaloAdapter } from './zalo.js';
import { WebAdapter } from './web.js';
import { broadcast } from './events.js';
import {
  extractProfile,
  mergeProfile,
  getProfile,
  missingProfile,
  ensureProfile,
  guestLanguage,
  isoDate,
  agreementToken,
  findPhone,
  normalizeDiningTime,
} from '../services/profile.js';
import { legalAgreement } from '../templates/legal.js';
import { refreshSummary } from '../services/summary.js';
import { findMedia } from '../services/media.js';
import { extractFromChat } from '../services/extract.js';
import { loadHistory, roomTypes } from '../services/reception.js';
import type { ChannelAccount, ChannelAdapter, ChannelName, NormalizedInbound } from './types.js';

const adapters: Record<ChannelName, ChannelAdapter> = {
  messenger: new MetaAdapter('messenger'),
  instagram: new MetaAdapter('instagram'),
  zalo: new ZaloAdapter(),
  web: new WebAdapter(),
  telegram: new WebAdapter('telegram'),
};
export const STAFF_PAUSE_MINUTES = 10;
export const AI_STANDBY_DELAY_MS = Math.max(0, Number(process.env.AI_STANDBY_DELAY_MS ?? 10_000));
const pendingAiReplies = new Map<string, { timer: NodeJS.Timeout; token: symbol; guestMessageId: number }>();

export function cancelPendingAiReply(conversationId: string) {
  const existing = pendingAiReplies.get(conversationId);
  if (existing) {
    clearTimeout(existing.timer);
    pendingAiReplies.delete(conversationId);
  }
}

export function cancelAllPendingAiReplies() {
  for (const entry of pendingAiReplies.values()) {
    clearTimeout(entry.timer);
  }
  pendingAiReplies.clear();
}

export function adapterFor(channel: ChannelName) {
  return adapters[channel];
}

export async function processInbound(event: NormalizedInbound) {
  const conversation = await transaction(async (run) => {
    const c = await run<any>(
      `insert into public.conversations(property_id,channel,channel_account_id,external_user_id,guest_display_name,guest_avatar_url,last_message_preview,last_message_at)
       values($1,$2,$3,$4,$5,$6,$7,coalesce($8,now()))
       on conflict(property_id,channel,external_user_id) do nothing
       returning id,property_id,channel,channel_account_id,external_user_id,mode,guest_display_name,guest_avatar_url,unread_count`,
      [event.propertyId, event.channel, event.channelAccountId, event.externalUserId, event.senderName, event.avatarUrl, event.text.slice(0, 500), event.createdAt ?? null]
    );
    const conv =
      c.rows[0] ??
      (
        await run<any>(
          `select id,property_id,channel,channel_account_id,external_user_id,mode,guest_display_name,guest_avatar_url,unread_count from public.conversations where property_id=$1 and channel=$2 and external_user_id=$3`,
          [event.propertyId, event.channel, event.externalUserId]
        )
      ).rows[0];
    const inserted = await run<any>(
      `insert into public.messages(conversation_id,role,content,direction,external_message_id,delivery_status,attachments,sender_name,reply_to_message_id,created_at)
       values($1,'guest',$2,'in',$3,'delivered',$4::jsonb,$5,null,coalesce($6,now())) on conflict do nothing returning id,conversation_id,role,content,direction,external_message_id,delivery_status,attachments,sender_name,created_at`,
      [conv.id, event.text, event.externalMessageId, JSON.stringify(event.attachments || []), event.senderName, event.createdAt ?? null]
    );
    if (!inserted.rows[0]) return { conversation: conv, message: null, duplicate: true };
    const update = await run<any>(
      `update public.conversations set unread_count=unread_count+1,last_message_preview=$2,last_message_at=coalesce($3,now()),channel_account_id=coalesce($4,channel_account_id),guest_display_name=coalesce($5,guest_display_name),guest_avatar_url=coalesce($6,guest_avatar_url) where id=$1 returning id,property_id,channel,channel_account_id,external_user_id,mode,guest_display_name,guest_avatar_url,unread_count,last_message_preview,last_message_at`,
      [conv.id, event.text.slice(0, 500), event.createdAt ?? null, event.channelAccountId, event.senderName, event.avatarUrl]
    );
    return { conversation: update.rows[0], message: inserted.rows[0], duplicate: false };
  });

  if (conversation.duplicate) return { ...conversation, aiReply: null, action: { type: 'NONE' } };
  broadcast('message.created', conversation.message);
  broadcast('conversation.updated', conversation.conversation);
  if (conversation.conversation.mode === 'human' || !['ai', 'review'].includes(conversation.conversation.mode)) {
    cancelPendingAiReply(conversation.conversation.id);
    return { ...conversation, aiReply: null, action: { type: 'NONE' } };
  }
  if (!event.text.trim() && !(event.attachments || []).length) {
    return { ...conversation, aiReply: null, action: { type: 'NONE' } };
  }

  await ensureProfile(conversation.conversation.id, event.propertyId);
  const extracted = extractProfile(event.text);
  void extracted;

  const jobParams = {
    conversationId: conversation.conversation.id,
    propertyId: event.propertyId,
    guestMessageId: Number(conversation.message.id),
    fallbackText: event.text,
    imageConsentMissing: false,
  };

  if (AI_STANDBY_DELAY_MS <= 0) {
    const res = await executeStandbyAiReply(jobParams);
    if (!res) return { ...conversation, aiReply: null, action: { type: 'NONE' } };
    return { ...conversation, ...res };
  }

  scheduleStandbyAiReply(jobParams);
  return { ...conversation, aiReply: null, action: { type: 'NONE' } };
}

function scheduleStandbyAiReply(params: {
  conversationId: string;
  propertyId: string;
  guestMessageId: number;
  fallbackText: string;
  imageConsentMissing: boolean;
}) {
  cancelPendingAiReply(params.conversationId);
  const token = Symbol('ai-standby');
  const timer = setTimeout(() => {
    void executeStandbyAiReply({ ...params, token }).catch((err) => {
      console.error('Standby AI reply failed', err);
    });
  }, AI_STANDBY_DELAY_MS);
  timer.unref?.();
  pendingAiReplies.set(params.conversationId, { timer, token, guestMessageId: params.guestMessageId });
}

async function executeStandbyAiReply(params: {
  conversationId: string;
  propertyId: string;
  guestMessageId: number;
  fallbackText: string;
  imageConsentMissing: boolean;
  token?: symbol;
}) {
  if (params.token) {
    const active = pendingAiReplies.get(params.conversationId);
    if (!active || active.token !== params.token) return null;
    pendingAiReplies.delete(params.conversationId);
  }

  const freshConv = (await query<any>('select * from public.conversations where id=$1', [params.conversationId])).rows[0];
  if (!freshConv || !['ai', 'review'].includes(freshConv.mode)) return null;

  const newer = (
    await query<any>('select id,role,delivery_status from public.messages where conversation_id=$1 and id>$2 order by id asc', [
      params.conversationId,
      params.guestMessageId,
    ])
  ).rows;
  if (newer.some((m: any) => m.role === 'guest' || m.role === 'staff' || (m.role === 'ai' && m.delivery_status !== 'failed'))) {
    return null;
  }

  const lastOutboundId =
    (
      await query<any>(
        "select coalesce(max(id), 0) as max_id from public.messages where conversation_id=$1 and role in ('ai','staff') and delivery_status is distinct from 'draft'",
        [params.conversationId]
      )
    ).rows[0]?.max_id || 0;
  const pendingGuestRows = (
    await query<any>("select content from public.messages where conversation_id=$1 and role='guest' and id>$2 order by id asc", [
      params.conversationId,
      Number(lastOutboundId),
    ])
  ).rows;
  const promptText =
    pendingGuestRows
      .map((r: any) => String(r.content || '').trim())
      .filter(Boolean)
      .join('\n') || params.fallbackText;

  const property = (await query<any>('select * from public.properties where id=$1', [params.propertyId])).rows[0];
  if (!property) return null;

  try {
    property.services = (await query<any>('select name,price,unit from public.services where property_id=$1 and is_active', [property.id])).rows;
    const context: any = {
      property,
      services: property.services,
      conversation_id: params.conversationId,
      actionFromTools: null,
      createPaymentLink: async (id: string) => {
        const { createPaymentLink } = await import('../services/payments.js');
        return createPaymentLink(property.id, id);
      },
    };
    const hasProviderKey = Boolean(process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY);
    let result: any;
    if (hasProviderKey) {
      try {
        result = await providerAgent(promptText, context);
      } catch (providerErr: any) {
        console.warn('LLM provider failed, falling back to local reception agent:', providerErr?.message || providerErr);
        context.actionFromTools = null;
        result = await mockAgent(promptText, context);
      }
    } else {
      result = await mockAgent(promptText, context);
    }
    if (!String(result?.content || '').trim()) {
      context.actionFromTools = null;
      result = await mockAgent(promptText, context);
    }
    const action = result.action || context.actionFromTools || { type: 'NONE' };
    let replyText = result.content;
    const profile = await knownProfile(params.conversationId);
    const intent =
      !(result as any).handled && Boolean((await query<any>('select 1 from public.reservations where conversation_id=$1 limit 1', [params.conversationId])).rows[0]);
    if (intent) {
      const missing = missingProfile(profile);
      const lang = await guestLanguage(params.conversationId);
      const questions: any = {
        full_name: guestQuestions[lang].full_name,
        phone: guestQuestions[lang].phone,
      };
      if (missing.length && questions[missing[0]]) replyText = (replyText + '\n\n' + questions[missing[0]]).trim();
    }

    const latestConv = (await query<any>('select * from public.conversations where id=$1', [params.conversationId])).rows[0];
    if (!latestConv || (latestConv.mode === 'human' && action?.type !== 'HANDOFF')) return null;
    const raced = (
      await query<any>(
        "select 1 from public.messages where conversation_id=$1 and id>$2 and (role in ('staff','guest') or (role='ai' and delivery_status is distinct from 'failed')) limit 1",
        [params.conversationId, params.guestMessageId]
      )
    ).rows[0];
    if (raced) return null;

    await advanceGuestJourney(latestConv, property);
    const outboundAttachments =
      latestConv.channel === 'web' && action?.type === 'DISPLAY_ROOM_CARDS' && Array.isArray(action.data) && action.data.length
        ? [{ type: 'room_cards', data: action.data }]
        : [];
    const outbound = await sendOutbound(latestConv, replyText, 'ai', params.guestMessageId, outboundAttachments);
    if (outbound.delivery_status === 'draft') return { aiReply: null, draft: outbound, action: { type: 'NONE' } };
    return { aiReply: outbound, action };
  } catch (error: any) {
    console.error('Inbox AI reply failed', error);
    return { aiReply: null, action: { type: 'NONE' }, error: error.message };
  }
}

export async function deliverDeposit(conversation: any, deposit: any, role: 'ai' | 'staff' = 'staff') {
  void role;
  cancelPendingAiReply(conversation.id);
  const claimed = await query<any>(
    "update public.payments set deposit_sending_at=now() where id=$1 and (deposit_sending_at is null or deposit_sending_at<now()-interval '1 minute') returning id",
    [deposit.deposit_id]
  );
  if (!claimed.rows[0]) throw Object.assign(new Error('Deposit already sent or sending'), { statusCode: 409 });
  try {
    const lang = await guestLanguage(conversation.id);
    const text = (lang === 'en' ? guestQuestions.en.deposit : guestQuestions.vi.deposit)
      .replace('{{deposit_amount}}', Number(deposit.amount).toLocaleString('vi-VN') + ' VND')
      .replace('{{payment_description}}', deposit.description);
    let message: any;
    const imageMeta = deposit.image_url ? await findMedia(String(deposit.image_url).split('/').at(-1) || '') : null;
    const imageAttachment = imageMeta
      ? { type: 'image', url: deposit.image_url, name: imageMeta.original_filename, mime: imageMeta.mime, size: Number(imageMeta.byte_size) }
      : null;

    if (conversation.channel === 'web') {
      const paymentAttachments = [
        {
          type: 'payment',
          action: 'DISPLAY_PAYMENT',
          qr_data_url: deposit.qr_data_url,
          checkout_url: deposit.checkout_url || null,
          image_url: deposit.image_url || null,
          amount: deposit.amount,
          description: deposit.description,
          bank: deposit.bank,
        },
      ];
      const saved = await query<any>(
        `insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,sender_name) values($1,$2,$3,'out','sent',$4::jsonb,$5) returning id,conversation_id,role,content,direction,delivery_status,attachments,sender_name,created_at`,
        [conversation.id, 'staff', text, JSON.stringify(paymentAttachments), 'Lễ tân']
      );
      message = saved.rows[0];
      await query('update public.conversations set last_message_preview=$2,last_message_at=now() where id=$1', [conversation.id, text.slice(0, 500)]);
      broadcast('message.created', message);
      if (imageAttachment) {
        const image = (
          await query<any>(
            `insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,sender_name) values($1,'staff','Thẻ QR đặt cọc','out','sent',$2::jsonb,'Lễ tân') returning *`,
            [conversation.id, JSON.stringify([imageAttachment])]
          )
        ).rows[0];
        broadcast('message.created', image);
      }
    } else {
      const fullText =
        text +
        ' ' +
        (deposit.bank?.name || '') +
        ' ' +
        (deposit.bank?.account || '') +
        ' ' +
        (deposit.bank?.holder || '') +
        (deposit.checkout_url ? ' ' + deposit.checkout_url : '');
      message = await sendOutbound(conversation, fullText, 'staff', null);
      if (message.delivery_status === 'failed') throw Object.assign(new Error(message.error || 'Could not send deposit'), { statusCode: 502 });
      if (imageAttachment) {
        const account = conversation.channel_account_id
          ? (
              await query<any>(
                "select id,property_id,channel,external_account_id,display_name,access_token,app_secret,verify_token,status from public.channel_accounts where id=$1 and status='active'",
                [conversation.channel_account_id]
              )
            ).rows[0]
          : undefined;
        const adapter = adapters[conversation.channel as ChannelName] as any;
        const base = process.env.PUBLIC_BASE_URL || 'http://localhost:3000';
        const absolute = imageAttachment.url.startsWith('http') ? imageAttachment.url : base + imageAttachment.url;
        let sent: any = { status: 'failed', error: 'Adapter cannot send files' };
        if (typeof adapter?.sendAttachment === 'function') {
          sent = await adapter.sendAttachment({ ...conversation, channel_account: account }, { url: absolute, name: imageAttachment.name, mime: imageAttachment.mime });
        } else if (typeof adapter?.sendImage === 'function' && imageAttachment.mime.startsWith('image/')) {
          sent = await adapter.sendImage({ ...conversation, channel_account: account }, absolute);
        }
        if (sent.status === 'sent') {
          const image = (
            await query<any>(
              `insert into public.messages(conversation_id,role,content,direction,delivery_status,external_message_id,attachments,sender_name) values($1,'staff','Thẻ QR đặt cọc','out','sent',$2,$3::jsonb,'Lễ tân') returning *`,
              [conversation.id, sent.externalMessageId ?? null, JSON.stringify([imageAttachment])]
            )
          ).rows[0];
          broadcast('message.created', image);
        }
      }
    }

    const sentAt = (
      await query<any>('update public.payments set deposit_sent_at=now(),deposit_sending_at=null where id=$1 returning deposit_sent_at', [deposit.deposit_id])
    ).rows[0].deposit_sent_at;
    broadcast('deposit.sent', { conversation_id: conversation.id, deposit_id: deposit.deposit_id, sent_at: sentAt, image_url: deposit.image_url || null });
    return { message, sent_at: sentAt, action: conversation.channel === 'web' ? { type: 'DISPLAY_PAYMENT', data: deposit } : undefined };
  } catch (error) {
    await query('update public.payments set deposit_sending_at=null where id=$1 and deposit_sent_at is null', [deposit.deposit_id]);
    throw error;
  }
}

export async function advanceGuestJourney(conversation: any, property?: any) {
  const profile = await getProfile(conversation.id);
  if (!profile || missingProfile(profile).length) return { ready: false };
  const reservation = (await query<any>('select * from public.reservations where conversation_id=$1 order by created_at desc limit 1', [conversation.id])).rows[0];
  if (!reservation) return { ready: false };
  property = property || (await query<any>('select * from public.properties where id=$1', [conversation.property_id])).rows[0];
  let agreement = (await query<any>('select * from public.agreements where conversation_id=$1 order by created_at desc limit 1', [conversation.id])).rows[0];
  if (!agreement) {
    const room = (
      await query<any>(
        'select rt.name from public.reservation_rooms rr join public.rooms rm on rm.id=rr.room_id join public.room_types rt on rt.id=rm.room_type_id where rr.reservation_id=$1 limit 1',
        [reservation.id]
      )
    ).rows[0];
    const pct = Number(property.deposit_pct || 30);
    const depositAmountVal = Math.ceil((Number(reservation.total) * pct) / 100 / 1000) * 1000;
    const snapshot = {
      ...profile,
      property_name: property.name,
      property_address: property.address,
      booking_code: reservation.code,
      check_in: isoDate(reservation.check_in),
      check_out: isoDate(reservation.check_out),
      dining_time: reservation.dining_time || profile.dining_time || '19:00',
      special_requests: reservation.special_requests || profile.special_requests || '',
      check_in_time: property.check_in_time,
      check_out_time: property.check_out_time,
      room_name: room?.name || '',
      adults: reservation.adults,
      children: reservation.children,
      total: reservation.total,
      deposit_pct: pct,
      deposit_amount: depositAmountVal,
      balance_amount: Number(reservation.total) - depositAmountVal,
      currency: property.currency,
    };
    const token = agreementToken();
    const rendered = await legalAgreement(snapshot, token);
    if (rendered) {
      agreement = (
        await query<any>(
          "insert into public.agreements(property_id,conversation_id,reservation_id,token,status,snapshot,html,html_sha256) values($1,$2,$3,$4,'sent',$5,$6,$7) returning *",
          [property.id, conversation.id, reservation.id, token, JSON.stringify(snapshot), rendered.html, rendered.html_sha256]
        )
      ).rows[0];
      const link = `${process.env.PUBLIC_BASE_URL || 'http://localhost:3000'}/a/${token}`;
      const lang = await guestLanguage(conversation.id);
      const msg = (lang === 'en' ? guestQuestions.en.agreement : guestQuestions.vi.agreement).replace('{{agreement_link}}', link);
      await sendOutbound(conversation, msg, 'ai', null);
      broadcast('agreement.updated', {
        conversation_id: conversation.id,
        id: agreement.id,
        status: 'sent',
        public_url: '/a/' + token,
        accepted_at: null,
      });
    }
  }
  return { ready: true, agreement_id: agreement?.id || null };
}

export async function sendStaffAttachment(conversation: any, media: any, caption: string) {
  cancelPendingAiReply(conversation.id);
  await query("update public.conversations set mode='ai' where id=$1 and mode='human'", [conversation.id]);
  const account = conversation.channel_account_id
    ? (
        await query<any>(
          "select id,property_id,channel,external_account_id,display_name,access_token,app_secret,verify_token,status from public.channel_accounts where id=$1 and status='active'",
          [conversation.channel_account_id]
        )
      ).rows[0]
    : undefined;
  const type = media.mime.startsWith('image/') ? 'image' : 'file';
  const attachment = { type, url: media.url, name: media.name, mime: media.mime, size: media.size };
  let deliveryStatus: 'sent' | 'failed' = 'sent';
  let externalId: string | null = null;
  let error: string | null = null;
  if (conversation.channel !== 'web') {
    const base = process.env.PUBLIC_BASE_URL || 'http://localhost:3000';
    const url = base + media.url;
    const adapter = adapters[conversation.channel as ChannelName] as any;
    if (!adapter) {
      deliveryStatus = 'failed';
      error = 'Unsupported channel adapter';
    } else if (account?.access_token && !process.env.PUBLIC_BASE_URL) {
      deliveryStatus = 'failed';
      error = 'PUBLIC_BASE_URL is required to send channel attachments';
    } else if (typeof adapter?.sendAttachment === 'function') {
      const result = await adapter.sendAttachment({ ...conversation, channel_account: account }, { ...attachment, url, caption });
      deliveryStatus = result.status;
      externalId = result.externalMessageId || null;
      error = result.error || null;
      if (deliveryStatus === 'failed') {
        const fallback = await adapter.send({ ...conversation, channel_account: account }, [caption, url].filter(Boolean).join(' '));
        if (fallback.status === 'sent') {
          deliveryStatus = 'sent';
          externalId = fallback.externalMessageId || null;
          error = null;
        }
      }
    } else {
      const result = await adapter.send({ ...conversation, channel_account: account }, [caption, url].filter(Boolean).join(' '));
      deliveryStatus = result.status;
      externalId = result.externalMessageId || null;
      error = result.error || null;
    }
  }
  const saved = (
    await query<any>(
      `insert into public.messages(conversation_id,role,content,direction,delivery_status,external_message_id,error,attachments,sender_name) values($1,'staff',$2,'out',$3,$4,$5,$6::jsonb,'Lễ tân') returning id,conversation_id,role,content,direction,delivery_status,external_message_id,error,attachments,sender_name,created_at`,
      [conversation.id, caption, deliveryStatus, externalId, error, JSON.stringify([attachment])]
    )
  ).rows[0];
  const updated = (
    await query<any>(
      'update public.conversations set last_message_preview=$2,last_message_at=now() where id=$1 returning id,property_id,channel,mode,unread_count,last_message_preview,last_message_at',
      [conversation.id, (caption || media.name).slice(0, 500)]
    )
  ).rows[0];
  broadcast('message.created', saved);
  broadcast('conversation.updated', updated);
  return saved;
}

export async function sendOutbound(
  conversation: any,
  text: string,
  role: 'ai' | 'staff',
  replyToMessageId: number | null,
  extraAttachments: any[] = []
) {
  if (role === 'staff') {
    cancelPendingAiReply(conversation.id);
  }
  if (role === 'ai' && conversation.mode === 'review') {
    const draft = (
      await query<any>(
        `insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,reply_to_message_id) values($1,'ai',$2,'out','draft',$3::jsonb,$4) returning id,conversation_id,role,content,direction,delivery_status,attachments,created_at`,
        [conversation.id, text, JSON.stringify(extraAttachments || []), replyToMessageId]
      )
    ).rows[0];
    const updated = await query<any>(
      'update public.conversations set last_message_preview=$2,last_message_at=now() where id=$1 returning id,property_id,channel,mode,unread_count,last_message_preview,last_message_at',
      [conversation.id, text.slice(0, 500)]
    );
    broadcast('message.created', draft);
    broadcast('conversation.updated', updated.rows[0]);
    return draft;
  }
  const queued = await query<any>(
    `insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,sender_name,reply_to_message_id)
     values($1,$2,$3,'out','queued',$4::jsonb,$5,$6) returning id,conversation_id,role,content,direction,external_message_id,delivery_status,attachments,sender_name,reply_to_message_id,created_at`,
    [conversation.id, role, text, JSON.stringify(extraAttachments || []), role === 'staff' ? 'Lễ tân' : null, replyToMessageId]
  );
  const account = conversation.channel_account_id
    ? ((
        await query<any>(
          "select id,property_id,channel,external_account_id,display_name,access_token,app_secret,verify_token,status from public.channel_accounts where id=$1 and status='active'",
          [conversation.channel_account_id]
        )
      ).rows[0] as ChannelAccount | undefined)
    : undefined;
  const adapter = adapters[conversation.channel as ChannelName];
  const result = adapter
    ? await adapter.send({ ...conversation, channel_account: account }, text)
    : { status: 'failed' as const, externalMessageId: null, error: 'Unsupported channel adapter' };
  const saved = await query<any>(
    `update public.messages set external_message_id=$2,delivery_status=$3,error=$4 where id=$1 returning id,conversation_id,role,content,direction,external_message_id,delivery_status,error,attachments,sender_name,reply_to_message_id,created_at`,
    [queued.rows[0].id, result.externalMessageId ?? null, result.status, result.error ?? null]
  );
  const preview = String(text).slice(0, 500);
  const updated = await query<any>(
    `update public.conversations set last_message_preview=$2,last_message_at=now() where id=$1 returning id,property_id,channel,mode,unread_count,last_message_preview,last_message_at`,
    [conversation.id, preview]
  );
  broadcast('message.created', saved.rows[0]);
  broadcast('message.updated', saved.rows[0]);
  broadcast('conversation.updated', updated.rows[0]);
  return saved.rows[0];
}

export async function processChannelWebhook(adapter: ChannelAdapter, req: any, accounts: ChannelAccount[]) {
  const outputs = [];
  for (const account of accounts) {
    if (!(await adapter.verify(req, account))) throw new Error('Invalid channel webhook signature');
    for (const event of adapter.parseWebhook(req, account)) outputs.push(await processInbound(event));
  }
  return outputs;
}

export function mockInbound(propertyId: string, event: Partial<NormalizedInbound> & Pick<NormalizedInbound, 'channel' | 'externalUserId' | 'text'>) {
  return processInbound({
    propertyId,
    channel: event.channel,
    channelAccountId: event.channelAccountId ?? null,
    externalUserId: event.externalUserId,
    text: event.text,
    externalMessageId: event.externalMessageId ?? `dev-${randomUUID()}`,
    senderName: event.senderName ?? 'Khách demo',
    avatarUrl: event.avatarUrl ?? null,
    attachments: event.attachments ?? [],
    replyToExternalId: event.replyToExternalId ?? null,
    createdAt: new Date(),
  });
}

export async function knownProfile(conversationId: string) {
  const saved: any = (await getProfile(conversationId)) || {};
  const property = (await query<any>('select property_id from public.conversations where id=$1', [conversationId])).rows[0];
  const found: any = await chatFacts(conversationId, property?.property_id);
  const out: any = { ...saved };
  for (const k of ['full_name', 'phone', 'dining_time', 'special_requests']) if (!out[k] && found[k]) out[k] = found[k];
  return out;
}

async function chatFacts(conversationId: string, propertyId?: string) {
  const history = await loadHistory(conversationId);
  const rooms = propertyId ? await roomTypes(propertyId) : [];
  const facts: any = extractFromChat(history, rooms, inferDates);
  const missing = ['full_name', 'phone', 'check_in_date', 'dining_time', 'special_requests', 'adults', 'room_type_id'].filter((k) => !facts[k]);
  if (missing.length && process.env.OPENAI_API_KEY) Object.assign(facts, await modelFacts(history, rooms, missing, facts));
  return facts;
}

async function modelFacts(history: any[], rooms: any[], missing: string[], known: any) {
  const transcript = history
    .filter((t) => t.role !== 'tool')
    .slice(-40)
    .map((t) => `${t.role === 'guest' ? 'Thực khách' : 'Lễ tân'}: ${String(t.content).slice(0, 500)}`)
    .join('\n');
  const today = new Date().toISOString().slice(0, 10);
  try {
    const r = await fetch((process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1') + '/chat/completions', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.SUMMARY_MODEL || 'gpt-4o-mini',
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `Trích thông tin đặt bàn nhà hàng F&B từ đoạn chat. Hôm nay ${today}. Chỉ trả JSON với các khoá: ${missing.join(', ')}. full_name: tên thực khách tự nói; phone; check_in_date: ngày dùng bữa YYYY-MM-DD; dining_time: khung giờ dùng bữa HH:MM; special_requests: ghi chú sinh nhật, ăn chay, dị ứng, ghế trẻ em; adults: số khách (1-30); room_type_id: một trong ${JSON.stringify(rooms.map((x) => ({ id: x.room_type_id, name: x.name })))} mà khách đã chọn. Không chắc chắn thì để null, không đoán. Đã biết: ${JSON.stringify(known)}.`,
          },
          { role: 'user', content: transcript },
        ],
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) return {};
    const p = JSON.parse(((await r.json()) as any).choices?.[0]?.message?.content || '{}');
    const out: any = {};
    if (missing.includes('full_name') && typeof p.full_name === 'string' && /^[\p{L}\s'.-]{2,60}$/u.test(p.full_name.trim())) out.full_name = p.full_name.trim();
    if (missing.includes('phone') && p.phone) {
      const ph = findPhone(String(p.phone));
      if (ph) out.phone = ph;
    }
    if (missing.includes('check_in_date') && /^\d{4}-\d{2}-\d{2}$/.test(String(p.check_in_date || '')) && String(p.check_in_date) >= today) {
      out.check_in_date = p.check_in_date;
    }
    if (missing.includes('dining_time') && p.dining_time) {
      const tm = normalizeDiningTime(p.dining_time);
      if (tm) out.dining_time = tm;
    }
    if (missing.includes('special_requests') && typeof p.special_requests === 'string' && p.special_requests.trim()) {
      out.special_requests = p.special_requests.trim().slice(0, 300);
    }
    if (missing.includes('adults') && Number.isInteger(p.adults) && p.adults >= 1 && p.adults <= 30) out.adults = p.adults;
    if (missing.includes('room_type_id') && rooms.some((x) => x.room_type_id === p.room_type_id)) out.room_type_id = p.room_type_id;
    return out;
  } catch {
    return {};
  }
}

export async function integrateConversation(conversationId: string, propertyId: string) {
  await ensureProfile(conversationId, propertyId);
  const found: any = await chatFacts(conversationId, propertyId);
  if (Object.keys(found).length) await mergeProfile(conversationId, propertyId, found, 'ai');
  return refreshSummary(conversationId);
}
