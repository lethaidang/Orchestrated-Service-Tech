// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setToken } from '../../shared/api/session';
import { failure, startFakeServer } from '../../test/fakeServer';
import { renderWithQuery } from '../../test/renderWithQuery';
import { PlatformConsole } from './PlatformConsole';

const CREATE = 'POST /api/v1/platform/organizations';
let server: ReturnType<typeof startFakeServer>;

beforeEach(() => {
  setToken('ma-phien');
  server = startFakeServer({
    'GET /api/v1/auth/me': () => ({ tenant: { is_platform_admin: true } }),
    'GET /api/v1/platform/metrics': () => ({
      organizations: 1,
      users: 2,
      conversations: 3,
      inbound_messages: 1200,
    }),
    'GET /api/v1/platform/organizations': () => [
      {
        id: 'o1',
        name: 'Phở Sớm Mai',
        slug: 'pho-som-mai',
        branches: 1,
        members: 2,
        plan_name: 'Dùng thử',
        plan_code: 'trial',
        subscription_status: 'past_due',
      },
    ],
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  expect(server.problems).toEqual([]);
});

async function fillForm() {
  const user = userEvent.setup();
  renderWithQuery(<PlatformConsole />);
  await screen.findByText('Phở Sớm Mai');
  await user.type(screen.getByLabelText('Tên doanh nghiệp'), 'Quán Mới');
  await user.type(screen.getByLabelText(/Mã định danh/), 'quan-moi');
  await user.type(screen.getByLabelText('Địa chỉ chi nhánh đầu tiên'), '1 Lê Lợi');
  await user.type(screen.getByLabelText('Email chủ sở hữu'), 'chu@example.com');
  await user.click(screen.getByRole('button', { name: 'Tạo doanh nghiệp' }));
}

it('hiện trạng thái gói bằng tiếng Việt và số có phân cách hàng nghìn', async () => {
  renderWithQuery(<PlatformConsole />);
  expect(await screen.findByText('Quá hạn thanh toán')).toBeTruthy();
  expect(screen.getByText('1.200')).toBeTruthy();
});

it('tạo doanh nghiệp xong thì hiện lời mời chủ sở hữu', async () => {
  server.handlers[CREATE] = () => ({ owner_invitation: { invite_token: 'abc' } });
  await fillForm();
  const link = await screen.findByLabelText<HTMLInputElement>('Lời mời chủ sở hữu');
  expect(link.value).toBe(`${location.origin}/invite?token=abc`);
});

it('tạo lỗi thì báo lỗi và giữ nội dung đã nhập', async () => {
  server.handlers[CREATE] = () => failure(409, 'Mã định danh đã được dùng.');
  await fillForm();
  expect(await screen.findByText('Mã định danh đã được dùng.')).toBeTruthy();
  expect(screen.getByLabelText<HTMLInputElement>('Tên doanh nghiệp').value).toBe('Quán Mới');
  expect(screen.queryByLabelText('Lời mời chủ sở hữu')).toBeNull();
});
