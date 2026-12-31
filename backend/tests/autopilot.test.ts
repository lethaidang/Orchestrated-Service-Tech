// Cài đặt quán → tắt "Nhân viên tự bấm Tích hợp": AI tự lên đơn, gửi bill QR, giữ bàn, đánh dấu đã thu tiền.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/server.js';
import { closeDb, initDb, query } from '../src/db.js';
import { saysTransferred } from '../src/svc/inbox/autopilot.js';

let app: FastifyInstance;
let property: any;
const H = { 'x-staff-token': 'demo-staff' };
const keys = ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'GCP_API_KEY', 'OPENAI_BASE_URL'];
let saved: (string | undefined)[] = [];
const realFetch = globalThis.fetch;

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
const setRules = (rules: object) =>
  query('update svc_shop.properties set ai_rules=$2::jsonb where id=$1', [
    property.id,
    JSON.stringify(rules),
  ]);
beforeEach(async () => {
  await setRules({ manual_integrate: false });
  globalThis.fetch = maps;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_BASE_URL;
});

/** Bản đồ giả: 142 Lê Lợi cách quán 4,3 km (phí ship 28.000đ); AI giả trả lời theo `ai`. */
let ai: (prompt: string) => object | string = () => ({});
const maps = vi.fn(async (url: any, init: any) => {
  const u = String(url);
  if (u.startsWith('http://ai.test')) {
    const answer = ai(String(init?.body || ''));
    const content = typeof answer === 'string' ? answer : JSON.stringify(answer);
    return Response.json({ choices: [{ message: { content } }] });
  }
  if (u.includes('photon.komoot.io'))
    return Response.json({
      features: [
        {
          properties: {
            countrycode: 'VN',
            housenumber: '142',
            street: 'Lê Lợi',
            district: 'Bến Thành',
            city: 'Thành phố Hồ Chí Minh',
          },
          geometry: { coordinates: [106.699, 10.7724] },
        },
      ],
    });
  if (u.includes('router.project-osrm.org'))
    return Response.json({ code: 'Ok', routes: [{ distance: 4321, duration: 600 }] });
  return new Response('{}', { status: 404 });
}) as unknown as typeof fetch;

const call = async (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object) => {
  const r = await app.inject({ method, url, headers: H, ...(payload && { payload }) });
  expect(r.statusCode, r.body).toBeLessThan(300);
  return r.json();
};
function guest(channel: 'web' | 'zalo' = 'web') {
  const external_user_id = 'auto-' + crypto.randomUUID();
  const chat = {
    id: '',
    async say(text: string): Promise<string> {
      const r = await call('POST', '/api/v1/inbox/dev/simulate', { channel, external_user_id, text });
      chat.id = r.conversation_id;
      return String(r.ai_reply?.content ?? '');
    },
    now: () => call('GET', `/api/v1/inbox/conversations/${chat.id}/fnb`),
    messages: async () =>
      (
        await query<any>(
          "select role,content,attachments from svc_inbox.messages where conversation_id=$1 and role in ('guest','ai','staff') order by id",
          [chat.id],
        )
      ).rows,
    bills: async () =>
      (await chat.messages()).flatMap((m: any) =>
        (m.attachments || [])
          .filter((a: any) => a.type === 'payment')
          .map((a: any) => ({ ...a, role: m.role })),
      ),
    staffNote: async () =>
      (await query<any>('select needs_staff_reason from svc_inbox.conversations where id=$1', [chat.id]))
        .rows[0].needs_staff_reason,
  };
  return chat;
}
const vnDay = (plus: number) =>
  new Date(Date.now() + 7 * 3600_000 + plus * 86400_000).toISOString().slice(0, 10);

describe('không có AI (hết lượt): máy tự hỏi cho đủ rồi làm', () => {
  it('mang về: hỏi tên + SĐT, đọc lại, khách ok thì lên đơn và gửi QR; khách báo đã ck thì đã thu tiền', async () => {
    const g = guest();
    expect(await g.say('cho mình 2 phở bò tái mang về')).toMatch(/dị ứng/);
    expect(await g.say('không em')).toMatch(/họ tên và số điện thoại/);
    const readBack = await g.say('mình tên Thái Đăng, 0932915390');
    expect(readBack).toMatch(/2 Phở bò tái/);
    expect(readBack).toMatch(/130\.000đ/);
    expect((await g.now()).order).toBeNull(); // chưa đồng ý thì chưa lên đơn

    expect(await g.say('ok em')).toMatch(/lên đơn .*tổng 130\.000đ.*mã QR/);
    const { order } = await g.now();
    expect(order).toMatchObject({
      guest_name: 'Thái Đăng',
      fulfillment: 'takeaway',
      total: 130000,
      payment_status: 'qr_sent',
    });
    const bills = await g.bills();
    expect(bills).toHaveLength(1);
    expect(bills[0]).toMatchObject({ amount: 130000, role: 'ai' });
    expect(bills[0].qr_data_url).toMatch(/^data:image/);

    expect(await g.say('mình chuyển khoản rồi nha')).toMatch(/nhận/i);
    expect((await g.now()).order.payment_status).toBe('paid');
    expect(await g.staffNote()).toMatch(/đối chiếu/);
    await g.say('cảm ơn em');
    expect(await g.bills()).toHaveLength(1);
  });

  it('giao tận nơi: tự tìm địa chỉ, cộng phí ship vào một bill', async () => {
    const g = guest();
    await g.say('cho 1 phở bò tái giao tới 142 Lê Lợi quận 1');
    const readBack = await g.say('tên Lan, sđt 0912345678');
    expect(readBack).toMatch(/142 Lê Lợi/);
    expect(readBack).toMatch(/phí ship 28\.000đ/);
    expect(readBack).toMatch(/93\.000đ/);
    await g.say('đúng rồi em');
    expect((await g.now()).order).toMatchObject({
      fulfillment: 'delivery',
      delivery_fee: 28000,
      total: 93000,
      payment_status: 'qr_sent',
    });
    expect((await g.bills())[0].amount).toBe(93000);
  });

  it('bản đồ không trả lời: vẫn lên đơn nhưng không gửi QR sai tiền, báo nhân viên', async () => {
    globalThis.fetch = vi.fn(async () => new Response('', { status: 503 })) as any;
    const g = guest();
    await g.say('cho 1 phở bò tái giao tới 142 Lê Lợi quận 1');
    await g.say('tên Lan, sđt 0912345678');
    expect(await g.say('đúng rồi em')).toMatch(/kiểm tra phí ship/);
    expect((await g.now()).order).toMatchObject({ delivery_km: null, payment_status: 'unpaid' });
    expect(await g.bills()).toHaveLength(0);
    expect(await g.staffNote()).toMatch(/bill QR/);

    // nhân viên (hoặc panel) tìm ra địa chỉ: máy gửi bill QR ngay, đúng tổng có phí ship
    const { order } = await g.now();
    await call('PATCH', `/api/v1/inbox/orders/${order.id}`, { delivery_km: 4.3, delivery_fee: 28000 });
    expect((await g.bills()).map((bill) => bill.amount)).toEqual([93000]);
    expect((await g.now()).order.payment_status).toBe('qr_sent');
  });

  it('bản đồ sống lại: khách nhắn tiếp thì tự tính phí ship và gửi bill', async () => {
    globalThis.fetch = vi.fn(async () => new Response('', { status: 503 })) as any;
    const g = guest();
    await g.say('cho 1 phở bò tái giao tới 142 Lê Lợi quận 1');
    await g.say('tên Lan, sđt 0912345678');
    await g.say('đúng rồi em');
    await query(
      "update svc_order.orders set updated_at=now()-interval '2 minutes' where conversation_id=$1",
      [g.id],
    );
    globalThis.fetch = maps;
    await g.say('có bill chưa em');
    expect((await g.bills()).map((bill) => bill.amount)).toEqual([93000]);
  });

  it('Zalo: bill là ảnh QR kèm số tài khoản; khách nhắn liền hai tin vẫn chỉ một bill', async () => {
    const g = guest('zalo');
    await g.say('cho 2 phở bò tái mang về, tên Lan 0912345678');
    await g.say('không em');
    await g.say('ok em');
    await g.say('cảm ơn em nha');
    const bills = (await g.messages()).filter((m: any) => m.attachments?.length);
    expect(bills).toHaveLength(1);
    expect(bills[0].role).toBe('ai');
    expect(bills[0].attachments[0]).toMatchObject({ type: 'image', mime: 'image/png' });
    expect(bills[0].content).toMatch(/Tổng thanh toán: 130\.000đ[\s\S]*Tài khoản: .*\d{6,}/);
  });

  it('đặt bàn: hỏi đủ, đọc lại, khách ok thì giữ bàn', async () => {
    const g = guest();
    await g.say('mình muốn đặt bàn 4 người 19h tối mai');
    expect(await g.say('Lan 0912345678')).toMatch(/đọc lại lịch đặt bàn: bàn 4 người lúc 19:00/);
    expect(await g.say('ok em')).toMatch(/giữ bàn 4 người lúc 19:00/);
    const { booking } = await g.now();
    expect(booking).toMatchObject({ guest_name: 'Lan', party_size: 4, status: 'booked' });
    expect(new Date(booking.booked_at).toISOString()).toBe(`${vnDay(1)}T12:00:00.000Z`);
  });
});

describe('có AI đọc chat', () => {
  beforeEach(() => {
    process.env.OPENAI_API_KEY = 'test-key';
    process.env.OPENAI_BASE_URL = 'http://ai.test/v1';
  });
  const reads = (answer: { cart?: object; order?: object; facts?: object; say?: string }) => {
    ai = (body) =>
      body.includes('ĐƠN HIỆN TẠI')
        ? (answer.order ?? { changed: false })
        : body.includes('THỰC ĐƠN:')
          ? (answer.cart ?? { items: [] })
          : body.includes('"booking"') || body.includes('\\"booking\\"')
            ? { booking: null }
            : body.includes('full_name') && !body.includes('"tools"')
              ? (answer.facts ?? {})
              : (answer.say ?? 'Dạ em đây ạ.');
  };

  it('khách đổi món sau khi có bill: sửa đơn, gửi lại bill đúng tổng mới', async () => {
    const g = guest();
    reads({ say: 'Dạ 1 phở bò tái mang về, tổng 65.000đ, Lan 0912345678. Mình xác nhận giúp em nha?' });
    await g.say('cho 1 phở bò tái mang về, tên Lan 0912345678');
    const cart = { items: [{ name: 'Phở bò tái', qty: 1, note: null }], fulfillment: 'takeaway' };
    reads({ cart, facts: { full_name: 'Lan', phone: '0912345678' } });
    await g.say('ok chốt em');
    expect((await g.now()).order).toMatchObject({ total: 65000, payment_status: 'qr_sent' });

    reads({
      order: {
        changed: true,
        items: [{ name: 'Phở bò tái', qty: 2, note: null }],
        fulfillment: null,
        date: null,
        time: null,
        note: null,
        address: null,
        cancel: false,
      },
    });
    expect(await g.say('à cho 2 phở bò tái đi em')).toMatch(/đổi đơn .*tổng 130\.000đ/);
    expect((await g.bills()).map((b) => b.amount)).toEqual([65000, 130000]);
    expect((await g.now()).orders?.length ?? 1).toBe(1);
  });
});

describe('không làm liều', () => {
  const unpaidOrder = async () => {
    const g = guest();
    await g.say('cho 2 phở bò tái mang về, tên Lan 0912345678');
    await g.say('không em');
    await g.say('ok em');
    expect((await g.now()).order?.payment_status).toBe('qr_sent');
    return g;
  };

  it('chỉ câu nói rõ đã chuyển mới tính là đã chuyển', () => {
    for (const text of [
      'mình chuyển khoản rồi nha',
      'đã ck',
      'vừa thanh toán xong ạ',
      'ck rồi em ơi',
      "I've paid",
      'em chuyển rồi ạ',
      'anh chuyển khoản cho quán 130k rồi nhé',
    ])
      expect(saysTransferred(text), text).toBe(true);
    for (const text of [
      'chuyển khoản rồi có được giảm không?',
      'tí nữa mình ck',
      'mình chưa chuyển khoản',
      'chuyển khoản bị lỗi rồi',
      'lát chuyển khoản xong mình báo',
      'chuyển khoản xong nhắn em hả',
      'cho xin số tài khoản để chuyển khoản',
      'mình chuyển nhầm rồi',
    ])
      expect(saysTransferred(text), text).toBe(false);
  });

  it('khách nói số tiền khác bill, hoặc còn hẹn: không tự thu tiền', async () => {
    const g = await unpaidOrder();
    await g.say('tí nữa mình chuyển khoản nha');
    await g.say('mình chuyển khoản 50k rồi nha');
    expect((await g.now()).order.payment_status).not.toBe('paid');
    await g.say('mình chuyển khoản đủ 130k rồi nha');
    expect((await g.now()).order.payment_status).toBe('paid');
  });

  it('bật "nhân viên tự bấm": AI không tự lên đơn giao, không gửi QR, không tự thu tiền', async () => {
    await setRules({});
    const g = guest();
    await g.say('cho 1 phở bò tái giao tới 142 Lê Lợi quận 1, tên Lan 0912345678');
    await g.say('ok em');
    expect((await g.now()).order).toBeNull();
    expect(await g.bills()).toHaveLength(0);

    await setRules({ manual_integrate: false });
    const paid = await unpaidOrder();
    await setRules({});
    await paid.say('mình chuyển khoản rồi nha');
    expect((await paid.now()).order.payment_status).not.toBe('paid');
  });

  it('đơn từ 15 phần: để nhân viên xác nhận, AI không tự lên đơn', async () => {
    const g = guest();
    await g.say('cho 20 phở bò tái mang về, tên Lan 0912345678');
    await g.say('không em');
    await g.say('ok em');
    expect((await g.now()).order).toBeNull();
    expect(await g.staffNote()).toBeTruthy();
  });

  it('chủ quán tắt "Tự lên đơn", hoặc nhân viên đang trả lời: AI không lên đơn', async () => {
    await setRules({ manual_integrate: false, take_orders: false });
    const g = guest();
    await g.say('cho 2 phở bò tái mang về, tên Lan 0912345678');
    await g.say('không em');
    await g.say('ok em');
    expect((await g.now()).order).toBeNull();

    await setRules({ manual_integrate: false });
    const h = guest();
    await h.say('cho 2 phở bò tái mang về, tên Lan 0912345678');
    expect(await h.say('không em')).toMatch(/đọc lại đơn/);
    await query("update svc_inbox.conversations set mode='human' where id=$1", [h.id]);
    await h.say('ok em');
    expect((await h.now()).order).toBeNull();
  });
});
