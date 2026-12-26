import { api } from './client';
import { setToken } from './session';

export async function logout() {
  try {
    await api('/api/v1/auth/logout', { method: 'POST', ignoreUnauthorized: true });
  } catch {
    /* mạng lỗi: vẫn xoá phiên ở máy này */
  }
  setToken('');
  location.href = '/';
}
