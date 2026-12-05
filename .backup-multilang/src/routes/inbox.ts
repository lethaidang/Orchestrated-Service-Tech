import {integrateConversation} from '../channels/pipeline.js';
import type {FastifyInstance} from 'fastify';
import {query} from '../db.js';
import {inboxEvents,broadcast} from '../channels/events.js';
import {mockInbound,sendOutbound,sendStaffAttachment} from '../channels/pipeline.js';
import {getSummary,refreshSummary} from '../services/summary.js';
import {getProfile,profilePayload,detectGuestLanguage} from '../services/profile.js';
import {MEDIA_TYPES,storeMedia} from '../services/media.js';

export async function registerInboxRoutes(app:FastifyInstance,property:any){
 const staffToken=process.env.STAFF_TOKEN||(process.env.NODE_ENV==='production'?'':'demo-staff');
 const guard=(req:any,reply:any)=>{if(!staffToken||req.headers['x-staff-token']!==staffToken){reply.code(401).send({error:'Unauthorized'});return false;}return true;};
 app.get('/api/v1/inbox/conversations',async(req:any,reply)=>{
  if(!guard(req,reply))return;const {channel,status,q,cursor}=req.query||{};const values:any[]=[property.id];let clause='c.property_id=$1';
  if(channel&&channel!=='all'){values.push(channel);clause+=' and c.channel=$'+values.length;}
  if(['ai','human','review'].includes(status)){values.push(status);clause+=' and c.mode=$'+values.length;}
  if(q){values.push('%'+String(q).replace(/[%_]/g,'\\$&')+'%');clause+=' and (coalesce(c.guest_display_name,\'\') ilike $'+values.length+' or c.external_user_id ilike $'+values.length+' or coalesce(c.last_message_preview,\'\') ilike $'+values.length+')';}
  if(cursor){values.push(cursor);clause+=' and c.last_message_at < $'+values.length+'::timestamptz';}
  values.push(50);
  const sql='select c.id,c.channel,c.channel_account_id,c.external_user_id,c.guest_display_name,c.guest_avatar_url,c.mode,c.is_pinned,c.last_message_preview as preview,c.unread_count,c.last_read_at,c.last_message_at,c.created_at,(select content from public.messages where conversation_id=c.id and role=\'guest\' order by created_at desc,id desc limit 1) guest_language_text,r.id as reservation_id,r.code as reservation_code,r.status as reservation_status,r.total as reservation_total from public.conversations c left join lateral (select id,code,status,total from public.reservations where conversation_id=c.id order by created_at desc limit 1) r on true where '+clause+' order by c.is_pinned desc,c.last_message_at desc nulls last,c.id limit $'+values.length;
  return (await query<any>(sql,values)).rows.map((c:any)=>({...c,guest_language:detectGuestLanguage(c.guest_language_text||'')}));
 });
 app.get('/api/v1/inbox/conversations/:id/messages',async(req:any,reply)=>{
  if(!guard(req,reply))return;const c=await query<any>('select id from public.conversations where id=$1 and property_id=$2',[req.params.id,property.id]);if(!c.rows[0])return reply.code(404).send({error:'Conversation not found'});
  const limit=Math.max(1,Math.min(100,Number(req.query?.limit)||50));const before=req.query?.before;const params:any[]=[req.params.id,limit];const clause=before?' and created_at < $3::timestamptz':'';if(before)params.push(before);
  return (await query<any>('select id,role,content,translation_vi,direction,external_message_id,delivery_status,error,attachments,sender_name,reply_to_message_id,created_at from public.messages where conversation_id=$1'+clause+' order by created_at desc,id desc limit $2',params)).rows.reverse();
 });
 app.post('/api/v1/inbox/conversations/:id/attachments',async(req:any,reply)=>{
  if(!guard(req,reply))return;const conversation=(await query<any>('select * from public.conversations where id=$1 and property_id=$2',[req.params.id,property.id])).rows[0];if(!conversation)return reply.code(404).send({error:'Conversation not found'});
  const mime=String(req.headers['content-type']||'').split(';')[0].trim().toLowerCase(),data=Buffer.isBuffer(req.body)?req.body:Buffer.alloc(0),filename=String(req.query?.filename||'attachment').slice(0,250),caption=String(req.query?.caption||'').slice(0,2000);
  if(!MEDIA_TYPES.has(mime))return reply.code(415).send({error:'Unsupported attachment type'});if(!data.length||data.length>20*1024*1024)return reply.code(413).send({error:'Attachment must be up to 20 MB'});
  try{const media=await storeMedia(property.id,conversation.id,data,mime,filename);const message=await sendStaffAttachment(conversation,media,caption);return reply.code(message.delivery_status==='failed'?502:201).send(message);}catch(e:any){return reply.code(e.statusCode||400).send({error:e.message});}
 });
 app.get('/api/v1/inbox/conversations/:id/suggest',async(req:any,reply)=>{
  if(!guard(req,reply))return;const c=(await query<any>('select id from public.conversations where id=$1 and property_id=$2',[req.params.id,property.id])).rows[0];if(!c)return reply.code(404).send({error:'Conversation not found'});return {suggestions:[],summary:await getSummary(c.id)};
 });
 app.post('/api/v1/inbox/conversations/:id/analyze',async(req:any,reply)=>{
  if(!guard(req,reply))return;const c=(await query<any>('select id from public.conversations where id=$1 and property_id=$2',[req.params.id,property.id])).rows[0];if(!c)return reply.code(404).send({error:'Conversation not found'});
  const summary=await integrateConversation(c.id,property.id);const profile=await getProfile(c.id);return {summary,profile:profile?profilePayload(profile):null};
 });
 app.get('/api/v1/inbox/conversations/:id/summary',async(req:any,reply)=>{
  if(!guard(req,reply))return;const c=(await query<any>('select id from public.conversations where id=$1 and property_id=$2',[req.params.id,property.id])).rows[0];if(!c)return reply.code(404).send({error:'Conversation not found'});const summary=await getSummary(c.id);return summary||reply.code(404).send({error:'Summary not found'});
 });
 app.post('/api/v1/inbox/conversations/:id/messages',async(req:any,reply)=>{
  if(!guard(req,reply))return;const text=String(req.body?.text||'').trim();if(!text)return reply.code(400).send({error:'text is required'});
  const conversation=(await query<any>('select * from public.conversations where id=$1 and property_id=$2',[req.params.id,property.id])).rows[0];if(!conversation)return reply.code(404).send({error:'Conversation not found'});
  let replyTo:number|null=null;if(req.body?.reply_to){const linked=(await query<any>('select id from public.messages where id=$1 and conversation_id=$2',[Number(req.body.reply_to),conversation.id])).rows[0];if(!linked)return reply.code(400).send({error:'reply_to message not found'});replyTo=linked.id;}
  // Lễ tân nhắn lúc nào cũng được. AI chỉ tạm dừng (xem STAFF_PAUSE_MINUTES); hội thoại đã chuyển lễ tân thì trả lại cho AI tự tiếp tục.
  await query("update public.conversations set mode='ai' where id=$1 and mode='human'",[conversation.id]);conversation.mode=conversation.mode==='human'?'ai':conversation.mode;
  const sent=await sendOutbound(conversation,text,'staff',replyTo);return reply.code(sent.delivery_status==='failed'?502:201).send(sent);
 });
 app.post('/api/v1/inbox/conversations/:id/mode',async(req:any,reply)=>{const mode=req.body?.mode;if(!['ai','review','human'].includes(mode))return reply.code(400).send({error:'Invalid mode'});return changeMode(req,reply,property,mode,guard);});
 app.post('/api/v1/inbox/conversations/:id/drafts/:draftId/send',async(req:any,reply)=>{
  if(!guard(req,reply))return;const text=String(req.body?.text||'').trim();if(!text)return reply.code(400).send({error:'text is required'});
  const c=(await query<any>('select * from public.conversations where id=$1 and property_id=$2',[req.params.id,property.id])).rows[0];if(!c)return reply.code(404).send({error:'Conversation not found'});
  // Giữ chỗ nháp trước khi gửi để bấm "Gửi" hai lần không gửi trùng; gửi lỗi thì trả nháp về như cũ.
  const draft=(await query<any>("update public.messages set delivery_status='queued' where id=$1 and conversation_id=$2 and role='ai' and delivery_status='draft' returning *",[req.params.draftId,c.id])).rows[0];if(!draft)return reply.code(404).send({error:'Draft not found'});
  const guest=(await query<any>("select id,content from public.messages where conversation_id=$1 and role='guest' and created_at<=$2 order by created_at desc,id desc limit 1",[c.id,draft.created_at])).rows[0];
  const sent=await sendOutbound(c,text,'staff',null);if(sent.delivery_status==='failed'){await query("update public.messages set delivery_status='draft' where id=$1",[draft.id]);return reply.code(502).send(sent);}
  await query('delete from public.messages where id=$1',[draft.id]);
  await query('insert into public.review_pairs(property_id,conversation_id,guest_message_id,guest_text,ai_draft,staff_text,edited) values($1,$2,$3,$4,$5,$6,$7)',[property.id,c.id,guest?.id||null,guest?.content||'',draft.content,text,text!==draft.content]);
  broadcast('message.deleted',{id:draft.id,conversation_id:c.id});return reply.code(201).send(sent);
 });
 app.delete('/api/v1/inbox/conversations/:id/drafts/:draftId',async(req:any,reply)=>{if(!guard(req,reply))return;const r=await query<any>("delete from public.messages where id=$1 and conversation_id=$2 and role='ai' and delivery_status='draft' returning id",[req.params.draftId,req.params.id]);if(!r.rows[0])return reply.code(404).send({error:'Draft not found'});broadcast('message.deleted',{id:r.rows[0].id,conversation_id:req.params.id});return {deleted:true};});
 app.get('/api/v1/inbox/open-questions',async(req:any,reply)=>{if(!guard(req,reply))return;return (await query<any>("select q.*,c.guest_display_name,c.channel from public.open_questions q join public.conversations c on c.id=q.conversation_id where q.property_id=$1 and q.status='open' order by q.created_at desc",[property.id])).rows;});
 // Lưu câu trả lời của chủ nhà vào kb_chunks; các câu đang mở cùng chủ đề (trừ 'khac') được đóng luôn — chủ nhà chỉ trả lời một lần.
 app.post('/api/v1/inbox/open-questions/:id/answer',async(req:any,reply)=>{if(!guard(req,reply))return;const answer=String(req.body?.answer||'').trim();if(!answer)return reply.code(400).send({error:'answer is required'});
  const q=(await query<any>("select * from public.open_questions where id=$1 and property_id=$2 and status='open'",[req.params.id,property.id])).rows[0];if(!q)return reply.code(404).send({error:'Question not found'});
  const answered=(await query<any>("update public.open_questions set status='answered',answer=$1,answered_at=now() where property_id=$2 and status='open' and (id=$3 or (topic=$4 and topic<>'khac')) returning *",[answer,property.id,q.id,q.topic])).rows;
  await query('insert into public.kb_chunks(property_id,source,content) values($1,$2,$3)',[property.id,'owner_answer:'+q.topic,`[${q.topic}] ${q.question}\n${answer}`]);
  return {...answered.find((x:any)=>x.id===q.id),closed:answered};});
 // Chỉ gửi khi lễ tân bấm "Gửi cho khách".
 app.post('/api/v1/inbox/open-questions/:id/send',async(req:any,reply)=>{if(!guard(req,reply))return;
  const q=(await query<any>("select * from public.open_questions where id=$1 and property_id=$2 and status='answered'",[req.params.id,property.id])).rows[0];if(!q)return reply.code(404).send({error:'Answered question not found'});
  const c=(await query<any>('select * from public.conversations where id=$1',[q.conversation_id])).rows[0];const sent=await sendOutbound(c,q.answer,'staff',null);return reply.code(sent.delivery_status==='failed'?502:201).send(sent);});
 app.post('/api/v1/inbox/conversations/:id/takeover',async(req:any,reply)=>changeMode(req,reply,property,'human',guard));
 app.post('/api/v1/inbox/conversations/:id/release',async(req:any,reply)=>changeMode(req,reply,property,'ai',guard));
 app.post('/api/v1/inbox/conversations/:id/read',async(req:any,reply)=>{
  if(!guard(req,reply))return;const r=await query<any>('update public.conversations set unread_count=0,last_read_at=now() where id=$1 and property_id=$2 returning id,unread_count,last_read_at',[req.params.id,property.id]);if(!r.rows[0])return reply.code(404).send({error:'Conversation not found'});broadcast('conversation.updated',r.rows[0]);return r.rows[0];
 });
 app.post('/api/v1/inbox/conversations/:id/pin',async(req:any,reply)=>{
  if(!guard(req,reply))return;const pinned=req.body?.pinned;if(typeof pinned!=='boolean')return reply.code(400).send({error:'pinned must be a boolean'});
  const r=await query<any>('update public.conversations set is_pinned=$1 where id=$2 and property_id=$3 returning id,is_pinned,last_message_at',[pinned,req.params.id,property.id]);if(!r.rows[0])return reply.code(404).send({error:'Conversation not found'});
  broadcast('conversation.updated',r.rows[0]);return r.rows[0];
 });
 app.delete('/api/v1/inbox/conversations/:id',async(req:any,reply)=>{
  if(!guard(req,reply))return;const r=await query<any>('delete from public.conversations where id=$1 and property_id=$2 returning id',[req.params.id,property.id]);if(!r.rows[0])return reply.code(404).send({error:'Conversation not found'});
  broadcast('conversation.deleted',{id:r.rows[0].id});return {deleted:true,id:r.rows[0].id};
 });
 app.get('/api/v1/inbox/stream',async(req:any,reply)=>{
  if(!guard(req,reply))return;reply.hijack();const raw=reply.raw;raw.writeHead(200,{'content-type':'text/event-stream; charset=utf-8','cache-control':'no-cache, no-transform',connection:'keep-alive','x-accel-buffering':'no'});raw.write(': connected\n\n');
  const once=process.env.NODE_ENV==='test'&&req.query?.once==='1';let ended=false;let heartbeat:any;
  const listener=(event:any)=>{if(ended)return;raw.write('event: '+event.name+'\ndata: '+JSON.stringify(event.data)+'\n\n');if(once){ended=true;inboxEvents.off('event',listener);raw.end();}};
  inboxEvents.on('event',listener);if(!once)heartbeat=setInterval(()=>raw.write(': heartbeat\n\n'),25_000);req.raw.on('close',()=>{ended=true;if(heartbeat)clearInterval(heartbeat);inboxEvents.off('event',listener);});
 });
 if(process.env.NODE_ENV!=='production')app.get('/api/v1/inbox/dev/migrations',async(req:any,reply)=>{if(!guard(req,reply))return;return (await query<any>('select name,applied_at from public.hostia_migrations order by applied_at,name')).rows;});
 if(process.env.NODE_ENV!=='production')app.post('/api/v1/inbox/dev/simulate',async(req:any,reply)=>{
  if(!guard(req,reply))return;const channel=req.body?.channel;if(!['messenger','instagram','zalo','web'].includes(channel))return reply.code(400).send({error:'Unsupported channel'});const sender=String(req.body?.sender_name||'Khách demo').slice(0,120);const text=String(req.body?.text||'').trim();if(!text)return reply.code(400).send({error:'text is required'});
  const external=String(req.body?.external_user_id||('demo-'+channel+'-'+sender.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'-'+Date.now()));const result=await mockInbound(property.id,{channel,externalUserId:external,text,senderName:sender,attachments:req.body?.attachments||[]});return {conversation_id:result.conversation.id,message:result.message,ai_reply:result.aiReply,draft:(result as any).draft||null,action:result.action};
 });
}
async function changeMode(req:any,reply:any,property:any,mode:'ai'|'human'|'review',guard:any){if(!guard(req,reply))return;const r=await query<any>('update public.conversations set mode=$1 where id=$2 and property_id=$3 returning id,mode,unread_count,last_message_preview,last_message_at',[mode,req.params.id,property.id]);if(!r.rows[0])return reply.code(404).send({error:'Conversation not found'});broadcast('conversation.updated',r.rows[0]);return r.rows[0];}
