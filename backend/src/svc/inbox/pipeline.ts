// Inbox-service: đường đi của 1 tin nhắn. Tin đến (mọi kênh) → lưu → AI trả lời (trừ khi nhân viên đang trả lời)
// → gửi lại kênh. Cũng gồm: nhân viên gửi tin / tệp, "Tích hợp" (AI đọc chat, điền hồ sơ khách + giỏ món), AI học từ nhân viên.
import { randomUUID } from 'node:crypto';
import { query, transaction } from '../../db.js';
import { providerAgent, mockAgent, flagStaff, fixStatusClaims, fixMenuPrices } from '../ai/index.js';
import { MetaAdapter } from '../channel/index.js';
import { ZaloAdapter } from '../channel/index.js';
import { WebAdapter, activeAccount } from '../channel/index.js';
import { broadcast } from '../../shared/events.js';
import { mergeProfile, ensureProfile, guestLanguage, appendNotes } from '../customer/index.js';
import { refreshSummary } from './summary.js';
import { transcribePending } from './transcribe.js';
import { extractFromChat, COUNTRY_CODES, fold, expandShort, dietNotes } from '../ai/index.js';
import {
  loadHistory,
  ownerTopicOf,
  recordOpenQuestion,
  latestOpenQuestion,
  learnOwnerAnswer,
} from '../ai/index.js';
import { inferDates, aiSection } from '../ai/index.js';
import { getMenu, getProperty } from '../shop/index.js';
import { orderDraftFromText, qrSentFor, lastOrderAt, type OrderDraft } from '../order/index.js';
import { findPhone } from '../customer/index.js';
import { detectGuestLanguage } from '../customer/index.js';
import { translateMessageInBackground } from './translation.js';
import type { ChannelAccount, ChannelAdapter, ChannelName, NormalizedInbound } from '../channel/index.js';

const adapters: Record<ChannelName, ChannelAdapter> = {
  messenger: new MetaAdapter('messenger'),
  instagram: new MetaAdapter('instagram'),
  zalo: new ZaloAdapter(),
  web: new WebAdapter(),
  telegram: new WebAdapter('telegram'),
};
export const STAFF_PAUSE_MINUTES = 10;

// Gửi cảm xúc của quán sang kênh của khách (Messenger / Instagram / Zalo). Trả về lỗi (chữ) hoặc null khi đã gửi.
export async function reactOnChannel(
  conversationId: string,
  externalMessageId: string,
  emoji: string | null,
) {
  const c = (
    await query<any>(
      'select id,channel,channel_account_id,external_user_id from svc_inbox.conversations where id=$1',
      [conversationId],
    )
  ).rows[0];
  const adapter = c && adapters[c.channel as ChannelName];
  if (!adapter?.react) return 'Kênh này chưa hỗ trợ thả cảm xúc.';
  const account = await activeAccount(c.channel_account_id);
  const result = await adapter.react({ ...c, channel_account: account }, externalMessageId, emoji);
  return result.ok ? null : result.error || 'Không gửi được cảm xúc sang kênh.';
}

// AI hứa "để em hỏi lại quán" / "nhân viên sẽ liên hệ" mà quên gọi công cụ báo nhân viên → tự gắn cờ, để lời hứa với khách luôn có người lo.
// Khách nói dị ứng / khiếu nại cũng luôn gắn cờ.
export function staffFlagFor(guest: string, reply: string): 'unknown' | 'care' | null {
  const g = expandShort(guest),
    r = fold(reply);
  if (
    /di ung|khieu nai|ngo doc|dau bung|tieu chay|hoan tien|that vong|\b(te|do|chan) (qua|that|lam|vay)\b|nguoi ngat|\bthiu\b|allerg|complain|refund|food poison|terrible|awful/.test(
      g,
    )
  )
    return 'care';
  if (
    /(hoi|kiem tra|xac nhan) lai (voi |thong tin |giup )*(quan|nhan vien|bep|chu quan|quan ly)|(hoi|kiem tra) (quan|bep|nhan vien) |check(ing)? (this |that |it )?with (the |our )?(shop|staff|kitchen|owner|team|restaurant)/.test(
      r + ' ',
    )
  )
    return 'unknown';
  if (
    /(bao|chuyen|nho|nhan)[^.!?]{0,40}(nhan vien|quan ly)|(nhan vien|quan ly|quan) (quan )?(se|ho tro|lien he)|(staff|manager|team) (will|shortly)/.test(
      r,
    )
  )
    return 'care';
  return null;
}
async function keepPromise(propertyId: string, conversationId: string, guest: string, reply: string) {
  const kind = staffFlagFor(guest, reply);
  if (!kind) return;
  if (
    (
      await query<any>('select 1 from svc_inbox.conversations where id=$1 and needs_staff_at is not null', [
        conversationId,
      ])
    ).rows[0]
  )
    return; // đã có cờ
  if (kind === 'unknown') await recordOpenQuestion(propertyId, conversationId, guest, ownerTopicOf(guest));
  await flagStaff(
    conversationId,
    (kind === 'unknown' ? 'AI chưa trả lời được: ' : 'Khách cần nhân viên: ') + guest.slice(0, 120),
  );
}

export async function processInbound(event: NormalizedInbound) {
  const conversation = await transaction(async (run) => {
    const c = await run<any>(
      `insert into svc_inbox.conversations(property_id,channel,channel_account_id,external_user_id,guest_display_name,guest_avatar_url,last_message_preview,last_message_at)
    values($1,$2,$3,$4,$5,$6,$7,coalesce($8,now()))
    on conflict(property_id,channel,external_user_id) do nothing
    returning id,property_id,channel,channel_account_id,external_user_id,mode,guest_display_name,guest_avatar_url,unread_count`,
      [
        event.propertyId,
        event.channel,
        event.channelAccountId,
        event.externalUserId,
        event.senderName,
        event.avatarUrl,
        event.text.slice(0, 500),
        event.createdAt ?? null,
      ],
    );
    const conv =
      c.rows[0] ??
      (
        await run<any>(
          `select id,property_id,channel,channel_account_id,external_user_id,mode,guest_display_name,guest_avatar_url,unread_count from svc_inbox.conversations where property_id=$1 and channel=$2 and external_user_id=$3`,
          [event.propertyId, event.channel, event.externalUserId],
        )
      ).rows[0];
    const inserted = await run<any>(
      `insert into svc_inbox.messages(conversation_id,role,content,direction,external_message_id,delivery_status,attachments,sender_name,reply_to_message_id,created_at)
    values($1,'guest',$2,'in',$3,'delivered',$4::jsonb,$5,null,coalesce($6,now())) on conflict do nothing returning id,conversation_id,role,content,direction,external_message_id,delivery_status,attachments,sender_name,created_at`,
      [
        conv.id,
        event.text,
        event.externalMessageId,
        JSON.stringify(event.attachments || []),
        event.senderName,
        event.createdAt ?? null,
      ],
    );
    if (!inserted.rows[0]) return { conversation: conv, message: null, duplicate: true };
    const update = await run<any>(
      `update svc_inbox.conversations set unread_count=unread_count+1,last_message_preview=$2,last_message_at=coalesce($3,now()),channel_account_id=coalesce($4,channel_account_id),guest_display_name=coalesce($5,guest_display_name),guest_avatar_url=coalesce($6,guest_avatar_url) where id=$1 returning id,property_id,channel,channel_account_id,external_user_id,mode,guest_display_name,guest_avatar_url,unread_count,last_message_preview,last_message_at`,
      [
        conv.id,
        event.text.slice(0, 500),
        event.createdAt ?? null,
        event.channelAccountId,
        event.senderName,
        event.avatarUrl,
      ],
    );
    return { conversation: update.rows[0], message: inserted.rows[0], duplicate: false };
  });
  if (conversation.duplicate) return { ...conversation, aiReply: null, action: { type: 'NONE' } };
  broadcast('message.created', conversation.message);
  broadcast('conversation.updated', conversation.conversation);
  translateMessageInBackground(conversation.message, detectGuestLanguage(event.text));
  if (
    conversation.conversation.mode === 'human' ||
    /* hội thoại cũ còn mode 'review' (đã bỏ chế độ nháp) → AI trả lời như bình thường */ (!event.text.trim() &&
      !(event.attachments || []).length)
  )
    return { ...conversation, aiReply: null, action: { type: 'NONE' } };
  // Nhân viên vừa nhắn (10 phút) → AI tạm dừng; riêng khi đã gửi QR thanh toán thì AI vẫn trả lời tiếp.
  const qrSent = await qrSentFor(conversation.conversation.id);
  if (
    !qrSent &&
    (
      await query<any>(
        `select 1 from svc_inbox.messages where conversation_id=$1 and role='staff' and created_at>now()-interval '${STAFF_PAUSE_MINUTES} minutes' and created_at>coalesce((select ai_resumed_at from svc_inbox.conversations where id=$1),'-infinity') limit 1`,
        [conversation.conversation.id],
      )
    ).rows[0]
  )
    return { ...conversation, aiReply: null, action: { type: 'NONE' } };
  return { ...conversation, ...(await replyAsAi(conversation.conversation, event.text, event.propertyId)) };
}
// AI trả lời tin của khách (gọi khi khách nhắn, hoặc khi nhân viên bấm "🤖 AI trả lời tiếp").
export async function replyAsAi(
  conv: any,
  text: string,
  propertyId: string,
): Promise<{ aiReply: any; action: any; error?: string }> {
  await ensureProfile(conv.id, propertyId);
  // quy tắc chủ quán: thông tin khách chỉ được điền vào panel khi nhân viên bấm "Tích hợp" (POST /analyze)
  const property = await getProperty(propertyId);
  try {
    const context: any = { property, conversation_id: conv.id, actionFromTools: null };
    const geminiKey = process.env.GEMINI_API_KEY || process.env.GCP_API_KEY;
    const result = await (
      process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY || geminiKey ? providerAgent : mockAgent
    )(text, context);
    const action = result.action || context.actionFromTools || { type: 'NONE' };
    let replyText = result.content; // AI tự hỏi thông tin còn thiếu theo lời dặn (chỉ khi khách đã quyết định đặt)
    if (!String(replyText || '').trim()) replyText = (await mockAgent(text, context)).content;
    replyText = String(replyText).replace(/\*\*(.+?)\*\*/g, '$1'); // Zalo / Messenger không hiểu chữ đậm **…**
    replyText = await fixStatusClaims(text, replyText, conv.id); // không để AI nói sai trạng thái đơn
    replyText = fixMenuPrices(replyText, await getMenu(propertyId)); // không để AI nói sai giá món
    const outbound = await sendOutbound(conv, replyText, 'ai', null);
    await keepPromise(propertyId, conv.id, text, replyText);
    return { aiReply: outbound, action };
  } catch (error: any) {
    console.error('Inbox AI reply failed', error);
    try {
      const fctx: any = { property, conversation_id: conv.id };
      const fallback = await mockAgent(text, fctx);
      const content =
        fallback.content || 'Dạ em xin lỗi, mình chờ em kiểm tra lại thông tin rồi em trả lời ngay ạ.';
      const outbound = await sendOutbound(conv, content, 'ai', null);
      return { aiReply: outbound, action: fallback.action || { type: 'NONE' }, error: error.message };
    } catch {
      return { aiReply: null, action: { type: 'NONE' }, error: error.message };
    }
  }
}

export async function sendStaffAttachment(conversation: any, media: any, caption: string) {
  await query("update svc_inbox.conversations set mode='ai' where id=$1 and mode='human'", [conversation.id]);
  const account = await activeAccount(conversation.channel_account_id);
  const type = media.mime.startsWith('image/') ? 'image' : media.mime.startsWith('audio/') ? 'audio' : 'file',
    attachment = { type, url: media.url, name: media.name, mime: media.mime, size: media.size };
  let deliveryStatus: 'sent' | 'failed' = 'sent',
    externalId: string | null = null,
    error: string | null = null;
  if (conversation.channel !== 'web') {
    const base = process.env.PUBLIC_BASE_URL || 'http://localhost:3000',
      url = base + media.url,
      adapter = adapters[conversation.channel as ChannelName] as any;
    if (account?.access_token && !process.env.PUBLIC_BASE_URL) {
      deliveryStatus = 'failed';
      error = 'PUBLIC_BASE_URL is required to send channel attachments';
    } else if (typeof adapter?.sendAttachment === 'function') {
      const result = await adapter.sendAttachment(
        { ...conversation, channel_account: account },
        { ...attachment, url, caption },
      );
      deliveryStatus = result.status;
      externalId = result.externalMessageId || null;
      error = result.error || null;
      if (deliveryStatus === 'failed') {
        const fallback = await adapter.send(
          { ...conversation, channel_account: account },
          [caption, url].filter(Boolean).join(' '),
        );
        if (fallback.status === 'sent') {
          deliveryStatus = 'sent';
          externalId = fallback.externalMessageId || null;
          error = null;
        }
      }
    } else {
      const result = await adapter.send(
        { ...conversation, channel_account: account },
        [caption, url].filter(Boolean).join(' '),
      );
      deliveryStatus = result.status;
      externalId = result.externalMessageId || null;
      error = result.error || null;
    }
  }
  const saved = (
    await query<any>(
      `insert into svc_inbox.messages(conversation_id,role,content,direction,delivery_status,external_message_id,error,attachments,sender_name) values($1,'staff',$2,'out',$3,$4,$5,$6::jsonb,'Nhân viên') returning id,conversation_id,role,content,direction,delivery_status,external_message_id,error,attachments,sender_name,created_at`,
      [conversation.id, caption, deliveryStatus, externalId, error, JSON.stringify([attachment])],
    )
  ).rows[0];
  const updated = (
    await query<any>(
      'update svc_inbox.conversations set last_message_preview=$2,last_message_at=now() where id=$1 returning id,property_id,channel,mode,unread_count,last_message_preview,last_message_at',
      [conversation.id, (caption || (type === 'audio' ? '🎤 Tin nhắn thoại' : media.name)).slice(0, 500)],
    )
  ).rows[0];
  broadcast('message.created', saved);
  broadcast('conversation.updated', updated);
  return saved;
}

// AI tự học: cuộc chat đang có cờ "AI chưa trả lời được" mà nhân viên trả lời → lưu câu khách + câu nhân viên vào kb_chunks
// (cùng nguồn với câu chủ quán trả lời). Lần sau khách hỏi tương tự, AI dùng đúng thông tin và cách nhân viên đã trả lời.
export async function learnFromStaff(conversationId: string, answer: string) {
  const c = (
    await query<any>(
      'select property_id,needs_staff_reason from svc_inbox.conversations where id=$1 and needs_staff_at is not null',
      [conversationId],
    )
  ).rows[0];
  if (!c || !String(c.needs_staff_reason || '').startsWith('AI chưa') || !answer.trim()) return;
  const q = await latestOpenQuestion(conversationId);
  const question =
    q?.question ||
    (
      await query<any>(
        "select content from svc_inbox.messages where conversation_id=$1 and role='guest' order by created_at desc,id desc limit 1",
        [conversationId],
      )
    ).rows[0]?.content;
  if (!question) return;
  const topic = q?.topic || ownerTopicOf(question);
  const learned = await learnOwnerAnswer(c.property_id, topic, String(question), answer, q?.id);
  return learned; // mã câu vừa học, để gắn với tin nhắn (sửa/thu hồi tin thì câu học đổi theo)
}

export async function sendOutbound(
  conversation: any,
  text: string,
  role: 'ai' | 'staff',
  replyToMessageId: number | null,
) {
  const queued = await query<any>(
    `insert into svc_inbox.messages(conversation_id,role,content,direction,delivery_status,attachments,sender_name,reply_to_message_id)
  values($1,$2,$3,'out','queued','[]'::jsonb,$4,$5) returning id,conversation_id,role,content,direction,external_message_id,delivery_status,attachments,sender_name,reply_to_message_id,created_at`,
    [conversation.id, role, text, role === 'staff' ? 'Nhân viên' : null, replyToMessageId],
  );
  const account = await activeAccount(conversation.channel_account_id);
  const adapter = adapters[conversation.channel as ChannelName];
  const result = await adapter.send({ ...conversation, channel_account: account }, text);
  const saved = await query<any>(
    `update svc_inbox.messages set external_message_id=$2,delivery_status=$3,error=$4 where id=$1 returning id,conversation_id,role,content,direction,external_message_id,delivery_status,error,attachments,sender_name,reply_to_message_id,created_at`,
    [queued.rows[0].id, result.externalMessageId ?? null, result.status, result.error ?? null],
  );
  const preview = String(text).slice(0, 500);
  const updated = await query<any>(
    `update svc_inbox.conversations set last_message_preview=$2,last_message_at=now(),needs_staff_at=case when $3 then null else needs_staff_at end,needs_staff_reason=case when $3 then null else needs_staff_reason end where id=$1 returning id,property_id,channel,mode,unread_count,last_message_preview,last_message_at,needs_staff_at,needs_staff_reason`,
    [conversation.id, preview, role === 'staff' && result.status !== 'failed'],
  ); // nhân viên đã nhắn khách → tắt cờ "Cần nhân viên"
  broadcast('message.created', saved.rows[0]);
  broadcast('message.updated', saved.rows[0]);
  broadcast('conversation.updated', updated.rows[0]);
  if (role === 'ai') {
    const lang = await guestLanguage(conversation.id);
    translateMessageInBackground(saved.rows[0], lang);
  }
  return saved.rows[0];
}

export function mockInbound(
  propertyId: string,
  event: Partial<NormalizedInbound> & Pick<NormalizedInbound, 'channel' | 'externalUserId' | 'text'>,
) {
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

// Đọc cả đoạn chat (khách + AI/nhân viên + kết quả tìm phòng) để lấy thông tin theo ngữ cảnh; có khoá OpenAI thì
// nhờ mô hình điền thêm những ô quy tắc chưa tìm ra (luôn kiểm tra lại giá trị trước khi dùng).
// Địa chỉ giao hàng khách tự nói: "địa chỉ: …", "giao tới …", "ship về …" (lấy câu gần nhất)
const HOME_CLAUSE =
  /(?:địa chỉ nhà|nhà (?:mình|em|tôi|anh|chị)|(?:mình|em|tôi|anh|chị) sống|i live|my home)[^.\n]*/giu;
export function findAddress(history: any[]) {
  let out: string | undefined,
    asked = false;
  for (const t of history) {
    // quán vừa hỏi địa chỉ → câu trả lời trống không ("45 Lê Thánh Tôn, Q1") cũng là địa chỉ, nếu có số nhà + tên đường
    if (t.role === 'ai' || t.role === 'staff') {
      const c = String(t.content || '');
      asked = /địa chỉ/iu.test(c) && !/địa chỉ (?:của )?quán/iu.test(c);
      continue;
    }
    if (t.role !== 'guest') continue;
    const answer = asked;
    asked = false;
    // bỏ câu nói nơi ở ("nhà mình ở …", "mình sống ở …") khỏi địa chỉ giao — trừ khi chính câu đó nói giao / ship tới nhà
    const text = String(t.content || '')
      .split(/(?<=[.!?\n])/)
      .map((s) => (/(?<![\p{L}])(?:giao|ship|deliver|nhận hàng)/iu.test(s) ? s : s.replace(HOME_CLAUSE, ' ')))
      .join('');
    let m = text.match(
      /(?:địa chỉ(?: (?:nhận|giao)(?: hàng)?)?|dia chi|giao (?:tới|đến|toi|den|về|ve|qua|giúp|giup)(?: (?:em|anh|chị|mình))?(?: (?:tới|đến|về))?|ship (?:tới|đến|về|qua|toi|den|ve|to)|deliver(?:ed|y)? to|send (?:it )?to|(?:my )?address(?: is)?)\s*(?:là|la|ở|o|tại|tai)?\s*[:：-]?\s*(.{6,160})/iu,
    );
    // "mình ở chung cư X, 23 Nguyễn Hữu Thọ, Q7" — chỉ nhận khi có số nhà + tên đường
    if (!m) {
      const o = text.match(/(?<![\p{L}])(?:ở|tại)\s+(.{6,160})/iu);
      if (o && /(?<![\d.,])\d+[a-z]?(?:\/\d+)*\s+\p{Lu}/u.test(o[1].split(/\n|\.\s/)[0])) m = o;
    }
    if (
      !m &&
      answer &&
      /(?<![\d.,])\d+[a-z]?(?:\/\d+)*\s+\p{L}/u.test(text.replace(/\+?\d[\d\s().-]{7,}\d/g, ' '))
    )
      m = [text, text.slice(0, 160)] as any;
    if (m) {
      const a = m[1]
        .split(/\n|\.\s/)[0]
        .replace(/[.!?…]+\s*$/u, '')
        .replace(/(?:[\s,]+(?:nhé|nhe|nha|ạ|à|với|em|giúp (?:em|mình|anh|chị)))+\s*$/iu, '')
        .trim();
      if (/\d|đường|phường|quận|hẻm|ngõ|kiệt|thôn|xã|huyện|tp\.?|thành phố/iu.test(a)) out = a;
    }
  }
  return out;
}
// Địa chỉ của khách (ô "Địa chỉ" trong Thông tin khách): nơi ở khách tự nói — "nhà mình ở …", "mình sống ở …", "địa chỉ nhà …",
// "I live at …". KHÔNG lấy địa chỉ giao hàng: câu có giao / ship / nhận hàng / deliver bị bỏ qua (địa chỉ giao ở tab Giao hàng).
export function findHomeAddress(history: any[]) {
  let out: string | undefined;
  for (const t of history) {
    if (t.role !== 'guest') continue;
    for (const sentence of String(t.content || '').split(/\n|(?<=[.!?])\s/)) {
      if (/(?<![\p{L}])(?:giao|ship|nhận hàng|deliver)/iu.test(sentence)) continue;
      let m = sentence.match(
        /(?:địa chỉ nhà(?: (?:mình|em|tôi|anh|chị))?|nhà (?:mình|em|tôi|anh|chị)|(?:mình|em|tôi|anh|chị) (?:sống|ở)|i live|my home(?: address)?(?: is)?)\s*(?:là|ở|tại|at|in)?\s*[:：-]?\s*(.{6,160})/iu,
      );
      // "… ở chung cư X, 23 Nguyễn Hữu Thọ, Q7" — chỉ nhận khi có số nhà + tên đường
      if (!m) {
        const o = sentence.match(/(?<![\p{L}])(?:ở|tại)\s+(.{6,160})/iu);
        if (o && /(?<![\d.,])\d+[a-z]?(?:\/\d+)*\s+\p{Lu}/u.test(o[1])) m = o;
      }
      if (m) {
        const a = m[1]
          .replace(/[.!?…]+\s*$/u, '')
          .replace(/(?:[\s,]+(?:nhé|nhe|nha|ạ|à))+\s*$/iu, '')
          .trim();
        if (/\d|đường|phường|quận|hẻm|ngõ|kiệt|thôn|xã|huyện|tp\.?|thành phố/iu.test(a)) out = a;
      }
    }
  }
  return out;
}
// "Tích hợp" (F&B): họ tên, SĐT, quốc gia, địa chỉ khách đưa (địa chỉ giao khách trả lời khi quán hỏi, không có thì nơi ở),
// lưu ý món ăn khách nói (ít cay, không hành, dị ứng… → ô Ghi chú & lưu ý). Có khoá AI → AI đọc cả đoạn chat và điền mọi ô (giá trị được kiểm tra lại);
// ô AI bỏ trống (hoặc chưa có khoá AI) thì lấy theo quy tắc.
const FACT_KEYS = ['full_name', 'phone', 'country', 'address', 'notes'];
async function chatFacts(conversationId: string, _propertyId?: string) {
  const history = await loadHistory(conversationId);
  const base: any = extractFromChat(history, [], inferDates),
    rules: any = {};
  for (const k of ['full_name', 'phone', 'country']) if (base[k]) rules[k] = base[k];
  const address = findAddress(history) ?? findHomeAddress(history);
  if (address) rules.address = address; // địa chỉ khách đưa → ô Địa chỉ của khách (shipper nhân viên tự đặt tay)
  const notes = dietNotes(history);
  if (notes) rules.notes = notes;
  const ai = hasModelKey() ? await modelFacts(history) : {};
  const facts: any = {};
  for (const k of FACT_KEYS) {
    const v = ai[k] ?? rules[k];
    if (v) facts[k] = v;
  }
  return facts;
}
const hasModelKey = () =>
  !!(process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY || process.env.GCP_API_KEY);
const chatTranscript = (history: any[]) =>
  history
    .filter((t) => t.role !== 'tool')
    .slice(-40)
    .map((t) => `${t.role === 'guest' ? 'Khách' : 'Quán'}: ${String(t.content).slice(0, 500)}`)
    .join('\n');
// Hỏi AI (OpenAI-compatible hoặc Gemini), nhận về JSON. Lỗi / không có khoá → null.
// AI báo bận (429/503, Gemini hay gặp lúc đông) → thử lại tối đa 2 lần trước khi bỏ cuộc.
async function askModelJson(system: string, transcript: string): Promise<any | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const p = await askModelJsonOnce(system, transcript);
    if (p !== 'busy') return p;
    await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
  }
  return null;
}
async function askModelJsonOnce(system: string, transcript: string): Promise<any | null | 'busy'> {
  const busy = (r: Response) => r.status === 429 || r.status === 503;
  try {
    let text = '';
    if (process.env.OPENAI_API_KEY) {
      const r = await fetch(
        (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1') + '/chat/completions',
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            model: process.env.SUMMARY_MODEL || 'gpt-4o-mini',
            temperature: 0,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: transcript },
            ],
          }),
          signal: AbortSignal.timeout(10_000),
        },
      );
      if (busy(r)) return 'busy';
      if (!r.ok) return null;
      text = ((await r.json()) as any).choices?.[0]?.message?.content || '{}';
    } else if (process.env.GEMINI_API_KEY || process.env.GCP_API_KEY) {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${process.env.LLM_MODEL || 'gemini-3.5-flash-lite'}:generateContent`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-goog-api-key': String(process.env.GEMINI_API_KEY || process.env.GCP_API_KEY),
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: transcript }] }],
            generationConfig: { temperature: 0, responseMimeType: 'application/json' },
          }),
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (busy(r)) return 'busy';
      if (!r.ok) return null;
      text =
        ((await r.json()) as any).candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') ||
        '{}';
    } else return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}
async function modelFacts(history: any[]) {
  const system =
    `Bạn đọc toàn bộ đoạn chat giữa khách và quán ăn, lấy thông tin của KHÁCH. Chỉ trả JSON đúng 5 khoá: {"full_name":…,"phone":…,"country":…,"address":…,"notes":…}.
- full_name: họ tên khách tự nói (vd. trả lời khi quán hỏi tên, hoặc "mình là Lan"). Bỏ xưng hô (anh, chị, em, Mr…). Không lấy tên quán, tên món, tên đường, tên nhân viên.
- phone: số điện thoại khách đưa, giữ nguyên chữ số.
- country: mã ISO 2 chữ CHỈ khi khách nói rõ quốc tịch / đến từ nước nào; không suy ra từ ngôn ngữ hay đầu số.
- address: địa chỉ khách đưa (địa chỉ giao hàng khi quán hỏi, hoặc nơi ở khách tự nói), viết đầy đủ như khách nói. Khách đưa nhiều địa chỉ thì ưu tiên địa chỉ giao hàng nói sau cùng.
- notes: lưu ý về món ăn KHÁCH nói: yêu cầu riêng (ít cay, không hành, ít đá, ít ngọt…), món / chất không ăn được, dị ứng, ăn chay — kể cả câu khách trả lời khi quán hỏi "có bị dị ứng hay cần lưu ý gì" (quán hỏi, khách đáp "tôm" → "Dị ứng tôm"). Viết ngắn, nhiều ý thì ngăn bằng " · " (vd. "Không hành · Dị ứng tôm"). Khách trả lời "không", "không có", "không cần" thì null.
Khách sửa lại thì lấy thông tin nói sau cùng. Không có hoặc không chắc thì để null, tuyệt đối không đoán.` +
    (() => {
      const t = aiSection('Đọc tên và số điện thoại khách');
      return t ? '\nCách đọc tên và số điện thoại (chủ quán dạy, trong docs/AI-HOC.md):\n' + t : '';
    })();
  const p = await askModelJson(system, chatTranscript(history));
  if (!p) return {};
  // chống bịa: tên và SĐT AI trả về phải có thật trong tin nhắn của khách
  const guest = history
      .filter((t) => t.role === 'guest')
      .map((t) => String(t.content || ''))
      .join('\n'),
    said = fold(guest),
    digits = guest.replace(/\D/g, '');
  try {
    const out: any = {};
    if (
      typeof p.full_name === 'string' &&
      /^[\p{L}\s'.-]{2,60}$/u.test(p.full_name.trim()) &&
      fold(p.full_name)
        .split(/\s+/)
        .every((w) => said.includes(w))
    )
      out.full_name = p.full_name
        .trim()
        .replace(/(^|[\s-])(\p{L})/gu, (_: string, a: string, c: string) => a + c.toUpperCase()); // "thái đăng" → "Thái Đăng"
    if (p.phone) {
      const ph = findPhone(String(p.phone));
      if (ph && digits.includes(ph.replace(/\D/g, '').slice(-9))) out.phone = ph;
    }
    if (typeof p.country === 'string' && COUNTRY_CODES.includes(p.country.toUpperCase()))
      out.country = p.country.toUpperCase();
    if (typeof p.address === 'string' && p.address.trim().length >= 6)
      out.address = p.address.trim().slice(0, 300);
    // lưu ý: mỗi ý phải có ít nhất một chữ chính khách thật sự nói (chống bịa; "Dị ứng tôm" cần chữ "tôm")
    if (typeof p.notes === 'string') {
      const said2 = ' ' + expandShort(guest) + ' ',
        filler = /^(di|ung|luu|y|can|khong|an|duoc|mon|it|nhieu|them|bot|kieng|chay)$/;
      const kept = p.notes
        .split(/\s*·\s*/)
        .map((x: string) => x.trim())
        .filter((x: string) => {
          const w = expandShort(x)
            .split(/\s+/)
            .filter((y) => y.length > 1 && !filler.test(y));
          return (
            x &&
            x.length <= 120 &&
            (!w.length
              ? said2.includes(' ' + expandShort(x) + ' ')
              : w.some((y) => said2.includes(' ' + y + ' ')))
          );
        });
      if (kept.length) out.notes = kept.join(' · ');
    }
    return out;
  } catch {
    return {};
  }
}

// "Tích hợp": món khách muốn đặt → điền sẵn giỏ ở tab Món. Không tạo đơn, không đụng địa chỉ giao / tiền ship.
// Chỉ đọc tin nhắn sau đơn gần nhất để món đã lên đơn không bị chọn lại.
async function draftCart(conversationId: string, propertyId: string): Promise<OrderDraft['items']> {
  const last = await lastOrderAt(conversationId);
  const history = (await loadHistory(conversationId, last)).filter((t) => t.role !== 'tool'),
    menu = await getMenu(propertyId);
  if (!history.some((t) => t.role === 'guest') || !menu.length) return [];
  const system =
    `Bạn đọc đoạn chat giữa khách và quán ăn, lấy MÓN KHÁCH MUỐN ĐẶT. Chỉ trả JSON: {"items":[{"name":…,"qty":…}]}.
- name: chép đúng nguyên tên trong THỰC ĐƠN dưới đây (khách gõ tắt, sai chính tả hay bằng tiếng nước ngoài thì chọn món khớp rõ ràng). Món không có trong thực đơn, hoặc khớp nhiều món mà khách chưa nói rõ, thì bỏ qua.
- qty: số lượng sau cùng khách muốn (thêm, bớt, đổi đều tính theo ý cuối); khách gọi món mà không nói số thì là 1.
- Khách chỉ hỏi giá, hỏi món, hoặc đã bỏ món thì KHÔNG lấy. Không có món nào thì {"items":[]}. Tuyệt đối không đoán.
THỰC ĐƠN:
` + menu.map((m: any) => '- ' + m.name).join('\n');
  const p = hasModelKey() ? await askModelJson(system, chatTranscript(history)) : null;
  if (Array.isArray(p?.items)) {
    const out: OrderDraft['items'] = [];
    for (const x of p.items) {
      const m = menu.find((m: any) => fold(m.name) === fold(String(x?.name || ''))),
        qty = Number(x?.qty);
      if (m && Number.isInteger(qty) && qty > 0 && qty <= 99 && !out.some((o) => o.menu_item_id === m.id))
        out.push({ menu_item_id: m.id, name: m.name, price: m.price, qty });
    }
    return out;
  }
  // chưa có khoá AI / AI bận → theo quy tắc, bỏ câu chỉ hỏi giá hoặc hỏi món
  const said = history
    .filter(
      (t) =>
        t.role === 'guest' &&
        !/bao nhieu/.test(fold(t.content)) &&
        !(/\?\s*$/.test(t.content) && !/\d/.test(t.content)),
    )
    .map((t) => t.content)
    .join('\n');
  return orderDraftFromText(said, menu).items;
}

// "Tích hợp": đọc lại cả đoạn chat, điền panel (không ghi đè phần nhân viên đã gõ) và làm mới tóm tắt.
export async function integrateConversation(conversationId: string, propertyId: string) {
  await ensureProfile(conversationId, propertyId);
  await transcribePending(conversationId); // nghe tin nhắn thoại trước để AI điền được thông tin khách nói
  const [found, cart]: [any, OrderDraft['items']] = await Promise.all([
    chatFacts(conversationId, propertyId),
    draftCart(conversationId, propertyId),
  ]);
  const { notes, ...facts } = found;
  if (Object.keys(facts).length) await mergeProfile(conversationId, propertyId, facts, 'ai');
  if (notes) await appendNotes(conversationId, notes); // lưu ý món khách nói → ô Ghi chú & lưu ý
  return { summary: await refreshSummary(conversationId), cart };
}
