// Bản khách sạn cũ: giá phòng theo ngày, danh mục phòng / dịch vụ, nhả phòng giữ chỗ quá hạn.
import { query } from '../db.js';
export async function priceStay(roomTypeId: string, checkIn: string, checkOut: string) {
  const rt = (await query<any>('select base_price from public.room_types where id=$1', [roomTypeId])).rows[0];
  if (!rt) throw new Error('ROOM_TYPE_NOT_FOUND');
  const nights = Math.round(
    (Date.parse(checkOut + 'T00:00:00Z') - Date.parse(checkIn + 'T00:00:00Z')) / 86400000,
  );
  if (nights < 1) throw new Error('INVALID_STAY');
  const days = await query<any>(
    `select d::date as day,coalesce(rc.price,$3)::bigint price,coalesce(rc.min_stay,1)::int min_stay,coalesce(rc.closed,false) closed from generate_series($1::date,$2::date-1,interval '1 day') d left join public.rate_calendar rc on rc.room_type_id=$4 and rc.date=d::date`,
    [checkIn, checkOut, rt.base_price, roomTypeId],
  );
  if (days.rows.some((d) => d.closed)) throw new Error('DATES_CLOSED');
  if (Math.max(...days.rows.map((d) => d.min_stay)) > nights) throw new Error('MIN_STAY');
  return { nights, subtotal: days.rows.reduce((s, d) => s + Number(d.price), 0) };
}

// Danh mục phòng / dịch vụ của bản khách sạn cũ (AI lễ tân khách sạn dùng)
export async function listRoomTypes(propertyId: string) {
  return (
    await query<any>(
      'select id room_type_id,name,description,max_adults,base_price,tags,pets_allowed from public.room_types where property_id=$1 and is_active order by base_price',
      [propertyId],
    )
  ).rows;
}
export async function listServices(propertyId: string) {
  return (
    await query<any>('select name,price,unit from public.services where property_id=$1 and is_active', [
      propertyId,
    ])
  ).rows;
}
// Bản khách sạn cũ: nhả phòng giữ chỗ đã quá hạn (server gọi 30 giây / lần)
export async function expireHolds() {
  await query('select public.expire_holds()');
}
