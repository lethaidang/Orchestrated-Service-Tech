import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import type {FastifyInstance} from 'fastify';
import {buildApp} from '../src/server.js';
import {closeDb,initDb,query} from '../src/db.js';
import {createHold} from '../src/services/reservations.js';
import {inferDates} from '../src/services/agent.js';
import {mergeProfile,storeImage,purgePrivateFiles} from '../src/services/profile.js';
import {inboxEvents} from '../src/channels/events.js';
import {processInbound} from '../src/channels/pipeline.js';
import {advanceGuestJourney} from '../src/channels/pipeline.js';
import fs from 'node:fs/promises';
import {findMedia} from '../src/services/media.js';
import {createHash} from 'node:crypto';

let app:FastifyInstance;let property:any;let key='';
const future=(plus:number)=>{const d=new Date();d.setUTCDate(d.getUTCDate()+plus);return d.toISOString().slice(0,10);};
const range=(n:number)=>({check_in:future(n),check_out:future(n+2)});
const auth={'x-hostia-key':''};
async function post(url:string,payload:any){return app.inject({method:'POST',url,headers:{...auth},payload});}
async function makePayment(slot:number){const stay=range(5+slot*3);const type='20000000-0000-4000-8000-000000000001';const hold=await post('/api/v1/reservations/hold',{...stay,room_type_id:type,adults:2,children:0,guest_name:'Test Guest',guest_phone:`0888000${String(slot).padStart(4,'0')}`});expect(hold.statusCode).toBe(201);const reservation=hold.json();const p=await post('/api/v1/payments/payos/create-link',{reservation_id:reservation.reservation_id});expect(p.statusCode).toBe(200);return {reservation,payment:p.json()};}
beforeAll(async()=>{await initDb({memory:true});property=(await query<any>("select id,name,slug,address,timezone,currency,check_in_time,check_out_time,hold_minutes,max_discount_pct,public_api_key from public.properties where slug='hostia-demo-homestay'")).rows[0];key=property.public_api_key;auth['x-hostia-key']=key;app=await buildApp({initialize:false,property,verifyWebhook:async(body:any)=>{if(body.signature!=='valid')throw new Error('Invalid webhook signature');}});});
afterAll(async()=>{await app.close();await closeDb();});

describe('ChatOST integration routes',()=>{
 it('blocks guest and staff text spam within 4 seconds',async()=>{
  const guest='cooldown-'+crypto.randomUUID();
  const firstGuest=await post('/api/v1/chat/message',{external_user_id:guest,message:'Xin chào'});expect(firstGuest.statusCode).toBe(200);
  const spamGuest=await post('/api/v1/chat/message',{external_user_id:guest,message:'Tin gửi nhanh'});expect(spamGuest.statusCode).toBe(429);expect(spamGuest.json()).toMatchObject({retry_after_ms:expect.any(Number)});
  const id=(await query<any>("insert into public.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",[property.id,'staff-cooldown-'+crypto.randomUUID()])).rows[0].id;
  const staff={'x-staff-token':'demo-staff'};
  const firstStaff=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/messages`,headers:staff,payload:{text:'Chào anh/chị'}});expect(firstStaff.statusCode).toBe(201);
  const spamStaff=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/messages`,headers:staff,payload:{text:'Tin gửi nhanh'}});
  expect(spamStaff.statusCode).toBe(429);
 });
 it('creates deposits without sending, sends the card, restores it by GET and allows re-sending',async()=>{
  const external='deposit-send-'+crypto.randomUUID();
  const id=(await query<any>("insert into public.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",[property.id,external])).rows[0].id,front=crypto.randomUUID();await query("insert into public.guest_profiles(conversation_id,property_id,full_name,phone,country,id_type,id_front_file_id,id_consent_at) values($1,$2,'Nguyen An','+84912345678','VN','passport',$3,now())",[id,property.id,front]);
  const stay=range(45),res=crypto.randomUUID();await query("insert into public.reservations(id,property_id,conversation_id,code,source,status,check_in,check_out,adults,children,subtotal,discount,total) values($1,$2,$3,$4,'staff','confirmed',$5,$6,1,0,100000,0,100000)",[res,property.id,id,'CARD-'+crypto.randomUUID().slice(0,5),stay.check_in,stay.check_out]);
  const headers={'x-staff-token':'demo-staff'},before=(await query<any>('select count(*)::int n from public.messages where conversation_id=$1',[id])).rows[0].n;
  expect((await app.inject({method:'GET',url:`/api/v1/inbox/conversations/${id}/deposit`,headers})).statusCode).toBe(404);
  const created=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/deposit`,headers});expect(created.statusCode).toBe(200);expect(created.json()).toMatchObject({status:'created',guest_name:'Nguyen An'});expect((await query<any>('select count(*)::int n from public.messages where conversation_id=$1',[id])).rows[0].n).toBe(before);
  const data=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.from('card')]).toString('base64');let depositEvent:any;const listener=(e:any)=>{if(e.name==='deposit.sent')depositEvent=e;};inboxEvents.on('event',listener);
  const sent=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/deposit/send`,headers,payload:{image_data_url:`data:image/png;base64,${data}`}});inboxEvents.off('event',listener);expect(sent.statusCode,sent.body).toBe(200);expect(sent.json().status).toBe('sent');expect(sent.json().message.attachments[0]).toMatchObject({action:'DISPLAY_PAYMENT',image_url:sent.json().message.attachments[0].image_url});expect(depositEvent?.data).toMatchObject({conversation_id:id,deposit_id:created.json().deposit_id,image_url:sent.json().message.attachments[0].image_url});
  const media=new URL(sent.json().message.attachments[0].image_url,'http://localhost').pathname;const mediaResponse=await app.inject({method:'GET',url:media});expect(mediaResponse.statusCode).toBe(200);expect(mediaResponse.headers['cache-control']).toContain('private');expect(mediaResponse.headers['x-content-type-options']).toBe('nosniff');expect(Buffer.from(mediaResponse.rawPayload)).toEqual(Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.from('card')]));const sentMessages=await query<any>("select content,attachments from public.messages where conversation_id=$1 order by created_at",[id]);expect(sentMessages.rows).toHaveLength(before+1);expect(sentMessages.rows[0].attachments[0]).toMatchObject({type:'payment',action:'DISPLAY_PAYMENT',amount:30000});expect(sentMessages.rows[0].content).toContain('mã QR đặt cọc');expect(sentMessages.rows[0].content).toContain('30.000 ₫');expect(sentMessages.rows[0].content).toContain(sentMessages.rows[0].attachments[0].description);expect(sentMessages.rows.filter((row:any)=>String(row.content)==='Thẻ QR đặt cọc')).toHaveLength(0);const afterSend=await processInbound({propertyId:property.id,channel:'web',channelAccountId:null,externalUserId:external,externalMessageId:`proof-${crypto.randomUUID()}`,text:'Chỗ nào phù hợp để gửi bằng chứng thanh toán?',senderName:'Nguyen An',avatarUrl:null,attachments:[],replyToExternalId:null,createdAt:new Date()});expect(afterSend.aiReply).not.toBeNull();expect(afterSend.aiReply.content.length).toBeGreaterThan(10);const token=media.split('/').at(-1)!;const mediaRow=await findMedia(token);if(mediaRow)await fs.rm(mediaRow.storage_path,{force:true});await query('delete from public.media_files where token=$1',[token]);
  const restored=await app.inject({method:'GET',url:`/api/v1/inbox/conversations/${id}/deposit`,headers});expect(restored.statusCode).toBe(200);expect(restored.json()).toMatchObject({status:'sent',sent_at:expect.any(String),paid:false,image_url:sent.json().message.attachments[0].image_url});
  // owner decision: the "Gửi QR cho khách" button stays — sending again re-posts the QR to the chat
  const beforeResend=(await query<any>('select count(*)::int n from public.messages where conversation_id=$1',[id])).rows[0].n;
  const again=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/deposit/send`,headers});expect(again.statusCode,again.body).toBe(200);expect(again.json().status).toBe('sent');
  expect((await query<any>('select count(*)::int n from public.messages where conversation_id=$1',[id])).rows[0].n).toBeGreaterThan(beforeResend);
 });
 it('authenticates and delivers staff attachments intact with private media headers',async()=>{
  const id=(await query<any>("insert into public.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",[property.id,'staff-media-'+crypto.randomUUID()])).rows[0].id;const raw=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.from('original-image-bytes')]);
  expect((await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/attachments?filename=test.png&caption=hello`,headers:{'content-type':'image/png'},payload:raw})).statusCode).toBe(401);
  const uploaded=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/attachments?filename=test.png&caption=hello`,headers:{'x-staff-token':'demo-staff','content-type':'image/png'},payload:raw});expect(uploaded.statusCode,uploaded.body).toBe(201);const msg=uploaded.json();expect(msg).toMatchObject({role:'staff',content:'hello',attachments:[{type:'image',name:'test.png',mime:'image/png',size:raw.length}]});
  const mediaUrl=msg.attachments[0].url,mediaResp=await app.inject({method:'GET',url:mediaUrl});expect(mediaResp.statusCode).toBe(200);expect(Buffer.from(mediaResp.rawPayload)).toEqual(raw);expect(mediaResp.headers['x-content-type-options']).toBe('nosniff');expect(mediaResp.headers['content-disposition']).toContain('inline');const row=await findMedia(mediaUrl.split('/').at(-1));expect(row).toBeTruthy();expect(createHash('sha256').update(await fs.readFile(row.storage_path)).digest('hex')).toBe(createHash('sha256').update(raw).digest('hex'));
  for(const mime of ['image/jpeg','image/png','image/webp','image/gif','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']){const response=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/attachments?filename=upload.dat`,headers:{'x-staff-token':'demo-staff','content-type':mime},payload:raw});expect(response.statusCode,`${mime}: ${response.body}`).toBe(201);}
  // tin nhắn thoại: lễ tân ghi âm trên trình duyệt (webm/ogg/mp4) → lưu thành tệp audio, khách mở nghe được
  const voice=Buffer.from('fake-opus-voice-bytes');
  for(const mime of ['audio/webm','audio/ogg','audio/mp4']){const r=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/attachments?filename=tin-nhan-thoai-3s.webm`,headers:{'x-staff-token':'demo-staff','content-type':mime},payload:voice});expect(r.statusCode,`${mime}: ${r.body}`).toBe(201);expect(r.json().attachments[0]).toMatchObject({type:'audio',mime});
   const played=await app.inject({method:'GET',url:r.json().attachments[0].url});expect(played.statusCode).toBe(200);expect(played.headers['content-type']).toContain(mime);expect(played.headers['content-disposition']).toContain('inline');expect(Buffer.from(played.rawPayload)).toEqual(voice);}
  const bad=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/attachments?filename=bad.txt`,headers:{'x-staff-token':'demo-staff','content-type':'text/plain'},payload:'bad'});expect(bad.statusCode).toBe(415);
  const large=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/attachments?filename=large.pdf`,headers:{'x-staff-token':'demo-staff','content-type':'application/pdf'},payload:Buffer.alloc(20*1024*1024+1)});expect(large.statusCode).toBe(413);
  for(const f of (await query<any>('select token,storage_path from public.media_files where conversation_id=$1',[id])).rows){await fs.rm(f.storage_path,{force:true});await query('delete from public.media_files where token=$1',[f.token]);}
 });
 async function conversation(ext:string,propertyId=property.id){return (await query<any>("insert into public.conversations(property_id,channel,external_user_id) values($1,'zalo',$2) returning id",[propertyId,ext])).rows[0].id;}
 it('blocks sending a deposit QR after the hold has expired',async()=>{
  const id=await conversation('expired-deposit-'+crypto.randomUUID());
  await query("insert into public.guest_profiles(conversation_id,property_id,full_name,phone,country,id_type,id_consent_at) values($1,$2,'Expired Guest','+84912345678','VN','passport',now())",[id,property.id]);
  const made=await makePayment(6);
  await query("update public.reservations set conversation_id=$1,status='pending_payment',hold_expires_at=now()-interval '1 minute' where id=$2",[id,made.reservation.reservation_id]);
  const sent=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/deposit/send`,headers:{'x-staff-token':'demo-staff'}});
  expect(sent.statusCode).toBe(409);expect(sent.json().error).toContain('hết');
 });
 it('protects private files by staff auth and property, requires image consent and cleans retention',async()=>{const id=await conversation('privacy-'+crypto.randomUUID());await query('insert into public.guest_profiles(conversation_id,property_id) values($1,$2)',[id,property.id]);await expect(storeImage({propertyId:property.id,conversationId:id,kind:'id_front',mime:'image/png',data:Buffer.from('png'),requireConsent:true})).rejects.toMatchObject({statusCode:403});await expect(storeImage({propertyId:property.id,conversationId:id,kind:'id_front',mime:'image/gif',data:Buffer.from('gif')})).rejects.toMatchObject({statusCode:415});await expect(storeImage({propertyId:property.id,conversationId:id,kind:'id_front',mime:'image/png',data:Buffer.alloc(8*1024*1024+1)})).rejects.toMatchObject({statusCode:413});await query('update public.guest_profiles set id_consent_at=now() where conversation_id=$1',[id]);const file=await storeImage({propertyId:property.id,conversationId:id,kind:'id_front',mime:'image/png',data:Buffer.from('small png'),requireConsent:true});const noAuth=await app.inject({method:'GET',url:`/api/v1/inbox/files/${file}`});expect(noAuth.statusCode).toBe(401);const allowed=await app.inject({method:'GET',url:`/api/v1/inbox/files/${file}`,headers:{'x-staff-token':'demo-staff'}});expect(allowed.statusCode).toBe(200);await query('update public.private_files set delete_after=now()-interval \'1 second\' where id=$1',[file]);await purgePrivateFiles();expect((await query<any>('select id from public.private_files where id=$1',[file])).rows).toHaveLength(0);expect((await query<any>('select id_front_file_id from public.guest_profiles where conversation_id=$1',[id])).rows[0].id_front_file_id).toBeNull();
  const slug='other-'+crypto.randomUUID();const other=(await query<any>("insert into public.properties(name,slug,address) values('Other',$1,'Somewhere') returning id",[slug])).rows[0].id,otherConv=await conversation('other-private-'+crypto.randomUUID(),other);const foreign=crypto.randomUUID();await query("insert into public.private_files(id,property_id,conversation_id,kind,mime,bytes,storage_path,sha256) values($1,$2,$3,'id_front','image/png',4,'/none','hash')",[foreign,other,otherConv]);const scoped=await app.inject({method:'GET',url:`/api/v1/inbox/files/${foreign}`,headers:{'x-staff-token':'demo-staff'}});expect(scoped.statusCode).toBe(404);
 });
 it('emits full profile updates, preserves staff values, and blocks deposit/agreement without prerequisites',async()=>{const id=await conversation('profile-events-'+crypto.randomUUID());const eventPromise=new Promise<any>(resolve=>inboxEvents.once('event',resolve));const put=await app.inject({method:'PUT',url:`/api/v1/inbox/conversations/${id}/profile`,headers:{'x-staff-token':'demo-staff'},payload:{full_name:'Staff Name',phone:'0912345678',country:'VN',id_type:'cccd'}});expect(put.statusCode).toBe(200);expect(put.json()).toMatchObject({conversation_id:id,full_name:'Staff Name',phone:'+84912345678',missing:['id_photos']});const ev=await eventPromise;expect(ev.name).toBe('profile.updated');expect(ev.data).toMatchObject({conversation_id:id,full_name:'Staff Name',id_front:null,id_back:null,filled_by:{full_name:'staff'}});await mergeProfile(id,property.id,{full_name:'AI Name'},'ai');expect((await query<any>('select full_name,filled_by from public.guest_profiles where conversation_id=$1',[id])).rows[0].full_name).toBe('Staff Name');const dep=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/deposit`,headers:{'x-staff-token':'demo-staff'}});expect(dep.statusCode).toBe(409);expect(dep.json().error).toBeTruthy();
  const front=crypto.randomUUID();await query('update public.guest_profiles set id_type=\'passport\' where conversation_id=$1',[id]);await query("insert into public.private_files(id,property_id,conversation_id,kind,mime,bytes,storage_path,sha256) values($1,$2,$3,'id_front','image/png',4,'/none','hash')",[front,property.id,id]);await query("update public.guest_profiles set id_front_file_id=$1,id_consent_at=now() where conversation_id=$2",[front,id]);const res=crypto.randomUUID(),d=new Date();d.setUTCDate(d.getUTCDate()+30);const ci=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()+2);const co=d.toISOString().slice(0,10);await query("insert into public.reservations(id,property_id,conversation_id,code,source,status,check_in,check_out,adults,children,subtotal,discount,total) values($1,$2,$3,$4,'staff','confirmed',$5,$6,1,0,100000,0,100000)",[res,property.id,id,'NOLEGAL-'+crypto.randomUUID().slice(0,5),ci,co]);const agreement=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/agreement`,headers:{'x-staff-token':'demo-staff'}});expect(agreement.statusCode).toBe(409);expect(agreement.json().error).toBeTruthy();const unknown=await app.inject({method:'GET',url:'/a/unknown-token'});expect(unknown.statusCode).toBe(404);const acceptToken='accept-'+crypto.randomUUID();await query("insert into public.agreements(property_id,conversation_id,reservation_id,token,status,snapshot,html,html_sha256) values($1,$2,$3,$4,'sent','{}','<p>safe</p>','sha256')",[property.id,id,res,acceptToken]);const accepted=await app.inject({method:'POST',url:`/a/${acceptToken}/accept`,headers:{'user-agent':'integration-test-agent'},payload:{full_name:'Guest Accepted'}});expect(accepted.statusCode).toBe(200);expect((await query<any>('select status,accepted_name,accepted_ip,accepted_user_agent,html_sha256 from public.agreements where token=$1',[acceptToken])).rows[0]).toMatchObject({status:'accepted',accepted_name:'Guest Accepted',accepted_user_agent:'integration-test-agent',html_sha256:'sha256'});const c=(await query<any>('select * from public.conversations where id=$1',[id])).rows[0],journey=await advanceGuestJourney(c,property);expect(journey).toMatchObject({ready:true});expect((await query<any>('select count(*)::int n from public.agreements where conversation_id=$1',[id])).rows[0].n).toBe(1);await query('update public.guest_profiles set full_name=null where conversation_id=$1',[id]);const noName=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/deposit`,headers:{'x-staff-token':'demo-staff'}});expect(noName.statusCode).toBe(409);
 });
});

describe('Fastify reservation/payment routes',()=>{
 it('validates property, capacity, dates, and hold duration through inject',async()=>{
  const bad=await post('/api/v1/reservations/hold',{room_type_id:'20000000-0000-4000-8000-000000000002',...range(4),adults:99,children:0});expect(bad.statusCode).toBe(400);expect(bad.json().error).toMatch(/sức chứa/);
  const past=await post('/api/v1/reservations/hold',{room_type_id:'20000000-0000-4000-8000-000000000001',check_in:'2020-01-01',check_out:'2020-01-02',adults:2});expect(past.statusCode).toBe(400);expect(past.json().error).toMatch(/quá khứ/);
  const reversed=await post('/api/v1/reservations/hold',{room_type_id:'20000000-0000-4000-8000-000000000001',check_in:future(8),check_out:future(7),adults:2});expect(reversed.statusCode).toBe(400);
  const result=await post('/api/v1/reservations/hold',{...range(10),room_type_id:'20000000-0000-4000-8000-000000000001',adults:2,guest_name:'Duration',guest_phone:'08881110000'});expect(result.statusCode).toBe(201);expect(result.json().seconds_remaining).toBeGreaterThan(0);expect(result.json().seconds_remaining).toBeLessThanOrEqual(Number(property.hold_minutes)*60);
 });
 it('verifies signature before consuming the webhook event id',async()=>{
  const {reservation,payment}=await makePayment(1);const payload={code:'00',data:{code:'00',amount:payment.amount,orderCode:payment.order_code,reference:'SIGNATURE-RETRY'},signature:'bad'};
  const rejected=await post('/api/v1/payments/payos/webhook',payload);expect(rejected.statusCode).toBe(400);
  expect((await query<any>("select count(*)::int n from public.webhook_events where event_id='SIGNATURE-RETRY'")).rows[0].n).toBe(0);
  payload.signature='valid';const accepted=await post('/api/v1/payments/payos/webhook',payload);expect(accepted.statusCode,accepted.body).toBe(200);expect(accepted.json().paid,accepted.body).toBe(true);
  expect((await query<any>('select status from public.reservations where id=$1',[reservation.reservation_id])).rows[0].status).toBe('confirmed');
 });
 it('makes webhook processing idempotent for the same PayOS event',async()=>{
  const {reservation,payment}=await makePayment(2);const payload={code:'00',data:{code:'00',amount:payment.amount,orderCode:payment.order_code,reference:'IDEMPOTENT-1'},signature:'valid'};
  const one=await post('/api/v1/payments/payos/webhook',payload);const two=await post('/api/v1/payments/payos/webhook',payload);expect(one.json().paid).toBe(true);expect(two.json().duplicate).toBe(true);
  expect((await query<any>("select count(*)::int n from public.webhook_events where event_id='IDEMPOTENT-1'")).rows[0].n).toBe(1);
  expect((await query<any>('select status from public.reservations where id=$1',[reservation.reservation_id])).rows[0].status).toBe('confirmed');
 });
 it.each([{label:'failed provider code',code:'01',amount:500000},{label:'wrong amount',code:'00',amount:500000}])('does not confirm a reservation for $label',async({label,code,amount},index)=>{
  const {reservation,payment}=await makePayment(label==='failed provider code'?3:4);const payload={code, data:{code,amount,orderCode:payment.order_code,reference:`FAIL-${payment.order_code}`},signature:'valid'};
  const response=await post('/api/v1/payments/payos/webhook',payload);expect(response.json().paid).toBe(false);
  expect((await query<any>('select status from public.reservations where id=$1',[reservation.reservation_id])).rows[0].status).toBe('pending_payment');
  expect((await query<any>('select status from public.payments where order_code=$1',[payment.order_code])).rows[0].status).toBe('failed');
 });
 it('marks a late successful payment payment_after_expiry',async()=>{
  const {reservation,payment}=await makePayment(5);await query("update public.reservations set status='expired' where id=$1",[reservation.reservation_id]);
  const response=await post('/api/v1/payments/payos/webhook',{code:'00',data:{code:'00',amount:payment.amount,orderCode:payment.order_code,reference:'AFTER-EXPIRY'},signature:'valid'});expect(response.json().paid).toBe(true);
  expect((await query<any>('select status from public.reservations where id=$1',[reservation.reservation_id])).rows[0].status).toBe('payment_after_expiry');
 });
});

describe('reservation service retries',()=>{
 it('parses Vietnamese numeric dates, weekday references and this weekend',()=>{
  const numeric=inferDates('2 người từ 12/12 đến 14/12');expect(numeric?.check_in.endsWith('-12-12')).toBe(true);expect(numeric?.check_out.endsWith('-12-14')).toBe(true);
  const saturday=inferDates('tối thứ 7 này');expect(new Date(saturday!.check_in+'T00:00:00Z').getUTCDay()).toBe(6);expect(saturday!.check_out).toBe(futureFrom(saturday!.check_in,1));
  const weekend=inferDates('cuối tuần này');expect(new Date(weekend!.check_in+'T00:00:00Z').getUTCDay()).toBe(6);
 });
 it('retries a colliding booking code',async()=>{
  const stay=range(30);await query(`insert into public.reservations(property_id,code,source,status,check_in,check_out,adults,subtotal,discount,total) values($1,'HOSTIA-COLLIDE','staff','confirmed',$2,$3,2,1,0,1)`,[property.id,stay.check_in,stay.check_out]);
  const codes=['HOSTIA-COLLIDE','HOSTIA-UNIQUE7'];let i=0;const result=await createHold(property,{...stay,room_type_id:'20000000-0000-4000-8000-000000000001',adults:2,guest_name:'Code retry',guest_phone:'08889900001'},{codeGenerator:()=>codes[i++]});expect(result.booking_code).toBe('HOSTIA-UNIQUE7');expect(i).toBe(2);
 });
 it('retries one exclusion violation during room allocation',async()=>{
  const stay=range(35);let allocations=0;const result=await createHold(property,{...stay,room_type_id:'20000000-0000-4000-8000-000000000001',adults:2,guest_name:'Conflict retry',guest_phone:'08889900002'},{allocateRoom:async(run,reservation,b)=>{allocations++;if(allocations===1)throw Object.assign(new Error('collision'),{code:'23P01'});return run('select public.hold_room_for_type($1,$2,daterange($3::date,$4::date,\'[)\'),$5)',[reservation.id,b.room_type_id,b.check_in,b.check_out,reservation.total]);}});expect(result.reservation_id).toBeTruthy();expect(allocations).toBe(2);
 });
});
function futureFrom(value:string,days:number){const d=new Date(value+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
