// API F&B cho panel bên phải (nhân viên): thực đơn, đơn món, đặt bàn, shipper, QR thanh toán.
// Muốn thêm tính năng (vd. nối Grab/Ahamove) thì thêm route ở đây và logic ở src/services/fnb.ts.
import {safeEqual} from '../utils/security.js';
import type {FastifyInstance} from 'fastify';
import {query} from '../db.js';
import {broadcast} from '../channels/events.js';
import {sendOutbound} from '../channels/pipeline.js';
import {FnbError,getMenu,checkTables,bookTable,createOrder,updateOrder,updateBooking,orderQr,markOrder,latestForConversation} from '../services/fnb.js';

export async function registerFnbRoutes(app:FastifyInstance,property:any){
 const staff=(r:any,p:any)=>{const token=process.env.STAFF_TOKEN||(process.env.NODE_ENV==='production'?'':'demo-staff');if(!token||!safeEqual(r.headers['x-staff-token'],token)){p.code(401).send({error:'Unauthorized'});return false;}return true;};
 const conv=async(id:string)=>(await query<any>('select * from public.conversations where id=$1 and property_id=$2',[id,property.id])).rows[0];
 // lỗi nghiệp vụ (FnbError) → 4xx kèm thông báo tiếng Việt cho panel
 const run=async(p:any,fn:()=>Promise<any>)=>{try{return await fn();}catch(e:any){if(e instanceof FnbError)return p.code(e.statusCode).send({error:e.message});throw e;}};

 app.get('/api/v1/inbox/menu',async(r:any,p)=>{if(!staff(r,p))return;return getMenu(property.id);});
 app.get('/api/v1/inbox/shop',async(r:any,p)=>{if(!staff(r,p))return;return (await query<any>("select name,address,to_char(open_time,'HH24:MI') open_time,to_char(close_time,'HH24:MI') close_time,delivery_fee from public.properties where id=$1",[property.id])).rows[0];});

 // đơn + đặt bàn mới nhất của cuộc chat (panel hiện sau khi nhân viên bấm "Tích hợp")
 app.get('/api/v1/inbox/conversations/:id/fnb',async(r:any,p)=>{if(!staff(r,p))return;const c=await conv(r.params.id);if(!c)return p.code(404).send({error:'Conversation not found'});return latestForConversation(c.id);});

 app.post('/api/v1/inbox/conversations/:id/orders',async(r:any,p)=>{if(!staff(r,p))return;const c=await conv(r.params.id);if(!c)return p.code(404).send({error:'Conversation not found'});return run(p,async()=>p.code(201).send(await createOrder(property.id,{...(r.body||{}),conversation_id:c.id,source:'staff'})));});
 app.patch('/api/v1/inbox/orders/:id',async(r:any,p)=>{if(!staff(r,p))return;return run(p,()=>updateOrder(property.id,r.params.id,r.body||{}));});
 app.post('/api/v1/inbox/orders/:id/paid',async(r:any,p)=>{if(!staff(r,p))return;return run(p,()=>markOrder(property.id,r.params.id,'paid'));});
 app.get('/api/v1/inbox/orders/:id/qr',async(r:any,p)=>{if(!staff(r,p))return;return run(p,()=>orderQr(property.id,r.params.id));});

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
