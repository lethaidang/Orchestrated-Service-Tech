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
 it('does not render or create a guest agreement without owner legal template',async()=>{expect(await legalAgreement({},'token')).toBeNull();});
});
