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

// "Tích hợp": đọc lời khách → món có trong thực đơn + số lượng + hình thức nhận. Chỉ để điền sẵn giỏ, không tạo đơn.
const QTY_WORDS:Record<string,number>={mot:1,hai:2,ba:3,bon:4,tu:4,nam:5,sau:6,bay:7,tam:8,chin:9,muoi:10};
export type OrderDraft={items:{menu_item_id:string;name:string;price:number;qty:number}[]};
export function orderDraftFromText(guestText:string,menu:{id:string;name:string;price:number}[]):OrderDraft{
 let text=' '+plain(guestText)+' ';
 const items:OrderDraft['items']=[];
 for(const m of [...menu].sort((a,b)=>b.name.length-a.name.length)){ // tên dài trước: "phở bò tái" không bị "phở bò" nuốt
  const name=plain(m.name).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const re=new RegExp(`(?:^|[^a-z0-9])(?:(\\d{1,2}|${Object.keys(QTY_WORDS).join('|')})\\s+)?(?:(?:phan|to|ly|coc|dia|suat|chai|lon|bat|hop|mieng)\\s+)?${name}(?![a-z0-9])`,'g');
  let qty=0;for(const hit of text.matchAll(re)){const q=hit[1];qty=q?(Number(q)||QTY_WORDS[q]||1):1;} // lần nhắc cuối là ý cuối của khách
  if(!qty)continue;
  text=text.replace(re,' ');items.push({menu_item_id:m.id,name:m.name,price:Number(m.price),qty:Math.min(99,qty)});
 }
 return {items};
}
// Khách muốn nhận món thế nào (lấy lời nói sau cùng): giao tận nơi / mang về / ăn tại quán; chưa nói → null
export function wantedFulfillment(guestText:string):typeof FULFILLMENTS[number]|null{
 const text=' '+plain(guestText)+' ',last=(re:RegExp)=>{let i=-1;for(const h of text.matchAll(re))i=h.index??i;return i;};
 const ways:[typeof FULFILLMENTS[number],number][]=[['delivery',last(/giao (hang|tan noi|ve|den|toi|qua)|ship(per)?\b|tan noi|deliver/g)],['takeaway',last(/mang ve|lay ve|tu (den|qua) lay|ghe lay|take ?away|pick ?up/g)],['dine_in',last(/an (tai|o) quan|an tai cho|dine in/g)]];
 const best=ways.filter(w=>w[1]>=0).sort((a,b)=>b[1]-a[1])[0];
 return best?best[0]:null;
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

// trusted: tiền ship + km do CODE server đưa vào (nhân viên chọn trên bản đồ, hoặc server tự tính cho đơn AI) — không lấy từ nội dung AI gửi
export async function createOrder(propertyId:string,b:any,trusted:{delivery_fee?:number|null;delivery_km?:number|null}={}){
 const s=await shop(propertyId);
 const fulfillment=FULFILLMENTS.includes(b.fulfillment)?b.fulfillment:'takeaway';
 if(!String(b.guest_name||'').trim()||!String(b.guest_phone||'').trim())throw new FnbError('Cần họ tên và số điện thoại để lên đơn.');
 if(fulfillment==='delivery'&&!String(b.address||'').trim())throw new FnbError('Đơn giao hàng cần địa chỉ nhận hàng.');
 const items=await priceItems(propertyId,b.items);
 let wanted:Date|null=null;if(b.date&&b.time){wanted=vnTime(b.date,b.time);checkOpen(s,wanted,fulfillment==='delivery'?'Giờ giao':'Giờ lấy món');}
 // Tiền ship: có số km đã tính (bản đồ) → dùng phí theo km; chưa tính được → phí mặc định của quán
 const staffFee=trusted.delivery_fee!==undefined&&trusted.delivery_fee!==null?Number(trusted.delivery_fee):null;
 if(staffFee!==null&&!(Number.isInteger(staffFee)&&staffFee>=0&&staffFee<=1000000))throw new FnbError('Tiền ship phải từ 0 đến 1.000.000 ₫.');
 const km=trusted.delivery_km!=null&&Number(trusted.delivery_km)>=0&&Number(trusted.delivery_km)<=1000?Number(trusted.delivery_km):null;
 const subtotal=items.reduce((a,x)=>a+x.price*x.qty,0),fee=fulfillment==='delivery'?(staffFee??Number(s.delivery_fee)):0;
 const r=(await query<any>(`insert into public.orders(property_id,conversation_id,code,fulfillment,items,subtotal,delivery_fee,total,guest_name,guest_phone,address,wanted_at,notes,source,delivery_km)
   values($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning *`,[propertyId,b.conversation_id||null,makeCode('DON'),fulfillment,JSON.stringify(items),subtotal,fee,subtotal+fee,String(b.guest_name).trim(),String(b.guest_phone).trim(),fulfillment==='delivery'?String(b.address).trim():(b.address||null),wanted?wanted.toISOString():null,b.notes||null,b.source||'ai_chat',fulfillment==='delivery'?km:null])).rows[0];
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
 // số km (chọn trên bản đồ); đổi địa chỉ mà không kèm km → xoá km cũ cho khỏi sai
 const km=b.delivery_km===undefined||b.delivery_km===null?null:Number(b.delivery_km);
 if(km!==null&&!(km>=0&&km<=1000))throw new FnbError('Quãng đường không hợp lệ.');
 const r=(await query<any>(`update public.orders set status=coalesce($3,status),fulfillment=$4,address=case when $5::boolean then $6 else address end,
   shipper_name=case when $7::boolean then $8 else shipper_name end,shipper_phone=case when $9::boolean then $10 else shipper_phone end,
   notes=case when $11::boolean then $12 else notes end,items=$13::jsonb,subtotal=$14,delivery_fee=$15,total=$16,
   delivery_km=case when $17::boolean then $18::numeric else delivery_km end,updated_at=now()
   where id=$1 and property_id=$2 returning *`,[id,propertyId,next.status||null,fulfillment,'address' in next,next.address??null,'shipper_name' in next,next.shipper_name??null,'shipper_phone' in next,next.shipper_phone??null,'notes' in next,next.notes??null,JSON.stringify(items),subtotal,fee,subtotal+fee,b.delivery_km!==undefined||'address' in next,km])).rows[0];
 const out=orderPayload(r);broadcast('order.updated',out);return out;
}

export async function updateBooking(propertyId:string,id:string,b:any){
 if(b.status!==undefined&&!BOOKING_STATUSES.includes(b.status))throw new FnbError('Trạng thái đặt bàn không hợp lệ.');
 const before=(await query<any>('select status from public.table_bookings where id=$1 and property_id=$2',[id,propertyId])).rows[0];
 const r=(await query<any>(`update public.table_bookings set status=coalesce($3,status),notes=case when $4::boolean then $5 else notes end where id=$1 and property_id=$2 returning *`,[id,propertyId,b.status||null,b.notes!==undefined,b.notes??null])).rows[0];
 if(!r)throw new FnbError('Không tìm thấy đặt bàn.',404);
 // Khách đã đến / huỷ → bỏ ghim và ghi chú nội bộ (khách không thấy).
 if(before.status!==r.status&&(r.status==='seated'||r.status==='cancelled'))await pinConversation(r.conversation_id,false);
 if(before.status!==r.status&&r.status==='seated')await staffNote(r.conversation_id,`✅ Khách đã đến — đặt bàn ${r.code}, ${r.party_size} người.`);
 if(before.status!==r.status&&r.status==='cancelled')await staffNote(r.conversation_id,`❌ Khách huỷ đặt bàn — ${r.code}, ${r.party_size} người.`);
 const t=r.table_id?(await query<any>('select code from public.dining_tables where id=$1',[r.table_id])).rows[0]:null;
 const out=bookingPayload({...r,table_code:t?.code});broadcast('booking.updated',out);return out;
}

// Nội dung chuyển khoản: TÊN KHÁCH (không dấu) + MÃ ĐƠN, tối đa 25 ký tự (giới hạn VietQR) — cắt bớt tên, luôn giữ đủ mã đơn để đối soát.
export function transferNote(name:string,code:string){
 const c=code.replace(/-/g,'').toUpperCase();
 const n=plain(name).toUpperCase().replace(/[^A-Z0-9 ]/g,'').replace(/\s+/g,' ').trim().slice(0,Math.max(0,24-c.length)).trim();
 return n?`${n} ${c}`:c;
}

// QR VietQR + dữ liệu bill của đơn; nhân viên xem ở panel rồi tự bấm gửi (không tự gửi).
// Tên khách lấy từ "Thông tin khách" (mới nhất, AI/nhân viên vừa sửa) trước, rồi mới tới tên lúc lên đơn.
export async function orderQr(propertyId:string,id:string){
 const o=(await query<any>('select o.*,gp.full_name profile_name from public.orders o left join public.guest_profiles gp on gp.conversation_id=o.conversation_id where o.id=$1 and o.property_id=$2',[id,propertyId])).rows[0];if(!o)throw new FnbError('Không tìm thấy đơn.',404);
 const s=await shop(propertyId);
 if(!s.bank_bin||!s.bank_account)throw new FnbError('Chưa cấu hình tài khoản ngân hàng của quán.',409);
 const customer=String(o.profile_name||o.guest_name||'').trim(),address=String(o.address||'').trim(); // địa chỉ giao của đơn, không lấy địa chỉ trong Thông tin khách
 const items=(o.items||[]) as any[],subtotal=Number(o.subtotal),fee=Number(o.delivery_fee),total=Number(o.total);
 const description=transferNote(customer,o.code);
 const qr=await vietQrDataUrl({bin:s.bank_bin,account:s.bank_account,amount:total,addInfo:description,holder:s.bank_account_name||s.name});
 // Kiểm tra lại bill trước khi gửi khách
 const sumItems=items.reduce((t,x)=>t+Number(x.price)*Number(x.qty),0),delivery=o.fulfillment==='delivery';
 const money=(n:number)=>n.toLocaleString('vi-VN')+' ₫';
 const checks=[
  {ok:!!customer,text:customer?`Tên khách: ${customer}`:'Chưa có tên khách — bấm ✦ Tích hợp hoặc nhập ở Thông tin khách'},
  {ok:sumItems===subtotal,text:`Tổng món: ${money(subtotal)}`+(sumItems===subtotal?'':` (cộng lại được ${money(sumItems)})`)},
  ...(delivery?[{ok:fee>0,text:fee>0?`Tiền ship: ${money(fee)}`:'Tiền ship đang là 0 ₫'},{ok:!!address,text:address?`Giao tới: ${address}`:'Chưa có địa chỉ giao'}]:[]),
  {ok:subtotal+fee===total,text:`Tổng thanh toán: ${money(total)}`+(subtotal+fee===total?'':` (món + ship = ${money(subtotal+fee)})`)},
 ];
 return {order_id:o.id,code:o.code,amount:total,description,qr_data_url:qr,bank:{name:s.bank_name,account:s.bank_account,holder:s.bank_account_name},
  bill:{shop:s.name,customer,fulfillment:o.fulfillment,items:items.map(x=>({name:x.name,qty:Number(x.qty),price:Number(x.price)})),subtotal,delivery_fee:fee,total}, // bill QR không in địa chỉ
  checks,ready:checks.every(c=>c.ok)};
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

export function orderPayload(o:any){return {id:o.id,conversation_id:o.conversation_id,code:o.code,fulfillment:o.fulfillment,status:o.status,items:o.items||[],subtotal:Number(o.subtotal),delivery_fee:Number(o.delivery_fee),total:Number(o.total),guest_name:o.guest_name,guest_phone:o.guest_phone,address:o.address,delivery_km:o.delivery_km==null?null:Number(o.delivery_km),wanted_at:o.wanted_at,shipper_name:o.shipper_name,shipper_phone:o.shipper_phone,payment_status:o.payment_status,qr_sent_at:o.qr_sent_at,paid_at:o.paid_at,notes:o.notes,created_at:o.created_at,updated_at:o.updated_at};}
export function bookingPayload(b:any){return {id:b.id,conversation_id:b.conversation_id,code:b.code,guest_name:b.guest_name,guest_phone:b.guest_phone,party_size:b.party_size,booked_at:b.booked_at,table_code:b.table_code??null,area:b.area,status:b.status,notes:b.notes,created_at:b.created_at};}
