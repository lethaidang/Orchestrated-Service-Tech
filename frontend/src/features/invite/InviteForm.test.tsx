// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { failure, startFakeServer } from '../../test/fakeServer';
import { InviteForm } from './InviteForm';

const ACCEPT = 'POST /api/v1/invitations/accept';
const TOKEN = 'x'.repeat(43);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function fillAndSubmit() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Tên đăng nhập'), 'chu.quan');
  await user.type(screen.getByLabelText('Mật khẩu'), 'matkhau12345');
  await user.click(screen.getByRole('button', { name: 'Chấp nhận lời mời' }));
}

it('link thiếu token thì báo lỗi, không hiện form', () => {
  render(<InviteForm token="" />);
  expect(screen.getByRole('status').textContent).toContain('không hợp lệ');
  expect(screen.queryByRole('button', { name: 'Chấp nhận lời mời' })).toBeNull();
});

it('nhận lời mời thành công', async () => {
  const server = startFakeServer({ [ACCEPT]: () => ({ existing_account: false }) });
  render(<InviteForm token={TOKEN} />);
  await fillAndSubmit();
  expect(await screen.findByText(/Đã tham gia workspace/)).toBeTruthy();
  const [request] = server.sent('POST', '/api/v1/invitations/accept');
  expect(request.json).toMatchObject({ token: TOKEN, username: 'chu.quan', password: 'matkhau12345' });
  expect(server.problems).toEqual([]);
});

it('lời mời hết hạn thì hiện lỗi và cho thử lại', async () => {
  startFakeServer({ [ACCEPT]: () => failure(400, 'Lời mời đã hết hạn.') });
  render(<InviteForm token={TOKEN} />);
  await fillAndSubmit();
  expect(await screen.findByText('Lời mời đã hết hạn.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Chấp nhận lời mời' })).toHaveProperty('disabled', false);
});
