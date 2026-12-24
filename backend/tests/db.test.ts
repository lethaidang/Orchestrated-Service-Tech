import { afterAll, describe, expect, it } from 'vitest';
import { closeDb, initDb, query, transaction } from '../src/db.js';

afterAll(async () => {
  await closeDb();
});

describe('database: khởi tạo, giao dịch, đóng kết nối', () => {
  it('bản chạy thật thiếu DATABASE_URL thì không khởi động (không lặng lẽ dùng DB tạm)', async () => {
    const old = { e: process.env.NODE_ENV, u: process.env.DATABASE_URL };
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.DATABASE_URL;
      await expect(initDb()).rejects.toThrow(/DATABASE_URL/);
    } finally {
      process.env.NODE_ENV = old.e;
      if (old.u !== undefined) process.env.DATABASE_URL = old.u;
    }
  });

  it('gọi initDb nhiều lần cùng lúc chỉ khởi tạo một lần; giao dịch lỗi thì huỷ và báo lỗi gốc', async () => {
    const a = initDb({ memory: true }),
      b = initDb({ memory: true });
    expect(a).toBe(b);
    await Promise.all([a, b]);
    const n = (await query<any>('select count(*)::int n from public.hostia_migrations')).rows[0].n;
    expect(n).toBeGreaterThan(30); // mỗi migration ghi đúng một dòng, không chạy trùng
    await query('create table if not exists public.tx_test(v int)');
    await expect(
      transaction(async (run) => {
        await run('insert into public.tx_test values (1)');
        throw new Error('lỗi gốc');
      }),
    ).rejects.toThrow('lỗi gốc');
    expect((await query<any>('select count(*)::int n from public.tx_test')).rows[0].n).toBe(0);
  });

  it('đóng kết nối nhiều lần vẫn an toàn và mở lại được', async () => {
    await closeDb();
    await closeDb();
    await expect(query('select 1')).rejects.toThrow(/not initialized/);
    await initDb({ memory: true });
    expect((await query<any>('select 1 as x')).rows[0].x).toBe(1);
  });
});

describe('kho file: tệp rỗng cất trong DB', () => {
  it('tệp 0 byte trong DB đọc ra 0 byte, không đọc nhầm ổ đĩa', async () => {
    const { readFileRow } = await import('../src/shared/file-store.js');
    expect((await readFileRow({ storage_path: 'db', data: new Uint8Array() })).length).toBe(0);
    expect((await readFileRow({ storage_path: 'db', data: null })).length).toBe(0);
    expect((await readFileRow({ storage_path: 'db', data: Buffer.from('abc') })).toString()).toBe('abc');
    await expect(readFileRow({ storage_path: '/khong/co/file.bin', data: null })).rejects.toThrow();
  });
});

describe('kênh Meta/Zalo thiếu access token', () => {
  it('trên máy thì giả lập "đã gửi"; bản chạy thật thì báo lỗi, không giả vờ gửi được', async () => {
    const { MetaAdapter } = await import('../src/svc/channel/meta.js');
    const { ZaloAdapter } = await import('../src/svc/channel/zalo.js');
    const conv = { external_user_id: 'u1', channel_account: { access_token: null } };
    const old = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'test';
      expect((await new MetaAdapter('messenger').send(conv, 'hi')).status).toBe('sent');
      process.env.NODE_ENV = 'production';
      for (const a of [new MetaAdapter('messenger'), new MetaAdapter('instagram'), new ZaloAdapter()]) {
        const r: any = await a.send(conv, 'hi');
        expect(r.status, a.channel).toBe('failed');
        expect(r.error).toMatch(/access token/);
        expect(((await a.sendImage(conv, 'https://x.vn/a.png')) as any).status).toBe('failed');
      }
      expect(((await new ZaloAdapter().react(conv, 'm1', '❤️')) as any).ok).toBe(false);
    } finally {
      process.env.NODE_ENV = old;
    }
  });
});
