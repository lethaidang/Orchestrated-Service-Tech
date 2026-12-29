import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/server.js';
import { closeDb, initDb, query } from '../src/db.js';
import { mergeProfile } from '../src/svc/customer/profile.js';

let app: FastifyInstance;
let property: any;
const staff = { 'x-staff-token': 'demo-staff' };
beforeAll(async () => {
  await initDb({ memory: true });
  property = (
    await query<any>(
      "select id,name,slug,address,timezone,currency,check_in_time,check_out_time,hold_minutes,max_discount_pct,public_api_key from svc_shop.properties where slug='hostia-demo-homestay'",
    )
  ).rows[0];
  app = await buildApp({ initialize: false, property });
});
afterAll(async () => {
  await app.close();
  await closeDb();
});

describe('panel Tích hợp: ghi chú & lưu ý, số điện thoại có mã quốc gia', () => {
  it('lễ tân lưu / xoá ghi chú; AI không ghi được vào ghi chú; số nước ngoài giữ đúng mã', async () => {
    const c = (
      await query<any>(
        "insert into svc_inbox.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",
        [property.id, 'notes-' + crypto.randomUUID()],
      )
    ).rows[0];
    const put = (body: any) =>
      app.inject({
        method: 'PUT',
        url: `/api/v1/inbox/conversations/${c.id}/profile`,
        headers: staff,
        payload: body,
      });
    const a = await put({
      notes: 'Khách đến muộn sau 22h, ăn chay',
      phone: '+82 10 1234 5678',
      country: 'KR',
    });
    expect(a.statusCode, a.body).toBe(200);
    expect(a.json()).toMatchObject({
      notes: 'Khách đến muộn sau 22h, ăn chay',
      phone: '+821012345678',
      country: 'KR',
    });
    await mergeProfile(c.id, property.id, { notes: 'AI tự bịa ghi chú' }, 'ai');
    const got = (
      await app.inject({ url: `/api/v1/inbox/conversations/${c.id}/profile`, headers: staff })
    ).json();
    expect(got.notes).toBe('Khách đến muộn sau 22h, ăn chay');
    expect(got.filled_by.notes).toBeUndefined();
    expect((await put({ notes: '' })).json().notes).toBe('');
    expect((await put({ phone: '+84912345678' })).json().phone).toBe('+84912345678');
  });
  it('mốc "đã tích hợp" được lưu trên máy chủ: AI tự điền thì không, bấm Tích hợp / lễ tân sửa thì có, giữ nguyên lần đầu', async () => {
    const mk = async () =>
      (
        await query<any>(
          "insert into svc_inbox.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",
          [property.id, 'int-' + crypto.randomUUID()],
        )
      ).rows[0].id;
    const get = async (id: string) =>
      (await app.inject({ url: `/api/v1/inbox/conversations/${id}/profile`, headers: staff })).json();
    const a = await mk();
    await mergeProfile(a, property.id, { full_name: 'Khách Ngầm' }, 'ai');
    expect((await get(a)).integrated_at).toBeNull(); // AI điền ngầm khi khách nhắn: panel vẫn trống
    const r = await app.inject({
      method: 'POST',
      url: `/api/v1/inbox/conversations/${a}/analyze`,
      headers: staff,
      payload: {},
    });
    expect(r.statusCode, r.body).toBe(200);
    const first = (await get(a)).integrated_at;
    expect(first).toBeTruthy();
    await app.inject({
      method: 'POST',
      url: `/api/v1/inbox/conversations/${a}/analyze`,
      headers: staff,
      payload: {},
    });
    expect(String((await get(a)).integrated_at)).toBe(String(first));
    const b = await mk();
    await app.inject({
      method: 'PUT',
      url: `/api/v1/inbox/conversations/${b}/profile`,
      headers: staff,
      payload: { notes: 'Đến muộn' },
    });
    expect((await get(b)).integrated_at).toBeTruthy();
  });
  it('bấm Tích hợp: lưu ý món khách nói vào ghi chú tab Món, không ghi vào thông tin khách', async () => {
    const c = (
      await query<any>(
        "insert into svc_inbox.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",
        [property.id, 'diet-' + crypto.randomUUID()],
      )
    ).rows[0].id;
    for (const [role, t] of [
      ['guest', 'Cho mình 2 phở bò tái mang về'],
      [
        'ai',
        'Dạ em ghi nhận rồi ạ. Mình có cần lưu ý gì cho món không ạ, như ít cay, không hành hay món gì không ăn được?',
      ],
      ['guest', 'ko hành nha, mình dị ứng tôm'],
    ])
      await query('insert into svc_inbox.messages(conversation_id,role,content) values($1,$2,$3)', [
        c,
        role,
        t,
      ]);
    await app.inject({
      method: 'PUT',
      url: `/api/v1/inbox/conversations/${c}/profile`,
      headers: staff,
      payload: { notes: 'Khách quen' },
    });
    const analyze = () =>
      app.inject({
        method: 'POST',
        url: `/api/v1/inbox/conversations/${c}/analyze`,
        headers: staff,
        payload: {},
      });
    const r = await analyze();
    expect(r.statusCode).toBe(200);
    const { cart, order } = r.json();
    const monNotes = JSON.stringify({ cart, order }); // ghi chú từng món + ghi chú đơn ở tab Món
    expect(monNotes).toMatch(/ko hành/);
    expect(monNotes).toMatch(/dị ứng tôm/);
    const got = (
      await app.inject({ url: `/api/v1/inbox/conversations/${c}/profile`, headers: staff })
    ).json();
    expect(got.notes).toBe('Khách quen'); // thông tin khách không bị ghi thêm
  });
  it('gọi món: AI hỏi dị ứng / lưu ý; "có" thì hỏi là gì; trả lời xong chốt tiếp; Tích hợp đưa vào ghi chú tab Món', async () => {
    const ext = 'diet-flow-' + crypto.randomUUID();
    let conv: string | undefined;
    const say = async (message: string) => {
      const r = await app.inject({
        method: 'POST',
        url: '/api/v1/chat/message',
        headers: { 'x-hostia-key': property.public_api_key },
        payload: { external_user_id: ext, conversation_id: conv, message },
      });
      expect(r.statusCode, r.body).toBe(200);
      conv = r.json().conversation_id;
      return String(r.json().ai_reply?.content || r.json().message?.content || '');
    };
    expect(await say('Cho mình 2 phở bò tái')).toMatch(/dị ứng hay cần lưu ý gì/);
    expect(await say('có')).toMatch(/bị dị ứng hay cần lưu ý gì ạ\?/);
    const next = await say('tôm');
    expect(next).toMatch(/ghi chú cho bếp/);
    expect(next).toMatch(/mang về hay giao tận nơi/);
    const r = await app.inject({
      method: 'POST',
      url: `/api/v1/inbox/conversations/${conv}/analyze`,
      headers: staff,
      payload: {},
    });
    expect(r.statusCode).toBe(200);
    expect(r.json().order.note).toBe('Lưu ý: tôm'); // vào ghi chú tab Món
    const got = (
      await app.inject({ url: `/api/v1/inbox/conversations/${conv}/profile`, headers: staff })
    ).json();
    expect(got.notes).toBe('');
  });
  it('gọi món: khách trả lời không thì chốt món tiếp, không ghi chú', async () => {
    const ext = 'diet-no-' + crypto.randomUUID();
    let conv: string | undefined;
    const say = async (message: string) => {
      const r = await app.inject({
        method: 'POST',
        url: '/api/v1/chat/message',
        headers: { 'x-hostia-key': property.public_api_key },
        payload: { external_user_id: ext, conversation_id: conv, message },
      });
      conv = r.json().conversation_id;
      return String(r.json().ai_reply?.content || r.json().message?.content || '');
    };
    await say('Cho mình 1 bún bò Huế');
    const next = await say('ko có');
    expect(next).toMatch(/mang về hay giao tận nơi/);
    expect(next).not.toMatch(/ghi chú cho bếp/);
  });
});
