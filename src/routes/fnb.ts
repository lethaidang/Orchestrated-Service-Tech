// API F&B cho panel bên phải (nhân viên): thực đơn, đơn món, đặt bàn, shipper, QR thanh toán.
// Muốn thêm tính năng (vd. nối Grab/Ahamove) thì thêm route ở đây và logic ở src/services/fnb.ts.
import {safeEqual} from '../utils/security.js';
import type {FastifyInstance} from 'fastify';
import {query} from '../db.js';
import {broadcast} from '../channels/events.js';
import {sendOutbound,sendStaffAttachment} from '../channels/pipeline.js';
import {storeMedia} from '../services/media.js';
import {suggestPlaces,deliveryQuote,SHIP_PRICE,withBrowserHelp} from '../services/maps.js';

export const BILL_CAPTION='Dạ em gửi anh/chị mã QR kèm theo bill ở bên dưới, anh/chị xem xét rồi thanh toán giúp em ạ.';
// Tin nhắn gửi khách khi nhân viên bấm "Đã nhận tiền"
export const PAID_MESSAGE='Dạ em đã nhận được khoản thanh toán của mình rồi nha.\nHiện chúng em đã lên món cho mình nha, anh/chị vui lòng đợi để gửi món đến mình ạ.';
import {FnbError,getMenu,checkTables,bookTable,createOrder,updateOrder,updateBooking,orderQr,markOrder,latestForConversation} from '../services/fnb.js';

export async function registerFnbRoutes(app:FastifyInstance,property:any){
 const staff=(r:any,p:any)=>{const token=process.env.STAFF_TOKEN||(process.env.NODE_ENV==='production'?'':'demo-staff');if(!token||!safeEqual(r.headers['x-staff-token'],token)){p.code(401).send({error:'Unauthorized'});return false;}return true;};
 const conv=async(id:string)=>(await query<any>('select * from public.conversations where id=$1 and property_id=$2',[id,property.id])).rows[0];
 // lỗi nghiệp vụ (FnbError) → 4xx kèm thông báo tiếng Việt cho panel
 const run=async(p:any,fn:()=>Promise<any>)=>{try{return await fn();}catch(e:any){if(e instanceof FnbError)return p.code(e.statusCode).send({error:e.message});throw e;}};

 app.get('/api/v1/inbox/menu',async(r:any,p)=>{if(!staff(r,p))return;return getMenu(property.id);});
 const shopRow=async()=>(await query<any>("select name,address,to_char(open_time,'HH24:MI') open_time,to_char(close_time,'HH24:MI') close_time,delivery_fee from public.properties where id=$1",[property.id])).rows[0];
 app.get('/api/v1/inbox/shop',async(r:any,p)=>{if(!staff(r,p))return;return {...await shopRow(),ship_price:SHIP_PRICE};});
 // Bản đồ giao hàng (OpenStreetMap): gợi ý địa chỉ khách → quãng đường từ quán + tiền ship theo kiểu Grab
 app.get('/api/v1/inbox/maps/suggest',async(r:any,p)=>{if(!staff(r,p))return;return run(p,()=>suggestPlaces(String(r.query?.q||'')));});
 app.get('/api/v1/inbox/maps/quote',async(r:any,p)=>{if(!staff(r,p))return;return run(p,()=>deliveryQuote(String(r.query?.place_id||''),String(r.query?.address||'')));});
 // bản đồ chặn máy chủ → trả {need:[link]} (mã 502); trình duyệt lấy giúp rồi gửi lại {fetched:{link:json}} qua POST
 const helped=async(p:any,fetched:any,fn:()=>Promise<any>)=>run(p,async()=>{const out:any=await withBrowserHelp(fetched,fn);return out&&out.need?p.code(502).send(out):out;});
 app.post('/api/v1/inbox/maps/suggest',async(r:any,p)=>{if(!staff(r,p))return;return helped(p,r.body?.fetched,()=>suggestPlaces(String(r.body?.q||'')));});
 app.post('/api/v1/inbox/maps/quote',async(r:any,p)=>{if(!staff(r,p))return;return helped(p,r.body?.fetched,()=>deliveryQuote(String(r.body?.place_id||''),String(r.body?.address||'')));});

 // đơn + đặt bàn mới nhất của cuộc chat (panel hiện sau khi nhân viên bấm "Tích hợp")
 app.get('/api/v1/inbox/conversations/:id/fnb',async(r:any,p)=>{if(!staff(r,p))return;const c=await conv(r.params.id);if(!c)return p.code(404).send({error:'Conversation not found'});return latestForConversation(c.id);});

 app.post('/api/v1/inbox/conversations/:id/orders',async(r:any,p)=>{if(!staff(r,p))return;const c=await conv(r.params.id);if(!c)return p.code(404).send({error:'Conversation not found'});return run(p,async()=>p.code(201).send(await createOrder(property.id,{...(r.body||{}),conversation_id:c.id,source:'staff'},{delivery_fee:r.body?.delivery_fee,delivery_km:r.body?.delivery_km})));});
 app.patch('/api/v1/inbox/orders/:id',async(r:any,p)=>{if(!staff(r,p))return;return run(p,()=>updateOrder(property.id,r.params.id,r.body||{}));});
 // Nhân viên bấm "Đã nhận tiền" → đánh dấu đã thanh toán và nhắn khách đơn đã lên thành công (chỉ lần đầu, bấm lại không nhắn trùng).
 app.post('/api/v1/inbox/orders/:id/paid',async(r:any,p)=>{if(!staff(r,p))return;return run(p,async()=>{
  const before=(await query<any>('select payment_status from public.orders where id=$1 and property_id=$2',[r.params.id,property.id])).rows[0];
  const order=await markOrder(property.id,r.params.id,'paid');
  const c=before&&before.payment_status!=='paid'&&order.conversation_id?await conv(order.conversation_id):null;
  if(c)await sendOutbound(c,PAID_MESSAGE,'staff',null);
  return order;});});
 app.get('/api/v1/inbox/orders/:id/qr',async(r:any,p)=>{if(!staff(r,p))return;return run(p,()=>orderQr(property.id,r.params.id));});

 // Gửi ảnh bill (QR + chi tiết đơn, panel vẽ sẵn để nhân viên xem trước) cho khách — chỉ khi nhân viên bấm "Gửi khách".
 app.post('/api/v1/inbox/orders/:id/send-bill',async(r:any,p)=>{if(!staff(r,p))return;return run(p,async()=>{
  const mime=String(r.headers['content-type']||'').split(';')[0].trim().toLowerCase(),data=Buffer.isBuffer(r.body)?r.body:Buffer.alloc(0);
  if(!['image/png','image/jpeg'].includes(mime)||!data.length||data.length>8*1024*1024)throw new FnbError('Ảnh bill không hợp lệ (PNG/JPEG, tối đa 8 MB).',415);
  const o=(await query<any>('select id,code,conversation_id from public.orders where id=$1 and property_id=$2',[r.params.id,property.id])).rows[0];if(!o)throw new FnbError('Không tìm thấy đơn.',404);
  const c=o.conversation_id?await conv(o.conversation_id):null;if(!c)throw new FnbError('Đơn không gắn với cuộc chat nào.',409);
  const media=await storeMedia(property.id,c.id,data,mime,`bill-${o.code}.${mime==='image/png'?'png':'jpg'}`);
  const message=await sendStaffAttachment(c,media,BILL_CAPTION);
  if(message.delivery_status==='failed')throw new FnbError('Gửi bill cho khách không thành công: '+(message.error||'lỗi kênh'),502);
  const order=await markOrder(property.id,o.id,'qr_sent');
  return {message,order};
 });});

 // Gửi QR thanh toán cho khách — chỉ khi nhân viên bấm (quy tắc chủ nhà)
 app.post('/api/v1/inbox/orders/:id/send-qr',async(r:any,p)=>{if(!staff(r,p))return;return run(p,async()=>{
  const qr=await orderQr(property.id,r.params.id);
  const o=(await query<any>('select conversation_id from public.orders where id=$1',[qr.order_id])).rows[0];const c=o?.conversation_id?await conv(o.conversation_id):null;
  if(!c)throw new FnbError('Đơn không gắn với cuộc chat nào.',409);
  const amount=qr.amount.toLocaleString('vi-VN')+' ₫';
  const text=`Dạ em gửi mã QR thanh toán đơn ${qr.code}: ${amount}. Nội dung chuyển khoản: ${qr.description}. Quán xác nhận ngay khi nhận được tiền ạ.`;
  let message;
  if(c.channel==='web'){
   const att=[{type:'payment',action:'DISPLAY_PAYMENT',qr_data_url:qr.qr_data_url,amount:qr.amount,description:qr.description,bank:qr.bank}];
   message=(await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,sender_name) values($1,'staff',$2,'out','sent',$3::jsonb,'Nhân viên') returning id,conversation_id,role,content,direction,delivery_status,attachments,sender_name,created_at`,[c.id,text,JSON.stringify(att)])).rows[0];
   await query('update public.conversations set last_message_at=now(),last_message_preview=$2 where id=$1',[c.id,text.slice(0,120)]);
   broadcast('message.created',message);
  }else message=await sendOutbound(c,`${text} ${qr.bank.name||''} ${qr.bank.account||''} ${qr.bank.holder||''}`.trim(),'staff',null);
  const order=await markOrder(property.id,qr.order_id,'qr_sent');
  return {message,order};
 });});

 app.get('/api/v1/inbox/tables',async(r:any,p)=>{if(!staff(r,p))return;const {date,time,party_size,area}=r.query||{};return run(p,()=>checkTables(property.id,date,time,Number(party_size),area||undefined));});
 app.post('/api/v1/inbox/conversations/:id/bookings',async(r:any,p)=>{if(!staff(r,p))return;const c=await conv(r.params.id);if(!c)return p.code(404).send({error:'Conversation not found'});return run(p,async()=>p.code(201).send(await bookTable(property.id,{...(r.body||{}),conversation_id:c.id,source:'staff'})));});
 app.patch('/api/v1/inbox/bookings/:id',async(r:any,p)=>{if(!staff(r,p))return;return run(p,()=>updateBooking(property.id,r.params.id,r.body||{}));});
}
