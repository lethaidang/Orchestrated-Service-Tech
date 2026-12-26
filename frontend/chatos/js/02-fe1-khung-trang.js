// Khung trang: cột trái, khung giữa, ghi âm, gắn khung + panel phải.
// Phụ trách: FE-1. Gồm các phần (theo thứ tự): 03-layout, 04-voice-record, 05-layout-mount. GHÉP-GỌN
// Dựng khung trang: cột trái (tìm kiếm, bộ lọc, danh sách chat, tài khoản), khung giữa (đầu chat, tin nhắn, ô soạn tin).
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js theo thứ tự tên.
// ---------- skeleton ----------
root.classList.add('co');
root.innerHTML = '';
const side = el('aside', 'co-side');
const top = el('div', 'co-top');
// Brand: chat-bubble mark + name + unread total
const title = el('div', 'co-title');
const mark = el('span', 'co-mark');
mark.setAttribute('aria-hidden', 'true');
mark.innerHTML =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H10l-4 4v-4H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M8.5 9h7M8.5 12h4"/></svg>';
title.append(mark, el('h2', null, 'ChatOS'));
const total = el('span', 'co-total', '0');
total.hidden = true;
total.setAttribute('aria-label', 'Tin chưa đọc');
title.append(total);
const search = el('label', 'co-search');
search.insertAdjacentHTML(
  'beforeend',
  '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
);
const searchInput = el('input');
searchInput.type = 'search';
searchInput.placeholder = 'Tìm cuộc trò chuyện…';
searchInput.setAttribute('aria-label', 'Tìm cuộc trò chuyện');
search.append(searchInput);
const chips = el('div', 'co-chips');
chips.setAttribute('role', 'toolbar');
chips.setAttribute('aria-label', 'Lọc theo kênh');
for (const [key, label] of FILTERS) {
  const b = el('button', 'co-chip');
  b.type = 'button';
  b.dataset.filter = key;
  b.setAttribute('aria-pressed', String(key === state.filter));
  if (key !== 'all' && key !== 'staff') b.append(el('i', 'co-dot ' + key));
  b.append(document.createTextNode(label));
  chips.append(b);
}
const note = el('p', 'co-sync', 'Đang kết nối hộp thư…');
// "HỘP THƯ" section label + ⋯ menu (dev-only tools live here)
const boxHead = el('div', 'co-boxhead');
boxHead.append(el('span', null, 'HỘP THƯ'));
const boxMenu = el('details', 'co-actions co-boxmenu');
const boxSum = el('summary', null, '⋯');
boxSum.setAttribute('aria-label', 'Tuỳ chọn hộp thư');
boxSum.title = 'Tuỳ chọn';
const boxItems = el('div', 'co-menu');
boxItems.setAttribute('role', 'menu');
const reload = el('button', null, 'Tải lại danh sách');
reload.type = 'button';
reload.addEventListener('click', () => {
  boxMenu.open = false;
  loadList();
});
boxItems.append(reload);
if (DEV) {
  const sim = el('button', null, '＋ Giả lập tin nhắn khách');
  sim.type = 'button';
  sim.title = 'Chỉ có ở bản chạy thử: tạo một tin nhắn giả từ Messenger / Instagram / Zalo';
  sim.addEventListener('click', () => {
    boxMenu.open = false;
    simulate();
  });
  boxItems.append(sim);
}
const ownerQuestionsBtn = el('button', null, 'Câu cần chủ quán trả lời');
ownerQuestionsBtn.type = 'button';
ownerQuestionsBtn.addEventListener('click', () => {
  boxMenu.open = false;
});
boxItems.prepend(ownerQuestionsBtn);
boxMenu.append(boxSum, boxItems);
boxHead.append(boxMenu);
top.append(title, search, chips, note, boxHead);
const list = el('ul', 'co-list');
list.setAttribute('role', 'listbox');
list.setAttribute('aria-label', 'Danh sách hội thoại');
list.tabIndex = 0;
// Footer: tài khoản đang đăng nhập. Bấm vào → menu: tên, doanh nghiệp / chi nhánh, link quản lý, trạng thái kết nối, Đăng xuất.
const foot = el('details', 'co-foot');
const footSum = el('summary', 'co-foot-sum');
footSum.title = 'Tài khoản';
const me = el('div', 'co-me', 'LT');
const meInfo = el('div', 'co-me-info');
meInfo.append(el('strong', null, 'Nhân viên'), el('small', null, 'Tài khoản nhân viên'));
const live = el('span', 'co-live');
live.title = 'Trạng thái kết nối trực tiếp';
footSum.append(me, meInfo, live, el('span', 'co-foot-caret', '⌃'));
const acct = el('div', 'co-acct');
const acctHead = el('div', 'co-acct-head');
const acctMe = el('div', 'co-me', 'LT');
const acctInfo = el('div', 'co-me-info');
acctInfo.append(el('strong', null, 'Nhân viên'), el('small', null, 'Bản chạy thử · mã nhân viên chung'));
acctHead.append(acctMe, acctInfo);
const acctTenant = el('div', 'co-acct-tenant'); // doanh nghiệp · chi nhánh hoặc ô chọn chi nhánh
const acctLinks = el('div', 'co-acct-links'); // Quản lý doanh nghiệp / Quản trị nền tảng
const acctLive = el('div', 'co-acct-live');
const logoutBtn = el('button', 'co-logout', 'Đăng xuất');
logoutBtn.type = 'button';
logoutBtn.hidden = true;
acctTenant.hidden = acctLinks.hidden = true;
acct.append(acctHead, acctTenant, acctLinks, acctLive, logoutBtn);
foot.append(footSum, acct);
// mở menu: cập nhật dòng trạng thái kết nối; bấm ra ngoài hoặc Esc thì đóng
foot.addEventListener('toggle', () => {
  if (!foot.open) return;
  const on = live.classList.contains('on');
  acctLive.classList.toggle('on', on);
  acctLive.textContent = on ? 'Đang nhận tin trực tiếp' : 'Đang kết nối lại…';
});
document.addEventListener('click', (e) => {
  if (foot.open && !foot.contains(e.target)) foot.open = false;
});
foot.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && foot.open) {
    foot.open = false;
    footSum.focus();
  }
});
logoutBtn.addEventListener('click', async () => {
  logoutBtn.disabled = true;
  logoutBtn.textContent = 'Đang đăng xuất…';
  try {
    await fetch('/api/v1/auth/logout', { method: 'POST', headers: { 'x-staff-token': state.token } });
  } catch {
    /* mạng lỗi: vẫn xoá phiên ở máy */
  }
  state.token = '';
  writeKeep('chatos.token', '');
  location.reload();
});
// tài khoản đang đăng nhập (bản chạy thử dùng mã demo: giữ chữ "Nhân viên")
async function showMe() {
  try {
    const r = await fetch('/api/v1/auth/me', { headers: { 'x-staff-token': state.token } });
    if (!r.ok) return;
    const { user, tenant } = await r.json();
    const handle = user.username ? '@' + user.username : user.email;
    me.textContent = acctMe.textContent = initials(user.name);
    meInfo.replaceChildren(el('strong', null, user.name), el('small', null, handle));
    acctInfo.replaceChildren(el('strong', null, user.name), el('small', null, handle));
    if (user.email && user.username) acctInfo.append(el('small', null, user.email));
    if (tenant?.memberships?.length > 1) {
      const select = el('select', 'co-tenant-select');
      select.setAttribute('aria-label', 'Chọn doanh nghiệp hoặc chi nhánh');
      for (const item of tenant.memberships) {
        const option = document.createElement('option');
        option.value = item.organization_id + '|' + item.property_id;
        option.textContent = item.organization_name + ' · ' + item.property_name;
        option.selected =
          item.organization_id === tenant.organization_id && item.property_id === tenant.property_id;
        select.append(option);
      }
      select.addEventListener('change', async () => {
        const [organization_id, property_id] = select.value.split('|');
        select.disabled = true;
        try {
          const response = await fetch('/api/v1/tenant/switch-property', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-staff-token': state.token },
            body: JSON.stringify({ organization_id, property_id }),
          });
          if (!response.ok) throw new Error('Không thể chuyển chi nhánh.');
          location.reload();
        } catch (error) {
          alert(error.message);
          select.disabled = false;
        }
      });
      acctTenant.append(el('small', null, 'Chi nhánh đang làm việc'), select);
      acctTenant.hidden = false;
    } else if (tenant?.organization_name) {
      acctTenant.hidden = false;
      acctTenant.append(
        el(
          'small',
          'co-tenant-name',
          tenant.organization_name +
            (tenant.property_name && tenant.property_name !== tenant.organization_name
              ? ' · ' + tenant.property_name
              : ''),
        ),
      );
    }
    if (['owner', 'admin', 'manager'].includes(tenant?.role)) {
      const workspaceLink = el('a', 'co-platform-link', 'Quản lý doanh nghiệp ↗');
      workspaceLink.href = '/workspace';
      acctLinks.append(workspaceLink);
      acctLinks.hidden = false;
    }
    if (user.is_platform_admin) {
      const adminLink = el('a', 'co-platform-link', 'Quản trị nền tảng ↗');
      adminLink.href = '/platform';
      acctLinks.append(adminLink);
      acctLinks.hidden = false;
    }
    logoutBtn.hidden = false;
  } catch {
    /* giữ chữ mặc định */
  }
}
side.append(top, list, foot);

const main = el('section', 'co-main');
const status = el('div', 'co-status');
status.hidden = true;
const booking = el('div', 'co-booking');
const bookingBack = el('button', 'co-back co-booking-back', '‹ Danh sách');
bookingBack.type = 'button';
bookingBack.setAttribute('aria-label', 'Quay lại danh sách');
booking.append(bookingBack);
const bookingSlot = document.getElementById('hostia-chat');
if (bookingSlot) booking.append(bookingSlot);
const conv = el('div', 'co-conv');
conv.hidden = true;
const head = el('header', 'co-head');
const back = el('button', 'co-back', '‹');
back.type = 'button';
back.setAttribute('aria-label', 'Quay lại danh sách');
const headAvatarSlot = el('div');
const headInfo = el('div', 'co-head-info');
const headName = el('strong');
const lead = el('span', 'co-lead');
headInfo.append(headName, lead);
// AI tạm dừng khi nhân viên vừa nhắn (10 phút) hoặc chat đã chuyển hẳn cho nhân viên → nút gọi AI trả lời tiếp
const aiBack = el('button', 'co-ai-back', 'AI trả lời tiếp');
aiBack.type = 'button';
aiBack.hidden = true;
aiBack.title =
  'Nhân viên đang can thiệp nên AI tạm dừng. Bấm để AI trả lời khách tiếp (khách đang chờ thì AI trả lời ngay).';
head.append(back, headAvatarSlot, headInfo, aiBack);
const res = el('div', 'co-res');
res.hidden = true;
const msgs = el('div', 'co-msgs');
// máy cảm ứng (không rê chuột được): chạm vào tin nhắn mới hiện nút ⋯ / ☺ của tin đó, chạm chỗ khác thì ẩn
msgs.addEventListener('click', (e) => {
  if (matchMedia('(hover: hover)').matches) return;
  const m = e.target.closest('.co-msg');
  for (const x of msgs.querySelectorAll('.co-msg.tools')) if (x !== m) x.classList.remove('tools');
  if (m && !e.target.closest('.co-msg-menu, .co-react')) m.classList.toggle('tools');
});
msgs.setAttribute('role', 'log');
msgs.setAttribute('aria-live', 'polite');
const down = el('button', 'co-down', '⌄');
down.type = 'button';
down.hidden = true;
down.setAttribute('aria-label', 'Xuống tin mới nhất');
const downCount = el('span');
down.append(downCount);
const form = el('form', 'co-compose');
const input = el('textarea');
input.rows = 1;
input.placeholder = 'Nhập tin nhắn trả lời khách…';
input.setAttribute('aria-label', 'Tin nhắn');
const send = el('button', 'co-send', '➤');
send.type = 'submit';
send.setAttribute('aria-label', 'Gửi');
const translateBtn = el('button', 'co-translate', 'Dịch sang ngôn ngữ khách');
translateBtn.type = 'button';
const translationPreview = el('div', 'co-translation-preview');
translationPreview.hidden = true;
const editBar = el('div', 'co-edit-bar');
editBar.hidden = true;
const editCancel = el('button', null, 'Huỷ');
editCancel.type = 'button';
editBar.append(el('span', null, 'Đang sửa tin nhắn'), editCancel);
// Suggested-reply chips (deals / promotions) removed at the owner's request; not needed yet.
const smart = el('div'); // detached placeholder so loadSuggestions keeps working for lead score + insights
// Đính ảnh / tệp — sent as original files (no recompression) so photos stay HD
const attachBtn = iconBtn('co-attach', 'clip', 'Thêm ảnh hoặc tệp (gửi nguyên chất lượng HD)');
const fileInput = el('input');
fileInput.type = 'file';
fileInput.multiple = true;
fileInput.hidden = true;
fileInput.accept = 'image/jpeg,image/png,image/webp,image/gif,application/pdf,.docx,.xlsx';
const tray = el('div', 'co-tray');
tray.hidden = true;
tray.setAttribute('aria-label', 'Tệp sẽ gửi');
const trays = new Map(); // mỗi hội thoại một khay tệp chờ gửi [{ file, url, caption }] — không gửi nhầm khách
const uploading = new Set(); // hội thoại đang gửi tệp
function pendingOf(id) {
  if (!trays.has(id)) trays.set(id, []);
  return trays.get(id);
}
// Báo ngắn rồi tự ẩn (không đè lên thông báo khác tới sau)
function say(text) {
  status.hidden = false;
  status.textContent = text;
  setTimeout(() => {
    if (status.textContent === text) status.hidden = true;
  }, 8000);
}
// Ghi âm tin nhắn thoại: nút micro, thanh ghi âm, sóng âm, gửi bản ghi.
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js theo thứ tự tên.
// Tin nhắn thoại: bấm micro → thanh ghi âm (huỷ · sóng âm · đồng hồ · gửi). Esc / đổi hội thoại = huỷ.
const micBtn = iconBtn('co-mic', 'mic', 'Ghi âm tin nhắn thoại');
micBtn.hidden = !(window.MediaRecorder && navigator.mediaDevices);
const recBar = el('div', 'co-rec');
recBar.hidden = true;
recBar.setAttribute('role', 'group');
recBar.setAttribute('aria-label', 'Đang ghi âm');
const recCancel = iconBtn('co-rec-cancel', 'trash', 'Huỷ ghi âm (Esc)'),
  recSend = iconBtn('co-send', 'send', 'Gửi tin nhắn thoại');
const recWave = el('canvas', 'co-rec-wave');
recWave.setAttribute('aria-hidden', 'true');
const recTime = el('span', 'co-rec-time', '0:00');
recBar.append(recCancel, el('i', 'co-rec-dot'), recTime, recWave, recSend);
const voiceRow = el('div', 'co-voice-out');
voiceRow.hidden = true;
voiceRow.setAttribute('role', 'status');
const voiceOut = new Map(); // hội thoại → bản ghi đang gửi / chưa gửi được { blob, seconds, sending, error }
let rec = null; // lần ghi hiện tại; gán ngay khi bấm, trước cả lúc trình duyệt hỏi quyền
function drawVoice() {
  form.classList.toggle('recording', !!rec);
  recBar.hidden = !rec;
  const v = voiceOut.get(state.selected);
  voiceRow.hidden = !v;
  micBtn.disabled = !!v;
  voiceRow.replaceChildren();
  if (!v) return;
  voiceRow.classList.toggle('bad', !v.sending);
  voiceRow.append(
    icon('mic'),
    el(
      'span',
      null,
      v.sending
        ? 'Đang gửi tin thoại ' + clock(v.seconds) + '…'
        : 'Tin thoại ' + clock(v.seconds) + ' chưa gửi: ' + v.error,
    ),
  );
  if (v.sending) return;
  const id = state.selected,
    again = el('button', 'again', 'Gửi'),
    drop = el('button', null, 'Bỏ');
  again.type = drop.type = 'button';
  again.addEventListener('click', () => sendVoice(id));
  drop.addEventListener('click', () => {
    voiceOut.delete(id);
    drawVoice();
  });
  voiceRow.append(again, drop);
}
function drawWave(r) {
  const w = recWave.clientWidth,
    h = recWave.clientHeight,
    dpr = window.devicePixelRatio || 1;
  if (!w) return;
  recWave.width = w * dpr;
  recWave.height = h * dpr;
  const g = recWave.getContext('2d');
  g.scale(dpr, dpr);
  g.fillStyle = getComputedStyle(recWave).color;
  const bars = r.levels.slice(-Math.floor(w / 5));
  bars.forEach((v, i) => {
    const bh = Math.max(3, v * h),
      x = w - (bars.length - i) * 5;
    g.beginPath();
    g.roundRect(x, (h - bh) / 2, 3, bh, 1.5);
    g.fill();
  });
}
// Mọi đường thoát đều qua đây: tắt micro, đồng hồ, bộ đo âm lượng
function endRec(r) {
  clearInterval(r.timer);
  if (r.stream) r.stream.getTracks().forEach((t) => t.stop());
  if (r.audio) r.audio.close().catch(() => {});
  if (rec === r) {
    rec = null;
    drawVoice();
  }
}
function stopMic(cancel = true) {
  const r = rec;
  if (!r || r.ended) return;
  r.cancelled = cancel || !r.recorder;
  r.ended = Date.now();
  if (r.recorder && r.recorder.state !== 'inactive') r.recorder.stop();
  if (r.cancelled) endRec(r);
}
async function sendVoice(convId) {
  const v = voiceOut.get(convId);
  if (!v || v.sending) return;
  v.sending = true;
  drawVoice();
  const type = (v.blob.type || 'audio/webm').split(';')[0],
    ext = type === 'audio/mp4' ? 'm4a' : type.split('/')[1];
  try {
    const q = new URLSearchParams({ filename: 'tin-nhan-thoai-' + v.seconds + 's.' + ext });
    v.idempotencyKey ||= crypto.randomUUID
      ? crypto.randomUUID()
      : 'voice-' + Date.now() + '-' + Math.random().toString(16).slice(2);
    const res = await fetch(
      '/api/v1/inbox/conversations/' + encodeURIComponent(convId) + '/attachments?' + q,
      {
        method: 'POST',
        headers: { 'content-type': type, 'x-staff-token': state.token, 'idempotency-key': v.idempotencyKey },
        body: v.blob,
      },
    );
    if (res.status === 401) {
      showLogin();
      throw new Error('cần đăng nhập lại');
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || res.statusText || 'máy chủ báo lỗi');
    voiceOut.delete(convId);
    if (body && body.id) upsertMessage(body);
    const c = state.rows.find((x) => x.id === convId);
    if (c) {
      c.last_staff_at = new Date().toISOString();
      if (c.mode === 'human') c.mode = 'ai';
      renderHead();
      renderList();
    }
  } catch (e) {
    v.error = e instanceof TypeError ? 'mất kết nối' : e.message;
    if (state.selected !== convId) say('Có tin nhắn thoại chưa gửi được, mở lại hội thoại đó để gửi.');
  } finally {
    v.sending = false;
    drawVoice();
  }
}
micBtn.addEventListener('click', async () => {
  const c = current();
  if (!c || rec || voiceOut.has(c.id)) return;
  const r = (rec = { convId: c.id, chunks: [], levels: [], started: 0 });
  pauseVoice();
  recTime.textContent = '0:00';
  recSend.disabled = true;
  drawVoice();
  recCancel.focus();
  drawWave(r);
  try {
    r.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    if (rec === r) {
      endRec(r);
      say(
        e.name === 'NotAllowedError'
          ? 'Trình duyệt đang chặn micro. Bấm vào ổ khoá cạnh thanh địa chỉ để mở.'
          : e.name === 'NotFoundError'
            ? 'Không tìm thấy micro trên máy này.'
            : 'Không mở được micro: ' + e.message,
      );
    }
    return;
  }
  if (rec !== r) {
    endRec(r);
    return;
  } // đã huỷ hoặc đổi hội thoại trong lúc chờ cấp quyền
  try {
    const mime =
      ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((t) =>
        MediaRecorder.isTypeSupported(t),
      ) || '';
    r.recorder = new MediaRecorder(r.stream, mime ? { mimeType: mime } : undefined);
    r.recorder.ondataavailable = (e) => {
      if (e.data.size) r.chunks.push(e.data);
    };
    r.recorder.onstop = () => {
      const ms = (r.ended || Date.now()) - r.started,
        lost = !r.ended; // dừng mà không ai bấm = micro bị rút / thu quyền
      endRec(r);
      if (r.cancelled) return;
      if (ms < 1000 || !r.chunks.length) {
        say(lost ? 'Micro bị ngắt, chưa ghi được gì.' : 'Bản ghi ngắn hơn 1 giây nên chưa gửi.');
        return;
      }
      voiceOut.set(r.convId, {
        blob: new Blob(r.chunks, { type: r.recorder.mimeType || mime || 'audio/webm' }),
        seconds: Math.round(ms / 1000),
        sending: false,
        error: 'micro bị ngắt giữa chừng',
      });
      if (lost) drawVoice();
      else sendVoice(r.convId);
    };
    r.recorder.start();
    r.started = Date.now();
  } catch (e) {
    r.cancelled = true;
    endRec(r);
    say('Không ghi âm được: ' + e.message);
    return;
  }
  let meter = null,
    buf = null;
  try {
    r.audio = new AudioContext();
    meter = r.audio.createAnalyser();
    meter.fftSize = 1024;
    buf = new Float32Array(1024);
    r.audio.createMediaStreamSource(r.stream).connect(meter);
  } catch {
    meter = null; /* không đo được âm lượng thì vẫn ghi bình thường */
  }
  recSend.disabled = false;
  recSend.focus();
  r.timer = setInterval(
    () => {
      let sum = 0;
      if (meter) {
        meter.getFloatTimeDomainData(buf);
        for (const x of buf) sum += x * x;
      }
      r.levels.push(Math.min(1, Math.sqrt(sum / 1024) * 5));
      if (r.levels.length > 400) r.levels.shift();
      const ms = Date.now() - r.started;
      recTime.textContent = clock(ms / 1000);
      drawWave(r);
      if (ms >= 300000) stopMic(false); // tối đa 5 phút
    },
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 500 : 80,
  );
});
recCancel.addEventListener('click', () => {
  stopMic();
  input.focus();
});
recSend.addEventListener('click', () => {
  stopMic(false);
  input.focus();
});
document.addEventListener(
  'keydown',
  (e) => {
    if (e.key === 'Escape' && rec) {
      e.preventDefault();
      e.stopPropagation();
      stopMic();
      input.focus();
    }
  },
  true,
);
input.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && editing) {
    e.preventDefault();
    e.stopPropagation();
    endEdit();
    return;
  }
});
form.append(
  editBar,
  voiceRow,
  recBar,
  attachBtn,
  micBtn,
  fileInput,
  input,
  translateBtn,
  send,
  translationPreview,
);
// Gắn các khung vào trang + tạo panel phải (`buildInfoPanel`) + hộp "Câu cần chủ nhà trả lời".
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js theo thứ tự tên.
conv.append(head, res, msgs, down, tray, form);
main.append(status, booking, conv);
const info = buildInfoPanel();
root.append(side, main, info.panel, info.handle);

const questionsOverlay = el('div', 'co-questions-overlay');
questionsOverlay.hidden = true;
const questionsDialog = el('section', 'co-questions-dialog');
questionsDialog.setAttribute('role', 'dialog');
questionsDialog.setAttribute('aria-modal', 'true');
const questionsTitle = el('h2', null, 'Câu cần chủ nhà trả lời');
const questionsClose = el('button', 'co-btn', 'Đóng');
questionsClose.type = 'button';
const questionsList = el('div', 'co-questions-list');
questionsDialog.append(questionsTitle, questionsClose, questionsList);
questionsOverlay.append(questionsDialog);
root.append(questionsOverlay);
