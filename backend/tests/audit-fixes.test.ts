// Các sửa từ danh sách rà soát: API widget kiểm tra đầu vào + trả đúng mã lỗi, SSL Docker, số lớp proxy,
// giữ đơn / bàn đã ghi khi AI lỗi giữa chừng.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { closeDb, databaseSslOptions, initDb, query } from '../src/db.js';
import { buildApp, trustProxyHops } from '../src/server.js';
import { committedReply } from '../src/svc/ai/index.js';

const boom = vi.hoisted(() => ({ on: false }));
vi.mock('../src/svc/inbox/pipeline.js', async (orig) => {
  const real: any = await orig();
  return {
    ...real,
    processInbound: async (...args: any[]) => {
      if (boom.on) throw new Error('connection terminated: secret-host:5432');
      return real.processInbound(...args);
    },
  };
});

let app: any;
let key = '';
beforeAll(async () => {
  await initDb({ memory: true });
  app = await buildApp({ initialize: false } as any);
  key = (await query<any>('select public_api_key from svc_shop.properties limit 1')).rows[0].public_api_key;
});
afterAll(async () => {
  await app?.close();
  await closeDb();
});
const send = (payload: any) =>
  app.inject({
    method: 'POST',
    url: '/api/v1/chat/message',
    headers: { 'x-hostia-key': key },
    payload,
  });

describe('API gửi tin của khung chat', () => {
  it('dữ liệu sai → 400, tin quá dài → 413', async () => {
    expect((await send({ external_user_id: 'g-1', message: '   ' })).statusCode).toBe(400);
    expect((await send({ external_user_id: 'g-1', message: 123 })).statusCode).toBe(400);
    expect((await send({ external_user_id: 'có dấu cách', message: 'hi' })).statusCode).toBe(400);
    expect((await send({ external_user_id: 'x'.repeat(129), message: 'hi' })).statusCode).toBe(400);
    expect(
      (await send({ external_user_id: 'g-1', message: 'hi', external_message_id: { a: 1 } })).statusCode,
    ).toBe(400);
    expect(
      (await send({ external_user_id: 'g-1', message: 'hi', guest_name: 'x'.repeat(121) })).statusCode,
    ).toBe(400);
    expect((await send({ external_user_id: 'g-1', message: 'a'.repeat(4001) })).statusCode).toBe(413);
  });

  it('lỗi hệ thống → 503 kèm request_id, không lộ chi tiết; gửi lại cùng mã thì không trùng tin', async () => {
    const payload = {
      external_user_id: 'g-retry',
      external_message_id: 'm-retry-1',
      message: 'cho em 1 cà phê',
    };
    boom.on = true;
    const failed = await send(payload);
    boom.on = false;
    expect(failed.statusCode).toBe(503);
    const body = failed.json();
    expect(body.request_id).toBeTruthy();
    expect(JSON.stringify(body)).not.toContain('secret-host');
    const ok1 = await send(payload);
    const ok2 = await send(payload);
    expect([ok1.statusCode, ok2.statusCode]).toEqual([200, 200]);
    const n = await query<any>(
      `select count(*)::int as n from svc_inbox.messages m join svc_inbox.conversations c on c.id=m.conversation_id
        where c.external_user_id='g-retry' and m.role='guest'`,
    );
    expect(n.rows[0].n).toBe(1);
  }, 60000);
});

describe('cấu hình kết nối', () => {
  it('DATABASE_SSL_MODE: disable cho Docker, cấm với Supabase, sai giá trị thì báo lỗi', () => {
    const old = process.env.DATABASE_SSL_MODE;
    try {
      process.env.DATABASE_SSL_MODE = 'disable';
      expect(databaseSslOptions('postgresql://u:p@db:5432/chatos')).toBeUndefined();
      expect(() =>
        databaseSslOptions('postgresql://u:p@aws-0-x.pooler.supabase.com:5432/postgres'),
      ).toThrow();
      process.env.DATABASE_SSL_MODE = 'lung-tung';
      expect(() => databaseSslOptions('postgresql://u:p@db:5432/chatos')).toThrow();
      delete process.env.DATABASE_SSL_MODE;
      expect(databaseSslOptions('postgresql://u:p@db:5432/chatos')).toMatchObject({
        rejectUnauthorized: true,
      });
    } finally {
      if (old === undefined) delete process.env.DATABASE_SSL_MODE;
      else process.env.DATABASE_SSL_MODE = old;
    }
  });

  it('TRUST_PROXY_HOPS: đọc số lớp proxy, chưa đặt thì giữ cách cũ, sai thì báo lỗi', () => {
    expect(trustProxyHops({ TRUST_PROXY_HOPS: '0' } as any)).toBe(0);
    expect(trustProxyHops({ TRUST_PROXY_HOPS: '2' } as any)).toBe(2);
    expect(trustProxyHops({ NODE_ENV: 'production' } as any)).toBe(1);
    expect(trustProxyHops({} as any)).toBe(0);
    expect(() => trustProxyHops({ TRUST_PROXY_HOPS: 'abc' } as any)).toThrow();
    expect(() => trustProxyHops({ TRUST_PROXY_HOPS: '-1' } as any)).toThrow();
  });
});

describe('AI lỗi sau khi đã ghi đơn / bàn', () => {
  it('giữ đúng thẻ đơn / bàn đã ghi, không chạy câu soạn sẵn', async () => {
    expect(await committedReply({ actionFromTools: { type: 'MENU' } })).toBeNull();
    const order = { type: 'ORDER', data: { code: 'D1' } };
    const kept = await committedReply({ committedAction: order, actionFromTools: { type: 'MENU' } });
    expect(kept?.action).toBe(order);
    expect(kept?.content).toContain('đơn');
    const booking = { type: 'BOOKING', data: { id: 1 } };
    expect((await committedReply({ committedAction: booking }))?.content).toContain('giữ bàn');
  });
});
