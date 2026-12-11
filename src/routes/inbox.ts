import fs from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { query } from '../db.js';
import { isSafeSubpath, isUuid, safeEqual } from '../utils/security.js';
import { inboxEvents, broadcast } from '../channels/events.js';
import { integrateConversation, deliverDeposit, mockInbound, sendOutbound, sendStaffAttachment, cancelPendingAiReply } from '../channels/pipeline.js';
import { getSummary } from '../services/summary.js';
import {
  agreementToken,
  detectGuestLanguage,
  ensureProfile,
  getCompanions,
  getProfile,
  guestLanguage,
  isoDate,
  mergeProfile,
  profilePayload,
  storeImage,
} from '../services/profile.js';
import { guestQuestions } from '../services/agent.js';
import { createHold, ReservationError } from '../services/reservations.js';
import { createPaymentLink, paymentPayload } from '../services/payments.js';
import { legalAgreement } from '../templates/legal.js';
import { MEDIA_TYPES, storeMedia } from '../services/media.js';

export async function registerInboxRoutes(app: FastifyInstance, property: any) {
  const staffToken = process.env.STAFF_TOKEN || (process.env.NODE_ENV === 'production' ? '' : 'demo-staff');
  const privateBase = path.join(process.cwd(), '.data', 'private');
  const guard = (req: any, reply: any) => {
    const token = typeof req.headers['x-staff-token'] === 'string' ? req.headers['x-staff-token'] : '';
    if (!staffToken || !safeEqual(token, staffToken)) {
      reply.code(401).send({ error: 'Unauthorized' });
      return false;
    }
    return true;
  };
  const requireUuid = (val: unknown, reply: any, label = 'id') => {
    if (!isUuid(val)) {
      reply.code(400).send({ error: `Invalid ${label}` });
      return false;
    }
    return true;
  };

  app.get('/api/v1/inbox/room-types', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    return (
      await query<any>(
        'select id, name, description, max_adults, max_children, base_price, tags, pets_allowed from public.room_types where property_id=$1 and is_active=true order by base_price asc',
        [property.id]
      )
    ).rows;
  });

  app.get('/api/v1/inbox/files/:fileId', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.fileId, reply, 'fileId')) return;
    const f = (
      await query<any>('select * from public.private_files where id=$1 and property_id=$2', [req.params.fileId, property.id])
    ).rows[0];
    if (!f || !f.storage_path || !isSafeSubpath(f.storage_path, privateBase)) return reply.code(404).send({ error: 'File not found' });
    try {
      const buf = await fs.readFile(f.storage_path);
      return reply
        .header('content-type', f.mime || 'application/octet-stream')
        .header('x-content-type-options', 'nosniff')
        .header('cache-control', 'private, max-age=300')
        .send(buf);
    } catch {
      return reply.code(404).send({ error: 'File missing' });
    }
  });

  app.get('/api/v1/inbox/conversations', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    const { channel, status, q, cursor } = req.query || {};
    const values: any[] = [property.id];
    let clause = 'c.property_id=$1';
    if (channel && channel !== 'all') {
      values.push(channel);
      clause += ' and c.channel=$' + values.length;
    }
    if (['ai', 'human', 'review'].includes(status)) {
      values.push(status);
      clause += ' and c.mode=$' + values.length;
    }
    if (q) {
      values.push('%' + String(q).replace(/[%_]/g, '\\$&') + '%');
      clause +=
        " and (coalesce(c.guest_display_name,'') ilike $" +
        values.length +
        ' or c.external_user_id ilike $' +
        values.length +
        " or coalesce(c.last_message_preview,'') ilike $" +
        values.length +
        ')';
    }
    if (cursor) {
      if (Number.isNaN(Date.parse(String(cursor)))) return reply.code(400).send({ error: 'Invalid cursor' });
      values.push(String(cursor));
      clause += ' and c.last_message_at < $' + values.length + '::timestamptz';
    }
    values.push(50);
    const sql =
      "select c.id,c.channel,c.channel_account_id,c.external_user_id,c.guest_display_name,c.guest_avatar_url,c.mode,c.is_pinned,c.last_message_preview as preview,c.unread_count,c.last_read_at,c.last_message_at,c.created_at,(select content from public.messages where conversation_id=c.id and role='guest' order by created_at desc,id desc limit 1) guest_language_text,r.id as reservation_id,r.code as reservation_code,r.status as reservation_status,r.total as reservation_total,r.check_in as dining_date,r.dining_time as dining_time from public.conversations c left join lateral (select id,code,status,total,check_in,dining_time from public.reservations where conversation_id=c.id order by created_at desc limit 1) r on true where " +
      clause +
      ' order by c.is_pinned desc,c.last_message_at desc nulls last,c.id limit $' +
      values.length;
    return (await query<any>(sql, values)).rows.map((c: any) => ({ ...c, guest_language: detectGuestLanguage(c.guest_language_text || '') }));
  });

  app.get('/api/v1/inbox/conversations/:id/messages', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const c = await query<any>('select id from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id]);
    if (!c.rows[0]) return reply.code(404).send({ error: 'Conversation not found' });
    const limit = Math.max(1, Math.min(100, Number(req.query?.limit) || 50));
    const before = req.query?.before;
    if (before && Number.isNaN(Date.parse(String(before)))) return reply.code(400).send({ error: 'Invalid before timestamp' });
    const params: any[] = [req.params.id, limit];
    const clause = before ? ' and created_at < $3::timestamptz' : '';
    if (before) params.push(String(before));
    return (
      await query<any>(
        'select id,role,content,translation_vi,direction,external_message_id,delivery_status,error,attachments,sender_name,reply_to_message_id,created_at from public.messages where conversation_id=$1' +
          clause +
          ' order by created_at desc,id desc limit $2',
        params
      )
    ).rows.reverse();
  });

  app.post('/api/v1/inbox/conversations/:id/attachments', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const conversation = (await query<any>('select * from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!conversation) return reply.code(404).send({ error: 'Conversation not found' });
    const mime = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const data = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const filename = String(req.query?.filename || 'attachment').slice(0, 250);
    const caption = String(req.query?.caption || '').slice(0, 2000);
    if (!MEDIA_TYPES.has(mime)) return reply.code(415).send({ error: 'Unsupported attachment type' });
    if (!data.length || data.length > 20 * 1024 * 1024) return reply.code(413).send({ error: 'Attachment must be up to 20 MB' });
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
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const c = (await query<any>('select id from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    return { suggestions: [], summary: await getSummary(c.id) };
  });

  app.post('/api/v1/inbox/conversations/:id/analyze', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const c = (await query<any>('select id from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const summary = await integrateConversation(c.id, property.id);
    const profile = await getProfile(c.id);
    const companions = await getCompanions(c.id);
    return { summary, profile: profile ? profilePayload(profile, companions) : null };
  });

  app.get('/api/v1/inbox/conversations/:id/summary', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const c = (await query<any>('select id from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const summary = await getSummary(c.id);
    return summary || reply.code(404).send({ error: 'Summary not found' });
  });

  // Profile & Companions endpoints (Tích Hợp panel)
  app.get('/api/v1/inbox/conversations/:id/profile', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const c = (await query<any>('select id from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const p = await ensureProfile(c.id, property.id);
    const companions = await getCompanions(c.id);
    return profilePayload(p, companions);
  });

  app.put('/api/v1/inbox/conversations/:id/profile', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const c = (await query<any>('select id from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    try {
      const p = await mergeProfile(c.id, property.id, req.body || {}, 'staff');
      const companions = await getCompanions(c.id);
      return profilePayload(p, companions);
    } catch (e: any) {
      return reply.code(e.statusCode || 400).send({ error: e.message });
    }
  });

  app.put('/api/v1/inbox/conversations/:id/profile/id-image', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const c = (await query<any>('select id from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const side = req.query?.side === 'back' ? 'back' : 'front';
    const mime = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const data = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    try {
      await storeImage({
        propertyId: property.id,
        conversationId: c.id,
        kind: side === 'back' ? 'id_back' : 'id_front',
        mime,
        data,
        requireConsent: false,
      });
      const p = await getProfile(c.id);
      return profilePayload(p, await getCompanions(c.id));
    } catch (e: any) {
      return reply.code(e.statusCode || 400).send({ error: e.message });
    }
  });

  app.delete('/api/v1/inbox/conversations/:id/profile/id-image', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const c = (await query<any>('select id from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const side = req.query?.side === 'back' ? 'back' : 'front';
    const col = side === 'back' ? 'id_back_file_id' : 'id_front_file_id';
    await ensureProfile(c.id, property.id);
    const old = await getProfile(c.id);
    const oldFileId = old?.[col];
    await query(`update public.guest_profiles set ${col}=null, updated_at=now() where conversation_id=$1`, [c.id]);
    if (oldFileId) {
      const f = (await query<any>('delete from public.private_files where id=$1 returning storage_path', [oldFileId])).rows[0];
      if (f?.storage_path && isSafeSubpath(f.storage_path, privateBase)) await fs.rm(f.storage_path, { force: true }).catch(() => {});
    }
    const fresh = await getProfile(c.id);
    broadcast('profile.updated', profilePayload(fresh));
    return profilePayload(fresh, await getCompanions(c.id));
  });

  app.put('/api/v1/inbox/conversations/:id/companions/:idx', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const c = (await query<any>('select id from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const idx = Number(req.params.idx);
    if (!Number.isInteger(idx) || idx < 2 || idx > 20) return reply.code(400).send({ error: 'Invalid companion index' });
    const idType = req.body?.id_type === 'passport' ? 'passport' : 'cccd';
    await query(
      `insert into public.guest_companions(conversation_id,idx,id_type,updated_at) values($1,$2,$3,now())
       on conflict(conversation_id,idx) do update set id_type=excluded.id_type, updated_at=now()`,
      [c.id, idx, idType]
    );
    broadcast('companions.updated', { conversation_id: c.id });
    return { idx, id_type: idType };
  });

  app.put('/api/v1/inbox/conversations/:id/companions/:idx/id-image', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const c = (await query<any>('select id from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const idx = Number(req.params.idx);
    if (!Number.isInteger(idx) || idx < 2 || idx > 20) return reply.code(400).send({ error: 'Invalid companion index' });
    const side = req.query?.side === 'back' ? 'back' : 'front';
    const mime = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const data = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    try {
      const fileId = await storeImage({
        propertyId: property.id,
        conversationId: c.id,
        kind: side === 'back' ? 'id_back' : 'id_front',
        mime,
        data,
        requireConsent: false,
        updatePrimary: false,
      });
      const col = side === 'back' ? 'id_back_file_id' : 'id_front_file_id';
      await query(
        `insert into public.guest_companions(conversation_id,idx,${col},updated_at) values($1,$2,$3,now())
         on conflict(conversation_id,idx) do update set ${col}=excluded.${col}, updated_at=now()`,
        [c.id, idx, fileId]
      );
      broadcast('companions.updated', { conversation_id: c.id });
      return { file_id: fileId, idx, side };
    } catch (e: any) {
      return reply.code(e.statusCode || 400).send({ error: e.message });
    }
  });

  app.delete('/api/v1/inbox/conversations/:id/companions/:idx/id-image', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const c = (await query<any>('select id from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const idx = Number(req.params.idx);
    if (!Number.isInteger(idx) || idx < 2 || idx > 20) return reply.code(400).send({ error: 'Invalid companion index' });
    const side = req.query?.side === 'back' ? 'back' : 'front';
    const col = side === 'back' ? 'id_back_file_id' : 'id_front_file_id';
    const existing = (await query<any>('select * from public.guest_companions where conversation_id=$1 and idx=$2', [c.id, idx])).rows[0];
    if (existing?.[col]) {
      const f = (await query<any>('delete from public.private_files where id=$1 returning storage_path', [existing[col]])).rows[0];
      if (f?.storage_path && isSafeSubpath(f.storage_path, privateBase)) await fs.rm(f.storage_path, { force: true }).catch(() => {});
      await query(`update public.guest_companions set ${col}=null, updated_at=now() where conversation_id=$1 and idx=$2`, [c.id, idx]);
    }
    broadcast('companions.updated', { conversation_id: c.id });
    return { deleted: true };
  });

  // Agreements endpoints
  app.get('/api/v1/inbox/conversations/:id/agreement', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const c = (await query<any>('select id from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const a = (await query<any>('select id,token,status,accepted_at from public.agreements where conversation_id=$1 order by created_at desc limit 1', [c.id])).rows[0];
    if (!a) return reply.code(404).send({ error: 'Agreement not found' });
    return { id: a.id, status: a.status, public_url: '/a/' + a.token, accepted_at: a.accepted_at };
  });

  app.post('/api/v1/inbox/conversations/:id/agreement', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const c = (await query<any>('select * from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const profile = (await getProfile(c.id)) || {};
    const reservation = (await query<any>('select * from public.reservations where conversation_id=$1 order by created_at desc limit 1', [c.id])).rows[0];
    let roomName = '';
    const rtId = profile.room_type_id;
    if (reservation?.id) {
      const rmRow = (
        await query<any>(
          'select rt.name from public.reservation_rooms rr join public.rooms rm on rm.id=rr.room_id join public.room_types rt on rt.id=rm.room_type_id where rr.reservation_id=$1 limit 1',
          [reservation.id]
        )
      ).rows[0];
      roomName = rmRow?.name || '';
    }
    if (!roomName && rtId) {
      const rtRow = (await query<any>('select name from public.room_types where id=$1 and property_id=$2', [rtId, property.id])).rows[0];
      roomName = rtRow?.name || '';
    }
    const pct = Number(property.deposit_pct || 30);
    const total = reservation ? Number(reservation.total) : 0;
    const depositAmt = total > 0 ? Math.ceil((total * pct) / 100 / 1000) * 1000 : 0;
    const snapshot = {
      ...profile,
      property_name: property.name,
      property_address: property.address,
      booking_code: reservation?.code || '',
      check_in: isoDate(reservation?.check_in) || isoDate(profile.check_in_date) || '',
      check_out: isoDate(reservation?.check_out) || isoDate(profile.check_out_date) || '',
      dining_time: reservation?.dining_time || profile.dining_time || '19:00',
      special_requests: reservation?.special_requests || profile.special_requests || '',
      room_name: roomName,
      check_in_time: property.check_in_time,
      check_out_time: property.check_out_time,
      adults: reservation?.adults || profile.adults || 2,
      total,
      deposit_pct: pct,
      deposit_amount: depositAmt,
      currency: property.currency,
    };
    const token = agreementToken();
    const rendered = await legalAgreement(snapshot, token);
    const saved = (
      await query<any>(
        "insert into public.agreements(property_id,conversation_id,reservation_id,token,status,snapshot,html,html_sha256) values($1,$2,$3,$4,'draft',$5,$6,$7) returning id,token,status,accepted_at",
        [property.id, c.id, reservation?.id || null, token, JSON.stringify(snapshot), rendered.html, rendered.html_sha256]
      )
    ).rows[0];
    const payload = { conversation_id: c.id, id: saved.id, status: saved.status, public_url: '/a/' + saved.token, accepted_at: saved.accepted_at };
    broadcast('agreement.updated', payload);
    return payload;
  });

  app.post('/api/v1/inbox/conversations/:id/agreement/send', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const c = (await query<any>('select * from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const a = (await query<any>('select * from public.agreements where conversation_id=$1 order by created_at desc limit 1', [c.id])).rows[0];
    if (!a) return reply.code(404).send({ error: 'Chưa có phiếu xác nhận đặt bàn để gửi.' });
    const base = process.env.PUBLIC_BASE_URL || 'http://localhost:' + (process.env.PORT || 3000);
    const link = `${base}/a/${a.token}`;
    const lang = await guestLanguage(c.id);
    const text = (lang === 'en' ? guestQuestions.en.agreement : guestQuestions.vi.agreement).replace('{{agreement_link}}', link);
    const sent = await sendOutbound(c, text, 'staff', null);
    if (sent.delivery_status === 'failed') return reply.code(502).send({ error: sent.error || 'Không gửi được phiếu xác nhận.' });
    const updated = (await query<any>("update public.agreements set status='sent' where id=$1 returning id,token,status,accepted_at", [a.id])).rows[0];
    const payload = { conversation_id: c.id, id: updated.id, status: updated.status, public_url: '/a/' + updated.token, accepted_at: updated.accepted_at };
    broadcast('agreement.updated', payload);
    return payload;
  });

  // Deposit endpoints
  app.get('/api/v1/inbox/conversations/:id/deposit', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const c = (await query<any>('select id from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const row = (
      await query<any>(
        `select p.*, r.guest_name
           from public.payments p
           join public.reservations r on r.id = p.reservation_id
          where p.conversation_id = $1 or r.conversation_id = $1
          order by p.created_at desc
          limit 1`,
        [c.id]
      )
    ).rows[0];
    if (!row) return reply.code(404).send({ error: 'Deposit not found' });
    return paymentPayload(row, { guest_name: row.guest_name });
  });

  app.post('/api/v1/inbox/conversations/:id/deposit', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    if (req.body?.room_type_id !== undefined && req.body?.room_type_id !== null && req.body?.room_type_id !== '' && !isUuid(req.body.room_type_id)) {
      return reply.code(400).send({ error: 'Invalid room_type_id' });
    }
    const c = (await query<any>('select * from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const profile = await getProfile(c.id);
    let reservation = (
      await query<any>(
        "select * from public.reservations where conversation_id=$1 and status not in ('cancelled','expired') order by created_at desc limit 1",
        [c.id]
      )
    ).rows[0];

    try {
      if (!reservation) {
        const guestName = String(profile?.full_name || '').trim();
        const guestPhone = String(profile?.phone || '').trim();
        const checkIn = isoDate(profile?.check_in_date) || '';
        if (!guestName || !guestPhone || !checkIn) {
          return reply.code(400).send({ error: 'Cần đủ tên khách, số điện thoại và ngày dùng bữa để tạo QR đặt cọc.' });
        }
        let checkOut = isoDate(profile?.check_out_date) || '';
        if (!checkOut || checkOut <= checkIn) {
          const next = new Date(checkIn + 'T00:00:00Z');
          next.setUTCDate(next.getUTCDate() + 1);
          checkOut = next.toISOString().slice(0, 10);
        }
        let roomTypeId = req.body?.room_type_id || profile?.room_type_id;
        if (!roomTypeId) {
          const cheapest = (
            await query<any>('select id from public.room_types where property_id=$1 and is_active=true order by base_price asc limit 1', [property.id])
          ).rows[0];
          roomTypeId = cheapest?.id;
        }
        const adults = Number(req.body?.adults || profile?.adults || 2);
        const hold = await createHold(property, {
          room_type_id: roomTypeId,
          check_in: checkIn,
          check_out: checkOut,
          dining_time: req.body?.dining_time || profile?.dining_time || '19:00',
          special_requests: req.body?.special_requests ?? profile?.special_requests ?? null,
          adults,
          guest_name: guestName,
          guest_phone: guestPhone,
          conversation_id: c.id,
          source: 'staff_inbox',
        });
        reservation = (await query<any>('select * from public.reservations where id=$1', [hold.reservation_id])).rows[0];
      }
      return await createPaymentLink(property.id, reservation.id, Number(process.env.PORT || 3000));
    } catch (e: any) {
      return reply.code(e instanceof ReservationError ? e.statusCode : e.statusCode || 400).send({ error: e.message });
    }
  });

  app.post('/api/v1/inbox/conversations/:id/deposit/send', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const c = (await query<any>('select * from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const row = (
      await query<any>(
        `select p.*, r.guest_name
           from public.payments p
           join public.reservations r on r.id = p.reservation_id
          where p.conversation_id = $1 or r.conversation_id = $1
          order by p.created_at desc
          limit 1`,
        [c.id]
      )
    ).rows[0];
    if (!row) return reply.code(404).send({ error: 'Chưa tạo mã QR đặt cọc.' });

    const dataUrl = typeof req.body?.image_data_url === 'string' ? req.body.image_data_url : '';
    let imageUrl = row.image_url || null;
    if (dataUrl.startsWith('data:image/png;base64,') && dataUrl.length <= 14 * 1024 * 1024) {
      try {
        const buf = Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64');
        if (buf.length > 0 && buf.length <= 10 * 1024 * 1024) {
          const media = await storeMedia(property.id, c.id, buf, 'image/png', `qr-dat-coc-${row.description || 'chatost'}.png`);
          imageUrl = media.url;
          await query('update public.payments set image_url=$2 where id=$1', [row.id, imageUrl]);
        }
      } catch {
        // fallback to text/QR if image decode fails
      }
    }
    const deposit = paymentPayload({ ...row, image_url: imageUrl }, { guest_name: row.guest_name });
    try {
      return await deliverDeposit(c, deposit, 'staff');
    } catch (e: any) {
      return reply.code(e.statusCode || 502).send({ error: e.message });
    }
  });

  app.post('/api/v1/inbox/conversations/:id/messages', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const text = String(req.body?.text || '').trim();
    if (!text) return reply.code(400).send({ error: 'text is required' });
    if (text.length > 4000) return reply.code(400).send({ error: 'text is too long' });
    const conversation = (await query<any>('select * from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!conversation) return reply.code(404).send({ error: 'Conversation not found' });
    let replyTo: number | null = null;
    if (req.body?.reply_to !== undefined && req.body?.reply_to !== null) {
      const replyId = Number(req.body.reply_to);
      if (!Number.isInteger(replyId) || replyId < 1) return reply.code(400).send({ error: 'Invalid reply_to' });
      const linked = (await query<any>('select id from public.messages where id=$1 and conversation_id=$2', [replyId, conversation.id])).rows[0];
      if (!linked) return reply.code(400).send({ error: 'reply_to message not found' });
      replyTo = linked.id;
    }
    cancelPendingAiReply(conversation.id);
    await query("update public.conversations set mode='ai' where id=$1 and mode='human'", [conversation.id]);
    conversation.mode = conversation.mode === 'human' ? 'ai' : conversation.mode;
    const sent = await sendOutbound(conversation, text, 'staff', replyTo);
    return reply.code(sent.delivery_status === 'failed' ? 502 : 201).send(sent);
  });

  app.post('/api/v1/inbox/conversations/:id/mode', async (req: any, reply) => {
    const mode = req.body?.mode;
    if (!['ai', 'review', 'human'].includes(mode)) return reply.code(400).send({ error: 'Invalid mode' });
    return changeMode(req, reply, property, mode, guard, requireUuid);
  });

  app.post('/api/v1/inbox/conversations/:id/drafts/:draftId/send', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const draftId = Number(req.params.draftId);
    if (!Number.isInteger(draftId) || draftId < 1) return reply.code(400).send({ error: 'Invalid draftId' });
    const text = String(req.body?.text || '').trim();
    if (!text) return reply.code(400).send({ error: 'text is required' });
    if (text.length > 4000) return reply.code(400).send({ error: 'text is too long' });
    const c = (await query<any>('select * from public.conversations where id=$1 and property_id=$2', [req.params.id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const draft = (
      await query<any>(
        "update public.messages set delivery_status='queued' where id=$1 and conversation_id=$2 and role='ai' and delivery_status='draft' returning *",
        [draftId, c.id]
      )
    ).rows[0];
    if (!draft) return reply.code(404).send({ error: 'Draft not found' });
    const guest = (
      await query<any>("select id,content from public.messages where conversation_id=$1 and role='guest' and created_at<=$2 order by created_at desc,id desc limit 1", [
        c.id,
        draft.created_at,
      ])
    ).rows[0];
    const sent = await sendOutbound(c, text, 'staff', null);
    if (sent.delivery_status === 'failed') {
      await query("update public.messages set delivery_status='draft' where id=$1", [draft.id]);
      return reply.code(502).send(sent);
    }
    await query('delete from public.messages where id=$1', [draft.id]);
    await query(
      'insert into public.review_pairs(property_id,conversation_id,guest_message_id,guest_text,ai_draft,staff_text,edited) values($1,$2,$3,$4,$5,$6,$7)',
      [property.id, c.id, guest?.id || null, guest?.content || '', draft.content, text, text !== draft.content]
    );
    broadcast('message.deleted', { id: draft.id, conversation_id: c.id });
    return reply.code(201).send(sent);
  });

  app.delete('/api/v1/inbox/conversations/:id/drafts/:draftId', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const draftId = Number(req.params.draftId);
    if (!Number.isInteger(draftId) || draftId < 1) return reply.code(400).send({ error: 'Invalid draftId' });
    const r = await query<any>(
      "delete from public.messages m using public.conversations c where m.id=$1 and m.conversation_id=$2 and c.id=m.conversation_id and c.property_id=$3 and m.role='ai' and m.delivery_status='draft' returning m.id",
      [draftId, req.params.id, property.id]
    );
    if (!r.rows[0]) return reply.code(404).send({ error: 'Draft not found' });
    broadcast('message.deleted', { id: r.rows[0].id, conversation_id: req.params.id });
    return { deleted: true };
  });

  app.get('/api/v1/inbox/open-questions', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    return (
      await query<any>(
        "select q.*,c.guest_display_name,c.channel from public.open_questions q join public.conversations c on c.id=q.conversation_id where q.property_id=$1 and q.status='open' order by q.created_at desc",
        [property.id]
      )
    ).rows;
  });

  app.post('/api/v1/inbox/open-questions/:id/answer', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'question id')) return;
    const answer = String(req.body?.answer || '').trim();
    if (!answer) return reply.code(400).send({ error: 'answer is required' });
    const q = (await query<any>("select * from public.open_questions where id=$1 and property_id=$2 and status='open'", [req.params.id, property.id])).rows[0];
    if (!q) return reply.code(404).send({ error: 'Question not found' });
    const answered = (
      await query<any>(
        "update public.open_questions set status='answered',answer=$1,answered_at=now() where property_id=$2 and status='open' and (id=$3 or (topic=$4 and topic<>'khac')) returning *",
        [answer, property.id, q.id, q.topic]
      )
    ).rows;
    await query('insert into public.kb_chunks(property_id,source,content) values($1,$2,$3)', [
      property.id,
      'owner_answer:' + q.topic,
      `[${q.topic}] ${q.question}\n${answer}`,
    ]);
    return { ...answered.find((x: any) => x.id === q.id), closed: answered };
  });

  app.post('/api/v1/inbox/open-questions/:id/send', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'question id')) return;
    const q = (await query<any>("select * from public.open_questions where id=$1 and property_id=$2 and status='answered'", [req.params.id, property.id])).rows[0];
    if (!q) return reply.code(404).send({ error: 'Answered question not found' });
    const c = (await query<any>('select * from public.conversations where id=$1 and property_id=$2', [q.conversation_id, property.id])).rows[0];
    if (!c) return reply.code(404).send({ error: 'Conversation not found' });
    const sent = await sendOutbound(c, q.answer, 'staff', null);
    return reply.code(sent.delivery_status === 'failed' ? 502 : 201).send(sent);
  });

  app.post('/api/v1/inbox/conversations/:id/takeover', async (req: any, reply) => changeMode(req, reply, property, 'human', guard, requireUuid));
  app.post('/api/v1/inbox/conversations/:id/release', async (req: any, reply) => changeMode(req, reply, property, 'ai', guard, requireUuid));

  app.post('/api/v1/inbox/conversations/:id/read', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const r = await query<any>(
      'update public.conversations set unread_count=0,last_read_at=now() where id=$1 and property_id=$2 returning id,unread_count,last_read_at',
      [req.params.id, property.id]
    );
    if (!r.rows[0]) return reply.code(404).send({ error: 'Conversation not found' });
    broadcast('conversation.updated', r.rows[0]);
    return r.rows[0];
  });

  app.post('/api/v1/inbox/conversations/:id/pin', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const pinned = req.body?.pinned;
    if (typeof pinned !== 'boolean') return reply.code(400).send({ error: 'pinned must be a boolean' });
    const r = await query<any>(
      'update public.conversations set is_pinned=$1 where id=$2 and property_id=$3 returning id,is_pinned,last_message_at',
      [pinned, req.params.id, property.id]
    );
    if (!r.rows[0]) return reply.code(404).send({ error: 'Conversation not found' });
    broadcast('conversation.updated', r.rows[0]);
    return r.rows[0];
  });

  app.delete('/api/v1/inbox/conversations/:id', async (req: any, reply) => {
    if (!guard(req, reply)) return;
    if (!requireUuid(req.params.id, reply, 'conversation id')) return;
    const r = await query<any>('delete from public.conversations where id=$1 and property_id=$2 returning id', [req.params.id, property.id]);
    if (!r.rows[0]) return reply.code(404).send({ error: 'Conversation not found' });
    cancelPendingAiReply(r.rows[0].id);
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
    const cleanup = () => {
      if (ended) return;
      ended = true;
      if (heartbeat) clearInterval(heartbeat);
      inboxEvents.off('event', listener);
    };
    const safeWrite = (chunk: string) => {
      if (ended || raw.destroyed || raw.writableEnded) {
        cleanup();
        return false;
      }
      try {
        raw.write(chunk);
        return true;
      } catch {
        cleanup();
        return false;
      }
    };
    const listener = (event: any) => {
      if (!safeWrite('event: ' + event.name + '\ndata: ' + JSON.stringify(event.data) + '\n\n')) return;
      if (once) {
        cleanup();
        raw.end();
      }
    };
    inboxEvents.on('event', listener);
    if (!once) heartbeat = setInterval(() => safeWrite(': heartbeat\n\n'), 25_000);
    req.raw.on('close', cleanup);
  });

  if (process.env.NODE_ENV !== 'production') {
    app.get('/api/v1/inbox/dev/migrations', async (req: any, reply) => {
      if (!guard(req, reply)) return;
      return (await query<any>('select name,applied_at from public.hostia_migrations order by applied_at,name')).rows;
    });
    app.post('/api/v1/inbox/dev/simulate', async (req: any, reply) => {
      if (!guard(req, reply)) return;
      const channel = req.body?.channel;
      if (!['messenger', 'instagram', 'zalo', 'web'].includes(channel)) return reply.code(400).send({ error: 'Unsupported channel' });
      const sender = String(req.body?.sender_name || 'Khách demo').slice(0, 120);
      const text = String(req.body?.text || '').trim();
      if (!text) return reply.code(400).send({ error: 'text is required' });
      const external = String(
        req.body?.external_user_id || 'demo-' + channel + '-' + sender.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now()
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
        draft: (result as any).draft || null,
        action: result.action,
      };
    });
  }
}

async function changeMode(req: any, reply: any, property: any, mode: 'ai' | 'human' | 'review', guard: any, requireUuid: any) {
  if (!guard(req, reply)) return;
  if (!requireUuid(req.params.id, reply, 'conversation id')) return;
  if (mode === 'human') cancelPendingAiReply(req.params.id);
  const r = await query<any>(
    'update public.conversations set mode=$1 where id=$2 and property_id=$3 returning id,mode,unread_count,last_message_preview,last_message_at',
    [mode, req.params.id, property.id]
  );
  if (!r.rows[0]) return reply.code(404).send({ error: 'Conversation not found' });
  broadcast('conversation.updated', r.rows[0]);
  return r.rows[0];
}
