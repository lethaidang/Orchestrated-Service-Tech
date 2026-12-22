// Inbox-service: API hộp thư cho nhân viên: danh sách chat, tin nhắn, gửi tin / tệp, dịch, tóm tắt, mẫu trả lời nhanh,
// chuyển AI ↔ nhân viên, ghim, xoá, sự kiện trực tiếp (/stream), giả lập khách (bản chạy thử).
import { safeEqual } from '../../shared/security.js';
import { integrateConversation } from './pipeline.js';
import type { FastifyInstance } from 'fastify';
import { query } from '../../db.js';
import { inboxEvents, broadcast } from '../../shared/events.js';
import { mockInbound, sendOutbound, learnFromStaff, sendStaffAttachment, replyAsAi } from './pipeline.js';
import { getSummary } from './summary.js';
import {
  getProfile,
  profilePayload,
  detectGuestLanguage,
  markIntegrated,
  conversationIdsMatching,
  profileBadges,
} from '../customer/index.js';
import { orderBadges } from '../order/index.js';
import { bookingBadges } from '../booking/index.js';
import { linkLearnedToMessage } from '../ai/index.js';
import { MEDIA_TYPES, storeMedia } from './media.js';
import { translateToLanguage } from './translation.js';
import { editMessage, hideMessage, reactMessage, recallMessage } from './message-actions.js';
export async function registerInboxRoutes(app: FastifyInstance, property: any) {
  const staffToken = process.env.STAFF_TOKEN || (process.env.NODE_ENV === 'production' ? '' : 'demo-staff');
  const guard = (req: any, reply: any) => {
    if (!staffToken || !safeEqual(req.headers['x-staff-token'], staffToken)) {
      reply.code(401).send({ error: 'Unauthorized' });
      return false;
    }
    return true;
  };
  app.get('/api/v1/inbox/conversations', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const { channel, status, q, cursor } = req.query || {};
    const values: any[] = [property.id];
    let clause = 'c.property_id=$1';
    if (channel && channel !== 'all') {
      values.push(channel);
      clause += ' and c.channel=$' + values.length;
    }
    if (status === 'ai' || status === 'human') {
      values.push(status);
      clause += ' and c.mode=$' + values.length;
    }
    if (q) {
      values.push('%' + String(q).replace(/[%_]/g, '\\$&') + '%');
      const n = values.length;
      values.push(await conversationIdsMatching(property.id, String(q)));
      clause +=
        " and (coalesce(c.guest_display_name,'') ilike $" +
        n +
        ' or c.external_user_id ilike $' +
        n +
        " or coalesce(c.last_message_preview,'') ilike $" +
        n +
        ' or c.id=any($' +
        values.length +
        '::uuid[]))';
    }
    if (cursor) {
      values.push(cursor);
      clause += ' and c.last_message_at < $' + values.length + '::timestamptz';
    }
    values.push(50);
    const sql =
      "select c.id,c.channel,c.channel_account_id,c.external_user_id,c.guest_display_name,c.guest_avatar_url,c.mode,c.is_pinned,c.last_message_preview as preview,c.unread_count,c.last_read_at,c.last_message_at,c.created_at,c.needs_staff_at,c.needs_staff_reason,c.ai_resumed_at,(select max(created_at) from svc_inbox.messages where conversation_id=c.id and role='staff') last_staff_at,(select string_agg(g.content,' ') from (select content from svc_inbox.messages where conversation_id=c.id and role='guest' order by created_at desc,id desc limit 8) g) guest_language_text from svc_inbox.conversations c where " +
      clause +
      ' order by c.is_pinned desc,c.last_message_at desc nulls last,c.id limit $' +
      values.length;
    const rows = (await query<any>(sql, values)).rows,
      ids = rows.map((c: any) => c.id);
    // gateway gộp: đơn mới nhất (order-service), đặt bàn mới nhất (booking-service), hồ sơ khách (customer-service)
    const [orders, bookings, profiles] = await Promise.all([
      orderBadges(ids),
      bookingBadges(ids),
      profileBadges(ids),
    ]);
    return rows.map((c: any) => {
      const o = orders.get(c.id),
        b = bookings.get(c.id),
        p = profiles.get(c.id);
      return {
        ...c,
        qr_sent: !!o?.qr_sent,
        order_code: o?.code ?? null,
        order_status: o?.status ?? null,
        order_total: o?.total ?? null,
        order_fulfillment: o?.fulfillment ?? null,
        order_payment: o?.payment_status ?? null,
        booking_code: b?.code ?? null,
        booking_status: b?.status ?? null,
        booking_at: b?.booked_at ?? null,
        booking_party: b?.party_size ?? null,
        guest_full_name: p?.full_name ?? null,
        guest_phone: p?.phone ?? null,
        guest_country: p?.country ?? null,
        has_notes: !!p?.has_notes,
        guest_language: detectGuestLanguage(c.guest_language_text || ''),
      };
    });
  });
  app.get('/api/v1/inbox/conversations/:id/messages', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const c = await query<any>('select id from svc_inbox.conversations where id=$1 and property_id=$2', [
      req.params.id,
      property.id,
    ]);
    if (!c.rows[0]) return reply.code(404).send({ error: 'Conversation not found' });
    const limit = Math.max(1, Math.min(100, Number(req.query?.limit) || 50));
    const before = req.query?.before;
    const params: any[] = [req.params.id, limit];
    const clause = before ? ' and created_at < $3::timestamptz' : '';
    if (before) params.push(before);
    return (
      await query<any>(
        'select id,role,content,translation_vi,transcript,direction,external_message_id,delivery_status,error,attachments,sender_name,reply_to_message_id,created_at,recalled_at,edited_at,reaction,guest_reaction from svc_inbox.messages where conversation_id=$1 and hidden_at is null' +
          clause +
          ' order by created_at desc,id desc limit $2',
        params,
      )
    ).rows.reverse();
  });
  app.post('/api/v1/inbox/conversations/:id/attachments', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const conversation = (
      await query<any>('select * from svc_inbox.conversations where id=$1 and property_id=$2', [
        req.params.id,
        property.id,
      ])
    ).rows[0];
    if (!conversation) return reply.code(404).send({ error: 'Conversation not found' });
    const mime = String(req.headers['content-type'] || '')
        .split(';')[0]
        .trim()
        .toLowerCase(),
      data = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0),
      filename = String(req.query?.filename || 'attachment').slice(0, 250),
      caption = String(req.query?.caption || '').slice(0, 2000);
    if (!MEDIA_TYPES.has(mime)) return reply.code(415).send({ error: 'Unsupported attachment type' });
    if (!data.length || data.length > 20 * 1024 * 1024)
      return reply.code(413).send({ error: 'Attachment must be up to 20 MB' });
    try {
      const media = await storeMedia(property.id, conversation.id, data, mime, filename);
      const message = await sendStaffAttachment(conversation, media, caption);
      return reply.code(message.delivery_status === 'failed' ? 502 : 201).send(message);
    } catch (e: any) {
      return reply.code(e.statusCode || 400).send({ error: e.message });
    }
  });
  app.get('/api/v1/inbox/conversations/:id/suggest', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const c = (
      await query<any>('select id from svc_inbox.conversations where id=$1 and property_id=$2', [
        req.params.id,
        property.id,
      ])
    ).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    return { suggestions: [], summary: await getSummary(c.id) };
  });
  // Câu trả lời mẫu nhân viên tự tạo (nút "⋯"): chỉ chèn vào ô nhắn, không tự gửi cho khách.
  app.get('/api/v1/inbox/quick-replies', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    return (
      await query<any>(
        'select id,title,text,created_at from svc_inbox.quick_replies where property_id=$1 order by created_at,id',
        [property.id],
      )
    ).rows;
  });
  app.post('/api/v1/inbox/quick-replies', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const text = String(req.body?.text || '')
        .trim()
        .slice(0, 2000),
      title = (String(req.body?.title || '').trim() || text.slice(0, 40)).slice(0, 80);
    if (!text) return reply.code(400).send({ error: 'text is required' });
    return reply
      .code(201)
      .send(
        (
          await query<any>(
            'insert into svc_inbox.quick_replies(property_id,title,text) values($1,$2,$3) returning id,title,text,created_at',
            [property.id, title, text],
          )
        ).rows[0],
      );
  });
  app.delete('/api/v1/inbox/quick-replies/:id', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const r = await query<any>(
      'delete from svc_inbox.quick_replies where id=$1 and property_id=$2 returning id',
      [Number(req.params.id) || 0, property.id],
    );
    if (!r.rows[0]) return reply.code(404).send({ error: 'Quick reply not found' });
    return { deleted: true };
  });
  app.post('/api/v1/inbox/conversations/:id/analyze', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const c = (
      await query<any>('select id from svc_inbox.conversations where id=$1 and property_id=$2', [
        req.params.id,
        property.id,
      ])
    ).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const { summary, cart } = await integrateConversation(c.id, property.id);
    await markIntegrated(c.id, property.id);
    const profile = await getProfile(c.id);
    // Tích hợp điền Thông tin khách, tóm tắt và giỏ món; lên đơn, gửi QR và giao hàng vẫn do nhân viên bấm.
    return { summary, profile: profile ? profilePayload(profile) : null, cart };
  });
  app.get('/api/v1/inbox/conversations/:id/summary', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const c = (
      await query<any>('select id from svc_inbox.conversations where id=$1 and property_id=$2', [
        req.params.id,
        property.id,
      ])
    ).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const summary = await getSummary(c.id);
    return summary || reply.code(404).send({ error: 'Summary not found' });
  });
  app.post('/api/v1/inbox/conversations/:id/messages', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const text = String(req.body?.text || '').trim();
    if (!text) return reply.code(400).send({ error: 'text is required' });
    const conversation = (
      await query<any>('select * from svc_inbox.conversations where id=$1 and property_id=$2', [
        req.params.id,
        property.id,
      ])
    ).rows[0];
    if (!conversation) return reply.code(404).send({ error: 'Conversation not found' });
    let replyTo: number | null = null;
    if (req.body?.reply_to) {
      const linked = (
        await query<any>('select id from svc_inbox.messages where id=$1 and conversation_id=$2', [
          Number(req.body.reply_to),
          conversation.id,
        ])
      ).rows[0];
      if (!linked) return reply.code(400).send({ error: 'reply_to message not found' });
      replyTo = linked.id;
    }
    // Nhân viên nhắn lúc nào cũng được. AI chỉ tạm dừng (xem STAFF_PAUSE_MINUTES); hội thoại đã chuyển nhân viên thì trả lại cho AI tự tiếp tục.
    await query("update svc_inbox.conversations set mode='ai' where id=$1 and mode='human'", [
      conversation.id,
    ]);
    conversation.mode = conversation.mode === 'human' ? 'ai' : conversation.mode;
    const learned = await learnFromStaff(conversation.id, text).catch((e) =>
      console.error('learnFromStaff failed', e),
    ); // nhân viên tự gõ trả lời câu AI chưa biết → AI học
    const sent = await sendOutbound(conversation, text, 'staff', replyTo);
    if (learned) await linkLearnedToMessage(learned, sent.id);
    return reply.code(sent.delivery_status === 'failed' ? 502 : 201).send(sent);
  });
  app.post('/api/v1/inbox/conversations/:id/translate', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const c = (
      await query<any>('select id from svc_inbox.conversations where id=$1 and property_id=$2', [
        req.params.id,
        property.id,
      ])
    ).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const text = String(req.body?.text || '').trim(),
      language = String(req.body?.language || '');
    if (!text || !['en', 'ko', 'zh', 'ja'].includes(language))
      return reply.code(400).send({ error: 'Invalid translation request' });
    try {
      return { translation: await translateToLanguage(text, language) };
    } catch (e: any) {
      return reply.code(502).send({ error: e.message });
    }
  });
  // Chuyển hội thoại AI ↔ nhân viên (xem README "API chuyển hội thoại"). takeover/release là lối tắt cũ, giữ để không vỡ client.
  app.get('/api/v1/inbox/conversations/:id/handoff', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const r = (
      await query<any>(
        `select ${HANDOFF_FIELDS} from svc_inbox.conversations where id=$1 and property_id=$2`,
        [req.params.id, property.id],
      )
    ).rows[0];
    if (!r) return reply.code(404).send({ error: 'Conversation not found' });
    return handoffPayload(r);
  });
  app.post('/api/v1/inbox/conversations/:id/handoff', async (req: any, reply) => {
    const to = req.body?.to;
    if (to !== 'staff' && to !== 'ai') {
      if (!guard(req, reply)) return;
      return reply.code(400).send({ error: "to must be 'staff' or 'ai'" });
    }
    return handoff(req, reply, property, to, guard, String(req.body?.reason || '').trim());
  });
  app.post('/api/v1/inbox/conversations/:id/takeover', async (req: any, reply) =>
    handoff(req, reply, property, 'staff', guard, ''),
  );
  app.post('/api/v1/inbox/conversations/:id/release', async (req: any, reply) =>
    handoff(req, reply, property, 'ai', guard, ''),
  );
  app.post('/api/v1/inbox/conversations/:id/read', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const r = await query<any>(
      'update svc_inbox.conversations set unread_count=0,last_read_at=now() where id=$1 and property_id=$2 returning id,unread_count,last_read_at',
      [req.params.id, property.id],
    );
    if (!r.rows[0]) return reply.code(404).send({ error: 'Conversation not found' });
    broadcast('conversation.updated', r.rows[0]);
    return r.rows[0];
  });
  // Menu ⋯ của từng tin: sửa, thu hồi (khách cũng không thấy nữa), xoá phía nhân viên (khách vẫn thấy)
  const act = async (req: any, reply: any, fn: () => Promise<any>) => {
    if (!guard(req, reply)) return;
    try {
      return await fn();
    } catch (e: any) {
      if (!e.statusCode) throw e;
      return reply.code(e.statusCode).send({ error: e.message });
    }
  };
  app.patch('/api/v1/inbox/messages/:id', async (req: any, reply) =>
    act(req, reply, () => editMessage(property.id, req.params.id, String(req.body?.text || '').trim())),
  );
  app.post('/api/v1/inbox/messages/:id/recall', async (req: any, reply) =>
    act(req, reply, () => recallMessage(property.id, req.params.id)),
  );
  app.delete('/api/v1/inbox/messages/:id', async (req: any, reply) =>
    act(req, reply, () => hideMessage(property.id, req.params.id)),
  );
  app.put('/api/v1/inbox/messages/:id/reaction', async (req: any, reply) =>
    act(req, reply, () => reactMessage(property.id, req.params.id, req.body?.emoji)),
  );
  app.post('/api/v1/inbox/conversations/:id/pin', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const pinned = req.body?.pinned;
    if (typeof pinned !== 'boolean') return reply.code(400).send({ error: 'pinned must be a boolean' });
    const r = await query<any>(
      'update svc_inbox.conversations set is_pinned=$1 where id=$2 and property_id=$3 returning id,is_pinned,last_message_at',
      [pinned, req.params.id, property.id],
    );
    if (!r.rows[0]) return reply.code(404).send({ error: 'Conversation not found' });
    broadcast('conversation.updated', r.rows[0]);
    return r.rows[0];
  });
  app.delete('/api/v1/inbox/conversations/:id', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const r = await query<any>(
      'delete from svc_inbox.conversations where id=$1 and property_id=$2 returning id',
      [req.params.id, property.id],
    );
    if (!r.rows[0]) return reply.code(404).send({ error: 'Conversation not found' });
    broadcast('conversation.deleted', { id: r.rows[0].id });
    return { deleted: true, id: r.rows[0].id };
  });
  app.get('/api/v1/inbox/stream', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    reply.hijack();
    const raw = reply.raw;
    raw.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    });
    raw.write(': connected\n\n');
    const once = process.env.NODE_ENV === 'test' && req.query?.once === '1';
    let ended = false;
    let heartbeat: any;
    const listener = (event: any) => {
      if (ended) return;
      raw.write('event: ' + event.name + '\ndata: ' + JSON.stringify(event.data) + '\n\n');
      if (once) {
        ended = true;
        inboxEvents.off('event', listener);
        raw.end();
      }
    };
    inboxEvents.on('event', listener);
    if (!once) heartbeat = setInterval(() => raw.write(': heartbeat\n\n'), 25_000);
    req.raw.on('close', () => {
      ended = true;
      if (heartbeat) clearInterval(heartbeat);
      inboxEvents.off('event', listener);
    });
  });
  if (process.env.NODE_ENV !== 'production')
    app.get('/api/v1/inbox/dev/migrations', async (req: any, reply) => {
      if (!guard(req, reply)) return;
      return (
        await query<any>('select name,applied_at from public.hostia_migrations order by applied_at,name')
      ).rows;
    });
  if (process.env.NODE_ENV !== 'production')
    app.post('/api/v1/inbox/dev/simulate', async (req: any, reply) => {
      if (!guard(req, reply)) return;
      const channel = req.body?.channel;
      if (!['messenger', 'instagram', 'zalo', 'web'].includes(channel))
        return reply.code(400).send({ error: 'Unsupported channel' });
      const sender = String(req.body?.sender_name || 'Khách demo').slice(0, 120);
      const text = String(req.body?.text || '').trim();
      if (!text) return reply.code(400).send({ error: 'text is required' });
      const external = String(
        req.body?.external_user_id ||
          'demo-' + channel + '-' + sender.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now(),
      );
      const result = await mockInbound(property.id, {
        channel,
        externalUserId: external,
        text,
        senderName: sender,
        attachments: req.body?.attachments || [],
      });
      return {
        conversation_id: result.conversation.id,
        message: result.message,
        ai_reply: result.aiReply,
        action: result.action,
      };
    });
}
const HANDOFF_FIELDS =
  'id,mode,ai_resumed_at,unread_count,last_message_preview,last_message_at,needs_staff_at,needs_staff_reason';
const handoffPayload = (r: any) => ({ ...r, handled_by: r.mode === 'human' ? 'staff' : 'ai' });
// to='staff': AI ngừng trả lời; có reason thì bật cờ "Cần nhân viên" kèm lý do. to='ai': AI trả lời lại, tắt cờ.
async function handoff(req: any, reply: any, property: any, to: 'staff' | 'ai', guard: any, reason: string) {
  if (!guard(req, reply)) return;
  const sql =
    to === 'ai'
      ? "update svc_inbox.conversations set mode='ai',ai_resumed_at=now(),needs_staff_at=null,needs_staff_reason=null where id=$1 and property_id=$2"
      : reason
        ? "update svc_inbox.conversations set mode='human',needs_staff_at=now(),needs_staff_reason=left($3,200) where id=$1 and property_id=$2"
        : "update svc_inbox.conversations set mode='human' where id=$1 and property_id=$2";
  const r = (
    await query<any>(
      sql + ' returning ' + HANDOFF_FIELDS,
      to === 'staff' && reason ? [req.params.id, property.id, reason] : [req.params.id, property.id],
    )
  ).rows[0];
  if (!r) return reply.code(404).send({ error: 'Conversation not found' });
  const out = handoffPayload(r);
  broadcast('conversation.updated', out);
  // gọi AI trở lại mà khách đang chờ trả lời → AI trả lời tin cuối của khách ngay (chạy nền, nút không phải chờ)
  if (to === 'ai') {
    const last = (
      await query<any>(
        "select role,content from svc_inbox.messages where conversation_id=$1 and role in ('guest','ai','staff') order by created_at desc,id desc limit 1",
        [r.id],
      )
    ).rows[0];
    const conv = (await query<any>('select * from svc_inbox.conversations where id=$1', [r.id])).rows[0];
    if (last?.role === 'guest' && String(last.content || '').trim())
      void replyAsAi(conv, last.content, property.id).catch((e) => console.error('AI trả lời tiếp lỗi', e));
  }
  return out;
}
