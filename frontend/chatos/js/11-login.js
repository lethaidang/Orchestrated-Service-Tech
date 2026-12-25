// Màn đăng nhập: tên đăng nhập + mật khẩu (giao diện theo OST AI).
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js theo thứ tự tên.
// ---------- login (production without dev token) ----------
function showLogin() {
  if (streamAbort) streamAbort.abort();
  list.textContent = '';
  list.append(el('li', 'co-empty', 'Đăng nhập nhân viên để xem hộp thư ChatOS.'));
  conv.hidden = true;
  booking.hidden = false;
  if (root.querySelector('.co-login')) return;
  const f = el('form', 'co-login');
  f.noValidate = true;
  const mail = el('input');
  mail.type = 'text';
  mail.name = 'user';
  mail.placeholder = 'Tên đăng nhập';
  mail.setAttribute('aria-label', 'Tên đăng nhập');
  mail.autocomplete = 'username';
  mail.autocapitalize = 'none';
  mail.spellcheck = false;
  mail.maxLength = 80;
  mail.required = true;
  const pass = el('input');
  pass.type = 'password';
  pass.placeholder = 'Mật khẩu';
  pass.setAttribute('aria-label', 'Mật khẩu');
  pass.name = 'password';
  pass.autocomplete = 'current-password';
  pass.maxLength = 1024;
  pass.required = true;
  const err = el('p', 'co-login-err');
  err.setAttribute('role', 'alert');
  err.hidden = true;
  const b = el('button', null, 'Đăng nhập');
  b.type = 'submit';
  f.append(
    el('strong', null, 'Đăng nhập ChatOS'),
    el('small', null, 'Dành cho nhân viên quán'),
    mail,
    pass,
    err,
    b,
  );
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    if (!mail.value.trim() || !pass.value) {
      err.textContent = 'Vui lòng nhập tên đăng nhập và mật khẩu.';
      err.hidden = false;
      return;
    }
    b.disabled = true;
    b.textContent = 'Đang đăng nhập…';
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: mail.value.trim().toLowerCase(), password: pass.value }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Không đăng nhập được.');
      state.token = body.token;
      writeKeep('chatos.token', state.token);
      wrap.remove();
      if (body.tenant?.is_platform_admin && !body.tenant?.property_id) {
        location.href = '/platform'; // tài khoản quản trị nền tảng không thuộc quán nào
        return;
      }
      start();
    } catch (x) {
      err.textContent =
        x.message === 'Failed to fetch' ? 'Không kết nối được máy chủ, thử lại sau ít phút.' : x.message;
      err.hidden = false;
      pass.select();
    } finally {
      b.disabled = false;
      b.textContent = 'Đăng nhập';
    }
  });
  const wrap = el('div', 'co-login-wrap');
  wrap.append(f);
  root.append(wrap);
  mail.focus();
}
