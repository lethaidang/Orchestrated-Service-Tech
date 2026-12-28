// Inbox-service: API cho khung chat trên web quán (widget): cấu hình, khách gửi tin, tải tin mới, thả cảm xúc.
// Bảo vệ bằng khoá công khai x-hostia-key và giới hạn 30 tin / phút mỗi khách.
import { safeEqual } from '../../shared/security.js';
import { distributedRateLimit } from '../../shared/database-rate-limit.js';
import type { FastifyInstance } from 'fastify';
import { query } from '../../db.js';
import { processInbound } from './pipeline.js';
import { guestReactOnWeb } from './message-actions.js';

export async function registerApiRoutes(app: FastifyInstance, property: any) {
  // Mỗi tin của khách có thể gọi AI (tốn phí): chặn gửi dồn dập theo khách và theo IP
  const auth = (req: any) => safeEqual(req.headers['x-hostia-key'], property.public_api_key);
  const originAllowed = (req: any) => {
    const origin = req.headers.origin;
    // Non-browser clients may use the public key directly; browsers must match this branch's allowlist.
    if (!origin) return true;
    if (process.env.NODE_ENV !== 'production') return true;
    try {
      const parsed = new URL(String(origin));
      if (parsed.origin !== origin || parsed.protocol !== 'https:') return false;
      if (parsed.host === req.headers.host) return true; // khung chat nằm ngay trên trang của chính web này
      const allowed = Array.isArray(property.allowed_origins) ? property.allowed_origins : [];
      return allowed.includes(parsed.origin);
    } catch {
      return false;
    }
  };
  const guard = (req: any, reply: any) => {
    if (!auth(req) || !originAllowed(req)) {
      reply.code(401).send({ error: 'Unauthorized or widget origin is not allowed for this branch.' });
      return false;
    }
    return true;
  };
  app.get('/api/v1/widget/config', async (req, reply) => {
    if (!guard(req, reply)) return;
    return {
      property: {
        id: property.id,
        name: property.name,
        slug: property.slug,
        address: property.address,
        check_in_time: property.check_in_time,
        check_out_time: property.check_out_time,
        currency: property.currency,
        palette: { primary: '#123D45', accent: '#C76A42', background: '#F4F2EC' },
        // bộ màu chủ quán chọn ở Cài đặt quán; khung chat tự đổi màu theo
        theme: property.theme || 'logo',
      },
    };
  });
  // Kiểm tra ở máy chủ (không tin giới hạn của khung chat): kiểu, độ dài, định dạng mã.
  const MAX_MESSAGE_CHARS = 4000;
  const idOk = (v: unknown) => typeof v === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(v);
  app.post('/api/v1/chat/message', { bodyLimit: 64 * 1024 }, async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const b = req.body || {};
    if (typeof b.message !== 'string' || !b.message.trim() || !idOk(b.external_user_id))
      return reply.code(400).send({ error: 'Vui lòng nhập nội dung và mã phiên khách.' });
    if (b.message.length > MAX_MESSAGE_CHARS)
      return reply
        .code(413)
        .send({ error: `Tin nhắn dài quá, vui lòng gửi dưới ${MAX_MESSAGE_CHARS} ký tự.` });
    if (b.external_message_id != null && !idOk(b.external_message_id))
      return reply.code(400).send({ error: 'Mã tin nhắn không hợp lệ.' });
    if (b.guest_name != null && (typeof b.guest_name !== 'string' || b.guest_name.length > 120))
      return reply.code(400).send({ error: 'Tên khách không hợp lệ.' });
    if (
      !(await distributedRateLimit('widget.chat.ip', String(req.ip), 120, 60_000)) ||
      !(await distributedRateLimit(
        'widget.chat.guest',
        `${property.id}:${String(b.external_user_id)}`,
        30,
        60_000,
      ))
    )
      return reply.code(429).send({ error: 'Bạn gửi hơi nhanh, vui lòng đợi một phút rồi gửi lại ạ.' });
    try {
      const result = await processInbound({
        propertyId: property.id,
        channel: 'web',
        channelAccountId: null,
        externalUserId: String(b.external_user_id),
        externalMessageId: b.external_message_id ? String(b.external_message_id) : null,
        text: String(b.message),
        senderName: b.guest_name?.trim() || null,
        avatarUrl: null,
        attachments: [],
        createdAt: new Date(),
      });
      return {
        conversation_id: result.conversation.id,
        message: {
          role: result.aiReply ? 'ai' : 'guest',
          content: result.aiReply?.content || result.message?.content || '',
        },
        inbound_message: result.message,
        ai_reply: result.aiReply,
        action: result.action,
      };
    } catch (error: any) {
      // Lỗi nghiệp vụ có mã riêng thì giữ; còn lại là lỗi hệ thống (DB, AI, mạng): 503, không lộ chi tiết.
      // Khung chat giữ tin chờ và gửi lại cùng external_message_id nên không tạo tin trùng.
      const code = Number(error?.statusCode);
      if (code >= 400 && code < 500) return reply.code(code).send({ error: error.message });
      req.log.error({ err: error }, 'widget chat/message failed');
      return reply
        .code(503)
        .send({ error: 'Hệ thống đang bận, tin nhắn sẽ được gửi lại ạ.', request_id: req.id });
    }
  });
  app.get('/api/v1/chat/messages', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const b = req.query || {},
      id = String(b.conversation_id || ''),
      external = String(b.external_user_id || ''),
      after = Math.max(0, Number(b.after) || 0);
    if (!id || !external)
      return reply.code(400).send({ error: 'conversation_id and external_user_id are required' });
    const c = (
      await query<any>(
        "select id from svc_inbox.conversations where id=$1 and property_id=$2 and channel='web' and external_user_id=$3",
        [id, property.id, external],
      )
    ).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const cols =
      "select id,role,content,attachments,assistant_action,created_at,recalled_at,edited_at,reaction,guest_reaction,date_trunc('milliseconds',greatest(recalled_at,edited_at,reaction_at)) as changed_at from svc_inbox.messages where conversation_id=$1 and delivery_status is distinct from 'draft'";
    // history=1 (khách mở / tải lại trang): 50 tin gần nhất gồm cả tin khách; sau đó chỉ hỏi tin mới của quán
    const rows =
      b.history === '1'
        ? (
            await query<any>(
              cols + " and role in ('guest','ai','staff') and id>$2 order by id desc limit 50",
              [id, after],
            )
          ).rows.reverse()
        : (await query<any>(cols + " and direction='out' and id>$2 order by id limit 50", [id, after])).rows;
    // tin đã hiện nhưng sau đó quán sửa / thu hồi, hoặc một bên thả cảm xúc (kể cả tin của chính khách)
    const since = new Date(String(b.changed_after || ''));
    if (Number.isNaN(since.getTime())) return rows;
    return [
      ...(
        await query<any>(
          cols +
            " and role in ('guest','ai','staff') and (direction='in' or id<=$2) and date_trunc('milliseconds',greatest(recalled_at,edited_at,reaction_at))>$3 order by changed_at limit 50",
          [id, after, since],
        )
      ).rows,
      ...rows,
    ];
  });
  // Khách thả / bỏ cảm xúc trên khung chat web
  app.post('/api/v1/chat/messages/:id/reaction', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const b = req.body || {};
    if (!b.conversation_id || !b.external_user_id)
      return reply.code(400).send({ error: 'conversation_id and external_user_id are required' });
    if (!(await distributedRateLimit('widget.reaction.ip', String(req.ip), 120, 60_000)))
      return reply.code(429).send({ error: 'Bạn thao tác hơi nhanh, vui lòng thử lại sau.' });
    try {
      const m = await guestReactOnWeb(
        property.id,
        String(b.conversation_id),
        String(b.external_user_id),
        String(req.params.id),
        b.emoji,
      );
      return { id: m.id, reaction: m.reaction, guest_reaction: m.guest_reaction };
    } catch (e: any) {
      if (!e.statusCode) throw e;
      return reply.code(e.statusCode).send({ error: e.message });
    }
  });
}
