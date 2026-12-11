import { randomBytes } from 'node:crypto';
import { query, transaction } from '../db.js';
import { broadcast } from '../channels/events.js';
import { isoDate, nextIsoDay, normalizeDiningTime } from './profile.js';
import { isIsoDate, isUuid } from '../utils/security.js';

export class ReservationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 409) {
    super(message);
    this.name = 'ReservationError';
    this.statusCode = statusCode;
  }
}

function generateBookingCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(5);
  let out = 'FNB-';
  for (let i = 0; i < 5; i++) out += chars[bytes[i] % chars.length];
  return out;
}

export async function createHold(property: any, body: any) {
  const roomTypeId = String(body?.room_type_id || '').trim();
  const checkIn = String(body?.check_in || body?.dining_date || '').slice(0, 10);
  let checkOut = String(body?.check_out || '').slice(0, 10);
  const diningTime = normalizeDiningTime(body?.dining_time) || '19:00';
  const specialRequests = String(body?.special_requests || '').trim().slice(0, 500) || null;
  const adults = Number(body?.adults ?? 2);
  const children = Number(body?.children ?? 0);
  const guestName = String(body?.guest_name || '').trim();
  const guestPhone = String(body?.guest_phone || '').trim();

  if (!roomTypeId || !isUuid(roomTypeId)) throw new ReservationError('Vui lòng chọn khu vực bàn.', 400);
  if (!isIsoDate(checkIn)) {
    throw new ReservationError('Ngày dùng bữa không hợp lệ.', 400);
  }
  if (!isIsoDate(checkOut) || checkOut <= checkIn) {
    checkOut = nextIsoDay(checkIn);
  }
  const sessions = Math.max(1, Math.min(60, Math.round((Date.parse(checkOut + 'T00:00:00Z') - Date.parse(checkIn + 'T00:00:00Z')) / 86400000)));
  if (!Number.isInteger(adults) || adults < 1 || adults > 30) {
    throw new ReservationError('Số lượng khách phải từ 1 đến 30 người.', 400);
  }
  if (!Number.isInteger(children) || children < 0 || children > 20) {
    throw new ReservationError('Số trẻ em không hợp lệ.', 400);
  }
  if (!guestName || !guestPhone) {
    throw new ReservationError('Cần họ tên và số điện thoại thực khách để giữ bàn.', 400);
  }

  const holdMinutes = Math.max(5, Number(property?.hold_minutes || 30));

  const created = await transaction(async (run) => {
    await run('select public.expire_holds()');

    const rt = (
      await run<any>(
        'select id, name, max_adults, base_price from public.room_types where id=$1 and property_id=$2 and is_active=true',
        [roomTypeId, property.id]
      )
    ).rows[0];
    if (!rt) throw new ReservationError('Không tìm thấy khu vực bàn phù hợp.', 404);
    if (adults > Number(rt.max_adults)) {
      throw new ReservationError(`Khu vực "${rt.name}" chỉ phục vụ tối đa ${rt.max_adults} khách/bàn.`, 400);
    }

    const freeRoom = (
      await run<any>(
        `select rm.id, rm.code
           from public.rooms rm
          where rm.property_id = $1
            and rm.room_type_id = $2
            and rm.is_active = true
            and rm.status = 'active'
            and not exists (
              select 1
                from public.reservation_rooms rr
                join public.reservations r on r.id = rr.reservation_id
               where rr.room_id = rm.id
                 and (
                   r.status in ('confirmed', 'checked_in')
                   or (r.status = 'pending_payment' and (r.hold_expires_at is null or r.hold_expires_at > now()))
                 )
                 and r.check_in < $4::date
                 and r.check_out > $3::date
            )
          order by rm.code asc
          limit 1
          for update of rm`,
        [property.id, roomTypeId, checkIn, checkOut]
      )
    ).rows[0];

    if (!freeRoom) {
      throw new ReservationError(`Khu vực "${rt.name}" đã kín bàn vào ngày đã chọn.`, 409);
    }

    const packageRate = Number(rt.base_price);
    const total = packageRate * sessions;
    const code = generateBookingCode();
    const res = (
      await run<any>(
        `insert into public.reservations(property_id, conversation_id, code, source, status, check_in, check_out, dining_time, special_requests, adults, children, guest_name, guest_phone, total, hold_expires_at)
         values($1, $2, $3, $4, 'pending_payment', $5::date, $6::date, $7, $8, $9, $10, $11, $12, $13, now() + ($14 || ' minutes')::interval)
         returning *`,
        [
          property.id,
          body?.conversation_id || null,
          code,
          body?.source || 'ai_chat',
          checkIn,
          checkOut,
          diningTime,
          specialRequests,
          adults,
          children,
          guestName,
          guestPhone,
          total,
          String(holdMinutes),
        ]
      )
    ).rows[0];

    await run('insert into public.reservation_rooms(reservation_id, room_id, nightly_rate) values($1, $2, $3)', [
      res.id,
      freeRoom.id,
      packageRate,
    ]);

    return {
      reservation_id: res.id,
      booking_code: res.code,
      code: res.code,
      status: res.status,
      check_in: isoDate(res.check_in) || checkIn,
      check_out: isoDate(res.check_out) || checkOut,
      dining_date: isoDate(res.check_in) || checkIn,
      dining_time: res.dining_time || diningTime,
      special_requests: res.special_requests || specialRequests,
      nights: sessions,
      adults: res.adults,
      children: res.children,
      total: Number(res.total),
      hold_expires_at: res.hold_expires_at,
      room_id: freeRoom.id,
      room_code: freeRoom.code,
      table_code: freeRoom.code,
      room_type_id: rt.id,
      room_name: rt.name,
      zone_name: rt.name,
    };
  });

  if (body?.conversation_id) {
    broadcast('conversation.updated', {
      id: body.conversation_id,
      reservation_id: created.reservation_id,
      reservation_code: created.booking_code,
      reservation_status: created.status,
      reservation_total: created.total,
      dining_date: created.dining_date,
      dining_time: created.dining_time,
    });
  }

  return created;
}
