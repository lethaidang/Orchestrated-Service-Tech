import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import type {FastifyInstance} from 'fastify';
import {buildApp} from '../src/server.js';
import {closeDb,initDb,query} from '../src/db.js';

let app:FastifyInstance;let property:any;const keys=['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY'];let saved:(string|undefined)[]=[];
beforeAll(async()=>{saved=keys.map(k=>process.env[k]);keys.forEach(k=>delete process.env[k]);await initDb({memory:true});property=(await query<any>("select * from public.properties where slug='hostia-demo-homestay'")).rows[0];app=await buildApp({initialize:false,property});});
afterAll(async()=>{keys.forEach((k,i)=>{if(saved[i]!==undefined)process.env[k]=saved[i];});await app.close();await closeDb();});
const chat=()=>{const uid='sim-rec-'+crypto.randomUUID();return async(text:string)=>{const r=(await app.inject({method:'POST',url:'/api/v1/inbox/dev/simulate',headers:{'x-staff-token':'demo-staff'},payload:{channel:'messenger',sender_name:'Khách',text,external_user_id:uid}})).json();return String(r.ai_reply?.content||'');};};

describe('AI dự phòng (không có khoá AI) cho quán F&B',()=>{
 it('đưa thực đơn có giá thật, không giảm giá, chuyển người khi khách yêu cầu',async()=>{
  const say=chat();
  const menu=await say('Quán có món gì vậy em?');expect(menu).toMatch(/Phở bò tái: 65.000đ/);
  expect(await say('Giảm giá cho mình được không?')).toMatch(/giá niêm yết|giảm giá/);
  expect(await say('Cho mình gặp nhân viên')).toMatch(/nhân viên/);
 });
 it('trả lời giờ mở cửa, địa chỉ; hỏi ngày/giờ/số người khi khách muốn đặt bàn; không bịa',async()=>{
  const say=chat();
  expect(await say('Quán mở cửa mấy giờ?')).toMatch(/07:00.*22:00/);
  expect(await say('Địa chỉ quán ở đâu vậy?')).toContain('Đà Lạt');
  expect(await say('Mình muốn đặt bàn')).toMatch(/ngày, giờ.*số người/);
  expect(await say('Quán có chỗ đậu ô tô không?')).toMatch(/chuyển cho nhân viên/);
 });
 it('không hiểu / không trả lời được → báo nhân viên (cờ Cần nhân viên); nhân viên nhắn thì cờ tắt',async()=>{
  const uid='sim-flag-'+crypto.randomUUID(),H={'x-staff-token':'demo-staff'};
  const say=async(text:string)=>(await app.inject({method:'POST',url:'/api/v1/inbox/dev/simulate',headers:H,payload:{channel:'messenger',sender_name:'Khách',text,external_user_id:uid}})).json();
  const hi=await say('Chào em');expect(hi.ai_reply.content).toMatch(/chào/i);
  const flag=async(id:string)=>(await query<any>('select needs_staff_at,needs_staff_reason from public.conversations where id=$1',[id])).rows[0];
  expect((await flag(hi.conversation_id)).needs_staff_at).toBeNull(); // lời chào: không làm phiền nhân viên
  const odd=await say('Hôm qua mình để quên cái áo khoác ở quán');
  expect(odd.ai_reply.content).toMatch(/nhân viên/);expect(odd.ai_reply.content).not.toMatch(/thực đơn/);
  const f=await flag(odd.conversation_id);expect(f.needs_staff_at).not.toBeNull();expect(f.needs_staff_reason).toContain('áo khoác');
  const list=(await app.inject({url:'/api/v1/inbox/conversations',headers:H})).json().find((c:any)=>c.id===odd.conversation_id);expect(list.needs_staff_reason).toContain('áo khoác');
  await app.inject({method:'POST',url:'/api/v1/inbox/conversations/'+odd.conversation_id+'/messages',headers:H,payload:{text:'Dạ quán giữ áo giúp anh/chị rồi ạ.'}});
  expect((await flag(odd.conversation_id)).needs_staff_at).toBeNull();
 });
});
