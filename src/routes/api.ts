import type {FastifyInstance} from 'fastify';
import {query} from '../db.js';
import {createHold,ReservationError} from '../services/reservations.js';
import {createPaymentLink,processWebhook,simulatePayment} from '../services/payments.js';
import {processInbound} from '../channels/pipeline.js';
import {SEND_COOLDOWN_MS,takeSendSlot} from '../services/send-cooldown.js';

export async function registerApiRoutes(app:FastifyInstance,property:any,deps:{verifyWebhook?:(body:any)=>Promise<unknown>}={}){
 const auth=(req:any)=>req.headers['x-hostia-key']===property.public_api_key;
 const guard=(req:any,reply:any)=>{if(!auth(req)){reply.code(401).send({error:'Unauthorized'});return false;}return true;};
 app.get('/api/v1/widget/config',async(req,reply)=>{if(!guard(req,reply))return;return {property:{id:property.id,name:property.name,slug:property.slug,address:property.address,check_in_time:property.check_in_time,check_out_time:property.check_out_time,currency:property.currency,palette:{primary:'#123D45',accent:'#C76A42',background:'#F4F2EC'}}};});
 app.post('/api/v1/chat/message',async(req:any,reply)=>{
  if(!guard(req,reply))return;const b=req.body||{};if(!b.message||!b.external_user_id)return reply.code(400).send({error:'Vui lòng nhập nội dung và mã phiên khách.'});
  const remaining=takeSendSlot(`guest:${property.id}:${String(b.external_user_id)}`);
  if(remaining>0){reply.header('retry-after',Math.ceil(remaining/1000)).code(429);return {error:'Vui lòng chờ trước khi gửi tin tiếp theo.',retry_after_ms:remaining};}
  try{const result=await processInbound({propertyId:property.id,channel:'web',channelAccountId:null,externalUserId:String(b.external_user_id),externalMessageId:b.external_message_id?String(b.external_message_id):null,text:String(b.message),senderName:b.guest_name||null,avatarUrl:null,attachments:[],createdAt:new Date()});return {conversation_id:result.conversation.id,message:{role:result.aiReply?'ai':'guest',content:result.aiReply?.content||result.message?.content||''},inbound_message:result.message,ai_reply:result.aiReply,action:result.action};}catch(error:any){return reply.code(400).send({error:error.message});}
 });
 app.get('/api/v1/chat/messages',async(req:any,reply)=>{if(!guard(req,reply))return;const b=req.query||{},id=String(b.conversation_id||''),external=String(b.external_user_id||''),after=Math.max(0,Number(b.after)||0);if(!id||!external)return reply.code(400).send({error:'conversation_id and external_user_id are required'});const c=(await query<any>("select id from public.conversations where id=$1 and property_id=$2 and channel='web' and external_user_id=$3",[id,property.id,external])).rows[0];if(!c)return reply.code(404).send({error:'Conversation not found'});return (await query<any>(`select id,role,content,attachments,created_at from public.messages where conversation_id=$1 and direction='out' and delivery_status is distinct from 'draft' and id>$2 order by id limit 50`,[id,after])).rows;});
 app.post('/api/v1/reservations/hold',async(req:any,reply)=>{if(!guard(req,reply))return;try{return reply.code(201).send(await createHold(property,req.body||{}));}catch(e:any){return reply.code(e instanceof ReservationError?e.statusCode:409).send({error:e.message});}});
 app.post('/api/v1/payments/payos/create-link',async(req:any,reply)=>{if(!guard(req,reply))return;try{return await createPaymentLink(property.id,req.body?.reservation_id,Number(process.env.PORT||3000));}catch(e:any){return reply.code(e.statusCode||502).send({error:e.message});}});
 app.post('/api/v1/payments/payos/webhook',async(req:any,reply)=>{try{return await processWebhook(req.body,deps.verifyWebhook);}catch(e:any){return reply.code(400).send({error:e.message});}});
 app.post('/api/v1/payments/mock/simulate',async(req:any,reply)=>{if(process.env.NODE_ENV==='production')return reply.code(404).send({error:'Not found'});if(!guard(req,reply))return;try{return await simulatePayment(Number(req.body?.order_code));}catch(e:any){return reply.code(400).send({error:e.message});}});
 app.get('/api/v1/reservations/:id/status',async(req:any,reply)=>{if(!guard(req,reply))return;await query('select public.expire_holds()');const r=(await query<any>('select id,code,status,hold_expires_at,check_in,check_out,total from public.reservations where id=$1 and property_id=$2',[(req.params as any).id,property.id])).rows[0];if(!r)return reply.code(404).send({error:'Không tìm thấy đặt phòng.'});return {reservation_id:r.id,booking_code:r.code,status:r.status,hold_expires_at:r.hold_expires_at,check_in:r.check_in,check_out:r.check_out,total:r.total};});
}
