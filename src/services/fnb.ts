// F&B: thực đơn, đặt bàn, đơn món (mang về / giao hàng / tại quán), shipper, QR thanh toán.
// Giá luôn lấy từ thực đơn ở server — AI và khách không tự đặt giá (quy tắc chủ nhà: không giảm giá, không bịa).
import {randomBytes} from 'node:crypto';
import {query} from '../db.js';
import {isIsoDate} from '../utils/security.js';
import {broadcast} from '../channels/events.js';
import {vietQrDataUrl} from './vietqr.js';

export class FnbError extends Error{constructor(message:string,readonly statusCode=400){super(message);}}
const TZ='+07:00';
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode=(prefix:string)=>prefix+'-'+Array.from(randomBytes(6),b=>alphabet[b%alphabet.length]).join('');
const plain=(s:string)=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').replace(/[đĐ]/g,'d').toLowerCase().replace(/\s+/g,' ').trim();
export const FULFILLMENTS=['takeaway','delivery','dine_in'] as const;
export const ORDER_STATUSES=['confirmed','preparing','ready','delivering','completed','cancelled'] as const;
export const BOOKING_STATUSES=['booked','seated','completed','cancelled','no_show'] as const;

async function shop(propertyId:string){
 const r=(await query<any>("select id,name,address,to_char(open_time,'HH24:MI') open_time,to_char(close_time,'HH24:MI') close_time,delivery_fee,bank_bin,bank_account,bank_account_name,bank_name from public.properties where id=$1",[propertyId])).rows[0];
 if(!r)throw new FnbError('Không tìm thấy cửa hàng.',404);return r;
}

export async function getMenu(propertyId:string){
 return (await query<any>('select id,category,name,description,price from public.menu_items where property_id=$1 and is_active order by category,sort,name',[propertyId])).rows.map((m:any)=>({...m,price:Number(m.price)}));
}

// "2026-12-20" + "19:00" → thời điểm theo giờ Việt Nam
export function vnTime(date:string,time:string){
 if(!isIsoDate(date)||!/^([01]?\d|2[0-3]):[0-5]\d$/.test(String(time)))throw new FnbError('Ngày hoặc giờ không hợp lệ (cần YYYY-MM-DD và HH:MM).');
 const t=String(time).padStart(5,'0');const d=new Date(`${date}T${t}:00${TZ}`);if(!Number.isFinite(d.getTime()))throw new FnbError('Ngày hoặc giờ không hợp lệ.');return d;
}
const hhmm=(d:Date)=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',hour12:false}).format(d);
function checkOpen(s:any,when:Date,label:string){
 if(when.getTime()<Date.now()-60_000)throw new FnbError(`${label} không thể ở trong quá khứ.`);
 const t=hhmm(when);if(t<s.open_time||t>s.close_time)throw new FnbError(`Quán mở cửa ${s.open_time}–${s.close_time}; ${label.toLowerCase()} ${t} nằm ngoài giờ mở cửa.`);
}

// Bàn trống: đủ chỗ và không trùng giờ với đặt bàn khác (mỗi lượt giữ bàn 2 tiếng)
export async function checkTables(propertyId:string,date:string,time:string,partySize:number,area?:string){
 const n=Number(partySize);if(!Number.isInteger(n)||n<1||n>50)throw new FnbError('Số người phải từ 1 đến 50.');
 const s=await shop(propertyId);const when=vnTime(date,time);checkOpen(s,when,'Giờ đặt bàn');
 const rows=(await query<any>(`select t.id,t.code,t.area,t.seats from public.dining_tables t
   where t.property_id=$1 and t.is_active and t.seats>=$2 and ($4::text is null or t.area=$4)
   and not exists(select 1 from public.table_bookings b where b.table_id=t.id and b.status in ('booked','seated')
     and tstzrange(b.booked_at,b.booked_at+make_interval(mins=>b.duration_minutes)) && tstzrange($3::timestamptz,$3::timestamptz+interval '120 minutes'))
   order by t.seats,t.code`,[propertyId,n,when.toISOString(),area||null])).rows;
 return {date,time,party_size:n,available:rows.length>0,areas:[...new Set(rows.map((r:any)=>r.area))],tables:rows};
}

export async function bookTable(propertyId:string,b:any){
 if(!String(b.guest_name||'').trim()||!String(b.guest_phone||'').trim())throw new FnbError('Cần họ tên và số điện thoại để giữ bàn.');
 const free=await checkTables(propertyId,b.date,b.time,Number(b.party_size),b.area||undefined);
 const table=free.tables[0];if(!table)throw new FnbError('Khung giờ này đã hết bàn phù hợp, anh/chị chọn giờ khác giúp em ạ.',409);
 const r=(await query<any>(`insert into public.table_bookings(property_id,conversation_id,code,guest_name,guest_phone,party_size,booked_at,table_id,area,notes,source)
   values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`,[propertyId,b.conversation_id||null,makeCode('BAN'),String(b.guest_name).trim(),String(b.guest_phone).trim(),free.party_size,vnTime(b.date,b.time).toISOString(),table.id,table.area,b.notes||null,b.source||'ai_chat'])).rows[0];
 await pinConversation(r.conversation_id,true); // có đặt bàn → ghim hội thoại lên đầu cho tới khi khách đến / huỷ
 const out=bookingPayload({...r,table_code:table.code});broadcast('booking.updated',out);return out;
}

async function pinConversation(conversationId:string|null,pinned:boolean){
 if(!conversationId)return;
 const c=(await query<any>('update public.conversations set is_pinned=$2 where id=$1 returning id,is_pinned,last_message_at',[conversationId,pinned])).rows[0];
 if(c)broadcast('conversation.updated',c);
}

// Ghi chú nội bộ: chỉ hiện trong inbox của nhân viên. Không gửi qua kênh nào, widget của khách không thấy, AI không đọc.
async function staffNote(conversationId:string|null,content:string){
 if(!conversationId)return;
 const m=(await query<any>("insert into public.messages(conversation_id,role,content,direction) values($1,'note',$2,'in') returning id,conversation_id,role,content,direction,delivery_status,attachments,sender_name,created_at",[conversationId,content])).rows[0];
 broadcast('message.created',m);
}

// Món: ưu tiên menu_item_id, nếu không có thì khớp tên (không dấu); giá lấy từ thực đơn
async function priceItems(propertyId:string,items:any[]){
 if(!Array.isArray(items)||!items.length)throw new FnbError('Đơn cần ít nhất một món.');
 const menu=await getMenu(propertyId);const out:any[]=[];
 for(const it of items){
  const qty=Number(it?.qty??it?.quantity??1);if(!Number.isInteger(qty)||qty<1||qty>99)throw new FnbError('Số lượng mỗi món phải từ 1 đến 99.');
  const want=plain(it?.name||'');
  const m=menu.find((x:any)=>x.id===it?.menu_item_id)||menu.find((x:any)=>plain(x.name)===want)||(want.length>=3?menu.find((x:any)=>plain(x.name).includes(want)||want.includes(plain(x.name))):undefined);
  if(!m)throw new FnbError(`Không có món "${it?.name||it?.menu_item_id}" trong thực đơn.`);
  out.push({menu_item_id:m.id,name:m.name,price:m.price,qty,note:it?.note?String(it.note).slice(0,200):undefined});
 }
 return out;
}

export async function createOrder(propertyId:string,b:any){
 const s=await shop(propertyId);
 const fulfillment=FULFILLMENTS.includes(b.fulfillment)?b.fulfillment:'takeaway';
 if(!String(b.guest_name||'').trim()||!String(b.guest_phone||'').trim())throw new FnbError('Cần họ tên và số điện thoại để lên đơn.');
 if(fulfillment==='delivery'&&!String(b.address||'').trim())throw new FnbError('Đơn giao hàng cần địa chỉ nhận hàng.');
 const items=await priceItems(propertyId,b.items);
 let wanted:Date|null=null;if(b.date&&b.time){wanted=vnTime(b.date,b.time);checkOpen(s,wanted,fulfillment==='delivery'?'Giờ giao':'Giờ lấy món');}
 const subtotal=items.reduce((a,x)=>a+x.price*x.qty,0),fee=fulfillment==='delivery'?Number(s.delivery_fee):0;
 const r=(await query<any>(`insert into public.orders(property_id,conversation_id,code,fulfillment,items,subtotal,delivery_fee,total,guest_name,guest_phone,address,wanted_at,notes,source)
   values($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning *`,[propertyId,b.conversation_id||null,makeCode('DON'),fulfillment,JSON.stringify(items),subtotal,fee,subtotal+fee,String(b.guest_name).trim(),String(b.guest_phone).trim(),fulfillment==='delivery'?String(b.address).trim():(b.address||null),wanted?wanted.toISOString():null,b.notes||null,b.source||'ai_chat'])).rows[0];
 const out=orderPayload(r);broadcast('order.updated',out);return out;
}

// Nhân viên cập nhật đơn trong panel: trạng thái, hình thức, địa chỉ, shipper, tiền ship, món
export async function updateOrder(propertyId:string,id:string,b:any){
 const old=(await query<any>('select * from public.orders where id=$1 and property_id=$2',[id,propertyId])).rows[0];if(!old)throw new FnbError('Không tìm thấy đơn.',404);
 const s=await shop(propertyId);const next:any={};
 if(b.status!==undefined){if(!ORDER_STATUSES.includes(b.status))throw new FnbError('Trạng thái đơn không hợp lệ.');next.status=b.status;}
 if(b.fulfillment!==undefined){if(!FULFILLMENTS.includes(b.fulfillment))throw new FnbError('Hình thức không hợp lệ.');next.fulfillment=b.fulfillment;}
 for(const k of ['address','shipper_name','shipper_phone','notes'])if(b[k]!==undefined)next[k]=String(b[k]??'').trim().slice(0,500)||null;
 const items=b.items!==undefined?await priceItems(propertyId,b.items):old.items;
 const fulfillment=next.fulfillment||old.fulfillment;
 if(fulfillment==='delivery'&&!(next.address!==undefined?next.address:old.address))throw new FnbError('Đơn giao hàng cần địa chỉ nhận hàng.');
 if((next.status==='delivering')&&fulfillment==='delivery'&&!(next.shipper_name!==undefined?next.shipper_name:old.shipper_name))throw new FnbError('Chọn shipper trước khi chuyển sang "Đang giao".');
 const subtotal=items.reduce((a:number,x:any)=>a+Number(x.price)*Number(x.qty),0),fee=fulfillment==='delivery'?Number(b.delivery_fee!==undefined?b.delivery_fee:old.fulfillment==='delivery'?old.delivery_fee:s.delivery_fee):0;
 if(b.delivery_fee!==undefined&&!(Number.isInteger(Number(b.delivery_fee))&&Number(b.delivery_fee)>=0&&Number(b.delivery_fee)<=1000000))throw new FnbError('Tiền ship phải từ 0 đến 1.000.000 ₫.');
 if(old.payment_status==='paid'&&subtotal+fee!==Number(old.total))throw new FnbError('Đơn đã thanh toán, không đổi được tổng tiền.',409);
 const r=(await query<any>(`update public.orders set status=coalesce($3,status),fulfillment=$4,address=case when $5::boolean then $6 else address end,
   shipper_name=case when $7::boolean then $8 else shipper_name end,shipper_phone=case when $9::boolean then $10 else shipper_phone end,
   notes=case when $11::boolean then $12 else notes end,items=$13::jsonb,subtotal=$14,delivery_fee=$15,total=$16,updated_at=now()
   where id=$1 and property_id=$2 returning *`,[id,propertyId,next.status||null,fulfillment,'address' in next,next.address??null,'shipper_name' in next,next.shipper_name??null,'shipper_phone' in next,next.shipper_phone??null,'notes' in next,next.notes??null,JSON.stringify(items),subtotal,fee,subtotal+fee])).rows[0];
 const out=orderPayload(r);broadcast('order.updated',out);return out;
}

export async function updateBooking(propertyId:string,id:string,b:any){
 if(b.status!==undefined&&!BOOKING_STATUSES.includes(b.status))throw new FnbError('Trạng thái đặt bàn không hợp lệ.');
 const before=(await query<any>('select status from public.table_bookings where id=$1 and property_id=$2',[id,propertyId])).rows[0];
 const r=(await query<any>(`update public.table_bookings set status=coalesce($3,status),notes=case when $4::boolean then $5 else notes end where id=$1 and property_id=$2 returning *`,[id,propertyId,b.status||null,b.notes!==undefined,b.notes??null])).rows[0];
 if(!r)throw new FnbError('Không tìm thấy đặt bàn.',404);
 // Khách đã đến / huỷ → bỏ ghim; khách đến thì ghi chú nội bộ (khách không thấy).
 if(before.status!==r.status&&(r.status==='seated'||r.status==='cancelled'))await pinConversation(r.conversation_id,false);
 if(before.status!==r.status&&r.status==='seated')await staffNote(r.conversation_id,`✅ Khách đã đến — đặt bàn ${r.code}, ${r.party_size} người.`);
 const t=r.table_id?(await query<any>('select code from public.dining_tables where id=$1',[r.table_id])).rows[0]:null;
 const out=bookingPayload({...r,table_code:t?.code});broadcast('booking.updated',out);return out;
}

// QR VietQR theo số tiền của đơn; nhân viên bấm gửi (không tự gửi)
export async function orderQr(propertyId:string,id:string){
 const o=(await query<any>('select * from public.orders where id=$1 and property_id=$2',[id,propertyId])).rows[0];if(!o)throw new FnbError('Không tìm thấy đơn.',404);
 const s=await shop(propertyId);
 if(!s.bank_bin||!s.bank_account)throw new FnbError('Chưa cấu hình tài khoản ngân hàng của quán.',409);
 const description=o.code.replace(/-/g,'');
 const qr=await vietQrDataUrl({bin:s.bank_bin,account:s.bank_account,amount:Number(o.total),addInfo:description,holder:s.bank_account_name||s.name});
 return {order_id:o.id,code:o.code,amount:Number(o.total),description,qr_data_url:qr,bank:{name:s.bank_name,account:s.bank_account,holder:s.bank_account_name}};
}
export async function markOrder(propertyId:string,id:string,field:'qr_sent'|'paid'){
 const r=(await query<any>(field==='paid'?"update public.orders set payment_status='paid',paid_at=now(),updated_at=now() where id=$1 and property_id=$2 returning *":"update public.orders set payment_status=case when payment_status='paid' then 'paid' else 'qr_sent' end,qr_sent_at=now(),updated_at=now() where id=$1 and property_id=$2 returning *",[id,propertyId])).rows[0];
 if(!r)throw new FnbError('Không tìm thấy đơn.',404);const out=orderPayload(r);broadcast('order.updated',out);return out;
}

export async function latestForConversation(conversationId:string){
 const o=(await query<any>('select * from public.orders where conversation_id=$1 order by created_at desc limit 1',[conversationId])).rows[0];
 const b=(await query<any>('select b.*,t.code table_code from public.table_bookings b left join public.dining_tables t on t.id=b.table_id where b.conversation_id=$1 order by b.created_at desc limit 1',[conversationId])).rows[0];
 return {order:o?orderPayload(o):null,booking:b?bookingPayload(b):null};
}

export function orderPayload(o:any){return {id:o.id,conversation_id:o.conversation_id,code:o.code,fulfillment:o.fulfillment,status:o.status,items:o.items||[],subtotal:Number(o.subtotal),delivery_fee:Number(o.delivery_fee),total:Number(o.total),guest_name:o.guest_name,guest_phone:o.guest_phone,address:o.address,wanted_at:o.wanted_at,shipper_name:o.shipper_name,shipper_phone:o.shipper_phone,payment_status:o.payment_status,qr_sent_at:o.qr_sent_at,paid_at:o.paid_at,notes:o.notes,created_at:o.created_at,updated_at:o.updated_at};}
export function bookingPayload(b:any){return {id:b.id,conversation_id:b.conversation_id,code:b.code,guest_name:b.guest_name,guest_phone:b.guest_phone,party_size:b.party_size,booked_at:b.booked_at,table_code:b.table_code??null,area:b.area,status:b.status,notes:b.notes,created_at:b.created_at};}
