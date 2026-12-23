import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/server.js';
import { closeDb, initDb, query } from '../src/db.js';
import { inboxEvents } from '../src/shared/events.js';
import fs from 'node:fs/promises';
import { findMedia } from '../src/svc/inbox/media.js';
import { createHash } from 'node:crypto';

let app: FastifyInstance;
let property: any;
const auth = { 'x-hostia-key': '' };
async function post(url: string, payload: any) {
  return app.inject({ method: 'POST', url, headers: { ...auth }, payload });
}
beforeAll(async () => {
  await initDb({ memory: true });
  property = (
    await query<any>(
      "select id,name,slug,address,timezone,currency,check_in_time,check_out_time,hold_minutes,max_discount_pct,public_api_key from svc_shop.properties where slug='hostia-demo-homestay'",
    )
  ).rows[0];
  auth['x-hostia-key'] = property.public_api_key;
  app = await buildApp({ initialize: false, property });
});
afterAll(async () => {
  await app.close();
  await closeDb();
});

describe('ChatOS inbox routes', () => {
  it('khách đã xưng "chị" rồi hỏi lạc đề → câu từ chối xin lỗi và gọi "chị", không quay về "mình"', async () => {
    const guest = 'decline-' + crypto.randomUUID();
    await post('/api/v1/chat/message', { external_user_id: guest, message: 'chị tên Thảo 0977111222' });
    const r = await post('/api/v1/chat/message', {
      external_user_id: guest,
      message: 'hôm nay thời tiết sao em',
    });
    const reply = r.json().ai_reply.content;
    expect(reply).toMatch(/^Dạ em xin lỗi/);
    expect(reply).toContain('Chị cần em giúp gì');
    expect(reply).not.toMatch(/mình/i);
  });
  it('lets guests and staff send continuously in order', async () => {
    const guest = 'continuous-' + crypto.randomUUID();
    const guestMessages = ['Xin chào', 'Tin gửi nhanh', 'Tin thứ ba'];
    const guestResults = [];
    for (const message of guestMessages) {
      const result = await post('/api/v1/chat/message', { external_user_id: guest, message });
      expect(result.statusCode).toBe(200);
      guestResults.push(result.json());
    }
    expect(new Set(guestResults.map((result) => result.conversation_id)).size).toBe(1);
    expect(
      (
        await query<any>(
          "select content from svc_inbox.messages where conversation_id=$1 and role='guest' order by id",
          [guestResults[0].conversation_id],
        )
      ).rows.map((row) => row.content),
    ).toEqual(guestMessages);
    const id = (
      await query<any>(
        "insert into svc_inbox.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",
        [property.id, 'staff-continuous-' + crypto.randomUUID()],
      )
    ).rows[0].id;
    const staff = { 'x-staff-token': 'demo-staff' };
    const staffMessages = ['Chào anh/chị', 'Tin gửi nhanh', 'Tin thứ ba'];
    for (const text of staffMessages) {
      const result = await app.inject({
        method: 'POST',
        url: `/api/v1/inbox/conversations/${id}/messages`,
        headers: staff,
        payload: { text },
      });
      expect(result.statusCode).toBe(201);
    }
    expect(
      (
        await query<any>(
          "select content from svc_inbox.messages where conversation_id=$1 and role='staff' order by id",
          [id],
        )
      ).rows.map((row) => row.content),
    ).toEqual(staffMessages);
  });
  it('authenticates and delivers staff attachments intact with private media headers', async () => {
    const id = (
      await query<any>(
        "insert into svc_inbox.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",
        [property.id, 'staff-media-' + crypto.randomUUID()],
      )
    ).rows[0].id;
    const raw = Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      Buffer.from('original-image-bytes'),
    ]);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: `/api/v1/inbox/conversations/${id}/attachments?filename=test.png&caption=hello`,
          headers: { 'content-type': 'image/png' },
          payload: raw,
        })
      ).statusCode,
    ).toBe(401);
    const uploaded = await app.inject({
      method: 'POST',
      url: `/api/v1/inbox/conversations/${id}/attachments?filename=test.png&caption=hello`,
      headers: { 'x-staff-token': 'demo-staff', 'content-type': 'image/png' },
      payload: raw,
    });
    expect(uploaded.statusCode, uploaded.body).toBe(201);
    const msg = uploaded.json();
    expect(msg).toMatchObject({
      role: 'staff',
      content: 'hello',
      attachments: [{ type: 'image', name: 'test.png', mime: 'image/png', size: raw.length }],
    });
    const mediaUrl = msg.attachments[0].url,
      mediaResp = await app.inject({ method: 'GET', url: mediaUrl });
    expect(mediaResp.statusCode).toBe(200);
    expect(Buffer.from(mediaResp.rawPayload)).toEqual(raw);
    expect(mediaResp.headers['x-content-type-options']).toBe('nosniff');
    expect(mediaResp.headers['content-disposition']).toContain('inline');
    const row = await findMedia(mediaUrl.split('/').at(-1));
    expect(row).toBeTruthy();
    expect(
      createHash('sha256')
        .update(await fs.readFile(row.storage_path))
        .digest('hex'),
    ).toBe(createHash('sha256').update(raw).digest('hex'));
    for (const mime of [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ]) {
      const response = await app.inject({
        method: 'POST',
        url: `/api/v1/inbox/conversations/${id}/attachments?filename=upload.dat`,
        headers: { 'x-staff-token': 'demo-staff', 'content-type': mime },
        payload: raw,
      });
      expect(response.statusCode, `${mime}: ${response.body}`).toBe(201);
    }
    // tin nhắn thoại: lễ tân ghi âm trên trình duyệt (webm/ogg/mp4) → lưu thành tệp audio, khách mở nghe được
    const voice = Buffer.from('fake-opus-voice-bytes');
    for (const mime of ['audio/webm', 'audio/ogg', 'audio/mp4']) {
      const r = await app.inject({
        method: 'POST',
        url: `/api/v1/inbox/conversations/${id}/attachments?filename=tin-nhan-thoai-3s.webm`,
        headers: { 'x-staff-token': 'demo-staff', 'content-type': mime },
        payload: voice,
      });
      expect(r.statusCode, `${mime}: ${r.body}`).toBe(201);
      expect(r.json().attachments[0]).toMatchObject({ type: 'audio', mime });
      const played = await app.inject({ method: 'GET', url: r.json().attachments[0].url });
      expect(played.statusCode).toBe(200);
      expect(played.headers['content-type']).toContain(mime);
      expect(played.headers['content-disposition']).toContain('inline');
      expect(Buffer.from(played.rawPayload)).toEqual(voice);
    }
    const bad = await app.inject({
      method: 'POST',
      url: `/api/v1/inbox/conversations/${id}/attachments?filename=bad.txt`,
      headers: { 'x-staff-token': 'demo-staff', 'content-type': 'text/plain' },
      payload: 'bad',
    });
    expect(bad.statusCode).toBe(415);
    const large = await app.inject({
      method: 'POST',
      url: `/api/v1/inbox/conversations/${id}/attachments?filename=large.pdf`,
      headers: { 'x-staff-token': 'demo-staff', 'content-type': 'application/pdf' },
      payload: Buffer.alloc(20 * 1024 * 1024 + 1),
    });
    expect(large.statusCode).toBe(413);
    for (const f of (
      await query<any>('select token,storage_path from svc_inbox.media_files where conversation_id=$1', [id])
    ).rows) {
      await fs.rm(f.storage_path, { force: true });
      await query('delete from svc_inbox.media_files where token=$1', [f.token]);
    }
  });
  it('lưu hồ sơ khách (có địa chỉ), phát sự kiện và giữ giá trị nhân viên đã nhập', async () => {
    const id = (
        await query<any>(
          "insert into svc_inbox.conversations(property_id,channel,external_user_id) values($1,'zalo',$2) returning id",
          [property.id, 'profile-' + crypto.randomUUID()],
        )
      ).rows[0].id,
      H = { 'x-staff-token': 'demo-staff' };
    const ev = new Promise<any>((r) => {
      const f = (e: any) => {
        if (e.name === 'profile.updated' && e.data.conversation_id === id) {
          inboxEvents.off('event', f);
          r(e.data);
        }
      };
      inboxEvents.on('event', f);
    });
    const put = await app.inject({
      method: 'PUT',
      url: '/api/v1/inbox/conversations/' + id + '/profile',
      headers: H,
      payload: { full_name: 'Lan', phone: '0912345678', country: 'VN', address: '12 Trần Phú, Đà Lạt' },
    });
    expect(put.statusCode).toBe(200);
    expect(put.json()).toMatchObject({
      full_name: 'Lan',
      phone: '+84912345678',
      address: '12 Trần Phú, Đà Lạt',
    });
    expect((await ev).address).toBe('12 Trần Phú, Đà Lạt');
    expect(
      (
        await app.inject({
          method: 'PUT',
          url: '/api/v1/inbox/conversations/' + id + '/profile',
          headers: H,
          payload: { country: 'Vietnam' },
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (await app.inject({ method: 'GET', url: '/api/v1/inbox/conversations/' + id + '/profile' })).statusCode,
    ).toBe(401);
    expect(
      (
        await app.inject({ method: 'GET', url: '/api/v1/inbox/conversations/' + id + '/profile', headers: H })
      ).json().full_name,
    ).toBe('Lan');
  });
  it('Đã nhận tiền → nhắn khách đã nhận tiền, đang lên món — đúng 1 lần; QR tạo sẵn trước khi gửi', async () => {
    const H = { 'x-staff-token': 'demo-staff' };
    const id = (
      await query<any>(
        "insert into svc_inbox.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",
        [property.id, 'paid-' + crypto.randomUUID()],
      )
    ).rows[0].id;
    const menu = (await app.inject({ url: '/api/v1/inbox/menu', headers: H })).json();
    const o = (
      await app.inject({
        method: 'POST',
        url: `/api/v1/inbox/conversations/${id}/orders`,
        headers: H,
        payload: {
          fulfillment: 'takeaway',
          items: [{ menu_item_id: menu[0].id, qty: 2 }],
          guest_name: 'Lan',
          guest_phone: '0901234567',
        },
      })
    ).json();
    const qr = await app.inject({ url: `/api/v1/inbox/orders/${o.id}/qr`, headers: H });
    expect(qr.statusCode).toBe(200);
    expect(qr.json().qr_data_url).toMatch(/^data:image\//);
    const sent = async () =>
      (
        await query<any>(
          "select content from svc_inbox.messages where conversation_id=$1 and role='staff' and content like '%đã nhận được thanh toán%'",
          [id],
        )
      ).rows;
    expect(await sent()).toHaveLength(0);
    const paid = await app.inject({
      method: 'POST',
      url: `/api/v1/inbox/orders/${o.id}/paid`,
      headers: H,
      payload: {},
    });
    expect(paid.statusCode).toBe(200);
    expect(paid.json().payment_status).toBe('paid');
    const m = await sent();
    expect(m).toHaveLength(1);
    expect(m[0].content).toBe(
      `Dạ em đã nhận được thanh toán của chị Lan rồi ạ. Mã đơn của chị là ${o.code}, quán đang lên món ngay ạ.`,
    );
    await app.inject({ method: 'POST', url: `/api/v1/inbox/orders/${o.id}/paid`, headers: H, payload: {} }); // bấm lại: không nhắn trùng
    expect(await sent()).toHaveLength(1);
  });
  it('đơn giao hàng: đưa mã cho shipper, giao thành công → khách nhận lời cảm ơn một lần', async () => {
    const H = { 'x-staff-token': 'demo-staff' };
    const id = (
      await query<any>(
        "insert into svc_inbox.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",
        [property.id, 'ship-' + crypto.randomUUID()],
      )
    ).rows[0].id;
    const menu = (await app.inject({ url: '/api/v1/inbox/menu', headers: H })).json();
    const o = (
      await app.inject({
        method: 'POST',
        url: `/api/v1/inbox/conversations/${id}/orders`,
        headers: H,
        payload: {
          fulfillment: 'delivery',
          items: [{ menu_item_id: menu[0].id, qty: 1 }],
          guest_name: 'Lan',
          guest_phone: '0901234567',
          address: '25 Lê Thánh Tôn, Q1',
          delivery_fee: 17000,
          delivery_km: 2.1,
        },
      })
    ).json();
    const patch = (payload: any) =>
      app.inject({ method: 'PATCH', url: `/api/v1/inbox/orders/${o.id}`, headers: H, payload });
    const thanks = async () =>
      (
        await query<any>(
          "select content from svc_inbox.messages where conversation_id=$1 and role='staff' and content like '%ăn ngon miệng%'",
          [id],
        )
      ).rows;
    expect((await patch({ status: 'delivering' })).statusCode).toBe(400); // chưa có shipper
    const go = await patch({ shipper_name: 'Anh Tùng', shipper_phone: '0912345678', status: 'delivering' });
    expect(go.json()).toMatchObject({ status: 'delivering', shipper_name: 'Anh Tùng' });
    expect(await thanks()).toHaveLength(0);
    expect((await patch({ status: 'completed' })).json().status).toBe('completed');
    const t = await thanks();
    expect(t).toHaveLength(1);
    expect(t[0].content).toBe(
      `Dạ đơn ${o.code} đã giao thành công rồi ạ. Chúc chị Lan ăn ngon miệng, cảm ơn chị rất nhiều vì đã đặt món ở quán ạ!`,
    );
    await patch({ status: 'completed' }); // bấm lại: không nhắn trùng
    expect(await thanks()).toHaveLength(1);
    // không cần bước "đang giao": đơn mới → giao xong luôn, không cần tên shipper
    const o2 = (
      await app.inject({
        method: 'POST',
        url: `/api/v1/inbox/conversations/${id}/orders`,
        headers: H,
        payload: {
          fulfillment: 'delivery',
          items: [{ menu_item_id: menu[0].id, qty: 1 }],
          guest_name: 'Lan',
          guest_phone: '0901234567',
          address: '25 Lê Thánh Tôn, Q1',
        },
      })
    ).json();
    const fast = await app.inject({
      method: 'PATCH',
      url: `/api/v1/inbox/orders/${o2.id}`,
      headers: H,
      payload: { status: 'completed' },
    });
    expect(fast.json().status).toBe('completed');
    expect(await thanks()).toHaveLength(2);
  });
  it('bill QR: tên khách lấy từ Thông tin khách, kiểm tra số liệu, gửi ảnh kèm caption và đánh dấu đã gửi QR', async () => {
    const H = { 'x-staff-token': 'demo-staff' };
    const id = (
      await query<any>(
        "insert into svc_inbox.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",
        [property.id, 'bill-' + crypto.randomUUID()],
      )
    ).rows[0].id;
    const menu = (await app.inject({ url: '/api/v1/inbox/menu', headers: H })).json();
    const o = (
      await app.inject({
        method: 'POST',
        url: `/api/v1/inbox/conversations/${id}/orders`,
        headers: H,
        payload: {
          fulfillment: 'delivery',
          items: [{ menu_item_id: menu[0].id, qty: 2 }],
          guest_name: 'Minh Anh',
          guest_phone: '0901234567',
          address: '142 Lê Lợi, Quận 1',
        },
      })
    ).json();
    await app.inject({
      method: 'PUT',
      url: `/api/v1/inbox/conversations/${id}/profile`,
      headers: H,
      payload: { full_name: 'Nguyễn Minh Anh', address: '9 Hai Bà Trưng, Quận 3' },
    }); // AI/nhân viên sửa tên sau khi lên đơn
    const q = (await app.inject({ url: `/api/v1/inbox/orders/${o.id}/qr`, headers: H })).json();
    expect(q.bank).toMatchObject({ account: '525662611', holder: 'LÊ THÁI ĐĂNG' });
    expect(q.bill).toMatchObject({
      customer: 'Nguyễn Minh Anh',
      fulfillment: 'delivery',
      subtotal: o.subtotal,
      total: o.subtotal,
    });
    expect(q.amount).toBe(o.subtotal); // QR chỉ thu tiền món, ship riêng
    expect(JSON.stringify(q.checks)).not.toMatch(/ship|Giao tới/);
    expect(q.bill.address).toBeUndefined(); // bill QR không in địa chỉ
    expect(q.description).toBe('NGUYEN MINH ANH ' + o.code.replace(/-/g, ''));
    expect(q.ready).toBe(true);
    expect(q.checks.every((c: any) => c.ok)).toBe(true);
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    );
    const r = await app.inject({
      method: 'POST',
      url: `/api/v1/inbox/orders/${o.id}/send-bill`,
      headers: { ...H, 'content-type': 'image/png' },
      payload: png,
    });
    expect(r.statusCode).toBe(200);
    expect(r.json().order.payment_status).toBe('qr_sent');
    expect(r.json().message.content).toBe(
      'Dạ em gửi mình mã QR kèm bill ở bên dưới, mình xem rồi thanh toán giúp em ạ.',
    );
    expect(r.json().message.attachments[0]).toMatchObject({ type: 'image', mime: 'image/png' });
    expect(
      (
        await app.inject({
          method: 'POST',
          url: `/api/v1/inbox/orders/${o.id}/send-bill`,
          headers: { ...H, 'content-type': 'image/gif' },
          payload: png,
        })
      ).statusCode,
    ).toBe(415);
  });
});
