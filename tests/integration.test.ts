import {describe,it,expect} from 'vitest';
import {extractProfile,normalizePhone} from '../src/services/profile.js';
import {crc16ccitt,buildVietQrPayload} from '../src/services/vietqr.js';
import {escapeHtml,renderAgreement} from '../src/templates/agreement.js';
import {mockAgent,guestQuestions} from '../src/services/agent.js';
import {legalAgreement} from '../src/templates/legal.js';
import {depositAmount,depositReference} from '../src/services/payments.js';

describe('ChatOS guest profile and payments',()=>{
 it('extracts names, international and Vietnamese phones, countries and ID type',()=>{
  expect(extractProfile('Tên mình là Nguyễn An, số +1 415 555 2671, mình từ Mỹ dùng passport')).toMatchObject({full_name:'Nguyễn An',phone:'+14155552671',country:'US',id_type:'passport'});
  expect(normalizePhone('0912 345 678')).toBe('+84912345678');
  expect(extractProfile('Mình là Hana, quốc tịch Nhật, CCCD')).toMatchObject({full_name:'Hana',country:'JP',id_type:'cccd'});
 });
 it('protects the CRC-16/CCITT-FALSE known vector and emits a valid VietQR checksum',()=>{
  expect(crc16ccitt('123456789')).toBe('29B1');
  const payload=buildVietQrPayload({bin:'970436',account:'0000000000',amount:123000,addInfo:'BOOK123 COC',holder:'HOSTIA DEMO HOMESTAY'});
  expect(payload.endsWith(crc16ccitt(payload.slice(0,-4)))).toBe(true);
  expect(payload).toContain('5406123000');
  expect(buildVietQrPayload({bin:'970436',account:'0000000000',amount:123000,addInfo:'BOOK123 COC',holder:'Nguyễn Văn A'})).toBe('00020101021238540010A00000072701240006970436011000000000000208QRIBFTTA530370454061230005802VN5912NGUYEN VAN A6007VIETNAM62150811BOOK123 COC63043968');
  expect(buildVietQrPayload({bin:'970436',account:'0000000000',amount:123000,addInfo:depositReference('BOOK-123','Nguyễn Văn A'),holder:'HOSTIA'})).toContain('62240820BOOK123 NGUYEN');
  expect(depositReference('HIA-7K2Q9','Nguyễn Văn A')).toBe('HIA7K2Q9 NGUYEN VAN A');
  expect(depositReference('HIA-7K2Q9','Nguyễn Văn A With An Extremely Long Name')).toBe('HIA7K2Q9 NGUYEN VAN A WIT');
  expect(depositAmount(1700000,30)).toBe(510000);expect(depositAmount(100001,30)).toBe(31000);
 });
 it('escapes guest values in public agreement HTML',()=>{
  const html=renderAgreement({full_name:'<script>alert(1)</script>',property_name:'Inn',property_address:'Address',phone:'123',country:'VN',id_type:'cccd',booking_code:'B1',check_in:'2026-12-01',check_out:'2026-12-02',adults:2,total:1000,currency:'VND'},'token');
  expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');expect(html).not.toContain('<script>alert(1)</script>');expect(escapeHtml('A & B')).toBe('A &amp; B');
  for(let i=1;i<=7;i++)expect(html).toContain(`${i}.`);expect(html).not.toContain('{{');
 });
 it('uses the approved fixed-price response and does not negotiate',async()=>{const answer=await mockAgent('Cho mình xin giảm giá',{});expect(answer.content).toBe(guestQuestions.vi.fixed);expect(answer.action.type).toBe('NONE');});
 it('xin giảm theo % / bớt tiền cũng là xin giảm giá — không gửi thực đơn',async()=>{
  for(const ask of ['Giảm 20% được không quán','10% được không shop','Bớt cho mình 20k nha','bớt giá chút đi quán'])expect((await mockAgent(ask,{})).content,ask).toBe(guestQuestions.vi.fixed);
 });
 it('khách viết tắt / không dấu / gõ dư chữ: hiểu như viết đủ',async()=>{
  const {expandShort}=await import('../src/services/extract.js');
  expect(expandShort('ko dc j z')).toBe('khong duoc gi vay');
  expect(expandShort('Phở bò bn tiền vậy shop')).toBe('pho bo bao nhieu tien vay shop');
  expect(expandShort('bn ơi cho mik hỏi')).toBe('ban oi cho minh hoi');
  expect(expandShort('mún đặt bàn 7h30 tối nay cho 4 ng')).toBe('muon dat ban 7 gio 30 toi nay cho 4 nguoi');
  expect(expandShort('bớt 20k đc ko')).toBe('bot 20k duoc khong'); // "20k" vẫn là 20 nghìn
  expect(expandShort('okkkk')).toBe('ok');
  for(const ask of ['bớt 20k đc ko','giam gia dc hok shop'])expect((await mockAgent(ask,{})).content,ask).toBe(guestQuestions.vi.fixed);
  expect((await mockAgent('tks nhìu nha',{})).content).toContain('không có gì');
  expect((await mockAgent('quán mở cửa mấy h',{property:{open_time:'07:00:00',close_time:'22:00:00'}})).content).toMatch(/07:00/);
  const {menuMatches}=await import('../src/services/agent.js');const menu=[{name:'Cà phê sữa đá',price:35000},{name:'Phở bò tái',price:65000},{name:'Gỏi cuốn tôm thịt (3 cuốn)',price:45000},{name:'Trà đào cam sả',price:45000}];
  expect(menuMatches(expandShort('cho mik 2 cf sua da'),menu).map((m:any)=>m.name)).toEqual(['Cà phê sữa đá']);
  expect(menuMatches(expandShort('pho bo bn tien'),menu).map((m:any)=>m.name)).toEqual(['Phở bò tái']);
  expect(menuMatches(expandShort('goi cuon 2 phan'),menu).map((m:any)=>m.name)).toEqual(['Gỏi cuốn tôm thịt (3 cuốn)']);
  expect(menuMatches(expandShort('tra sua co ko'),menu)).toEqual([]); // không có trà sữa → không bịa món
 });
 it('does not render or create a guest agreement without owner legal template',async()=>{expect(await legalAgreement({},'token')).toBeNull();});
});
