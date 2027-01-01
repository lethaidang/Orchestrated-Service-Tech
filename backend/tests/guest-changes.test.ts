// Bấm "✦ Tích hợp" lần sau: khách đổi ý thì đơn chưa trả tiền / bàn đang giữ được sửa theo.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/server.js';
import { closeDb, initDb, query } from '../src/db.js';
import { guestAgreed } from '../src/svc/inbox/guest-changes.js';

let app: FastifyInstance;
let property: any;
let menu: any[];
const H = { 'x-staff-token': 'demo-staff' };
const keys = ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'GCP_API_KEY', 'OPENAI_BASE_URL'];
let saved: (string | undefined)[] = [];
beforeAll(async () => {
  saved = keys.map((k) => process.env[k]);
  keys.forEach((k) => delete process.env[k]);
  await initDb({ memory: true });
  property = (await query<any>("select * from svc_shop.properties where slug='hostia-demo-homestay'"))
    .rows[0];
  app = await buildApp({ initialize: false, property });
  menu = (await call('GET', '/api/v1/inbox/menu')).json();
});
afterAll(async () => {
  keys.forEach((k, i) => (saved[i] === undefined ? delete process.env[k] : (process.env[k] = saved[i])));
  try {
    await app?.close();
  } finally {
    await closeDb();
  }
});

const call = (method: 'GET' | 'POST' | 'PATCH' | 'PUT', url: string, payload?: unknown) =>
  app.inject({ method, url, headers: H, ...(payload !== undefined && { payload: payload as any }) });
const vnDay = (plus: number) =>
  new Date(Date.now() + 7 * 3600_000 + plus * 86400_000).toISOString().slice(0, 10);
const says = async (id: string, ...lines: string[]) => {
  // PGlite chỉ ghi giờ tới mili giây: chờ sang mốc mới để tin khách luôn nằm SAU đơn / bàn vừa tạo.
  const now = Date.now();
  while (Date.now() === now) await new Promise((done) => setTimeout(done, 1));
  for (const text of lines)
    await query("insert into svc_inbox.messages(conversation_id,role,content) values($1,'guest',$2)", [
      id,
      text,
    ]);
};
async function chat(...lines: string[]) {
  const id = (
    await query<any>(
      "insert into svc_inbox.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",
      [property.id, 'change-' + crypto.randomUUID()],
    )
  ).rows[0].id as string;
  await says(id, ...lines);
  return id;
}
const analyze = async (id: string, body: object) => {
  const r = await call('POST', `/api/v1/inbox/conversations/${id}/analyze`, body);
  expect(r.statusCode, r.body).toBe(200);
  return r.json();
};
const item = (name: string, qty: number, note?: string) => ({
  menu_item_id: menu.find((m) => m.name === name).id,
  qty,
  ...(note && { note }),
});
async function orderFor(id: string, items: object[], extra: object = {}) {
  const r = await call('POST', `/api/v1/inbox/conversations/${id}/orders`, {
    fulfillment: 'takeaway',
    items,
    guest_name: 'Lan',
    guest_phone: '0912345678',
    ...extra,
  });
  expect(r.statusCode, r.body).toBe(201);
  return r.json();
}
const lines = (order: any) =>
  order.items.map((x: any) => `${x.qty} ${x.name}${x.note ? ` (${x.note})` : ''}`);
const orderNow = async (id: string) => (await call('GET', `/api/v1/inbox/conversations/${id}/fnb`)).json();

/** AI giả: trả lời theo loại câu hỏi. */
const withAi = async (answer: { order?: object; booking?: object }, run: () => Promise<void>) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: any, init: any) => {
      const body = String(init?.body || '');
      const json = body.includes('ĐƠN HIỆN TẠI')
        ? answer.order
        : body.includes('BÀN ĐANG GIỮ')
          ? answer.booking
          : {};
      return Response.json({ choices: [{ message: { content: JSON.stringify(json ?? {}) } }] });
    }),
  );
  process.env.OPENAI_API_KEY = 'test-key';
  process.env.OPENAI_BASE_URL = 'http://ai.test/v1';
  try {
    await run();
  } finally {
    vi.unstubAllGlobals();
    delete process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_BASE_URL;
  }
};

describe('đơn chưa trả tiền', () => {
  it('không có AI: thêm / bớt / bỏ món vào đúng đơn đang có, tổng tính lại; bấm lại không cộng lần nữa', async () => {
    const id = await chat('cho 1 phở bò tái mang về');
    const o = await orderFor(id, [item('Phở bò tái', 1, 'không hành')]);
    await says(id, 'thêm 1 trà đào cam sả nữa nha');
    const waiting = await analyze(id, { order_id: o.id }); // tự chạy: chỉ báo
    expect(waiting.order_edit).toMatchObject({ applied: false, changes: ['thêm 1 Trà đào cam sả'] });
    expect(lines((await orderNow(id)).order)).toEqual(['1 Phở bò tái (không hành)']);

    const done = await analyze(id, { order_id: o.id, apply: true });
    expect(done.order_edit.applied).toBe(true);
    expect(lines(done.order_edit.record)).toEqual(['1 Phở bò tái (không hành)', '1 Trà đào cam sả']);
    expect(done.order_edit.record.total).toBe(65000 + 45000);
    expect((await analyze(id, { order_id: o.id, apply: true })).order_edit).toBeNull();
    expect((await orderNow(id)).order.total).toBe(110000);

    await says(id, 'à cho 2 phở bò tái đi, bỏ trà đào');
    expect(lines((await analyze(id, { order_id: o.id, apply: true })).order_edit.record)).toEqual([
      '2 Phở bò tái (không hành)',
    ]);
  });

  it('có AI: đổi món, cách nhận, giờ, dặn thêm; món AI trả sót mà khách không bỏ thì giữ', async () => {
    const id = await chat('cho 1 phở bò tái, 1 bánh flan mang về');
    const o = await orderFor(id, [item('Phở bò tái', 1), item('Bánh flan caramel', 1)], { notes: 'Gói kỹ' });
    await says(
      id,
      'cho mình thêm 2 trà đào cam sả ít đá, giao tới 10 Nguyễn Huệ quận 1, tối mai 7h, xin muỗng đũa',
    );
    await withAi(
      {
        order: {
          changed: true,
          items: [
            { name: 'Phở bò tái', qty: 1, note: null },
            { name: 'Trà đào cam sả', qty: 2, note: 'ít đá' },
          ],
          fulfillment: 'delivery',
          date: vnDay(1),
          time: '19:00',
          note: 'Xin muỗng đũa',
          address: '10 Nguyễn Huệ quận 1',
          cancel: false,
        },
      },
      async () => {
        const { order_edit: edit } = await analyze(id, { order_id: o.id, apply: true });
        expect(lines(edit.record)).toEqual([
          '1 Phở bò tái',
          '2 Trà đào cam sả (ít đá)',
          '1 Bánh flan caramel',
        ]);
        expect(edit.record).toMatchObject({ fulfillment: 'delivery', notes: 'Gói kỹ · Xin muỗng đũa' });
        expect(new Date(edit.record.wanted_at).toISOString()).toBe(
          new Date(`${vnDay(1)}T19:00:00+07:00`).toISOString(),
        );
        expect(edit.record.total).toBe(edit.record.subtotal + edit.record.delivery_fee);
        expect(edit.locate).toMatch(/10 Nguyễn Huệ/); // panel tra bản đồ rồi sửa phí ship
      },
    );
  });

  it('khách chỉ cảm ơn: không đổi; khách muốn huỷ: chỉ báo, không tự huỷ; giờ ngoài giờ mở cửa: báo, không đổi', async () => {
    const id = await chat('cho 1 phở bò tái mang về');
    const o = await orderFor(id, [item('Phở bò tái', 1)]);
    await says(id, 'cảm ơn quán nha');
    await withAi({ order: { changed: false, items: [] } }, async () => {
      expect((await analyze(id, { order_id: o.id, apply: true })).order_edit).toBeNull();
    });
    await says(id, 'thôi huỷ đơn giúp mình');
    await withAi({ order: { changed: true, items: [], cancel: true } }, async () => {
      const { order_edit: edit } = await analyze(id, { order_id: o.id, apply: true });
      expect(edit).toMatchObject({ applied: false, changes: [] });
      expect(edit.problems[0]).toMatch(/Huỷ đơn/);
    });
    await withAi({ order: { changed: true, items: [], time: '23:30', date: vnDay(1) } }, async () => {
      const { order_edit: edit } = await analyze(id, { order_id: o.id, apply: true });
      expect(edit.problems[0]).toMatch(/ngoài giờ mở cửa/);
    });
    expect((await orderNow(id)).order).toMatchObject({ status: 'confirmed', total: 65000, wanted_at: null });
  });

  it('đơn đã trả tiền hoặc khách báo đã chuyển khoản: không sửa', async () => {
    const id = await chat('cho 1 phở bò tái mang về');
    const o = await orderFor(id, [item('Phở bò tái', 1)]);
    await query('update svc_order.orders set transfer_claimed_at=now() where id=$1', [o.id]);
    await says(id, 'thêm 1 trà đào cam sả');
    expect((await analyze(id, { order_id: o.id, apply: true })).order_edit).toBeNull();
    expect((await orderNow(id)).order.total).toBe(65000);
    // panel không gửi mã đơn đã khoá: món gọi thêm được đọc riêng để báo lễ tân lên đơn mới
    expect((await analyze(id, { apply: true })).cart).toMatchObject([{ name: 'Trà đào cam sả', qty: 1 }]);
  });

  it('không sửa được đơn của cuộc chat khác', async () => {
    const mine = await chat('thêm 1 trà đào cam sả');
    const other = await chat('cho 1 phở bò tái');
    const o = await orderFor(other, [item('Phở bò tái', 1)]);
    await says(mine, 'thêm 1 trà đào cam sả');
    expect((await analyze(mine, { order_id: o.id, apply: true })).order_edit).toBeNull();
  });
});

describe('bàn đang giữ', () => {
  const book = async (id: string, people: number, time: string, day = 3) => {
    const r = await call('POST', `/api/v1/inbox/conversations/${id}/bookings`, {
      date: vnDay(day),
      time,
      party_size: people,
      guest_name: 'Lan',
      guest_phone: '0912345678',
    });
    expect(r.statusCode, r.body).toBe(201);
    return r.json();
  };

  it('đổi giờ, thêm người: vẫn mã cũ, bàn đủ chỗ; tự chạy chỉ báo; bấm lại không đổi thêm', async () => {
    const id = await chat('đặt bàn 2 người');
    const b = await book(id, 2, '18:00');
    await says(id, 'cho mình dời sang 7h tối nha, thêm 4 người nữa');
    expect((await analyze(id, { booking_id: b.id })).booking_edit).toMatchObject({
      applied: false,
      changes: [expect.stringMatching(/19:00/), '2 → 6 người'],
    });
    const { booking_edit: edit } = await analyze(id, { booking_id: b.id, apply: true });
    expect(edit.record).toMatchObject({ code: b.code, party_size: 6, status: 'booked' });
    expect(new Date(edit.record.booked_at).toISOString()).toBe(
      new Date(`${vnDay(3)}T19:00:00+07:00`).toISOString(),
    );
    const seats = await query<any>(
      'select t.seats from svc_booking.table_bookings b join svc_booking.dining_tables t on t.id=b.table_id where b.id=$1',
      [b.id],
    );
    expect(seats.rows[0].seats).toBeGreaterThanOrEqual(6);
    expect((await analyze(id, { booking_id: b.id, apply: true })).booking_edit).toBeNull();
  });

  it('hết bàn giờ khách muốn: giữ nguyên bàn cũ và báo; chỉ thêm yêu cầu thì không đổi bàn', async () => {
    const id = await chat('đặt bàn 2 người');
    const b = await book(id, 2, '11:00', 5);
    await says(id, 'đổi sang 40 người nha');
    await withAi({ booking: { people: 40 } }, async () => {
      const { booking_edit: edit } = await analyze(id, { booking_id: b.id, apply: true });
      expect(edit).toMatchObject({ applied: false, changes: [] });
      expect(edit.problems[0]).toMatch(/hết bàn/);
    });
    await says(id, 'bàn có ghế em bé giúp mình');
    await withAi({ booking: { note: 'Ghế em bé' } }, async () => {
      const { booking_edit: edit } = await analyze(id, { booking_id: b.id, apply: true });
      expect(edit.record).toMatchObject({ table_code: b.table_code, party_size: 2, notes: 'Ghế em bé' });
    });
  });
});

it('lên đơn lưu lại hồ sơ mà lễ tân không sửa: khách đổi SĐT, địa chỉ sau đó vẫn cập nhật; ô lễ tân tự gõ thì giữ', async () => {
  const id = await chat('mình tên Lan 0912345678, giao tới 25 Lê Thánh Tôn, quận 1');
  const { profile } = await analyze(id, {});
  await call('PUT', `/api/v1/inbox/conversations/${id}/profile`, { ...profile, full_name: 'Nguyễn Lan' });
  await says(id, 'à đổi số khác nha 0987654321', 'giao tới 10 Nguyễn Huệ, quận 1 nha');
  expect((await analyze(id, { apply: true })).profile).toMatchObject({
    full_name: 'Nguyễn Lan',
    phone: '+84987654321',
    address: '10 Nguyễn Huệ, quận 1',
  });
});

describe('tên, SĐT, địa chỉ: đúng ô, và đổi theo khách khi bấm nút', () => {
  // Không có AI (Gemini hết lượt): cách đọc theo quy tắc cũng phải vào đúng ô.
  it.each([
    [
      ['Tuấn 0987654321, giao tới 25 Lê Thánh Tôn, quận 1'],
      'Tuấn',
      '+84987654321',
      '25 Lê Thánh Tôn, quận 1',
    ],
    [
      [
        'Q:Dạ cho em xin họ tên, số điện thoại, địa chỉ ạ',
        'Nguyễn Thị Mai\n0908111222\n45/2 Trần Hưng Đạo, quận 5',
      ],
      'Nguyễn Thị Mai',
      '+84908111222',
      '45/2 Trần Hưng Đạo, quận 5',
    ],
    [
      ['Q:Dạ cho em xin họ tên, số điện thoại, địa chỉ ạ', '123 cách mạng tháng 8 q3 , hùng, 0933 444 555'],
      'Hùng',
      '+84933444555',
      '123 cách mạng tháng 8 q3',
    ],
    [
      ['giao tới 25 Lê Thánh Tôn, quận 1', 'à lộn địa chỉ, 10 Nguyễn Huệ quận 1 mới đúng'],
      null,
      null,
      '10 Nguyễn Huệ quận 1',
    ],
    [
      ['mình là Hoa, sđt 0901234567, giao 5 Hai Bà Trưng q1', 'đổi người nhận là anh Nam 0977888999 nha'],
      'Nam',
      '+84977888999',
      '5 Hai Bà Trưng q1',
    ],
    [['dia chi 12 ly tu trong q1, ten Duc, sdt 0912 000 111'], 'Duc', '+84912000111', '12 ly tu trong q1'],
    [['giao tới 12 Võ Văn Ngân, Thủ Đức, 0912 000 111'], null, '+84912000111', '12 Võ Văn Ngân, Thủ Đức'],
    [['giao tới 25 Lê Lợi quận 1 0987 654 321 tên Lan'], 'Lan', '+84987654321', '25 Lê Lợi quận 1'],
    [
      [
        'ship 3 bún bò huế, 1 ko giò heo, tới hẻm 72 phan đình phùng phú nhuận',
        'Q:Dạ mình cho em xin tên và số điện thoại ạ',
        'ngọc anh 0909123123',
        'nhầm số, 0909123456',
      ],
      'Ngọc Anh',
      '+84909123456',
      'hẻm 72 phan đình phùng phú nhuận',
    ],
    [['đổi địa chỉ giao tới 10 nguyễn huệ q1 nha công ty mình'], null, null, '10 nguyễn huệ q1'],
    [['Dạ 0912345678', 'cho 0909111222 2 phở bò tái'], null, '+84909111222', null],
    [['tên quán là gì vậy', 'cho 1 phở bò tái giao tận nơi'], null, null, null],
  ])('%j', async (said, full_name, phone, address) => {
    const id = await chat();
    for (const text of said as string[])
      await query('insert into svc_inbox.messages(conversation_id,role,content) values($1,$2,$3)', [
        id,
        text.startsWith('Q:') ? 'ai' : 'guest',
        text.replace(/^Q:/, ''),
      ]);
    expect((await analyze(id, {})).profile).toMatchObject({ full_name, phone, address });
  });

  it('lễ tân đã gõ tay, khách sửa lại sau đó: tự chạy chỉ báo, bấm nút thì đổi; đơn và bàn đang có mang số mới', async () => {
    const id = await chat('mình tên Lan 0912345678');
    const put = (body: object) => call('PUT', `/api/v1/inbox/conversations/${id}/profile`, body);
    await put({ full_name: 'Nguyễn Lan', phone: '0911111111', address: '25 Lê Thánh Tôn, Bến Nghé, Quận 1' });
    // tin cũ không đè chữ lễ tân
    expect((await analyze(id, { apply: true })).profile).toMatchObject({
      full_name: 'Nguyễn Lan',
      phone: '+84911111111',
    });
    const o = await orderFor(id, [item('Phở bò tái', 1)], {
      guest_name: 'Nguyễn Lan',
      guest_phone: '+84911111111',
    });

    await says(id, 'à nhầm số, 0987654321 mới đúng', 'địa chỉ: 10 Nguyễn Huệ, quận 1 nha');
    const auto = await analyze(id, { order_id: o.id });
    expect(auto.contact_waiting).toEqual([
      { field: 'phone', value: '+84987654321' },
      { field: 'address', value: '10 Nguyễn Huệ, quận 1' },
    ]);
    expect(auto.profile.phone).toBe('+84911111111');
    expect((await analyze(id, { order_id: o.id, apply: true })).profile).toMatchObject({
      full_name: 'Nguyễn Lan',
      phone: '+84987654321',
      address: '10 Nguyễn Huệ, quận 1',
    });
    expect((await orderNow(id)).order).toMatchObject({
      guest_name: 'Nguyễn Lan',
      guest_phone: '+84987654321',
    });

    await says(id, 'đổi tên người nhận là Minh nha');
    expect((await analyze(id, { order_id: o.id, apply: true })).profile.full_name).toBe('Minh');
    // đơn đã trả tiền thì không sửa, chỉ báo lễ tân
    await query("update svc_order.orders set payment_status='paid' where id=$1", [o.id]);
    await says(id, 'đổi tên người nhận là Hùng nha');
    const paid = await analyze(id, { apply: true });
    expect(paid.profile.full_name).toBe('Hùng');
    expect(paid.old_contact_orders).toEqual([o.code]);
    expect((await orderNow(id)).order.guest_name).toBe('Minh');
    // lễ tân gõ lại sau tin đó thì chữ lễ tân thắng
    await put({ full_name: 'Trần Minh' });
    expect((await analyze(id, { order_id: o.id, apply: true })).profile.full_name).toBe('Trần Minh');
  });

  it('khách chỉ nhắc lại địa chỉ cũ: giữ địa chỉ đầy đủ lễ tân đã chọn', async () => {
    const id = await chat('mình tên Lan 0912345678');
    await call('PUT', `/api/v1/inbox/conversations/${id}/profile`, {
      address: '25 Lê Thánh Tôn, Phường Sài Gòn, Hồ Chí Minh',
    });
    await says(id, 'giao tới 25 Lê Thánh Tôn, quận 1 nha');
    expect((await analyze(id, { apply: true })).profile.address).toBe(
      '25 Lê Thánh Tôn, Phường Sài Gòn, Hồ Chí Minh',
    );
  });
});

describe('khách đồng ý chốt thì AI tự tích hợp', () => {
  const ASK =
    'Q:Dạ em đọc lại đơn: 2 phở bò tái, mang về, tổng 130.000đ, Lan 0912345678. Mình xác nhận giúp em nha?';
  const agreed = (said: string[]) =>
    guestAgreed(
      said.map((x) => ({ role: x.startsWith('Q:') ? 'ai' : 'guest', content: x.replace(/^Q:/, '') })),
    );
  it.each([
    [[ASK, 'ok chốt nha']],
    [[ASK, 'dạ đúng rồi em']],
    [[ASK, 'uh']],
    [['Q:Dạ em ghi 3 bún bò Huế, chị Ngọc Anh. Em lên đơn nha?', 'okii']],
    [[ASK, 'yes please']],
    [[ASK, 'đúng rồi, thêm 1 trà đào nữa nha']],
    [[ASK, 'không cần gì thêm đâu, chốt nha']],
    [[ASK, 'chốt 2 phở thôi nha']],
    [[ASK, 'ok chốt', 'Q:Dạ em cảm ơn chị ạ', 'cảm ơn em']],
    [['Q:Dạ em ghi 1 cơm gà giao 25 Lê Lợi. Chị Lan chốt giúp em nha?', 'oke em']],
    [['Q:Dạ 19:00 hết bàn, em giữ bàn 19:30 cho mình được không ạ?', 'ok em']],
    [['cho 2 phở mang về, Lan 0912345678, chốt luôn nha']],
  ])('đã chốt: %j', (said) => expect(agreed(said)).toBe(true));
  it.each([
    [[ASK]],
    [[ASK, 'chưa, để mình hỏi bạn đã']],
    [[ASK, 'để hỏi bạn đã, có gì nhắn lại']],
    [[ASK, 'de minh coi lai da']],
    [[ASK, 'ok mà ship bao lâu vậy']],
    [[ASK, 'đổi thành 3 phở nha']],
    [[ASK, 'chốt đơn được chưa?']],
    [[ASK, 'ok', 'Q:Dạ em lên đơn rồi ạ', 'quán mở tới mấy giờ vậy em']],
    [['Q:Dạ mình cho em xin họ tên và số điện thoại ạ', 'dạ Lan 0912345678']],
    [['Q:Dạ cho em xin họ tên và số điện thoại để lên đơn nha', 'ok Lan 0912345678']],
    [['Q:Dạ mình muốn đặt bàn mấy người ạ', 'ok 4 người']],
    [['giữ bàn cho mình 4 người tối nay nha']],
    [['Q:Dạ em đã lên đơn cho mình rồi ạ', 'ok em']],
    [['Q:Dạ nhân viên sẽ xác nhận đơn giao ngay ạ', 'ok em']],
  ])('chưa chốt: %j', (said) => expect(agreed(said)).toBe(false));

  it('tự chạy: chưa chốt chỉ báo; khách ok thì sửa đơn chưa trả tiền và ô lễ tân đã gõ, không tự tạo đơn', async () => {
    const id = await chat('cho 1 phở bò tái mang về, mình tên Lan 0912345678');
    await call('PUT', `/api/v1/inbox/conversations/${id}/profile`, { full_name: 'Nguyễn Lan' });
    const o = await orderFor(id, [item('Phở bò tái', 1)], { guest_name: 'Nguyễn Lan' });
    await says(id, 'thêm 1 trà đào cam sả, đổi người nhận là Minh nha');
    const waiting = await analyze(id, { order_id: o.id });
    expect(waiting).toMatchObject({ agreed: false, order_edit: { applied: false } });
    expect(waiting.profile.full_name).toBe('Nguyễn Lan');

    await query("insert into svc_inbox.messages(conversation_id,role,content) values($1,'ai',$2)", [
      id,
      'Dạ em đọc lại: 1 phở bò tái, 1 trà đào cam sả, mang về, người nhận Minh. Mình xác nhận giúp em nha?',
    ]);
    await says(id, 'ok chốt em');
    const done = await analyze(id, { order_id: o.id });
    expect(done).toMatchObject({ agreed: true, contact_waiting: [], order_edit: { applied: true } });
    expect(done.profile.full_name).toBe('Minh');
    const now = (await orderNow(id)).order;
    expect(lines(now)).toEqual(['1 Phở bò tái', '1 Trà đào cam sả']);
    expect(now.guest_name).toBe('Minh');

    const fresh = await chat(ASK.slice(2), 'cho 2 phở bò tái mang về, chốt nha');
    expect(await analyze(fresh, {})).toMatchObject({ agreed: true, cart: [{ qty: 2 }] });
    expect((await orderNow(fresh)).order).toBeNull();
  });

  it('chat dài hơn 60 tin: món gọi từ đầu vẫn được đọc', async () => {
    const id = await chat(
      'cho 2 phở bò tái mang về nha',
      ...Array.from({ length: 70 }, (_, i) => `tin số ${i} hihi`),
    );
    expect((await analyze(id, {})).cart).toMatchObject([{ name: 'Phở bò tái', qty: 2 }]);
  });
});
