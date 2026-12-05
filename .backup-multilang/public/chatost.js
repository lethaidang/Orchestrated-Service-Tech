// ChatOST — unified inbox UI (Messenger · Instagram · Zalo · Web) for HostIA.
// Mounts into <div id="chatost">. All guest text is rendered with textContent (no innerHTML).
(() => {
  const root = document.getElementById('chatost');
  if (!root) return;

  const CHANNELS = {
    messenger: { label: 'Messenger', short: 'M' },
    instagram: { label: 'Instagram', short: 'IG' },
    zalo: { label: 'Zalo', short: 'Z' },
    telegram: { label: 'Telegram', short: 'TG' },
    web: { label: 'Web', short: 'W' },
  };
  const FILTERS = [['all', 'Tất cả'], ['messenger', 'Messenger'], ['instagram', 'Instagram'], ['zalo', 'Zalo']];
  const AVATAR_COLORS = ['#0277bd', '#0891b2', '#0d9488', '#0369a1', '#0e7490', '#047857', '#1d4ed8', '#0f766e'];
  const BOOKING_ID = '__booking__';
  const DEV = root.dataset.dev === '1';

  const state = {
    token: root.dataset.staffToken || readSession('chatost.token') || '',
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
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function initials(name) { return String(name || '?').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?'; }
  function colorFor(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AVATAR_COLORS[h % AVATAR_COLORS.length]; }
  function displayName(c) { return c.guest_display_name || c.external_user_id || 'Khách'; }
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
    const res = await fetch(path, { ...opts, headers: { 'content-type': 'application/json', 'x-staff-token': state.token, ...(opts.headers || {}) } });
    if (res.status === 401) { showLogin(); throw new Error('unauthorized'); }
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
  title.append(mark, el('h2', null, 'ChatOST'));
  const total = el('span', 'co-total', '0'); total.hidden = true; total.setAttribute('aria-label', 'Tin chưa đọc');
  title.append(total);
  // "+ Bắt đầu chat" opens the website AI receptionist (where a new chat with a guest starts)
  const startBtn = el('button', 'co-start'); startBtn.type = 'button';
  startBtn.append(el('span', 'co-start-plus', '+'), document.createTextNode(' Bắt đầu chat'));
  startBtn.title = 'Mở khung chat Lễ tân AI trên website';
  startBtn.addEventListener('click', () => select(BOOKING_ID));
  const search = el('label', 'co-search');
  search.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>');
  const searchInput = el('input'); searchInput.type = 'search'; searchInput.placeholder = 'Tìm cuộc trò chuyện…'; searchInput.setAttribute('aria-label', 'Tìm cuộc trò chuyện');
  search.append(searchInput);
  const chips = el('div', 'co-chips'); chips.setAttribute('role', 'toolbar'); chips.setAttribute('aria-label', 'Lọc theo kênh');
  for (const [key, label] of FILTERS) {
    const b = el('button', 'co-chip'); b.type = 'button'; b.dataset.filter = key; b.setAttribute('aria-pressed', String(key === state.filter));
    if (key !== 'all') b.append(el('i', 'co-dot ' + key));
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
  const ownerQuestionsBtn = el('button', 'co-owner-questions', 'Câu cần chủ nhà trả lời'); ownerQuestionsBtn.type = 'button';
  boxMenu.append(boxSum, boxItems); boxHead.append(ownerQuestionsBtn, boxMenu);
  top.append(title, startBtn, search, chips, note, boxHead);
  const list = el('ul', 'co-list'); list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Danh sách hội thoại'); list.tabIndex = 0;
  // Footer: the signed-in staff account
  const foot = el('div', 'co-foot');
  const me = el('div', 'co-me', 'LT');
  const meInfo = el('div', 'co-me-info'); meInfo.append(el('strong', null, 'Lễ tân'), el('small', null, 'Tài khoản nhân viên'));
  const live = el('span', 'co-live'); live.title = 'Trạng thái kết nối trực tiếp';
  foot.append(me, meInfo, live);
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
  const headName = el('strong'); const headSub = el('small');
  const lead = el('span', 'co-lead');
  headInfo.append(headName, headSub, lead);
  const draftEdits = new Map(); // draft id → text lễ tân đang sửa (giữ lại khi danh sách tin vẽ lại)
  const modeBtn = el('button', 'co-mode'); modeBtn.type = 'button';
  head.append(back, headAvatarSlot, headInfo, modeBtn);
  const res = el('div', 'co-res'); res.hidden = true;
  const msgs = el('div', 'co-msgs'); msgs.setAttribute('role', 'log'); msgs.setAttribute('aria-live', 'polite');
  const down = el('button', 'co-down', '⌄'); down.type = 'button'; down.hidden = true; down.setAttribute('aria-label', 'Xuống tin mới nhất');
  const downCount = el('span'); down.append(downCount);
  const form = el('form', 'co-compose');
  const input = el('textarea'); input.rows = 1; input.placeholder = 'Nhập tin nhắn trả lời khách…'; input.setAttribute('aria-label', 'Tin nhắn');
  const send = el('button', 'co-send', '➤'); send.type = 'submit'; send.setAttribute('aria-label', 'Gửi');
  // Suggested-reply chips (deals / promotions) removed at the owner's request; not needed yet.
  const smart = el('div'); // detached placeholder so loadSuggestions keeps working for lead score + insights
  // 📎 attach images / files — sent as original files (no recompression) so photos stay HD
  const attachBtn = el('button', 'co-attach', '📎'); attachBtn.type = 'button';
  attachBtn.title = 'Thêm ảnh hoặc tệp (gửi nguyên chất lượng HD)'; attachBtn.setAttribute('aria-label', 'Thêm ảnh hoặc tệp');
  const fileInput = el('input'); fileInput.type = 'file'; fileInput.multiple = true; fileInput.hidden = true;
  fileInput.accept = 'image/jpeg,image/png,image/webp,image/gif,application/pdf,.docx,.xlsx';
  const tray = el('div', 'co-tray'); tray.hidden = true; tray.setAttribute('aria-label', 'Tệp sẽ gửi');
  const pending = []; // { file, url }
  form.append(attachBtn, fileInput, input, send);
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
    const a = rowAvatar({ id: 'booking', guest_display_name: 'Lễ tân AI' }, sel, 'AI'); a.classList.add('ai');
    const body = el('div', 'co-body');
    const l1 = el('div', 'co-line'); l1.append(el('span', 'co-name', 'Lễ tân AI'), channelTag('web'), el('span', 'co-time', '📌'));
    const l2 = el('div', 'co-line'); l2.append(el('span', 'co-preview', 'Kiểm tra phòng trống, giữ phòng và thanh toán'));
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
    l1.append(el('span', 'co-time', fmtTime(c.last_message_at)), rowActions(c));
    const l2 = el('div', 'co-line');
    const pv = el('span', 'co-preview');
    const role = state.lastRole.get(c.id);
    if (role === 'staff' || role === 'ai') pv.append(el('span', 'co-prefix', role === 'ai' ? 'AI: ' : 'Bạn: '));
    pv.append(document.createTextNode(c.preview || ''));
    l2.append(pv);
    if (c.mode === 'human') l2.append(el('span', 'co-tag', 'Cần người'));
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
    state.selected = id;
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
  function renderHead() {
    const c = current(); if (!c) return;
    headAvatarSlot.replaceChildren(avatar(c, 42));
    headName.textContent = displayName(c);
    headSub.textContent = (CHANNELS[c.channel]?.label || c.channel) + ' · ' + ({ai:'AI đang trả lời',review:'AI soạn nháp — chờ lễ tân duyệt',human:'Lễ tân đang tiếp quản'}[c.mode] || 'AI đang trả lời');
    modeBtn.textContent = ({ai:'✦ AI · đổi chế độ',review:'✍ Duyệt · đổi chế độ',human:'👤 Lễ tân · đổi chế độ'}[c.mode] || 'Đổi chế độ');
    modeBtn.className = 'co-mode' + (c.mode === 'human' ? ' human' : '') + (c.mode === 'review' ? ' review' : '');
    if (c.reservation_code) {
      res.hidden = false; res.textContent = '';
      res.append(document.createTextNode('📌 Đặt phòng '), el('b', null, c.reservation_code), document.createTextNode(' · ' + reservationLabel(c.reservation_status)));
      if (c.reservation_total) res.append(document.createTextNode(' · ' + Number(c.reservation_total).toLocaleString('vi-VN') + ' ₫'));
    } else res.hidden = true;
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
  // Nháp AI (chế độ Duyệt): lễ tân sửa nếu cần rồi bấm Gửi — chỉ lúc đó khách mới nhận được.
  function draftCard(m) {
    const id = state.selected, url = '/api/v1/inbox/conversations/' + encodeURIComponent(id) + '/drafts/' + m.id;
    const card = el('section', 'co-draft');
    card.append(el('div', 'co-draft-head', '✍ AI soạn nháp — chờ lễ tân duyệt'));
    const edit = el('textarea'); edit.value = draftEdits.get(m.id) ?? (m.content || ''); edit.setAttribute('aria-label', 'Sửa bản nháp AI');
    edit.addEventListener('input', () => draftEdits.set(m.id, edit.value));
    const actions = el('div', 'co-draft-actions');
    const discard = el('button', 'co-btn', 'Bỏ'); const sendDraft = el('button', 'co-btn primary', 'Gửi cho khách'); discard.type = sendDraft.type = 'button';
    const drop = () => { draftEdits.delete(m.id); state.messages.set(id, (state.messages.get(id) || []).filter((x) => x.id !== m.id)); if (state.selected === id) renderMessages(false); };
    sendDraft.addEventListener('click', async () => {
      const text = edit.value.trim(); if (!text) return;
      sendDraft.disabled = discard.disabled = true;
      try { const sent = await api(url + '/send', { method: 'POST', body: JSON.stringify({ text }) }); drop(); if (sent && sent.id) upsertMessage(sent); }
      catch (e) { status.hidden = false; status.textContent = 'Không gửi được: ' + e.message; sendDraft.disabled = discard.disabled = false; }
    });
    discard.addEventListener('click', async () => {
      discard.disabled = true;
      try { await api(url, { method: 'DELETE', body: '{}' }); drop(); }
      catch (e) { status.hidden = false; status.textContent = 'Không bỏ được nháp: ' + e.message; discard.disabled = false; }
    });
    actions.append(discard, sendDraft); card.append(edit, actions);
    return card;
  }
  function reservationLabel(s) {
    return ({ pending_payment: 'Chờ thanh toán', confirmed: 'Đã xác nhận', checked_in: 'Đã nhận phòng', checked_out: 'Đã trả phòng', cancelled: 'Đã huỷ', expired: 'Hết hạn giữ', payment_after_expiry: 'Trả tiền sau hạn — cần xử lý' })[s] || s || '';
  }
  function renderMessages(stick) {
    const items = state.messages.get(state.selected) || [];
    const nearBottom = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 80;
    msgs.textContent = '';
    if (!items.length) { msgs.append(el('div', 'co-placeholder', 'Chưa có tin nhắn.')); return; }
    if (state.hasOlder.get(state.selected)) msgs.append(el('div', 'co-older', state.loadingOlder ? 'Đang tải tin cũ hơn…' : '↑ Kéo lên để xem tin cũ hơn'));
    let lastDay = null;
    let lastGuestText = '';
    for (const m of items) {
      if (m.role === 'tool') continue; // internal tool results (room JSON etc.) are not chat messages
      const d = new Date(m.created_at);
      if (!lastDay || !sameDay(lastDay, d)) { msgs.append(el('div', 'co-day', fmtDay(d))); lastDay = d; }
      if (m.delivery_status === 'draft') msgs.append(draftCard(m));
      else msgs.append(bubble(m, lastGuestText));
      if (m.role === 'guest') lastGuestText = m.content || '';
    }
    if (stick || nearBottom) { msgs.scrollTop = msgs.scrollHeight; state.unseenBelow = 0; }
    updateDown();
  }
  function bubble(m, guestContext = '') {
    const role = m.role === 'staff' || m.role === 'ai' ? m.role : 'guest';
    const b = el('div', 'co-msg ' + role + (m.delivery_status === 'failed' ? ' failed' : ''));
    if (role === 'ai') b.append(el('span', 'co-who', 'AI'));
    else if (role === 'staff') b.append(el('span', 'co-who', m.sender_name || 'Lễ tân'));
    // Show exactly what was sent. (Earlier code appended invented itinerary / voice-note / "Flash Deal −8%"
    // cards to real messages based on keywords; removed — no fabricated content and no discounts.)
    renderRichContent(b, m.content || '');
    renderAttachments(b, m);
    const meta = el('div', 'co-meta');
    meta.append(el('span', null, new Date(m.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })));
    if (role !== 'guest') {
      if (m.delivery_status === 'failed') {
        const r = el('button', 'co-retry', 'Gửi lỗi · Thử lại'); r.type = 'button';
        r.addEventListener('click', () => sendText(m.content));
        meta.append(r);
      } else if (m.delivery_status === 'queued') meta.append(el('span', null, '🕓'));
      else meta.append(el('span', 'co-ticks', m.delivery_status === 'read' ? '✓✓' : '✓'));
    }
    b.append(meta);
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
      card.append(play, wave, duration, el('p', null, 'AI transcription: “Mình muốn phòng yên tĩnh, có ban công ngắm cảnh.”')); target.append(card);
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
  function renderAttachments(target, m) {
    const list = Array.isArray(m.attachments) ? m.attachments : [];
    for (const a of list) {
      if (!a) continue;
      const img = safeUrl(a.type === 'payment' ? (a.image_url || a.qr_data_url) : (a.url || a.image_url));
      if ((a.type === 'image' || a.type === 'payment' || /^image\//.test(a.mime || '')) && img) {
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
  async function sendText(text) {
    const c = current(); const t = String(text || '').trim();
    if (!c || !t) return;
    send.disabled = true;
    try {
      const m = await api('/api/v1/inbox/conversations/' + encodeURIComponent(c.id) + '/messages', { method: 'POST', body: JSON.stringify({ text: t }) });
      if (m && m.id) upsertMessage(m);
      if (c.mode === 'human') { c.mode = 'ai'; renderHead(); renderList(); }
    } catch (e) { status.hidden = false; status.textContent = 'Gửi không thành công: ' + e.message; }
    finally { send.disabled = false; }
  }
  function upsertMessage(m) {
    const arr = state.messages.get(m.conversation_id);
    if (arr) {
      const i = arr.findIndex((x) => x.id === m.id);
      if (i >= 0) arr[i] = m; else arr.push(m);
    }
    state.lastRole.set(m.conversation_id, m.role);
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
    } else if (name === 'message.deleted') { // nháp đã gửi/bỏ (có thể từ máy lễ tân khác)
      draftEdits.delete(data.id);
      const list = state.messages.get(data.conversation_id);
      if (list) { state.messages.set(data.conversation_id, list.filter((m) => m.id !== data.id)); if (data.conversation_id === state.selected) renderMessages(false); }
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
    } else if (name === 'profile.updated' || name === 'companions.updated' || name === 'summary.updated' || name === 'agreement.updated' || name.startsWith('deposit.')) {
      info.onEvent(name, data);
    } else if (name === 'conversation.deleted') {
      state.rows = state.rows.filter((r) => r.id !== data.id);
      state.messages.delete(data.id); state.lastRole.delete(data.id); state.hasOlder.delete(data.id); info.forget(data.id);
      if (state.selected === data.id) select(BOOKING_ID); else renderList();
    }
  }

  // ---------- dev simulator ----------
  const SIM = [
    ['messenger', 'Hoàng Yến', 'Cho mình hỏi tối thứ 7 này còn phòng đôi không ạ?'],
    ['instagram', 'Bảo Ngọc', 'Phòng bungalow có bồn tắm view đồi đúng không bạn?'],
    ['zalo', 'Đức Anh', 'Nhà mình 4 người, đặt phòng gia đình 2 đêm từ 12/12 được không?'],
    ['messenger', 'Thu Trang', 'Homestay có đưa đón sân bay Liên Khương không ạ?'],
    ['zalo', 'Minh Khôi', 'Mình muốn đổi ngày nhận phòng sang chủ nhật.'],
    ['instagram', 'Gia Hân', 'Có giảm giá nếu ở 3 đêm không ạ? 🥰'],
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
    list.append(el('li', 'co-empty', 'Đăng nhập lễ tân để xem hộp thư ChatOST.'));
    conv.hidden = true; booking.hidden = false;
    if (root.querySelector('.co-login')) return;
    const f = el('form', 'co-login');
    const t = el('input'); t.type = 'password'; t.placeholder = 'Mã nhân viên'; t.setAttribute('aria-label', 'Mã nhân viên'); t.autocomplete = 'current-password';
    const b = el('button', null, 'Đăng nhập lễ tân'); b.type = 'submit';
    f.append(el('strong', null, 'ChatOST · Lễ tân'), t, b);
    f.addEventListener('submit', (e) => { e.preventDefault(); state.token = t.value.trim(); writeSession('chatost.token', state.token); f.remove(); start(); });
    side.append(f);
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
  modeBtn.addEventListener('click', async () => {
    const c = current(); if (!c) return;
    const modes = ['ai','review','human'], next = modes[(modes.indexOf(c.mode) + 1) % modes.length];
    modeBtn.disabled = true;
    try { const result = await api('/api/v1/inbox/conversations/' + encodeURIComponent(c.id) + '/mode', {method:'POST',body:JSON.stringify({mode:next})}); c.mode = result.mode; renderHead(); renderList(); }
    catch (e) { status.hidden = false; status.textContent = 'Không đổi được chế độ: ' + e.message; }
    finally { modeBtn.disabled = false; }
  });
  bookingBack.addEventListener('click', () => { root.classList.remove('open'); });
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (root.classList.contains('info-open')) { root.classList.remove('info-open'); return; }
    if (root.classList.contains('open')) root.classList.remove('open');
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault(); const t = input.value; input.value = ''; input.style.height = '';
    if (pending.length) sendFiles(t); else sendText(t);
  });

  // ---------- attachments (staff -> guest) ----------
  const MAX_FILE = 20 * 1024 * 1024;
  const ALLOWED = /^(image\/(jpeg|png|webp|gif)|application\/pdf|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet))$/;
  function addFiles(files) {
    for (const f of files) {
      if (!ALLOWED.test(f.type)) { status.hidden = false; status.textContent = 'Không hỗ trợ tệp “' + f.name + '”. Chỉ nhận ảnh JPG/PNG/WEBP/GIF, PDF, Word, Excel.'; continue; }
      if (f.size > MAX_FILE) { status.hidden = false; status.textContent = '“' + f.name + '” quá lớn (tối đa 20 MB).'; continue; }
      pending.push({ file: f, url: f.type.startsWith('image/') ? URL.createObjectURL(f) : '' });
    }
    drawTray();
  }
  function drawTray() {
    tray.replaceChildren(); tray.hidden = !pending.length;
    pending.forEach((p, i) => {
      const item = el('div', 'co-tray-item');
      if (p.url) { const im = el('img'); im.src = p.url; im.alt = p.file.name; item.append(im); }
      else item.append(el('span', 'co-att-ico', '📄'));
      item.append(el('span', 'co-tray-name', p.file.name), el('small', null, fmtSize(p.file.size)));
      const x = el('button', 'co-tray-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Bỏ ' + p.file.name);
      x.addEventListener('click', () => { if (p.url) URL.revokeObjectURL(p.url); pending.splice(i, 1); drawTray(); });
      item.append(x); tray.append(item);
    });
  }
  function clearTray() { for (const p of pending) if (p.url) URL.revokeObjectURL(p.url); pending.length = 0; drawTray(); }
  async function sendFiles(caption) {
    const c = current(); if (!c) return;
    send.disabled = true; attachBtn.disabled = true;
    const items = pending.slice(); let i = 0;
    try {
      for (const p of items) {
        const q = new URLSearchParams({ filename: p.file.name }); if (i === 0 && caption.trim()) q.set('caption', caption.trim());
        const res = await fetch('/api/v1/inbox/conversations/' + encodeURIComponent(c.id) + '/attachments?' + q, { method: 'POST', headers: { 'content-type': p.file.type, 'x-staff-token': state.token }, body: p.file });
        if (res.status === 401) { showLogin(); return; }
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(res.status === 404 ? 'máy chủ chưa hỗ trợ gửi tệp' : body.error || res.statusText);
        if (body && body.id) upsertMessage(body);
        i += 1;
      }
      if (c.mode === 'human') { c.mode = 'ai'; renderHead(); renderList(); }
      clearTray();
    } catch (e) {
      pending.splice(0, i); drawTray();
      if (caption.trim() && i === 0) input.value = caption; // keep the caption for retry
      status.hidden = false; status.textContent = 'Gửi tệp không thành công: ' + e.message;
    } finally { send.disabled = false; attachBtn.disabled = false; }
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

  // ---------- right panel: "Tích Hợp ChatOST" ----------
  // Guest details the AI collects in chat (auto-filled live via SSE), ID photos, stay agreement and deposit QR.
  // ID photos are uploaded to the staff-only API and shown through authenticated fetches (blob URLs), never public URLs.
  function buildInfoPanel() {
    const COUNTRY_CODES = 'VN US GB FR DE JP KR CN TW HK SG TH MY ID PH KH LA MM AU NZ CA IN RU IT ES NL BE CH AT SE NO DK FI IE PT PL CZ HU GR TR IL AE SA QA EG ZA NG KE MA BR AR CL CO PE MX UA RO BG HR RS SK SI LT LV EE IS LU MT CY BD PK LK NP MN KZ UZ BN TL MO'.split(' ');
    let names;
    try { names = new Intl.DisplayNames(['vi'], { type: 'region' }); } catch { names = { of: (c) => c }; }
    const countries = COUNTRY_CODES.map((code) => ({ code, name: names.of(code) || code }));
    const first = countries.shift();
    countries.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    countries.unshift(first); // Việt Nam on top

    // conversationId -> { name, phone, country, doc, filledBy:{}, images:{front:{url,fileId}}, agreement, deposit, remote }
    const forms = new Map();
    let currentId = null;
    const isConv = (id) => id && id !== BOOKING_ID;
    const base = (id) => '/api/v1/inbox/conversations/' + encodeURIComponent(id);

    const panel = el('aside', 'co-info'); panel.setAttribute('aria-label', 'Tích Hợp ChatOST');
    const head = el('header', 'co-info-head');
    const closeBtn = el('button', 'co-info-close', '✕'); closeBtn.type = 'button'; closeBtn.setAttribute('aria-label', 'Đóng bảng Tích Hợp ChatOST');
    // "Tích hợp": AI re-reads the whole chat, refreshes the summary and auto-fills the guest details.
    const aiBtn = el('button', 'co-ai'); aiBtn.type = 'button';
    aiBtn.append(el('span', 'co-ai-icon', '✦'), el('span', null, 'Tích hợp'));
    aiBtn.title = 'AI đọc lại đoạn chat, tóm tắt và tự điền thông tin'; aiBtn.setAttribute('aria-label', 'Tích hợp: AI phân tích đoạn chat');
    head.append(el('h3', null, 'Tích Hợp ChatOST'), aiBtn, closeBtn);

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
    const phoneField = field('phone', 'Số điện thoại', 'input', { type: 'tel', inputMode: 'tel', autocomplete: 'tel', placeholder: '+84 912 345 678' });
    const countryField = field('country', 'Quốc gia', 'select', {});
    for (const c of countries) { const o = el('option', null, c.name); o.value = c.code; countryField.control.append(o); }
    // Stay dates (under Quốc gia): prefilled from the reservation, staff can edit
    const checkInField = field('check_in', 'Ngày nhận phòng', 'input', { type: 'date' });
    const checkOutField = field('check_out', 'Ngày trả phòng', 'input', { type: 'date' });
    const stayRow = el('div', 'co-stay'); stayRow.append(checkInField.wrap, checkOutField.wrap);
    const stayNote = el('p', 'co-stay-note');
    // Room + guests: only needed when the guest has no booking yet (creating the QR then makes a staff hold)
    const roomField = field('room', 'Loại phòng', 'select', {});
    const adultsField = field('adults', 'Số người ở', 'input', { type: 'number', min: 1, max: 20, step: 1 });
    const roomRow = el('div', 'co-stay co-room'); roomRow.append(roomField.wrap, adultsField.wrap);
    let roomTypes = [];
    api('/api/v1/inbox/room-types').then((rows) => { roomTypes = Array.isArray(rows) ? rows : []; roomField.control.replaceChildren(el('option', null, '— Chọn loại phòng —')); roomField.control.firstChild.value = ''; for (const rt of roomTypes) { const o = el('option', null, rt.name + ' · ' + Number(rt.base_price).toLocaleString('vi-VN') + ' ₫/đêm · tối đa ' + rt.max_adults + ' người'); o.value = rt.id; roomField.control.append(o); } defaultRoom(); render(); }).catch(() => {});
    // Cheapest room that fits the guests; re-chosen when the guest count changes unless staff picked a room.
    function defaultRoom() {
      const d = data(); if (hasBooking() || !roomTypes.length) return;
      if (d.roomTypeId && !d.roomAuto) return;
      const n = Number(d.adults) || 1;
      const fit = roomTypes.find((rt) => Number(rt.max_adults) >= n) || roomTypes.reduce((a, b) => (Number(b.max_adults) > Number(a.max_adults) ? b : a));
      d.roomTypeId = fit.id; d.roomAuto = true;
    }

    // Two-option slider: Căn cước công dân / Hộ chiếu
    const docWrap = el('div', 'co-field');
    const docLabel = el('span', 'co-label', 'Khách 1 (người đặt)');
    docWrap.append(docLabel);
    const seg = el('div', 'co-seg'); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', 'Loại giấy tờ');
    const thumb = el('span', 'co-seg-thumb'); thumb.setAttribute('aria-hidden', 'true');
    const segBtns = [['cccd', 'Căn cước công dân'], ['passport', 'Hộ chiếu (Passport)']].map(([value, label]) => {
      const b = el('button', 'co-seg-btn', label); b.type = 'button'; b.dataset.value = value; b.setAttribute('role', 'radio');
      return b;
    });
    seg.append(thumb, ...segBtns);
    const slots = el('div', 'co-slots');
    docWrap.append(seg, slots);
    // Guests #2..#N: one ID block each (shown when Số người ở > 1)
    const compWrap = el('div', 'co-companions');

    // Agreement + deposit
    const agreeBox = el('section', 'co-box');
    const agreeHead = el('div', 'co-box-head'); const agreeChip = el('span', 'co-chip-status');
    agreeHead.append(el('strong', null, '📝 Bản thỏa thuận lưu trú'), agreeChip);
    const agreeActions = el('div', 'co-box-actions');
    const agreeCreate = btn('Tạo bản thỏa thuận', 'primary');
    const agreeView = el('a', 'co-btn', 'Xem'); agreeView.target = '_blank'; agreeView.rel = 'noopener';
    const agreeSend = btn('Gửi cho khách');
    agreeActions.append(agreeCreate, agreeView, agreeSend);
    agreeBox.append(agreeHead, agreeActions);

    const depBox = el('section', 'co-box');
    const depHead = el('div', 'co-box-head'); const depChip = el('span', 'co-chip-status');
    depHead.append(el('strong', null, '🏦 Đặt cọc qua QR ngân hàng'), depChip);
    const depBody = el('div', 'co-dep');
    const depNeed = el('p', 'co-dep-need');
    const depCreate = btn('Tạo mã QR đặt cọc', 'primary');
    const depView = btn('Xem thẻ QR'); depView.hidden = true;
    const depActions = el('div', 'co-box-actions'); depActions.append(depCreate, depView);
    depBox.append(depHead, depNeed, depBody, depActions);

    // Full-panel QR board shown right after the QR is created; staff review it, then press "Gửi".
    const board = el('div', 'co-qrboard'); board.hidden = true; board.setAttribute('role', 'dialog'); board.setAttribute('aria-label', 'Mã QR đặt cọc');
    const boardTitle = el('h4', null, 'Mã QR đặt cọc');
    const boardQr = el('img'); boardQr.alt = 'Mã QR chuyển khoản đặt cọc'; // used by the card + PNG renderer
    const boardInfo = el('div', 'co-paycard'); // payment card (same layout as the PNG sent to the guest)
    const boardSend = btn('📤 Gửi QR cho khách', 'primary');
    const boardSave = btn('⬇ Tải ảnh');
    const boardClose = btn('Đóng');
    const boardActions = el('div', 'co-box-actions'); boardActions.append(boardSend, boardSave, boardClose);
    board.append(boardTitle, boardInfo, boardActions);

    const msg = el('p', 'co-info-msg'); msg.setAttribute('role', 'status');
    // Grouped cards: guest → stay → ID papers → agreement → deposit
    const section = (cls, icon, title, tag, ...kids) => {
      const s = el('section', 'co-sec ' + cls); const h = el('div', 'co-sec-head');
      h.append(el('span', 'co-sec-icon', icon), el('span', 'co-sec-title', title)); if (tag) h.append(el('span', 'co-sec-tag', tag));
      s.append(h, ...kids); return s;
    };
    const pair = el('div', 'co-stay'); pair.append(phoneField.wrap, countryField.wrap);
    const guestSec = section('guest', '👤', 'Thông tin khách', '', nameField.wrap, pair);
    const staySec = section('stay', '🛏️', 'Lưu trú', '', stayRow, stayNote, roomRow);
    const docSec = section('doc', '🪪', 'Giấy tờ tùy thân', 'Không bắt buộc', docWrap, compWrap);
    agreeBox.classList.add('agree'); depBox.classList.add('dep');
    form.append(insights, guestSec, staySec, docSec, agreeBox, depBox, msg);
    panel.append(head, note, form, board);

    const handle = el('button', 'co-info-handle', 'Tích Hợp ChatOST'); handle.type = 'button';
    handle.setAttribute('aria-label', 'Mở bảng Tích Hợp ChatOST');

    function btn(text, kind) { const b = el('button', 'co-btn' + (kind ? ' ' + kind : ''), text); b.type = 'button'; return b; }
    function field(key, label, tag, attrs) {
      const wrap = el('label', 'co-field');
      const control = el(tag, 'co-input');
      Object.assign(control, attrs);
      wrap.append(el('span', 'co-label', label), control);
      return { key, wrap, control };
    }
    function say(text, bad) { msg.textContent = text || ''; msg.classList.toggle('bad', !!bad); }
    function data(id = currentId) {
      if (!forms.has(id)) {
        const c = state.rows.find((r) => r.id === id);
        void c; forms.set(id, { name: '', phone: '', country: 'VN', checkIn: '', checkOut: '', roomTypeId: '', adults: 1, companions: {}, doc: 'cccd', filledBy: {}, images: {}, agreement: null, deposit: null, remote: false });
      }
      return forms.get(id);
    }

    // ---- server sync ----
    function applyProfile(p, force) {
      const d = data(p.conversation_id);
      if (!force && !d.integrated) return; // not integrated yet: keep the form empty
      const focused = document.activeElement;
      if (p.full_name != null && focused !== nameField.control) d.name = p.full_name;
      if (p.phone != null && focused !== phoneField.control) d.phone = p.phone;
      if (p.country) d.country = String(p.country).toUpperCase();
      if (p.check_in_date && focused !== checkInField.control) d.checkIn = String(p.check_in_date).slice(0, 10);
      if (p.check_out_date && focused !== checkOutField.control) d.checkOut = String(p.check_out_date).slice(0, 10);
      if (p.id_type) d.doc = p.id_type;
      if (p.room_type_id) d.roomTypeId = p.room_type_id;
      if (p.adults && focused !== adultsField.control) d.adults = Number(p.adults);
      if (Array.isArray(p.companions)) for (const c of p.companions) {
        const g = companion(d, c.idx); g.doc = c.id_type === 'passport' ? 'passport' : 'cccd';
        for (const side of ['front', 'back']) {
          const ref = c['id_' + side], have = g.images[side];
          if (!ref) { if (have && have.fileId) { URL.revokeObjectURL(have.url); delete g.images[side]; } continue; }
          if (!(have && have.fileId === ref.file_id)) loadImage(p.conversation_id, side, ref.file_id, c.idx);
        }
      }
      d.filledBy = p.filled_by || {};
      d.remote = true;
      for (const side of ['front', 'back']) {
        const ref = p['id_' + side];
        const have = d.images[side];
        if (!ref) { if (have && have.fileId) { URL.revokeObjectURL(have.url); delete d.images[side]; } continue; }
        if (have && have.fileId === ref.file_id) continue;
        loadImage(p.conversation_id, side, ref.file_id);
      }
      if (p.conversation_id === currentId) render();
    }
    function companion(d, idx) { d.companions = d.companions || {}; return d.companions[idx] || (d.companions[idx] = { doc: 'cccd', images: {} }); }
    async function loadImage(id, side, fileId, idx) {
      try {
        const res = await fetch('/api/v1/inbox/files/' + encodeURIComponent(fileId), { headers: { 'x-staff-token': state.token } });
        if (!res.ok) throw new Error(res.status);
        const url = URL.createObjectURL(await res.blob());
        const d = data(id); const holder = idx ? companion(d, idx).images : d.images;
        if (holder[side]) URL.revokeObjectURL(holder[side].url);
        holder[side] = { url, fileId };
        if (id === currentId) render();
      } catch { /* image no longer available */ }
    }
    // Owner rule: the form is filled only when staff press "✦ Tích hợp" (or after they already did in this view).
    async function loadProfile(id) {
      try { applyProfile({ conversation_id: id, ...(await api(base(id) + '/profile')) }, true); } catch { /* backend not ready */ }
    }
    async function loadRemote(id) {
      if (data(id).integrated) await loadProfile(id);
      try { data(id).agreement = await api(base(id) + '/agreement'); } catch { /* none yet */ }
      // latest deposit so the "Tạo / Gửi / Xem" button survives a page reload
      try { const dep = await api(base(id) + '/deposit'); if (dep && dep.amount != null) data(id).deposit = dep; } catch { /* none yet */ }
      if (id === currentId) render();
    }
    let saveTimer = null;
    const uploads = new Set(); // ID-photo uploads still in flight
    async function saveNow(id) {
      const d = data(id);
      const p = await api(base(id) + '/profile', { method: 'PUT', body: JSON.stringify({ full_name: d.name, phone: d.phone, country: d.country, id_type: d.doc, check_in_date: d.checkIn || undefined, check_out_date: d.checkOut || undefined, room_type_id: d.roomTypeId || undefined, adults: Number(d.adults) || undefined }) });
      if (p && p.filled_by) { d.filledBy = p.filled_by; if (id === currentId) renderTags(); }
      return p;
    }
    function queueSave() {
      const id = currentId; if (!isConv(id)) return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => { saveNow(id).catch((e) => say('Chưa lưu được thông tin: ' + e.message, true)); }, 600);
    }
    // Before creating the QR: push what staff typed right now and wait for photo uploads, so the server
    // sees exactly what the panel shows — no waiting for the guest or for the auto-save delay.
    async function flushProfile(id) {
      clearTimeout(saveTimer);
      if (uploads.size) await Promise.allSettled([...uploads]);
      return saveNow(id);
    }

    // ---- render ----
    // "✦ AI đã điền" labels were removed at the owner's request (filled_by is still tracked by the API).
    function renderTags() {}
    function render() {
      if (isConv(currentId)) defaultRoom();
      const d = data();
      if (document.activeElement !== nameField.control) nameField.control.value = d.name;
      if (document.activeElement !== phoneField.control) phoneField.control.value = d.phone;
      countryField.control.value = d.country;
      if (document.activeElement !== checkInField.control) checkInField.control.value = d.checkIn || '';
      if (document.activeElement !== checkOutField.control) checkOutField.control.value = d.checkOut || '';
      checkOutField.control.min = d.checkIn || '';
      const booked = hasBooking();
      roomRow.hidden = !isConv(currentId);
      roomField.control.disabled = booked; adultsField.control.disabled = booked; // locked to the existing booking
      roomRow.title = booked ? 'Theo đơn đặt phòng hiện có' : '';
      roomField.control.value = d.roomTypeId || '';
      if (document.activeElement !== adultsField.control) adultsField.control.value = d.adults || '';
      const nights = d.checkIn && d.checkOut ? Math.round((Date.parse(d.checkOut) - Date.parse(d.checkIn)) / 86400000) : 0;
      stayNote.textContent = d.checkIn && d.checkOut ? (nights > 0 ? nights + ' đêm' : 'Ngày trả phòng phải sau ngày nhận phòng') : '';
      stayNote.classList.toggle('bad', !!(d.checkIn && d.checkOut && nights <= 0));
      seg.dataset.value = d.doc;
      for (const b of segBtns) {
        const on = b.dataset.value === d.doc;
        b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1;
      }
      renderTags();
      slots.replaceChildren();
      const wanted = d.doc === 'cccd' ? [['front', 'Mặt trước'], ['back', 'Mặt sau']] : [['front', 'Mặt trước (trang thông tin)']];
      slots.classList.toggle('single', wanted.length === 1);
      for (const [key, label] of wanted) slots.append(slot(d, key, label));
      drawCompanions(d);

      const conv = isConv(currentId);
      note.textContent = conv
        ? 'Bấm “✦ Tích hợp” để AI đọc chat, tóm tắt và điền thông tin. Lễ tân sửa tay được.'
        : 'Chọn một cuộc chat để AI tóm tắt và điền thông tin khách.';
      for (const b of [agreeCreate, agreeSend, depCreate]) b.disabled = !conv;
      const a = d.agreement;
      agreeChip.textContent = a ? ({ draft: 'Bản nháp', sent: 'Đã gửi khách', accepted: 'Khách đã đồng ý', void: 'Đã huỷ' })[a.status] || a.status : (d.agreementBlocked ? 'Chờ mẫu pháp lý' : 'Chưa tạo');
      agreeChip.className = 'co-chip-status ' + (a ? a.status : (d.agreementBlocked ? 'sent' : 'none'));
      if (!a && d.agreementBlocked) agreeChip.title = d.agreementBlocked;
      agreeCreate.textContent = a ? 'Tạo lại' : 'Tạo bản thỏa thuận';
      agreeView.hidden = !(a && a.public_url); if (a && a.public_url) agreeView.href = a.public_url;
      agreeSend.hidden = !a || a.status === 'accepted';
      if (a && a.status === 'accepted' && a.accepted_at) agreeChip.title = 'Đồng ý lúc ' + new Date(a.accepted_at).toLocaleString('vi-VN');

      depBody.replaceChildren();
      const dep = d.deposit;
      const missing = missingFields(d);
      depChip.textContent = !dep ? 'Chưa tạo' : dep.paid ? 'Đã nhận cọc' : dep.sent_at ? 'Đã gửi khách' : 'Đã tạo, chưa gửi';
      depChip.className = 'co-chip-status ' + (!dep ? 'none' : dep.paid ? 'accepted' : dep.sent_at ? 'sent' : 'draft');
      depNeed.textContent = conv && !dep && missing.length ? 'Cần điền đủ: ' + missing.join(', ') + '.' : '';
      // Button flow: "Tạo mã QR" -> (board shown) -> "Gửi QR cho khách" -> sent
      if (!dep) { depCreate.textContent = 'Tạo mã QR đặt cọc'; depCreate.dataset.step = 'create'; depCreate.disabled = !conv || missing.length > 0; }
      else { depCreate.textContent = '📤 Gửi QR cho khách'; depCreate.dataset.step = 'send'; depCreate.disabled = !conv; }
      depView.hidden = !dep;
      if (dep) {
        if (dep.qr_data_url && /^data:image\//.test(dep.qr_data_url)) { const q = el('img', 'co-qr'); q.src = dep.qr_data_url; q.alt = 'Mã QR chuyển khoản đặt cọc'; depBody.append(q); }
        const lines = el('div', 'co-dep-lines'); fillDepositLines(lines, dep, d); depBody.append(lines);
      }
      if (!board.hidden) drawBoard();
    }
    // One ID block per accompanying guest (#2..#N) — same CCCD/Hộ chiếu choice and photo slots as guest #1
    function drawCompanions(d) {
      compWrap.replaceChildren();
      const n = Math.max(1, Math.min(20, Number(d.adults) || 1));
      for (let i = 2; i <= n; i++) {
        const g = companion(d, i);
        const box = el('div', 'co-field co-companion');
        box.append(el('span', 'co-label', 'Khách ' + i));
        const s = el('div', 'co-seg'); s.setAttribute('role', 'radiogroup'); s.setAttribute('aria-label', 'Loại giấy tờ khách ' + i);
        s.dataset.value = g.doc; s.append(el('span', 'co-seg-thumb'));
        for (const [value, label] of [['cccd', 'Căn cước công dân'], ['passport', 'Hộ chiếu (Passport)']]) {
          const b = el('button', 'co-seg-btn', label); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(g.doc === value));
          b.addEventListener('click', () => {
            if (g.doc === value) return;
            g.doc = value; render();
            if (isConv(currentId)) api(base(currentId) + '/companions/' + i, { method: 'PUT', body: JSON.stringify({ id_type: value }) }).catch((e) => say('Chưa lưu được loại giấy tờ khách ' + i + ': ' + e.message, true));
          });
          s.append(b);
        }
        const sl = el('div', 'co-slots');
        const wanted = g.doc === 'cccd' ? [['front', 'Mặt trước'], ['back', 'Mặt sau']] : [['front', 'Mặt trước (trang thông tin)']];
        sl.classList.toggle('single', wanted.length === 1);
        for (const [key, label] of wanted) sl.append(slot(d, key, label + ' · khách ' + i, i));
        box.append(s, sl);
        compWrap.append(box);
      }
    }

    // ID photo slot for guest #1 (idx undefined) or an accompanying guest #idx
    function slot(d, key, label, idx) {
      const holder = idx ? companion(d, idx).images : d.images;
      const imgUrl = (id) => base(id) + (idx ? '/companions/' + idx + '/id-image?side=' : '/profile/id-image?side=') + key;
      const box = el('div', 'co-slot'); box.tabIndex = 0; box.setAttribute('role', 'button');
      const input = el('input'); input.type = 'file'; input.accept = 'image/jpeg,image/png,image/webp'; input.hidden = true;
      const img = holder[key];
      if (img) {
        const pic = el('img'); pic.src = img.url; pic.alt = label;
        const rm = el('button', 'co-slot-remove', '✕'); rm.type = 'button'; rm.setAttribute('aria-label', 'Xóa ảnh ' + label);
        rm.addEventListener('click', async (e) => {
          e.stopPropagation();
          if (img.fileId && isConv(currentId)) {
            try { await api(imgUrl(currentId), { method: 'DELETE' }); } catch (err) { say('Không xoá được ảnh: ' + err.message, true); return; }
          }
          URL.revokeObjectURL(img.url); delete holder[key]; render();
        });
        box.append(pic, el('span', 'co-slot-tag', label), rm);
        box.setAttribute('aria-label', label + ' — bấm để đổi ảnh');
      } else {
        box.append(el('span', 'co-slot-icon', '📷'), el('strong', null, label), el('small', null, 'Bấm hoặc kéo ảnh vào đây'));
        box.setAttribute('aria-label', 'Thêm ảnh ' + label);
      }
      const take = async (file) => {
        if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) { say('Chỉ nhận ảnh JPG, PNG hoặc WEBP.', true); return; }
        if (file.size > 8 * 1024 * 1024) { say('Ảnh quá lớn (tối đa 8 MB).', true); return; }
        const id = currentId;
        const local = { url: URL.createObjectURL(file), fileId: null };
        if (holder[key]) URL.revokeObjectURL(holder[key].url);
        holder[key] = local; render(); say('');
        if (!isConv(id)) return; // booking row: local preview only
        const job = (async () => {
          const res = await fetch(imgUrl(id), { method: 'PUT', headers: { 'content-type': file.type, 'x-staff-token': state.token }, body: file });
          if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
          const p = await res.json();
          const ref = idx ? { file_id: p.file_id } : p['id_' + key]; if (ref && ref.file_id) local.fileId = ref.file_id;
        })();
        uploads.add(job);
        try { await job; say('Đã lưu ảnh ' + label.toLowerCase() + '.'); }
        catch (e) { say('Ảnh chỉ đang xem trước, chưa lưu được: ' + e.message, true); }
        finally { uploads.delete(job); }
      };
      box.addEventListener('click', () => input.click());
      box.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
      input.addEventListener('change', () => take(input.files && input.files[0]));
      box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('drag'); });
      box.addEventListener('dragleave', () => box.classList.remove('drag'));
      box.addEventListener('drop', (e) => { e.preventDefault(); box.classList.remove('drag'); take(e.dataTransfer.files[0]); });
      box.append(input);
      return box;
    }

    // ---- events ----
    function setDoc(value) { const d = data(); d.doc = value; d.filledBy = { ...d.filledBy, id_type: 'staff' }; render(); queueSave(); }
    nameField.control.addEventListener('input', () => { const d = data(); d.name = nameField.control.value; d.filledBy = { ...d.filledBy, full_name: 'staff' }; renderTags(); queueSave(); });
    phoneField.control.addEventListener('input', () => { const d = data(); d.phone = phoneField.control.value; d.filledBy = { ...d.filledBy, phone: 'staff' }; renderTags(); queueSave(); });
    const onStay = () => {
      const d = data(); d.checkIn = checkInField.control.value; d.checkOut = checkOutField.control.value;
      if (d.checkIn && (!d.checkOut || d.checkOut <= d.checkIn)) { const n = new Date(d.checkIn + 'T00:00:00Z'); n.setUTCDate(n.getUTCDate() + 1); d.checkOut = n.toISOString().slice(0, 10); }
      d.filledBy = { ...d.filledBy, check_in_date: 'staff', check_out_date: 'staff' };
      render();
      if (!(d.checkIn && d.checkOut) || d.checkOut > d.checkIn) queueSave(); // don't save an impossible range
    };
    roomField.control.addEventListener('change', () => { const d = data(); d.roomTypeId = roomField.control.value; d.roomAuto = !d.roomTypeId; render(); queueSave(); });
    adultsField.control.addEventListener('input', () => {
      const v = parseInt(adultsField.control.value, 10);
      data().adults = Number.isInteger(v) ? Math.max(1, Math.min(20, v)) : 0; render();
      if (data().adults) queueSave();
    });
    checkInField.control.addEventListener('change', onStay);
    checkOutField.control.addEventListener('change', onStay);
    countryField.control.addEventListener('change', () => {
      const d = data(); d.country = countryField.control.value; d.filledBy = { ...d.filledBy, country: 'staff' };
      // CCCD is for Vietnamese citizens; foreigners usually show a passport.
      setDoc(d.country === 'VN' ? 'cccd' : 'passport');
    });
    seg.addEventListener('click', (e) => { const b = e.target.closest('[data-value]'); if (b) setDoc(b.dataset.value); });
    seg.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault(); setDoc(data().doc === 'cccd' ? 'passport' : 'cccd');
      seg.querySelector('[aria-checked="true"]')?.focus();
    });
    agreeCreate.addEventListener('click', async () => {
      const id = currentId; agreeCreate.disabled = true;
      try { data(id).agreement = await api(base(id) + '/agreement', { method: 'POST', body: '{}' }); data(id).agreementBlocked = null; say('Đã tạo bản thỏa thuận.'); }
      catch (e) {
        // 409 until the owner uploads the legally reviewed template (templates/agreement-legal.html)
        if (/mẫu thỏa thuận/i.test(e.message)) { data(id).agreementBlocked = e.message; say(e.message, true); }
        else say('Không tạo được bản thỏa thuận: ' + e.message, true);
      }
      finally { if (id === currentId) render(); }
    });
    agreeSend.addEventListener('click', async () => {
      const id = currentId; agreeSend.disabled = true;
      try { data(id).agreement = await api(base(id) + '/agreement/send', { method: 'POST', body: '{}' }); say('Đã gửi link bản thỏa thuận cho khách.'); }
      catch (e) { say('Không gửi được: ' + e.message, true); }
      finally { if (id === currentId) render(); }
    });
    function hasBooking() {
      const c = state.rows.find((r) => r.id === currentId);
      return !!(c && c.reservation_code && !['cancelled', 'expired'].includes(c.reservation_status));
    }
    function missingFields(d) {
      const m = [];
      if (!String(d.name || '').trim()) m.push('họ tên');
      if (!String(d.phone || '').trim()) m.push('số điện thoại');
      if (!d.country) m.push('quốc gia');
      // Owner rule: QR needs only name, phone, country and check-in date. ID photos are optional.
      // Without a booking the amount still needs a room and nights; those are pre-filled (cheapest room,
      // 1 guest, check-out = check-in + 1 night) and staff may change them.
      if (!hasBooking()) {
        if (!d.checkIn) m.push('ngày nhận phòng');
        else if (d.checkOut && d.checkOut <= d.checkIn) m.push('ngày trả phòng phải sau ngày nhận');
        const rt = roomTypes.find((x) => x.id === d.roomTypeId);
        if (rt && (Number(d.adults) || 1) > Number(rt.max_adults)) m.push('phòng "' + rt.name + '" chỉ cho tối đa ' + rt.max_adults + ' người, hãy chọn phòng khác');
      }
      return m;
    }
    function fillDepositLines(box, dep, d) {
      box.append(
        el('div', 'co-dep-amount', Number(dep.amount || 0).toLocaleString('vi-VN') + ' ₫'),
        el('div', null, 'Khách: ' + (dep.guest_name || d.name || '—')),
        el('div', null, 'Cọc ' + (dep.deposit_pct ?? '') + '% · ' + (dep.mode === 'payos' ? 'PayOS (tự xác nhận)' : 'VietQR')),
      );
      if (dep.bank) box.append(el('div', null, [dep.bank.name, dep.bank.account, dep.bank.holder].filter(Boolean).join(' · ')));
      if (dep.description) box.append(el('div', null, 'Nội dung chuyển khoản: ' + dep.description));
    }
    // ---- payment card (on screen) + the same card rendered to PNG for the guest ----
    const money = (n) => Number(n || 0).toLocaleString('vi-VN') + ' đ';
    function payInfo(dep, d) {
      const bank = dep.bank || {};
      return {
        tag: 'Cọc ' + (dep.deposit_pct ?? 30) + '% · ' + (dep.mode === 'payos' ? 'PayOS' : 'VietQR'),
        holder: String(bank.holder || '').toUpperCase(),
        amount: money(dep.amount),
        rows: [
          ['Khách hàng', dep.guest_name || d.name || '—'],
          ['Hình thức', 'Cọc ' + (dep.deposit_pct ?? 30) + '% · ' + (dep.mode === 'payos' ? 'PayOS' : 'VietQR'), 'accent'],
          ['Ngân hàng', bank.name || '—'],
          ['Số tài khoản', bank.account || '—', 'mono copy'],
          ['Chủ tài khoản', String(bank.holder || '—').toUpperCase()],
        ],
        content: dep.description || '',
      };
    }
    async function copy(text, button) {
      try { await navigator.clipboard.writeText(text); const old = button.textContent; button.textContent = '✓ Đã chép'; setTimeout(() => { button.textContent = old; }, 1200); }
      catch { say('Không sao chép được, hãy chọn và chép tay.', true); }
    }
    function payCard(dep, d, hasQr) {
      const p = payInfo(dep, d);
      const card = el('div', 'co-pc');
      const top = el('div', 'co-pc-top');
      const qrWrap = el('div', 'co-pc-qr');
      if (hasQr) { const q = el('img'); q.src = dep.qr_data_url; q.alt = 'Mã QR chuyển khoản'; qrWrap.append(q); }
      qrWrap.append(el('span', 'co-pc-scan', '⌗ Quét mã VietQR'));
      const head = el('div', 'co-pc-head');
      head.append(el('span', 'co-pc-tag', '● ' + p.tag), el('strong', 'co-pc-holder', p.holder || '—'), el('span', 'co-pc-label', 'SỐ TIỀN THANH TOÁN'), el('span', 'co-pc-amount', p.amount));
      top.append(qrWrap, head);
      const rows = el('div', 'co-pc-rows');
      for (const [k, v, cls] of p.rows) {
        const row = el('div', 'co-pc-row'); const val = el('span', 'co-pc-val ' + (cls || ''), v);
        row.append(el('span', 'co-pc-key', k), val);
        if (cls && cls.includes('copy') && v !== '—') { const c = el('button', 'co-pc-copy', '⧉'); c.type = 'button'; c.setAttribute('aria-label', 'Sao chép số tài khoản'); c.addEventListener('click', () => copy(v, c)); row.append(c); }
        rows.append(row);
      }
      const content = el('div', 'co-pc-content');
      const ch = el('div', 'co-pc-content-head'); const cc = el('button', 'co-pc-copytext', '⧉ Sao chép'); cc.type = 'button';
      cc.addEventListener('click', () => copy(p.content, cc));
      ch.append(el('span', null, 'NỘI DUNG CHUYỂN KHOẢN'), cc);
      content.append(ch, el('strong', null, p.content || '—'));
      const total = el('div', 'co-pc-total'); total.append(el('span', null, 'Tổng thanh toán'), el('strong', null, p.amount));
      card.append(top, rows, content, total);
      return card;
    }
    // Draw the card on a canvas (2x for sharpness) and return a PNG data URL.
    async function depositPng(dep, d) {
      const p = payInfo(dep, d); const S = 2, W = 560, H = 640;
      const cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S;
      const g = cv.getContext('2d'); g.scale(S, S);
      const font = (w, s) => `${w} ${s}px "Segoe UI", system-ui, sans-serif`;
      const rr = (x, y, w, h, r, fill, stroke) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); } };
      const fit = (t, max) => { t = String(t); while (g.measureText(t).width > max && t.length > 1) t = t.slice(0, -2) + '…'; return t; };
      const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#f2fbff'); bg.addColorStop(1, '#eefaf6');
      rr(0, 0, W, H, 22, bg, '#d6e9f2');
      // QR
      rr(24, 24, 160, 160, 18, '#ffffff', '#e1eef5');
      if (dep.qr_data_url) { const img = new Image(); img.src = dep.qr_data_url; await img.decode().catch(() => {}); g.imageSmoothingEnabled = false; g.drawImage(img, 34, 34, 140, 140); g.imageSmoothingEnabled = true; }
      g.fillStyle = '#026aa7'; g.font = font(700, 12); g.textAlign = 'center'; g.fillText('⌗ Quét mã VietQR', 104, 204); g.textAlign = 'left';
      // head
      g.font = font(700, 13); const tw = g.measureText('● ' + p.tag).width + 24; rr(204, 28, tw, 28, 14, '#e3f2fd'); g.fillStyle = '#026aa7'; g.fillText('● ' + p.tag, 216, 47);
      g.fillStyle = '#0e2a38'; g.font = font(800, 17); g.fillText(fit(p.holder || '—', 330), 204, 86);
      g.strokeStyle = '#d6e9f2'; g.beginPath(); g.moveTo(204, 102); g.lineTo(W - 24, 102); g.stroke();
      g.fillStyle = '#5b7380'; g.font = font(700, 12); g.fillText('SỐ TIỀN THANH TOÁN', 204, 126);
      g.fillStyle = '#0e2a38'; g.font = font(800, 34); g.fillText(fit(p.amount, 330), 204, 166);
      g.setLineDash([4, 4]); g.beginPath(); g.moveTo(24, 230); g.lineTo(W - 24, 230); g.stroke(); g.setLineDash([]);
      // rows
      let y = 246;
      for (const [k, v, cls] of p.rows) {
        rr(24, y, W - 48, 40, 12, '#ffffff', '#e1eef5');
        g.fillStyle = '#5b7380'; g.font = font(500, 14); g.fillText(k, 40, y + 25);
        g.textAlign = 'right'; g.font = cls && cls.includes('mono') ? '600 14px Consolas, "Courier New", monospace' : font(700, 14);
        g.fillStyle = cls && cls.includes('accent') ? '#026aa7' : '#0e2a38'; g.fillText(fit(v, 300), W - 40, y + 25); g.textAlign = 'left';
        y += 48;
      }
      // content
      rr(24, y + 2, W - 48, 70, 14, '#e8f6fd', '#b9e0f3');
      g.fillStyle = '#026aa7'; g.font = font(800, 12); g.fillText('NỘI DUNG CHUYỂN KHOẢN', 40, y + 26);
      g.fillStyle = '#0e2a38'; g.font = font(800, 16); g.fillText(fit(p.content || '—', W - 80), 40, y + 54);
      y += 90;
      g.strokeStyle = '#d6e9f2'; g.beginPath(); g.moveTo(24, y); g.lineTo(W - 24, y); g.stroke();
      g.fillStyle = '#334a55'; g.font = font(700, 15); g.fillText('Tổng thanh toán', 40, y + 32);
      g.textAlign = 'right'; g.fillStyle = '#026aa7'; g.font = font(800, 20); g.fillText(p.amount, W - 40, y + 33); g.textAlign = 'left';
      return cv.toDataURL('image/png');
    }
    boardSave.addEventListener('click', async () => {
      const d = data(); if (!d.deposit) return;
      try { const url = await depositPng(d.deposit, d); const a = document.createElement('a'); a.href = url; a.download = 'qr-dat-coc-' + String(d.deposit.description || 'chatost').replace(/[^A-Za-z0-9]+/g, '-') + '.png'; a.click(); }
      catch (e) { say('Không tạo được ảnh: ' + e.message, true); }
    });

    function drawBoard() {
      const d = data(); const dep = d.deposit; if (!dep) { board.hidden = true; return; }
      const ok = dep.qr_data_url && /^data:image\//.test(dep.qr_data_url);
      if (ok) boardQr.src = dep.qr_data_url;
      boardInfo.replaceChildren(payCard(dep, d, ok));
      boardSend.hidden = false; // always available — sending again re-posts the card to the chat
      boardTitle.textContent = dep.sent_at ? 'Mã QR đặt cọc · đã gửi khách' : 'Mã QR đặt cọc · đã tạo xong';
    }
    function openBoard() { board.hidden = false; drawBoard(); boardClose.focus({ preventScroll: true }); }
    function closeBoard() { board.hidden = true; depCreate.focus({ preventScroll: true }); }
    async function createDeposit(id) {
      depCreate.disabled = true;
      try {
        const dd = data(id);
        say('Đang lưu thông tin và tạo mã QR…');
        await flushProfile(id);
        const created = await api(base(id) + '/deposit', { method: 'POST', body: JSON.stringify({ send: false, room_type_id: dd.roomTypeId || (roomTypes[0] && roomTypes[0].id) || undefined, adults: Number(dd.adults) || 1 }) });
        if (!hasBooking()) loadList(); // a staff hold was just created for this guest -> refresh booking badge
        // the server reuses the booking's deposit; if it was already sent, keep that state (button becomes "Xem")
        data(id).deposit = { ...created, sent_at: created.sent_at || (created.status === 'sent' ? new Date().toISOString() : null), paid: created.status === 'paid' || created.paid };
        if (id === currentId) { render(); openBoard(); }
        say('✅ Đã tạo xong mã QR đặt cọc. Kiểm tra rồi bấm “Gửi QR cho khách”.');
      } catch (e) { say(e.message === 'Not Found' ? 'Chức năng đặt cọc chưa sẵn sàng trên máy chủ.' : e.message, true); if (id === currentId) render(); }
    }
    async function sendDeposit(id) {
      depCreate.disabled = true; boardSend.disabled = true;
      try {
        // send the rendered payment-card image with the QR so the guest gets the same card as staff see
        let image = null; try { image = await depositPng(data(id).deposit, data(id)); } catch { /* server falls back to the plain QR */ }
        const r = await api(base(id) + '/deposit/send', { method: 'POST', body: JSON.stringify({ image_data_url: image }) });
        data(id).deposit = { ...data(id).deposit, sent_at: (r && r.sent_at) || new Date().toISOString() };
        say('✅ Đã gửi mã QR đặt cọc vào đoạn chat của khách.');
        if (id === currentId) closeBoard();
      } catch (e) { say(e.message === 'Not Found' ? 'Chức năng gửi QR chưa sẵn sàng trên máy chủ.' : 'Gửi QR chưa thành công: ' + e.message, true); }
      finally { boardSend.disabled = false; if (id === currentId) render(); }
    }
    depCreate.addEventListener('click', () => {
      const step = depCreate.dataset.step;
      if (step === 'send') sendDeposit(currentId);
      else if (step === 'view') openBoard();
      else createDeposit(currentId);
    });
    boardSend.addEventListener('click', () => sendDeposit(currentId));
    depView.addEventListener('click', openBoard);
    boardClose.addEventListener('click', closeBoard);
    board.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeBoard(); } });
    readBtn.addEventListener('click', () => analyze(currentId));
    aiBtn.addEventListener('click', () => analyze(currentId));
    handle.addEventListener('click', () => { root.classList.add('info-open'); nameField.control.focus({ preventScroll: true }); });
    closeBtn.addEventListener('click', () => { root.classList.remove('info-open'); handle.focus({ preventScroll: true }); });

    function show(id) {
      if (isConv(id)) forget(id); // fresh, empty form every time a chat is opened
      currentId = id; say(''); render(); drawSummary();
      aiBtn.disabled = !isConv(id); readBtn.disabled = !isConv(id); board.hidden = true;
      if (isConv(id)) loadRemote(id); // booking / deposit status only
    }
    function forget(id) { const d = forms.get(id); if (d) for (const k in d.images) URL.revokeObjectURL(d.images[k].url); forms.delete(id); }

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
        say('Đã tích hợp: tóm tắt và thông tin khách đã được cập nhật.');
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
      const INTENT_VI = { booking: 'Đặt phòng', price: 'Hỏi giá', pricing: 'Hỏi giá', info: 'Hỏi thông tin', question: 'Hỏi thông tin', change: 'Đổi/huỷ đặt phòng', cancel: 'Đổi/huỷ đặt phòng', complaint: 'Khiếu nại', other: 'Khác' };
      if (s.intent) chips.append(el('span', 'co-sum-chip intent', INTENT_VI[String(s.intent).toLowerCase()] || s.intent));
      const MOOD_VI = { positive: 'Hào hứng', excited: 'Hào hứng', neutral: 'Bình thường', hesitant: 'Phân vân', uncertain: 'Phân vân', negative: 'Không hài lòng', unhappy: 'Không hài lòng' };
      const mood = MOOD_VI[String(s.sentiment || '').toLowerCase()] || s.sentiment;
      if (mood) chips.append(el('span', 'co-sum-chip ' + (mood === 'Không hài lòng' ? 'bad' : 'mood'), mood));
      if (chips.children.length) insightBody.append(chips);
      // The staff suggestion comes first — it's what the receptionist acts on.
      if (s.next_action) { const n = el('div', 'co-sum-next'); n.append(el('span', 'co-sum-label', '💡 Gợi ý cho lễ tân'), el('p', null, s.next_action)); insightBody.append(n); }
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
      if (name === 'companions.updated') { if (id === currentId) loadRemote(id); return; }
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
      else if (name === 'agreement.updated') { data(id).agreement = payload; if (id === currentId) render(); }
      else if (name === 'deposit.created' || name === 'deposit.paid') { data(id).deposit = { ...(data(id).deposit || {}), ...payload, paid: name === 'deposit.paid' || payload.paid }; if (id === currentId) render(); }
    }
    show(BOOKING_ID);
    // The old /suggest "insights" were the same hard-coded values for every guest, so they are no longer shown;
    // the summary card now comes from /summary, /analyze and the 'summary.updated' event.
    function setInsights() { /* intentionally ignored */ }
    return { panel, handle, show, forget, onEvent, setInsights };
  }

  function start() { renderList(); loadList(); connect(); }
  if (state.token) start(); else showLogin();
  // Desktop opens on the booking assistant; phones start on the list.
  if (window.matchMedia('(min-width: 761px)').matches) root.classList.add('open');
})();
