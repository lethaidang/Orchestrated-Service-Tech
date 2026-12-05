import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import type {FastifyInstance} from 'fastify';
import {buildApp} from '../src/server.js';
import {closeDb,initDb,query} from '../src/db.js';
import {guestLanguage,isClearlyEnglish,detectGuestLanguage} from '../src/services/profile.js';
import {translateMessageInBackground} from '../src/services/translation.js';
import {mockAgent,guestQuestions} from '../src/services/agent.js';
import {getSummary,refreshSummary} from '../src/services/summary.js';
import {inboxEvents} from '../src/channels/events.js';

let app:FastifyInstance;let property:any;
beforeAll(async()=>{await initDb({memory:true});property=(await query<any>("select id,name,slug,address,timezone,currency,check_in_time,check_out_time,hold_minutes,max_discount_pct,public_api_key from public.properties where slug='hostia-demo-homestay'")).rows[0];app=await buildApp({initialize:false,property});});
afterAll(async()=>{await app.close();await closeDb();});

describe('conversation summary and language detection',()=>{
 it('defaults to Vietnamese for ASCII typed Vietnamese and needs clear English evidence',()=>{
  expect(isClearlyEnglish('toi muon dat phong hom nay')).toBe(false);
  expect(isClearlyEnglish('yes')).toBe(false);
  expect(isClearlyEnglish('Hello, I am looking for a room')).toBe(true);
  expect(detectGuestLanguage('안녕하세요')).toBe('ko');expect(detectGuestLanguage('你好')).toBe('zh');expect(detectGuestLanguage('こんにちは')).toBe('ja');expect(detectGuestLanguage('Hello, I need a room')).toBe('en');expect(detectGuestLanguage('Xin chào, tôi cần phòng')).toBe('vi');
 });
 it('stores a translated message after save and skips translation without a key',async()=>{
  const c=(await query<any>("insert into public.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",[property.id,'translate-'+crypto.randomUUID()])).rows[0];
  const m=(await query<any>("insert into public.messages(conversation_id,role,content,direction) values($1,'guest','안녕하세요','in') returning *",[c.id])).rows[0];
  const keys=['ANTHROPIC_API_KEY','OPENAI_API_KEY','GEMINI_API_KEY'],saved=keys.map(k=>process.env[k]);keys.forEach(k=>process.env[k]='mock-key');
  try{await translateMessageInBackground(m,'ko',async()=> 'Xin chào, tôi có thể giúp gì?');expect((await query<any>('select translation_vi from public.messages where id=$1',[m.id])).rows[0].translation_vi).toBe('Xin chào, tôi có thể giúp gì?');}
  finally{keys.forEach((k,i)=>saved[i]===undefined?delete process.env[k]:process.env[k]=saved[i]!);}
  const prev=keys.map(k=>process.env[k]);keys.forEach(k=>delete process.env[k]);
  try{await translateMessageInBackground(m,'ko',async()=>{throw new Error('must not run');});}finally{keys.forEach((k,i)=>prev[i]===undefined?delete process.env[k]:process.env[k]=prev[i]!);}
 });
 it('answers a Korean discount request with the fixed Korean policy',async()=>{
  const c=(await query<any>("insert into public.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",[property.id,'ko-fixed-'+crypto.randomUUID()])).rows[0];
  await query("insert into public.messages(conversation_id,role,content,direction) values($1,'guest','할인해 주세요','in')",[c.id]);
  const answer=await mockAgent('할인해 주세요',{conversation_id:c.id});expect(answer.content).toBe((guestQuestions as any).ko.fixed);
 });
 it('refreshes and serves a persisted summary with profile through analyze',async()=>{
  const c=(await query<any>("insert into public.conversations(property_id,channel,external_user_id) values($1,'messenger',$2) returning id",[property.id,'summary-'+crypto.randomUUID()])).rows[0];
  await query("insert into public.messages(conversation_id,role,content,direction) values($1,'guest','I am looking for a room for two people?','in')",[c.id]);
  const eventPromise=new Promise<any>(resolve=>inboxEvents.once('event',resolve));const summary=await refreshSummary(c.id);expect(summary).toMatchObject({conversation_id:c.id,intent:'Hỏi thông tin',source:'rules'});expect(summary.questions).toContain('I am looking for a room for two people?');expect(summary.details).toEqual([]);expect(summary.headline).toContain('Khách đang hỏi thông tin');
  const event=await eventPromise;expect(event.name).toBe('summary.updated');expect(event.data.conversation_id).toBe(c.id);
  expect(await getSummary(c.id)).toMatchObject({headline:'Khách đang hỏi thông tin: I am looking for a room for two people.'});
  const analyze=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${c.id}/analyze`,headers:{'x-staff-token':'demo-staff'}});expect(analyze.statusCode).toBe(200);expect(analyze.json()).toHaveProperty('summary');expect(analyze.json()).toHaveProperty('profile');
  const get=await app.inject({method:'GET',url:`/api/v1/inbox/conversations/${c.id}/summary`,headers:{'x-staff-token':'demo-staff'}});expect(get.json().conversation_id).toBe(c.id);
  const suggest=await app.inject({method:'GET',url:`/api/v1/inbox/conversations/${c.id}/suggest`,headers:{'x-staff-token':'demo-staff'}});expect(suggest.json().suggestions).toEqual([]);expect(suggest.json().summary.conversation_id).toBe(c.id);
 });
 it('suggests answering an airport pickup question instead of asking for the guest name',async()=>{
  const c=(await query<any>("insert into public.conversations(property_id,channel,external_user_id) values($1,'messenger',$2) returning id",[property.id,'pickup-'+crypto.randomUUID()])).rows[0];
  await query("insert into public.messages(conversation_id,role,content,direction) values($1,'guest','Homestay có đưa đón sân bay Liên Khương không ạ?','in')",[c.id]);
  const prev=process.env.OPENAI_API_KEY;delete process.env.OPENAI_API_KEY;
  try{const summary=await refreshSummary(c.id);expect(summary.next_action).not.toContain('họ và tên');expect(summary.next_action).toMatch(/đưa đón sân bay/i);expect(summary.next_action).toContain('500.000đ');expect(summary.next_action).toContain('giờ hạ cánh');}
  finally{if(prev!==undefined)process.env.OPENAI_API_KEY=prev;}
 });
 it('gives a concrete answer — never just repeats the guest question back',async()=>{
  const prev=process.env.OPENAI_API_KEY;delete process.env.OPENAI_API_KEY;
  const ask=async(text:string)=>{const c=(await query<any>("insert into public.conversations(property_id,channel,external_user_id) values($1,'messenger',$2) returning id",[property.id,'hint-'+crypto.randomUUID()])).rows[0];await query("insert into public.messages(conversation_id,role,content,direction) values($1,'guest',$2,'in')",[c.id,text]);return (await refreshSummary(c.id)).next_action;};
  try{
   const d=new Date();d.setDate(d.getDate()+20);const dmy=`${d.getDate()}/${d.getMonth()+1}`;
   const avail=await ask(`Ngày ${dmy} còn phòng đôi không ạ?`);expect(avail).toMatch(/^Trả lời: Phòng Đôi Tiêu Chuẩn còn trống/);expect(avail).toContain('đ');
   expect(await ask('Còn phòng không ạ?')).toContain('ngày nhận/trả phòng');
   expect(await ask('Cuối tuần còn phòng không?')).toMatch(/^Trả lời: \d\d\/\d\d→/);
   expect(await ask('Có chỗ đậu xe ô tô không?')).toContain('chỗ đậu xe');
   expect(await ask('Có giảm giá nếu ở 3 đêm không ạ?')).toContain('không áp dụng giảm giá');
   expect(await ask('Mấy giờ nhận phòng vậy?')).toMatch(/^Trả lời: nhận phòng từ \d\d:\d\d/);
   for(const t of ['Có wifi không?','Bên mình có karaoke không?'])expect(await ask(t)).not.toContain(t);
  }finally{if(prev!==undefined)process.env.OPENAI_API_KEY=prev;}
 });
 it('AI answers the airport pickup question naturally instead of asking for dates or the name',async()=>{
  const {mockAgent}=await import('../src/services/agent.js');
  const r:any=await mockAgent('Homestay có đưa đón sân bay Liên Khương không ạ?',{property,conversation_id:null});
  expect(r.content).toContain('500.000đ');expect(r.content).toContain('có muốn em đặt xe đón');expect(r.content).not.toContain('giờ hạ cánh');expect(r.content).not.toContain('họ và tên');expect(r.handled).toBe(true);
 });
 it('runs the pickup flow step by step: price → guest agrees → details → noted',async()=>{
  const uid='sim-pickup-'+crypto.randomUUID();const say=async(text:string)=>(await app.inject({method:'POST',url:'/api/v1/inbox/dev/simulate',headers:{'x-staff-token':'demo-staff'},payload:{channel:'messenger',sender_name:'Pickup Guest',text,external_user_id:uid}})).json();
  const keys=['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY'],saved=keys.map(k=>process.env[k]);keys.forEach(k=>delete process.env[k]);
  try{
   const a=await say('Homestay có đưa đón sân bay Liên Khương không ạ?');expect(a.ai_reply.content).toContain('500.000đ');expect(a.ai_reply.content).not.toContain('giờ hạ cánh');
   const s1=await refreshSummary(a.conversation_id);expect(s1.next_action).toContain('chờ khách xác nhận có đặt xe đón');expect(s1.next_action).not.toMatch(/[“"].*\?/);
   const b=await say('Có ạ, đặt giúp mình nhé');expect(b.ai_reply.content).toContain('giờ hạ cánh');expect(b.ai_reply.content).not.toContain('họ và tên');
   const prof=(await query<any>('select id_consent_at from public.guest_profiles where conversation_id=$1',[a.conversation_id])).rows[0];expect(prof?.id_consent_at??null).toBeNull();
   const c=await say('Ngày 15/12, 14h30, 2 người');expect(c.ai_reply.content).toContain('ghi nhận');
   const s2=await refreshSummary(a.conversation_id);expect(s2.next_action).toContain('Sắp xếp xe đón');
   const uid2=uid+'-no';const d=(await app.inject({method:'POST',url:'/api/v1/inbox/dev/simulate',headers:{'x-staff-token':'demo-staff'},payload:{channel:'messenger',sender_name:'G2',text:'Có đưa đón sân bay không?',external_user_id:uid2}})).json();expect(d.ai_reply.content).toContain('500.000đ');
   const e=(await app.inject({method:'POST',url:'/api/v1/inbox/dev/simulate',headers:{'x-staff-token':'demo-staff'},payload:{channel:'messenger',sender_name:'G2',text:'Thôi mắc quá, mình tự đi Grab',external_user_id:uid2}})).json();expect(e.ai_reply.content).toContain('không sao');
  }finally{keys.forEach((k,i)=>{if(saved[i]!==undefined)process.env[k]=saved[i];});}
 });
});
