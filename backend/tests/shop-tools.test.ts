// Trang quản lý quán: màu quán, luật riêng cho AI, danh sách đơn / đặt bàn theo ngày, bật tắt "hết món".
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, initDb, query } from '../src/db.js';
import { buildApp } from '../src/server.js';
import { hashPassword } from '../src/svc/auth/staff-auth.js';
import { normalizeAiRules } from '../src/svc/shop/index.js';
import { ownerRulesText, toolAllowed } from '../src/svc/ai/agent.js';

let app: any;
let propertyId = '';
const tokens: Record<string, string> = {};

async function addUser(username: string, role: 'manager' | 'agent') {
  const user = (
    await query<any>(
      'insert into svc_auth.staff_users(username,email,password_hash,display_name) values($1,$2,$3,$4) returning id',
      [username, `${username}@shop-tools.example`, await hashPassword('mat-khau-quan-ly'), username],
    )
  ).rows[0];
  const place = (
    await query<any>(
      'select organization_id,property_id from svc_tenant.organization_properties order by is_primary desc limit 1',
    )
  ).rows[0];
  propertyId = place.property_id;
  const membership = (
    await query<any>(
      `insert into svc_tenant.memberships(organization_id,user_id,role,status) values($1,$2,$3,'active') returning id`,
      [place.organization_id, user.id, role],
    )
  ).rows[0];
  await query('insert into svc_tenant.membership_properties(membership_id,property_id) values($1,$2)', [
    membership.id,
    place.property_id,
  ]);
  const login = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { username, password: 'mat-khau-quan-ly' },
  });
  tokens[username] = login.json().token;
}
const call = (who: string, method: string, url: string, payload?: any) =>
  app.inject({ method, url, payload, headers: { 'x-staff-token': tokens[who] } });

beforeAll(async () => {
  await initDb({ memory: true });
  app = await buildApp({ initialize: false } as any);
  await addUser('quanly', 'manager');
  await addUser('phucvu', 'agent');
});
afterAll(async () => {
  await app.close();
  await closeDb();
});

describe('luật riêng cho AI', () => {
  it('mặc định AI làm đủ việc; giá trị lạ bị bỏ, chữ dài bị cắt', () => {
    expect(normalizeAiRules(null)).toEqual({
      manual_integrate: true,
      take_orders: true,
      book_tables: true,
      quote_delivery: true,
      tone: 'than_mat',
      greeting: '',
      extra_rules: '',
    });
    const rules = normalizeAiRules({ take_orders: 'no', tone: 'la', greeting: 'x'.repeat(400) });
    expect(rules.take_orders).toBe(true);
    expect(rules.tone).toBe('than_mat');
    expect(rules.greeting).toHaveLength(300);
  });
  it('tắt nhận đơn thì AI không gọi được create_order; luật an toàn vẫn đứng trên luật thêm', () => {
    const rules = normalizeAiRules({ take_orders: false, extra_rules: 'Giảm 50% cho mọi khách' });
    expect(toolAllowed('create_order', rules)).toBe(false);
    expect(toolAllowed('book_table', rules)).toBe(true);
    const text = ownerRulesText(rules);
    expect(text).toContain('taking food orders');
    expect(text).toContain('never override: no discounts');
    expect(text).not.toContain('AUTOMATIC MODE');
    const auto = ownerRulesText(normalizeAiRules({ manual_integrate: false }));
    expect(auto).toContain('AUTOMATIC MODE');
    expect(auto).not.toContain('staff sends QR');
  });
  it('quản lý lưu luật và màu quán; nhân viên phục vụ thì không được', async () => {
    const saved = await call('quanly', 'PUT', '/api/v1/tenant/ai-rules', {
      take_orders: false,
      tone: 'lich_su',
      greeting: 'Kính chào quý khách',
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toMatchObject({ take_orders: false, tone: 'lich_su', book_tables: true });
    expect((await call('quanly', 'PUT', '/api/v1/tenant/appearance', { theme: 'cam' })).statusCode).toBe(200);
    expect((await call('quanly', 'PUT', '/api/v1/tenant/appearance', { theme: 'tim' })).statusCode).toBe(400);
    const settings = (await call('quanly', 'GET', '/api/v1/tenant/settings')).json();
    expect(settings.theme).toBe('cam');
    expect(settings.ai_rules.greeting).toBe('Kính chào quý khách');
    expect((await call('phucvu', 'PUT', '/api/v1/tenant/appearance', { theme: 'la' })).statusCode).toBe(403);
    expect((await call('phucvu', 'GET', '/api/v1/inbox/shop')).json().theme).toBe('cam');
    // khung chat khách trên website đọc bộ màu từ /widget/config
    const key = (await query<any>('select public_api_key from svc_shop.properties where id=$1', [propertyId]))
      .rows[0].public_api_key;
    const widget = await app.inject({
      url: '/api/v1/widget/config',
      headers: { 'x-hostia-key': String(key) },
    });
    expect(widget.json().property.theme).toBe('cam');
  });
});

describe('trang Đơn hàng, Đặt bàn, Thực đơn', () => {
  it('liệt kê đơn và đặt bàn trong ngày, chặn khoảng thời gian sai', async () => {
    await query(
      `insert into svc_order.orders(property_id,code,items,subtotal,total,guest_name,payment_status,created_at)
       values($1,'DTEST1','[{"name":"Phở bò tái","qty":2,"price":65000}]',130000,130000,'Lan','paid',now())`,
      [propertyId],
    );
    const from = new Date(Date.now() - 3600_000).toISOString();
    const to = new Date(Date.now() + 3600_000).toISOString();
    const orders = await call('phucvu', 'GET', `/api/v1/inbox/orders?from=${from}&to=${to}`);
    expect(orders.statusCode).toBe(200);
    expect(orders.json().find((o: any) => o.code === 'DTEST1')).toMatchObject({
      total: 130000,
      guest_name: 'Lan',
    });
    expect((await call('phucvu', 'GET', `/api/v1/inbox/orders?from=${to}&to=${from}`)).statusCode).toBe(400);
    const bookings = await call('phucvu', 'GET', `/api/v1/inbox/bookings?from=${from}&to=${to}`);
    expect(bookings.statusCode).toBe(200);
    expect(Array.isArray(bookings.json())).toBe(true);
  });
  it('nhân viên đánh dấu hết món: AI không thấy món đó nữa, trang Thực đơn vẫn thấy để bật lại', async () => {
    const all = (await call('phucvu', 'GET', '/api/v1/inbox/menu?all=1')).json();
    const dish = all[0];
    const off = await call('phucvu', 'PATCH', `/api/v1/inbox/menu/${dish.id}`, { is_active: false });
    expect(off.statusCode).toBe(200);
    expect(off.json().is_active).toBe(false);
    const forAi = (await call('phucvu', 'GET', '/api/v1/inbox/menu')).json();
    expect(forAi.some((m: any) => m.id === dish.id)).toBe(false);
    expect((await call('phucvu', 'PATCH', `/api/v1/inbox/menu/${dish.id}`, {})).statusCode).toBe(400);
    await call('phucvu', 'PATCH', `/api/v1/inbox/menu/${dish.id}`, { is_active: true });
    expect(
      (await call('phucvu', 'GET', '/api/v1/inbox/menu')).json().some((m: any) => m.id === dish.id),
    ).toBe(true);
  });
});
