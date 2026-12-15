import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {closeDb,initDb} from '../src/db.js';
import {buildApp} from '../src/server.js';
import {assertSafeExternalUrl,isIsoDate,safeEqual} from '../src/utils/security.js';
import {vnTime} from '../src/services/fnb.js';

let app:any;
const H={'x-staff-token':'demo-staff'};
beforeAll(async()=>{await initDb({memory:true});app=await buildApp({initialize:false} as any);});
afterAll(async()=>{await app?.close();await closeDb();});

describe('bảo mật: đầu vào và token',()=>{
 it('so sánh token: đúng/sai/khác kiểu',()=>{
  expect(safeEqual('demo-staff','demo-staff')).toBe(true);
  expect(safeEqual('demo-staff','demo-stafx')).toBe(false);
  expect(safeEqual('demo','demo-staff')).toBe(false);
  expect(safeEqual(undefined,'demo-staff')).toBe(false);
 });

 it('ngày/giờ phải có thật',()=>{
  expect(isIsoDate('2028-02-29')).toBe(true);
  expect(isIsoDate('2026-02-31')).toBe(false);
  expect(isIsoDate('2026-2-3')).toBe(false);
  expect(()=>vnTime('2026-02-31','19:00')).toThrow('không hợp lệ');
  expect(()=>vnTime('2030-01-10','25:00')).toThrow('không hợp lệ');
  expect(vnTime('2030-01-10','9:05').toISOString()).toBe('2030-01-10T02:05:00.000Z');
 });

 it('chặn tải file từ localhost, mạng nội bộ, http và URL có mật khẩu',async()=>{
  for(const u of ['http://example.com/a.mp3','https://localhost/a','https://127.0.0.1/a','https://10.0.0.5/a','https://192.168.1.2/a','https://169.254.169.254/latest','https://[::1]/a','https://user:pw@example.com/a','https://printer.local/a'])
   await expect(assertSafeExternalUrl(u),u).rejects.toThrow();
  expect((await assertSafeExternalUrl('https://8.8.8.8/a')).hostname).toBe('8.8.8.8');
 });

 it('ID sai định dạng → 400, không phải 500',async()=>{
  for(const url of ['/api/v1/inbox/conversations/not-a-uuid/messages','/api/v1/inbox/conversations/not-a-uuid/handoff','/api/v1/inbox/conversations/not-a-uuid/fnb','/api/v1/inbox/conversations/not-a-uuid/profile']){
   const r=await app.inject({url,headers:H});expect(r.statusCode,url).toBe(400);expect(r.json().error).toBe('Mã không hợp lệ.');
  }
  expect((await app.inject({method:'PATCH',url:'/api/v1/inbox/bookings/xyz',headers:H,payload:{status:'seated'}})).statusCode).toBe(400);
 });

 it('token sai vẫn bị chặn 401 ở mọi nhóm API',async()=>{
  const bad={'x-staff-token':'demo-stafx'};
  for(const url of ['/api/v1/inbox/conversations','/api/v1/inbox/menu','/api/v1/inbox/conversations/00000000-0000-4000-8000-000000000000/profile'])
   expect((await app.inject({url,headers:bad})).statusCode,url).toBe(401);
  expect((await app.inject({url:'/api/v1/widget/config',headers:{'x-hostia-key':'wrong'}})).statusCode).toBe(401);
 });
});
