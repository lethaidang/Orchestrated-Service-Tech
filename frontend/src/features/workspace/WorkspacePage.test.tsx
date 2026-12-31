// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setToken } from '../../shared/api/session';
import { failure, startFakeServer } from '../../test/fakeServer';
import { renderWithQuery } from '../../test/renderWithQuery';
import { WorkspacePage } from './WorkspacePage';

const context = {
  organization: { id: 'org', name: 'Bếp Nhà Mình' },
  property: { id: 'q1', name: 'Quận 1', slug: 'quan-1' },
  membership: { role: 'owner' },
  user: { id: 'u1' },
  billing: {
    subscription: {
      plan_name: 'Khởi đầu',
      price_monthly_vnd: 199000,
      status: 'active',
      trial_ends_at: null,
      limits: {
        seats: 2,
        branches: -1,
        channels: 3,
        monthly_inbound_messages: 5000,
        monthly_ai_replies: 2500,
      },
    },
    usage: { inbound_message: 12 },
  },
};
const linh = {
  id: 'm1',
  user_id: 'u1',
  username: 'linh',
  display_name: 'Linh',
  email: 'linh@example.com',
  role: 'owner',
  status: 'active',
};
const minh = {
  ...linh,
  id: 'm2',
  user_id: 'u2',
  username: 'minh',
  display_name: 'Minh',
  role: 'agent',
  property_ids: ['q1'],
};

let server: ReturnType<typeof startFakeServer>;

beforeEach(() => {
  setToken('ma-phien');
  server = startFakeServer({
    'GET /api/v1/auth/me': () => ({ tenant: { organization_id: 'org' } }),
    'GET /api/v1/tenant/context': () => context,
    'GET /api/v1/tenant/properties': () => [
      { id: 'q1', name: 'Quận 1', address: '25 Lê Thánh Tôn', is_primary: true },
      { id: 'q3', name: 'Quận 3', address: null, is_primary: false },
    ],
    'GET /api/v1/tenant/channels': () => [],
    'GET /api/v1/tenant/settings': () => ({ name: 'Quận 1', public_api_key: 'khoa' }),
    'GET /api/v1/tenant/members': () => [linh, minh],
    'GET /api/v1/tenant/ai-budget': () => ({ budget: {}, usage: {} }),
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  expect(server.problems).toEqual([]);
});

it('công tắc "Nhân viên tự bấm Tích hợp": mặc định bật, tắt rồi lưu thì giao hết cho AI', async () => {
  server.handlers['PUT /api/v1/tenant/ai-rules'] = ({ json }) => json;
  const user = await openTab('Cửa hàng');
  const manual = await screen.findByRole<HTMLInputElement>('checkbox', { name: /Nhân viên tự bấm/ });
  expect(manual.checked).toBe(true);
  await user.click(manual);
  await user.click(screen.getByRole('button', { name: 'Lưu luật cho AI' }));
  expect(await screen.findByText(/Đã lưu luật cho AI/)).toBeTruthy();
  expect(server.sent('PUT', '/api/v1/tenant/ai-rules')[0]?.json).toMatchObject({
    manual_integrate: false,
    take_orders: true,
  });
});

async function openTab(name: string) {
  const user = userEvent.setup();
  renderWithQuery(<WorkspacePage />);
  await user.click(await screen.findByRole('button', { name }));
  return user;
}

it('mời nhân viên vào nhiều chi nhánh bằng ô đánh dấu, tạo xong mới hiện liên kết', async () => {
  server.handlers['POST /api/v1/tenant/invitations'] = () => ({
    email: 'an@example.com',
    accept_path: '/invite?token=abc',
  });
  const user = await openTab('Nhân sự');
  expect(screen.queryByLabelText('Liên kết tham gia')).toBeNull();

  await user.type(screen.getByLabelText('Email nhân viên'), 'an@example.com');
  await user.click(screen.getByRole('checkbox', { name: 'Quận 3' }));
  await user.click(screen.getByRole('button', { name: 'Tạo lời mời' }));

  const link = await screen.findByLabelText<HTMLInputElement>('Liên kết tham gia');
  expect(link.value).toBe(`${location.origin}/invite?token=abc`);
  expect(server.sent('POST', '/api/v1/tenant/invitations')[0].json).toEqual({
    email: 'an@example.com',
    role: 'agent',
    property_ids: ['q1', 'q3'],
  });
});

it('cảnh báo khi gói hết chỗ nhân viên, hạn mức âm là không giới hạn', async () => {
  await openTab('Nhân sự');
  expect(screen.getByText(/đã dùng hết 2 chỗ nhân viên/)).toBeTruthy();
  expect(screen.queryByText(/đã dùng hết .* chi nhánh/)).toBeNull();
  expect(screen.getByText('không giới hạn')).toBeTruthy();
});

it('gỡ nhân viên phải xác nhận, từ chối thì không gọi API', async () => {
  server.handlers['PATCH /api/v1/tenant/members/m2'] = () => ({ ok: true });
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
  vi.stubGlobal('confirm', confirm);
  const user = await openTab('Nhân sự');
  const save = screen.getByRole('button', { name: 'Lưu thay đổi của minh' });
  expect(save).toHaveProperty('disabled', true);

  await user.selectOptions(screen.getByLabelText('Trạng thái của minh'), 'removed');
  await user.click(save);
  expect(server.sent('PATCH', '/api/v1/tenant/members/m2')).toHaveLength(0);

  await user.click(save);
  expect(await screen.findByText('Đã cập nhật Minh.')).toBeTruthy();
  expect(server.sent('PATCH', '/api/v1/tenant/members/m2')[0].json).toEqual({
    role: 'agent',
    status: 'removed',
  });
});

it('form kênh chỉ hỏi và chỉ gửi trường của nền tảng đang chọn', async () => {
  server.handlers['POST /api/v1/tenant/channels'] = () => ({ id: 'k1' });
  const user = await openTab('Kênh chat');
  expect(screen.getByLabelText('Verify token')).toBeTruthy();
  expect(screen.queryByLabelText(/Zalo App ID/)).toBeNull();

  await user.selectOptions(screen.getByLabelText('Nền tảng'), 'zalo');
  expect(screen.queryByLabelText('Verify token')).toBeNull();
  await user.type(screen.getAllByLabelText('Tên hiển thị')[0], 'Zalo quán');
  await user.type(screen.getByLabelText('ID Zalo OA'), 'oa1');
  await user.type(screen.getByLabelText(/Zalo App ID/), '123');
  await user.type(screen.getByLabelText('Access token'), 'a');
  await user.type(screen.getByLabelText('App secret'), 'b');
  await user.click(screen.getByRole('button', { name: 'Lưu kết nối' }));
  await screen.findByText(/Đã lưu kết nối/);
  expect(server.sent('POST', '/api/v1/tenant/channels')[0].json).toEqual({
    channel: 'zalo',
    display_name: 'Zalo quán',
    external_account_id: 'oa1',
    app_id: '123',
    access_token: 'a',
    app_secret: 'b',
  });
});

it('nút "Thêm chi nhánh" mở tab Cửa hàng và đặt con trỏ vào ô tên', async () => {
  const user = await openTab('Tổng quan');
  await user.click(screen.getByRole('button', { name: '+ Thêm chi nhánh' }));
  expect(document.activeElement).toBe(screen.getByLabelText('Tên chi nhánh'));
});

it('tải lỗi thì báo lỗi và cho thử lại', async () => {
  const loadContext = server.handlers['GET /api/v1/tenant/context'];
  server.handlers['GET /api/v1/tenant/context'] = () => failure(500, 'máy chủ bận');
  const user = userEvent.setup();
  renderWithQuery(<WorkspacePage />);
  const retry = await screen.findByRole('button', { name: 'Thử lại' });
  expect(within(screen.getByRole('status')).getByText('máy chủ bận')).toBeTruthy();

  server.handlers['GET /api/v1/tenant/context'] = loadContext;
  await user.click(retry);
  expect(await screen.findByRole('heading', { name: 'Bếp Nhà Mình' })).toBeTruthy();
});
