import {randomBytes,randomUUID} from 'node:crypto';
import {query,transaction} from '../db.js';
import {priceStay} from '../pricing.js';

export class ReservationError extends Error { constructor(message:string,readonly statusCode=400){super(message);} }
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function bookingCode(){const bytes=randomBytes(8);return 'HOSTIA-'+Array.from(bytes,b=>alphabet[b%alphabet.length]).join('');}
function sqlCode(e:any){return e?.code??e?.cause?.code;}

export async function createHold(property:any,b:any,options:{codeGenerator?:()=>string;allocateRoom?:(run:any,reservation:any,body:any)=>Promise<unknown>;holdMinutes?:number;source?:'ai_chat'|'staff'}={}){
  const ci=String(b.check_in??''),co=String(b.check_out??'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(ci)||!/^\d{4}-\d{2}-\d{2}$/.test(co)||!Number.isFinite(Date.parse(ci+'T00:00:00Z'))||!Number.isFinite(Date.parse(co+'T00:00:00Z'))||co<=ci)
    throw new ReservationError('Ngày nhận phòng và trả phòng không hợp lệ.');
  if(ci<new Date().toISOString().slice(0,10))throw new ReservationError('Ngày nhận phòng không thể ở trong quá khứ.');
  const adults=Number(b.adults),children=Number(b.children??0);
  if(!Number.isInteger(adults)||adults<1||!Number.isInteger(children)||children<0)throw new ReservationError('Số người lớn/trẻ em không hợp lệ.');
  const rt=(await query<any>('select id,max_adults,max_children from public.room_types where id=$1 and property_id=$2 and is_active=true',[b.room_type_id,property.id])).rows[0];
  if(!rt)throw new ReservationError('Hạng phòng không thuộc cơ sở lưu trú này.');
  if(adults>rt.max_adults||children>rt.max_children)throw new ReservationError('Số khách vượt quá sức chứa của hạng phòng.');
  let price;try{price=await priceStay(b.room_type_id,ci,co);}catch(e:any){throw new ReservationError(e.message==='MIN_STAY'?'Thời gian lưu trú ngắn hơn số đêm tối thiểu.':e.message==='DATES_CLOSED'?'Ngày đã chọn đang đóng bán.':'Ngày lưu trú không hợp lệ.');}
  const discount=0;
  for(let allocationAttempt=0;allocationAttempt<2;allocationAttempt++){
    for(let codeAttempt=0;codeAttempt<4;codeAttempt++){
      try{return await transaction(async run=>{
        await run('select public.expire_holds()');
        const guest=await run<any>(`insert into public.guests(property_id,full_name,phone,email,notes) values($1,$2,$3,$4,$5)
          on conflict (property_id,phone) do update set full_name=excluded.full_name,email=excluded.email,notes=excluded.notes returning id`,[property.id,b.guest_name||null,b.guest_phone||null,b.guest_email||null,b.notes||null]);
        const holdMinutes=Number(options.holdMinutes)||Number(property.hold_minutes)||15;
        const reservation=await run<any>(`insert into public.reservations(property_id,code,guest_id,conversation_id,source,status,check_in,check_out,adults,children,subtotal,discount,total,hold_expires_at)
          values($1,$2,$3,$4,$13,'pending_payment',$5,$6,$7,$8,$9,$10,$11,now()+($12::text||' minutes')::interval)
          returning id,code,total,hold_expires_at`,[property.id,(options.codeGenerator||bookingCode)(),guest.rows[0].id,b.conversation_id??null,ci,co,adults,children,price.subtotal,discount,price.subtotal-discount,holdMinutes,options.source||'ai_chat']);
        if(options.allocateRoom)await options.allocateRoom(run,reservation.rows[0],b);
        else await run('select public.hold_room_for_type($1,$2,daterange($3::date,$4::date,\'[)\'),$5)',[reservation.rows[0].id,b.room_type_id,ci,co,reservation.rows[0].total]);
        const secondsRemaining=Math.max(0,Math.ceil((Date.parse(reservation.rows[0].hold_expires_at)-Date.now())/1000));
        return {reservation_id:reservation.rows[0].id,booking_code:reservation.rows[0].code,subtotal:price.subtotal,discount,total:reservation.rows[0].total,hold_expires_at:reservation.rows[0].hold_expires_at,seconds_remaining:secondsRemaining};
      });}catch(e:any){if(sqlCode(e)==='23505'&&codeAttempt<3)continue;if((sqlCode(e)==='23P01'||String(e.message).includes('NO_ROOM_AVAILABLE'))&&allocationAttempt===0)break;if(String(e.message).includes('NO_ROOM_AVAILABLE'))throw new ReservationError('Phòng vừa được người khác giữ. Vui lòng chọn lại.',409);throw e;}
    }
  }
  throw new ReservationError('Phòng vừa được người khác giữ. Vui lòng chọn lại.',409);
}
