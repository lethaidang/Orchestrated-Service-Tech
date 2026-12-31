// Đặt tài xế giao hàng: chế độ thử (chưa có khoá Grab) và Grab (giả lập máy chủ Grab), chọn đúng bàn khi giữ bàn.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/server.js';
import { closeDb, initDb, query } from '../src/db.js';
import { grabShipFee } from '../src/svc/shipping/index.js';

let app: FastifyInstance;
let property: any;
const H = { 'x-staff-token': 'demo-staff' };
const keys = [
  'OPENAI_API_KEY',
  'ANTHROPIC_API_KEY',
  'GEMINI_API_KEY',
  'GRAB_CLIENT_ID',
  'GRAB_CLIENT_SECRET',
];
let saved: (string | undefined)[] = [];
beforeAll(async () => {
  saved = keys.map((k) => process.env[k]);
  keys.forEach((k) => delete process.env[k]);
  await initDb({ memory: true });
  property = (await query<any>("select * from svc_shop.properties where slug='hostia-demo-homestay'"))
    .rows[0];
  app = await buildApp({ initialize: false, property });
});
afterAll(async () => {
  keys.forEach((k, i) => (saved[i] === undefined ? delete process.env[k] : (process.env[k] = saved[i])));
  try {
    await app?.close();
  } finally {
    await closeDb();
  }
});

const vnDay = (plus: number) =>
  new Date(Date.now() + 7 * 3600_000 + plus * 86400_000).toISOString().slice(0, 10);
const call = (method: string, url: string, payload?: unknown) =>
  app.inject({
    method: method as any,
    url,
    headers: H,
    ...(payload !== undefined && { payload: payload as any }),
  });

async function deliveryOrder() {
  const conv = (
    await call('POST', '/api/v1/inbox/dev/simulate', {
      channel: 'web',
      sender_name: 'Lan',
      text: 'cho 1 phở bò tái giao tận nơi',
      external_user_id: 'courier-' + crypto.randomUUID(),
    })
  ).json().conversation_id;
  const menu = (await call('GET', '/api/v1/inbox/menu')).json();
  const pho = menu.find((m: any) => m.name === 'Phở bò tái');
  const r = await call('POST', `/api/v1/inbox/conversations/${conv}/orders`, {
    fulfillment: 'delivery',
    address: '25 Lê Thánh Tôn, Bến Nghé, Quận 1',
    delivery_fee: 31000,
    delivery_km: 5,
    items: [{ menu_item_id: pho.id, qty: 2 }],
    notes: 'Gọi trước khi tới',
    guest_name: 'Lan',
    guest_phone: '0912345678',
  });
  expect(r.statusCode, r.body).toBe(201);
  return r.json();
}
const backdate = (id: string, seconds: number) =>
  query(
    "update svc_order.orders set courier=jsonb_set(courier,'{booked_at}',to_jsonb($2::text)) where id=$1",
    [id, new Date(Date.now() - seconds * 1000).toISOString()],
  );

describe('đặt tài xế: chế độ thử khi chưa có khoá Grab', () => {
  it('báo giá theo bảng ship của quán; chưa thanh toán phải bật thu hộ; không đặt trùng', async () => {
    const o = await deliveryOrder();
    const q = (await call('POST', `/api/v1/inbox/orders/${o.id}/courier/quote`, {})).json();
    expect(q).toMatchObject({ provider: 'demo', live: false });
    expect(q.quotes[0]).toMatchObject({ service: 'INSTANT', vehicle: 'BIKE', fee: grabShipFee(5) });

    const unpaid = await call('POST', `/api/v1/inbox/orders/${o.id}/courier`, { service: 'INSTANT' });
    expect(unpaid.statusCode).toBe(400);
    expect(unpaid.json().error).toMatch(/thu hộ/);

    const booked = await call('POST', `/api/v1/inbox/orders/${o.id}/courier`, {
      service: 'INSTANT',
      cod: true,
      note: 'Gọi trước khi tới',
    });
    expect(booked.statusCode, booked.body).toBe(200);
    expect(booked.json().courier).toMatchObject({
      provider: 'demo',
      live: false,
      status: 'finding',
      cod: 130000 + 31000, // thu hộ cả món và ship
      delivery_id: 'THU-' + o.code,
      note: 'Gọi trước khi tới',
    });
    expect((await call('POST', `/api/v1/inbox/orders/${o.id}/courier`, { cod: true })).statusCode).toBe(409);
  });

  it('trạng thái chạy dần tới đã giao; tài xế thử không ghi lên đơn; đã lấy hàng thì không huỷ được', async () => {
    const o = await deliveryOrder();
    await call('POST', `/api/v1/inbox/orders/${o.id}/paid`);
    await call('POST', `/api/v1/inbox/orders/${o.id}/courier`, {});
    await backdate(o.id, 60);
    const picking = (await call('POST', `/api/v1/inbox/orders/${o.id}/courier/refresh`)).json();
    expect(picking.courier.status).toBe('picking_up');
    expect(picking.courier.driver.name).toBe('Tài xế thử');
    expect(picking.shipper_name).toBeNull();
    expect((await call('DELETE', `/api/v1/inbox/orders/${o.id}/courier`)).statusCode).toBe(409);
    await backdate(o.id, 600);
    const done = (await call('POST', `/api/v1/inbox/orders/${o.id}/courier/refresh`)).json();
    expect(done.courier.status).toBe('delivered');
    expect(done.status).not.toBe('completed'); // nhân viên tự bấm "Đã giao thành công" để nhắn khách
  });

  it('huỷ chuyến khi đang tìm tài xế, rồi đặt lại được', async () => {
    const o = await deliveryOrder();
    await call('POST', `/api/v1/inbox/orders/${o.id}/courier`, { cod: true });
    const cancelled = (await call('DELETE', `/api/v1/inbox/orders/${o.id}/courier`)).json();
    expect(cancelled.courier.status).toBe('cancelled');
    expect((await call('POST', `/api/v1/inbox/orders/${o.id}/courier`, { cod: true })).statusCode).toBe(200);
  });

  it('lên đơn giao tận nơi chưa cần địa chỉ; thanh toán xong gắn địa chỉ; chưa có địa chỉ thì chưa đặt tài xế', async () => {
    const conv = (
      await call('POST', '/api/v1/inbox/dev/simulate', {
        channel: 'web',
        sender_name: 'Lan',
        text: 'cho 1 phở bò tái giao tận nơi',
        external_user_id: 'no-address-' + crypto.randomUUID(),
      })
    ).json().conversation_id;
    const pho = (await call('GET', '/api/v1/inbox/menu')).json().find((m: any) => m.name === 'Phở bò tái');
    const r = await call('POST', `/api/v1/inbox/conversations/${conv}/orders`, {
      fulfillment: 'delivery',
      items: [{ menu_item_id: pho.id, qty: 1 }],
      guest_name: 'Lan',
      guest_phone: '0912345678',
    });
    expect(r.statusCode, r.body).toBe(201);
    const o = r.json();
    expect(o).toMatchObject({ fulfillment: 'delivery', address: null, total: o.subtotal + 16000 });
    // chưa có vị trí giao: bill nhắc phí ship chỉ là tạm tính
    const bill = (await call('GET', `/api/v1/inbox/orders/${o.id}/qr`)).json();
    expect(bill.ready).toBe(false);
    expect(JSON.stringify(bill.checks)).toMatch(/tạm tính/);
    expect((await call('POST', `/api/v1/inbox/orders/${o.id}/courier/quote`, {})).json().error).toMatch(
      /đã có địa chỉ giao/,
    );
    expect((await call('POST', `/api/v1/inbox/orders/${o.id}/paid`)).statusCode).toBe(200);
    const placed = await call('PATCH', `/api/v1/inbox/orders/${o.id}`, {
      address: '25 Lê Thánh Tôn, Bến Nghé, Quận 1',
      delivery_km: 2.5,
      delivery_fee: 19000,
    });
    expect(placed.statusCode, placed.body).toBe(200);
    expect(placed.json()).toMatchObject({ address: '25 Lê Thánh Tôn, Bến Nghé, Quận 1', delivery_km: 2.5 });
    expect((await call('POST', `/api/v1/inbox/orders/${o.id}/courier/quote`, {})).statusCode).toBe(200);
  });

  it('đơn mang về không đặt tài xế được', async () => {
    const o = await deliveryOrder();
    await call('PATCH', `/api/v1/inbox/orders/${o.id}`, { fulfillment: 'takeaway' });
    expect((await call('POST', `/api/v1/inbox/orders/${o.id}/courier/quote`, {})).statusCode).toBe(400);
  });
});

describe('đặt tài xế qua Grab (máy chủ Grab giả lập)', () => {
  it('lấy mã truy cập, báo giá, đặt kèm thu hộ, tài xế nhận đơn thì ghi tên + số lên đơn và chuyển "Đang giao"', async () => {
    const o = await deliveryOrder();
    const sent: { url: string; method: string; body: any }[] = [];
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: any, init: any) => {
        const u = String(url),
          method = init?.method || 'GET';
        sent.push({ url: u, method, body: init?.body ? JSON.parse(init.body) : null });
        if (u.endsWith('/oauth2/token')) return json({ access_token: 'tok', expires_in: 3600 });
        if (u.endsWith('/v1/deliveries/quotes'))
          return json({
            quotes: [
              {
                service: { type: 'INSTANT' },
                amount: 32000,
                currency: { code: 'VND' },
                estimatedTimeline: { dropoff: new Date(Date.now() + 30 * 60000).toISOString() },
              },
            ],
          });
        if (u.endsWith('/v1/deliveries') && method === 'POST')
          return json({ deliveryID: 'GE-1', status: 'ALLOCATING', quote: { amount: 32000 } });
        if (u.endsWith('/v1/deliveries/GE-1'))
          return json({
            deliveryID: 'GE-1',
            status: 'IN_DELIVERY',
            courier: { name: 'Nguyễn Tài', phone: '0909123456', vehicle: { plateNumber: '59X1-12345' } },
            trackingURL: 'https://track.example/GE-1',
          });
        return new Response('{}', { status: 404 });
      }),
    );
    process.env.GRAB_CLIENT_ID = 'id';
    process.env.GRAB_CLIENT_SECRET = 'secret';
    try {
      const q = (await call('POST', `/api/v1/inbox/orders/${o.id}/courier/quote`, {})).json();
      expect(q).toMatchObject({ provider: 'grab', live: true });
      expect(q.quotes[0]).toMatchObject({ service: 'INSTANT', fee: 32000 });
      expect(q.quotes[0].eta_minutes).toBeGreaterThan(25);

      const booked = (await call('POST', `/api/v1/inbox/orders/${o.id}/courier`, { cod: true })).json();
      expect(booked.courier).toMatchObject({
        provider: 'grab',
        live: true,
        delivery_id: 'GE-1',
        status: 'finding',
        fee: 32000,
      });
      const create = sent.find((x) => x.method === 'POST' && x.url.endsWith('/v1/deliveries'))!;
      expect(create.body).toMatchObject({
        merchantOrderID: o.code,
        serviceType: 'INSTANT',
        cashOnDelivery: { amount: 130000 + 31000 },
        destination: { address: { address: '25 Lê Thánh Tôn, Bến Nghé, Quận 1' } },
      });

      const moving = (await call('POST', `/api/v1/inbox/orders/${o.id}/courier/refresh`)).json();
      expect(moving.courier).toMatchObject({
        status: 'delivering',
        driver: { name: 'Nguyễn Tài', phone: '0909123456', plate: '59X1-12345' },
        tracking_url: 'https://track.example/GE-1',
      });
      expect(moving).toMatchObject({
        shipper_name: 'Nguyễn Tài',
        shipper_phone: '0909123456',
        status: 'delivering',
      });
    } finally {
      vi.unstubAllGlobals();
      delete process.env.GRAB_CLIENT_ID;
      delete process.env.GRAB_CLIENT_SECRET;
    }
  });
});

describe('giữ bàn: chọn đúng bàn trên sơ đồ', () => {
  it('giữ đúng bàn nhân viên chọn; bàn đã có người thì báo chọn bàn khác', async () => {
    const date = vnDay(3);
    const conv = (
      await call('POST', '/api/v1/inbox/dev/simulate', {
        channel: 'web',
        sender_name: 'Minh',
        text: 'đặt bàn',
        external_user_id: 'table-' + crypto.randomUUID(),
      })
    ).json().conversation_id;
    const { tables } = (
      await call('GET', `/api/v1/inbox/tables?date=${date}&time=19:00&party_size=2`)
    ).json();
    expect(tables.length).toBeGreaterThan(1);
    const pick = tables[tables.length - 1];
    const hold = (table_id: string) =>
      call('POST', `/api/v1/inbox/conversations/${conv}/bookings`, {
        date,
        time: '19:00',
        party_size: 2,
        guest_name: 'Minh',
        guest_phone: '0901234567',
        table_id,
      });
    const first = await hold(pick.id);
    expect(first.statusCode, first.body).toBe(201);
    expect(first.json().table_code).toBe(pick.code);
    expect((await hold(pick.id)).statusCode).toBe(409);
    expect((await hold('không-phải-mã-bàn')).statusCode).toBe(400);
  });
});
