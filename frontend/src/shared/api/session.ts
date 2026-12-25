const TOKEN_KEY = 'chatos.token';

function readStoredToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? '';
  } catch {
    return ''; // trình duyệt chặn bộ nhớ (chế độ riêng tư)
  }
}

let token = readStoredToken();
let isDevToken = false;

export const getToken = () => token;

/** Lưu phiên đăng nhập qua các lần mở trình duyệt; server tự hết hạn sau 30 ngày. */
export function setToken(value: string) {
  token = value;
  isDevToken = false;
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* vẫn dùng được trong lần mở này */
  }
}

/** Bản chạy thử: server điền sẵn mã nhân viên vào trang. Mã này không lưu lại và không bị xoá khi gặp 401. */
export function startDevSession(value: string) {
  token = value;
  isDevToken = true;
}

export function expireSession() {
  if (!isDevToken) setToken('');
}
