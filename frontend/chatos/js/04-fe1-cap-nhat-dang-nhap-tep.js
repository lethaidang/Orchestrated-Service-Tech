// Cập nhật trực tiếp, bản chạy thử, đăng nhập, sự kiện bấm / gõ, gửi tệp.
// Phụ trách: FE-1. Gồm các phần (theo thứ tự): 09-live-updates, 10-dev-simulator, 11-login, 12-events, 13-attachments. GHÉP-GỌN
// Cập nhật trực tiếp (SSE): tin mới, chat mới, đơn / bàn thay đổi từ máy khác.
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js theo thứ tự tên.
// ---------- live updates (SSE over fetch so the staff header can be sent) ----------
let streamAbort = null;
async function connect() {
  if (streamAbort) streamAbort.abort();
  streamAbort = new AbortController();
  try {
    const res = await fetch('/api/v1/inbox/stream', {
      headers: { 'x-staff-token': state.token },
      signal: streamAbort.signal,
    });
    if (res.status === 401) {
      showLogin();
      return;
    }
    if (!res.ok || !res.body) throw new Error('stream ' + res.status);
    status.hidden = true;
    setLive(true);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        let name = 'message';
        let data = '';
        for (const line of chunk.split('\n')) {
          if (line.startsWith('event:')) name = line.slice(6).trim();
          else if (line.startsWith('data:')) data += line.slice(5).trim();
        }
        if (data) {
          try {
            onEvent(name, JSON.parse(data));
          } catch {
            /* ignore bad frame */
          }
        }
      }
    }
    throw new Error('stream closed');
  } catch (e) {
    if (e.name === 'AbortError') return;
    setLive(false);
    status.hidden = false;
    status.textContent = 'Mất kết nối thời gian thực, đang kết nối lại…';
    setTimeout(() => {
      loadList();
      connect();
    }, 3000);
  }
}
function onEvent(name, data) {
  if (name === 'message.created' || name === 'message.updated') {
    upsertMessage(data);
    if (
      data.role === 'guest' &&
      data.conversation_id === state.selected &&
      document.visibilityState === 'visible'
    )
      markRead(data.conversation_id);
  } else if (name === 'message.deleted') {
    removeMessage(data);
  } else if (name === 'conversation.updated') {
    const i = state.rows.findIndex((r) => r.id === data.id);
    if (i < 0) {
      loadList();
      return;
    }
    const row = state.rows[i];
    Object.assign(row, data);
    if ('last_message_preview' in data) row.preview = data.last_message_preview;
    if (data.conversation_id === undefined && data.id === state.selected) renderHead();
    state.rows.sort(compareRows);
    if (row.id === state.selected && Number(row.unread_count) > 0 && document.visibilityState === 'visible') {
      markRead(row.id);
      return;
    }
    renderList();
  } else if (
    name === 'profile.updated' ||
    name === 'summary.updated' ||
    name === 'order.updated' ||
    name === 'booking.updated'
  ) {
    if (name === 'profile.updated') syncProfileToRow(data);
    // đơn / đặt bàn đổi → cập nhật nhãn trong danh sách và dòng tóm tắt đầu khung chat
    const row =
      (name === 'order.updated' || name === 'booking.updated') &&
      state.rows.find((r) => r.id === data.conversation_id);
    if (row && name === 'order.updated')
      Object.assign(row, {
        order_code: data.code,
        order_status: data.status,
        order_total: data.total,
        order_fulfillment: data.fulfillment,
        order_payment: data.payment_status,
      });
    if (row && name === 'booking.updated')
      Object.assign(row, {
        booking_code: data.code,
        booking_status: data.status,
        booking_at: data.booked_at,
        booking_party: data.party_size,
      });
    if (row) {
      renderList();
      if (row.id === state.selected) renderHead();
    }
    info.onEvent(name, data);
  } else if (name === 'conversation.deleted') {
    state.rows = state.rows.filter((r) => r.id !== data.id);
    state.messages.delete(data.id);
    state.lastRole.delete(data.id);
    state.hasOlder.delete(data.id);
    info.forget(data.id);
    if (state.selected === data.id) select(BOOKING_ID);
    else renderList();
  }
}
// Bản chạy thử: giả lập khách nhắn từ các kênh.
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js theo thứ tự tên.
// ---------- dev simulator ----------
const SIM = [
  ['messenger', 'Hoàng Yến', 'Quán còn bàn cho 4 người tối nay lúc 7h không ạ?'],
  ['instagram', 'Bảo Ngọc', 'Cho mình xem thực đơn với ạ'],
  ['zalo', 'Đức Anh', 'Cho mình 2 phở bò tái với 1 trà đào giao tận nơi nhé'],
  ['messenger', 'Thu Trang', 'Quán mở cửa mấy giờ vậy?'],
  ['zalo', 'Minh Khôi', 'Đơn của mình giao tới đâu rồi ạ?'],
  ['instagram', 'Gia Hân', 'Có giảm giá cho đơn lớn không ạ? 🥰'],
];
async function simulate() {
  const [channel, name, text] = SIM[Math.floor(Math.random() * SIM.length)];
  try {
    await api('/api/v1/inbox/dev/simulate', {
      method: 'POST',
      body: JSON.stringify({
        channel,
        sender_name: name,
        text,
        external_user_id: 'sim-' + channel + '-' + name.toLowerCase().replace(/\s+/g, '-'),
      }),
    });
  } catch (e) {
    status.hidden = false;
    status.textContent = 'Giả lập lỗi: ' + e.message;
  }
}
// Màn đăng nhập nhân viên: tên đăng nhập + mật khẩu (giao diện lấy từ Demo-ChatOS).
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
  f.setAttribute('aria-labelledby', 'co-login-title');

  // Giữ tên biến `mail` để không làm đứt các tham chiếu hiện có trong dự án.
  const mail = el('input', 'co-login-input');
  mail.id = 'co-login-username';
  mail.name = 'username';
  mail.type = 'text';
  mail.placeholder = 'Nhập tên đăng nhập';
  mail.setAttribute('aria-label', 'Tên đăng nhập');
  mail.autocomplete = 'username';
  mail.autocapitalize = 'none';
  mail.spellcheck = false;
  mail.maxLength = 80;
  mail.required = true;

  const pass = el('input', 'co-login-input');
  pass.id = 'co-login-password';
  pass.name = 'password';
  pass.type = 'password';
  pass.placeholder = 'Nhập mật khẩu';
  pass.setAttribute('aria-label', 'Mật khẩu');
  pass.autocomplete = 'current-password';
  pass.maxLength = 1024;
  pass.required = true;

  const usernameLabel = el('label', 'co-login-label', 'Tên đăng nhập');
  usernameLabel.htmlFor = mail.id;
  const usernameIcon = el('span', 'co-login-field-icon');
  usernameIcon.setAttribute('aria-hidden', 'true');
  usernameIcon.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>';
  const usernameField = el('div', 'co-login-field');
  usernameField.append(usernameLabel, usernameIcon, mail);

  const passwordLabel = el('label', 'co-login-label', 'Mật khẩu');
  passwordLabel.htmlFor = pass.id;
  const passwordIcon = el('span', 'co-login-field-icon');
  passwordIcon.setAttribute('aria-hidden', 'true');
  passwordIcon.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';
  const passwordToggle = el('button', 'co-login-password-toggle');
  passwordToggle.type = 'button';
  passwordToggle.setAttribute('aria-label', 'Hiện mật khẩu');
  passwordToggle.setAttribute('aria-pressed', 'false');
  passwordToggle.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>';
  passwordToggle.addEventListener('click', () => {
    const visible = pass.type === 'password';
    pass.type = visible ? 'text' : 'password';
    passwordToggle.setAttribute('aria-label', visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
    passwordToggle.innerHTML = visible
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.3 0 9.5 7 9.5 7a16 16 0 0 1-2.5 3.1M6.2 6.2C3.8 8 2.5 12 2.5 12s3.2 7 9.5 7c1.5 0 2.8-.4 3.9-1.1"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>';
    passwordToggle.setAttribute('aria-pressed', String(visible));
    pass.focus();
  });
  const passwordField = el('div', 'co-login-field co-login-field-password');
  passwordField.append(passwordLabel, passwordIcon, pass, passwordToggle);

  const err = el('p', 'co-login-err');
  err.setAttribute('role', 'alert');
  err.setAttribute('aria-live', 'polite');
  err.hidden = true;

  const b = el('button', 'co-login-submit');
  b.type = 'submit';
  b.append(el('span', 'co-login-submit-label', 'Đăng nhập'));
  const submitIcon = el('span', 'co-login-submit-icon');
  submitIcon.setAttribute('aria-hidden', 'true');
  submitIcon.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  b.append(submitIcon);

  const cardHead = el('div', 'co-login-cardhead');
  const lockMark = el('span', 'co-login-lockmark');
  lockMark.setAttribute('aria-hidden', 'true');
  lockMark.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';
  const cardTitle = el('div', 'co-login-cardtitle');
  const cardHeading = el('h1', null, 'Chào mừng trở lại');
  cardHeading.id = 'co-login-title';
  cardTitle.append(cardHeading, el('p', null, 'Đăng nhập để tiếp tục công việc của bạn.'));
  cardHead.append(lockMark, cardTitle);

  const help = el(
    'p',
    'co-login-help',
    'Tài khoản được cấp bởi quản trị viên. Không có chức năng đăng ký tài khoản mới.',
  );
  f.append(cardHead, usernameField, passwordField, err, b, help);

  const brand = el('section', 'co-login-brand');
  const brandTop = el('div', 'co-login-brand-top');
  const brandLogo = el('img', 'co-login-logo');
  brandLogo.src = '/brand/chatos-yours-hearth.png';
  brandLogo.alt = 'ChatOS by Yours Hearth';
  brandLogo.width = 568;
  brandLogo.height = 224;
  const secureBadge = el('span', 'co-login-secure');
  secureBadge.innerHTML = '<span></span> Không gian nội bộ';
  brandTop.append(brandLogo, secureBadge);

  const brandStory = el('div', 'co-login-story');
  brandStory.append(
    el('p', 'co-login-eyebrow', 'Một không gian · Mọi cuộc trò chuyện'),
    el('h2', null, 'Mọi cuộc trò chuyện. Một không gian làm việc.'),
    el(
      'p',
      'co-login-description',
      'Theo dõi và phản hồi khách hàng từ các kênh quen thuộc trong một hộp thư thống nhất.',
    ),
  );

  const channelList = el('div', 'co-login-channels');
  for (const [label, short, cls] of [
    ['Messenger', 'M', 'messenger'],
    ['Instagram', '◎', 'instagram'],
    ['Zalo', 'Z', 'zalo'],
    ['Website', 'W', 'web'],
  ]) {
    const channel = el('span', 'co-login-channel ' + cls);
    channel.append(el('i', null, short), document.createTextNode(label));
    channelList.append(channel);
  }
  const brandFoot = el('div', 'co-login-brand-foot');
  const availability = el('span', 'co-login-availability');
  availability.append(el('i'), document.createTextNode('Không gian làm việc dành cho nhân viên'));
  brandFoot.append(channelList, availability);
  brand.append(brandTop, brandStory, brandFoot);

  const wrap = el('div', 'co-login-wrap');
  const shell = el('div', 'co-login-shell');
  const formPanel = el('section', 'co-login-panel');
  formPanel.append(
    f,
    el('p', 'co-login-copyright', '© ' + new Date().getFullYear() + ' ChatOS · Yours Hearth'),
  );
  shell.append(brand, formPanel);
  wrap.append(shell);
  wrap.addEventListener('submit', (e) => e.stopPropagation());
  root.append(wrap);

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    if (!mail.value.trim() || !pass.value) {
      err.textContent = 'Vui lòng nhập tên đăng nhập và mật khẩu.';
      err.hidden = false;
      (!mail.value.trim() ? mail : pass).focus();
      return;
    }
    b.disabled = true;
    b.classList.add('loading');
    b.querySelector('.co-login-submit-label').textContent = 'Đang xác thực…';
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
        location.href = '/platform';
        return;
      }
      start();
    } catch (x) {
      err.textContent =
        x.message === 'Failed to fetch'
          ? 'Không kết nối được máy chủ. Vui lòng thử lại sau ít phút.'
          : x.message;
      err.hidden = false;
      pass.select();
    } finally {
      b.disabled = false;
      b.classList.remove('loading');
      const submitLabel = b.querySelector('.co-login-submit-label');
      if (submitLabel) submitLabel.textContent = 'Đăng nhập';
    }
  });

  // Tránh tự bật bàn phím ảo khi mở trang trên điện thoại / máy tính bảng.
  if (window.matchMedia('(pointer: fine) and (min-width: 781px)').matches) mail.focus();
}
// Sự kiện bấm / gõ của cột trái và khung giữa (bộ lọc, tìm, chọn chat, gửi tin).
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js theo thứ tự tên.
// ---------- events ----------
chips.addEventListener('click', (e) => {
  const b = e.target.closest('[data-filter]');
  if (!b) return;
  state.filter = b.dataset.filter;
  for (const x of chips.children) x.setAttribute('aria-pressed', String(x === b));
  renderList();
});
searchInput.addEventListener('input', () => {
  state.q = searchInput.value.trim();
  renderList();
});
list.addEventListener('click', async (e) => {
  const action = e.target.closest('[data-action]');
  if (action) {
    e.preventDefault();
    e.stopPropagation();
    const id = action.dataset.id;
    const row = state.rows.find((c) => c.id === id);
    if (!row) return;
    action.closest('details')?.removeAttribute('open');
    try {
      if (action.dataset.action === 'pin') {
        const result = await api('/api/v1/inbox/conversations/' + encodeURIComponent(id) + '/pin', {
          method: 'POST',
          body: JSON.stringify({ pinned: !row.is_pinned }),
        });
        row.is_pinned = result.is_pinned;
        state.rows.sort(compareRows);
        renderList();
      } else if (
        action.dataset.action === 'delete' &&
        window.confirm('Xóa đoạn chat này và toàn bộ tin nhắn?')
      ) {
        await api('/api/v1/inbox/conversations/' + encodeURIComponent(id), { method: 'DELETE' });
        state.rows = state.rows.filter((c) => c.id !== id);
        state.messages.delete(id);
        state.lastRole.delete(id);
        state.hasOlder.delete(id);
        info.forget(id);
        if (state.selected === id) select(BOOKING_ID);
        else renderList();
      }
    } catch (err) {
      status.hidden = false;
      status.textContent = 'Không thực hiện được thao tác: ' + err.message;
    }
    return;
  }
  if (e.target.closest('.co-actions')) return;
  const li = e.target.closest('[data-id]');
  if (li) select(li.dataset.id);
});
list.addEventListener('keydown', (e) => {
  const ids = [...list.querySelectorAll('[data-id]')].map((n) => n.dataset.id);
  const i = ids.indexOf(state.selected);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const next = ids[Math.max(0, Math.min(ids.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
    if (next) {
      select(next);
      list.querySelector('[data-id="' + CSS.escape(next) + '"]')?.scrollIntoView({ block: 'nearest' });
      list.focus();
    }
  }
});
back.addEventListener('click', () => {
  root.classList.remove('open');
});
bookingBack.addEventListener('click', () => {
  root.classList.remove('open');
});
root.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (root.classList.contains('info-open')) {
    root.classList.remove('info-open');
    return;
  }
  if (root.classList.contains('open')) root.classList.remove('open');
});
form.addEventListener('submit', (e) => {
  e.preventDefault();
  if (rec) return;
  if (editing) {
    saveEdit();
    return;
  }
  if (uploading.has(state.selected)) return;
  const t = input.value;
  input.value = '';
  input.style.height = '';
  translationPreview.hidden = true;
  if (pendingOf(state.selected).length) sendFiles(t);
  else sendText(t);
});
// Gửi ảnh / tệp cho khách (khay tệp chờ gửi) + cuộn xem tin cũ.
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js theo thứ tự tên.
// ---------- attachments (staff -> guest) ----------
const MAX_FILE = 20 * 1024 * 1024;
const ALLOWED =
  /^(image\/(jpeg|png|webp|gif)|application\/pdf|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet))$/;
function addFiles(files) {
  const c = current();
  if (!c) return;
  const pending = pendingOf(c.id);
  for (const f of files) {
    if (!ALLOWED.test(f.type)) {
      status.hidden = false;
      status.textContent =
        'Không hỗ trợ tệp “' + f.name + '”. Chỉ nhận ảnh JPG/PNG/WEBP/GIF, PDF, Word, Excel.';
      continue;
    }
    if (f.size > MAX_FILE) {
      status.hidden = false;
      status.textContent = '“' + f.name + '” quá lớn (tối đa 20 MB).';
      continue;
    }
    pending.push({ file: f, url: f.type.startsWith('image/') ? URL.createObjectURL(f) : '' });
  }
  drawTray();
}
function drawTray() {
  const id = state.selected,
    pending = pendingOf(id),
    busy = uploading.has(id);
  tray.replaceChildren();
  tray.hidden = !pending.length;
  tray.classList.toggle('busy', busy);
  send.disabled = attachBtn.disabled = busy;
  pending.forEach((p) => {
    const item = el('div', 'co-tray-item');
    if (p.url) {
      const im = el('img');
      im.src = p.url;
      im.alt = p.file.name;
      item.append(im);
    } else item.append(el('span', 'co-att-ico', '📄'));
    item.append(el('span', 'co-tray-name', p.file.name), el('small', null, fmtSize(p.file.size)));
    const x = el('button', 'co-tray-x', '✕');
    x.type = 'button';
    x.hidden = busy;
    x.setAttribute('aria-label', 'Bỏ ' + p.file.name);
    x.addEventListener('click', () => {
      dropFile(id, p);
      drawTray();
    });
    item.append(x);
    tray.append(item);
  });
}
function dropFile(id, p) {
  if (p.url) URL.revokeObjectURL(p.url);
  trays.set(
    id,
    pendingOf(id).filter((x) => x !== p),
  );
}
async function sendFiles(caption) {
  const c = current();
  if (!c) return;
  const items = pendingOf(c.id).slice();
  let sent = 0;
  const text = caption.trim() || items[0].caption || '';
  uploading.add(c.id);
  drawTray();
  try {
    for (const p of items) {
      const q = new URLSearchParams({ filename: p.file.name });
      if (sent === 0 && text) q.set('caption', text);
      p.idempotencyKey ||= crypto.randomUUID
        ? crypto.randomUUID()
        : 'file-' + Date.now() + '-' + Math.random().toString(16).slice(2);
      const res = await fetch(
        '/api/v1/inbox/conversations/' + encodeURIComponent(c.id) + '/attachments?' + q,
        {
          method: 'POST',
          headers: {
            'content-type': p.file.type,
            'x-staff-token': state.token,
            'idempotency-key': p.idempotencyKey,
          },
          body: p.file,
        },
      );
      if (res.status === 401) {
        showLogin();
        throw new Error('cần đăng nhập lại');
      }
      const body = await res.json().catch(() => ({}));
      if (!res.ok)
        throw new Error(res.status === 404 ? 'máy chủ chưa hỗ trợ gửi tệp' : body.error || res.statusText);
      sent += 1;
      dropFile(c.id, p);
      drawTray();
      if (body && body.id) upsertMessage(body);
    }
    c.last_staff_at = new Date().toISOString();
    if (c.mode === 'human') c.mode = 'ai';
    renderHead();
    renderList();
  } catch (e) {
    // giữ lời nhắn kèm để gửi lại: trả về ô nhập nếu còn ở hội thoại này, không thì giữ theo tệp
    if (text && sent === 0) {
      if (state.selected === c.id && !input.value) {
        input.value = text;
        items[0].caption = '';
      } else items[0].caption = text;
    }
    status.hidden = false;
    status.textContent = 'Gửi tệp không thành công: ' + e.message;
  } finally {
    uploading.delete(c.id);
    drawTray();
  }
}
attachBtn.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  addFiles([...fileInput.files]);
  fileInput.value = '';
});
conv.addEventListener('dragover', (e) => {
  if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) {
    e.preventDefault();
    conv.classList.add('drop');
  }
});
conv.addEventListener('dragleave', (e) => {
  if (e.target === conv) conv.classList.remove('drop');
});
conv.addEventListener('drop', (e) => {
  if (!e.dataTransfer || !e.dataTransfer.files.length) return;
  e.preventDefault();
  conv.classList.remove('drop');
  addFiles([...e.dataTransfer.files]);
});
input.addEventListener('paste', (e) => {
  const files = [...(e.clipboardData?.files || [])];
  if (files.length) {
    e.preventDefault();
    addFiles(files);
  }
});
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    form.requestSubmit();
  }
});
input.addEventListener('input', () => {
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 120) + 'px';
});
msgs.addEventListener(
  'scroll',
  () => {
    if (msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 80) state.unseenBelow = 0;
    updateDown();
    if (msgs.scrollTop < 80) loadOlder();
  },
  { passive: true },
);
down.addEventListener('click', () => {
  msgs.scrollTo({ top: msgs.scrollHeight, behavior: smoothOk() ? 'smooth' : 'auto' });
  state.unseenBelow = 0;
  updateDown();
});
function smoothOk() {
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Scrolling up near the top fetches the previous page and keeps the reader's place.
async function loadOlder() {
  const id = state.selected;
  const items = state.messages.get(id);
  if (state.loadingOlder || !items || !items.length || !state.hasOlder.get(id)) return;
  state.loadingOlder = true;
  try {
    const older = await api(
      '/api/v1/inbox/conversations/' +
        encodeURIComponent(id) +
        '/messages?limit=' +
        PAGE +
        '&before=' +
        encodeURIComponent(items[0].created_at),
    );
    state.hasOlder.set(id, older.length === PAGE);
    const known = new Set(items.map((m) => m.id));
    items.unshift(...older.filter((m) => !known.has(m.id)));
  } catch {
    /* keep what we have; the next scroll retries */
  } finally {
    state.loadingOlder = false;
  }
  if (state.selected !== id) return;
  const fromBottom = msgs.scrollHeight - msgs.scrollTop;
  renderMessages(false);
  msgs.scrollTop = msgs.scrollHeight - fromBottom;
}

// ---------- right panel: "Tích Hợp ChatOS" ----------
// Panel phải: thông tin khách (AI điền khi bấm “✦ Tích hợp”), đơn món + shipper + QR thanh toán, đặt bàn, ghi chú.
