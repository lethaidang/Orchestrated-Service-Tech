import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import type {FastifyInstance} from 'fastify';
import {buildApp} from '../src/server.js';
import {closeDb,initDb,query} from '../src/db.js';

let app:FastifyInstance;let property:any;const keys=['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY'];let saved:(string|undefined)[]=[];
beforeAll(async()=>{saved=keys.map(k=>process.env[k]);keys.forEach(k=>delete process.env[k]);await initDb({memory:true});property=(await query<any>("select * from public.properties where slug='hostia-demo-homestay'")).rows[0];app=await buildApp({initialize:false,property});});
afterAll(async()=>{keys.forEach((k,i)=>{if(saved[i]!==undefined)process.env[k]=saved[i];});await app.close();await closeDb();});
const chat=()=>{const uid='sim-rec-'+crypto.randomUUID();return async(text:string)=>{const r=(await app.inject({method:'POST',url:'/api/v1/inbox/dev/simulate',headers:{'x-staff-token':'demo-staff'},payload:{channel:'messenger',sender_name:'Khách',text,external_user_id:uid}})).json();return String(r.ai_reply?.content||'');};};
const future=(days:number)=>{const d=new Date();d.setDate(d.getDate()+days);return `${d.getDate()}/${d.getMonth()+1}`;};

describe('fallback receptionist keeps the conversation natural',()=>{
 it('does not ask for front/back ID photos when the guest says they have none',async()=>{
  const say=chat();
  const answer=await say('Em không có căn cước công dân ạ');
  expect(answer).toMatch(/không bắt buộc|không có.*(cũng )?không sao|tùy chọn/iu);
  expect(answer).not.toMatch(/gửi.*mặt trước|gửi.*mặt sau|bắt buộc.*CCCD|bắt buộc.*hộ chiếu/iu);
 });
 it('always gives a useful answer to arbitrary guest wording',async()=>{
  const say=chat();
  const short=await say('Tối nay anh em đi 2 người');expect(short).toMatch(/anh\/chị|ngày nhận|ngày trả|đêm/iu);expect(short).not.toMatch(/\bmình\b|\bbạn\b/iu);
  const unknown=await say('Cái con ong bay quanh sân có ảnh hưởng không?');expect(unknown.length).toBeGreaterThan(20);expect(unknown).not.toMatch(/\bmình\b|\bbạn\b/iu);
 });
 it('greets, answers small talk and info questions without demanding dates or a name',async()=>{
  const say=chat();
  const hi=await say('Chào bạn');expect(hi).toContain('chào');expect(hi).not.toMatch(/ngày nào|họ và tên|họ tên/);
  const price=await say('Giá phòng bao nhiêu?');expect(price).toContain('Phòng Đôi Tiêu Chuẩn');expect(price).not.toMatch(/họ và tên|họ tên/);
  const pets=await say('Có cho mang thú cưng không?');expect(pets).toContain('Bungalow');
  const parking=await say('Có chỗ đậu xe ô tô không?');expect(parking).toContain('kiểm tra lại với chủ nhà');expect(parking).not.toContain('địa chỉ');
  const thanks=await say('Cảm ơn nhé');expect(thanks).toContain('không có gì');expect(thanks).not.toMatch(/\bmình\b|\bbạn\b/iu);
  const name=await say('Khách sạn tên gì?');expect(name).toMatch(/chưa có tên|chưa xác nhận|chưa được cập nhật|chuyển.*nhân viên|tên khách sạn/iu);expect(name).not.toMatch(/HostIA|Homestay/iu);
  const avail=await say('Còn phòng không ạ?');expect(avail).toMatch(/ngày/);expect(avail).not.toMatch(/họ tên|họ và tên/);
 });
 it('asks dates briefly after the guest provides only the number of guests',async()=>{
  const say=chat();
  const answer=await say('Đi 2 người');
  expect(answer).toContain('ghi nhận 2 người');
  expect(answer).toContain('ngày nhận phòng');
  expect(answer).toContain('ngày trả phòng');
  expect(answer).not.toMatch(/\bmình\b|\bbạn\b/iu);
 });
 it('books step by step: dates → rooms with prices → pick room → name → phone → nationality → deposit handover',async()=>{
  const say=chat();
  const rooms=await say(`Cho mình đặt ${future(20)} đến ${future(22)} cho 2 người`);expect(rooms).toContain('2 đêm');expect(rooms).toContain('Phòng Đôi Tiêu Chuẩn');expect(rooms).not.toMatch(/họ tên/);
  const pickRoom=await say('Mình lấy phòng đôi tiêu chuẩn');expect(pickRoom).toContain('Phòng Đôi Tiêu Chuẩn');expect(pickRoom).toContain('họ tên và số điện thoại');
  const name=await say('Nguyễn Thị Lan');expect(name).toContain('số điện thoại');expect(name).toContain('Lan');
  const phone=await say('0901234567');expect(phone).toMatch(/Việt Nam hay quốc tịch/);
  const country=await say('Người Việt ạ');expect(country).toContain('mã QR đặt cọc');
  const thanks=await say('Cảm ơn em');expect(thanks).toContain('đã chọn bên em');
 });
 it('answers a question asked mid-booking, then gently comes back to the missing detail',async()=>{
  const say=chat();
  await say(`Đặt ${future(30)} đến ${future(31)} 2 người`);await say('Lấy bungalow');
  const mid=await say('Giờ nhận phòng mấy giờ vậy?');expect(mid).toContain('14:00');expect(mid).toMatch(/họ tên/);
 });
});
