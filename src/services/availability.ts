import { query } from '../db.js';
import { nextIsoDay } from './profile.js';

export async function checkAvailableRooms(
  propertyId: string,
  checkIn: string,
  checkOut: string,
  adults: number,
  children = 0
) {
  const startStr = String(checkIn || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startStr)) {
    throw Object.assign(new Error('Ngày dùng bữa không hợp lệ (YYYY-MM-DD).'), { statusCode: 400 });
  }
  let endStr = String(checkOut || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endStr) || endStr <= startStr) {
    endStr = nextIsoDay(startStr);
  }
  const start = Date.parse(startStr + 'T00:00:00Z');
  const end = Date.parse(endStr + 'T00:00:00Z');
  const sessions = Math.max(1, Math.min(60, Math.round((end - start) / 86400000)));

  await query('select public.expire_holds()');

  const sql = `
    select rt.id as room_type_id,
           rt.name,
           rt.description,
           rt.max_adults,
           rt.max_children,
           rt.base_price,
           rt.tags,
           rt.pets_allowed,
           count(rm.id) filter (
             where rm.is_active = true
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
                    and r.check_in < $3::date
                    and r.check_out > $2::date
               )
           )::int as available_rooms
      from public.room_types rt
      left join public.rooms rm on rm.room_type_id = rt.id and rm.property_id = rt.property_id
     where rt.property_id = $1
       and rt.is_active = true
       and rt.max_adults >= $4
     group by rt.id
    having count(rm.id) filter (
             where rm.is_active = true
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
                    and r.check_in < $3::date
                    and r.check_out > $2::date
               )
           ) > 0
     order by rt.base_price asc
  `;
  const rows = (await query<any>(sql, [propertyId, startStr, endStr, Math.max(1, Number(adults) || 1)])).rows;
  return rows.map((r: any) => {
    const base = Number(r.base_price);
    const total = base * sessions;
    return {
      room_type_id: r.room_type_id,
      name: r.name,
      description: r.description,
      max_adults: Number(r.max_adults),
      max_children: Number(r.max_children),
      base_price: base,
      tags: r.tags || [],
      pets_allowed: Boolean(r.pets_allowed),
      available_rooms: Number(r.available_rooms),
      available_tables: Number(r.available_rooms),
      nights: sessions,
      subtotal: total,
      total_price: total,
      children: Number(children) || 0,
    };
  });
}
