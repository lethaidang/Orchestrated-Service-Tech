import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, initDb, query } from '../src/db.js';
import { buildApp } from '../src/server.js';
import { hashPassword } from '../src/svc/auth/staff-auth.js';

let app: any;
beforeAll(async () => {
  await initDb({ memory: true });
  app = await buildApp({ initialize: false } as any);
  await query('insert into svc_auth.staff_users(email,password_hash,display_name) values($1,$2,$3)', [
    'thu@yourshearth.com',
    await hashPassword('mat-khau-thu'),
    'Thử',
  ]);
});
afterAll(async () => {
  await app?.close();
  await closeDb();
});
const login = (email: string, password: string) =>
  app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    headers: { 'content-type': 'application/json' },
    payload: { email, password },
  });

describe('đăng nhập nhân viên bằng email + mật khẩu', () => {
  it('có sẵn 2 tài khoản của quán, mật khẩu chỉ lưu dạng băm', async () => {
    const rows = (
      await query<any>(
        "select email,password_hash from svc_auth.staff_users where email in ('dang@yourshearth.com','thanh@yourshearth.com') order by email",
      )
    ).rows;
    expect(rows.map((r: any) => r.email)).toEqual(['dang@yourshearth.com', 'thanh@yourshearth.com']);
    for (const r of rows) expect(r.password_hash).toMatch(/^scrypt\$16384\$/);
  });
  it('sai mật khẩu / sai email → 401, không nói sai cái nào', async () => {
    for (const [e, p] of [
      ['thu@yourshearth.com', 'sai'],
      ['khongco@yourshearth.com', 'mat-khau-thu'],
    ]) {
      const r = await login(e, p);
      expect(r.statusCode).toBe(401);
      expect(r.json().error).toBe('Email hoặc mật khẩu không đúng.');
    }
    expect((await login('', '')).statusCode).toBe(400);
  });
  it('đúng → mã phiên dùng được cho hộp thư; email không phân biệt hoa thường; đăng xuất là hết dùng', async () => {
    const r = await login('THU@yourshearth.com', 'mat-khau-thu');
    expect(r.statusCode).toBe(200);
    const { token, user } = r.json();
    expect(user).toEqual({ email: 'thu@yourshearth.com', name: 'Thử' });
    expect(token.length).toBeGreaterThan(40);
    const H = { 'x-staff-token': token };
    expect((await app.inject({ url: '/api/v1/inbox/conversations', headers: H })).statusCode).toBe(200);
    expect((await app.inject({ url: '/api/v1/auth/me', headers: H })).json().user.email).toBe(
      'thu@yourshearth.com',
    );
    const stored = (await query<any>('select token_hash from svc_auth.staff_sessions')).rows.map(
      (x: any) => x.token_hash,
    );
    expect(stored).not.toContain(token); // server chỉ giữ bản băm của mã phiên
    await app.inject({ method: 'POST', url: '/api/v1/auth/logout', headers: H });
    expect((await app.inject({ url: '/api/v1/inbox/conversations', headers: H })).statusCode).toBe(401);
    expect(
      (await app.inject({ url: '/api/v1/inbox/conversations', headers: { 'x-staff-token': 'x'.repeat(43) } }))
        .statusCode,
    ).toBe(401);
  });
  it('tên quán sau khi tạo CSDL mới là ChatOS Bistro (seed.sql không ghi đè tên cũ HostIA)', async () => {
    expect(
      (
        await query<any>(
          "select name from svc_shop.properties where id='10000000-0000-4000-8000-000000000001'",
        )
      ).rows[0].name,
    ).toBe('ChatOS Bistro');
  });
  it('thử sai liên tục → bị chặn 429', async () => {
    let last = 0;
    for (let i = 0; i < 7; i++) last = (await login('chan@yourshearth.com', 'sai')).statusCode;
    expect(last).toBe(429);
  });
});
