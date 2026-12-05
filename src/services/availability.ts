import {query} from '../db.js';
import {priceStay} from '../pricing.js';

export async function checkAvailableRooms(propertyId:string,checkIn:string,checkOut:string,adults:number,children=0){
  await query('select public.expire_holds()');
  const result=await query<any>(`select rt.id room_type_id,rt.name,rt.description,rt.max_adults,rt.max_children,rt.base_price,rt.tags,count(r.id)::int room_count
    from public.room_types rt join public.rooms r on r.room_type_id=rt.id and r.is_active
    where rt.property_id=$1 and rt.is_active and rt.max_adults >= $4 and rt.max_children >= $5
    and not exists(select 1 from public.reservation_rooms rr where rr.room_id=r.id and rr.active and rr.stay && daterange($2::date,$3::date,'[)'))
    group by rt.id order by rt.base_price`,[propertyId,checkIn,checkOut,adults,children]);
  const rooms=[];
  for(const room of result.rows){if(!room.room_count)continue;try{const price=await priceStay(room.room_type_id,checkIn,checkOut);rooms.push({...room,...price,total_price:price.subtotal,check_in:checkIn,check_out:checkOut,adults,children});}catch{}}
  return rooms;
}
