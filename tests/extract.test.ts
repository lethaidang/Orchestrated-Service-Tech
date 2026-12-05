import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import type {FastifyInstance} from 'fastify';
import {buildApp} from '../src/server.js';
import {closeDb,initDb,query} from '../src/db.js';
import {extractFromChat,findCountry} from '../src/services/extract.js';
import {inferDates} from '../src/services/agent.js';

const rooms=[{room_type_id:'r-doi',name:'Phòng Đôi Tiêu Chuẩn',max_adults:2,tags:['đôi','tiêu chuẩn','ban công']},{room_type_id:'r-gd',name:'Phòng Gia Đình view đồi',max_adults:4,tags:['gia đình','view đồi','rộng']},{room_type_id:'r-bg',name:'Bungalow có bồn tắm',max_adults:2,tags:['bungalow','bồn tắm','riêng tư']}];
const g=(content:string)=>({role:'guest',content}),ai=(content:string)=>({role:'ai',content});

describe('chat extraction for the Tích hợp panel',()=>{
 it('reads short answers in context and keeps real Vietnamese names intact',()=>{
  const ex=extractFromChat([ai('Mình cho em xin họ tên và số điện thoại người nhận phòng nhé ạ.'),g('Nguyễn Tuấn Anh'),ai('Cho em xin số điện thoại nhé ạ.'),g('0901 234 567'),ai('Anh/chị là người Việt Nam hay quốc tịch khác ạ?'),g('Hàn Quốc')],rooms,inferDates);
  expect(ex).toMatchObject({full_name:'Nguyễn Tuấn Anh',phone:'+84901234567',country:'KR',id_type:'passport'});
  expect(extractFromChat([g('Mình tên Nhật Minh, sđt 0912345678')],rooms,inferDates)).toMatchObject({full_name:'Nhật Minh',phone:'+84912345678'});
  expect(extractFromChat([g('Họ tên: trần thị hồng nhung')],rooms,inferDates).full_name).toBe('Trần Thị Hồng Nhung');
 });
 it('does not mistake ordinary words for names or nationalities',()=>{
  const ex=extractFromChat([g('Mình là người Việt nhé'),g('Khách hàng cập nhật giúp mình lịch nhé'),ai('Cho em xin họ tên ạ'),g('Giờ nhận phòng mấy giờ vậy?')],rooms,inferDates);
  expect(ex.full_name).toBeUndefined();expect(ex.country).toBe('VN');
  expect(findCountry('cập nhật thông tin khách hàng')).toBeUndefined();
  expect(findCountry('I am from Japan')).toBe('JP');expect(findCountry('Vietnamese',true)).toBe('VN');
 });
 it('takes stay dates, people and the chosen room; later corrections win',()=>{
  const ex=extractFromChat([g('Cho mình đặt 20/12 đến 22/12 cho 2 người'),ai('Dạ bên em còn ạ: ... Anh/chị ưng phòng nào em giữ luôn nhé'),g('Lấy phòng gia đình nha'),g('À đi 3 người nhé'),g('Số mình 0901234567'),g('Nhầm, số đúng là 0987654321')],rooms,inferDates);
  expect(ex.check_in_date).toMatch(/-12-20$/);expect(ex.check_out_date).toMatch(/-12-22$/);expect(ex.adults).toBe(3);expect(ex.room_type_id).toBe('r-gd');expect(ex.phone).toBe('+84987654321');
 });
 it('ignores flight dates while arranging an airport pickup',()=>{
  const ex=extractFromChat([g('Đặt 20/12 đến 22/12 2 người'),ai('Anh/chị gửi giúp em: ngày đến, giờ hạ cánh và số người đi cùng nhé ạ.'),g('Bay ngày 19/12 lúc 14h30')],rooms,inferDates);
  expect(ex.check_in_date).toMatch(/-12-20$/);
 });
});

let app:FastifyInstance;let property:any;const keys=['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY'];let saved:(string|undefined)[]=[];
beforeAll(async()=>{saved=keys.map(k=>process.env[k]);keys.forEach(k=>delete process.env[k]);await initDb({memory:true});property=(await query<any>("select * from public.properties where slug='hostia-demo-homestay'")).rows[0];app=await buildApp({initialize:false,property});});
afterAll(async()=>{keys.forEach((k,i)=>{if(saved[i]!==undefined)process.env[k]=saved[i];});await app.close();await closeDb();});
const future=(days:number)=>{const d=new Date();d.setDate(d.getDate()+days);return {dm:`${d.getDate()}/${d.getMonth()+1}`,iso:`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};};

describe('Tích hợp fills the whole panel from a real chat',()=>{
 it('fills name, phone, nationality, ID type, dates, people and room — never overwriting staff edits',async()=>{
  const uid='sim-int-'+crypto.randomUUID(),a=future(15),b=future(17);
  const say=async(text:string)=>(await app.inject({method:'POST',url:'/api/v1/inbox/dev/simulate',headers:{'x-staff-token':'demo-staff'},payload:{channel:'messenger',sender_name:'Khách',text,external_user_id:uid}})).json();
  const first=await say(`Cho mình đặt ${a.dm} đến ${b.dm} cho 2 người`);const id=first.conversation_id;
  await say('Mình lấy bungalow');await say('Lê Hoàng Việt');await say('0901234567');await say('Người Việt ạ');
  const r=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/analyze`,headers:{'x-staff-token':'demo-staff'},payload:{}});
  expect(r.statusCode).toBe(200);const p=r.json().profile;
  const bungalow=(await query<any>("select id from public.room_types where name='Bungalow có bồn tắm'")).rows[0].id;
  expect(p).toMatchObject({full_name:'Lê Hoàng Việt',phone:'+84901234567',country:'VN',id_type:'cccd',check_in_date:a.iso,check_out_date:b.iso,adults:2,room_type_id:bungalow});
  // Lễ tân sửa tay tên → bấm Tích hợp lại không bị ghi đè.
  await app.inject({method:'PUT',url:`/api/v1/inbox/conversations/${id}/profile`,headers:{'x-staff-token':'demo-staff'},payload:{full_name:'Lê Hoàng Việt (VIP)'}});
  const again=(await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/analyze`,headers:{'x-staff-token':'demo-staff'},payload:{}})).json().profile;
  expect(again.full_name).toBe('Lê Hoàng Việt (VIP)');
 });
});
