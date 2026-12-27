// AI lưu thông tin khách tự nói, khách báo "đã ck" (chưa phải đã nhận tiền), tự chọn shipper quen khi đơn giao hàng đã thu tiền.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/server.js';
import { closeDb, initDb, query } from '../src/db.js';
import { executeTool } from '../src/svc/ai/agent.js';
import { normalizeShippers } from '../src/svc/shop/index.js';
import { guestLanguage } from '../src/svc/customer/index.js';

let app: any;
let property: any;
const H = { 'x-staff-token': 'demo-staff' };

beforeAll(async () => {
  await initDb({ memory: true });
  property = (await query<any>("select * from svc_shop.properties where slug='hostia-demo-homestay'"))
    .rows[0];
  app = await buildApp({ initialize: false, property });
});
afterAll(async () => {
  await app.close();
  await closeDb();
});

const newChat = async () =>
  (
    await query<any>(
      "insert into svc_inbox.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",
      [property.id, 'ai-pay-' + crypto.randomUUID()],
    )
  ).rows[0].id as string;
const profileOf = async (id: string) =>
  (await app.inject({ url: `/api/v1/inbox/conversations/${id}/profile`, headers: H })).json();
const order = async (id: string, fulfillment: 'delivery' | 'takeaway') => {
  const menu = (await app.inject({ url: '/api/v1/inbox/menu', headers: H })).json();
  return (
    await app.inject({
      method: 'POST',
      url: `/api/v1/inbox/conversations/${id}/orders`,
      headers: H,
      payload: {
        fulfillment,
        items: [{ menu_item_id: menu[0].id, qty: 1 }],
        guest_name: 'Lan',
        guest_phone: '0901234567',
        ...(fulfillment === 'delivery'
          ? { address: '25 Lê Thánh Tôn, Q1', delivery_fee: 17000, delivery_km: 2.1 }
          : {}),
      },
    })
  ).json();
};
const pay = async (orderId: string) =>
  (
    await app.inject({ method: 'POST', url: `/api/v1/inbox/orders/${orderId}/paid`, headers: H, payload: {} })
  ).json();

describe('AI lưu thông tin khách tự nói', () => {
  it('lưu thẳng vào hồ sơ và panel hiện ngay; bỏ trường sai; không ghi đè ô lễ tân đã gõ', async () => {
    const id = await newChat();
    const ctx = { property, conversation_id: id };
    expect(
      await executeTool(
        'update_guest_profile',
        { full_name: 'Lê Thái Đăng', phone: '0932915390', country: 'vn' },
        ctx,
      ),
    ).toMatchObject({ saved: true });
    const saved = await profileOf(id);
    expect(saved).toMatchObject({ full_name: 'Lê Thái Đăng', phone: '+84932915390', country: 'VN' });
    expect(saved.integrated_at).toBeTruthy(); // panel hiện dữ liệu, không cần bấm Tích hợp
    expect(
      await executeTool('update_guest_profile', { phone: '123', country: 'Vietnam' }, ctx),
    ).toMatchObject({
      saved: false,
    });
    await app.inject({
      method: 'PUT',
      url: `/api/v1/inbox/conversations/${id}/profile`,
      headers: H,
      payload: { full_name: 'Đăng (lễ tân sửa)' },
    });
    await executeTool('update_guest_profile', { full_name: 'Tên Khác' }, ctx);
    expect((await profileOf(id)).full_name).toBe('Đăng (lễ tân sửa)');
  });
});

describe('khách báo đã chuyển khoản', () => {
  it('ghi mốc cho lễ tân kiểm tra, KHÔNG đánh dấu đã thanh toán', async () => {
    const id = await newChat();
    const ctx = { property, conversation_id: id };
    expect(await executeTool('guest_says_paid', {}, ctx)).toMatchObject({ error: expect.any(String) }); // chưa có đơn
    const o = await order(id, 'takeaway');
    expect(await executeTool('guest_says_paid', {}, ctx)).toMatchObject({
      noted: true,
      code: o.code,
      verified: false,
    });
    const row = (
      await query<any>('select payment_status,transfer_claimed_at from svc_order.orders where id=$1', [o.id])
    ).rows[0];
    expect(row.payment_status).not.toBe('paid');
    expect(row.transfer_claimed_at).toBeTruthy();
    const conv = (await query<any>('select * from svc_inbox.conversations where id=$1', [id])).rows[0];
    expect(JSON.stringify(conv)).toContain('chuyển khoản');
  });
});

describe('shipper quen của quán', () => {
  it('chỉ giữ dòng đủ tên + số, bỏ trùng số', () => {
    expect(
      normalizeShippers([
        { name: ' Anh Tùng ', phone: '0912 345 678' },
        { name: 'Trùng', phone: '0912345678' },
        { name: '', phone: '0900000000' },
        { name: 'Sai số', phone: '12' },
      ]),
    ).toEqual([{ name: 'Anh Tùng', phone: '0912345678' }]);
  });

  it('đơn giao hàng vừa thu tiền: chọn người ít đơn nhất và báo khách; đơn mang về thì không', async () => {
    await query('update svc_shop.properties set shippers=$2::jsonb where id=$1', [
      property.id,
      JSON.stringify([
        { name: 'Anh Tùng', phone: '0912345678' },
        { name: 'Anh Bảo', phone: '0987654321' },
      ]),
    ]);
    const a = await newChat(),
      b = await newChat(),
      c = await newChat();
    const first = await pay((await order(a, 'delivery')).id);
    expect(first).toMatchObject({
      payment_status: 'paid',
      shipper_name: 'Anh Tùng',
      shipper_phone: '0912345678',
    });
    const second = await pay((await order(b, 'delivery')).id);
    expect(second.shipper_name).toBe('Anh Bảo'); // anh Tùng đang có 1 đơn
    const msg = (
      await query<any>("select content from svc_inbox.messages where conversation_id=$1 and role='staff'", [
        a,
      ])
    ).rows.map((r: any) => r.content);
    expect(msg.join('\n')).toContain('Shipper Anh Tùng (0912345678)');
    const takeaway = await pay((await order(c, 'takeaway')).id);
    expect(takeaway.shipper_name ?? null).toBeNull();
    await query("update svc_shop.properties set shippers='[]'::jsonb where id=$1", [property.id]);
  });
});

describe('trả lời theo ngôn ngữ khách vừa nhắn', () => {
  it('khách đổi sang tiếng Anh thì theo tiếng Anh; tin ngắn giữ nguyên; đổi lại tiếng Việt thì theo tiếng Việt', async () => {
    const id = await newChat();
    const say = async (text: string) => {
      await query(
        "insert into svc_inbox.messages(conversation_id,role,content,direction,delivery_status) values($1,'guest',$2,'in','sent')",
        [id, text],
      );
      await new Promise((r) => setTimeout(r, 5));
    };
    await say('Cho mình xem thực đơn với');
    await say('Phở bò bao nhiêu tiền vậy');
    expect(await guestLanguage(id)).toBe('vi');
    await say('Sorry, can I order in English? How much is the beef pho?');
    expect(await guestLanguage(id)).toBe('en');
    await say('ok');
    expect(await guestLanguage(id)).toBe('en');
    await say('Thôi cho mình 2 tô phở bò nha');
    expect(await guestLanguage(id)).toBe('vi');
  });
});
