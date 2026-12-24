import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, initDb, query } from '../src/db.js';
import { buildApp } from '../src/server.js';
import {
  assertSafeExternalUrl,
  isIsoDate,
  isPrivateOrReservedIp,
  rateLimiter,
  safeEqual,
  safeFetchBytes,
} from '../src/shared/security.js';
import { vnTime } from '../src/svc/shop/index.js';

let app: any;
const H = { 'x-staff-token': 'demo-staff' };
beforeAll(async () => {
  await initDb({ memory: true });
  app = await buildApp({ initialize: false } as any);
});
afterAll(async () => {
  await app?.close();
  await closeDb();
});

describe('bảo mật: đầu vào và token', () => {
  it('so sánh token: đúng/sai/khác kiểu', () => {
    expect(safeEqual('demo-staff', 'demo-staff')).toBe(true);
    expect(safeEqual('demo-staff', 'demo-stafx')).toBe(false);
    expect(safeEqual('demo', 'demo-staff')).toBe(false);
    expect(safeEqual(undefined, 'demo-staff')).toBe(false);
  });

  it('giới hạn gửi tin: vượt mức bị chặn, hết thời gian thì gửi lại được, khách khác không bị ảnh hưởng', async () => {
    const ok = rateLimiter(2, 1000);
    expect([ok('a', 0), ok('a', 1), ok('a', 2), ok('b', 2), ok('a', 1000)]).toEqual([
      true,
      true,
      false,
      true,
      true,
    ]);
    const key = (await query<any>('select public_api_key from svc_shop.properties limit 1')).rows[0]
      .public_api_key;
    const send = () =>
      app.inject({
        method: 'POST',
        url: '/api/v1/chat/message',
        headers: { 'x-hostia-key': key },
        payload: { external_user_id: 'spam-1', message: 'hi' },
      });
    const codes: number[] = [];
    for (let i = 0; i < 31; i++) codes.push((await send()).statusCode);
    expect(codes.slice(0, 30).every((c) => c === 200)).toBe(true);
    expect(codes[30]).toBe(429);
  }, 60000);

  it('bản chính thức không chạy với mã nhân viên demo', async () => {
    const old = { e: process.env.NODE_ENV, t: process.env.STAFF_TOKEN };
    try {
      process.env.NODE_ENV = 'production';
      process.env.STAFF_TOKEN = 'demo-staff';
      await expect(buildApp({ initialize: false })).rejects.toThrow(/STAFF_TOKEN/);
    } finally {
      process.env.NODE_ENV = old.e;
      if (old.t === undefined) delete process.env.STAFF_TOKEN;
      else process.env.STAFF_TOKEN = old.t;
    }
  });

  it('CORS khi chạy thật: chỉ tên miền của web và ALLOWED_ORIGIN; tên miền lạ không được phép', async () => {
    const keys = ['NODE_ENV', 'STAFF_TOKEN', 'ALLOWED_ORIGIN', 'RENDER_EXTERNAL_URL'] as const;
    const old = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
    let prod: any;
    try {
      Object.assign(process.env, {
        NODE_ENV: 'production',
        STAFF_TOKEN: 'ma-rieng-cua-quan-123',
        ALLOWED_ORIGIN: 'https://quan-cua-toi.vn',
        RENDER_EXTERNAL_URL: 'https://yourshearth.onrender.com',
      });
      prod = await buildApp({ initialize: false });
      const acao = async (origin: string) =>
        (await prod.inject({ url: '/version', headers: { origin } })).headers['access-control-allow-origin'];
      expect(await acao('https://quan-cua-toi.vn')).toBe('https://quan-cua-toi.vn');
      expect(await acao('https://yourshearth.onrender.com')).toBe('https://yourshearth.onrender.com');
      expect(await acao('https://trang-la.com')).toBeUndefined();
    } finally {
      await prod?.close();
      for (const k of keys)
        if (old[k] === undefined) delete process.env[k];
        else process.env[k] = old[k];
    }
  });

  it('robots.txt và sitemap.xml: cho tìm trang chủ, chặn API và file khách', async () => {
    const robots = await app.inject({ url: '/robots.txt' });
    expect(robots.statusCode).toBe(200);
    expect(robots.body).toMatch(/Disallow: \/api\//);
    expect(robots.body).toMatch(/Disallow: \/media\//);
    expect(robots.body).toMatch(/Sitemap: http.+\/sitemap\.xml/);
    const map = await app.inject({ url: '/sitemap.xml' });
    expect(map.headers['content-type']).toMatch(/xml/);
    expect(map.body).toMatch(/<loc>http[^<]+\/<\/loc>/);
  });

  it('ngày/giờ phải có thật', () => {
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('2026-02-31')).toBe(false);
    expect(isIsoDate('2026-2-3')).toBe(false);
    expect(() => vnTime('2026-02-31', '19:00')).toThrow('không hợp lệ');
    expect(() => vnTime('2030-01-10', '25:00')).toThrow('không hợp lệ');
    expect(vnTime('2030-01-10', '9:05').toISOString()).toBe('2030-01-10T02:05:00.000Z');
  });

  it('chặn tải file từ localhost, mạng nội bộ, http và URL có mật khẩu', async () => {
    for (const u of [
      'http://example.com/a.mp3',
      'https://localhost/a',
      'https://127.0.0.1/a',
      'https://10.0.0.5/a',
      'https://192.168.1.2/a',
      'https://169.254.169.254/latest',
      'https://[::1]/a',
      'https://user:pw@example.com/a',
      'https://printer.local/a',
    ])
      await expect(assertSafeExternalUrl(u), u).rejects.toThrow();
    expect((await assertSafeExternalUrl('https://8.8.8.8/a')).hostname).toBe('8.8.8.8');
  });

  it('SSRF: chặn đủ dải IPv4/IPv6 nội bộ, dành riêng và dạng nhúng IPv4; cho IP công khai', async () => {
    for (const ip of [
      '0.1.2.3',
      '10.1.1.1',
      '100.64.0.1',
      '127.0.0.1',
      '169.254.169.254',
      '172.16.0.1',
      '172.31.255.255',
      '192.0.0.8',
      '192.0.2.1',
      '192.168.0.1',
      '198.18.0.1',
      '198.51.100.7',
      '203.0.113.9',
      '224.0.0.1',
      '240.0.0.1',
      '255.255.255.255',
      '::',
      '::1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
      '::127.0.0.1',
      '64:ff9b::7f00:1',
      '2002:7f00:1::',
      '2001:db8::1',
      'fc00::1',
      'fd12::1',
      'fe80::1',
      'fe80::1%eth0',
      'fec0::1',
      'ff02::1',
      '[::1]',
      'khong-phai-ip',
    ])
      expect(isPrivateOrReservedIp(ip), ip).toBe(true);
    for (const ip of ['8.8.8.8', '1.1.1.1', '172.32.0.1', '2606:4700:4700::1111', '2a00:1450:4001::200e'])
      expect(isPrivateOrReservedIp(ip), ip).toBe(false);
    for (const u of ['https://[::ffff:127.0.0.1]/a', 'https://[64:ff9b::a00:1]/a', 'https://0.0.0.0/a'])
      await expect(assertSafeExternalUrl(u), u).rejects.toThrow();
    // tải file: chặn trước khi kết nối (http, mạng nội bộ)
    await expect(safeFetchBytes('http://example.com/a.mp3')).rejects.toThrow();
    await expect(safeFetchBytes('https://127.0.0.1/a.mp3')).rejects.toThrow();
  });

  it('so sánh token không phụ thuộc độ dài; bộ chặn spam có trần bộ nhớ', () => {
    expect(safeEqual('a'.repeat(64), 'a'.repeat(64))).toBe(true);
    expect(safeEqual('a', 'a'.repeat(5000))).toBe(false);
    expect(safeEqual('', '')).toBe(true);
    const ok = rateLimiter(1, 60_000, 100);
    for (let i = 0; i < 1000; i++) ok('ip-' + i, 0); // 1000 IP khác nhau
    expect(ok('ip-999', 1)).toBe(false); // IP mới nhất vẫn được nhớ
    expect(ok('ip-0', 1)).toBe(true); // IP cũ nhất đã bị bỏ để giữ trần 100 khoá
  });

  it('ID sai định dạng → 400, không phải 500', async () => {
    for (const url of [
      '/api/v1/inbox/conversations/not-a-uuid/messages',
      '/api/v1/inbox/conversations/not-a-uuid/handoff',
      '/api/v1/inbox/conversations/not-a-uuid/fnb',
      '/api/v1/inbox/conversations/not-a-uuid/profile',
    ]) {
      const r = await app.inject({ url, headers: H });
      expect(r.statusCode, url).toBe(400);
      expect(r.json().error).toBe('Mã không hợp lệ.');
    }
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: '/api/v1/inbox/bookings/xyz',
          headers: H,
          payload: { status: 'seated' },
        })
      ).statusCode,
    ).toBe(400);
  });

  it('token sai vẫn bị chặn 401 ở mọi nhóm API', async () => {
    const bad = { 'x-staff-token': 'demo-stafx' };
    for (const url of [
      '/api/v1/inbox/conversations',
      '/api/v1/inbox/menu',
      '/api/v1/inbox/conversations/00000000-0000-4000-8000-000000000000/profile',
    ])
      expect((await app.inject({ url, headers: bad })).statusCode, url).toBe(401);
    expect(
      (await app.inject({ url: '/api/v1/widget/config', headers: { 'x-hostia-key': 'wrong' } })).statusCode,
    ).toBe(401);
  });
});
