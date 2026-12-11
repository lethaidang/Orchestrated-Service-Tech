import type { FastifyInstance } from 'fastify';
import { query } from '../db.js';
import { createHold, ReservationError } from '../services/reservations.js';
import { createPaymentLink, processWebhook, simulatePayment } from '../services/payments.js';
import { processInbound } from '../channels/pipeline.js';
import { isUuid, safeEqual } from '../utils/security.js';

export async function registerApiRoutes(
  app: FastifyInstance,
  property: any,
  deps: { verifyWebhook?: (body: any) => Promise<unknown> } = {}
) {
  const auth = (req: any) => Boolean(property?.public_api_key) && safeEqual(req.headers['x-hostia-key'], String(property.public_api_key));
  const guard = (req: any, reply: any) => {
    if (!auth(req)) {
      reply.code(401).send({ error: 'Unauthorized' });
      return false;
    }
    return true;
  };

  app.get('/api/v1/widget/config', async (req, reply) => {
    if (!guard(req, reply)) return;
    const zones = (
      await query<any>(
        'select id, name, description, max_adults, base_price, tags, pets_allowed from public.room_types where property_id=$1 and is_active=true order by base_price asc',
        [property.id]
      )
    ).rows;
    const services = (
      await query<any>('select id, name, price, unit from public.services where property_id=$1 and is_active=true order by price asc', [property.id])
    ).rows;
    return {
      property: {
        id: property.id,
        name: property.name,
        slug: property.slug,
        address: property.address,
        check_in_time: property.check_in_time,
        check_out_time: property.check_out_time,
        deposit_pct: property.deposit_pct,
        currency: property.currency,
        palette: { primary: '#0F766E', accent: '#0F3D3E', background: '#EEF6F3' },
      },
      zones,
      services,
    };
  });

  app.post('/api/v1/chat/message', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const b = req.body || {};
    const text = typeof b.message === 'string' ? b.message.trim() : '';
    const externalUserId = typeof b.external_user_id === 'string' ? b.external_user_id.trim() : '';
    if (!text || !externalUserId) {
      return reply.code(400).send({ error: 'Vui lòng nhập nội dung và mã phiên khách.' });
    }
    if (text.length > 4000 || externalUserId.length > 200) {
      return reply.code(400).send({ error: 'Nội dung hoặc mã phiên vượt quá độ dài cho phép.' });
    }
    try {
      const result = await processInbound({
        propertyId: property.id,
        channel: 'web',
        channelAccountId: null,
        externalUserId,
        externalMessageId: typeof b.external_message_id === 'string' && b.external_message_id.trim() ? b.external_message_id.trim().slice(0, 200) : null,
        text,
        senderName: typeof b.guest_name === 'string' && b.guest_name.trim() ? b.guest_name.trim().slice(0, 120) : null,
        avatarUrl: null,
        attachments: [],
        createdAt: new Date(),
      });
      return {
        conversation_id: result.conversation.id,
        message: { role: result.aiReply ? 'ai' : 'guest', content: result.aiReply?.content || result.message?.content || '' },
        inbound_message: result.message,
        ai_reply: result.aiReply,
        action: result.action,
      };
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  app.get('/api/v1/chat/messages', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const b = req.query || {};
    const id = String(b.conversation_id || '');
    const external = String(b.external_user_id || '');
    const after = Math.max(0, Number(b.after) || 0);
    if (!isUuid(id) || !external) return reply.code(400).send({ error: 'conversation_id and external_user_id are required' });
    const c = (
      await query<any>("select id from public.conversations where id=$1 and property_id=$2 and channel='web' and external_user_id=$3", [
        id,
        property.id,
        external,
      ])
    ).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    return (
      await query<any>(
        `select id,role,content,attachments,created_at from public.messages where conversation_id=$1 and direction='out' and role in ('ai','staff') and delivery_status in ('sent','delivered','read') and id>$2 order by id limit 50`,
        [id, after]
      )
    ).rows;
  });

  app.post('/api/v1/reservations/hold', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    try {
      return reply.code(201).send(await createHold(property, req.body || {}));
    } catch (e: any) {
      return reply.code(e instanceof ReservationError ? e.statusCode : 409).send({ error: e.message });
    }
  });

  app.post('/api/v1/payments/payos/create-link', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const reservationId = req.body?.reservation_id;
    if (!isUuid(reservationId)) return reply.code(400).send({ error: 'reservation_id không hợp lệ.' });
    try {
      return await createPaymentLink(property.id, reservationId, Number(process.env.PORT || 3000));
    } catch (e: any) {
      return reply.code(e.statusCode || 502).send({ error: e.message });
    }
  });

  app.post('/api/v1/payments/payos/webhook', async (req: any, reply) => {
    try {
      return await processWebhook(req.body, deps.verifyWebhook);
    } catch (e: any) {
      return reply.code(e.statusCode || 400).send({ error: e.message });
    }
  });

  app.post('/api/v1/payments/mock/simulate', async (req: any, reply) => {
    if (process.env.NODE_ENV === 'production') return reply.code(404).send({ error: 'Not found' });
    if (!guard(req, reply)) return;
    try {
      return await simulatePayment(Number(req.body?.order_code));
    } catch (e: any) {
      return reply.code(e.statusCode || 400).send({ error: e.message });
    }
  });

  app.get('/api/v1/reservations/:id/status', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const id = (req.params as any).id;
    if (!isUuid(id)) return reply.code(404).send({ error: 'Không tìm thấy đơn đặt bàn.' });
    await query('select public.expire_holds()');
    const r = (
      await query<any>(
        'select id,code,status,hold_expires_at,check_in,check_out,dining_time,special_requests,adults,total from public.reservations where id=$1 and property_id=$2',
        [id, property.id]
      )
    ).rows[0];
    if (!r) return reply.code(404).send({ error: 'Không tìm thấy đơn đặt bàn.' });
    return {
      reservation_id: r.id,
      booking_code: r.code,
      status: r.status,
      hold_expires_at: r.hold_expires_at,
      check_in: r.check_in,
      check_out: r.check_out,
      dining_date: r.check_in,
      dining_time: r.dining_time,
      special_requests: r.special_requests,
      adults: r.adults,
      total: r.total,
    };
  });
}
