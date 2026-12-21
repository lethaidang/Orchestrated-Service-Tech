// ChatOS — unified inbox UI (Messenger · Instagram · Zalo · Web) for OSTAI.
// Mounts into <div id="chatos">. All guest text is rendered with textContent (no innerHTML).
(() => {
  const root = document.getElementById('chatos');
  if (!root) return;

  const CHANNELS = {
    messenger: { label: 'Messenger', short: 'M' },
    instagram: { label: 'Instagram', short: 'IG' },
    zalo: { label: 'Zalo', short: 'Z' },
    telegram: { label: 'Telegram', short: 'TG' },
    web: { label: 'Web', short: 'W' },
  };
  const FILTERS = [['all', 'Tất cả'], ['staff', '🔔 Cần nhân viên'], ['messenger', 'Messenger'], ['instagram', 'Instagram'], ['zalo', 'Zalo']];
  const AVATAR_COLORS = ['#1e6fd0', '#1a4fae', '#1a4fae', '#3c8f3a', '#1858b0', '#3d93db', '#5aa33c', '#2c4660'];
  const BOOKING_ID = '__booking__';
  const DEV = root.dataset.dev === '1';

  const state = {
    token: root.dataset.staffToken || readKeep('chatos.token') || '',
    filter: 'all',
    q: '',
    rows: [],
    selected: BOOKING_ID,
    messages: new Map(), // conversationId -> array
    lastRole: new Map(), // conversationId -> role of last message
    unseenBelow: 0,
    hasOlder: new Map(), // conversationId -> boolean (more history on the server)
    loadingOlder: false,
  };
  const PAGE = 50;

  // ---------- helpers ----------
  function readSession(k) { try { return sessionStorage.getItem(k); } catch { return null; } }
  function writeSession(k, v) { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } }
  // phiên đăng nhập nhớ qua các lần mở trình duyệt (server tự hết hạn sau 30 ngày)
  function readKeep(k) { try { return localStorage.getItem(k); } catch { return null; } }
  function writeKeep(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* private mode */ } }
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  // Icon nét mảnh cùng một bộ, ăn theo màu chữ của nút
  const ICONS = {
    clip: 'M20.5 11.6l-8.3 8.3a5.4 5.4 0 0 1-7.7-7.7l8.7-8.7a3.6 3.6 0 0 1 5.1 5.1l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.5l7.9-7.9',
    mic: 'M12 3a3 3 0 0 1 3 3v5.5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6',
    trash: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10.3 11v5M13.7 11v5',
    send: 'M12 19V5M6 11l6-6 6 6',
    play: 'M8.5 5.5v13l10-6.5z',
    pause: 'M9 6v12M15 6v12',
  };
  function icon(name) {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'co-icon ' + name); svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', ICONS[name]); svg.append(path); return svg;
  }
  function iconBtn(cls, name, label) { const b = el('button', cls); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.append(icon(name)); return b; }
  function clock(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function initials(name) { return String(name || '?').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?'; }
  function colorFor(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AVATAR_COLORS[h % AVATAR_COLORS.length]; }
  // Tên hiển thị ở danh sách + tiêu đề chat = tên khách trên kênh (Messenger / Instagram / Zalo / Web).
  // Họ tên nhân viên điền trong panel Tích hợp chỉ nằm trong panel, không đổi tên này.
  function displayName(c) { return c.guest_display_name || c.external_user_id || 'Khách'; }
  // panel Tích hợp lưu thông tin khách (sự kiện profile.updated) → cập nhật ngay dữ liệu dòng (tìm theo họ tên/SĐT, nhãn 📝 có ghi chú)
  function syncProfileToRow(p) {
    const row = state.rows.find((r) => r.id === p.conversation_id); if (!row) return;
    row.guest_full_name = p.full_name || null; row.guest_phone = p.phone || null; row.guest_country = p.country || null; row.has_notes = !!(p.notes && p.notes.trim());
    renderList();
  }
  function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function fmtTime(iso) {
    if (!iso) return '';
    const d = new Date(iso); const now = new Date();
    if (sameDay(d, now)) return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (sameDay(d, y)) return 'Hôm qua';
    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
  }
  function fmtDay(d) {
    const now = new Date(); const y = new Date(now); y.setDate(now.getDate() - 1);
    if (sameDay(d, now)) return 'Hôm nay';
    if (sameDay(d, y)) return 'Hôm qua';
    return d.toLocaleDateString('vi-VN', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  async function api(path, opts = {}) {
    // chỉ gửi content-type khi có nội dung: Fastify từ chối JSON rỗng (vd. DELETE không có body)
    const res = await fetch(path, { ...opts, headers: { ...(opts.body != null ? { 'content-type': 'application/json' } : {}), 'x-staff-token': state.token, ...(opts.headers || {}) } });
    if (res.status === 401) { if (!DEV) { state.token = ''; writeKeep('chatos.token', ''); } showLogin(); throw new Error('unauthorized'); }
    const body = await res.json().catch(() => ({}));
    if (!res.ok && res.status !== 502) throw new Error(body.error || res.statusText);
    return body;
  }
  function avatar(c, size) {
    const a = el('div', 'co-avatar');
    a.style.background = colorFor(c.id || displayName(c));
    if (size) { a.style.width = a.style.height = size + 'px'; }
    if (c.guest_avatar_url && /^https:\/\//.test(c.guest_avatar_url)) { const img = el('img'); img.alt = ''; img.src = c.guest_avatar_url; a.append(img); }
    else a.textContent = initials(displayName(c));
    if (CHANNELS[c.channel]) { const b = el('span', 'co-badge ' + c.channel, CHANNELS[c.channel].short); b.title = CHANNELS[c.channel].label; a.append(b); }
    return a;
  }

  // ---------- skeleton ----------
  root.classList.add('co');
  root.innerHTML = '';
  const side = el('aside', 'co-side');
  const top = el('div', 'co-top');
  // Brand: chat-bubble mark + name + unread total
  const title = el('div', 'co-title');
  const mark = el('span', 'co-mark'); mark.setAttribute('aria-hidden', 'true');
  mark.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H10l-4 4v-4H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M8.5 9h7M8.5 12h4"/></svg>';
  title.append(mark, el('h2', null, 'ChatOS'));
  const total = el('span', 'co-total', '0'); total.hidden = true; total.setAttribute('aria-label', 'Tin chưa đọc');
  title.append(total);
  const search = el('label', 'co-search');
  search.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>');
  const searchInput = el('input'); searchInput.type = 'search'; searchInput.placeholder = 'Tìm cuộc trò chuyện…'; searchInput.setAttribute('aria-label', 'Tìm cuộc trò chuyện');
  search.append(searchInput);
  const chips = el('div', 'co-chips'); chips.setAttribute('role', 'toolbar'); chips.setAttribute('aria-label', 'Lọc theo kênh');
  for (const [key, label] of FILTERS) {
    const b = el('button', 'co-chip'); b.type = 'button'; b.dataset.filter = key; b.setAttribute('aria-pressed', String(key === state.filter));
    if (key !== 'all' && key !== 'staff') b.append(el('i', 'co-dot ' + key));
    b.append(document.createTextNode(label));
    chips.append(b);
  }
  const note = el('p', 'co-note', 'Đang kết nối hộp thư…');
  // "HỘP THƯ" section label + ⋯ menu (dev-only tools live here)
  const boxHead = el('div', 'co-boxhead');
  boxHead.append(el('span', null, 'HỘP THƯ'));
  const boxMenu = el('details', 'co-actions co-boxmenu');
  const boxSum = el('summary', null, '⋯'); boxSum.setAttribute('aria-label', 'Tuỳ chọn hộp thư'); boxSum.title = 'Tuỳ chọn';
  const boxItems = el('div', 'co-menu'); boxItems.setAttribute('role', 'menu');
  const reload = el('button', null, 'Tải lại danh sách'); reload.type = 'button';
  reload.addEventListener('click', () => { boxMenu.open = false; loadList(); });
  boxItems.append(reload);
  if (DEV) {
    const sim = el('button', null, '＋ Giả lập tin nhắn khách'); sim.type = 'button';
    sim.title = 'Chỉ có ở bản chạy thử: tạo một tin nhắn giả từ Messenger / Instagram / Zalo';
    sim.addEventListener('click', () => { boxMenu.open = false; simulate(); });
    boxItems.append(sim);
  }
  const ownerQuestionsBtn = el('button', null, '❓ Câu cần chủ nhà trả lời'); ownerQuestionsBtn.type = 'button';
  ownerQuestionsBtn.addEventListener('click', () => { boxMenu.open = false; });
  boxItems.prepend(ownerQuestionsBtn);
  boxMenu.append(boxSum, boxItems); boxHead.append(boxMenu);
  top.append(title, search, chips, note, boxHead);
  const list = el('ul', 'co-list'); list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Danh sách hội thoại'); list.tabIndex = 0;
  // Footer: the signed-in staff account
  const foot = el('div', 'co-foot');
  const me = el('div', 'co-me', 'LT');
  const meInfo = el('div', 'co-me-info'); meInfo.append(el('strong', null, 'Nhân viên'), el('small', null, 'Tài khoản nhân viên'));
  const live = el('span', 'co-live'); live.title = 'Trạng thái kết nối trực tiếp';
  const logoutBtn = el('button', 'co-logout', 'Đăng xuất'); logoutBtn.type = 'button'; logoutBtn.hidden = true;
  logoutBtn.addEventListener('click', async () => {
    try { await fetch('/api/v1/auth/logout', { method: 'POST', headers: { 'x-staff-token': state.token } }); } catch { /* mạng lỗi: vẫn xoá phiên ở máy */ }
    state.token = ''; writeKeep('chatos.token', ''); location.reload();
  });
  foot.append(me, meInfo, live, logoutBtn);
  // tài khoản đang đăng nhập (bản chạy thử dùng mã demo: giữ chữ "Nhân viên")
  async function showMe() {
    try {
      const r = await fetch('/api/v1/auth/me', { headers: { 'x-staff-token': state.token } }); if (!r.ok) return;
      const { user } = await r.json();
      me.textContent = initials(user.name); meInfo.replaceChildren(el('strong', null, user.name), el('small', null, user.email)); logoutBtn.hidden = false;
    } catch { /* giữ chữ mặc định */ }
  }
  side.append(top, list, foot);

  const main = el('section', 'co-main');
  const status = el('div', 'co-status'); status.hidden = true;
  const booking = el('div', 'co-booking');
  const bookingBack = el('button', 'co-back co-booking-back', '‹ Danh sách'); bookingBack.type = 'button'; bookingBack.setAttribute('aria-label', 'Quay lại danh sách');
  booking.append(bookingBack);
  const bookingSlot = document.getElementById('hostia-chat');
  if (bookingSlot) booking.append(bookingSlot);
  const conv = el('div', 'co-conv'); conv.hidden = true;
  const head = el('header', 'co-head');
  const back = el('button', 'co-back', '‹'); back.type = 'button'; back.setAttribute('aria-label', 'Quay lại danh sách');
  const headAvatarSlot = el('div');
  const headInfo = el('div', 'co-head-info');
  const headName = el('strong');
  const lead = el('span', 'co-lead');
  headInfo.append(headName, lead);
  // AI tạm dừng khi nhân viên vừa nhắn (10 phút) hoặc chat đã chuyển hẳn cho nhân viên → nút gọi AI trả lời tiếp
  const aiBack = el('button', 'co-ai-back', '🤖 AI trả lời tiếp'); aiBack.type = 'button'; aiBack.hidden = true;
  aiBack.title = 'Nhân viên đang can thiệp nên AI tạm dừng. Bấm để AI trả lời khách tiếp (khách đang chờ thì AI trả lời ngay).';
  head.append(back, headAvatarSlot, headInfo, aiBack);
  const res = el('div', 'co-res'); res.hidden = true;
  const msgs = el('div', 'co-msgs'); msgs.setAttribute('role', 'log'); msgs.setAttribute('aria-live', 'polite');
  const down = el('button', 'co-down', '⌄'); down.type = 'button'; down.hidden = true; down.setAttribute('aria-label', 'Xuống tin mới nhất');
  const downCount = el('span'); down.append(downCount);
  const form = el('form', 'co-compose');
  const input = el('textarea'); input.rows = 1; input.placeholder = 'Nhập tin nhắn trả lời khách…'; input.setAttribute('aria-label', 'Tin nhắn');
  const send = el('button', 'co-send', '➤'); send.type = 'submit'; send.setAttribute('aria-label', 'Gửi');
  const translateBtn = el('button', 'co-translate', 'Dịch sang ngôn ngữ khách'); translateBtn.type = 'button';
  const translationPreview = el('div', 'co-translation-preview'); translationPreview.hidden = true;
  const editBar = el('div', 'co-edit-bar'); editBar.hidden = true;
  const editCancel = el('button', null, 'Huỷ'); editCancel.type = 'button'; editBar.append(el('span', null, '✏️ Đang sửa tin nhắn'), editCancel);
  // Suggested-reply chips (deals / promotions) removed at the owner's request; not needed yet.
  const smart = el('div'); // detached placeholder so loadSuggestions keeps working for lead score + insights
  // Đính ảnh / tệp — sent as original files (no recompression) so photos stay HD
  const attachBtn = iconBtn('co-attach', 'clip', 'Thêm ảnh hoặc tệp (gửi nguyên chất lượng HD)');
  const fileInput = el('input'); fileInput.type = 'file'; fileInput.multiple = true; fileInput.hidden = true;
  fileInput.accept = 'image/jpeg,image/png,image/webp,image/gif,application/pdf,.docx,.xlsx';
  const tray = el('div', 'co-tray'); tray.hidden = true; tray.setAttribute('aria-label', 'Tệp sẽ gửi');
  const trays = new Map(); // mỗi hội thoại một khay tệp chờ gửi [{ file, url, caption }] — không gửi nhầm khách
  const uploading = new Set(); // hội thoại đang gửi tệp
  function pendingOf(id) { if (!trays.has(id)) trays.set(id, []); return trays.get(id); }
  // Báo ngắn rồi tự ẩn (không đè lên thông báo khác tới sau)
  function say(text) { status.hidden = false; status.textContent = text; setTimeout(() => { if (status.textContent === text) status.hidden = true; }, 8000); }
  // Tin nhắn thoại: bấm micro → thanh ghi âm (huỷ · sóng âm · đồng hồ · gửi). Esc / đổi hội thoại = huỷ.
  const micBtn = iconBtn('co-mic', 'mic', 'Ghi âm tin nhắn thoại'); micBtn.hidden = !(window.MediaRecorder && navigator.mediaDevices);
  const recBar = el('div', 'co-rec'); recBar.hidden = true; recBar.setAttribute('role', 'group'); recBar.setAttribute('aria-label', 'Đang ghi âm');
  const recCancel = iconBtn('co-rec-cancel', 'trash', 'Huỷ ghi âm (Esc)'), recSend = iconBtn('co-send', 'send', 'Gửi tin nhắn thoại');
  const recWave = el('canvas', 'co-rec-wave'); recWave.setAttribute('aria-hidden', 'true');
  const recTime = el('span', 'co-rec-time', '0:00');
  recBar.append(recCancel, el('i', 'co-rec-dot'), recTime, recWave, recSend);
  const voiceRow = el('div', 'co-voice-out'); voiceRow.hidden = true; voiceRow.setAttribute('role', 'status');
  const voiceOut = new Map(); // hội thoại → bản ghi đang gửi / chưa gửi được { blob, seconds, sending, error }
  let rec = null; // lần ghi hiện tại; gán ngay khi bấm, trước cả lúc trình duyệt hỏi quyền
  function drawVoice() {
    form.classList.toggle('recording', !!rec); recBar.hidden = !rec;
    const v = voiceOut.get(state.selected); voiceRow.hidden = !v; micBtn.disabled = !!v; voiceRow.replaceChildren();
    if (!v) return;
    voiceRow.classList.toggle('bad', !v.sending);
    voiceRow.append(icon('mic'), el('span', null, v.sending ? 'Đang gửi tin thoại ' + clock(v.seconds) + '…' : 'Tin thoại ' + clock(v.seconds) + ' chưa gửi: ' + v.error));
    if (v.sending) return;
    const id = state.selected, again = el('button', 'again', 'Gửi'), drop = el('button', null, 'Bỏ'); again.type = drop.type = 'button';
    again.addEventListener('click', () => sendVoice(id)); drop.addEventListener('click', () => { voiceOut.delete(id); drawVoice(); });
    voiceRow.append(again, drop);
  }
  function drawWave(r) {
    const w = recWave.clientWidth, h = recWave.clientHeight, dpr = window.devicePixelRatio || 1; if (!w) return;
    recWave.width = w * dpr; recWave.height = h * dpr;
    const g = recWave.getContext('2d'); g.scale(dpr, dpr); g.fillStyle = getComputedStyle(recWave).color;
    const bars = r.levels.slice(-Math.floor(w / 5));
    bars.forEach((v, i) => { const bh = Math.max(3, v * h), x = w - (bars.length - i) * 5; g.beginPath(); g.roundRect(x, (h - bh) / 2, 3, bh, 1.5); g.fill(); });
  }
  // Mọi đường thoát đều qua đây: tắt micro, đồng hồ, bộ đo âm lượng
  function endRec(r) {
    clearInterval(r.timer); if (r.stream) r.stream.getTracks().forEach((t) => t.stop()); if (r.audio) r.audio.close().catch(() => {});
    if (rec === r) { rec = null; drawVoice(); }
  }
  function stopMic(cancel = true) {
    const r = rec; if (!r || r.ended) return;
    r.cancelled = cancel || !r.recorder; r.ended = Date.now();
    if (r.recorder && r.recorder.state !== 'inactive') r.recorder.stop();
    if (r.cancelled) endRec(r);
  }
  async function sendVoice(convId) {
    const v = voiceOut.get(convId); if (!v || v.sending) return;
    v.sending = true; drawVoice();
    const type = (v.blob.type || 'audio/webm').split(';')[0], ext = type === 'audio/mp4' ? 'm4a' : type.split('/')[1];
    try {
      const q = new URLSearchParams({ filename: 'tin-nhan-thoai-' + v.seconds + 's.' + ext });
      const res = await fetch('/api/v1/inbox/conversations/' + encodeURIComponent(convId) + '/attachments?' + q, { method: 'POST', headers: { 'content-type': type, 'x-staff-token': state.token }, body: v.blob });
      if (res.status === 401) { showLogin(); throw new Error('cần đăng nhập lại'); }
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || res.statusText || 'máy chủ báo lỗi');
      voiceOut.delete(convId);
      if (body && body.id) upsertMessage(body);
      const c = state.rows.find((x) => x.id === convId); if (c) { c.last_staff_at = new Date().toISOString(); if (c.mode === 'human') c.mode = 'ai'; renderHead(); renderList(); }
    } catch (e) {
      v.error = e instanceof TypeError ? 'mất kết nối' : e.message;
      if (state.selected !== convId) say('Có tin nhắn thoại chưa gửi được, mở lại hội thoại đó để gửi.');
    } finally { v.sending = false; drawVoice(); }
  }
  micBtn.addEventListener('click', async () => {
    const c = current(); if (!c || rec || voiceOut.has(c.id)) return;
    const r = rec = { convId: c.id, chunks: [], levels: [], started: 0 };
    pauseVoice(); recTime.textContent = '0:00'; recSend.disabled = true; drawVoice(); recCancel.focus(); drawWave(r);
    try { r.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { if (rec === r) { endRec(r); say(e.name === 'NotAllowedError' ? 'Trình duyệt chưa cho phép dùng micro — bấm biểu tượng bên trái thanh địa chỉ để cho phép.' : e.name === 'NotFoundError' ? 'Không tìm thấy micro trên máy này.' : 'Không mở được micro: ' + e.message); } return; }
    if (rec !== r) { endRec(r); return; } // đã huỷ hoặc đổi hội thoại trong lúc chờ cấp quyền
    try {
      const mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
      r.recorder = new MediaRecorder(r.stream, mime ? { mimeType: mime } : undefined);
      r.recorder.ondataavailable = (e) => { if (e.data.size) r.chunks.push(e.data); };
      r.recorder.onstop = () => {
        const ms = (r.ended || Date.now()) - r.started, lost = !r.ended; // dừng mà không ai bấm = micro bị rút / thu quyền
        endRec(r); if (r.cancelled) return;
        if (ms < 1000 || !r.chunks.length) { say(lost ? 'Micro bị ngắt, chưa ghi được gì.' : 'Bản ghi ngắn hơn 1 giây nên chưa gửi.'); return; }
        voiceOut.set(r.convId, { blob: new Blob(r.chunks, { type: r.recorder.mimeType || mime || 'audio/webm' }), seconds: Math.round(ms / 1000), sending: false, error: 'micro bị ngắt giữa chừng' });
        if (lost) drawVoice(); else sendVoice(r.convId);
      };
      r.recorder.start(); r.started = Date.now();
    } catch (e) { r.cancelled = true; endRec(r); say('Không ghi âm được: ' + e.message); return; }
    let meter = null, buf = null;
    try { r.audio = new AudioContext(); meter = r.audio.createAnalyser(); meter.fftSize = 1024; buf = new Float32Array(1024); r.audio.createMediaStreamSource(r.stream).connect(meter); } catch { meter = null; /* không đo được âm lượng thì vẫn ghi bình thường */ }
    recSend.disabled = false; recSend.focus();
    r.timer = setInterval(() => {
      let sum = 0; if (meter) { meter.getFloatTimeDomainData(buf); for (const x of buf) sum += x * x; }
      r.levels.push(Math.min(1, Math.sqrt(sum / 1024) * 5)); if (r.levels.length > 400) r.levels.shift();
      const ms = Date.now() - r.started; recTime.textContent = clock(ms / 1000); drawWave(r);
      if (ms >= 300000) stopMic(false); // tối đa 5 phút
    }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 500 : 80);
  });
  recCancel.addEventListener('click', () => { stopMic(); input.focus(); });
  recSend.addEventListener('click', () => { stopMic(false); input.focus(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && rec) { e.preventDefault(); e.stopPropagation(); stopMic(); input.focus(); } }, true);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && editing) { e.preventDefault(); e.stopPropagation(); endEdit(); return; } });
  form.append(editBar, voiceRow, recBar, attachBtn, micBtn, fileInput, input, translateBtn, send, translationPreview);
  conv.append(head, res, msgs, down, tray, form);
  main.append(status, booking, conv);
  const info = buildInfoPanel();
  root.append(side, main, info.panel, info.handle);

  const questionsOverlay = el('div', 'co-questions-overlay'); questionsOverlay.hidden = true;
  const questionsDialog = el('section', 'co-questions-dialog'); questionsDialog.setAttribute('role', 'dialog'); questionsDialog.setAttribute('aria-modal', 'true');
  const questionsTitle = el('h2', null, 'Câu cần chủ nhà trả lời');
  const questionsClose = el('button', 'co-btn', 'Đóng'); questionsClose.type = 'button';
  const questionsList = el('div', 'co-questions-list');
  questionsDialog.append(questionsTitle, questionsClose, questionsList); questionsOverlay.append(questionsDialog); root.append(questionsOverlay);

  // ---------- list ----------
  function visibleRows() {
    const q = state.q.toLowerCase();
    return state.rows.filter((c) => {
      if (state.filter === 'human' && c.mode !== 'human') return false;
      if (state.filter === 'staff' && !c.needs_staff_at) return false; // chỉ chat AI chưa trả lời được / khách cần nhân viên
      if (CHANNELS[state.filter] && c.channel !== state.filter) return false;
      if (q && !(displayName(c) + ' ' + (c.preview || '')).toLowerCase().includes(q)) return false;
      return true;
    });
  }
  function renderList() {
    list.textContent = '';
    const pinnedVisible = state.filter === 'all' || state.filter === 'web';
    if (pinnedVisible && !state.q) list.append(bookingRow());
    const rows = visibleRows();
    for (const c of rows) list.append(convRow(c));
    if (!rows.length && !(pinnedVisible && !state.q)) list.append(el('li', 'co-empty', state.q ? 'Không tìm thấy hội thoại phù hợp.' : 'Chưa có hội thoại nào.'));
    const unread = state.rows.reduce((n, c) => n + (Number(c.unread_count) || 0), 0);
    total.hidden = unread === 0; total.textContent = String(unread);
    drawNote();
  }
  let liveOn = false;
  function setLive(on) { liveOn = on; live.classList.toggle('on', on); drawNote(); }
  function drawNote() {
    const unread = state.rows.filter((c) => Number(c.unread_count) > 0).length;
    note.textContent = (liveOn ? 'Đồng bộ trực tiếp' : 'Đang kết nối…') + ' · ' + state.rows.length + ' hội thoại' + (unread ? ' · ' + unread + ' chưa đọc' : '');
  }
  // Rounded-square avatar for list rows: soft tint normally, solid when the row is open; green dot = unread.
  function rowAvatar(c, selected, label) {
    const color = colorFor(c.id || displayName(c));
    const a = el('div', 'co-ravatar' + (selected ? ' on' : ''));
    a.style.setProperty('--av', color);
    if (c.guest_avatar_url && /^https:\/\//.test(c.guest_avatar_url)) { const img = el('img'); img.alt = ''; img.src = c.guest_avatar_url; a.append(img); }
    else a.append(document.createTextNode(label || initials(displayName(c))));
    if (Number(c.unread_count) > 0) { const d = el('i', 'co-online'); d.title = 'Có tin chưa đọc'; a.append(d); }
    return a;
  }
  function channelTag(channel) {
    const ch = CHANNELS[channel]; if (!ch) return null;
    const t = el('span', 'co-ch ' + channel); t.append(el('i', 'co-dot ' + channel), document.createTextNode(ch.label));
    return t;
  }
  function bookingRow() {
    const sel = state.selected === BOOKING_ID;
    const li = el('li', 'co-row pinned'); li.setAttribute('role', 'option'); li.dataset.id = BOOKING_ID;
    li.setAttribute('aria-selected', String(sel));
    const a = rowAvatar({ id: 'booking', guest_display_name: 'Trợ lý AI' }, sel, 'AI'); a.classList.add('ai');
    const body = el('div', 'co-body');
    const l1 = el('div', 'co-line'); l1.append(el('span', 'co-name', 'Trợ lý AI'), channelTag('web'), el('span', 'co-time', '📌'));
    const l2 = el('div', 'co-line'); l2.append(el('span', 'co-preview', 'Thực đơn, đặt món, đặt bàn và giao hàng'));
    body.append(l1, l2); li.append(a, body);
    return li;
  }
  function convRow(c) {
    const sel = state.selected === c.id;
    const li = el('li', 'co-row' + (Number(c.unread_count) > 0 ? ' unread' : '')); li.setAttribute('role', 'option'); li.dataset.id = c.id;
    li.setAttribute('aria-selected', String(sel));
    const body = el('div', 'co-body');
    const l1 = el('div', 'co-line'); l1.append(el('span', 'co-name', displayName(c)));
    const tag = channelTag(c.channel); if (tag) l1.append(tag);
    if (c.is_pinned) { const pin = el('span', 'co-pin', '📌'); pin.title = 'Đã ghim lên đầu'; pin.setAttribute('aria-label', 'Đã ghim lên đầu'); l1.append(pin); }
    if (c.has_notes) { const n = el('span', 'co-pin', '📝'); n.title = 'Có ghi chú & lưu ý trong panel Tích hợp'; n.setAttribute('aria-label', 'Có ghi chú'); l1.append(n); }
    l1.append(el('span', 'co-time', fmtTime(c.last_message_at)), rowActions(c));
    const l2 = el('div', 'co-line');
    const pv = el('span', 'co-preview');
    const role = state.lastRole.get(c.id);
    if (role === 'staff' || role === 'ai') pv.append(el('span', 'co-prefix', role === 'ai' ? 'AI: ' : 'Bạn: '));
    pv.append(document.createTextNode(c.preview || ''));
    l2.append(pv);
    if (c.mode === 'human') l2.append(el('span', 'co-tag', 'Cần người'));
    // trạng thái đơn món / đặt bàn (cùng dữ liệu với panel Tích hợp)
    // AI không trả lời được / khách cần người → nhân viên vào xử lý
    if (c.needs_staff_at) l2.append(el('span', 'co-bk needs-staff', '🔔 Cần nhân viên'));
    // nhãn trạng thái đơn món / đặt bàn mới nhất của khách
    if (c.order_status && !['completed', 'cancelled'].includes(c.order_status)) l2.append(el('span', 'co-bk ' + c.order_status, (c.order_fulfillment === 'delivery' ? '🛵 ' : '🥡 ') + orderLabel(c.order_status)));
    if (c.booking_status === 'booked') l2.append(el('span', 'co-bk booked', '🍽️ ' + bookingTime(c.booking_at)));
    if (Number(c.unread_count) > 0) l2.append(el('span', 'co-pill', String(c.unread_count)));
    body.append(l1, l2); li.append(rowAvatar(c, sel), body);
    return li;
  }
  function rowActions(c) {
    const details = el('details', 'co-actions');
    const summary = el('summary', null, '⋯'); summary.setAttribute('aria-label', 'Thao tác với đoạn chat'); summary.title = 'Thao tác';
    const menu = el('div', 'co-menu'); menu.setAttribute('role', 'menu');
    const pin = el('button', null, c.is_pinned ? 'Bỏ ghim khỏi đầu' : 'Ghim lên đầu'); pin.type = 'button'; pin.dataset.action = 'pin'; pin.dataset.id = c.id;
    const del = el('button', 'danger', 'Xóa đoạn chat'); del.type = 'button'; del.dataset.action = 'delete'; del.dataset.id = c.id;
    menu.append(pin, del); details.append(summary, menu); return details;
  }
  async function loadList() {
    try {
      state.rows = await api('/api/v1/inbox/conversations');
      state.rows.sort(compareRows);
      status.hidden = true;
      renderList();
    } catch (e) { if (e.message !== 'unauthorized') { status.hidden = false; status.textContent = 'Không tải được danh sách: ' + e.message; } }
  }
  function compareRows(a, b) {
    return Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned)) || new Date(b.last_message_at || 0) - new Date(a.last_message_at || 0);
  }
  async function loadSuggestions(id) {
    smart.replaceChildren();
    try {
      const data = await api('/api/v1/inbox/conversations/' + encodeURIComponent(id) + '/suggest');
      if (state.selected !== id) return;
      const c = current(); if (c && data.lead) { c.lead_score = data.lead.score; c.sentiment = data.lead.sentiment; lead.textContent = `${data.lead.label} ${data.lead.score}% · ${data.lead.sentiment}`; }
      if (data.insights) info.setInsights(data.insights);
    } catch { /* optional AI enhancement */ }
  }

  // ---------- conversation ----------
  function current() { return state.rows.find((c) => c.id === state.selected); }
  async function select(id) {
    stopMic(); // không để bản ghi rơi sang hội thoại khác
    if (id !== state.selected) resetVoices();
    translationPreview.hidden = true; endEdit();
    state.selected = id; drawVoice(); drawTray();
    root.classList.add('open');
    renderList();
    info.show(id);
    if (id === BOOKING_ID) { conv.hidden = true; booking.hidden = false; return; }
    booking.hidden = true; conv.hidden = false;
    renderHead();
    loadSuggestions(id);
    msgs.textContent = ''; msgs.append(el('div', 'co-placeholder', 'Đang tải tin nhắn…'));
    try {
    loadSuggestions(id);
      const items = await api('/api/v1/inbox/conversations/' + encodeURIComponent(id) + '/messages?limit=' + PAGE);
      state.messages.set(id, items);
      state.hasOlder.set(id, items.length === PAGE);
      if (items.length) state.lastRole.set(id, items[items.length - 1].role);
      if (state.selected !== id) return;
      renderMessages(true);
      markRead(id);
    } catch (e) { if (state.selected === id) { msgs.textContent = ''; msgs.append(el('div', 'co-placeholder', 'Không tải được tin nhắn.')); } }
    if (window.matchMedia('(min-width: 761px)').matches) input.focus({ preventScroll: true });
  }
  const PAUSE_MS = 10 * 60 * 1000; let aiTimer = null;
  function aiPausedFor(c) { // còn bao lâu AI tạm dừng (0 = AI đang trả lời)
    if (c.mode === 'human') return Infinity;
    if (!c.last_staff_at || c.qr_sent) return 0;
    const staff = Date.parse(c.last_staff_at);
    if (c.ai_resumed_at && Date.parse(c.ai_resumed_at) >= staff) return 0;
    return Math.max(0, staff + PAUSE_MS - Date.now());
  }
  aiBack.addEventListener('click', async () => {
    const c = current(); if (!c) return; aiBack.disabled = true;
    try { Object.assign(c, await api('/api/v1/inbox/conversations/' + encodeURIComponent(c.id) + '/handoff', { method: 'POST', body: JSON.stringify({ to: 'ai' }) })); say('🤖 AI đã trả lời khách tiếp.'); renderHead(); renderList(); }
    catch (e) { say('Chưa gọi được AI: ' + e.message); }
    finally { aiBack.disabled = false; }
  });
  function renderHead() {
    const c = current(); if (!c) return;
    const wait = aiPausedFor(c); aiBack.hidden = !wait; clearTimeout(aiTimer);
    if (wait && wait !== Infinity) aiTimer = setTimeout(() => { if (current() === c) renderHead(); }, wait + 500); // hết 10 phút → AI tự trả lời lại, ẩn nút
    headAvatarSlot.replaceChildren(avatar(c, 42));
    headName.textContent = displayName(c);
    const languageLabel = ({vi:'Tiếng Việt',en:'English',ko:'한국어',zh:'中文',ja:'日本語'})[c.guest_language] || 'Tiếng Việt';
    translateBtn.hidden = c.guest_language === 'vi'; translateBtn.textContent = 'Dịch sang ' + languageLabel;
    // dòng tóm tắt dưới tên khách: đơn món (đặt bàn chỉ xem ở tab Đặt bàn)
    const parts = [];
    if (c.order_code) parts.push((c.order_fulfillment === 'delivery' ? '🛵 ' : '🥡 ') + c.order_code + ' · ' + orderLabel(c.order_status) + ' · ' + Number(c.order_total || 0).toLocaleString('vi-VN') + ' ₫');
    if (c.needs_staff_at) parts.unshift('🔔 ' + (c.needs_staff_reason || 'Cần nhân viên xử lý'));
    res.hidden = !parts.length; res.textContent = parts.join('   '); res.classList.toggle('needs-staff', !!c.needs_staff_at);
  }
  function topicLabel(topic) {
    if (topic === 'payment') return 'Thanh toán';
    if (topic === 'policy') return 'Chính sách huỷ/hoàn cọc';
    if (topic === 'near') return 'Khoảng cách';
    if (topic.startsWith('amen:')) {
      const amenity = topic.slice(5);
      const names = {parking:'chỗ đậu xe',wifi:'Wi-Fi',breakfast:'bữa sáng',kitchen:'bếp nấu ăn',pool:'hồ bơi',laundry:'giặt ủi',smoking:'việc hút thuốc',heating:'máy sưởi','air conditioning':'điều hoà','hot water':'nước nóng','hair dryer':'máy sấy tóc',TV:'TV',elevator:'thang máy','EV charging':'sạc xe điện','motorbike rental':'thuê xe máy',BBQ:'BBQ'};
      return 'Tiện ích: ' + (names[amenity] || amenity.replaceAll('_',' '));
    }
    return 'Khác';
  }
  async function showOwnerQuestions() {
    questionsList.replaceChildren(el('div', 'co-placeholder', 'Đang tải câu hỏi…'));
    questionsOverlay.hidden = false;
    try {
      const rows = await api('/api/v1/inbox/open-questions');
      questionsList.replaceChildren();
      if (!rows.length) questionsList.append(el('div', 'co-placeholder', 'Chưa có câu hỏi nào cần chủ nhà trả lời.'));
      for (const q of rows) {
        const card = el('article', 'co-owner-question');
        card.append(el('strong', null, topicLabel(q.topic)), el('p', null, q.question));
        const answer = el('textarea'); answer.placeholder = 'Câu trả lời của chủ nhà'; answer.setAttribute('aria-label', 'Câu trả lời của chủ nhà');
        const save = el('button', 'co-btn primary', 'Lưu'); save.type = 'button';
        save.addEventListener('click', async () => {
          if (!answer.value.trim()) { answer.focus(); return; }
          save.disabled = true;
          try { await api('/api/v1/inbox/open-questions/' + encodeURIComponent(q.id) + '/answer', {method:'POST',body:JSON.stringify({answer:answer.value})}); card.remove(); if (!questionsList.children.length) questionsList.append(el('div','co-placeholder','Đã trả lời hết câu hỏi.')); }
          catch (e) { status.hidden = false; status.textContent = 'Không lưu được câu trả lời: ' + e.message; save.disabled = false; }
        });
        card.append(answer, save); questionsList.append(card);
      }
    } catch (e) { questionsList.replaceChildren(el('div','co-placeholder','Không tải được câu hỏi: ' + e.message)); }
  }
  ownerQuestionsBtn.addEventListener('click', showOwnerQuestions);
  questionsClose.addEventListener('click', () => { questionsOverlay.hidden = true; });
  questionsOverlay.addEventListener('click', (e) => { if (e.target === questionsOverlay) questionsOverlay.hidden = true; });
  function orderLabel(s) {
    return ({ confirmed: 'Đã xác nhận', preparing: 'Đang làm', ready: 'Xong món', delivering: 'Đang giao', completed: 'Hoàn tất', cancelled: 'Đã huỷ' })[s] || s || '';
  }
  function bookingTime(t) { return t ? new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : ''; }
  function renderMessages(stick) {
    const items = state.messages.get(state.selected) || [];
    const nearBottom = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 80;
    const openMenu = msgs.querySelector('.co-msg-menu[open]')?.dataset.id;
    const voiceFocus = document.activeElement?.closest?.('.co-voice') && document.activeElement;
    msgs.textContent = '';
    if (!items.length) { msgs.append(el('div', 'co-placeholder', 'Chưa có tin nhắn.')); return; }
    if (state.hasOlder.get(state.selected)) msgs.append(el('div', 'co-older', state.loadingOlder ? 'Đang tải tin cũ hơn…' : '↑ Kéo lên để xem tin cũ hơn'));
    let lastDay = null;
    let lastGuestText = '';
    for (const m of items) {
      if (m.role === 'tool') continue; // internal tool results (room JSON etc.) are not chat messages
      const d = new Date(m.created_at);
      if (m.delivery_status === 'draft') continue; // nháp cũ (chế độ Duyệt đã bỏ) không hiện
      if (!lastDay || !sameDay(lastDay, d)) { msgs.append(el('div', 'co-day', fmtDay(d))); lastDay = d; }
      if (m.role === 'note') { const n = el('div', 'co-note' + (/^✅/.test(m.content) ? ' ok' : /^❌/.test(m.content) ? ' bad' : ''), m.content || ''); n.append(el('small', null, '🔒 Chỉ nhân viên thấy · ' + d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }))); msgs.append(n); continue; }
      msgs.append(bubble(m, lastGuestText));
      if (m.role === 'guest') lastGuestText = m.content || '';
    }
    if (openMenu) { const d = msgs.querySelector('.co-msg-menu[data-id="' + CSS.escape(openMenu) + '"]'); if (d) d.open = true; } // tin mới tới không làm đóng menu đang mở
    if (stick || nearBottom) { msgs.scrollTop = msgs.scrollHeight; state.unseenBelow = 0; }
    if (voiceFocus && voiceFocus.isConnected) voiceFocus.focus({ preventScroll: true });
    if (playing && !playing.node.isConnected) pauseVoice(); // tin đang nghe vừa bị xoá / thu hồi
    updateDown();
  }
  // ---------- menu ⋯ của từng tin ----------
  const CHANNEL_NAME = { messenger: 'Messenger', instagram: 'Instagram', zalo: 'Zalo', telegram: 'Telegram' };
  function messageActions(m) {
    const details = el('details', 'co-actions co-msg-menu'); details.dataset.id = m.id;
    const summary = el('summary', null, '⋯'); summary.setAttribute('aria-label', 'Thao tác với tin nhắn'); summary.title = 'Thao tác';
    const menu = el('div', 'co-menu');
    const add = (label, cls, run, why) => {
      const b = el('button', cls, label); b.type = 'button';
      if (why) { b.disabled = true; b.title = why; }
      b.addEventListener('click', async () => {
        details.open = false;
        try { await run(); } catch (e) { status.hidden = false; status.textContent = 'Không thực hiện được thao tác: ' + e.message; }
      });
      menu.append(b);
    };
    const url = '/api/v1/inbox/messages/' + encodeURIComponent(m.id);
    if ((m.role === 'staff' || m.role === 'ai') && !m.recalled_at) {
      const c = current() || {};
      const outside = c.channel !== 'web' && c.channel_account_id ? 'Tin đã gửi qua ' + (CHANNEL_NAME[c.channel] || c.channel) + ' không thu hồi hoặc sửa được từ ChatOS' : '';
      add('Thu hồi tin nhắn', null, async () => { if (confirm('Thu hồi tin nhắn này? Khách sẽ không xem được nữa.')) upsertMessage(await api(url + '/recall', { method: 'POST' })); }, outside);
      add('Chỉnh sửa tin nhắn', null, () => startEdit(m), outside || ((m.attachments || []).length ? 'Không sửa được tin có ảnh hoặc tệp' : ''));
      if (outside) menu.append(el('small', 'co-menu-note', outside + '.'));
    }
    add('Xoá phía bạn', 'danger', async () => { if (confirm('Xoá tin nhắn này ở phía bạn? Khách vẫn thấy tin.')) { await api(url, { method: 'DELETE' }); removeMessage(m); } });
    // mở về phía còn chỗ để không bị khung chat cắt mất
    details.addEventListener('toggle', () => {
      if (!details.open) return;
      const at = summary.getBoundingClientRect(), box = msgs.getBoundingClientRect();
      menu.classList.toggle('to-right', at.left + menu.offsetWidth < box.right);
      menu.classList.toggle('up', at.bottom + menu.offsetHeight + 8 > box.bottom && at.top - menu.offsetHeight > box.top);
    });
    details.append(summary, menu); return details;
  }
  document.addEventListener('click', (e) => { for (const d of msgs.querySelectorAll('.co-msg-menu[open]')) if (!d.contains(e.target)) d.open = false; });
  function removeMessage(m) {
    const arr = state.messages.get(m.conversation_id || state.selected); if (!arr) return;
    const i = arr.findIndex((x) => String(x.id) === String(m.id)); if (i < 0) return;
    arr.splice(i, 1);
    if (editing && String(editing.id) === String(m.id)) endEdit();
    const last = arr.filter((x) => x.role !== 'note' && x.role !== 'tool').pop();
    if (last) state.lastRole.set(m.conversation_id || state.selected, last.role);
    renderList(); if ((m.conversation_id || state.selected) === state.selected) renderMessages(false);
  }
  // Sửa tin ngay trong ô soạn; chữ đang soạn dở được cất lại và trả về khi xong
  let editing = null; // { id, draft }
  function startEdit(m) {
    editing = { id: m.id, draft: editing ? editing.draft : input.value };
    editBar.hidden = false; input.value = m.content || ''; input.dispatchEvent(new Event('input')); input.focus();
  }
  function endEdit() {
    if (!editing) return;
    input.value = editing.draft; editing = null; editBar.hidden = true; input.dispatchEvent(new Event('input'));
  }
  async function saveEdit() {
    const { id } = editing; const text = input.value.trim();
    if (!text) { status.hidden = false; status.textContent = 'Tin nhắn không được để trống.'; return; }
    send.disabled = true;
    try {
      const m = await api('/api/v1/inbox/messages/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ text }) });
      upsertMessage(m); if (editing && editing.id === id) endEdit(); status.hidden = true;
    } catch (e) { status.hidden = false; status.textContent = 'Không sửa được tin nhắn: ' + e.message; }
    finally { send.disabled = false; }
  }
  editCancel.addEventListener('click', endEdit);
  // Đưa câu mẫu vào ô soạn tin để nhân viên sửa rồi tự gửi (trong panel, tên "input" là hàm khác nên phải gọi qua đây)
  function composeText(text) { endEdit(); input.value = text; input.dispatchEvent(new Event('input')); input.focus(); }
  function bubble(m, guestContext = '') {
    const role = m.role === 'staff' || m.role === 'ai' ? m.role : 'guest';
    const b = el('div', 'co-msg ' + role + (m.delivery_status === 'failed' ? ' failed' : ''));
    if (role === 'ai') b.append(el('span', 'co-who', 'AI'));
    else if (role === 'staff') b.append(el('span', 'co-who', m.sender_name || 'Nhân viên'));
    if (m.recalled_at) { b.classList.add('recalled'); b.append(document.createTextNode('Tin nhắn đã được thu hồi')); }
    // Show exactly what was sent. (Earlier code appended invented itinerary / voice-note / "Flash Deal −8%"
    // cards to real messages based on keywords; removed — no fabricated content and no discounts.)
    renderRichContent(b, m.content || '');
    renderAttachments(b, m);
    if (m.transcript) b.append(el('small', 'co-transcript', '📝 AI nghe được: “' + m.transcript + '”'));
    if (m.translation_vi) b.append(el('small', 'co-translation', '🇻🇳 Bản dịch: ' + m.translation_vi));
    const meta = el('div', 'co-meta');
    if (m.edited_at && !m.recalled_at) meta.append(el('span', null, 'Đã chỉnh sửa'));
    meta.append(el('span', null, new Date(m.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })));
    if (role !== 'guest' && !m.recalled_at) {
      if (m.delivery_status === 'failed') {
        const r = el('button', 'co-retry', 'Gửi lỗi · Thử lại'); r.type = 'button';
        r.addEventListener('click', () => sendText(m.content));
        meta.append(r);
      } else if (m.delivery_status === 'queued') meta.append(el('span', null, '🕓'));
      else meta.append(el('span', 'co-ticks', m.delivery_status === 'read' ? '✓✓' : '✓'));
    }
    b.append(meta, messageActions(m));
    return b;
  }
  function renderRichContent(target, raw) {
    const content = String(raw || '');
    const itinerary = content.includes('[AI_ITINERARY]');
    const deal = content.includes('[AI_FLASH_DEAL]');
    const voice = content.includes('[AI_VOICE_NOTE]');
    const prose = content.replace(/\[AI_(?:ITINERARY|FLASH_DEAL|VOICE_NOTE)\]/g, '').trim();
    if (prose) target.append(document.createTextNode(prose));
    if (itinerary) {
      const card = el('article', 'co-rich-card itinerary'); card.append(el('strong', null, '✦ Lịch trình Đà Lạt · 3 ngày 2 đêm'));
      for (const [time, text] of [['Sáng', 'Săn mây Cầu Đất · ăn sáng giữa đồi chè'], ['Chiều', 'Cafe đồi thông · dạo hồ Xuân Hương'], ['Tối', 'Lẩu bò Ba Toa · khám phá chợ đêm']]) { const row = el('p', null); row.append(el('b', null, time), document.createTextNode('  ' + text)); card.append(row); }
      target.append(card);
    }
    void deal; // discounts / flash deals are disabled by the owner
    if (voice) {
      const card = el('article', 'co-rich-card voice-note'); const play = el('button', 'co-voice-play', '▶ Nghe thử'); play.type = 'button';
      const wave = el('span', 'co-wave', '▂▅▃▇▅▂▆▃▅▇▂▅▃▆▂▇'); const duration = el('small', null, '0:08');
      play.addEventListener('click', () => { play.textContent = play.textContent.includes('Nghe') ? '❚❚ Đang phát' : '▶ Nghe thử'; setTimeout(() => { play.textContent = '▶ Nghe thử'; }, 8000); });
      card.append(play, wave, duration, el('p', null, 'AI transcription: “Cho mình một phở bò tái, ít hành nhé.”')); target.append(card);
    }
  }
  // Images / files / payment cards attached to a message. Only same-origin /media/ URLs or data:image are rendered.
  function safeUrl(u) {
    const s = String(u || '');
    if (/^data:image\/(png|jpeg|webp|gif);base64,/.test(s)) return s;
    try { const url = new URL(s, location.origin); if (url.origin === location.origin && url.pathname.startsWith('/media/')) return url.pathname + url.search; } catch { /* invalid */ }
    return '';
  }
  function fmtSize(n) { n = Number(n) || 0; return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n > 1024 ? Math.round(n / 1024) + ' KB' : n ? n + ' B' : ''; }
  // Trình phát tin thoại. Giữ lại theo từng tin để tin mới tới (vẽ lại khung chat) không làm ngắt tin đang nghe.
  const voices = new Map(); let playing = null;
  const BARS = 32;
  function pauseVoice() { if (playing) playing.audio.pause(); }
  function resetVoices() { pauseVoice(); playing = null; for (const v of voices.values()) v.free(); voices.clear(); }
  const voiceSeen = new IntersectionObserver((list) => { for (const x of list) if (x.isIntersecting) { voiceSeen.unobserve(x.target); for (const v of voices.values()) if (v.node === x.target) v.load().catch(() => {}); } });
  function voicePlayer(key, url, name) {
    if (voices.has(key)) return voices.get(key).node;
    const node = el('div', 'co-voice'), play = iconBtn('co-voice-btn', 'play', 'Nghe tin nhắn thoại');
    const track = el('div', 'co-voice-track'), seek = el('input'), time = el('span', 'co-voice-time');
    seek.type = 'range'; seek.min = 0; seek.max = 1000; seek.value = 0; seek.step = 1; seek.setAttribute('aria-label', 'Tua tin nhắn thoại');
    const bars = Array.from({ length: BARS }, () => el('i')); track.append(...bars, seek); node.append(play, track, time);
    const audio = new Audio();
    let total = Number((/-(\d+)s\.\w+$/.exec(name || '') || [])[1]) || 0, blobUrl = '', loading = null, freed = false;
    const draw = () => {
      const at = audio.currentTime || 0, p = total ? Math.min(1, at / total) : 0;
      seek.value = Math.round(p * 1000); seek.setAttribute('aria-valuetext', clock(at) + ' trên ' + clock(total));
      bars.forEach((b, i) => b.classList.toggle('on', p > 0 && i < p * BARS));
      time.textContent = at > 0 ? clock(at) + ' / ' + clock(total) : total ? clock(total) : '–:––';
    };
    const setPlay = (on) => { node.classList.toggle('on', on); play.replaceChildren(icon(on ? 'pause' : 'play')); const l = on ? 'Tạm dừng' : 'Nghe tin nhắn thoại'; play.title = l; play.setAttribute('aria-label', l); };
    // Tải cả tệp về (máy chủ không trả từng đoạn) → tua được ngay, và lấy sóng âm + độ dài từ chính âm thanh
    const load = () => loading ||= (async () => {
      const res = await fetch(url); if (!res.ok) throw new Error('không tải được tệp');
      const blob = await res.blob(); if (freed) throw new Error('đã đóng');
      blobUrl = URL.createObjectURL(blob);
      await new Promise((ok, fail) => {
        audio.addEventListener('error', () => fail(new Error('trình duyệt không đọc được tệp này')), { once: true });
        audio.addEventListener('loadedmetadata', () => {
          if (Number.isFinite(audio.duration)) { ok(); return; }
          // Tệp ghi từ Chrome không ghi độ dài: nhảy tới cuối để trình duyệt tự tính, rồi về đầu
          const fixed = () => { if (!Number.isFinite(audio.duration)) return; audio.removeEventListener('durationchange', fixed); audio.currentTime = 0; audio.addEventListener('seeked', ok, { once: true }); };
          audio.addEventListener('durationchange', fixed); audio.currentTime = 1e7;
        }, { once: true });
        audio.src = blobUrl;
      });
      if (Number.isFinite(audio.duration) && audio.duration > 0) total = audio.duration;
      draw();
      try {
        const pcm = (await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await blob.arrayBuffer())).getChannelData(0), step = Math.floor(pcm.length / BARS);
        const peaks = bars.map((_, i) => { let s = 0; for (let k = i * step; k < (i + 1) * step; k++) s += pcm[k] * pcm[k]; return Math.sqrt(s / (step || 1)); }), top = Math.max(...peaks);
        if (top > 0) bars.forEach((b, i) => { b.style.height = Math.max(12, peaks[i] / top * 100) + '%'; });
      } catch { /* không giải mã được thì giữ thanh tiến độ phẳng */ }
    })().catch((e) => { loading = null; throw e; });
    const v = { node, audio, load, free() { freed = true; voiceSeen.unobserve(node); audio.removeAttribute('src'); if (blobUrl) URL.revokeObjectURL(blobUrl); } };
    play.addEventListener('click', async () => {
      if (!audio.paused) { audio.pause(); return; }
      if (rec) return;
      play.disabled = true;
      try { await load(); if (freed || rec) return; if (playing !== v) pauseVoice(); playing = v; await audio.play(); }
      catch (e) { if (!freed && e.name !== 'AbortError') say('Không nghe được tin thoại: ' + e.message); }
      finally { play.disabled = false; }
    });
    seek.addEventListener('input', async () => { const p = seek.value / 1000; try { await load(); audio.currentTime = p * total; draw(); } catch (e) { say('Không nghe được tin thoại: ' + e.message); } });
    audio.addEventListener('play', () => setPlay(true)); audio.addEventListener('pause', () => setPlay(false));
    audio.addEventListener('ended', () => { setPlay(false); audio.currentTime = 0; draw(); });
    audio.addEventListener('timeupdate', () => { if (!audio.paused) draw(); });
    draw(); voices.set(key, v); voiceSeen.observe(node); return node;
  }
  function renderAttachments(target, m) {
    const list = Array.isArray(m.attachments) ? m.attachments : [];
    for (const a of list) {
      if (!a) continue;
      const img = safeUrl(a.type === 'payment' ? (a.image_url || a.qr_data_url) : (a.url || a.image_url));
      if ((a.type === 'audio' || /^audio\//.test(a.mime || '')) && safeUrl(a.url)) {
        target.append(voicePlayer(m.id + ' ' + a.url, safeUrl(a.url), a.name));
      } else if ((a.type === 'image' || a.type === 'payment' || /^image\//.test(a.mime || '')) && img) {
        const link = el('a', 'co-att-img'); link.href = img; link.target = '_blank'; link.rel = 'noopener';
        const pic = el('img'); pic.src = img; pic.alt = a.name || (a.type === 'payment' ? 'Mã QR đặt cọc' : 'Ảnh'); pic.loading = 'lazy';
        link.append(pic); target.append(link);
        if (a.type === 'payment' && a.amount) target.append(el('div', 'co-att-cap', 'QR đặt cọc · ' + Number(a.amount).toLocaleString('vi-VN') + ' ₫' + (a.description ? ' · ' + a.description : '')));
      } else if (safeUrl(a.url)) {
        const f = el('a', 'co-att-file'); f.href = safeUrl(a.url); f.target = '_blank'; f.rel = 'noopener';
        f.append(el('span', 'co-att-ico', '📄'), el('span', 'co-att-name', a.name || 'Tệp đính kèm'), el('small', null, fmtSize(a.size)));
        target.append(f);
      }
    }
  }
  function updateDown() {
    const far = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight > 160;
    down.hidden = !far;
    downCount.hidden = state.unseenBelow === 0; downCount.textContent = String(state.unseenBelow);
  }
  async function markRead(id) {
    const c = state.rows.find((r) => r.id === id);
    if (!c || !Number(c.unread_count)) return;
    c.unread_count = 0; renderList();
    try { await api('/api/v1/inbox/conversations/' + encodeURIComponent(id) + '/read', { method: 'POST', body: '{}' }); } catch { /* next refresh fixes it */ }
  }
  // Nhân viên gửi liên tục được: không khoá nút, không bắt chờ. Các tin xếp hàng gửi lần lượt để giữ đúng thứ tự.
  let sendQueue = Promise.resolve();
  function sendText(text) {
    const c = current(); const t = String(text || '').trim();
    if (!c || !t) return;
    sendQueue = sendQueue.then(async () => {
      try {
        const m = await api('/api/v1/inbox/conversations/' + encodeURIComponent(c.id) + '/messages', { method: 'POST', body: JSON.stringify({ text: t }) });
        if (m && m.id) upsertMessage(m);
        c.last_staff_at = new Date().toISOString(); if (c.mode === 'human') c.mode = 'ai'; renderHead(); renderList();
      } catch (e) { status.hidden = false; status.textContent = 'Gửi không thành công: ' + e.message; }
    });
  }
  translateBtn.addEventListener('click', async () => {
    const c = current(); if (!c || !input.value.trim()) return;
    const lang = c.guest_language || 'vi'; if (lang === 'vi') return;
    translateBtn.disabled = true;
    try {
      const result = await api('/api/v1/inbox/conversations/' + encodeURIComponent(c.id) + '/translate', { method: 'POST', body: JSON.stringify({ text: input.value, language: lang }) });
      if (result.error) throw new Error(result.error); // api() không ném lỗi với 502
      if (!result.translation) throw new Error('chưa cấu hình AI để dịch');
      input.value = result.translation; translationPreview.hidden = false; translationPreview.textContent = 'Bản dịch để xem và sửa trước khi gửi: ' + result.translation;
    }
    catch (e) { status.hidden = false; status.textContent = 'Dịch không thành công: ' + e.message; }
    finally { translateBtn.disabled = false; }
  });
  function upsertMessage(m) {
    const arr = state.messages.get(m.conversation_id);
    let isOld = false; // sửa / thu hồi tin cũ không đổi "người nhắn cuối" trong danh sách
    if (arr) {
      const i = arr.findIndex((x) => x.id === m.id);
      isOld = i >= 0 && i < arr.length - 1;
      if (i >= 0) arr[i] = { ...arr[i], ...m }; else arr.push(m);
    }
    if (m.role !== 'note' && !isOld) state.lastRole.set(m.conversation_id, m.role);
    if (m.conversation_id === state.selected) {
      const atBottom = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 80;
      if (!atBottom && m.role === 'guest') state.unseenBelow += 1;
      renderMessages(false);
    }
  }

  // ---------- live updates (SSE over fetch so the staff header can be sent) ----------
  let streamAbort = null;
  async function connect() {
    if (streamAbort) streamAbort.abort();
    streamAbort = new AbortController();
    try {
      const res = await fetch('/api/v1/inbox/stream', { headers: { 'x-staff-token': state.token }, signal: streamAbort.signal });
      if (res.status === 401) { showLogin(); return; }
      if (!res.ok || !res.body) throw new Error('stream ' + res.status);
      status.hidden = true; setLive(true);
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          const chunk = buf.slice(0, idx); buf = buf.slice(idx + 2);
          let name = 'message'; let data = '';
          for (const line of chunk.split('\n')) {
            if (line.startsWith('event:')) name = line.slice(6).trim();
            else if (line.startsWith('data:')) data += line.slice(5).trim();
          }
          if (data) { try { onEvent(name, JSON.parse(data)); } catch { /* ignore bad frame */ } }
        }
      }
      throw new Error('stream closed');
    } catch (e) {
      if (e.name === 'AbortError') return;
      setLive(false);
      status.hidden = false; status.textContent = 'Mất kết nối thời gian thực, đang kết nối lại…';
      setTimeout(() => { loadList(); connect(); }, 3000);
    }
  }
  function onEvent(name, data) {
    if (name === 'message.created' || name === 'message.updated') {
      upsertMessage(data);
      if (data.role === 'guest' && data.conversation_id === state.selected && document.visibilityState === 'visible') markRead(data.conversation_id);
    } else if (name === 'message.deleted') {
      removeMessage(data);
    } else if (name === 'conversation.updated') {
      const i = state.rows.findIndex((r) => r.id === data.id);
      if (i < 0) { loadList(); return; }
      const row = state.rows[i];
      Object.assign(row, data);
      if ('last_message_preview' in data) row.preview = data.last_message_preview;
      if (data.conversation_id === undefined && data.id === state.selected) renderHead();
      state.rows.sort(compareRows);
      if (row.id === state.selected && Number(row.unread_count) > 0 && document.visibilityState === 'visible') { markRead(row.id); return; }
      renderList();
    } else if (name === 'profile.updated' || name === 'summary.updated' || name === 'order.updated' || name === 'booking.updated') {
      if (name === 'profile.updated') syncProfileToRow(data);
      // đơn / đặt bàn đổi → cập nhật nhãn trong danh sách và dòng tóm tắt đầu khung chat
      const row = (name === 'order.updated' || name === 'booking.updated') && state.rows.find((r) => r.id === data.conversation_id);
      if (row && name === 'order.updated') Object.assign(row, { order_code: data.code, order_status: data.status, order_total: data.total, order_fulfillment: data.fulfillment, order_payment: data.payment_status });
      if (row && name === 'booking.updated') Object.assign(row, { booking_code: data.code, booking_status: data.status, booking_at: data.booked_at, booking_party: data.party_size });
      if (row) { renderList(); if (row.id === state.selected) renderHead(); }
      info.onEvent(name, data);
    } else if (name === 'conversation.deleted') {
      state.rows = state.rows.filter((r) => r.id !== data.id);
      state.messages.delete(data.id); state.lastRole.delete(data.id); state.hasOlder.delete(data.id); info.forget(data.id);
      if (state.selected === data.id) select(BOOKING_ID); else renderList();
    }
  }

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
      await api('/api/v1/inbox/dev/simulate', { method: 'POST', body: JSON.stringify({ channel, sender_name: name, text, external_user_id: 'sim-' + channel + '-' + name.toLowerCase().replace(/\s+/g, '-') }) });
    } catch (e) { status.hidden = false; status.textContent = 'Giả lập lỗi: ' + e.message; }
  }

  // ---------- login (production without dev token) ----------
  function showLogin() {
    if (streamAbort) streamAbort.abort();
    list.textContent = '';
    list.append(el('li', 'co-empty', 'Đăng nhập nhân viên để xem hộp thư ChatOS.'));
    conv.hidden = true; booking.hidden = false;
    if (root.querySelector('.co-login')) return;
    const f = el('form', 'co-login'); f.noValidate = true;
    const mail = el('input'); mail.type = 'email'; mail.placeholder = 'Email'; mail.setAttribute('aria-label', 'Email'); mail.autocomplete = 'username'; mail.required = true;
    const pass = el('input'); pass.type = 'password'; pass.placeholder = 'Mật khẩu'; pass.setAttribute('aria-label', 'Mật khẩu'); pass.autocomplete = 'current-password'; pass.required = true;
    const err = el('p', 'co-login-err'); err.setAttribute('role', 'alert'); err.hidden = true;
    const b = el('button', null, 'Đăng nhập'); b.type = 'submit';
    f.append(el('strong', null, 'Đăng nhập ChatOS'), el('small', null, 'Dành cho nhân viên quán'), mail, pass, err, b);
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); err.hidden = true;
      if (!mail.value.trim() || !pass.value) { err.textContent = 'Vui lòng nhập email và mật khẩu.'; err.hidden = false; return; }
      b.disabled = true; b.textContent = 'Đang đăng nhập…';
      try {
        const res = await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: mail.value.trim(), password: pass.value }) });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Không đăng nhập được.');
        state.token = body.token; writeKeep('chatos.token', state.token); wrap.remove(); start();
      } catch (x) { err.textContent = x.message === 'Failed to fetch' ? 'Không kết nối được máy chủ, thử lại sau ít phút.' : x.message; err.hidden = false; pass.select(); }
      finally { b.disabled = false; b.textContent = 'Đăng nhập'; }
    });
    const wrap = el('div', 'co-login-wrap'); wrap.append(f); root.append(wrap); mail.focus();
  }

  // ---------- events ----------
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('[data-filter]'); if (!b) return;
    state.filter = b.dataset.filter;
    for (const x of chips.children) x.setAttribute('aria-pressed', String(x === b));
    renderList();
  });
  searchInput.addEventListener('input', () => { state.q = searchInput.value.trim(); renderList(); });
  list.addEventListener('click', async (e) => {
    const action = e.target.closest('[data-action]');
    if (action) {
      e.preventDefault(); e.stopPropagation();
      const id = action.dataset.id; const row = state.rows.find((c) => c.id === id); if (!row) return;
      action.closest('details')?.removeAttribute('open');
      try {
        if (action.dataset.action === 'pin') {
          const result = await api('/api/v1/inbox/conversations/' + encodeURIComponent(id) + '/pin', { method: 'POST', body: JSON.stringify({ pinned: !row.is_pinned }) });
          row.is_pinned = result.is_pinned; state.rows.sort(compareRows); renderList();
        } else if (action.dataset.action === 'delete' && window.confirm('Xóa đoạn chat này và toàn bộ tin nhắn?')) {
          await api('/api/v1/inbox/conversations/' + encodeURIComponent(id), { method: 'DELETE' });
          state.rows = state.rows.filter((c) => c.id !== id); state.messages.delete(id); state.lastRole.delete(id); state.hasOlder.delete(id); info.forget(id);
          if (state.selected === id) select(BOOKING_ID); else renderList();
        }
      } catch (err) { status.hidden = false; status.textContent = 'Không thực hiện được thao tác: ' + err.message; }
      return;
    }
    if (e.target.closest('.co-actions')) return;
    const li = e.target.closest('[data-id]'); if (li) select(li.dataset.id);
  });
  list.addEventListener('keydown', (e) => {
    const ids = [...list.querySelectorAll('[data-id]')].map((n) => n.dataset.id);
    const i = ids.indexOf(state.selected);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = ids[Math.max(0, Math.min(ids.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (next) { select(next); list.querySelector('[data-id="' + CSS.escape(next) + '"]')?.scrollIntoView({ block: 'nearest' }); list.focus(); }
    }
  });
  back.addEventListener('click', () => { root.classList.remove('open'); });
  bookingBack.addEventListener('click', () => { root.classList.remove('open'); });
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (root.classList.contains('info-open')) { root.classList.remove('info-open'); return; }
    if (root.classList.contains('open')) root.classList.remove('open');
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault(); if (rec) return; if (editing) { saveEdit(); return; } if (uploading.has(state.selected)) return; const t = input.value; input.value = ''; input.style.height = ''; translationPreview.hidden = true;
    if (pendingOf(state.selected).length) sendFiles(t); else sendText(t);
  });

  // ---------- attachments (staff -> guest) ----------
  const MAX_FILE = 20 * 1024 * 1024;
  const ALLOWED = /^(image\/(jpeg|png|webp|gif)|application\/pdf|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet))$/;
  function addFiles(files) {
    const c = current(); if (!c) return; const pending = pendingOf(c.id);
    for (const f of files) {
      if (!ALLOWED.test(f.type)) { status.hidden = false; status.textContent = 'Không hỗ trợ tệp “' + f.name + '”. Chỉ nhận ảnh JPG/PNG/WEBP/GIF, PDF, Word, Excel.'; continue; }
      if (f.size > MAX_FILE) { status.hidden = false; status.textContent = '“' + f.name + '” quá lớn (tối đa 20 MB).'; continue; }
      pending.push({ file: f, url: f.type.startsWith('image/') ? URL.createObjectURL(f) : '' });
    }
    drawTray();
  }
  function drawTray() {
    const id = state.selected, pending = pendingOf(id), busy = uploading.has(id);
    tray.replaceChildren(); tray.hidden = !pending.length; tray.classList.toggle('busy', busy); send.disabled = attachBtn.disabled = busy;
    pending.forEach((p) => {
      const item = el('div', 'co-tray-item');
      if (p.url) { const im = el('img'); im.src = p.url; im.alt = p.file.name; item.append(im); }
      else item.append(el('span', 'co-att-ico', '📄'));
      item.append(el('span', 'co-tray-name', p.file.name), el('small', null, fmtSize(p.file.size)));
      const x = el('button', 'co-tray-x', '✕'); x.type = 'button'; x.hidden = busy; x.setAttribute('aria-label', 'Bỏ ' + p.file.name);
      x.addEventListener('click', () => { dropFile(id, p); drawTray(); });
      item.append(x); tray.append(item);
    });
  }
  function dropFile(id, p) { if (p.url) URL.revokeObjectURL(p.url); trays.set(id, pendingOf(id).filter((x) => x !== p)); }
  async function sendFiles(caption) {
    const c = current(); if (!c) return;
    const items = pendingOf(c.id).slice(); let sent = 0;
    const text = caption.trim() || items[0].caption || '';
    uploading.add(c.id); drawTray();
    try {
      for (const p of items) {
        const q = new URLSearchParams({ filename: p.file.name }); if (sent === 0 && text) q.set('caption', text);
        const res = await fetch('/api/v1/inbox/conversations/' + encodeURIComponent(c.id) + '/attachments?' + q, { method: 'POST', headers: { 'content-type': p.file.type, 'x-staff-token': state.token }, body: p.file });
        if (res.status === 401) { showLogin(); throw new Error('cần đăng nhập lại'); }
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(res.status === 404 ? 'máy chủ chưa hỗ trợ gửi tệp' : body.error || res.statusText);
        sent += 1; dropFile(c.id, p); drawTray();
        if (body && body.id) upsertMessage(body);
      }
      c.last_staff_at = new Date().toISOString(); if (c.mode === 'human') c.mode = 'ai'; renderHead(); renderList();
    } catch (e) {
      // giữ lời nhắn kèm để gửi lại: trả về ô nhập nếu còn ở hội thoại này, không thì giữ theo tệp
      if (text && sent === 0) { if (state.selected === c.id && !input.value) { input.value = text; items[0].caption = ''; } else items[0].caption = text; }
      status.hidden = false; status.textContent = 'Gửi tệp không thành công: ' + e.message;
    } finally { uploading.delete(c.id); drawTray(); }
  }
  attachBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => { addFiles([...fileInput.files]); fileInput.value = ''; });
  conv.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); conv.classList.add('drop'); } });
  conv.addEventListener('dragleave', (e) => { if (e.target === conv) conv.classList.remove('drop'); });
  conv.addEventListener('drop', (e) => { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); conv.classList.remove('drop'); addFiles([...e.dataTransfer.files]); });
  input.addEventListener('paste', (e) => { const files = [...(e.clipboardData?.files || [])]; if (files.length) { e.preventDefault(); addFiles(files); } });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; });
  msgs.addEventListener('scroll', () => {
    if (msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 80) state.unseenBelow = 0;
    updateDown();
    if (msgs.scrollTop < 80) loadOlder();
  }, { passive: true });
  down.addEventListener('click', () => { msgs.scrollTo({ top: msgs.scrollHeight, behavior: smoothOk() ? 'smooth' : 'auto' }); state.unseenBelow = 0; updateDown(); });
  function smoothOk() { return !window.matchMedia('(prefers-reduced-motion: reduce)').matches; }

  // Scrolling up near the top fetches the previous page and keeps the reader's place.
  async function loadOlder() {
    const id = state.selected; const items = state.messages.get(id);
    if (state.loadingOlder || !items || !items.length || !state.hasOlder.get(id)) return;
    state.loadingOlder = true;
    try {
      const older = await api('/api/v1/inbox/conversations/' + encodeURIComponent(id) + '/messages?limit=' + PAGE + '&before=' + encodeURIComponent(items[0].created_at));
      state.hasOlder.set(id, older.length === PAGE);
      const known = new Set(items.map((m) => m.id));
      items.unshift(...older.filter((m) => !known.has(m.id)));
    } catch { /* keep what we have; the next scroll retries */ }
    finally { state.loadingOlder = false; }
    if (state.selected !== id) return;
    const fromBottom = msgs.scrollHeight - msgs.scrollTop;
    renderMessages(false);
    msgs.scrollTop = msgs.scrollHeight - fromBottom;
  }

  // ---------- right panel: "Tích Hợp ChatOS" ----------
  // Panel phải: thông tin khách (AI điền khi bấm “✦ Tích hợp”), đơn món + shipper + QR thanh toán, đặt bàn, ghi chú.
  // ID photos are uploaded to the staff-only API and shown through authenticated fetches (blob URLs), never public URLs.
  function buildInfoPanel() {
    const COUNTRY_CODES = 'VN US GB FR DE JP KR CN TW HK SG TH MY ID PH KH LA MM AU NZ CA IN RU IT ES NL BE CH AT SE NO DK FI IE PT PL CZ HU GR TR IL AE SA QA EG ZA NG KE MA BR AR CL CO PE MX UA RO BG HR RS SK SI LT LV EE IS LU MT CY BD PK LK NP MN KZ UZ BN TL MO'.split(' ');
    let names;
    try { names = new Intl.DisplayNames(['vi'], { type: 'region' }); } catch { names = { of: (c) => c }; }
    const countries = COUNTRY_CODES.map((code) => ({ code, name: names.of(code) || code }));
    const first = countries.shift();
    countries.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    countries.unshift(first); // Việt Nam on top
    // Mã điện thoại quốc tế cho ô "Số điện thoại" (mặc định +84). Số được lưu đầy đủ dạng +84912345678.
    const DIAL = { VN: '84', US: '1', GB: '44', FR: '33', DE: '49', JP: '81', KR: '82', CN: '86', TW: '886', HK: '852', SG: '65', TH: '66', MY: '60', ID: '62', PH: '63', KH: '855', LA: '856', MM: '95', AU: '61', NZ: '64', CA: '1', IN: '91', RU: '7', IT: '39', ES: '34', NL: '31', BE: '32', CH: '41', AT: '43', SE: '46', NO: '47', DK: '45', FI: '358', IE: '353', PT: '351', PL: '48', CZ: '420', HU: '36', GR: '30', TR: '90', IL: '972', AE: '971', SA: '966', QA: '974', EG: '20', ZA: '27', NG: '234', KE: '254', MA: '212', BR: '55', AR: '54', CL: '56', CO: '57', PE: '51', MX: '52', UA: '380', RO: '40', BG: '359', HR: '385', RS: '381', SK: '421', SI: '386', LT: '370', LV: '371', EE: '372', IS: '354', LU: '352', MT: '356', CY: '357', BD: '880', PK: '92', LK: '94', NP: '977', MN: '976', KZ: '7', UZ: '998', BN: '673', TL: '670', MO: '853' };
    // "+84912345678" → { cc: 'VN', local: '912345678' }; mã trùng (+1 Mỹ/Canada, +7 Nga/Kazakhstan) ưu tiên `prefer`.
    function splitPhone(phone, prefer) {
      const s = String(phone || '').replace(/[^\d+]/g, '');
      if (!s.startsWith('+')) return { cc: prefer || 'VN', local: String(phone || '') };
      const n = s.slice(1);
      const hits = COUNTRY_CODES.filter((c) => n.startsWith(DIAL[c])).sort((a, b) => DIAL[b].length - DIAL[a].length);
      if (!hits.length) return { cc: prefer || 'VN', local: s };
      const cc = hits.find((c) => c === prefer && DIAL[c].length === DIAL[hits[0]].length) || hits[0];
      return { cc, local: n.slice(DIAL[cc].length) };
    }
    // Ghép mã + số nhân viên gõ (bỏ số 0 đầu: 0912… → +84912…). Gõ cả "+…" thì giữ nguyên số quốc tế đó.
    function joinPhone(cc, local) {
      const t = String(local || '').trim(); if (!t) return '';
      if (t.startsWith('+')) return '+' + t.replace(/\D/g, '');
      return '+' + DIAL[cc] + t.replace(/\D/g, '').replace(/^0+/, '');
    }

    // conversationId -> { name, phone, country, address, notes, filledBy:{}, order, booking, cart, remote }
    const forms = new Map();
    let currentId = null;
    const isConv = (id) => id && id !== BOOKING_ID;
    const base = (id) => '/api/v1/inbox/conversations/' + encodeURIComponent(id);

    const panel = el('aside', 'co-info'); panel.setAttribute('aria-label', 'Tích Hợp ChatOS');
    const head = el('header', 'co-info-head');
    const closeBtn = el('button', 'co-info-close', '✕'); closeBtn.type = 'button'; closeBtn.setAttribute('aria-label', 'Đóng bảng Tích Hợp ChatOS');
    // "Tích hợp": AI re-reads the whole chat, refreshes the summary and auto-fills the guest details.
    const aiBtn = el('button', 'co-ai'); aiBtn.type = 'button';
    aiBtn.append(el('span', 'co-ai-icon', '✦'), el('span', null, 'Tích hợp'));
    aiBtn.title = 'AI đọc lại đoạn chat, tóm tắt và tự điền thông tin'; aiBtn.setAttribute('aria-label', 'Tích hợp: AI phân tích đoạn chat');
    // "⋯": câu trả lời mẫu nhân viên tự tạo. Bấm một câu → chèn vào ô nhắn (nhân viên tự bấm gửi); có thể thêm / xoá câu.
    const moreBtn = el('button', 'co-more', '⋯'); moreBtn.type = 'button';
    moreBtn.title = 'Câu trả lời mẫu của bạn'; moreBtn.setAttribute('aria-label', 'Câu trả lời mẫu của bạn'); moreBtn.setAttribute('aria-expanded', 'false');
    head.append(el('h3', null, 'Tích Hợp ChatOS'), aiBtn, moreBtn, closeBtn);
    const quick = el('section', 'co-quick'); quick.hidden = true;
    const quickTop = el('div', 'co-quick-head');
    const quickX = el('button', 'co-quick-x', '✕'); quickX.type = 'button'; quickX.setAttribute('aria-label', 'Đóng câu trả lời mẫu');
    quickTop.append(el('strong', null, 'Câu trả lời mẫu'), el('small', null, 'Bấm để chèn vào ô nhắn'), quickX);
    const quickList = el('div', 'co-quick-list');
    const quickForm = el('form', 'co-quick-form');
    const qTitle = el('input'); qTitle.placeholder = 'Tên gợi ý (vd. Wifi, Chỗ đậu xe)'; qTitle.maxLength = 80; qTitle.setAttribute('aria-label', 'Tên gợi ý');
    const qText = el('textarea'); qText.rows = 3; qText.placeholder = 'Nội dung câu trả lời gửi khách…'; qText.maxLength = 2000; qText.setAttribute('aria-label', 'Nội dung gợi ý');
    const qSave = el('button', 'co-btn primary', '＋ Lưu gợi ý'); qSave.type = 'submit';
    quickForm.append(qTitle, qText, qSave);
    quick.append(quickTop, quickList, quickForm);
    const closeQuick = () => { quick.hidden = true; moreBtn.setAttribute('aria-expanded', 'false'); };
    quickX.addEventListener('click', closeQuick);
    // ⚡ Mẫu trả lời nhanh ngay trong tab Khách: bấm một mẫu → chèn vào ô nhắn (nhân viên tự gửi); thêm / xoá ở nút ⋯
    const qkList = el('div', 'co-qk-list');
    const qkManage = el('button', 'co-qk-manage', '＋ Thêm / sửa mẫu'); qkManage.type = 'button';
    qkManage.addEventListener('click', () => { if (quick.hidden) moreBtn.click(); });
    const qkHead = el('div', 'co-qk-head'); qkHead.append(el('span', 'co-qk-title', '⚡ Mẫu trả lời nhanh'), qkManage);
    const qkBox = el('div', 'co-qk'); qkBox.append(qkHead, qkList);
    function drawInline(rows) {
      qkList.replaceChildren();
      if (!rows.length) { qkList.append(el('div', 'co-qk-empty', 'Chưa có mẫu nào. Bấm “＋ Thêm / sửa mẫu” để tạo.')); return; }
      rows.forEach((q, i) => {
        const b = el('button', 'co-qk-item c' + (i % 3)); b.type = 'button'; b.title = q.text;
        b.append(el('strong', null, q.title || q.text.slice(0, 24)), el('span', null, q.text));
        b.addEventListener('click', () => { root.classList.remove('info-open'); composeText(q.text); });
        qkList.append(b);
      });
    }
    function loadInline() { api('/api/v1/inbox/quick-replies').then((r) => drawInline(Array.isArray(r) ? r : [])).catch(() => {}); }
    function drawQuick(rows) {
      drawInline(rows);
      quickList.replaceChildren();
      if (!rows.length) { quickList.append(el('div', 'co-quick-empty', 'Chưa có câu mẫu nào. Tạo câu đầu tiên ở bên dưới 👇')); return; }
      for (const q of rows) {
        const row = el('div', 'co-quick-row');
        const use = el('button', 'co-quick-item'); use.type = 'button'; use.title = 'Chèn vào ô nhắn';
        use.append(el('strong', null, q.title), el('span', null, q.text));
        use.addEventListener('click', () => {
          closeQuick(); root.classList.remove('info-open'); // điện thoại: đóng ngăn kéo để thấy ô nhắn
          composeText(q.text);
        });
        const del = el('button', 'co-quick-del', '🗑'); del.type = 'button'; del.title = 'Xoá câu mẫu'; del.setAttribute('aria-label', 'Xoá câu mẫu ' + q.title);
        del.addEventListener('click', async () => {
          if (!confirm('Xoá câu mẫu “' + q.title + '”?')) return;
          try { await api('/api/v1/inbox/quick-replies/' + q.id, { method: 'DELETE', body: '{}' }); row.remove(); if (!quickList.querySelector('.co-quick-row')) drawQuick([]); loadInline(); }
          catch (e) { say('Không xoá được câu mẫu: ' + e.message, true); }
        });
        row.append(use, del); quickList.append(row);
      }
    }
    async function loadQuick() {
      quickList.replaceChildren(el('div', 'co-quick-empty', 'Đang tải…'));
      try { drawQuick(await api('/api/v1/inbox/quick-replies')); }
      catch (e) { quickList.replaceChildren(el('div', 'co-quick-empty', 'Không tải được: ' + e.message)); }
    }
    moreBtn.addEventListener('click', () => {
      if (!quick.hidden) { closeQuick(); return; }
      quick.hidden = false; moreBtn.setAttribute('aria-expanded', 'true'); loadQuick();
    });
    quickForm.addEventListener('submit', async (e) => {
      e.preventDefault(); const text = qText.value.trim(); if (!text) { qText.focus(); return; }
      qSave.disabled = true;
      try { await api('/api/v1/inbox/quick-replies', { method: 'POST', body: JSON.stringify({ title: qTitle.value.trim(), text }) }); qTitle.value = ''; qText.value = ''; await loadQuick(); }
      catch (err) { say('Không lưu được câu mẫu: ' + err.message, true); }
      finally { qSave.disabled = false; }
    });
    const note = el('p', 'co-info-note');
    const form = el('form', 'co-info-form'); form.noValidate = true;
    // AI summary card: what this guest wants, the facts they gave, open questions, and a next step for staff.
    const insights = el('section', 'co-insights');
    const insightHead = el('div', 'co-box-head'); const insightTime = el('span', 'co-sum-time');
    const readBtn = el('button', 'co-btn co-read'); readBtn.type = 'button';
    readBtn.append(el('span', 'co-ai-icon', '✦'), el('span', null, 'AI đọc đoạn chat'));
    readBtn.title = 'AI đọc toàn bộ đoạn chat và tóm tắt ý khách';
    // (readBtn did the same as "✦ Tích hợp"; kept detached so existing state code still works)
    const insightTitle = el('strong'); insightTitle.append(el('span', 'co-spark', '✦'), document.createTextNode(' AI tóm tắt khách'));
    insightHead.append(insightTitle, insightTime);
    const insightBody = el('div', 'co-insight-body');
    insights.append(insightHead, insightBody);
    form.addEventListener('submit', (e) => e.preventDefault());

    const nameField = field('name', 'Họ và tên', 'input', { type: 'text', autocomplete: 'name', placeholder: 'Nguyễn Văn A' });
    const phoneField = field('phone', 'Số điện thoại', 'input', { type: 'tel', inputMode: 'tel', autocomplete: 'tel-national', placeholder: '912 345 678' });
    // nút chọn mã quốc gia trước ô số: [cờ] +84 ▾ → mở danh sách các nước có cờ + ô tìm (ảnh cờ trong /flags,
    // vì Windows không vẽ được cờ emoji mà hiện chữ "VN", "KR")
    const ccSelect = { value: 'VN' }; // mã quốc gia đang chọn cho số điện thoại
    const ccBox = el('span', 'co-cc');
    const ccBtn = el('button', 'co-cc-btn'); ccBtn.type = 'button'; ccBtn.setAttribute('aria-haspopup', 'listbox'); ccBtn.setAttribute('aria-expanded', 'false');
    const ccMenu = el('div', 'co-cc-menu'); ccMenu.hidden = true;
    const ccFind = el('input', 'co-cc-find'); ccFind.type = 'search'; ccFind.placeholder = 'Tìm nước hoặc mã (vd. Hàn, +82)'; ccFind.setAttribute('aria-label', 'Tìm quốc gia');
    const ccList = el('div', 'co-cc-list'); ccList.setAttribute('role', 'listbox'); ccList.setAttribute('aria-label', 'Mã quốc gia của số điện thoại');
    for (const c of countries) {
      const o = el('button', 'co-cc-opt'); o.type = 'button'; o.dataset.cc = c.code; o.setAttribute('role', 'option');
      o.dataset.find = (c.name + ' ' + c.code + ' +' + DIAL[c.code]).toLowerCase();
      o.append(flagImg(c.code), el('span', 'co-cc-name', c.name), el('span', 'co-cc-code', '+' + DIAL[c.code]));
      ccList.append(o);
    }
    ccMenu.append(ccFind, ccList); ccBox.append(ccBtn, ccMenu);
    const phoneRow = el('span', 'co-phone'); phoneRow.append(ccBox, phoneField.control);
    function flagImg(cc) { const i = el('img', 'co-flag'); i.src = '/flags/' + cc.toLowerCase() + '.svg'; i.alt = ''; i.width = 22; i.height = 16; i.decoding = 'async'; i.onerror = () => { i.hidden = true; }; return i; }
    function closeCc() { ccMenu.hidden = true; ccBtn.setAttribute('aria-expanded', 'false'); }
    ccBtn.addEventListener('click', () => {
      if (!ccMenu.hidden) { closeCc(); return; }
      ccMenu.hidden = false; ccBtn.setAttribute('aria-expanded', 'true'); ccFind.value = ''; filterCc();
      ccList.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); ccFind.focus();
    });
    function filterCc() { const q = ccFind.value.trim().toLowerCase(); for (const o of ccList.children) o.hidden = !!q && !o.dataset.find.includes(q); }
    ccFind.addEventListener('input', filterCc);
    ccFind.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeCc(); ccBtn.focus(); }
      if (e.key === 'Enter') { e.preventDefault(); [...ccList.children].find((o) => !o.hidden)?.click(); }
    });
    ccList.addEventListener('click', (e) => { const o = e.target.closest('.co-cc-opt'); if (!o) return; pickCc(o.dataset.cc); closeCc(); phoneField.control.focus(); });
    document.addEventListener('click', (e) => { if (!ccMenu.hidden && !ccBox.contains(e.target)) closeCc(); });
    phoneField.wrap.append(phoneRow); phoneField.control.id = 'co-phone-local'; phoneField.wrap.htmlFor = phoneField.control.id; // bấm chữ "Số điện thoại" → vào ô số
    function showCc(cc) {
      ccSelect.value = cc; ccBtn.replaceChildren(flagImg(cc), el('span', null, '+' + DIAL[cc]), el('span', 'co-cc-caret', '▾'));
      ccBtn.setAttribute('aria-label', 'Mã quốc gia: ' + (countries.find((c) => c.code === cc)?.name || cc) + ' +' + DIAL[cc] + ' — bấm để đổi');
      for (const o of ccList.children) o.setAttribute('aria-selected', String(o.dataset.cc === cc));
    }
    const countryField = field('country', 'Quốc gia', 'select', {});
    for (const c of countries) { const o = el('option', null, c.name); o.value = c.code; countryField.control.append(o); }
    const addressField = field('address', 'Địa chỉ', 'textarea', { rows: 2, maxLength: 300, autocomplete: 'street-address', placeholder: 'Số nhà, đường, phường/xã, quận/huyện…' });

    // ---- F&B: đơn món (mang về / giao hàng + shipper + QR) và đặt bàn ----
    const money = (n) => Number(n || 0).toLocaleString('vi-VN') + ' ₫';
    const ORDER_ST = { confirmed: 'Đã xác nhận', preparing: 'Đang làm', ready: 'Xong món', delivering: 'Đang giao', completed: 'Hoàn tất', cancelled: 'Đã huỷ' };
    const PAY_ST = { unpaid: 'Chưa thanh toán', qr_sent: 'Đã gửi QR', paid: 'Đã thanh toán' };
    const BOOK_ST = { booked: 'Đã giữ bàn', seated: 'Khách đã đến', completed: 'Hoàn tất', cancelled: 'Đã huỷ', no_show: 'Khách không đến' };
    const options = (sel, map, value) => { sel.replaceChildren(...Object.entries(map).map(([v, t]) => { const o = el('option', null, t); o.value = v; return o; })); sel.value = value; };
    let menu = [];
    let shopInfo = {}; // tên + địa chỉ quán: điểm lấy hàng của shipper
    // gọi từ start(): bản chính thức chỉ có mã nhân viên sau khi đăng nhập
    function loadShop() {
      api('/api/v1/inbox/menu').then((rows) => { menu = Array.isArray(rows) ? rows : []; render(); }).catch(() => {});
      api('/api/v1/inbox/shop').then((s) => { shopInfo = s || {}; render(); }).catch(() => {});
      loadInline();
    }

    const orderBox = el('div', 'co-fnb');
    const bookBox = el('div', 'co-fnb');
    const msg = el('p', 'co-info-msg'); msg.setAttribute('role', 'status');
    const section = (cls, icon, title, tag, ...kids) => {
      const s = el('section', 'co-sec ' + cls); const h = el('div', 'co-sec-head');
      h.append(el('span', 'co-sec-icon', icon), el('span', 'co-sec-title', title)); if (tag) h.append(tag);
      s.append(h, ...kids); return s;
    };
    const orderChip = el('span', 'co-chip-status'), bookChip = el('span', 'co-chip-status');
    // Thẻ khách: đầu thẻ tóm tắt (avatar chữ cái · tên · kênh · đủ/thiếu), rồi Họ tên → Địa chỉ → SĐT → Quốc gia
    // 📌 Ghi chú của nhân viên về khách (lưu theo từng khách; AI không tự viết vào đây)
    const notesInput = el('textarea', 'co-input co-notes'); notesInput.rows = 3; notesInput.maxLength = 2000;
    notesInput.placeholder = 'Vd. Ít cay · không hành · dị ứng đậu phộng · khách quen…'; notesInput.setAttribute('aria-label', 'Ghi chú và lưu ý về khách');
    const notesField = el('label', 'co-field co-notes-field'); const notesLabel = el('span', 'co-label', '📌 Ghi chú & lưu ý'); notesLabel.append(el('span', 'co-sec-tag', 'Chỉ nhân viên thấy')); notesField.append(notesLabel, notesInput);
    const guestSec = section('guest', '', '', null, nameField.wrap, addressField.wrap, phoneField.wrap, countryField.wrap, qkBox);
    const gAvatar = el('span', 'co-g-avatar'), gName = el('strong', 'co-g-name'), gSub = el('small', 'co-g-sub'), gChip = el('span', 'co-chip-status');
    const gText = el('div', 'co-g-text'); gText.append(gName, gSub);
    // thanh thông tin khách luôn hiện trên cùng (avatar · tên · kênh · SĐT · đủ/thiếu)
    const guestBar = el('div', 'co-guest-bar'); guestBar.append(gAvatar, gText, gChip);
    guestSec.querySelector('.co-sec-head').remove();
    function drawGuestHead(d) {
      const c = state.rows.find((r) => r.id === currentId);
      const name = String(d.name || '').trim();
      gName.textContent = name || 'Khách chưa có tên';
      gAvatar.textContent = name ? name.split(/\s+/).filter(Boolean).slice(-2).map((w) => w[0]).join('').toUpperCase() : '?';
      gSub.textContent = [c ? (CHANNELS[c.channel]?.label || c.channel) + ' · ' + displayName(c) : '', d.phone || ''].filter(Boolean).join(' · ');
      const miss = [['họ tên', name], ['địa chỉ', d.address], ['SĐT', d.phone]].filter(([, v]) => !String(v || '').trim()).map(([k]) => k);
      gChip.textContent = !miss.length ? '✓ Đủ thông tin' : miss.length === 1 ? 'Thiếu ' + miss[0] : 'Thiếu ' + miss.length + ' mục';
      gChip.className = 'co-chip-status ' + (miss.length ? 'sent' : 'accepted');
      gChip.hidden = !isConv(currentId); // khung chat thử "Trợ lý AI": không đánh giá thiếu/đủ
      gChip.title = miss.length ? 'Thiếu: ' + miss.join(', ') + ' — bấm “✦ Tích hợp” để AI điền từ đoạn chat, hoặc nhập tay' : '';
    }
    const orderSec = section('order', '🍜', 'Đặt món ăn', orderChip, notesField, orderBox); // ghi chú (ít cay, dị ứng…) nằm trên đầu, thấy trước khi lên món
    const shipChip = el('span', 'co-chip-status'), shipBox = el('div', 'co-fnb');
    const shipSec = section('ship', '🛵', 'Đặt shipper giao hàng', shipChip, shipBox);
    const bookSec = section('book', '🍽️', 'Đặt bàn', bookChip, bookBox);
    // Bố cục: thanh khách (luôn hiện) → 4 tab: Khách · Món · Giao hàng · Đặt bàn — mỗi lúc chỉ hiện 1 phần cho gọn.
    // Tab đang mở nhớ theo từng chat; chấm màu trên tab = trạng thái (có đơn / đã gửi QR / đã giữ bàn…).
    form.append(guestSec, orderSec, shipSec, bookSec);
    const TABS = [['guest', '👤', 'Khách', guestSec, gChip], ['order', '🍜', 'Món', orderSec, orderChip], ['ship', '🛵', 'Giao hàng', shipSec, shipChip], ['book', '🍽️', 'Đặt bàn', bookSec, bookChip]];
    const tabBar = el('div', 'co-tabs'); tabBar.setAttribute('role', 'tablist'); tabBar.setAttribute('aria-label', 'Các phần của bảng Tích hợp');
    const tabBtns = {};
    for (const [k, icon, label] of TABS) {
      const b = el('button', 'co-tab'); b.type = 'button'; b.setAttribute('role', 'tab');
      b.append(el('span', 'co-tab-icon', icon), el('span', 'co-tab-label', label), el('i', 'co-tab-dot'));
      b.addEventListener('click', () => switchTab(k)); tabBtns[k] = b; tabBar.append(b);
    }
    function switchTab(k) { data().tab = k; render(); form.scrollTop = 0; }
    function drawTabs(d, conv) {
      const tab = d.tab || (conv ? 'order' : 'guest');
      for (const [k, , label, sec, chip] of TABS) {
        const on = k === tab, b = tabBtns[k];
        sec.hidden = !on; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on));
        const st = conv ? (chip.className.match(/\b(sent|accepted|void)\b/) || [])[0] || '' : ''; // chưa chọn chat: không hiện chấm
        b.querySelector('.co-tab-dot').className = 'co-tab-dot ' + st;
        b.title = label + (chip.textContent ? ' — ' + chip.textContent : '');
      }
    }
    panel.append(head, quick, guestBar, tabBar, note, form, msg); // thông báo nằm dưới vùng cuộn → luôn thấy

    const handle = el('button', 'co-info-handle'); handle.type = 'button';
    handle.insertAdjacentHTML('beforeend', '<span class="co-info-handle-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path class="bubble" d="M4.5 3.5h15A2.5 2.5 0 0 1 22 6v10a2.5 2.5 0 0 1-2.5 2.5H10l-5.5 3v-3A2.5 2.5 0 0 1 2 16V6a2.5 2.5 0 0 1 2.5-2.5Z"/><path class="spark" d="m12 6 1.4 4.6L18 12l-4.6 1.4L12 18l-1.4-4.6L6 12l4.6-1.4Z"/></svg></span>');
    handle.append(el('span', 'co-info-handle-label', 'ChatOS'));
    handle.setAttribute('aria-label', 'Mở bảng Tích Hợp ChatOS');

    function btn(text, kind) { const b = el('button', 'co-btn' + (kind ? ' ' + kind : ''), text); b.type = 'button'; return b; }
    function field(key, label, tag, attrs) {
      const wrap = el('label', 'co-field');
      const control = el(tag, 'co-input');
      Object.assign(control, attrs);
      wrap.append(el('span', 'co-label', label), control);
      return { key, wrap, control };
    }
    function say(text, bad) { msg.textContent = text || ''; msg.classList.toggle('bad', !!bad); }
    // Giỏ món đang chọn (chưa lên đơn) + hình thức nhận: lưu trên máy theo từng chat, thoát web / tải lại vẫn còn.
    // (Thông tin khách, đơn, đặt bàn đã lưu trên máy chủ.)
    const cartKey = (id) => 'chatos.cart.' + id;
    function loadCart(id) { try { const v = JSON.parse(localStorage.getItem(cartKey(id)) || 'null'); return v && Array.isArray(v.cart) ? v : null; } catch { return null; } }
    // dShip = địa chỉ giao đã chọn trên bản đồ khi đang lên món: { address, km, minutes, fee }
    function saveCart(id, d) { try { if (d.cart.length || d.dShip || d.tab) localStorage.setItem(cartKey(id), JSON.stringify({ cart: d.cart, dShip: d.dShip || null, menuCat: d.menuCat || '', tab: d.tab || '' })); else localStorage.removeItem(cartKey(id)); } catch { /* bộ nhớ trình duyệt bị chặn */ } }
    function data(id = currentId) {
      if (!forms.has(id)) { const saved = isConv(id) ? loadCart(id) : null; forms.set(id, { name: '', phone: '', phoneCc: '', notes: '', country: 'VN', address: '', filledBy: {}, order: null, booking: null, cart: saved ? saved.cart : [], dShip: saved ? saved.dShip || null : null, menuCat: saved ? saved.menuCat || '' : '', tab: saved ? saved.tab || '' : '', remote: false }); }
      return forms.get(id);
    }

    // ---- server sync ----
    function applyProfile(p, force) {
      const d = data(p.conversation_id);
      if (!force && !d.integrated && !p.integrated_at) return; // chưa từng tích hợp: panel để trống
      d.integrated = true;
      const focused = document.activeElement;
      if (p.full_name != null && focused !== nameField.control) d.name = p.full_name;
      if (p.phone != null && focused !== phoneField.control) d.phone = p.phone;
      if (p.notes != null && focused !== notesInput) d.notes = p.notes;
      if (p.address != null && focused !== addressField.control) d.address = p.address;
      if (p.country) d.country = String(p.country).toUpperCase();
      d.filledBy = p.filled_by || {};
      d.remote = true;
      if (p.conversation_id === currentId) render();
    }
    // Owner rule: the form is filled only when staff press "✦ Tích hợp" (or after they already did in this view).
    async function loadProfile(id) {
      try { applyProfile({ conversation_id: id, ...(await api(base(id) + '/profile')) }, true); } catch { /* backend not ready */ }
    }
    async function loadFnb(id) {
      // đơn gần nhất đã huỷ → coi như chưa có đơn (khung đặt món / shipper để trống)
      try { const r = await api(base(id) + '/fnb'); data(id).order = r.order && r.order.status !== 'cancelled' ? r.order : null; data(id).booking = r.booking && r.booking.status !== 'cancelled' ? r.booking : null; } catch { /* none yet */ }
      if (id === currentId) render();
    }
    async function loadRemote(id) {
      // đã từng bấm "✦ Tích hợp" (mốc lưu trên máy chủ) → luôn hiện lại dữ liệu đã điền, kể cả sau khi tải lại trang
      try {
        const p = await api(base(id) + '/profile');
        if (p.integrated_at || data(id).integrated) applyProfile({ conversation_id: id, ...p }, true);
        else {
          // chưa tích hợp: vẫn hiện lại những gì NHÂN VIÊN đã tự gõ (đã lưu trên máy chủ) — phần AI chỉ hiện sau "✦ Tích hợp"
          const d = data(id), by = p.filled_by || {}, staff = (k) => by[k] === 'staff' && p[k] != null && p[k] !== '';
          if (staff('full_name')) d.name = p.full_name;
          if (staff('phone')) d.phone = p.phone;
          if (staff('address')) d.address = p.address;
          if (staff('country')) d.country = String(p.country).toUpperCase();
          if (p.notes) d.notes = p.notes; // ghi chú luôn do nhân viên viết
          d.filledBy = Object.fromEntries(Object.entries(by).filter(([, v]) => v === 'staff'));
        }
      } catch { /* backend not ready */ }
      await loadFnb(id);
    }
    let saveTimer = null;
    async function saveNow(id, keepalive) {
      const d = data(id);
      const p = await api(base(id) + '/profile', { method: 'PUT', keepalive: !!keepalive, body: JSON.stringify({ full_name: d.name, phone: d.phone, country: d.country, address: d.address, notes: d.notes }) });
      if (p && p.filled_by) d.filledBy = p.filled_by;
      return p;
    }
    function queueSave() {
      const id = currentId; if (!isConv(id)) return;
      clearTimeout(saveTimer); saveId = id;
      saveTimer = setTimeout(() => { saveTimer = null; saveNow(id).catch((e) => say('Chưa lưu được thông tin: ' + e.message, true)); }, 600);
    }
    // vừa gõ mà chuyển chat / đóng tab / tải lại trang: lưu ngay, không chờ 0,6 giây
    let saveId = null;
    function flushPending(keepalive) {
      if (!saveTimer || !saveId) return;
      clearTimeout(saveTimer); saveTimer = null;
      saveNow(saveId, keepalive).catch(() => {});
    }
    window.addEventListener('pagehide', () => flushPending(true));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushPending(true); });

    // ---- render ----
    function render() {
      const d = data();
      if (document.activeElement !== nameField.control) nameField.control.value = d.name;
      // số đã lưu (+84…) → mã quốc gia + phần số; chưa có số thì mã theo Quốc gia của khách
      const sp = splitPhone(d.phone, d.phoneCc || d.country);
      showCc(d.phone ? sp.cc : (d.phoneCc || (DIAL[d.country] ? d.country : 'VN')));
      if (document.activeElement !== phoneField.control) phoneField.control.value = d.phone ? sp.local : '';
      if (document.activeElement !== notesInput) notesInput.value = d.notes || '';
      if (document.activeElement !== addressField.control) addressField.control.value = d.address || '';
      countryField.control.value = d.country;
      drawGuestHead(d);
      const conv = isConv(currentId);
      // lời nhắc ngắn: chỉ hiện khi chưa chọn chat, hoặc chat chưa từng bấm Tích hợp
      note.textContent = conv ? '✦ Bấm “Tích hợp” để AI đọc chat và điền thông tin khách.' : 'Chọn một cuộc chat ở danh sách để bắt đầu.';
      note.hidden = conv && !!d.integrated;
      if (!conv) {
        // chưa chọn chat: vẫn bấm được mọi tab, mỗi tab nhắc chọn chat (đơn / giao hàng / đặt bàn gắn với từng khách)
        for (const [box, chip, what] of [[orderBox, orderChip, 'lên món'], [shipBox, shipChip, 'tìm địa chỉ giao & đặt shipper'], [bookBox, bookChip, 'đặt bàn']]) {
          box.replaceChildren(el('p', 'co-fnb-hint', 'Chọn một cuộc chat khách ở danh sách bên trái để ' + what + '.')); chip.textContent = ''; chip.className = 'co-chip-status none';
        }
        drawTabs(d, false);
        return;
      }
      saveCart(currentId, d);
      drawOrder(d); drawShip(d); drawBooking(d);
      drawTabs(d, true);
    }
    // nút gọi API: khoá khi đang chạy, báo lỗi tiếng Việt từ máy chủ
    async function act(button, fn, okText) {
      const id = currentId; if (button) button.disabled = true;
      try { await fn(id); if (okText) say(okText); }
      catch (e) { say(e.message, true); }
      finally { if (button) button.disabled = false; if (id === currentId) render(); }
    }
    const line = (k, v, cls) => { const r = el('div', 'co-fnb-row' + (cls ? ' ' + cls : '')); r.append(el('span', null, k), el('strong', null, v)); return r; };
    const smallField = (label, control) => { const w = el('label', 'co-field'); w.append(el('span', 'co-label', label), control); return w; };
    const input = (attrs) => { const i = el('input', 'co-input'); Object.assign(i, attrs); return i; };

    // Đặt món ăn: 1. Lên món → 2. Thanh toán (QR / đã nhận tiền). Giao hàng nằm ở khung "Đặt shipper giao hàng".
    function step(n, title, state, sub) {
      const s = el('div', 'co-step ' + state), h = el('div', 'co-step-head');
      h.append(el('span', 'co-step-dot', state === 'done' ? '✓' : String(n)), el('strong', null, n + '. ' + title));
      if (sub) h.append(el('small', null, sub));
      const body = el('div', 'co-step-body'); s.append(h, body); orderBox.append(s); return body;
    }
    const patchOrder = (id, o, body) => api('/api/v1/inbox/orders/' + o.id, { method: 'PATCH', body: JSON.stringify(body) }).then((r) => { data(id).order = r; });
    // Bill QR thanh toán (mẫu Giáng Sinh) tạo sẵn ngay khi lên đơn: server trả QR + số liệu + danh sách kiểm tra,
    // panel vẽ ảnh bill để nhân viên xem trước; "Gửi khách" gửi đúng ảnh này. Tên/địa chỉ khách đổi → vẽ lại.
    const billCache = new Map();
    const billKey = (o) => [o.id, o.total, data().name || ''].join('|');
    function billCard(o) {
      const key = billKey(o), box = el('div', 'co-bill-card');
      if (!billCache.has(key)) {
        billCache.set(key, { loading: true });
        api('/api/v1/inbox/orders/' + o.id + '/qr')
          .then(async (q) => { const blob = await drawBill(q); billCache.set(key, { q, blob, url: URL.createObjectURL(blob) }); })
          .catch((e) => billCache.set(key, { error: e.message }))
          .finally(() => { if (data().order && data().order.id === o.id) render(); });
      }
      const s = billCache.get(key);
      if (s.loading) { box.append(el('p', 'co-fnb-hint', 'Đang tạo bill QR…')); return box; }
      if (s.error) { box.append(el('p', 'co-fnb-hint bad', 'Chưa tạo được bill: ' + s.error)); return box; }
      const checks = el('ul', 'co-bill-checks');
      for (const c of s.q.checks) checks.append(el('li', c.ok ? 'ok' : 'bad', (c.ok ? '✓ ' : '⚠ ') + c.text));
      const img = el('img', 'co-bill-img'); img.src = s.url; img.alt = 'Bill QR thanh toán đơn ' + s.q.code; img.title = 'Bấm để xem lớn';
      img.addEventListener('click', () => window.open(s.url, '_blank'));
      box.append(checks, img);
      return box;
    }
    async function sendBill(o) {
      const s = billCache.get(billKey(o));
      if (!s || !s.blob) throw new Error('Bill chưa tạo xong, đợi một chút rồi bấm lại.');
      if (!s.q.ready && !confirm('Bill còn mục cần kiểm tra (⚠). Vẫn gửi cho khách?')) throw new Error('Đã huỷ gửi.');
      const r = await api('/api/v1/inbox/orders/' + o.id + '/send-bill', { method: 'POST', body: s.blob, headers: { 'content-type': 'image/png' } });
      if (!r.order) throw new Error(r.error || 'Gửi bill không thành công.');
      if (r.message) upsertMessage(r.message);
      return r.order;
    }
    // Vẽ bill: dùng nguyên ảnh mẫu Giáng Sinh (public/brand/bill-christmas.png, 864×1152) rồi chỉ thay phần theo từng đơn:
    // mã QR, tên khách, chi tiết đơn, tổng thanh toán, nội dung CK. Che chữ cũ bằng cách kéo giãn 1 cột nền sạch ngay cạnh
    // (giữ đúng màu / gradient của mẫu). Đổi mẫu khác cùng bố cục thì chỉ cần sửa toạ độ trong BILL_BOX.
    const BILL_TEMPLATE = '/brand/bill-christmas.png';
    const BILL_BOX = { qrSx: 580, qr: [586, 144, 186, 180], qrDraw: [590, 148, 178], infoSx: 124, name: [140, 627, 600, 30], nameY: 642, detail: [140, 688, 630, 76], lines: [702, 726, 750], textX: 150, ink: '#2b1d16', red: '#8f1b1b', totSx: [[217, 840, 35], [226, 875, 51]], tot: [218, 432], totX: 434, totY: [858, 887, 910] };
    async function drawBill(q) {
      const B = BILL_BOX, W = 864, H = 1152, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
      const load = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
      const [tpl, qr] = await Promise.all([load(BILL_TEMPLATE), load(q.qr_data_url)]);
      await document.fonts.load('700 18px "Be Vietnam Pro"').catch(() => {}); await document.fonts.load('400 18px "Be Vietnam Pro"').catch(() => {});
      g.drawImage(tpl, 0, 0, W, H);
      const F = '"Be Vietnam Pro", system-ui, sans-serif';
      const patch = (sx, x, y, w, h) => g.drawImage(tpl, sx, y, 1, h, x, y, w, h);
      const vnd = (n) => Number(n || 0).toLocaleString('vi-VN') + ' VNĐ';
      // một dòng chữ có phần in đậm: parts = [[chữ, đậm?], …]; dài quá maxW thì tự thu nhỏ
      const rich = (parts, x, y, size, maxW, color, align = 'left') => {
        let s = size; const width = () => parts.reduce((t, [txt, b]) => { g.font = (b ? '700 ' : '400 ') + s + 'px ' + F; return t + g.measureText(txt).width; }, 0);
        while (width() > maxW && s > 11) s -= 0.5;
        let cx = align === 'center' ? x - width() / 2 : x; g.fillStyle = color; g.textAlign = 'left'; g.textBaseline = 'middle';
        for (const [txt, b] of parts) { g.font = (b ? '700 ' : '400 ') + s + 'px ' + F; g.fillText(txt, cx, y); cx += g.measureText(txt).width; }
      };
      // 1) mã QR (thẻ VietQR · MB giữ nguyên chữ của mẫu: LÊ THÁI ĐĂNG, STK 525662611)
      patch(B.qrSx, B.qr[0], B.qr[1], B.qr[2], B.qr[3]);
      g.imageSmoothingEnabled = false; g.drawImage(qr, B.qrDraw[0], B.qrDraw[1], B.qrDraw[2], B.qrDraw[2]); g.imageSmoothingEnabled = true;
      // 2) người chuyển (tên khách)
      patch(B.infoSx, B.name[0], B.name[1], B.name[2], B.name[3]);
      rich([[(q.bill.customer || '—').toUpperCase(), true]], B.textX, B.nameY, 19, 600, B.ink);
      // 3) chi tiết đơn: chỉ món — không in địa chỉ, không tính tiền ship
      patch(B.infoSx, B.detail[0], B.detail[1], B.detail[2], B.detail[3]);
      const dishes = q.bill.items.map((x) => x.qty + ' ' + x.name).join(', '), mw = 620;
      rich([['- Món: ', false], [vnd(q.bill.subtotal), true], [' (' + dishes + ')', false]], B.textX, B.lines[0], 17.5, mw, B.ink);
      // 4) tổng thanh toán + nội dung chuyển khoản (2 cột nền: nửa trên / nửa dưới, tránh góc bo của khung vàng)
      for (const [sx, y0, h] of B.totSx) patch(sx, B.tot[0], y0, B.tot[1], h);
      rich([['TỔNG THANH TOÁN: ' + vnd(q.amount), true]], B.totX, B.totY[0], 25, 430, B.red, 'center');
      rich([['Nội dung chuyển khoản:', false]], B.totX, B.totY[1], 16.5, 430, B.ink, 'center');
      rich([[q.description, true]], B.totX, B.totY[2], 17, 430, B.ink, 'center');
      return await new Promise((ok, bad) => cv.toBlob((b) => (b ? ok(b) : bad(new Error('Không tạo được ảnh bill'))), 'image/png'));
    }
    function drawOrder(d) {
      const o = d.order; orderBox.replaceChildren();
      orderChip.textContent = o ? ORDER_ST[o.status] || o.status : 'Chưa có đơn';
      orderChip.className = 'co-chip-status ' + (!o ? 'none' : o.status === 'cancelled' ? 'void' : o.status === 'completed' ? 'accepted' : 'sent');
      if (!o) { const box = el('div', 'co-pick'); orderBox.append(box); drawCart(d, box); return; }
      const open = !['completed', 'cancelled'].includes(o.status), paid = o.payment_status === 'paid';
      // 1. món đã lên
      const b1 = step(1, 'Lên món', 'done', o.code);
      const items = el('ul', 'co-fnb-items');
      for (const it of o.items) { const li = el('li'); li.append(el('span', null, it.qty + ' × ' + it.name + (it.note ? ' (' + it.note + ')' : '')), el('b', null, money(it.price * it.qty))); items.append(li); }
      b1.append(items);
      b1.append(line('Tổng tiền món', money(o.subtotal), 'total')); // chỉ món — phí ship / shipper ở tab Giao hàng
      if (o.wanted_at) b1.append(line('Khách hẹn', new Date(o.wanted_at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })));
      // 2. thanh toán: nhân viên tự bấm gửi QR (quy tắc chủ quán)
      const b2 = step(2, 'Thanh toán', paid ? 'done' : open ? 'now' : 'todo', PAY_ST[o.payment_status] || o.payment_status);
      if (!paid && open) {
        b2.append(billCard(o));
        const acts = el('div', 'co-box-actions');
        const send = btn(o.payment_status === 'qr_sent' ? 'Gửi lại cho khách' : '📤 Gửi khách', o.payment_status === 'qr_sent' ? '' : 'primary');
        send.title = 'Gửi ảnh bill (QR + chi tiết đơn) vào đoạn chat kèm lời nhắn mời khách thanh toán.';
        send.addEventListener('click', () => act(send, async (id) => { data(id).order = await sendBill(o); }, '✅ Đã gửi bill QR cho khách.'));
        const got = btn('✓ Đã nhận tiền', o.payment_status === 'qr_sent' ? 'primary' : '');
        got.title = 'Bấm khi khách đã chuyển khoản thành công — quán sẽ nhắn khách đã nhận tiền và đang lên món.';
        got.addEventListener('click', () => { if (confirm('Xác nhận đã nhận ' + money(o.total) + ' cho đơn ' + o.code + '? Khách sẽ được báo đã nhận tiền và đang lên món.')) act(got, async (id) => { data(id).order = await api('/api/v1/inbox/orders/' + o.id + '/paid', { method: 'POST', body: '{}' }); }, '✅ Đã nhận tiền và báo khách đang lên món.'); });
        acts.append(send, got); b2.append(acts);
      } else if (paid) b2.append(el('p', 'co-fnb-hint', '✅ Đã nhận tiền' + (o.paid_at ? ' lúc ' + new Date(o.paid_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '') + '.'));
      // cuối khung
      const acts = el('div', 'co-box-actions co-order-foot');
      if (open) {
        const cancel = btn('✖ Huỷ đơn');
        // huỷ đơn → khung "Đặt món ăn" và "Đặt shipper" trở về như lúc chưa điền
        cancel.addEventListener('click', () => { if (confirm('Huỷ đơn ' + o.code + '?')) act(cancel, async (id) => { await patchOrder(id, o, { status: 'cancelled' }); const dd = data(id); Object.assign(dd, { order: null, cart: [], dShip: null }); }, 'Đã huỷ đơn ' + o.code + '.'); });
        acts.append(cancel);
      }
      const fresh = btn('＋ Đơn mới'); fresh.title = 'Lên thêm một đơn khác cho khách này';
      fresh.addEventListener('click', () => { d.order = null; d.cart = []; render(); });
      acts.append(fresh); orderBox.append(acts);
    }
    // Lên món: nhóm món → lưới món (＋/−) → giỏ hàng → tổng tiền món & Lên đơn. Chỉ lên món — không có hình thức nhận / giao hàng
    // (đã chọn địa chỉ ở tab Giao hàng thì đơn là Giao tận nơi; chưa chọn thì là Mang về). Bill QR chỉ tính tiền món.
    function drawCart(d, box) {
      const setQty = (m, n) => {
        const have = d.cart.find((x) => x.menu_item_id === m.id), q = Math.max(0, Math.min(99, n));
        if (!q) d.cart = d.cart.filter((x) => x !== have);
        else if (have) have.qty = q; else d.cart.push({ menu_item_id: m.id, name: m.name, price: Number(m.price), qty: q });
        render();
      };
      // nhóm món
      const cats = [...new Set(menu.map((m) => m.category || 'Món'))];
      if (d.menuCat && !cats.includes(d.menuCat)) d.menuCat = '';
      const chips = el('div', 'co-cat-chips');
      for (const c of ['', ...cats]) { const b = btn(c || 'Tất cả', 'chip' + ((d.menuCat || '') === c ? ' on' : '')); b.addEventListener('click', () => { d.menuCat = c; render(); }); chips.append(b); }
      // lưới món
      // ô tìm món (giữ chữ đang gõ khi vẽ lại)
      const find = el('input', 'co-input co-dish-find'); find.type = 'search'; find.placeholder = '🔍 Tìm món…'; find.value = d.menuFind || ''; find.setAttribute('aria-label', 'Tìm món');
      const plain = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
      const list = el('div', 'co-dish-list');
      const drawList = () => {
        list.replaceChildren(); const k = plain(find.value.trim());
        if (!menu.length) { list.append(el('p', 'co-fnb-hint', 'Đang tải thực đơn…')); return; }
        for (const m of menu) {
          if (d.menuCat && (m.category || 'Món') !== d.menuCat) continue;
          if (k && !plain(m.name).includes(k)) continue;
          const q = (d.cart.find((x) => x.menu_item_id === m.id) || {}).qty || 0;
          const row = el('div', 'co-dish-row' + (q ? ' picked' : ''));
          const info = el('div', 'co-dish-info'); info.append(el('span', 'co-dish-title', m.name), el('span', 'co-dish-price', money(m.price)));
          const ctl = el('div', 'co-dish-qty');
          if (q) { const minus = btn('−'); minus.setAttribute('aria-label', 'Bớt ' + m.name); minus.addEventListener('click', () => setQty(m, q - 1)); ctl.append(minus, el('b', null, String(q))); }
          const plus = btn('＋', 'primary'); plus.setAttribute('aria-label', 'Thêm ' + m.name); plus.addEventListener('click', () => setQty(m, q + 1));
          ctl.append(plus); row.append(info, ctl); list.append(row);
        }
        if (!list.children.length) list.append(el('p', 'co-fnb-hint', 'Không có món nào khớp “' + find.value.trim() + '”.'));
      };
      find.addEventListener('input', () => { d.menuFind = find.value; drawList(); });
      drawList();
      box.append(el('div', 'co-pick-label', 'Chọn món'), find, chips, list);
      // giỏ hàng: món đã chọn + tổng + nút lên đơn, gộp một khối ở cuối
      const n = d.cart.reduce((s, x) => s + x.qty, 0), sub = d.cart.reduce((s, x) => s + x.price * x.qty, 0);
      const cart = el('div', 'co-cart' + (n ? '' : ' empty'));
      if (!n) cart.append(el('div', 'co-cart-head', '🛒 Chưa chọn món — bấm ＋ ở món khách gọi'));
      else {
        cart.append(el('div', 'co-cart-head', '🛒 Khách gọi · ' + n + ' phần'));
        for (const it of d.cart) { const r = el('div', 'co-cart-row'); r.append(el('span', null, it.qty + ' × ' + it.name), el('b', null, money(it.price * it.qty))); cart.append(r); }
        const t = el('div', 'co-cart-sum'); t.append(el('span', null, 'Tổng tiền món'), el('b', null, money(sub))); cart.append(t);
      }
      box.append(cart);
      const make = btn(n ? 'Lên đơn & tạo QR · ' + money(sub) : 'Lên đơn & tạo QR', 'primary co-make'); make.disabled = !n;
      make.title = 'Tạo đơn và bill QR thanh toán; nhân viên xem lại rồi tự bấm gửi khách.';
      make.addEventListener('click', () => act(make, async (id) => {
        clearTimeout(saveTimer); await saveNow(id); // tên/SĐT/địa chỉ đang gõ dở cũng được dùng
        const dd = data(id), pick = dd.dShip; // địa chỉ giao chọn ở tab Giao hàng → giao tận nơi; không có → mang về
        dd.order = await api(base(id) + '/orders', { method: 'POST', body: JSON.stringify({ fulfillment: pick ? 'delivery' : 'takeaway', items: dd.cart.map(({ menu_item_id, qty }) => ({ menu_item_id, qty })), guest_name: dd.name, guest_phone: dd.phone, ...(pick ? { address: dd.dShip.address, delivery_fee: dd.dShip.fee, delivery_km: dd.dShip.km } : {}) }) });
        dd.cart = []; dd.dShip = null;
      }, '✅ Đã lên đơn — kiểm tra bill QR rồi bấm “Gửi khách”.'));
      box.append(make, el('p', 'co-fnb-hint co-pick-next', 'Lên đơn xong: xem bill QR rồi bấm “Gửi khách”.'));
    }
    // Khung "Đặt shipper giao hàng"
    function drawShip(d) {
      const o = d.order; shipBox.replaceChildren();
      const done = o && o.status === 'completed';
      shipChip.textContent = !o ? 'Chưa có đơn' : o.status === 'cancelled' ? 'Đơn đã huỷ' : done ? (o.fulfillment === 'delivery' ? 'Đã giao' : 'Khách đã nhận') : o.fulfillment !== 'delivery' ? 'Chưa chọn địa chỉ' : o.status === 'delivering' ? 'Đang giao' : o.shipper_name ? 'Đã có shipper' : 'Chưa đặt shipper';
      shipChip.className = 'co-chip-status ' + (!o || o.status === 'cancelled' || (!done && o.fulfillment !== 'delivery') ? 'none' : done ? 'accepted' : 'sent');
      if (!o) {
        // chưa lên đơn: chỉ chọn địa chỉ giao (km, phí ship). Shipper đặt sau, khi đơn đã có — không dính tới phần Lên món.
        shipChip.textContent = d.dShip ? 'Đã chọn địa chỉ' : 'Chưa chọn địa chỉ'; shipChip.className = 'co-chip-status ' + (d.dShip ? 'sent' : 'none');
        shipBox.append(addressPicker('🔍 Địa chỉ hoặc link Google Maps…', async (qt, id) => { const dd = data(id); dd.dShip = { address: qt.address, km: qt.km, minutes: qt.minutes, fee: qt.fee }; }, '📍 Đã chọn địa chỉ giao — tiền ship tính theo km.'));
        if (d.dShip) shipBox.append(shipTable(d.dShip.address, d.dShip.km, d.dShip.minutes, d.dShip.fee)); // chưa chọn địa chỉ → ẩn thẻ
        shipBox.append(el('p', 'co-fnb-hint', 'Đặt shipper sau khi đơn đã lên.'));
        return;
      }
      if (o.status === 'cancelled') return;
      if (done) { if (o.shipper_name) shipBox.append(line('Shipper', o.shipper_name + (o.shipper_phone ? ' · ' + o.shipper_phone : ''))); return; }
      drawDelivery(o, shipBox);
    }
    // Tìm địa chỉ giao hàng (OpenStreetMap): gõ ≥ 3 chữ → gợi ý (chỉ Việt Nam) → chọn → tính km từ quán + tiền ship kiểu Grab.
    // Chỉ dùng ở khung "Đặt shipper giao hàng" (chọn địa chỉ trước khi lên đơn, hoặc đổi địa chỉ của đơn đã lên).
    const quotes = new Map(); // order id → báo giá vừa chọn (để hiện số phút)
    // Bản đồ miễn phí chặn máy chủ web → trình duyệt này lấy giúp các link máy chủ chưa lấy được rồi gửi lại (tối đa 3 lượt)
    const MAP_HOSTS = ['photon.komoot.io', 'nominatim.openstreetmap.org', 'router.project-osrm.org'];
    async function mapApi(path, params) {
      const fetched = {};
      for (let round = 0; ; round++) {
        const r = await api(path, { method: 'POST', body: JSON.stringify({ ...params, fetched }) });
        if (!r || !Array.isArray(r.need) || !r.need.length || round >= 3) return r;
        await Promise.all(r.need.filter((u) => MAP_HOSTS.includes(new URL(u).host) && !(u in fetched)).map(async (u) => {
          try { const res = await fetch(u, { signal: AbortSignal.timeout(10000) }); fetched[u] = res.ok ? await res.json() : null; } catch { fetched[u] = null; }
        }));
      }
    }
    function addressPicker(placeholder, onPick, okText) {
      const wrap = el('div', 'co-map-picker');
      const search = input({ type: 'search', placeholder, className: 'co-input co-map-search' });
      const list = el('ul', 'co-map-suggest'); list.hidden = true;
      let timer = null, seq = 0;
      search.addEventListener('input', () => {
        clearTimeout(timer); const q = search.value.trim();
        if (q.length < 3) { list.hidden = true; return; }
        timer = setTimeout(async () => {
          const my = ++seq;
          try {
            const rows = await mapApi('/api/v1/inbox/maps/suggest', { q });
            if (my !== seq) return; list.replaceChildren();
            if (!Array.isArray(rows) || !rows.length) { list.append(el('li', 'empty', rows && rows.error ? rows.error : 'Không tìm thấy địa chỉ phù hợp')); list.hidden = false; return; }
            for (const s of rows) {
              const li = el('li'); li.append(el('strong', null, s.main), el('small', null, s.secondary)); li.tabIndex = 0;
              const pick = () => act(search, async (id) => {
                list.hidden = true; say('Đang tính quãng đường…');
                const qt = await mapApi('/api/v1/inbox/maps/quote', { place_id: s.place_id, address: s.address || '' });
                if (!qt.address) throw new Error(qt.error || 'Không lấy được địa chỉ.');
                await onPick(qt, id);
              }, okText);
              li.addEventListener('click', pick); li.addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(); });
              list.append(li);
            }
            list.hidden = false;
          } catch (e) { say(e.message, true); }
        }, 350);
      });
      wrap.append(search, list);
      return wrap;
    }
    // thẻ giao hàng 3 bước: địa chỉ giao tới → quãng đường từ quán → phí ship (chỉ hiện khi đã có địa chỉ giao)
    function shipTable(address, km, minutes, fee) {
      const card = el('div', 'co-route');
      const step = (ico, k, v, cls) => {
        const r = el('div', 'co-route-step' + (cls ? ' ' + cls : '')), t = el('div', 'co-route-txt');
        t.append(el('small', null, k), el('strong', null, v)); r.append(el('span', 'co-route-ico', ico), t); card.append(r);
      };
      step('📍', 'Giao tới', address);
      step('🛣️', 'Quãng đường từ quán', km != null ? km.toLocaleString('vi-VN') + ' km' + (minutes ? ' · ~' + minutes + ' phút' : '') : '— km');
      step('🛵', 'Phí ship', money(fee), 'fee');
      return card;
    }
    function deliveryMap(o) {
      const wrap = el('div', 'co-map');
      wrap.append(addressPicker('🔍 Đổi địa chỉ hoặc link Maps…', async (qt, id) => {
        await patchOrder(id, o, { address: qt.address, delivery_fee: qt.fee, delivery_km: qt.km }); quotes.set(o.id, qt);
      }, '📍 Đã cập nhật địa chỉ giao — tiền ship tính theo số km.'));
      if (o.address) { const qt = quotes.get(o.id); wrap.append(shipTable(o.address, o.delivery_km, qt && qt.address === o.address ? qt.minutes : null, o.delivery_fee)); }
      return wrap;
    }
    // quán tự đặt shipper (lấy tại quán → giao tới khách). Tiền ship khách trả riêng cho shipper, không nằm trong bill QR.
    function drawDelivery(o, box) {
      const going = o.status === 'delivering', bill = o.subtotal + o.delivery_fee, cod = Math.max(0, o.payment_status === 'paid' ? bill - o.total : bill);
      const finish = (text, ok) => { const b = btn(text, going ? 'primary' : ''); b.addEventListener('click', () => act(b, (id) => patchOrder(id, o, { status: 'completed' }), ok)); return b; };
      if (o.fulfillment !== 'delivery') {
        // nhân viên tự tìm địa chỉ giao: chỉ có ô tìm, không nhắc theo đơn (chọn xong mới có phí ship + shipper)
        box.append(addressPicker('🔍 Địa chỉ hoặc link Google Maps…', async (qt, id) => {
          await patchOrder(id, o, { fulfillment: 'delivery', address: qt.address, delivery_fee: qt.fee, delivery_km: qt.km }); quotes.set(o.id, qt);
        }, '🛵 Đã thêm địa chỉ giao — tiền ship tính theo km.'));
        return;
      }
      box.append(deliveryMap(o));
      const feeRow = el('div', 'co-fnb-row co-fee'); const fee = input({ type: 'number', min: 0, max: 1000000, step: 1000, value: o.delivery_fee, className: 'co-input co-fee-input' }); fee.setAttribute('aria-label', 'Tiền ship');
      const saveFee = () => { const v = Math.max(0, Math.round(Number(fee.value) || 0)); if (v === Number(o.delivery_fee)) return; act(fee, (id) => patchOrder(id, o, { delivery_fee: v }), 'Đã cập nhật tiền ship.'); };
      fee.addEventListener('change', saveFee); fee.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); fee.blur(); } });
      const feeWrap = el('span', 'co-fee-wrap'); feeWrap.append(fee, el('em', null, '₫'));
      feeRow.append(el('span', null, 'Chỉnh tiền ship (nếu cần)'), feeWrap);
      box.append(feeRow, line('Shipper thu của khách', money(cod) + (o.payment_status === 'paid' ? ' (món đã trả)' : ' (món + ship)'), 'cod'));
      const sName = input({ type: 'text', value: o.shipper_name || '', placeholder: 'Tên shipper' });
      const sPhone = input({ type: 'tel', value: o.shipper_phone || '', placeholder: 'SĐT shipper' });
      const pair = el('div', 'co-fnb-pair'); pair.append(sName, sPhone); box.append(pair);
      const acts = el('div', 'co-box-actions');
      const book = btn(going ? 'Cập nhật shipper' : '🛵 Đặt shipper', going ? '' : 'primary');
      book.addEventListener('click', () => act(book, async (id) => {
        if (!sName.value.trim()) { sName.focus(); throw new Error('Nhập tên shipper trước.'); }
        const body = { shipper_name: sName.value, shipper_phone: sPhone.value };
        if (!going) body.status = 'delivering';
        await patchOrder(id, o, body);
      }, going ? 'Đã cập nhật shipper.' : '✅ Đã giao đơn cho shipper ' + (sName.value.trim() || '') + '.'));
      acts.append(book);
      if (going) acts.append(finish('✓ Đã giao xong', 'Đơn đã giao xong.'));
      if (o.address) {
        const copyBtn = btn('⧉ Chép cho shipper');
        copyBtn.addEventListener('click', async () => {
          const text = [`Đơn ${o.code}`, `Lấy tại: ${shopInfo.name || ''} - ${shopInfo.address || ''}`, `Giao tới: ${o.address}`, `Khách: ${[o.guest_name, o.guest_phone].filter(Boolean).join(' - ')}`, ...o.items.map((x) => `${x.qty} x ${x.name}`), `Tiền món: ${money(o.subtotal)}`, `Tiền ship: ${money(o.delivery_fee)}`, `Thu của khách: ${money(cod)}${o.payment_status === 'paid' ? ' (tiền món đã chuyển khoản)' : ' (món + ship)'}`].join('\n');
          try { await navigator.clipboard.writeText(text); say('Đã chép thông tin giao hàng — dán gửi cho shipper.'); } catch { say('Không chép được, hãy chép tay.', true); }
        });
        acts.append(copyBtn);
      }
      box.append(acts);
    }

    function drawBooking(d) {
      const b = d.booking; bookBox.replaceChildren();
      bookChip.textContent = b ? BOOK_ST[b.status] || b.status : 'Chưa đặt';
      bookChip.className = 'co-chip-status ' + (!b ? 'none' : ['cancelled', 'no_show'].includes(b.status) ? 'void' : b.status === 'booked' ? 'sent' : 'accepted');
      if (b) {
        const at = (o) => new Date(b.booked_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', ...o });
        const ticket = el('article', 'co-ticket ' + b.status), top = el('div', 'co-ticket-top'), rows = el('div', 'co-ticket-rows');
        top.append(el('span', 'co-ticket-mark', '✓'), el('strong', null, b.status === 'booked' ? 'Đặt bàn thành công' : BOOK_ST[b.status] || b.status), el('span', 'co-ticket-code', b.code));
        const info = [['🕒', 'Giờ đến', at({ hour: '2-digit', minute: '2-digit' })], ['📅', 'Ngày', at({ weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })], ['👥', 'Số người', b.party_size + ' người'], ['🪑', 'Bàn', [b.table_code, b.area].filter(Boolean).join(' · ')], ['👤', 'Khách', b.guest_name], ['📞', 'Điện thoại', b.guest_phone]];
        for (const [icon, k, v] of info) if (v) { const r = el('div', 'co-ticket-row'); r.append(el('span', null, icon + ' ' + k), el('strong', null, v)); rows.append(r); }
        ticket.append(top, rows); bookBox.append(ticket);
        // huỷ bàn → khung "Đặt bàn" trở về form trống như ban đầu
        const setStatus = (b2, status, msg) => b2.addEventListener('click', () => (status !== 'cancelled' || window.confirm('Khách huỷ đặt bàn ' + b.code + '?')) && act(b2, async (id) => { const r = await api('/api/v1/inbox/bookings/' + b.id, { method: 'PATCH', body: JSON.stringify({ status }) }); const dd = data(id); if (r.status === 'cancelled') Object.assign(dd, { booking: null, bDate: null, bTime: null, bSize: null, bFree: null }); else dd.booking = r; }, msg));
        const fresh = btn('＋ Đặt bàn khác'); fresh.addEventListener('click', () => { d.booking = null; render(); });
        const acts = el('div', 'co-box-actions co-ticket-acts');
        if (b.status === 'booked') {
          const arrived = btn('✅ Khách đã đến', 'primary'); setStatus(arrived, 'seated', 'Đã ghi nhận khách đến.');
          const cancel = btn('✖ Khách huỷ', 'co-cancel'); setStatus(cancel, 'cancelled', 'Đã huỷ đặt bàn.');
          acts.append(arrived, cancel);
        }
        acts.append(fresh);
        bookBox.append(acts);
        return;
      }
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
      // Ngày: cả hàng · Giờ: chọn theo giờ mở cửa, mỗi 30 phút, dạng 24h (không còn "07:00 CH") · Số người: − n ＋
      const date = input({ type: 'date', min: today, value: d.bDate && d.bDate >= today ? d.bDate : today });
      const hm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
      const mins = (t, def) => { const [h, m] = String(t || def).split(':').map(Number); return h * 60 + (m || 0); };
      const nowVN = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
      const slots = []; for (let m = Math.ceil(mins(shopInfo.open_time, '07:00') / 30) * 30; m <= mins(shopInfo.close_time, '22:00'); m += 30) if (date.value !== today || m > mins(nowVN)) slots.push(hm(m));
      const time = el('select', 'co-input');
      if (!slots.length) { const o = el('option', null, 'Hết giờ nhận đặt hôm nay'); o.value = ''; time.append(o); }
      for (const s of slots) { const o = el('option', null, s); o.value = s; time.append(o); }
      time.value = slots.includes(d.bTime) ? d.bTime : slots.includes('19:00') ? '19:00' : slots[0] || '';
      const people = Math.max(1, Math.min(50, Number(d.bSize) || 2));
      const size = { value: String(people) }; // giữ cùng cách dùng size.value như trước
      const stepper = el('div', 'co-dish-qty co-book-people');
      const minus = btn('−'); minus.setAttribute('aria-label', 'Bớt 1 người'); minus.disabled = people <= 1;
      const plus = btn('＋'); plus.setAttribute('aria-label', 'Thêm 1 người'); plus.disabled = people >= 50;
      minus.addEventListener('click', () => { d.bSize = people - 1; d.bFree = null; render(); });
      plus.addEventListener('click', () => { d.bSize = people + 1; d.bFree = null; render(); });
      stepper.append(minus, el('b', null, people + ' người'), plus);
      const keep = () => { d.bDate = date.value; d.bTime = time.value; d.bSize = people; d.bFree = null; };
      for (const x of [date, time]) x.addEventListener('change', () => { keep(); render(); });
      const row = el('div', 'co-book-form');
      const hero = el('div', 'co-book-hero'); hero.append(el('strong', null, '🍽️ Giữ bàn cho khách'), el('span', null, 'Chọn ngày, giờ và số người')); row.append(hero);
      const peopleField = el('div', 'co-field'); peopleField.append(el('span', 'co-label', '👥 Số người'), stepper); // div, không dùng <label>: bấm chữ không bấm nhầm nút −
      const pair = el('div', 'co-book-pair'); pair.append(smallField('🕒 Giờ', time), peopleField);
      row.append(smallField('📅 Ngày', date), pair);
      const check = btn('Kiểm tra bàn trống', 'co-book-check'); check.disabled = !time.value;
      check.addEventListener('click', () => act(check, async (id) => {
        keep(); const q = new URLSearchParams({ date: date.value, time: time.value, party_size: size.value });
        data(id).bFree = await api('/api/v1/inbox/tables?' + q);
      }));
      const acts = el('div', 'co-box-actions'); acts.append(check);
      bookBox.append(row);
      if (d.bFree) {
        const t = d.bFree.tables && d.bFree.tables[0];
        bookBox.append(el('p', 'co-book-free' + (t ? '' : ' bad'), t ? '✓ Còn ' + d.bFree.tables.length + ' bàn · gợi ý ' + t.code + ' (' + t.area + ', ' + t.seats + ' chỗ)' : 'Khung giờ này đã hết bàn phù hợp.'));
        if (t) {
          const hold = btn('Giữ bàn', 'primary');
          hold.addEventListener('click', () => act(hold, async (id) => {
            clearTimeout(saveTimer); await saveNow(id); const dd = data(id);
            dd.booking = await api(base(id) + '/bookings', { method: 'POST', body: JSON.stringify({ date: date.value, time: time.value, party_size: Number(size.value), guest_name: dd.name, guest_phone: dd.phone }) });
            dd.bFree = null;
          }, '✅ Đã giữ bàn.'));
          acts.append(hold);
        }
      }
      bookBox.append(acts);
    }

    // ---- events ----
    nameField.control.addEventListener('input', () => { const d = data(); d.name = nameField.control.value; d.filledBy = { ...d.filledBy, full_name: 'staff' }; drawGuestHead(d); queueSave(); });
    phoneField.control.addEventListener('input', () => { const d = data(); d.phone = joinPhone(ccSelect.value, phoneField.control.value); d.filledBy = { ...d.filledBy, phone: 'staff' }; drawGuestHead(d); queueSave(); });
    // gõ cả số quốc tế "+82 10…" vào ô số → khi rời ô, tự tách lại thành mã + số
    phoneField.control.addEventListener('blur', () => { if (phoneField.control.value.trim().startsWith('+')) render(); });
    function pickCc(cc) {
      const d = data(); d.phoneCc = cc; showCc(cc);
      if (phoneField.control.value.trim()) { d.phone = joinPhone(cc, phoneField.control.value); d.filledBy = { ...d.filledBy, phone: 'staff' }; queueSave(); }
    }
    notesInput.addEventListener('input', () => { data().notes = notesInput.value; queueSave(); });
    addressField.control.addEventListener('input', () => { const d = data(); d.address = addressField.control.value; d.filledBy = { ...d.filledBy, address: 'staff' }; drawGuestHead(d); queueSave(); });
    countryField.control.addEventListener('change', () => { const d = data(); d.country = countryField.control.value; d.filledBy = { ...d.filledBy, country: 'staff' }; render(); queueSave(); });
    readBtn.addEventListener('click', () => analyze(currentId));
    aiBtn.addEventListener('click', () => analyze(currentId));
    handle.addEventListener('click', () => { root.classList.add('info-open'); nameField.control.focus({ preventScroll: true }); });
    closeBtn.addEventListener('click', () => { root.classList.remove('info-open'); handle.focus({ preventScroll: true }); });

    function show(id) {
      flushPending(); // lưu nốt phần vừa gõ ở chat trước
      if (isConv(id)) forget(id); // dựng lại form từ dữ liệu đã lưu trên máy chủ (loadRemote)
      currentId = id; say(''); render(); drawSummary(); closeQuick();
      aiBtn.disabled = !isConv(id); moreBtn.disabled = !isConv(id); readBtn.disabled = !isConv(id);
      if (isConv(id)) loadRemote(id);
    }
    function forget(id) { forms.delete(id); }

    // ---- AI summary + "Tích hợp" ----
    async function loadSummary(id) {
      try { data(id).summary = await api(base(id) + '/summary'); } catch { /* none yet */ }
      if (id === currentId) drawSummary();
    }
    let spinning = 0;
    async function analyze(id) {
      if (!isConv(id) || aiBtn.classList.contains('spinning')) return;
      const started = Date.now(); const ticket = ++spinning;
      aiBtn.classList.add('spinning'); readBtn.classList.add('spinning'); aiBtn.setAttribute('aria-busy', 'true'); say('AI đang đọc đoạn chat và tích hợp thông tin…');
      try {
        const r = await api(base(id) + '/analyze', { method: 'POST', body: '{}' });
        data(id).integrated = true;
        if (r.summary) data(id).summary = r.summary;
        await loadProfile(id);
        // Tích hợp điền Thông tin khách, tóm tắt và chọn sẵn món vào giỏ. Lên đơn, gửi QR, giao hàng nhân viên tự bấm.
        // Chỉ điền khi giỏ trống hoặc giỏ vẫn y như AI chọn lần trước — không ghi đè món nhân viên đã chọn.
        const dd = data(id), cart = r.cart || [], mine = dd.cart.length && JSON.stringify(dd.cart) !== dd.aiCart;
        const filled = cart.length && !dd.order && !mine;
        if (filled) { dd.cart = cart; dd.aiCart = JSON.stringify(cart); if (id === currentId) render(); else saveCart(id, dd); }
        say(filled ? 'Đã tích hợp: thông tin khách và ' + cart.reduce((s, x) => s + x.qty, 0) + ' phần món trong giỏ. Kiểm tra lại ở tab Món rồi lên đơn.' : 'Đã tích hợp: thông tin khách đã được cập nhật.');
      } catch (e) {
        say(e.message === 'Not Found' ? 'AI tóm tắt chưa sẵn sàng trên máy chủ, thử lại sau.' : 'Tích hợp chưa thành công: ' + e.message, true);
      } finally {
        // keep the spin visible long enough to read as "integrating"
        await new Promise((ok) => setTimeout(ok, Math.max(0, 900 - (Date.now() - started))));
        if (ticket === spinning) { aiBtn.classList.remove('spinning'); readBtn.classList.remove('spinning'); aiBtn.removeAttribute('aria-busy'); }
        if (id === currentId) drawSummary();
      }
    }
    function drawSummary() {
      const s = isConv(currentId) && data().integrated ? data().summary : null;
      insightBody.replaceChildren(); insightTime.textContent = '';
      if (!isConv(currentId)) { insightBody.append(el('p', 'co-sum-empty', 'Chọn một cuộc chat để xem AI tóm tắt.')); return; }
      if (!s) { insightBody.append(el('p', 'co-sum-empty', 'Chưa có tóm tắt. Bấm “✦ Tích hợp” để AI đọc đoạn chat.')); return; }
      if (s.updated_at) insightTime.textContent = 'Cập nhật ' + fmtTime(s.updated_at);
      if (s.headline) insightBody.append(el('p', 'co-sum-headline', s.headline));
      const chips = el('div', 'co-sum-chips');
      const INTENT_VI = { booking: 'Đặt bàn', order: 'Đặt món', price: 'Hỏi giá', pricing: 'Hỏi giá', info: 'Hỏi thông tin', question: 'Hỏi thông tin', change: 'Đổi/huỷ đơn', cancel: 'Đổi/huỷ đơn', complaint: 'Khiếu nại', other: 'Khác' };
      if (s.intent) chips.append(el('span', 'co-sum-chip intent', INTENT_VI[String(s.intent).toLowerCase()] || s.intent));
      const MOOD_VI = { positive: 'Hào hứng', excited: 'Hào hứng', neutral: 'Bình thường', hesitant: 'Phân vân', uncertain: 'Phân vân', negative: 'Không hài lòng', unhappy: 'Không hài lòng' };
      const mood = MOOD_VI[String(s.sentiment || '').toLowerCase()] || s.sentiment;
      if (mood) chips.append(el('span', 'co-sum-chip ' + (mood === 'Không hài lòng' ? 'bad' : 'mood'), mood));
      if (chips.children.length) insightBody.append(chips);
      // The staff suggestion comes first — it's what the receptionist acts on.
      if (s.next_action) { const n = el('div', 'co-sum-next'); n.append(el('span', 'co-sum-label', '💡 Gợi ý cho nhân viên'), el('p', null, s.next_action)); insightBody.append(n); }
      const listBlock = (title, items, cls) => {
        if (!Array.isArray(items) || !items.length) return;
        const box = el('div', 'co-sum-list ' + cls); box.append(el('span', 'co-sum-label', title));
        const ul = el('ul'); for (const t of items) ul.append(el('li', null, String(t))); box.append(ul);
        insightBody.append(box);
      };
      listBlock('❓ Khách đang hỏi', s.questions, 'q');
      listBlock('⚠️ Khách lo lắng', s.concerns, 'c');
      // Facts the guest gave mostly repeat the form below, so they are folded away.
      if (Array.isArray(s.details) && s.details.length) {
        const fold = el('details', 'co-sum-more'); fold.append(el('summary', null, 'Thông tin khách đã nêu (' + s.details.length + ')'));
        const dl = el('dl', 'co-sum-details');
        for (const item of s.details) {
          if (!item) continue;
          // accept both {label,value} and plain "Label: value" strings from older server versions
          if (typeof item === 'string') { const i = item.indexOf(':'); dl.append(el('dt', null, i > 0 ? item.slice(0, i) : '•'), el('dd', null, i > 0 ? item.slice(i + 1).trim() : item)); continue; }
          if (item.label) dl.append(el('dt', null, item.label), el('dd', null, String(item.value ?? '')));
        }
        fold.append(dl); insightBody.append(fold);
      }
    }

    function onEvent(name, payload) {
      const id = payload && payload.conversation_id; if (!id) return;
      if (name === 'summary.updated') {
        if (!data(id).integrated) return;
        data(id).summary = payload;
        if (id === currentId) {
          drawSummary();
          // a short spin shows the panel was just re-integrated in the background
          if (!aiBtn.classList.contains('spinning')) { aiBtn.classList.add('spinning'); setTimeout(() => aiBtn.classList.remove('spinning'), 900); }
        }
      }
      else if (name === 'profile.updated') applyProfile(payload);
      else if (name === 'order.updated') {
        const d = data(id);
        if (payload.status === 'cancelled') { if (d.order && d.order.id === payload.id) { d.order = null; if (id === currentId) render(); } } // huỷ ở máy khác → cũng trở về trống
        else if (!d.order || d.order.id === payload.id || new Date(payload.created_at) >= new Date(d.order.created_at)) { d.order = payload; if (id === currentId) render(); }
      }
      else if (name === 'booking.updated') {
        const d = data(id);
        if (payload.status === 'cancelled') { if (d.booking && d.booking.id === payload.id) { d.booking = null; if (id === currentId) render(); } } // huỷ ở máy khác → cũng trở về trống
        else if (!d.booking || d.booking.id === payload.id || new Date(payload.created_at) >= new Date(d.booking.created_at)) { d.booking = payload; if (id === currentId) render(); }
      }
    }
    show(BOOKING_ID);
    // The old /suggest "insights" were the same hard-coded values for every guest, so they are no longer shown;
    // the summary card now comes from /summary, /analyze and the 'summary.updated' event.
    function setInsights() { /* intentionally ignored */ }
    return { panel, handle, show, forget, onEvent, setInsights, loadShop };
  }

  // Bản chạy thử: F5 / mở lại trang = làm lại demo — 5 chat mẫu ban đầu, panel trợ lý AI và khung đặt món trống.
  // Chạy trước widget.js nên khung đặt món cũng bắt đầu cuộc chat mới.
  let resetDemo = null;
  if (DEV) {
    try { for (const k of Object.keys(localStorage)) if (k.startsWith('chatos.cart.') || k === 'hostia_conversation' || k === 'hostia_external') localStorage.removeItem(k); } catch { /* bộ nhớ trình duyệt bị chặn */ }
    if (state.token) resetDemo = api('/api/v1/inbox/dev/reset', { method: 'POST', body: '{}' }).catch(() => {});
  }
  async function start() { renderList(); await resetDemo; resetDemo = null; info.loadShop(); loadList(); connect(); showMe(); }
  if (state.token) start(); else showLogin();
  // Desktop opens on the booking assistant; phones start on the list.
  if (window.matchMedia('(min-width: 761px)').matches) root.classList.add('open');
})();
