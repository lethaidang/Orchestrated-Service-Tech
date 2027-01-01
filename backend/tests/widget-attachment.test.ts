// Khung chat của khách: gửi ảnh và tin nhắn thoại.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/server.js';
import { closeDb, initDb, query } from '../src/db.js';

let app: FastifyInstance;
let property: any;
const KEYS = ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'GCP_API_KEY', 'OPENAI_BASE_URL'];
const saved = KEYS.map((k) => process.env[k]);
beforeAll(async () => {
  KEYS.forEach((k) => delete process.env[k]);
  await initDb({ memory: true });
  property = (await query<any>("select * from svc_shop.properties where slug='hostia-demo-homestay'"))
    .rows[0];
  app = await buildApp({ initialize: false, property });
});
afterAll(async () => {
  KEYS.forEach((k, i) => (saved[i] === undefined ? delete process.env[k] : (process.env[k] = saved[i])));
  await app.close();
  await closeDb();
});

const upload = (
  guest: string,
  type: string,
  body: Buffer,
  { name = 'anh.jpg', id = crypto.randomUUID() as string, key = property.public_api_key } = {},
) =>
  app.inject({
    method: 'POST',
    url: `/api/v1/chat/attachment?${new URLSearchParams({ external_user_id: guest, external_message_id: id, filename: name })}`,
    headers: { 'x-hostia-key': key, 'content-type': type },
    payload: body,
  });
const row = async (sql: string, id: string) => (await query<any>(sql, [id])).rows[0];

describe('khách gửi ảnh, tin thoại từ khung chat', () => {
  it('ảnh: lưu đúng cuộc chat, mở lại được, danh sách chat có nhãn, báo nhân viên xem', async () => {
    const bytes = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);
    const r = await upload('khach-anh', 'image/jpeg', bytes, { name: 'món ăn.jpg' });
    expect(r.statusCode, r.body).toBe(200);
    const { conversation_id, inbound_message, ai_reply } = r.json();
    expect(ai_reply).toBeNull();
    expect(inbound_message.attachments).toEqual([
      {
        type: 'image',
        url: expect.stringMatching(/^\/media\//),
        name: 'món ăn.jpg',
        mime: 'image/jpeg',
        size: 6,
      },
    ]);
    const file = await app.inject({ url: inbound_message.attachments[0].url });
    expect(file.headers['content-type']).toBe('image/jpeg');
    expect(file.rawPayload.equals(bytes)).toBe(true);
    const c = await row('select * from svc_inbox.conversations where id=$1', conversation_id);
    expect(c).toMatchObject({ channel: 'web', external_user_id: 'khach-anh', unread_count: 1 });
    expect(c.last_message_preview).toBe('món ăn.jpg');
    expect(c.needs_staff_at).not.toBeNull();
  });

  it('gửi lại cùng mã (mạng chập chờn): không thêm tin, không lưu thêm tệp', async () => {
    const send = () => upload('khach-lap', 'image/png', Buffer.from('png'), { id: 'anh-1' });
    const first = (await send()).json(),
      again = (await send()).json();
    expect(again.inbound_message.id).toBe(first.inbound_message.id);
    const n = await row(
      'select (select count(*) from svc_inbox.messages where conversation_id=$1)::int m,(select count(*) from svc_inbox.media_files where conversation_id=$1)::int f',
      first.conversation_id,
    );
    expect(n).toEqual({ m: 1, f: 1 });
  });

  it('tin thoại: chép lời rồi AI trả lời theo lời khách nói', async () => {
    process.env.OPENAI_API_KEY = 'test';
    process.env.OPENAI_BASE_URL = 'http://ai.test/v1';
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url: any, init: any) => {
      if (String(url).endsWith('/audio/transcriptions')) {
        expect((init.body.get('file') as File).name).toBe('tin-nhan-thoai-4s.webm');
        return Response.json({ text: 'quán mình mở cửa mấy giờ vậy' });
      }
      return new Response('', { status: 503 });
    });
    try {
      const r = await upload('khach-noi', 'audio/webm;codecs=opus', Buffer.from('voice'), {
        name: 'tin-nhan-thoai-4s.webm',
      });
      expect(r.statusCode, r.body).toBe(200);
      const { conversation_id, inbound_message, ai_reply } = r.json();
      expect(inbound_message.attachments[0]).toMatchObject({ type: 'audio', mime: 'audio/webm' });
      expect(ai_reply?.content).toBeTruthy();
      const m = await row('select transcript from svc_inbox.messages where id=$1', inbound_message.id);
      expect(m.transcript).toBe('quán mình mở cửa mấy giờ vậy');
      const c = await row(
        "select content from svc_inbox.messages where conversation_id=$1 and role='ai'",
        conversation_id,
      );
      expect(c.content).toBe(ai_reply.content);
    } finally {
      fetchSpy.mockRestore();
      delete process.env.OPENAI_API_KEY;
      delete process.env.OPENAI_BASE_URL;
    }
  });

  it('chặn: sai khoá, sai mã khách, loại tệp khác, tệp rỗng, quá 10 MB, gửi dồn dập', async () => {
    const ok = Buffer.from('x');
    expect((await upload('k', 'image/png', ok, { key: crypto.randomUUID() })).statusCode).toBe(401);
    expect((await upload('có dấu cách', 'image/png', ok)).statusCode).toBe(400);
    expect((await upload('k', 'application/pdf', ok)).statusCode).toBe(415);
    expect((await upload('k', 'text/html', ok)).statusCode).toBe(415);
    expect((await upload('k', 'image/png', Buffer.alloc(0))).statusCode).toBe(400);
    expect((await upload('k', 'image/png', Buffer.alloc(10 * 1024 * 1024 + 1))).statusCode).toBe(413);
    const codes: number[] = [];
    for (let i = 0; i < 21; i++) codes.push((await upload('khach-spam', 'image/png', ok)).statusCode);
    expect(codes.slice(0, 20).every((code) => code === 200)).toBe(true);
    expect(codes[20]).toBe(429);
  });
});
