// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { failure, startFakeServer } from '../../test/fakeServer';
import { api, setUnauthorizedHandler } from './client';
import { getToken, setToken } from './session';

const onUnauthorized = vi.fn();
const ME = '/api/v1/auth/me';

beforeEach(() => {
  setToken('ma-phien');
  onUnauthorized.mockClear();
  setUnauthorizedHandler(onUnauthorized);
});
afterEach(() => vi.unstubAllGlobals());

it('gửi mã phiên ở header x-staff-token, không gửi content-type khi không có nội dung', async () => {
  const server = startFakeServer({ [`GET ${ME}`]: () => ({ ok: true }) });
  expect(await api(ME)).toEqual({ ok: true });
  const [request] = server.sent('GET', ME);
  expect(request.headers.get('x-staff-token')).toBe('ma-phien');
  expect(request.headers.has('content-type')).toBe(false);
});

it('401 thì xoá phiên và báo cho trang', async () => {
  startFakeServer({ [`GET ${ME}`]: () => failure(401, 'Unauthorized') });
  await expect(api(ME)).rejects.toMatchObject({ status: 401 });
  expect(getToken()).toBe('');
  expect(onUnauthorized).toHaveBeenCalledOnce();
});

it('đăng nhập sai không bị coi là hết phiên', async () => {
  startFakeServer({ 'POST /api/v1/auth/login': () => failure(401, 'Sai mật khẩu') });
  await expect(api('/api/v1/auth/login', { method: 'POST', json: {}, anonymous: true })).rejects.toThrow(
    'Sai mật khẩu',
  );
  expect(onUnauthorized).not.toHaveBeenCalled();
});

it('502 chỉ trả dữ liệu cho nơi gọi chấp nhận', async () => {
  startFakeServer({ [`GET ${ME}`]: () => Response.json({ id: 1, error: 'kênh lỗi' }, { status: 502 }) });
  await expect(api(ME)).rejects.toThrow('kênh lỗi');
  expect(await api(ME, { acceptBadGateway: true })).toMatchObject({ id: 1 });
});
