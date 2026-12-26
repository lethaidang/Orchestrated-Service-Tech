// Khung chat nằm ngay trên trang của web (cùng origin) luôn được gửi tin; trang lạ phải nằm trong allowed_origins.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/server.js';
import { closeDb, initDb, query } from '../src/db.js';

let app: FastifyInstance;
let property: any;
beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  await initDb({ memory: true });
  property = (await query<any>("select * from svc_shop.properties where slug='hostia-demo-homestay'"))
    .rows[0];
  app = await buildApp({ initialize: false, property });
});
afterAll(async () => {
  process.env.NODE_ENV = 'test';
  await app.close();
  await closeDb();
});

const config = (origin: string) =>
  app.inject({
    method: 'GET',
    url: '/api/v1/widget/config',
    headers: { host: 'yourshearth.onrender.com', origin, 'x-hostia-key': property.public_api_key },
  });

describe('widget origin ở production', () => {
  it('cho phép trang của chính web, chặn trang lạ', async () => {
    process.env.NODE_ENV = 'production';
    try {
      expect((await config('https://yourshearth.onrender.com')).statusCode).toBe(200);
      expect((await config('https://trang-la.example')).statusCode).toBe(401);
      expect((await config('http://yourshearth.onrender.com')).statusCode).toBe(401);
    } finally {
      process.env.NODE_ENV = 'test';
    }
  });
});
