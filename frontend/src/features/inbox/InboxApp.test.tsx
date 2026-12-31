// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setToken } from '../../shared/api/session';
import { createEventStream, failure, startFakeServer } from '../../test/fakeServer';
import { renderWithQuery } from '../../test/renderWithQuery';
import { InboxApp } from './InboxApp';

const LAN = '/api/v1/inbox/conversations/lan';
const conversation = {
  id: 'lan',
  channel: 'zalo',
  guest_display_name: 'Chị Lan',
  mode: 'ai',
  preview: 'Còn bàn không?',
  unread_count: 1,
  last_message_at: '2026-12-25T09:00:00Z',
};
const guestMessage = {
  id: 1,
  conversation_id: 'lan',
  role: 'guest',
  content: 'Còn bàn không? <img src=x>',
  created_at: '2026-12-25T09:00:00Z',
};
const aiProfile = {
  full_name: 'Nguyễn Lan',
  phone: '+84912345678',
  filled_by: { full_name: 'ai', phone: 'ai' },
};

let events: ReturnType<typeof createEventStream>;
let server: ReturnType<typeof startFakeServer>;

beforeEach(() => {
  setToken('ma-phien');
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('min-width: 761px') }));
  Element.prototype.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  events = createEventStream();
  server = startFakeServer({
    'GET /api/v1/auth/me': () => ({ user: { username: 'nv', name: 'Nhân viên' }, tenant: {} }),
    'GET /api/v1/inbox/conversations': () => [conversation],
    'GET /api/v1/inbox/stream': () => events.response(),
    'GET /api/v1/tenant/settings': () => ({ public_api_key: null }), // khung Trợ lý AI hỏi mã của chi nhánh
    'GET /api/v1/inbox/menu': () => [],
    'GET /api/v1/inbox/shop': () => ({ open_time: '07:00', close_time: '22:00' }),
    'GET /api/v1/inbox/tables': () => ({ tables: [], areas: [], available: 0 }),
    [`GET ${LAN}/messages`]: () => [guestMessage],
    [`GET ${LAN}/profile`]: () => aiProfile,
    [`GET ${LAN}/fnb`]: () => ({ order: null, booking: null }),
    [`POST ${LAN}/read`]: () => ({}),
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  history.replaceState(null, '', '/'); // test mở trang khu (?khu=…) không lây sang test sau
  expect(server.problems).toEqual([]);
});

async function openLan() {
  const user = userEvent.setup();
  renderWithQuery(<InboxApp isDev={false} />);
  await user.click(await screen.findByText('Chị Lan'));
  await screen.findByText(guestMessage.content);
  return user;
}

it('chưa đăng nhập thì hiện màn đăng nhập, đăng nhập xong vào hộp thư', async () => {
  setToken('');
  let attempts = 0;
  server.handlers['POST /api/v1/auth/login'] = () =>
    attempts++
      ? { token: 'ma-moi', tenant: { property_id: 'cn' } }
      : failure(401, 'Sai tài khoản hoặc mật khẩu.');
  const user = userEvent.setup();
  renderWithQuery(<InboxApp isDev={false} />);
  await user.type(screen.getByLabelText('Tên đăng nhập'), ' NV ');
  await user.type(screen.getByLabelText('Mật khẩu'), 'matkhau');
  await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
  expect((await screen.findByRole('alert')).textContent).toBe('Sai tài khoản hoặc mật khẩu.');

  await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
  expect(await screen.findByText('Chị Lan')).toBeTruthy();
  expect(server.sent('POST', '/api/v1/auth/login')[1].json).toEqual({ username: 'nv', password: 'matkhau' });
});

it('mở chat: hiện tin dạng chữ thường và đánh dấu đã đọc', async () => {
  await openLan();
  expect(document.querySelector('.co-msg img[src="x"]')).toBeNull();
  await waitFor(() => expect(server.sent('POST', `${LAN}/read`)).toHaveLength(1));
});

it('gửi lỗi rồi gửi lại cùng nội dung thì dùng lại khoá chống gửi trùng', async () => {
  let attempts = 0;
  server.handlers[`POST ${LAN}/messages`] = ({ json }) =>
    attempts++ ? { ...guestMessage, id: 2, role: 'staff', content: json.text } : failure(500, 'máy chủ bận');
  const user = await openLan();
  const input = screen.getByLabelText('Tin nhắn');
  await user.type(input, 'Dạ còn ạ{Enter}');
  expect(await screen.findByText(/Gửi không thành công: máy chủ bận/)).toBeTruthy();
  await user.type(input, 'Dạ còn ạ{Enter}');
  await waitFor(() => expect(document.querySelector('.co-msg.staff')?.textContent).toContain('Dạ còn ạ'));
  const [first, second] = server.sent('POST', `${LAN}/messages`);
  expect(first.headers.get('idempotency-key')).toBeTruthy();
  expect(second.headers.get('idempotency-key')).toBe(first.headers.get('idempotency-key'));
});

it('nhận tin mới trực tiếp mà không cần tải lại', async () => {
  await openLan();
  events.push('message.created', { ...guestMessage, id: 3, content: 'Cho 4 người nha' });
  expect((await screen.findAllByText('Cho 4 người nha')).length).toBeGreaterThan(0);
});

it('sự kiện tới muộn thì chèn tin theo giờ gửi, không dồn xuống cuối', async () => {
  await openLan();
  events.push('message.created', {
    ...guestMessage,
    id: 5,
    content: 'Tin sau',
    created_at: '2026-12-25T09:05:00Z',
  });
  events.push('message.created', {
    ...guestMessage,
    id: 4,
    content: 'Tin trước',
    created_at: '2026-12-25T09:04:00Z',
  });
  await waitFor(() => {
    const ids = [...document.querySelectorAll<HTMLElement>('.co-msg')].map((message) => message.dataset.id);
    expect(ids).toEqual(['1', '4', '5']);
  });
});

it('chỉ điền thông tin AI đọc được sau khi nhân viên bấm "Tích hợp"', async () => {
  const cart = [{ menu_item_id: 'pho', name: 'Phở', price: 65000, qty: 2 }];
  server.handlers[`POST ${LAN}/analyze`] = () => ({ cart });
  const user = await openLan();
  const name = screen.getByLabelText<HTMLInputElement>('Họ và tên', { selector: 'input' });
  await waitFor(() => expect(server.sent('GET', `${LAN}/profile`).length).toBeGreaterThan(0));
  expect(name.value).toBe('');

  await user.click(screen.getByRole('button', { name: /Tích hợp: AI/ }));
  await waitFor(() => expect(name.value).toBe('Nguyễn Lan'));
  expect(await screen.findByText(/2 phần món trong giỏ/)).toBeTruthy();
  // Tích hợp không được tự lên đơn hay gửi gì cho khách.
  expect(server.sent('POST', `${LAN}/orders`)).toHaveLength(0);
  expect(server.sent('POST', `${LAN}/messages`)).toHaveLength(0);
});

it('"Tích hợp" điền ghi chú từng món, cách nhận, giờ, ghi chú đơn và bản nháp đặt bàn; không tự giữ bàn', async () => {
  const cart = [{ menu_item_id: 'pho', name: 'Phở', price: 65000, qty: 1, note: 'không hành' }];
  server.handlers[`POST ${LAN}/analyze`] = () => ({
    cart,
    order: { fulfillment: 'dine_in', date: null, time: '19:00', note: 'Dị ứng đậu phộng' },
    booking: { date: null, time: '19:00', people: 5, area: null, note: 'Ghế em bé' },
  });
  const user = await openLan();
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  await user.click(screen.getByRole('button', { name: /Tích hợp: AI/ }));
  expect(await screen.findByText(/ăn tại quán lúc 19:00/)).toBeTruthy();
  await user.click(panel.getByRole('tab', { name: 'Món' }));
  expect(panel.getByLabelText<HTMLInputElement>('Ghi chú cho Phở').value).toBe('không hành');
  expect(panel.getByRole('button', { name: 'Ăn tại quán' }).getAttribute('aria-pressed')).toBe('true');
  expect(panel.getByDisplayValue('Dị ứng đậu phộng')).toBeTruthy();
  await user.click(panel.getByRole('tab', { name: 'Đặt bàn' }));
  expect(panel.getByDisplayValue('Ghế em bé')).toBeTruthy();
  expect(server.sent('POST', `${LAN}/bookings`)).toHaveLength(0);
  expect(server.sent('POST', `${LAN}/orders`)).toHaveLength(0);
});

/** Khách nhắn thêm một tin lúc này (panel chỉ tự đọc tin trong 24 giờ). */
const guestSays = (id: number, content: string, sentAt = Date.now()) =>
  events.push('message.created', {
    ...guestMessage,
    id,
    content,
    created_at: new Date(sentAt).toISOString(),
  });

it('khách nhắn xong: AI tự điền thông tin, món, đặt bàn một lần, không cần bấm nút; không tự lên đơn', async () => {
  const cart = [{ menu_item_id: 'pho', name: 'Phở', price: 65000, qty: 2 }];
  server.handlers[`POST ${LAN}/analyze`] = () => ({
    cart,
    order: { fulfillment: 'delivery', date: null, time: null, note: null },
    booking: { date: null, time: '19:00', people: 4, area: null, note: 'Ghế em bé' },
  });
  const user = await openLan();
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  const now = Date.now();
  guestSays(11, 'cho 2 phở', now - 1000);
  guestSays(12, 'giao tận nơi nha', now);
  expect(await screen.findByText(/AI tự điền: .*2 phần món trong giỏ/, {}, { timeout: 5000 })).toBeTruthy();
  expect(server.sent('POST', `${LAN}/analyze`)).toHaveLength(1); // hai tin liền nhau chỉ đọc một lần
  expect(panel.getByLabelText<HTMLInputElement>('Họ và tên', { selector: 'input' }).value).toBe('Nguyễn Lan');
  await user.click(panel.getByRole('tab', { name: 'Đặt bàn' }));
  expect(panel.getByDisplayValue('Ghế em bé')).toBeTruthy();
  expect(server.sent('POST', `${LAN}/orders`)).toHaveLength(0);
  expect(server.sent('POST', `${LAN}/bookings`)).toHaveLength(0);
  expect(server.sent('POST', `${LAN}/messages`)).toHaveLength(0);
}, 12_000);

it('khách muốn giao tận nơi: Giao hàng tự có vị trí, km, phí ship trước khi lên đơn; thanh toán xong gắn đúng vị trí đó', async () => {
  const mapAddress = '25 Lê Thánh Tôn, Phường Sài Gòn, Hồ Chí Minh'; // bản đồ ghi khác chữ khách nói
  server.handlers[`GET ${LAN}/profile`] = () => profileWithAddress;
  server.handlers[`POST ${LAN}/analyze`] = () => ({
    cart: [{ menu_item_id: 'pho', name: 'Phở', price: 65000, qty: 1 }],
    order: { fulfillment: 'delivery', date: null, time: null, note: null },
  });
  server.handlers['POST /api/v1/inbox/maps/locate'] = () => ({
    quote: { address: mapAddress, km: 2.5, minutes: 6, fee: 19000, to: { lat: 10.78, lon: 106.7 } },
  });
  server.handlers['PATCH /api/v1/inbox/orders/o1'] = ({ json }) => ({ ...paidOrder, ...json });
  server.handlers['GET /api/v1/inbox/orders/o1/qr'] = () => ({ qr_url: null, total: 65000 });
  server.handlers['POST /api/v1/inbox/orders/o1/courier/quote'] = () => ({ live: false, quotes: [] });
  const user = await openLan();
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  guestSays(31, 'giao tận nơi nha');
  await user.click(panel.getByRole('tab', { name: 'Giao hàng' }));
  expect(await panel.findByText(/2,5 km, ~6 phút, phí ship 19\.000/, {}, { timeout: 7000 })).toBeTruthy();
  expect(server.sent('PATCH', '/api/v1/inbox/orders/o1')).toHaveLength(0);

  events.push('order.updated', paidOrder);
  await waitFor(
    () =>
      expect(server.sent('PATCH', '/api/v1/inbox/orders/o1').map((call) => call.json)).toEqual([
        { address: mapAddress, delivery_km: 2.5, delivery_fee: 19000 },
      ]),
    { timeout: 3000 },
  );
  expect(server.sent('POST', '/api/v1/inbox/maps/locate')).toHaveLength(1);
}, 15_000);

it('tự điền: nhân viên xoá món thì không điền lại; khách đặt lại y như đơn cũ thì vẫn điền', async () => {
  const pho = { menu_item_id: 'pho', name: 'Phở', price: 65000, qty: 1 };
  let order: object | null = null;
  server.handlers['GET /api/v1/inbox/menu'] = () => [
    { id: 'pho', name: 'Phở', category: 'Món nước', description: null, price: 65000 },
  ];
  server.handlers[`GET ${LAN}/fnb`] = () => ({ order, booking: null });
  server.handlers[`POST ${LAN}/analyze`] = () => ({ cart: [pho], order: null, booking: null });
  server.handlers['GET /api/v1/inbox/orders/o1/qr'] = () => ({ qr_url: null, total: 65000 });
  const user = await openLan();
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  await user.click(panel.getByRole('tab', { name: 'Món' }));
  guestSays(41, 'cho 1 phở', Date.now() - 2000);
  await user.click((await panel.findAllByRole('button', { name: /Bớt.*Phở/ }, { timeout: 6000 }))[0]);
  expect(panel.queryAllByRole('button', { name: /Bớt.*Phở/ })).toHaveLength(0);
  guestSays(42, 'ok em', Date.now() - 1000);
  await waitFor(() => expect(server.sent('POST', `${LAN}/analyze`)).toHaveLength(2), { timeout: 6000 });
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(panel.queryAllByRole('button', { name: /Bớt.*Phở/ })).toHaveLength(0);

  order = { ...deliveryOrder, fulfillment: 'takeaway', status: 'completed', payment_status: 'paid' };
  events.push('order.updated', order);
  await new Promise((resolve) => setTimeout(resolve, 700));
  guestSays(43, 'cho 1 phở nữa như cũ');
  expect(await panel.findAllByRole('button', { name: /Bớt.*Phở/ }, { timeout: 6000 })).toBeTruthy();
}, 25_000);

it('AI tự đọc không đè chữ nhân viên đang gõ; tin của quán và chat cũ thì không tự đọc', async () => {
  server.handlers[`POST ${LAN}/analyze`] = () => ({ cart: [], order: null, booking: null });
  server.handlers[`PUT ${LAN}/profile`] = ({ json }) => json;
  const user = await openLan(); // tin khách trong chat này đã quá 24 giờ
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  events.push('message.created', {
    ...guestMessage,
    id: 21,
    role: 'ai',
    content: 'Dạ quán còn bàn ạ',
    created_at: new Date().toISOString(),
  });
  await screen.findAllByText('Dạ quán còn bàn ạ');
  await new Promise((resolve) => setTimeout(resolve, 2800));
  expect(server.sent('POST', `${LAN}/analyze`)).toHaveLength(0);

  await user.click(panel.getByRole('tab', { name: 'Khách' }));
  const name = panel.getByLabelText<HTMLInputElement>('Họ và tên', { selector: 'input' });
  await user.type(name, 'Chị Lan Quận 1');
  guestSays(22, 'ok em');
  await waitFor(() => expect(server.sent('POST', `${LAN}/analyze`)).toHaveLength(1), { timeout: 5000 });
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(name.value).toBe('Chị Lan Quận 1');
}, 15_000);

const address = '25 Lê Thánh Tôn, Bến Nghé, Quận 1';
const profileWithAddress = {
  ...aiProfile,
  conversation_id: 'lan',
  address,
  filled_by: { ...aiProfile.filled_by, address: 'ai' },
  integrated_at: '2026-12-29T08:00:00Z', // AI lưu thông tin khách tự nói thì panel hiện ngay
};
const deliveryOrder = {
  id: 'o1',
  conversation_id: 'lan',
  code: 'DON-ABC',
  status: 'confirmed',
  payment_status: 'unpaid',
  fulfillment: 'delivery',
  items: [{ name: 'Phở', qty: 1, price: 65000 }],
  subtotal: 65000,
  total: 65000,
  guest_name: 'Nguyễn Lan',
  guest_phone: '+84912345678',
  address: null,
  delivery_fee: 15000,
  delivery_km: null,
  shipper_name: null,
  shipper_phone: null,
  wanted_at: null,
  paid_at: null,
  notes: null,
  courier: null,
  created_at: '2026-12-29T07:50:00Z',
};

const paidOrder = { ...deliveryOrder, payment_status: 'paid', paid_at: '2026-12-29T08:00:00Z' };

it('ghi chú nhanh: nước có mức ngọt, mức đá (mỗi nhóm chọn một); ô dị ứng chỉ hiện khi có món ăn', async () => {
  const tra = { menu_item_id: 'tra', name: 'Trà đào', price: 45000, qty: 1 };
  server.handlers['GET /api/v1/inbox/menu'] = () => [
    { id: 'tra', name: 'Trà đào', category: 'Đồ uống', description: null, price: 45000 },
    { id: 'pho', name: 'Phở', category: 'Món nước', description: null, price: 65000 },
  ];
  server.handlers[`POST ${LAN}/analyze`] = () => ({ cart: [tra], order: null });
  const user = await openLan();
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  await user.click(screen.getByRole('button', { name: /Tích hợp: AI/ }));
  await screen.findByText(/1 phần món trong giỏ/);
  await user.click(panel.getByRole('tab', { name: 'Món' }));
  await user.click(await panel.findByRole('button', { name: 'Ít đường' }));
  await user.click(panel.getByRole('button', { name: 'Rất ngọt' }));
  await user.click(panel.getByRole('button', { name: 'Ít đá' }));
  expect(panel.getByLabelText<HTMLInputElement>('Ghi chú cho Trà đào').value).toBe('Rất ngọt, Ít đá');
  expect(panel.queryByText('Dị ứng / không ăn được')).toBeNull(); // chỉ có nước
  expect(panel.queryByRole('button', { name: 'Không hành' })).toBeNull();

  await user.click(panel.getByRole('button', { name: /Thêm Phở/ }));
  expect(await panel.findByText('Dị ứng / không ăn được')).toBeTruthy();
  expect(panel.getByRole('button', { name: 'Không hành' })).toBeTruthy();
  expect(panel.getByRole('button', { name: 'Rất ngọt' })).toBeTruthy(); // cả hai cùng hiện
});

it('AI bận lúc bấm "✦ Tích hợp": vẫn điền phần đọc được và báo nhân viên kiểm tra lại', async () => {
  const cart = [{ menu_item_id: 'pho', name: 'Phở', price: 65000, qty: 2 }];
  server.handlers[`POST ${LAN}/analyze`] = () => ({ cart, order: null, booking: null, ai_missed: true });
  const user = await openLan();
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  await user.click(screen.getByRole('button', { name: /Tích hợp: AI/ }));
  expect(await screen.findByText(/AI đang bận nên chỉ điền được phần dễ đọc/)).toBeTruthy();
  await user.click(panel.getByRole('tab', { name: 'Món' }));
  expect(await panel.findByLabelText('Ghi chú cho Phở')).toBeTruthy();
});

it('lên món giao tận nơi không cần địa chỉ: ghi chú món, dị ứng vào đơn; chưa thanh toán thì Giao hàng chờ', async () => {
  const cart = [{ menu_item_id: 'pho', name: 'Phở', price: 65000, qty: 1 }];
  server.handlers[`GET ${LAN}/profile`] = () => profileWithAddress;
  server.handlers[`POST ${LAN}/analyze`] = () => ({
    cart,
    order: { fulfillment: 'delivery', date: null, time: null, note: 'Dị ứng đậu phộng · Cho muỗng đũa' },
  });
  server.handlers[`POST ${LAN}/orders`] = () => deliveryOrder;
  server.handlers['POST /api/v1/inbox/maps/locate'] = () => ({ quote: null });
  server.handlers[`PUT ${LAN}/profile`] = ({ json }) => json; // lên đơn lưu thông tin khách trước để in bill
  server.handlers['GET /api/v1/inbox/orders/o1/qr'] = () => ({ qr_url: null, total: 65000 });
  const user = await openLan();
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  await user.click(screen.getByRole('button', { name: /Tích hợp: AI/ }));
  await screen.findByText(/1 phần món trong giỏ/);
  await user.click(panel.getByRole('tab', { name: 'Món' }));
  expect(panel.getByLabelText<HTMLInputElement>('Dị ứng / không ăn được', { selector: 'input' }).value).toBe(
    'Dị ứng đậu phộng',
  );
  expect(panel.getByRole('button', { name: 'Đậu phộng' }).getAttribute('aria-pressed')).toBe('true');
  await user.click(panel.getByRole('button', { name: 'Ít cay' }));
  expect(panel.queryByText(/Chưa chọn địa chỉ/)).toBeNull(); // tab Món không còn phần địa chỉ
  await user.click(panel.getByRole('button', { name: /Tạo QR thanh toán/ }));
  await waitFor(() => expect(server.sent('POST', `${LAN}/orders`)).toHaveLength(1));
  const sent = server.sent('POST', `${LAN}/orders`)[0].json;
  expect(sent).toMatchObject({
    fulfillment: 'delivery',
    items: [{ menu_item_id: 'pho', qty: 1, note: 'Ít cay' }],
    notes: 'Dị ứng / không ăn: Dị ứng đậu phộng · Cho muỗng đũa',
  });
  expect(sent.address).toBeUndefined();
  expect(sent.delivery_fee).toBeUndefined(); // không có vị trí: máy chủ tạm tính phí ship, bill nhắc kiểm tra

  await user.click(panel.getByRole('tab', { name: 'Giao hàng' }));
  expect(await panel.findByText('Chờ khách thanh toán')).toBeTruthy();
  expect(panel.queryByRole('button', { name: /Sang tab Món/ })).toBeNull();
  expect(server.sent('POST', '/api/v1/inbox/maps/locate')).toHaveLength(1);
});

it('đơn giao: phí ship tính chung vào bill, món 60k + ship 20k = 80k ở giỏ, nút tạo QR, đơn và tab Giao hàng', async () => {
  const cart = [{ menu_item_id: 'com', name: 'Cơm tấm', price: 60000, qty: 1 }];
  const order = {
    ...deliveryOrder,
    items: [{ name: 'Cơm tấm', qty: 1, price: 60000 }],
    subtotal: 60000,
    delivery_fee: 20000,
    delivery_km: 2.8,
    total: 80000,
  };
  server.handlers[`GET ${LAN}/profile`] = () => profileWithAddress;
  server.handlers[`POST ${LAN}/analyze`] = () => ({
    cart,
    order: { fulfillment: 'delivery', date: null, time: null, note: null },
  });
  server.handlers['POST /api/v1/inbox/maps/locate'] = () => ({
    quote: { address, km: 2.8, minutes: 7, fee: 20000, to: { lat: 10.776, lon: 106.701 } },
  });
  server.handlers[`POST ${LAN}/orders`] = () => order;
  server.handlers[`PUT ${LAN}/profile`] = ({ json }) => json;
  server.handlers['GET /api/v1/inbox/orders/o1/qr'] = () => ({ qr_url: null, total: 80000 });
  const user = await openLan();
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  await user.click(screen.getByRole('button', { name: /Tích hợp: AI/ }));
  await screen.findByText(/1 phần món trong giỏ/);
  await user.click(panel.getByRole('tab', { name: 'Món' }));
  expect(await panel.findByText(/Phí ship, 2,8 km/, {}, { timeout: 3000 })).toBeTruthy();
  await user.click(panel.getByRole('button', { name: /Tạo QR thanh toán · 80\.000/ }));
  await waitFor(() => expect(server.sent('POST', `${LAN}/orders`)).toHaveLength(1));
  expect(server.sent('POST', `${LAN}/orders`)[0].json).toMatchObject({
    fulfillment: 'delivery',
    delivery_fee: 20000,
    delivery_km: 2.8,
  });
  expect((await panel.findByText('Tổng cộng')).parentElement?.textContent).toMatch(/80\.000/);
  await user.click(panel.getByRole('tab', { name: 'Giao hàng' }));
  expect((await panel.findByText('Tổng bill')).parentElement?.textContent).toMatch(/80\.000/);
  expect(panel.queryByText('Khách trả tài xế')).toBeNull();
}, 10_000);

it('khách thanh toán xong: địa chỉ khách tự chuyển sang Giao hàng, chọn vị trí khớp nhất và gắn vào đơn', async () => {
  const paid = { ...deliveryOrder, payment_status: 'paid', paid_at: '2026-12-29T08:00:00Z' };
  server.handlers[`GET ${LAN}/profile`] = () => profileWithAddress;
  server.handlers[`GET ${LAN}/fnb`] = () => ({ order: paid, booking: null });
  server.handlers['GET /api/v1/inbox/orders/o1/qr'] = () => ({ qr_url: null, total: 65000 });
  server.handlers['POST /api/v1/inbox/maps/locate'] = () => ({
    quote: { address, km: 2.5, minutes: 6, fee: 19000, to: { lat: 10.776, lon: 106.701 } },
  });
  server.handlers['PATCH /api/v1/inbox/orders/o1'] = ({ json }) => ({ ...paid, ...json });
  server.handlers['POST /api/v1/inbox/orders/o1/courier/quote'] = () => ({ live: false, quotes: [] });
  const user = await openLan();
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  await user.click(panel.getByRole('tab', { name: 'Giao hàng' }));
  expect(await panel.findByText(/2,5 km, ~6 phút, phí ship 19\.000/, {}, { timeout: 3000 })).toBeTruthy();
  expect(document.querySelector('.co-go-stop.to')?.textContent).toContain(address);
  expect(server.sent('PATCH', '/api/v1/inbox/orders/o1').map((call) => call.json)).toEqual([
    { address, delivery_km: 2.5, delivery_fee: 19000 },
  ]);
  expect(panel.getByRole('group', { name: 'Cách giao' })).toBeTruthy(); // có địa chỉ mới hiện đặt tài xế / shipper
});

it('khách thanh toán xong mà địa chỉ không khớp bản đồ: báo rõ, không gắn vào đơn, ô tìm giữ chữ khách nói để sửa', async () => {
  const paid = { ...deliveryOrder, payment_status: 'paid', paid_at: '2026-12-29T08:00:00Z' };
  server.handlers[`GET ${LAN}/profile`] = () => profileWithAddress;
  server.handlers[`GET ${LAN}/fnb`] = () => ({ order: paid, booking: null });
  server.handlers['GET /api/v1/inbox/orders/o1/qr'] = () => ({ qr_url: null, total: 65000 });
  server.handlers['POST /api/v1/inbox/maps/locate'] = () => ({ quote: null });
  const user = await openLan();
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  await user.click(panel.getByRole('tab', { name: 'Giao hàng' }));
  expect(await panel.findByText('Địa chỉ không khớp vị trí trên bản đồ', {}, { timeout: 3000 })).toBeTruthy();
  expect(panel.getByLabelText<HTMLInputElement>('Tìm địa chỉ giao hàng').value).toBe(address);
  expect(server.sent('PATCH', '/api/v1/inbox/orders/o1')).toHaveLength(0);
});

it('tab Giao hàng luôn sửa được địa chỉ: chọn trước khi có đơn thì lưu cho khách; khách thanh toán xong gắn đúng vị trí đó vào đơn', async () => {
  const picked = { address, km: 2.9, minutes: 6, fee: 21000, to: { lat: 10.780256, lon: 106.7041131 } };
  server.handlers[`GET ${LAN}/profile`] = () => profileWithAddress;
  server.handlers[`PUT ${LAN}/profile`] = ({ json }) => ({ ...profileWithAddress, ...json });
  server.handlers['POST /api/v1/inbox/maps/suggest'] = () => [
    { place_id: 'osm:10.780256,106.7041131', main: '25 Lê Thánh Tôn', secondary: 'Sài Gòn', address },
  ];
  server.handlers['POST /api/v1/inbox/maps/quote'] = () => picked;
  server.handlers['PATCH /api/v1/inbox/orders/o1'] = ({ json }) => ({ ...paidOrder, ...json });
  server.handlers['GET /api/v1/inbox/orders/o1/qr'] = () => ({ qr_url: null, total: 65000 });
  server.handlers['POST /api/v1/inbox/orders/o1/courier/quote'] = () => ({ live: false, quotes: [] });
  const user = await openLan();
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  await user.click(panel.getByRole('tab', { name: 'Giao hàng' }));
  // chưa có đơn: vẫn có bản đồ + ô địa chỉ (điền sẵn địa chỉ khách) để sửa và chọn
  const box = panel.getByLabelText<HTMLInputElement>('Tìm địa chỉ giao hàng');
  expect(box.value).toBe(address);
  expect(panel.getByText(/Chưa có đơn giao tận nơi/)).toBeTruthy();
  await user.click(box);
  await user.click(await panel.findByText('25 Lê Thánh Tôn'));
  expect(await panel.findByText(/2,9 km, ~6 phút, phí ship 21\.000/)).toBeTruthy();
  expect(server.sent('PATCH', '/api/v1/inbox/orders/o1')).toHaveLength(0);

  // lễ tân bấm "Đã thu tiền" cho đơn giao chưa có địa chỉ → gắn đúng vị trí đã chọn, không tìm lại
  events.push('order.updated', paidOrder);
  await waitFor(
    () =>
      expect(server.sent('PATCH', '/api/v1/inbox/orders/o1').map((call) => call.json)).toEqual([
        { address, delivery_km: 2.9, delivery_fee: 21000 },
      ]),
    { timeout: 3000 }, // panel chờ ~1 giây cho chắc địa chỉ đã gõ xong
  );
  expect(server.sent('POST', '/api/v1/inbox/maps/locate')).toHaveLength(0);
  expect(panel.getByLabelText<HTMLInputElement>('Tìm địa chỉ giao hàng').value).toBe(address); // vẫn sửa được
});

it('đặt bàn: bàn trống tự hiện theo ngày, giờ, số người; chọn bàn rồi giữ; phiếu hiện mã đặt bàn chép được', async () => {
  // giữ đồng hồ ở 12 giờ trưa: quán đóng cửa 22:00, chạy test buổi tối thì hôm nay hết giờ đặt
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-29T12:00:00+07:00') });
  const tables = [
    { id: 't-s02', code: 'S02', area: 'Sân vườn', seats: 6 },
    { id: 't-p01', code: 'P01', area: 'Phòng riêng', seats: 10 },
  ];
  server.handlers[`GET ${LAN}/profile`] = () => profileWithAddress;
  server.handlers[`PUT ${LAN}/profile`] = ({ json }) => ({ ...profileWithAddress, ...json });
  server.handlers['GET /api/v1/inbox/tables'] = () => ({
    tables,
    areas: ['Sân vườn', 'Phòng riêng'],
    available: true,
  });
  server.handlers[`POST ${LAN}/bookings`] = ({ json }) => ({
    id: 'b1',
    conversation_id: 'lan',
    code: 'BAN-7T2FF9',
    status: 'booked',
    booked_at: `${json.date}T12:00:00Z`,
    party_size: json.party_size,
    table_code: 'P01',
    area: 'Phòng riêng',
    guest_name: json.guest_name,
    guest_phone: json.guest_phone,
    notes: null,
    created_at: '2026-12-29T08:00:00Z',
  });
  const user = await openLan();
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  await user.click(panel.getByRole('tab', { name: 'Đặt bàn' }));
  // không cần bấm "Xem bàn trống": bàn trống tự tải
  await user.click(await panel.findByRole('button', { name: 'Bàn P01, 10 chỗ, khu Phòng riêng' }));
  await user.click(panel.getByRole('button', { name: /Số người: 2/ }));
  await user.click(panel.getByRole('button', { name: 'Thêm 1 người' }));
  // đổi số người: bỏ bàn đã chọn, tải lại bàn trống cho 3 người
  await waitFor(() => expect(server.sent('GET', '/api/v1/inbox/tables').length).toBeGreaterThanOrEqual(2));
  await user.click(await panel.findByRole('button', { name: 'Bàn P01, 10 chỗ, khu Phòng riêng' }));
  await user.click(panel.getByRole('button', { name: /^Giữ bàn P01 · .* · 3 người$/ }));
  await waitFor(() => expect(server.sent('POST', `${LAN}/bookings`)).toHaveLength(1));
  expect(server.sent('POST', `${LAN}/bookings`)[0].json).toMatchObject({ party_size: 3, table_id: 't-p01' });
  expect(await panel.findByText('BAN-7T2FF9')).toBeTruthy();
  await user.click(panel.getByRole('button', { name: 'Chép mã' }));
  expect(await panel.findByText(/Đã chép mã BAN-7T2FF9/)).toBeTruthy();
  expect(await navigator.clipboard.readText()).toBe('BAN-7T2FF9'); // user-event giả lập bộ nhớ chép

  // nút trên phiếu mở trang Đặt bàn đúng ngày, tô sáng lượt của mã này
  const booked = server.sent('POST', `${LAN}/bookings`)[0].json;
  server.handlers['GET /api/v1/inbox/bookings'] = () => [
    {
      id: 'b1',
      conversation_id: 'lan',
      code: 'BAN-7T2FF9',
      status: 'booked',
      booked_at: `${booked.date}T12:00:00Z`,
      party_size: 3,
      table_code: 'P01',
      area: 'Phòng riêng',
      guest_name: 'Lan',
      guest_phone: null,
      notes: null,
    },
  ];
  await user.click(panel.getByRole('link', { name: 'Xem ở trang Đặt bàn' }));
  expect(location.search).toContain(`ngay=${booked.date}`);
  expect(location.search).toContain('ma=BAN-7T2FF9');
  const slot = await screen.findByRole('listitem', { name: /Lan/ });
  expect(slot.className).toContain('is-focus');
});

it('tự lưu thông tin khách một lần sau khi ngừng gõ', async () => {
  server.handlers[`PUT ${LAN}/profile`] = ({ json }) => json;
  const user = await openLan();
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  await user.click(panel.getByRole('tab', { name: 'Khách' }));
  await user.type(panel.getByLabelText('Họ và tên', { selector: 'input' }), 'Lan');
  await waitFor(() => expect(server.sent('PUT', `${LAN}/profile`)).toHaveLength(1), { timeout: 2000 });
  expect(server.sent('PUT', `${LAN}/profile`)[0].json).toMatchObject({ full_name: 'Lan', country: 'VN' });
});

it('sự kiện "đã gửi" tới trước phản hồi của lệnh gửi: tin không bị kéo lùi về "Đang gửi"', async () => {
  const sent = {
    id: 2,
    conversation_id: 'lan',
    role: 'staff',
    content: 'Dạ còn ạ',
    created_at: '2026-12-25T09:01:00Z',
  };
  const user = await openLan();
  server.handlers[`POST ${LAN}/messages`] = async () => {
    events.push('message.created', { ...sent, delivery_status: 'queued' });
    await screen.findByText('↗ Đang gửi');
    events.push('message.updated', { ...sent, delivery_status: 'sent' });
    await screen.findByText('✓');
    return { ...sent, delivery_status: 'queued' };
  };
  await user.type(screen.getByLabelText('Tin nhắn'), 'Dạ còn ạ{Enter}');
  await screen.findByText('✓');
  await new Promise((resolve) => setTimeout(resolve, 50)); // chờ phản hồi của lệnh gửi về
  expect(screen.queryByText('↗ Đang gửi')).toBeNull();
  expect(screen.getByText('✓')).toBeTruthy();
});

it('ảnh gửi lỗi: hiện lý do, bấm "Thử lại" thì gửi lại đúng ảnh kèm lời nhắn', async () => {
  const photo = {
    id: 3,
    conversation_id: 'lan',
    role: 'staff',
    content: 'Menu hôm nay',
    created_at: '2026-12-25T09:02:00Z',
    attachments: [{ type: 'image', url: '/media/anh.png', name: 'anh.png', mime: 'image/png' }],
  };
  const user = await openLan();
  events.push('message.created', {
    ...photo,
    delivery_status: 'failed',
    error: '(#10) This message is sent outside of allowed window.',
  });
  expect(await screen.findByText(/Quá 24 giờ/)).toBeTruthy();
  const fakeFetch = fetch;
  vi.stubGlobal('fetch', (input: string, init?: RequestInit) =>
    input === '/media/anh.png'
      ? Promise.resolve(new Response('anh', { headers: { 'content-type': 'image/png' } }))
      : fakeFetch(input, init),
  );
  server.handlers[`POST ${LAN}/attachments`] = ({ headers }) => {
    expect(headers.get('content-type')).toBe('image/png');
    return { ...photo, id: 4, delivery_status: 'sent' };
  };
  await user.click(screen.getByRole('button', { name: 'Gửi lỗi · Thử lại' }));
  await screen.findByText('✓');
  expect(server.sent('POST', `${LAN}/attachments`)).toHaveLength(1);
  expect(server.sent('POST', `${LAN}/messages`)).toHaveLength(0);
});

it('tin chỉ có ảnh thì không bọc bong bóng; ảnh kèm chữ thì vẫn có', async () => {
  await openLan();
  const photo = {
    conversation_id: 'lan',
    role: 'staff',
    created_at: '2026-12-25T09:02:00Z',
    delivery_status: 'sent',
    attachments: [{ type: 'image', url: '/media/anh.png', name: 'anh.png', mime: 'image/png' }],
  };
  events.push('message.created', { ...photo, id: 5, content: '' });
  events.push('message.created', { ...photo, id: 6, content: 'Menu hôm nay' });
  await screen.findByText('Menu hôm nay');
  const [alone, withText] = screen.getAllByAltText('anh.png').map((image) => image.closest('.co-msg')!);
  expect(alone!.classList.contains('image-only')).toBe(true);
  expect(withText!.classList.contains('image-only')).toBe(false);
});

it('hết phiên giữa chừng thì quay về màn đăng nhập', async () => {
  const user = await openLan();
  server.handlers[`POST ${LAN}/messages`] = () => failure(401, 'Unauthorized');
  await user.type(screen.getByLabelText('Tin nhắn'), 'Dạ{Enter}');
  expect(await screen.findByRole('button', { name: 'Đăng nhập' })).toBeTruthy();
});

it('chưa đăng nhập thì không Tab được vào hộp thư phía sau', async () => {
  setToken('');
  renderWithQuery(<InboxApp isDev={false} />);
  await screen.findByLabelText('Tên đăng nhập');
  expect(document.querySelector('.co-main')?.hasAttribute('inert')).toBe(true);
});

it('phím mũi tên chuyển hội thoại và giữ con trỏ ở danh sách', async () => {
  const MAI = '/api/v1/inbox/conversations/mai';
  server.handlers['GET /api/v1/inbox/conversations'] = () => [
    conversation,
    { ...conversation, id: 'mai', guest_display_name: 'Anh Mai', last_message_at: '2026-12-25T08:00:00Z' },
  ];
  server.handlers[`GET ${MAI}/messages`] = () => [];
  server.handlers[`GET ${MAI}/profile`] = () => ({});
  server.handlers[`GET ${MAI}/fnb`] = () => ({ order: null, booking: null });
  server.handlers[`POST ${MAI}/read`] = () => ({});
  const user = await openLan();
  screen.getByRole('button', { name: /Chị Lan/ }).focus();
  await user.keyboard('{ArrowDown}');
  await waitFor(() => expect(document.activeElement?.textContent).toContain('Anh Mai'));
  expect(document.activeElement?.getAttribute('aria-current')).toBe('true');
});

it('bấm "✦ Tích hợp" lần 2: khách đổi chỗ nào giỏ đổi chỗ đó, chỗ lễ tân sửa vẫn giữ, báo rõ đã đổi gì', async () => {
  const pho = { menu_item_id: 'pho', name: 'Phở', price: 65000, qty: 1 };
  const tra = { menu_item_id: 'tra', name: 'Trà đào', price: 45000, qty: 1 };
  let said: object = {
    cart: [pho, tra],
    order: { fulfillment: 'takeaway', date: null, time: null, note: null },
  };
  server.handlers[`POST ${LAN}/analyze`] = () => said;
  const user = await openLan();
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  const integrate = () => user.click(screen.getByRole('button', { name: /Tích hợp: AI/ }));
  await integrate();
  await screen.findByText(/2 phần món trong giỏ/);
  await user.click(panel.getByRole('tab', { name: 'Món' }));
  await user.click(panel.getAllByRole('button', { name: /Thêm.*Phở/ })[0]); // lễ tân tăng phở lên 2

  said = {
    cart: [pho, { ...tra, qty: 3 }],
    order: { fulfillment: 'dine_in', date: null, time: null, note: null },
  };
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Tích hợp: AI/ }).getAttribute('aria-busy')).toBe('false'),
  );
  await integrate();
  expect(
    await screen.findByText(/Đã cập nhật theo khách: Trà đào 1 → 3 phần; ăn tại quán/, {}, { timeout: 3000 }),
  ).toBeTruthy();
  expect(panel.getByLabelText('Số phần Phở').textContent).toContain('2');
  expect(panel.getByLabelText('Số phần Trà đào').textContent).toContain('3');
  expect(panel.getByRole('button', { name: 'Ăn tại quán' }).getAttribute('aria-pressed')).toBe('true');

  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Tích hợp: AI/ }).getAttribute('aria-busy')).toBe('false'),
  );
  await integrate();
  expect(await screen.findByText(/khách không đổi gì/, {}, { timeout: 3000 })).toBeTruthy();
}, 15_000);

it('đơn giao AI tự lên chưa có phí ship: panel tự tìm địa chỉ rồi gắn km, phí ship; đơn nhân viên lên thì không', async () => {
  const order = {
    ...paidOrder,
    payment_status: 'unpaid',
    address: '25 Lê Thánh Tôn, quận 1',
    delivery_km: null,
  };
  server.handlers[`GET ${LAN}/fnb`] = () => ({ order: { ...order, source: 'ai_chat' }, booking: null });
  server.handlers['GET /api/v1/inbox/orders/o1/qr'] = () => ({ qr_url: null, total: 65000 });
  server.handlers['POST /api/v1/inbox/maps/locate'] = () => ({
    quote: { address: order.address, km: 2.5, minutes: 6, fee: 19000, to: { lat: 10.78, lon: 106.7 } },
  });
  server.handlers['PATCH /api/v1/inbox/orders/o1'] = ({ json }) => ({ ...order, source: 'ai_chat', ...json });
  server.handlers['POST /api/v1/inbox/orders/o1/courier/quote'] = () => ({ live: false, quotes: [] });
  await openLan();
  expect(
    await screen.findByText(/Đã tính phí ship đơn .*AI gửi bill QR/, {}, { timeout: 4000 }),
  ).toBeTruthy();
  expect(server.sent('PATCH', '/api/v1/inbox/orders/o1').map((call) => call.json)).toEqual([
    { delivery_km: 2.5, delivery_fee: 19000 },
  ]);

  cleanup();
  server.handlers[`GET ${LAN}/fnb`] = () => ({ order: { ...order, source: 'staff' }, booking: null });
  await openLan();
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(server.sent('PATCH', '/api/v1/inbox/orders/o1')).toHaveLength(1);
}, 12_000);

it('quán giao hết cho AI: panel vẫn điền sẵn, báo AI tự lên đơn thay vì nhắc nhân viên bấm', async () => {
  server.handlers[`POST ${LAN}/analyze`] = () => ({
    auto: true,
    cart: [{ menu_item_id: 'pho', name: 'Phở', price: 65000, qty: 2 }],
  });
  await openLan();
  guestSays(71, 'cho 2 phở mang về');
  expect(
    await screen.findByText(
      /2 phần món trong giỏ\. Khách chốt thì AI tự lên đơn, giữ bàn\./,
      {},
      { timeout: 6000 },
    ),
  ).toBeTruthy();
  expect(server.sent('POST', `${LAN}/orders`)).toHaveLength(0);
}, 12_000);

it('khách chốt: AI tự tích hợp như bấm nút, đổi theo khách cả món lễ tân đã sửa, nhắc nhân viên lên đơn; không tự lên đơn', async () => {
  const pho = { menu_item_id: 'pho', name: 'Phở', price: 65000, qty: 1 };
  const order = { fulfillment: 'takeaway', date: null, time: null, note: null };
  let said: object = { agreed: false, cart: [pho], order };
  server.handlers[`POST ${LAN}/analyze`] = () => said;
  const user = await openLan();
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  await user.click(panel.getByRole('tab', { name: 'Món' }));
  guestSays(61, 'cho 1 phở mang về', Date.now() - 2000);
  await user.click((await panel.findAllByRole('button', { name: /Thêm.*Phở/ }, { timeout: 6000 }))[0]); // lễ tân tăng lên 2

  said = { agreed: true, cart: [{ ...pho, qty: 3 }], order };
  guestSays(62, 'lấy 3 tô, ok chốt em');
  expect(
    await screen.findByText(
      /Khách đã chốt, AI tự tích hợp: Phở 2 → 3 phần\. Kiểm tra lại rồi bấm lên đơn\./,
      {},
      { timeout: 6000 },
    ),
  ).toBeTruthy();
  expect(panel.getByLabelText('Số phần Phở').textContent).toContain('3');
  expect(server.sent('POST', `${LAN}/analyze`)[1]?.json).toMatchObject({ apply: false });
  expect(server.sent('POST', `${LAN}/orders`)).toHaveLength(0);
}, 20_000);

it('đã tạo QR rồi khách đổi ý: tự chạy chỉ báo; bấm "✦ Tích hợp" thì sửa đơn, phí ship theo địa chỉ mới, nhắc gửi lại bill', async () => {
  const sent = { ...deliveryOrder, payment_status: 'qr_sent', total: 80000 };
  const edited = {
    ...sent,
    items: [
      { name: 'Phở', qty: 1, price: 65000 },
      { name: 'Trà đào', qty: 1, price: 45000 },
    ],
    subtotal: 110000,
    total: 125000,
  };
  server.handlers[`GET ${LAN}/profile`] = () => profileWithAddress;
  server.handlers[`GET ${LAN}/fnb`] = () => ({ order: sent, booking: null });
  server.handlers['GET /api/v1/inbox/orders/o1/qr'] = () => ({ qr_url: null, total: 80000 });
  server.handlers[`POST ${LAN}/analyze`] = ({ json }) => {
    const { apply } = json as { apply: boolean };
    return {
      cart: [],
      order: null,
      booking: null,
      order_edit: {
        code: 'DON-ABC',
        changes: ['thêm 1 Trà đào'],
        problems: [],
        applied: apply,
        record: apply ? edited : null,
        locate: apply ? address : null,
      },
    };
  };
  server.handlers['POST /api/v1/inbox/maps/locate'] = () => ({
    quote: { address, km: 2.8, minutes: 7, fee: 20000, to: { lat: 10.776, lon: 106.701 } },
  });
  server.handlers['PATCH /api/v1/inbox/orders/o1'] = ({ json }) => ({
    ...edited,
    ...(json as object),
    total: 130000,
  });
  const user = await openLan();
  const panel = within(screen.getByRole('complementary', { name: 'Tích hợp ChatOS' }));
  await user.click(panel.getByRole('tab', { name: 'Món' }));
  guestSays(51, 'thêm 1 trà đào nha');
  expect(
    await screen.findByText(
      /Khách muốn đổi đơn DON-ABC: thêm 1 Trà đào\. Bấm “Tích hợp”/,
      {},
      { timeout: 5000 },
    ),
  ).toBeTruthy();
  expect(server.sent('PATCH', '/api/v1/inbox/orders/o1')).toHaveLength(0);

  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Tích hợp: AI/ }).getAttribute('aria-busy')).toBe('false'),
  );
  await user.click(screen.getByRole('button', { name: /Tích hợp: AI/ }));
  expect(await screen.findByText(/thêm 1 Trà đào\. Bill đã đổi, bấm “Gửi lại cho khách”/)).toBeTruthy();
  expect(server.sent('POST', `${LAN}/analyze`).at(-1)!.json).toMatchObject({ order_id: 'o1', apply: true });
  expect(server.sent('PATCH', '/api/v1/inbox/orders/o1').map((call) => call.json)).toEqual([
    { delivery_km: 2.8, delivery_fee: 20000 },
  ]);
  expect((await panel.findByText('Tổng cộng')).parentElement?.textContent).toMatch(/130\.000/);
}, 15_000);
