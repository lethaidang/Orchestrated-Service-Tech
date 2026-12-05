import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import type {FastifyInstance} from 'fastify';
import {buildApp} from '../src/server.js';
import {closeDb,initDb,query} from '../src/db.js';
import {inferDates} from '../src/services/agent.js';
import {matchRoom} from '../src/services/extract.js';

let app:FastifyInstance;const keys=['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY'];let saved:(string|undefined)[]=[];
beforeAll(async()=>{saved=keys.map(k=>process.env[k]);keys.forEach(k=>delete process.env[k]);await initDb({memory:true});const property=(await query<any>("select * from public.properties where slug='hostia-demo-homestay'")).rows[0];app=await buildApp({initialize:false,property});});
afterAll(async()=>{keys.forEach((k,i)=>{if(saved[i]!==undefined)process.env[k]=saved[i];});await app.close();await closeDb();});
const chat=()=>{const uid='logic-'+crypto.randomUUID();return async(text:string)=>(await app.inject({method:'POST',url:'/api/v1/inbox/dev/simulate',headers:{'x-staff-token':'demo-staff'},payload:{channel:'messenger',sender_name:'Khách',text,external_user_id:uid}})).json();};
const ask=async(text:string)=>(await chat()(text)).ai_reply.content as string;

describe('AI reception logic',()=>{
 it('sends cancel / change requests to staff instead of starting a new booking',async()=>{
  const r=await chat()('Mình muốn huỷ đặt phòng');expect(r.ai_reply.content).toContain('chuyển yêu cầu huỷ');expect(r.ai_reply.content).not.toContain('ngày nào');
  const c=await ask('Cho mình đổi ngày đặt phòng được không?');expect(c).toContain('đổi đặt phòng');expect(c).not.toContain('Phòng Đôi');
 });
 it('answers every question in one message',async()=>{
  const r=await ask('Giá phòng bao nhiêu và có đưa đón sân bay không?');expect(r).toContain('650.000đ');expect(r).toContain('500.000đ');expect(r.trim().endsWith('?')).toBe(true);
 });
 it('replies in English to English guests',async()=>{
  expect(await ask('What time is check-in?')).toMatch(/^Check-in is from 14:00/);
  const r=await ask('Hello, do you have a room for 2 people?');expect(r).toContain("I'm the receptionist");expect(r).toContain('Which dates');
 });
 it('repeats the pickup price when asked again, then goes on to the flight details',async()=>{
  const say=chat();await say('Có đưa đón sân bay không?');
  const p=(await say('Bao nhiêu tiền vậy?')).ai_reply.content;expect(p).toContain('500.000đ');expect(p).not.toContain('Phòng Đôi');
  expect((await say('ok đặt đi')).ai_reply.content).toContain('giờ hạ cánh');
  expect((await say('Ngày 20/12, bay VN123 hạ cánh 10h, 3 người')).ai_reply.content).toContain('xác nhận xe');
 });
 it('answers directions, nearby, deposit, payment, policy and unknown amenities without inventing',async()=>{
  expect(await ask('Đường đến homestay đi thế nào?')).toContain('📍');
  expect(await ask('Đặt cọc bao nhiêu vậy?')).toContain('30%');
  expect(await ask('Chính sách huỷ phòng thế nào?')).toContain('kiểm tra lại với chủ nhà');
  expect(await ask('Có cho hút thuốc không?')).toContain('hút thuốc');
  expect(await ask('Mình đi 4 người có phòng nào hợp không?')).toContain('Phòng Gia Đình');
  expect(await ask('Có phòng view đẹp không ạ?')).toContain('view đồi');
  expect(await ask('Bạn là người hay bot vậy?')).toContain('trợ lý AI');
 });
 it('understands relative dates and nights',()=>{
  const iso=(n:number)=>{const d=new Date();d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
  expect(inferDates('Mình muốn đặt phòng tối nay')).toEqual({check_in:iso(0),check_out:iso(1)});
  expect(inferDates('Mai còn phòng không?')).toEqual({check_in:iso(1),check_out:iso(2)});
  expect(inferDates('Mai Anh đây ạ')).toBeUndefined();
  expect(inferDates('tomorrow, 3 nights')).toEqual({check_in:iso(1),check_out:iso(4)});
 });
 it('does not read "đổi" or "view đồi" as the double room',()=>{
  const rooms:any=[{room_type_id:'d',name:'Phòng Đôi Tiêu Chuẩn',max_adults:2,tags:['đôi']},{room_type_id:'g',name:'Phòng Gia Đình view đồi',max_adults:4,tags:['gia đình','view đồi']}];
  expect(matchRoom(rooms,'cho mình đổi ngày')).toBeUndefined();
  expect(matchRoom(rooms,'lấy phòng đôi')?.room_type_id).toBe('d');
  expect(matchRoom(rooms,'phong doi nhe')?.room_type_id).toBe('d');
 });
});
