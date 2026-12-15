import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import type {FastifyInstance} from 'fastify';
import {buildApp} from '../src/server.js';
import {closeDb,initDb,query} from '../src/db.js';
import {inboxEvents} from '../src/channels/events.js';
import fs from 'node:fs/promises';
import {findMedia} from '../src/services/media.js';
import {createHash} from 'node:crypto';

let app:FastifyInstance;let property:any;
const auth={'x-hostia-key':''};
async function post(url:string,payload:any){return app.inject({method:'POST',url,headers:{...auth},payload});}
beforeAll(async()=>{await initDb({memory:true});property=(await query<any>("select id,name,slug,address,timezone,currency,check_in_time,check_out_time,hold_minutes,max_discount_pct,public_api_key from public.properties where slug='hostia-demo-homestay'")).rows[0];auth['x-hostia-key']=property.public_api_key;app=await buildApp({initialize:false,property});});
afterAll(async()=>{await app.close();await closeDb();});

describe('ChatOST inbox routes',()=>{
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
 it('lưu hồ sơ khách (có địa chỉ), phát sự kiện và giữ giá trị nhân viên đã nhập',async()=>{
  const id=(await query<any>("insert into public.conversations(property_id,channel,external_user_id) values($1,'zalo',$2) returning id",[property.id,'profile-'+crypto.randomUUID()])).rows[0].id,H={'x-staff-token':'demo-staff'};
  const ev=new Promise<any>(r=>{const f=(e:any)=>{if(e.name==='profile.updated'&&e.data.conversation_id===id){inboxEvents.off('event',f);r(e.data);}};inboxEvents.on('event',f);});
  const put=await app.inject({method:'PUT',url:'/api/v1/inbox/conversations/'+id+'/profile',headers:H,payload:{full_name:'Lan',phone:'0912345678',country:'VN',address:'12 Trần Phú, Đà Lạt'}});
  expect(put.statusCode).toBe(200);expect(put.json()).toMatchObject({full_name:'Lan',phone:'+84912345678',address:'12 Trần Phú, Đà Lạt'});
  expect((await ev).address).toBe('12 Trần Phú, Đà Lạt');
  expect((await app.inject({method:'PUT',url:'/api/v1/inbox/conversations/'+id+'/profile',headers:H,payload:{country:'Vietnam'}})).statusCode).toBe(400);
  expect((await app.inject({method:'GET',url:'/api/v1/inbox/conversations/'+id+'/profile'})).statusCode).toBe(401);
  expect((await app.inject({method:'GET',url:'/api/v1/inbox/conversations/'+id+'/profile',headers:H})).json().full_name).toBe('Lan');
 });
});
