// "✦ Tích hợp" điền đủ các tab: món kèm ghi chú từng món, cách nhận + giờ + ghi chú đơn, bản nháp đặt bàn.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/server.js';
import { closeDb, initDb, query } from '../src/db.js';
import { clockFromText, findAddress, keepSaid } from '../src/svc/inbox/pipeline.js';
import { dietNotes } from '../src/svc/ai/extract.js';

let app: FastifyInstance;
let property: any;
const H = { 'x-staff-token': 'demo-staff' };
const keys = ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'OPENAI_BASE_URL'];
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

async function chat(lines: string[]) {
  const uid = 'panel-' + crypto.randomUUID();
  let id = '';
  for (const text of lines) {
    const r = await app.inject({
      method: 'POST',
      url: '/api/v1/inbox/dev/simulate',
      headers: H,
      payload: { channel: 'web', sender_name: 'Khách', text, external_user_id: uid },
    });
    expect(r.statusCode, r.body).toBe(200);
    id = r.json().conversation_id;
  }
  return id;
}
const analyze = async (id: string) => {
  const r = await app.inject({
    method: 'POST',
    url: `/api/v1/inbox/conversations/${id}/analyze`,
    headers: H,
  });
  expect(r.statusCode, r.body).toBe(200);
  return r.json();
};

describe('đọc giờ, ghi chú, địa chỉ trong lời khách', () => {
  it('giờ: buổi nói trước hoặc sau đều hiểu; "tôi 7h" không thành 19h; lần nhắc cuối thắng', () => {
    expect(clockFromText('giao lúc 7h tối nhé')).toBe('19:00');
    expect(clockFromText('à tối mai 7h đặt bàn 5 người')).toBe('19:00');
    expect(clockFromText('toi mai 7h nha')).toBe('19:00');
    expect(clockFromText('chiều nay lúc 3h30')).toBe('15:30');
    expect(clockFromText('12 giờ trưa')).toBe('12:00');
    expect(clockFromText('tôi 7h tới')).toBe('07:00');
    expect(clockFromText('lúc 18:45, à không 19h30 nha')).toBe('19:30');
    expect(clockFromText('cho 2 trà đào')).toBeNull();
  });
  it('ghi chú AI viết phải có chữ khách thật sự nói', () => {
    expect(keepSaid('Dị ứng tôm · Thêm phô mai', 'mình dị ứng tôm nha')).toBe('Dị ứng tôm');
    expect(keepSaid('Không có', 'cho 1 phở')).toBeNull();
    expect(keepSaid('Thêm phô mai', 'cho 1 phở, tối mai giao')).toBeNull();
    expect(keepSaid('Không hành · Ghế em bé', 'ko hanh nha, cần ghế em bé')).toBe('Không hành · Ghế em bé');
  });
  it('lưu ý món chỉ lấy đúng vế câu; địa chỉ giao bỏ phần giờ hẹn và dặn thêm phía sau', () => {
    const notes = dietNotes([
      { role: 'guest', content: 'cho mình 2 trà đào cam sả ít đá với 1 phở bò tái không hành nha' },
      { role: 'guest', content: 'mình tên Lan 0912345678, mình dị ứng đậu phộng' },
    ] as any);
    expect(notes).toBe('trà đào cam sả ít đá · phở bò tái không hành · dị ứng đậu phộng');
    expect(
      findAddress([
        {
          role: 'guest',
          content: 'giao tới 25 Lê Thánh Tôn, Bến Nghé, quận 1 lúc 7h tối nhé, nhớ cho muỗng đũa',
        },
      ]),
    ).toBe('25 Lê Thánh Tôn, Bến Nghé, quận 1');
  });
});

describe('Tích hợp điền tab Món, Giao hàng, Đặt bàn', () => {
  const LINES = [
    'cho mình 2 trà đào cam sả ít đá với 1 phở bò tái không hành nha',
    'giao tới 25 Lê Thánh Tôn, Bến Nghé, quận 1 lúc 7h tối nhé, nhớ cho muỗng đũa',
    'mình tên Lan 0912345678, mình dị ứng đậu phộng',
    'à tối mai 7h đặt bàn 5 người luôn, có 1 bé nhỏ cần ghế em bé',
  ];

  it('không có khoá AI: theo quy tắc, ghi chú gắn đúng món, giờ giao và giờ đặt bàn không lẫn; không tự lên đơn / giữ bàn', async () => {
    const id = await chat(LINES);
    const r = await analyze(id);
    expect(r.cart.map((x: any) => [x.name, x.qty, x.note])).toEqual([
      ['Trà đào cam sả', 2, 'ít đá'],
      ['Phở bò tái', 1, 'không hành'],
    ]);
    expect(r.order).toEqual({
      fulfillment: 'delivery',
      date: null,
      time: '19:00',
      note: 'dị ứng đậu phộng · cho muỗng đũa',
    });
    expect(r.booking).toEqual({
      date: vnDay(1),
      time: '19:00',
      people: 5,
      area: null,
      note: '1 bé nhỏ cần ghế em bé',
    });
    expect(r.profile.full_name).toBe('Lan');
    const counts = await query<any>(
      'select (select count(*) from svc_order.orders where conversation_id=$1)::int o,(select count(*) from svc_booking.table_bookings where conversation_id=$1)::int b',
      [id],
    );
    expect(counts.rows[0]).toEqual({ o: 0, b: 0 });
  });

  it('chỉ gọi món, không nói đặt bàn: không có bản nháp đặt bàn ("cho 2 người ăn" không phải đặt bàn)', async () => {
    const r = await analyze(await chat(['cho 2 người ăn: 2 phở bò tái mang về nha']));
    expect(r.cart.map((x: any) => [x.name, x.qty])).toEqual([['Phở bò tái', 2]]);
    expect(r.order?.fulfillment).toBe('takeaway');
    expect(r.booking).toBeNull();
  });

  it('có khoá AI: lấy món + ghi chú + giờ + đặt bàn AI đọc; ghi chú AI bịa và giá trị sai bị bỏ', async () => {
    const id = await chat(LINES);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: any, init: any) => {
        const body = String(init?.body || '');
        const reply = (json: unknown) =>
          new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(json) } }] }), {
            status: 200,
          });
        if (body.includes('MÓN KHÁCH MUỐN ĐẶT'))
          return reply({
            items: [
              { name: 'Trà đào cam sả', qty: 2, note: 'Ít đá' },
              { name: 'Phở bò tái', qty: 1, note: 'Thêm phô mai' }, // khách không nói → bỏ
            ],
            fulfillment: 'delivery',
            date: '2020-01-01', // ngày đã qua → bỏ
            time: '19:00',
            note: 'Dị ứng đậu phộng · Cho muỗng đũa',
          });
        if (body.includes('khách không đặt bàn'))
          return reply({
            booking: { date: vnDay(1), time: '25:00', people: 5, area: 'Sân thượng', note: 'Ghế em bé' },
          });
        return new Response('{}', { status: 500 });
      }),
    );
    process.env.OPENAI_API_KEY = 'test-key';
    process.env.OPENAI_BASE_URL = 'http://ai.test/v1';
    try {
      const r = await analyze(id);
      expect(r.cart.map((x: any) => [x.name, x.qty, x.note ?? null])).toEqual([
        ['Trà đào cam sả', 2, 'Ít đá'],
        ['Phở bò tái', 1, null],
      ]);
      expect(r.order).toEqual({
        fulfillment: 'delivery',
        date: null,
        time: '19:00',
        note: 'Dị ứng đậu phộng · Cho muỗng đũa',
      });
      // giờ sai bị bỏ; khu khách không nói ("Sân thượng") bị bỏ
      expect(r.booking).toEqual({ date: vnDay(1), time: null, people: 5, area: null, note: 'Ghế em bé' });
    } finally {
      vi.unstubAllGlobals();
      delete process.env.OPENAI_API_KEY;
      delete process.env.OPENAI_BASE_URL;
    }
  });

  // Google tính lượt miễn phí riêng cho từng mẫu: mẫu chính hết lượt thì mẫu dự phòng vẫn đọc được chat.
  const withGemini = async (backup: (body: string) => Response, run: () => Promise<void>) => {
    const asked: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: any, init: any) => {
        const model = String(url).match(/models\/([^:]+)/)?.[1] ?? '';
        asked.push(model);
        return model === 'gemini-3.1-flash-lite'
          ? backup(String(init?.body || ''))
          : new Response('{}', { status: 429 });
      }),
    );
    process.env.GEMINI_API_KEY = 'test-key';
    try {
      await run();
    } finally {
      vi.unstubAllGlobals();
      delete process.env.GEMINI_API_KEY;
    }
    return asked;
  };
  const geminiSays = (json: unknown) =>
    Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(json) }] } }] });

  it('AI được dặn cách đếm món; hết lượt thì "bún bò đừng cay" không thành tên khách', async () => {
    const id = await chat(['đặt 2 món bún bò với sinh tố, giao giúp chị tới 45/2 Trần Hưng Đạo, quận 1']);
    await query("insert into svc_inbox.messages(conversation_id,role,content) values($1,'ai',$2)", [
      id,
      'Dạ chị cho em xin họ tên và số điện thoại ạ.',
    ]);
    for (const text of ['Ngọc Mai 0908 111 222', 'bún bò đừng cay nha'])
      await query("insert into svc_inbox.messages(conversation_id,role,content) values($1,'guest',$2)", [
        id,
        text,
      ]);
    let prompt = '';
    await withGemini(
      (body) => {
        if (body.includes('MÓN KHÁCH MUỐN ĐẶT')) prompt = body;
        return new Response('{}', { status: 400 });
      },
      async () => {
        const r = await analyze(id);
        expect(r.profile.full_name).toBe('Ngọc Mai');
        expect(r.cart.map((x: any) => [x.name, x.qty])).toEqual([
          ['Bún bò Huế', 1],
          ['Sinh tố bơ', 1],
        ]);
        expect(r.order.fulfillment).toBe('delivery');
      },
    );
    expect(prompt).toContain('là SỐ LOẠI món');
  });

  it('Gemini chính hết lượt (429): mẫu dự phòng đọc chat, các ô vẫn được điền đủ', async () => {
    const id = await chat(['đặt cho mình bàn ngoài trời tối mai 7 rưỡi, 5 người lớn 1 bé', 'mình tên Lan']);
    const asked = await withGemini(
      (body) =>
        body.includes('MÓN KHÁCH MUỐN ĐẶT')
          ? geminiSays({ items: [], fulfillment: 'dine_in', date: vnDay(1), time: '19:30', note: null })
          : body.includes('khách không đặt bàn')
            ? geminiSays({
                booking: { date: vnDay(1), time: '19:30', people: 6, area: 'Ngoài trời', note: null },
              })
            : geminiSays({ full_name: 'Lan', phone: null, country: null, address: null }),
      async () => {
        const r = await analyze(id);
        expect(r.profile.full_name).toBe('Lan');
        expect(r.booking).toEqual({
          date: vnDay(1),
          time: '19:30',
          people: 6,
          area: 'Ngoài trời',
          note: null,
        });
        expect(r.order).toBeNull(); // chỉ đặt bàn: không chép sang phần đơn
        expect(r.ai_missed).toBe(false);
      },
    );
    expect(asked).toContain('gemini-3.5-flash-lite');
  });

  it('cả hai mẫu đều hết lượt: điền theo quy tắc và báo cho nhân viên biết', async () => {
    const id = await chat(LINES);
    await withGemini(
      () => new Response('{}', { status: 429 }),
      async () => {
        const r = await analyze(id);
        expect(r.cart.length).toBeGreaterThan(0);
        expect(r.ai_missed).toBe(true);
      },
    );
  }, 20_000);

  it('nhân viên lên đơn kèm ghi chú món, giờ hẹn, ghi chú đơn; giữ bàn kèm ghi chú', async () => {
    const id = await chat(['cho 1 phở bò tái']);
    const menu = (await app.inject({ url: '/api/v1/inbox/menu', headers: H })).json();
    const pho = menu.find((m: any) => m.name === 'Phở bò tái');
    const o = await app.inject({
      method: 'POST',
      url: `/api/v1/inbox/conversations/${id}/orders`,
      headers: H,
      payload: {
        fulfillment: 'dine_in',
        items: [{ menu_item_id: pho.id, qty: 1, note: 'không hành' }],
        date: vnDay(1),
        time: '12:00',
        notes: 'Dị ứng đậu phộng',
        guest_name: 'Lan',
        guest_phone: '0912345678',
      },
    });
    expect(o.statusCode, o.body).toBe(201);
    expect(o.json()).toMatchObject({ fulfillment: 'dine_in', notes: 'Dị ứng đậu phộng' });
    expect(o.json().items[0].note).toBe('không hành');
    expect(o.json().wanted_at).toBeTruthy();
    const b = await app.inject({
      method: 'POST',
      url: `/api/v1/inbox/conversations/${id}/bookings`,
      headers: H,
      payload: {
        date: vnDay(2),
        time: '19:00',
        party_size: 4,
        guest_name: 'Lan',
        guest_phone: '0912345678',
        notes: 'Ghế em bé',
      },
    });
    expect(b.statusCode, b.body).toBe(201);
    expect(b.json().notes).toBe('Ghế em bé');
  });

  it('thông tin quán có danh sách shipper quen để nhân viên bấm chọn', async () => {
    await query('update svc_shop.properties set shippers=$2::jsonb where id=$1', [
      property.id,
      JSON.stringify([
        { name: 'Anh Tú', phone: '0901 111 222' },
        { name: '', phone: '0909' },
      ]),
    ]);
    try {
      const shop = (await app.inject({ url: '/api/v1/inbox/shop', headers: H })).json();
      expect(shop.shippers).toEqual([{ name: 'Anh Tú', phone: '0901111222' }]);
    } finally {
      await query("update svc_shop.properties set shippers='[]'::jsonb where id=$1", [property.id]);
    }
  });
});
