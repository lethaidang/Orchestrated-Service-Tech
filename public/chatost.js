// F&B Table Booking & Omnichannel Inbox UI (Messenger · Instagram · Zalo · Web)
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
  const AVATAR_COLORS = ['#0f766e', '#0284c7', '#0f3d3e', '#059669', '#2563eb', '#0d9488', '#4f46e5', '#0891b2'];
  const DINING_SLOTS = ['11:00', '11:30', '12:00', '12:30', '13:00', '13:30', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00', '21:30'];
  const PHONE_COUNTRIES = [
    { iso: 'VN', dial: '+84', name: 'Việt Nam', sample: '912 345 678', f: ['s', '#DA251D', '#FFCD00'] },
    { iso: 'US', dial: '+1', name: 'Hoa Kỳ', sample: '415 555 0199', f: ['us'] },
    { iso: 'GB', dial: '+44', name: 'Vương quốc Anh', sample: '7700 900123', f: ['gb'] },
    { iso: 'JP', dial: '+81', name: 'Nhật Bản', sample: '90 1234 5678', f: ['dot', '#FFFFFF', '#BC002D'] },
    { iso: 'KR', dial: '+82', name: 'Hàn Quốc', sample: '10 1234 5678', f: ['kr'] },
    { iso: 'CN', dial: '+86', name: 'Trung Quốc', sample: '138 0013 8000', f: ['cn'] },
    { iso: 'TW', dial: '+886', name: 'Đài Loan', sample: '912 345 678', f: ['tw'] },
    { iso: 'HK', dial: '+852', name: 'Hồng Kông', sample: '5123 4567', f: ['dot', '#DE2910', '#FFFFFF'] },
    { iso: 'SG', dial: '+65', name: 'Singapore', sample: '8123 4567', f: ['h2c', '#EF3340', '#FFFFFF'] },
    { iso: 'TH', dial: '+66', name: 'Thái Lan', sample: '81 234 5678', f: ['h5', '#A51931', '#FFFFFF', '#2D2A4A'] },
    { iso: 'MY', dial: '+60', name: 'Malaysia', sample: '12 345 6789', f: ['my'] },
    { iso: 'ID', dial: '+62', name: 'Indonesia', sample: '812 3456 789', f: ['h2', '#CE1126', '#FFFFFF'] },
    { iso: 'PH', dial: '+63', name: 'Philippines', sample: '917 123 4567', f: ['ph'] },
    { iso: 'KH', dial: '+855', name: 'Campuchia', sample: '12 345 678', f: ['h3c', '#032EA1', '#E00025', '#032EA1'] },
    { iso: 'LA', dial: '+856', name: 'Lào', sample: '20 1234 5678', f: ['la'] },
    { iso: 'AU', dial: '+61', name: 'Úc', sample: '412 345 678', f: ['au'] },
    { iso: 'NZ', dial: '+64', name: 'New Zealand', sample: '21 123 456', f: ['nz'] },
    { iso: 'CA', dial: '+1', name: 'Canada', sample: '416 555 0199', f: ['ca'] },
    { iso: 'FR', dial: '+33', name: 'Pháp', sample: '6 12 34 56 78', f: ['v3', '#002395', '#FFFFFF', '#ED2939'] },
    { iso: 'DE', dial: '+49', name: 'Đức', sample: '151 23456789', f: ['h3', '#111111', '#DD0000', '#FFCE00'] },
    { iso: 'IT', dial: '+39', name: 'Ý', sample: '312 345 6789', f: ['v3', '#009246', '#FFFFFF', '#CE2B37'] },
    { iso: 'ES', dial: '+34', name: 'Tây Ban Nha', sample: '612 345 678', f: ['h3w', '#AA151B', '#F1BF00', '#AA151B'] },
    { iso: 'NL', dial: '+31', name: 'Hà Lan', sample: '6 12345678', f: ['h3', '#AE1C28', '#FFFFFF', '#21468B'] },
    { iso: 'CH', dial: '+41', name: 'Thụy Sĩ', sample: '79 123 45 67', f: ['ch'] },
    { iso: 'RU', dial: '+7', name: 'Nga', sample: '912 345 67 89', f: ['h3', '#FFFFFF', '#0039A6', '#D52B1E'] },
    { iso: 'IN', dial: '+91', name: 'Ấn Độ', sample: '98123 45678', f: ['in'] },
    { iso: 'AE', dial: '+971', name: 'UAE', sample: '50 123 4567', f: ['ae'] },
  ];
  const PHONE_BY_ISO = new Map(PHONE_COUNTRIES.map((c) => [c.iso, c]));
  const PHONE_SORTED_DIAL = [...PHONE_COUNTRIES].sort((a, b) => b.dial.length - a.dial.length);

  function buildFlagEl(iso) {
    const c = PHONE_BY_ISO.get(iso) || PHONE_COUNTRIES[0];
    const span = el('span', 'co-phone-flag');
    span.setAttribute('aria-hidden', 'true');
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 20 14');
    const add = (tag, attrs) => {
      const n = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
      svg.append(n);
    };
    const [kind, c1, c2, c3] = c.f;
    if (kind === 's') {
      add('rect', { width: 20, height: 14, fill: c1 });
      add('polygon', { points: '10,2.7 11.2,6.1 14.8,6.1 11.9,8.2 13,11.6 10,9.5 7,11.6 8.1,8.2 5.2,6.1 8.8,6.1', fill: c2 });
    } else if (kind === 'dot') {
      add('rect', { width: 20, height: 14, fill: c1 });
      add('circle', { cx: 10, cy: 7, r: 3.6, fill: c2 });
    } else if (kind === 'h2') {
      add('rect', { width: 20, height: 7, fill: c1 });
      add('rect', { y: 7, width: 20, height: 7, fill: c2 });
    } else if (kind === 'h2c') {
      add('rect', { width: 20, height: 7, fill: c1 });
      add('rect', { y: 7, width: 20, height: 7, fill: c2 });
      add('circle', { cx: 5.5, cy: 3.5, r: 2.1, fill: '#FFFFFF' });
      add('circle', { cx: 6.4, cy: 3.5, r: 1.7, fill: c1 });
    } else if (kind === 'h3') {
      add('rect', { width: 20, height: 4.7, fill: c1 });
      add('rect', { y: 4.7, width: 20, height: 4.7, fill: c2 });
      add('rect', { y: 9.4, width: 20, height: 4.6, fill: c3 });
    } else if (kind === 'h3w') {
      add('rect', { width: 20, height: 3.5, fill: c1 });
      add('rect', { y: 3.5, width: 20, height: 7, fill: c2 });
      add('rect', { y: 10.5, width: 20, height: 3.5, fill: c3 });
    } else if (kind === 'h3c') {
      add('rect', { width: 20, height: 3.5, fill: c1 });
      add('rect', { y: 3.5, width: 20, height: 7, fill: c2 });
      add('rect', { y: 10.5, width: 20, height: 3.5, fill: c3 });
      add('rect', { x: 7.5, y: 5.3, width: 5, height: 3.4, fill: '#FFFFFF' });
    } else if (kind === 'h5') {
      add('rect', { width: 20, height: 14, fill: c1 });
      add('rect', { y: 2.3, width: 20, height: 9.4, fill: c2 });
      add('rect', { y: 4.6, width: 20, height: 4.8, fill: c3 });
    } else if (kind === 'v3') {
      add('rect', { width: 6.7, height: 14, fill: c1 });
      add('rect', { x: 6.7, width: 6.7, height: 14, fill: c2 });
      add('rect', { x: 13.4, width: 6.6, height: 14, fill: c3 });
    } else if (kind === 'us') {
      add('rect', { width: 20, height: 14, fill: '#FFFFFF' });
      for (let y = 0; y < 14; y += 2.2) add('rect', { y, width: 20, height: 1.1, fill: '#B22234' });
      add('rect', { width: 9, height: 7.5, fill: '#3C3B6E' });
      add('circle', { cx: 2.5, cy: 2.2, r: 0.7, fill: '#FFFFFF' });
      add('circle', { cx: 5.5, cy: 2.2, r: 0.7, fill: '#FFFFFF' });
      add('circle', { cx: 4, cy: 4.2, r: 0.7, fill: '#FFFFFF' });
      add('circle', { cx: 7, cy: 5.5, r: 0.7, fill: '#FFFFFF' });
    } else if (kind === 'gb') {
      add('rect', { width: 20, height: 14, fill: '#012169' });
      add('path', { d: 'M0,0 L20,14 M20,0 L0,14', stroke: '#FFFFFF', 'stroke-width': 2.6 });
      add('path', { d: 'M0,0 L20,14 M20,0 L0,14', stroke: '#C8102E', 'stroke-width': 1.2 });
      add('path', { d: 'M10,0 V14 M0,7 H20', stroke: '#FFFFFF', 'stroke-width': 4 });
      add('path', { d: 'M10,0 V14 M0,7 H20', stroke: '#C8102E', 'stroke-width': 2.2 });
    } else if (kind === 'kr') {
      add('rect', { width: 20, height: 14, fill: '#FFFFFF' });
      add('circle', { cx: 10, cy: 7, r: 3.4, fill: '#CD2E3A' });
      add('path', { d: 'M6.6,7 A3.4,3.4 0 0,0 13.4,7 A1.7,1.7 0 0,0 10,7 A1.7,1.7 0 0,1 6.6,7 Z', fill: '#0047A0' });
    } else if (kind === 'cn') {
      add('rect', { width: 20, height: 14, fill: '#DE2910' });
      add('polygon', { points: '4.5,2.2 5.2,4.2 7.3,4.2 5.6,5.4 6.2,7.4 4.5,6.2 2.8,7.4 3.4,5.4 1.7,4.2 3.8,4.2', fill: '#FFDE00' });
      add('circle', { cx: 8.8, cy: 2.3, r: 0.65, fill: '#FFDE00' });
      add('circle', { cx: 9.7, cy: 4.1, r: 0.65, fill: '#FFDE00' });
      add('circle', { cx: 9.4, cy: 6.1, r: 0.65, fill: '#FFDE00' });
      add('circle', { cx: 8.2, cy: 7.6, r: 0.65, fill: '#FFDE00' });
    } else if (kind === 'tw') {
      add('rect', { width: 20, height: 14, fill: '#FE0000' });
      add('rect', { width: 10, height: 7, fill: '#000095' });
      add('circle', { cx: 5, cy: 3.5, r: 2, fill: '#FFFFFF' });
    } else if (kind === 'my') {
      add('rect', { width: 20, height: 14, fill: '#FFFFFF' });
      for (let y = 0; y < 14; y += 2.2) add('rect', { y, width: 20, height: 1.1, fill: '#CC0001' });
      add('rect', { width: 9.5, height: 7.5, fill: '#010066' });
      add('circle', { cx: 4.3, cy: 3.8, r: 2, fill: '#FFCC00' });
      add('circle', { cx: 5.1, cy: 3.8, r: 1.6, fill: '#010066' });
    } else if (kind === 'ph') {
      add('rect', { width: 20, height: 7, fill: '#0038A8' });
      add('rect', { y: 7, width: 20, height: 7, fill: '#CE1126' });
      add('polygon', { points: '0,0 8.5,7 0,14', fill: '#FFFFFF' });
      add('circle', { cx: 3.1, cy: 7, r: 1.6, fill: '#FCD116' });
    } else if (kind === 'la') {
      add('rect', { width: 20, height: 14, fill: '#CE1126' });
      add('rect', { y: 3.5, width: 20, height: 7, fill: '#002868' });
      add('circle', { cx: 10, cy: 7, r: 2.6, fill: '#FFFFFF' });
    } else if (kind === 'au' || kind === 'nz') {
      add('rect', { width: 20, height: 14, fill: '#012169' });
      add('path', { d: 'M0,0 L9,6.5 M9,0 L0,6.5', stroke: '#FFFFFF', 'stroke-width': 1.3 });
      add('path', { d: 'M4.5,0 V6.5 M0,3.25 H9', stroke: '#FFFFFF', 'stroke-width': 2.2 });
      add('path', { d: 'M4.5,0 V6.5 M0,3.25 H9', stroke: '#C8102E', 'stroke-width': 1.2 });
      const starCol = kind === 'nz' ? '#C8102E' : '#FFFFFF';
      add('circle', { cx: 14.5, cy: 3.5, r: 1, fill: starCol });
      add('circle', { cx: 16.5, cy: 7, r: 1, fill: starCol });
      add('circle', { cx: 14.5, cy: 10.8, r: 1.1, fill: starCol });
      add('circle', { cx: 12.2, cy: 7.4, r: 0.85, fill: starCol });
    } else if (kind === 'ca') {
      add('rect', { width: 5, height: 14, fill: '#FF0000' });
      add('rect', { x: 5, width: 10, height: 14, fill: '#FFFFFF' });
      add('rect', { x: 15, width: 5, height: 14, fill: '#FF0000' });
      add('polygon', { points: '10,3.2 11.4,6.4 13.2,5.9 12,8.5 10.6,8.5 10.6,10.8 9.4,10.8 9.4,8.5 8,8.5 6.8,5.9 8.6,6.4', fill: '#FF0000' });
    } else if (kind === 'ch') {
      add('rect', { width: 20, height: 14, fill: '#D52B1E' });
      add('rect', { x: 8.3, y: 3, width: 3.4, height: 8, fill: '#FFFFFF' });
      add('rect', { x: 6, y: 5.3, width: 8, height: 3.4, fill: '#FFFFFF' });
    } else if (kind === 'in') {
      add('rect', { width: 20, height: 4.7, fill: '#FF9933' });
      add('rect', { y: 4.7, width: 20, height: 4.7, fill: '#FFFFFF' });
      add('rect', { y: 9.4, width: 20, height: 4.6, fill: '#138808' });
      add('circle', { cx: 10, cy: 7, r: 1.6, fill: 'none', stroke: '#000080', 'stroke-width': 0.7 });
    } else if (kind === 'ae') {
      add('rect', { width: 5.5, height: 14, fill: '#FF0000' });
      add('rect', { x: 5.5, width: 14.5, height: 4.7, fill: '#00732F' });
      add('rect', { x: 5.5, y: 4.7, width: 14.5, height: 4.7, fill: '#FFFFFF' });
      add('rect', { x: 5.5, y: 9.4, width: 14.5, height: 4.6, fill: '#111111' });
    }
    span.append(svg);
    return span;
  }

  function splitPhone(raw, preferredIso) {
    const cleaned = String(raw || '').trim().replace(/[^\d+]/g, '');
    if (!cleaned) {
      const c = PHONE_BY_ISO.get(preferredIso) || PHONE_COUNTRIES[0];
      return { iso: c.iso, dial: c.dial, local: '' };
    }
    if (cleaned.startsWith('+')) {
      for (const c of PHONE_SORTED_DIAL) {
        if (cleaned.startsWith(c.dial)) {
          if (c.dial === '+1' && preferredIso === 'CA') {
            const ca = PHONE_BY_ISO.get('CA');
            return { iso: ca.iso, dial: ca.dial, local: cleaned.slice(ca.dial.length) };
          }
          return { iso: c.iso, dial: c.dial, local: cleaned.slice(c.dial.length) };
        }
      }
      const c = PHONE_BY_ISO.get(preferredIso) || PHONE_COUNTRIES[0];
      return { iso: c.iso, dial: c.dial, local: cleaned.replace(/^\+/, '') };
    }
    const c = PHONE_BY_ISO.get(preferredIso) || PHONE_COUNTRIES[0];
    const digits = cleaned.replace(/\D/g, '');
    if (c.iso === 'VN' && digits.startsWith('0')) return { iso: 'VN', dial: '+84', local: digits.slice(1) };
    if (c.iso === 'VN' && digits.startsWith('84') && digits.length >= 10) return { iso: 'VN', dial: '+84', local: digits.slice(2) };
    return { iso: c.iso, dial: c.dial, local: digits };
  }

  const BOOKING_ID = '__booking__';
  const DEV = root.dataset.dev === '1';

  const state = {
    token: root.dataset.staffToken || '',
    filter: 'all',
    q: '',
    rows: [],
    selected: null,
    messages: new Map(),
    lastRole: new Map(),
    unseenBelow: 0,
    hasOlder: new Map(),
    loadingOlder: false,
  };
  const PAGE = 50;

  // ---------- helpers ----------
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function initials(name) { return String(name || '?').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?'; }
  function colorFor(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AVATAR_COLORS[h % AVATAR_COLORS.length]; }
  function displayName(c) { return c.guest_display_name || c.external_user_id || 'Thực khách'; }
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
  function fmtDateShort(iso) {
    const m = String(iso || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}/${m[2]}` : '';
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

  // ---------- skeleton (Clean ChatOST Top Bar + 3-Column Workspace) ----------
  root.classList.add('co');
  root.innerHTML = '';

  const topbar = el('header', 'co-topbar');
  const brand = el('div', 'co-brand');
  const brandAv = el('div', 'co-brand-av');
  const brandImg = el('img');
  brandImg.src = '/assets/images/chatost_brand_emblem.jpg';
  brandImg.alt = 'ChatOST';
  brandImg.referrerPolicy = 'no-referrer';
  brandImg.addEventListener('error', () => {
    brandAv.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#f6efe2" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16h18"/><path d="M5 16a7 7 0 0 1 14 0"/><path d="M12 6v3"/></svg>';
  });
  brandAv.append(brandImg);

  const brandCopy = el('div', 'co-brand-copy');
  const brandTitle = el('h1', null, 'ChatOST');
  const brandSub = el('div', 'co-brand-sub');
  const brandDot = el('span', 'co-status-dot'); brandDot.setAttribute('aria-hidden', 'true');
  const brandSubText = el('span', 'co-brand-sub-text', 'Đang kết nối hộp thư…');
  brandSub.append(brandDot, brandSubText);
  brandCopy.append(brandTitle, brandSub);
  brand.append(brandAv, brandCopy);

  const topRight = el('div', 'co-topbar-right');
  const total = el('span', 'co-total', '0'); total.hidden = true; total.setAttribute('aria-label', 'Tin chưa đọc');
  topRight.append(total);
  topbar.append(brand, topRight);

  const workspace = el('div', 'co-workspace');

  const side = el('aside', 'co-side');
  const top = el('div', 'co-top');

  const search = el('label', 'co-search');
  search.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>');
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

  const boxHead = el('div', 'co-boxhead');
  boxHead.append(el('span', null, 'HỘP THƯ'));
  const boxMenu = el('details', 'co-actions co-boxmenu');
  const boxSum = el('summary', null, '⋯'); boxSum.setAttribute('aria-label', 'Tuỳ chọn hộp thư'); boxSum.title = 'Tuỳ chọn';
  const boxItems = el('div', 'co-menu'); boxItems.setAttribute('role', 'menu');
  const reload = el('button', null, 'Tải lại danh sách'); reload.type = 'button';
  reload.addEventListener('click', () => { boxMenu.open = false; loadList(); });
  boxItems.append(reload);
  if (DEV) {
    const sim = el('button', null, '＋ Giả lập khách hỏi bàn'); sim.type = 'button';
    sim.title = 'Tạo tin nhắn giả lập thực khách từ Messenger / Instagram / Zalo';
    sim.addEventListener('click', () => { boxMenu.open = false; simulate(); });
    boxItems.append(sim);
  }
  boxMenu.append(boxSum, boxItems); boxHead.append(boxMenu);
  top.append(search, chips, note, boxHead);

  const list = el('ul', 'co-list'); list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Danh sách hội thoại'); list.tabIndex = 0;

  const foot = el('div', 'co-foot');
  const me = el('div', 'co-me', 'LT');
  const meInfo = el('div', 'co-me-info'); meInfo.append(el('strong', null, 'Lễ tân'), el('small', null, 'Tài khoản nhân viên'));
  const live = el('span', 'co-live'); live.title = 'Trạng thái kết nối trực tiếp';
  foot.append(me, meInfo, live);
  side.append(top, list, foot);

  const main = el('section', 'co-main');
  const status = el('div', 'co-status'); status.hidden = true;
  const ownerEmpty = el('div', 'co-placeholder', 'Chọn một hội thoại bên trái để trả lời thực khách và xử lý đặt bàn.');
  const bookingBack = el('button', 'co-back', '‹'); bookingBack.type = 'button'; bookingBack.hidden = true;

  const conv = el('div', 'co-conv'); conv.hidden = true;
  const head = el('header', 'co-head');
  const back = el('button', 'co-back', '‹'); back.type = 'button'; back.setAttribute('aria-label', 'Quay lại danh sách');
  const headAvatarSlot = el('div');
  const headInfo = el('div', 'co-head-info');
  const headName = el('strong'); const headSub = el('small');
  const lead = el('span', 'co-lead');
  headInfo.append(headName, headSub, lead);
  const draftEdits = new Map();
  head.append(back, headAvatarSlot, headInfo);

  const res = el('div', 'co-res'); res.hidden = true;
  const msgs = el('div', 'co-msgs'); msgs.setAttribute('role', 'log'); msgs.setAttribute('aria-live', 'polite');
  const down = el('button', 'co-down', '⌄'); down.type = 'button'; down.hidden = true; down.setAttribute('aria-label', 'Xuống tin mới nhất');
  const downCount = el('span'); down.append(downCount);

  const form = el('form', 'co-compose');
  const input = el('textarea'); input.rows = 1; input.placeholder = 'Nhập tin nhắn trả lời thực khách…'; input.setAttribute('aria-label', 'Tin nhắn');
  const send = el('button', 'co-send'); send.type = 'submit'; send.setAttribute('aria-label', 'Gửi');
  send.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>';
  const smart = el('div');
  const attachBtn = el('button', 'co-attach'); attachBtn.type = 'button';
  attachBtn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>';
  attachBtn.title = 'Gửi ảnh thực đơn hoặc tệp đính kèm'; attachBtn.setAttribute('aria-label', 'Thêm ảnh hoặc tệp');
  const fileInput = el('input'); fileInput.type = 'file'; fileInput.multiple = true; fileInput.hidden = true;
  fileInput.accept = 'image/jpeg,image/png,image/webp,image/gif,application/pdf,.docx,.xlsx';
  const tray = el('div', 'co-tray'); tray.hidden = true; tray.setAttribute('aria-label', 'Tệp sẽ gửi');
  const pending = [];
  form.append(attachBtn, fileInput, input, send);
  conv.append(head, res, msgs, down, tray, form);
  main.append(status, ownerEmpty, conv);

  const info = buildInfoPanel();
  workspace.append(side, main, info.panel, info.handle);
  root.append(topbar, workspace);

  function updateHeaderSubtitle() {
    const unread = state.rows.filter((c) => Number(c.unread_count) > 0).length;
    brandSubText.textContent = (liveOn ? 'Trực tuyến' : 'Đang kết nối…') + ' · ' + state.rows.length + ' hội thoại' + (unread ? ' · ' + unread + ' chưa đọc' : '');
  }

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
    const rows = visibleRows();
    for (const c of rows) list.append(convRow(c));
    if (!rows.length) list.append(el('li', 'co-empty', state.q ? 'Không tìm thấy hội thoại phù hợp.' : 'Chưa có yêu cầu đặt bàn nào.'));
    const unread = state.rows.reduce((n, c) => n + (Number(c.unread_count) || 0), 0);
    total.hidden = unread === 0; total.textContent = String(unread);
    drawNote();
  }
  let liveOn = false;
  function setLive(on) { liveOn = on; live.classList.toggle('on', on); drawNote(); }
  function drawNote() {
    const unread = state.rows.filter((c) => Number(c.unread_count) > 0).length;
    note.textContent = (liveOn ? 'Trực tuyến' : 'Đang kết nối…') + ' · ' + state.rows.length + ' hội thoại' + (unread ? ' · ' + unread + ' chưa đọc' : '');
    updateHeaderSubtitle();
  }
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
  const PIN_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>';
  function bookingRow() {
    const sel = state.selected === BOOKING_ID;
    const li = el('li', 'co-row pinned'); li.setAttribute('role', 'option'); li.dataset.id = BOOKING_ID;
    li.setAttribute('aria-selected', String(sel));
    const a = el('div', 'co-ravatar ai' + (sel ? ' on' : ''));
    const emblem = el('img');
    emblem.src = '/assets/images/chatost_brand_emblem.jpg';
    emblem.alt = 'ChatOST';
    emblem.referrerPolicy = 'no-referrer';
    emblem.addEventListener('error', () => {
      a.innerHTML = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16h18"/><path d="M5 16a7 7 0 0 1 14 0"/><path d="M12 6v3"/><path d="M10 6h4"/></svg>';
    });
    a.append(emblem);
    const body = el('div', 'co-body');
    const pinIcon = el('span', 'co-time co-pin'); pinIcon.title = 'Kênh đặt bàn chính'; pinIcon.innerHTML = PIN_SVG;
    const l1 = el('div', 'co-line'); l1.append(el('span', 'co-name', 'ChatOST'), channelTag('web'), pinIcon);
    const l2 = el('div', 'co-line'); l2.append(el('span', 'co-preview', 'Kiểm tra bàn trống, chọn khu vực & giữ bàn'));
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
    if (c.is_pinned) { const pin = el('span', 'co-pin'); pin.title = 'Đã ghim lên đầu'; pin.setAttribute('aria-label', 'Đã ghim lên đầu'); pin.innerHTML = PIN_SVG; l1.append(pin); }
    l1.append(el('span', 'co-time', fmtTime(c.last_message_at)), rowActions(c));
    const l2 = el('div', 'co-line');
    const pv = el('span', 'co-preview');
    const role = state.lastRole.get(c.id);
    if (role === 'staff' || role === 'ai') pv.append(el('span', 'co-prefix', role === 'ai' ? 'AI: ' : 'Bạn: '));
    pv.append(document.createTextNode(c.preview || ''));
    l2.append(pv);
    if (c.mode === 'human') l2.append(el('span', 'co-tag', 'Cần hỗ trợ'));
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
      if ((!state.selected || !state.rows.some((r) => r.id === state.selected)) && state.rows.length) {
        select(state.rows[0].id);
      }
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
    } catch {}
  }

  // ---------- conversation ----------
  function current() { return state.rows.find((c) => c.id === state.selected); }
  async function select(id) {
    if (!id || id === BOOKING_ID) {
      state.selected = null;
      conv.hidden = true;
      ownerEmpty.hidden = false;
      renderList();
      info.show(BOOKING_ID);
      return;
    }
    state.selected = id;
    root.classList.add('open');
    renderList();
    info.show(id);
    ownerEmpty.hidden = true; conv.hidden = false;
    renderHead();
    loadSuggestions(id);
    msgs.textContent = ''; msgs.append(el('div', 'co-placeholder', 'Đang tải tin nhắn…'));
    try {
      const items = await api('/api/v1/inbox/conversations/' + encodeURIComponent(id) + '/messages?limit=' + PAGE);
      state.messages.set(id, items);
      state.hasOlder.set(id, items.length === PAGE);
      if (items.length) state.lastRole.set(id, items[items.length - 1].role);
      if (state.selected !== id) return;
      renderMessages(true);
      markRead(id);
    } catch { if (state.selected === id) { msgs.textContent = ''; msgs.append(el('div', 'co-placeholder', 'Không tải được tin nhắn.')); } }
    if (window.matchMedia('(min-width: 761px)').matches) input.focus({ preventScroll: true });
  }
  function renderHead() {
    const c = current(); if (!c) return;
    headAvatarSlot.replaceChildren(avatar(c, 40));
    headName.textContent = displayName(c);
    headSub.textContent = CHANNELS[c.channel]?.label || c.channel;
    if (c.reservation_code) {
      res.hidden = false; res.textContent = '';
      const when = [c.dining_time, fmtDateShort(c.dining_date)].filter(Boolean).join(' · ');
      res.append(
        document.createTextNode('Đặt bàn '),
        el('b', null, c.reservation_code),
        document.createTextNode((when ? ' · ' + when : '') + ' · ' + reservationLabel(c.reservation_status))
      );
      if (c.reservation_total) res.append(document.createTextNode(' · ' + Number(c.reservation_total).toLocaleString('vi-VN') + ' ₫'));
    } else res.hidden = true;
  }
  function draftCard(m) {
    const id = state.selected, url = '/api/v1/inbox/conversations/' + encodeURIComponent(id) + '/drafts/' + m.id;
    const card = el('section', 'co-draft');
    card.append(el('div', 'co-draft-head', 'AI soạn nháp — chờ lễ tân duyệt'));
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
    return ({ pending_payment: 'Chờ cọc giữ bàn', confirmed: 'Đã xác nhận bàn', checked_in: 'Khách đã tới bàn', checked_out: 'Đã hoàn tất', cancelled: 'Đã huỷ', expired: 'Hết hạn giữ bàn', payment_after_expiry: 'Cọc sau hạn — cần kiểm tra' })[s] || s || '';
  }
  function renderMessages(stick) {
    const items = state.messages.get(state.selected) || [];
    const nearBottom = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 80;
    msgs.textContent = '';
    if (!items.length) { msgs.append(el('div', 'co-placeholder', 'Chưa có tin nhắn.')); return; }
    if (state.hasOlder.get(state.selected)) msgs.append(el('div', 'co-older', state.loadingOlder ? 'Đang tải tin cũ hơn…' : '↑ Kéo lên để xem tin cũ hơn'));
    let lastDay = null;
    for (const m of items) {
      if (m.role === 'tool') continue;
      const d = new Date(m.created_at);
      if (!lastDay || !sameDay(lastDay, d)) { msgs.append(el('div', 'co-day', fmtDay(d))); lastDay = d; }
      if (m.delivery_status === 'draft') msgs.append(draftCard(m));
      else msgs.append(bubble(m));
    }
    if (stick || nearBottom) { msgs.scrollTop = msgs.scrollHeight; state.unseenBelow = 0; }
    updateDown();
  }
  function bubble(m) {
    const role = m.role === 'staff' || m.role === 'ai' ? m.role : 'guest';
    const b = el('div', 'co-msg ' + role + (m.delivery_status === 'failed' ? ' failed' : ''));
    if (role === 'ai') b.append(el('span', 'co-who', 'AI Lễ tân'));
    else if (role === 'staff') b.append(el('span', 'co-who', m.sender_name || 'Lễ tân'));
    if (m.content) b.append(document.createTextNode(String(m.content)));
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
  function safeUrl(u) {
    const s = String(u || '');
    if (/^data:image\/(png|jpeg|webp|gif);base64,/.test(s)) return s;
    try { const url = new URL(s, location.origin); if (url.origin === location.origin && url.pathname.startsWith('/media/')) return url.pathname + url.search; } catch {}
    return '';
  }
  function fmtSize(n) { n = Number(n) || 0; return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n > 1024 ? Math.round(n / 1024) + ' KB' : n ? n + ' B' : ''; }
  function renderAttachments(target, m) {
    const list = Array.isArray(m.attachments) ? m.attachments : [];
    for (const a of list) {
      if (!a || a.type === 'room_cards') continue;
      const img = safeUrl(a.type === 'payment' ? (a.image_url || a.qr_data_url) : (a.url || a.image_url));
      if ((a.type === 'image' || a.type === 'payment' || /^image\//.test(a.mime || '')) && img) {
        const link = el('a', 'co-att-img'); link.href = img; link.target = '_blank'; link.rel = 'noopener';
        const pic = el('img'); pic.src = img; pic.alt = a.name || (a.type === 'payment' ? 'Mã QR đặt cọc giữ bàn' : 'Ảnh'); pic.loading = 'lazy';
        link.append(pic); target.append(link);
        if (a.type === 'payment' && a.amount) target.append(el('div', 'co-att-cap', 'QR cọc giữ bàn · ' + Number(a.amount).toLocaleString('vi-VN') + ' ₫' + (a.description ? ' · ' + a.description : '')));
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
    try { await api('/api/v1/inbox/conversations/' + encodeURIComponent(id) + '/read', { method: 'POST', body: '{}' }); } catch {}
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

  // ---------- live SSE ----------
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
          if (data) { try { onEvent(name, JSON.parse(data)); } catch {} }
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
    } else if (name === 'profile.updated' || name === 'summary.updated' || name === 'agreement.updated' || name.startsWith('deposit.')) {
      info.onEvent(name, data);
    } else if (name === 'conversation.deleted') {
      state.rows = state.rows.filter((r) => r.id !== data.id);
      state.messages.delete(data.id); state.lastRole.delete(data.id); state.hasOlder.delete(data.id); info.forget(data.id);
      if (state.selected === data.id) select(BOOKING_ID); else renderList();
    }
  }

  // ---------- F&B dev simulator ----------
  const SIM = [
    ['messenger', 'Hoàng Yến', 'Tối thứ 7 lúc 19:00 nhà hàng còn bàn sân vườn cho 4 người không ạ?'],
    ['instagram', 'Bảo Ngọc', 'Quầy Bar & Chef’s Table có set bò Wagyu rượu vang cho 2 người không bạn?'],
    ['zalo', 'Đức Anh', 'Nhóm công ty mình 12 người muốn đặt Phòng VIP tối mai 18:30, có trang trí sinh nhật không?'],
    ['messenger', 'Thu Trang', 'Nhà hàng có ghế trẻ em và bãi đậu ô tô không ạ? Gia đình mình 6 người đi trưa chủ nhật.'],
    ['zalo', 'Minh Khôi', 'Mình muốn dời giờ đặt bàn tối nay từ 19:00 sang 20:00 giúp mình nhé.'],
    ['instagram', 'Gia Hân', 'Cho mình xem thực đơn món chay và set hải sản bên quán nha 🍽️'],
  ];
  async function simulate() {
    const [channel, name, text] = SIM[Math.floor(Math.random() * SIM.length)];
    try {
      await api('/api/v1/inbox/dev/simulate', { method: 'POST', body: JSON.stringify({ channel, sender_name: name, text, external_user_id: 'sim-' + channel + '-' + name.toLowerCase().replace(/\s+/g, '-') }) });
    } catch (e) { status.hidden = false; status.textContent = 'Giả lập lỗi: ' + e.message; }
  }

  // ---------- login ----------
  function showLogin() {
    if (streamAbort) streamAbort.abort();
    list.textContent = '';
    list.append(el('li', 'co-empty', 'Đăng nhập lễ tân để quản lý đặt bàn.'));
    conv.hidden = true; ownerEmpty.hidden = false;
    if (root.querySelector('.co-login')) return;
    const f = el('form', 'co-login');
    const t = el('input'); t.type = 'password'; t.placeholder = 'Mã nhân viên'; t.setAttribute('aria-label', 'Mã nhân viên'); t.autocomplete = 'current-password';
    const b = el('button', null, 'Đăng nhập lễ tân'); b.type = 'submit';
    f.append(el('strong', null, 'ChatOST · Lễ tân'), t, b);
    f.addEventListener('submit', (e) => { e.preventDefault(); state.token = t.value.trim(); f.remove(); start(); });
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

  // ---------- attachments ----------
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
      if (caption.trim() && i === 0) input.value = caption;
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

  async function loadOlder() {
    const id = state.selected; const items = state.messages.get(id);
    if (state.loadingOlder || !items || !items.length || !state.hasOlder.get(id)) return;
    state.loadingOlder = true;
    try {
      const older = await api('/api/v1/inbox/conversations/' + encodeURIComponent(id) + '/messages?limit=' + PAGE + '&before=' + encodeURIComponent(items[0].created_at));
      state.hasOlder.set(id, older.length === PAGE);
      const known = new Set(items.map((m) => m.id));
      items.unshift(...older.filter((m) => !known.has(m.id)));
    } catch {}
    finally { state.loadingOlder = false; }
    if (state.selected !== id) return;
    const fromBottom = msgs.scrollHeight - msgs.scrollTop;
    renderMessages(false);
    msgs.scrollTop = msgs.scrollHeight - fromBottom;
  }

  // ---------- right panel: "SyntheticOST" (F&B) ----------
  function buildInfoPanel() {
    const forms = new Map();
    let currentId = null;
    const isConv = (id) => id && id !== BOOKING_ID;
    const base = (id) => '/api/v1/inbox/conversations/' + encodeURIComponent(id);

    const panel = el('aside', 'co-info'); panel.setAttribute('aria-label', 'SyntheticOST');
    const head = el('header', 'co-info-head');
    const closeBtn = el('button', 'co-info-close', '✕'); closeBtn.type = 'button'; closeBtn.setAttribute('aria-label', 'Đóng bảng SyntheticOST');
    const aiBtn = el('button', 'co-ai'); aiBtn.type = 'button';
    aiBtn.append(el('span', 'co-ai-icon', '✦'), el('span', null, 'Tích hợp'));
    aiBtn.title = 'AI đọc đoạn chat và tự điền thông tin đặt bàn'; aiBtn.setAttribute('aria-label', 'Tích hợp: AI phân tích đoạn chat');
    head.append(el('h3', null, 'SyntheticOST'), aiBtn, closeBtn);

    const form = el('form', 'co-info-form'); form.noValidate = true;
    form.addEventListener('submit', (e) => e.preventDefault());

    // Diner details
    const nameField = field('name', 'Tên thực khách', 'input', { type: 'text', autocomplete: 'name', placeholder: 'Nguyễn Minh Anh' });

    // International phone input with flag & country dial-code selector
    const phoneWrap = el('div', 'co-field');
    phoneWrap.append(el('span', 'co-label', 'Số điện thoại'));
    const phoneBox = el('div', 'co-phone-wrap');
    const phoneCodeBtn = el('button', 'co-phone-code'); phoneCodeBtn.type = 'button';
    phoneCodeBtn.setAttribute('aria-haspopup', 'listbox');
    phoneCodeBtn.setAttribute('aria-expanded', 'false');
    phoneCodeBtn.setAttribute('aria-label', 'Chọn mã quốc gia');
    const phoneFlagSlot = el('span');
    const phoneDialText = el('span', null, '+84');
    const phoneCaret = el('span', 'co-phone-caret', '▾');
    phoneCodeBtn.append(phoneFlagSlot, phoneDialText, phoneCaret);

    const phoneNumInput = el('input', 'co-phone-num');
    phoneNumInput.type = 'tel';
    phoneNumInput.inputMode = 'tel';
    phoneNumInput.autocomplete = 'tel-national';
    phoneNumInput.placeholder = '912 345 678';
    phoneNumInput.setAttribute('aria-label', 'Số điện thoại');

    const phoneMenu = el('div', 'co-phone-menu'); phoneMenu.hidden = true;
    const phoneSearch = el('input', 'co-phone-search');
    phoneSearch.type = 'search';
    phoneSearch.placeholder = 'Tìm quốc gia hoặc mã vùng (+84, +1, +81…)';
    phoneSearch.setAttribute('aria-label', 'Tìm mã quốc gia');
    const phoneList = el('div', 'co-phone-list'); phoneList.setAttribute('role', 'listbox');
    phoneMenu.append(phoneSearch, phoneList);
    phoneBox.append(phoneCodeBtn, phoneNumInput, phoneMenu);
    phoneWrap.append(phoneBox);

    function syncPhoneUi(iso) {
      const c = PHONE_BY_ISO.get(iso) || PHONE_COUNTRIES[0];
      phoneFlagSlot.replaceChildren(buildFlagEl(c.iso));
      phoneDialText.textContent = c.dial;
      phoneNumInput.placeholder = c.sample;
      phoneCodeBtn.title = `${c.name} (${c.dial})`;
    }
    function renderPhoneOptions(q) {
      const term = String(q || '').trim().toLowerCase();
      const activeIso = data().phoneCountry || 'VN';
      phoneList.replaceChildren();
      for (const c of PHONE_COUNTRIES) {
        if (term && !(c.name.toLowerCase().includes(term) || c.dial.includes(term) || c.iso.toLowerCase().includes(term))) continue;
        const opt = el('button', 'co-phone-opt' + (c.iso === activeIso ? ' active' : ''));
        opt.type = 'button';
        opt.setAttribute('role', 'option');
        opt.setAttribute('aria-selected', String(c.iso === activeIso));
        opt.append(buildFlagEl(c.iso), el('span', 'co-phone-opt-name', c.name), el('span', 'co-phone-opt-dial', c.dial));
        opt.addEventListener('click', () => {
          const d = data();
          d.phoneCountry = c.iso;
          const localDigits = String(d.phoneLocal || '').replace(/\D/g, '');
          d.phone = localDigits ? c.dial + localDigits : '';
          d.filledBy = { ...d.filledBy, phone: 'staff', country: 'staff' };
          closePhoneMenu();
          syncPhoneUi(c.iso);
          queueSave();
          render();
          phoneNumInput.focus();
        });
        phoneList.append(opt);
      }
      if (!phoneList.children.length) phoneList.append(el('div', 'co-empty', 'Không tìm thấy quốc gia phù hợp.'));
    }
    function openPhoneMenu() {
      phoneMenu.hidden = false;
      phoneCodeBtn.setAttribute('aria-expanded', 'true');
      phoneSearch.value = '';
      renderPhoneOptions('');
      phoneSearch.focus();
    }
    function closePhoneMenu() {
      if (phoneMenu.hidden) return;
      phoneMenu.hidden = true;
      phoneCodeBtn.setAttribute('aria-expanded', 'false');
    }
    phoneCodeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (phoneMenu.hidden) openPhoneMenu();
      else closePhoneMenu();
    });
    phoneSearch.addEventListener('input', () => renderPhoneOptions(phoneSearch.value));
    phoneMenu.addEventListener('click', (e) => e.stopPropagation());
    document.addEventListener('click', (e) => { if (!phoneBox.contains(e.target)) closePhoneMenu(); });
    syncPhoneUi('VN');

    const addressField = field('address', 'Địa chỉ', 'input', { type: 'text', autocomplete: 'street-address', placeholder: 'Số nhà, đường, quận/huyện, tỉnh/TP…' });
    const notesField = field('special_requests', 'Ghi chú / Yêu cầu đặc biệt', 'textarea', { placeholder: 'VD: Tiệc sinh nhật, ghế trẻ em, dị ứng hải sản, món chay…' });

    // Dining slot & table zone
    const dateField = field('check_in', 'Ngày dùng bữa', 'input', { type: 'date' });
    const timeField = field('dining_time', 'Khung giờ', 'select', {});
    for (const t of DINING_SLOTS) {
      const o = el('option', null, t);
      o.value = t;
      timeField.control.append(o);
    }
    const whenRow = el('div', 'co-stay'); whenRow.append(dateField.wrap, timeField.wrap);

    const zoneField = field('room', 'Khu vực / Hạng bàn', 'select', {});
    const guestsField = field('adults', 'Số khách', 'input', { type: 'number', min: 1, max: 30, step: 1 });
    const zoneRow = el('div', 'co-stay co-room'); zoneRow.append(zoneField.wrap, guestsField.wrap);
    const zoneNote = el('p', 'co-stay-note');

    let tableZones = [];
    api('/api/v1/inbox/room-types').then((rows) => {
      tableZones = Array.isArray(rows) ? rows : [];
      zoneField.control.replaceChildren(el('option', null, '— Chọn khu vực bàn —'));
      zoneField.control.firstChild.value = '';
      for (const rt of tableZones) {
        const o = el('option', null, rt.name + ' · tối đa ' + rt.max_adults + ' khách · ' + Number(rt.base_price).toLocaleString('vi-VN') + ' ₫');
        o.value = rt.id;
        zoneField.control.append(o);
      }
      defaultZone();
      render();
    }).catch(() => {});

    function defaultZone() {
      const d = data(); if (hasBooking() || !tableZones.length) return;
      if (d.roomTypeId && !d.roomAuto) return;
      const n = Number(d.adults) || 2;
      const fit = tableZones.find((rt) => Number(rt.max_adults) >= n) || tableZones.reduce((a, b) => (Number(b.max_adults) > Number(a.max_adults) ? b : a));
      d.roomTypeId = fit.id; d.roomAuto = true;
    }

    // Confirmation slip (Phiếu xác nhận đặt bàn — temporarily locked while under development)
    const AGREEMENT_LOCKED = true;
    const LOCK_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
    const setLockLabel = (node, label) => { node.innerHTML = LOCK_SVG; node.append(document.createTextNode(label)); };
    const agreeBox = el('section', 'co-box agree locked');
    agreeBox.setAttribute('aria-disabled', 'true');
    const agreeHead = el('div', 'co-box-head'); const agreeChip = el('span', 'co-chip-status locked'); setLockLabel(agreeChip, 'Đang khóa');
    agreeHead.append(el('strong', null, 'Phiếu xác nhận đặt bàn'), agreeChip);
    const agreeLockNote = el('p', 'co-lock-note', 'Tính năng phiếu xác nhận đặt bàn đang hoàn thiện nên tạm khóa.');
    const agreeActions = el('div', 'co-box-actions');
    const agreeCreate = btn(''); setLockLabel(agreeCreate, 'Chưa khả dụng'); agreeCreate.disabled = true;
    const agreeView = el('a', 'co-btn', 'Xem phiếu'); agreeView.target = '_blank'; agreeView.rel = 'noopener'; agreeView.hidden = true;
    const agreeSend = btn('Gửi cho khách'); agreeSend.disabled = true; agreeSend.hidden = true;
    agreeActions.append(agreeCreate, agreeView, agreeSend);
    agreeBox.append(agreeHead, agreeLockNote, agreeActions);

    // Table Deposit QR
    const depBox = el('section', 'co-box dep');
    const depHead = el('div', 'co-box-head'); const depChip = el('span', 'co-chip-status');
    depHead.append(el('strong', null, 'Đặt cọc giữ bàn qua QR'), depChip);
    const depBody = el('div', 'co-dep');
    const depNeed = el('p', 'co-dep-need');
    const depCreate = btn('Tạo mã QR đặt cọc', 'primary');
    const depView = btn('Xem thẻ QR'); depView.hidden = true;
    const depActions = el('div', 'co-box-actions'); depActions.append(depCreate, depView);
    depBox.append(depHead, depNeed, depBody, depActions);

    // Full-panel QR payment board
    const board = el('div', 'co-qrboard'); board.hidden = true; board.setAttribute('role', 'dialog'); board.setAttribute('aria-label', 'Mã QR đặt cọc giữ bàn');
    const boardTitle = el('h4', null, 'Mã QR đặt cọc giữ bàn');
    const boardInfo = el('div', 'co-paycard');
    const boardSend = btn('Gửi QR cho khách', 'primary');
    const boardSave = btn('Tải ảnh QR');
    const boardClose = btn('Đóng');
    const boardActions = el('div', 'co-box-actions'); boardActions.append(boardSend, boardSave, boardClose);
    board.append(boardTitle, boardInfo, boardActions);

    const msg = el('p', 'co-info-msg'); msg.setAttribute('role', 'status');

    const USER_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>';
    const DINING_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16h18"/><path d="M5 16a7 7 0 0 1 14 0"/><path d="M12 6v3"/><path d="M10 6h4"/></svg>';
    const section = (cls, iconSvg, titleText, tag, ...kids) => {
      const s = el('section', 'co-sec ' + cls); const h = el('div', 'co-sec-head');
      const ico = el('span', 'co-sec-icon'); ico.innerHTML = iconSvg;
      h.append(ico, el('span', 'co-sec-title', titleText));
      if (tag) h.append(el('span', 'co-sec-tag', tag));
      s.append(h, ...kids); return s;
    };

    const guestSec = section('guest', USER_SVG, 'Thông tin thực khách', '', nameField.wrap, addressField.wrap, phoneWrap, notesField.wrap);
    const bookingSec = section('stay', DINING_SVG, 'Chi tiết đặt bàn', '', whenRow, zoneRow, zoneNote);
    form.append(guestSec, bookingSec, agreeBox, depBox, msg);
    panel.append(head, form, board);

    const handle = el('button', 'co-info-handle', 'SyntheticOST'); handle.type = 'button';
    handle.setAttribute('aria-label', 'Mở bảng SyntheticOST');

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
        forms.set(id, {
          name: '',
          phone: '',
          phoneCountry: 'VN',
          phoneLocal: '',
          address: '',
          diningDate: '',
          diningTime: '19:00',
          specialRequests: '',
          roomTypeId: '',
          adults: 2,
          filledBy: {},
          agreement: null,
          deposit: null,
          remote: false,
        });
      }
      return forms.get(id);
    }

    function applyProfile(p, force) {
      const d = data(p.conversation_id);
      if (!force && !d.integrated) return;
      const focused = document.activeElement;
      if (p.full_name != null && focused !== nameField.control) d.name = p.full_name;
      if (p.country && PHONE_BY_ISO.has(p.country) && focused !== phoneNumInput) d.phoneCountry = p.country;
      if (p.phone != null && focused !== phoneNumInput) {
        d.phone = p.phone;
        const parsed = splitPhone(p.phone, d.phoneCountry || p.country || 'VN');
        d.phoneCountry = parsed.iso;
        d.phoneLocal = parsed.local;
      }
      if (p.address != null && focused !== addressField.control) d.address = p.address;
      if (p.check_in_date && focused !== dateField.control) d.diningDate = String(p.check_in_date).slice(0, 10);
      if (p.dining_time && focused !== timeField.control) {
        if (!DINING_SLOTS.includes(p.dining_time)) {
          const opt = el('option', null, p.dining_time); opt.value = p.dining_time; timeField.control.append(opt);
        }
        d.diningTime = p.dining_time;
      }
      if (p.special_requests != null && focused !== notesField.control) d.specialRequests = p.special_requests;
      if (p.room_type_id) { d.roomTypeId = p.room_type_id; d.roomAuto = false; }
      if (p.adults && focused !== guestsField.control) d.adults = Number(p.adults);
      d.filledBy = p.filled_by || {};
      d.remote = true;
      if (p.conversation_id === currentId) render();
    }

    async function loadProfile(id) {
      try { applyProfile({ conversation_id: id, ...(await api(base(id) + '/profile')) }, true); } catch {}
    }
    async function loadRemote(id) {
      if (data(id).integrated) await loadProfile(id);
      try { data(id).agreement = await api(base(id) + '/agreement'); } catch {}
      try { const dep = await api(base(id) + '/deposit'); if (dep && dep.amount != null) data(id).deposit = dep; } catch {}
      if (id === currentId) render();
    }

    let saveTimer = null;
    async function saveNow(id) {
      const d = data(id);
      const p = await api(base(id) + '/profile', {
        method: 'PUT',
        body: JSON.stringify({
          full_name: d.name,
          phone: d.phone,
          country: d.phoneCountry || 'VN',
          address: d.address || '',
          check_in_date: d.diningDate || undefined,
          dining_time: d.diningTime || '19:00',
          special_requests: d.specialRequests || '',
          room_type_id: d.roomTypeId || undefined,
          adults: Number(d.adults) || 2,
        }),
      });
      if (p && p.filled_by) d.filledBy = p.filled_by;
      return p;
    }
    function queueSave() {
      const id = currentId; if (!isConv(id)) return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => { saveNow(id).catch((e) => say('Chưa lưu được thông tin: ' + e.message, true)); }, 600);
    }
    async function flushProfile(id) {
      clearTimeout(saveTimer);
      return saveNow(id);
    }

    function render() {
      if (isConv(currentId)) defaultZone();
      const d = data();
      if (document.activeElement !== nameField.control) nameField.control.value = d.name;
      syncPhoneUi(d.phoneCountry || 'VN');
      if (document.activeElement !== phoneNumInput) phoneNumInput.value = d.phoneLocal || '';
      if (document.activeElement !== addressField.control) addressField.control.value = d.address || '';
      if (document.activeElement !== notesField.control) notesField.control.value = d.specialRequests || '';
      if (document.activeElement !== dateField.control) dateField.control.value = d.diningDate || '';
      if (document.activeElement !== timeField.control) timeField.control.value = d.diningTime || '19:00';
      const booked = hasBooking();
      zoneRow.hidden = !isConv(currentId);
      zoneField.control.disabled = booked;
      guestsField.control.disabled = booked;
      zoneRow.title = booked ? 'Theo đơn đặt bàn hiện có' : '';
      zoneField.control.value = d.roomTypeId || '';
      if (document.activeElement !== guestsField.control) guestsField.control.value = d.adults || '';

      const selectedZone = tableZones.find((x) => x.id === d.roomTypeId);
      const guestCount = Number(d.adults) || 2;
      if (selectedZone && guestCount > Number(selectedZone.max_adults)) {
        zoneNote.textContent = `${selectedZone.name} tối đa ${selectedZone.max_adults} khách — vui lòng chọn khu vực lớn hơn.`;
        zoneNote.classList.add('bad');
      } else if (selectedZone) {
        zoneNote.textContent = `Gói giữ bàn ${Number(selectedZone.base_price).toLocaleString('vi-VN')} ₫ (trừ 100% hóa đơn)`;
        zoneNote.classList.remove('bad');
      } else {
        zoneNote.textContent = '';
        zoneNote.classList.remove('bad');
      }

      const convOpen = isConv(currentId);
      for (const b of [depCreate]) b.disabled = !convOpen;

      if (AGREEMENT_LOCKED) {
        setLockLabel(agreeChip, 'Đang khóa');
        agreeChip.className = 'co-chip-status locked';
        setLockLabel(agreeCreate, 'Chưa khả dụng');
        agreeCreate.disabled = true;
        agreeView.hidden = true;
        agreeSend.hidden = true;
        agreeSend.disabled = true;
      } else {
        const a = d.agreement;
        agreeChip.textContent = a ? ({ draft: 'Bản nháp', sent: 'Đã gửi khách', accepted: 'Khách đã xác nhận', void: 'Đã huỷ' })[a.status] || a.status : 'Chưa tạo';
        agreeChip.className = 'co-chip-status ' + (a ? a.status : 'none');
        agreeCreate.textContent = a ? 'Tạo lại phiếu' : 'Tạo phiếu xác nhận';
        agreeCreate.disabled = !convOpen;
        const safeAgreeUrl = a && typeof a.public_url === 'string' && a.public_url.startsWith('/a/') ? a.public_url : '';
        agreeView.hidden = !safeAgreeUrl; if (safeAgreeUrl) agreeView.href = safeAgreeUrl;
        agreeSend.hidden = !a || a.status === 'accepted';
        agreeSend.disabled = !convOpen;
        if (a && a.status === 'accepted' && a.accepted_at) agreeChip.title = 'Xác nhận lúc ' + new Date(a.accepted_at).toLocaleString('vi-VN');
      }

      depBody.replaceChildren();
      const dep = d.deposit;
      const missing = missingFields(d);
      depChip.textContent = !dep ? 'Chưa tạo' : dep.paid ? 'Đã nhận cọc' : dep.sent_at ? 'Đã gửi khách' : 'Đã tạo, chưa gửi';
      depChip.className = 'co-chip-status ' + (!dep ? 'none' : dep.paid ? 'accepted' : dep.sent_at ? 'sent' : 'draft');
      depNeed.textContent = convOpen && !dep && missing.length ? 'Cần điền đủ: ' + missing.join(', ') + '.' : '';
      if (!dep) { depCreate.textContent = 'Tạo mã QR đặt cọc'; depCreate.dataset.step = 'create'; depCreate.disabled = !convOpen || missing.length > 0; }
      else { depCreate.textContent = 'Gửi QR cho khách'; depCreate.dataset.step = 'send'; depCreate.disabled = !convOpen; }
      depView.hidden = !dep;
      if (dep) {
        if (dep.qr_data_url && /^data:image\/(png|jpeg|webp|gif);base64,/.test(dep.qr_data_url)) { const q = el('img', 'co-qr'); q.src = dep.qr_data_url; q.alt = 'Mã QR đặt cọc bàn'; depBody.append(q); }
        const lines = el('div', 'co-dep-lines'); fillDepositLines(lines, dep, d); depBody.append(lines);
      }
      if (!board.hidden) drawBoard();
    }

    nameField.control.addEventListener('input', () => { const d = data(); d.name = nameField.control.value; d.filledBy = { ...d.filledBy, full_name: 'staff' }; queueSave(); render(); });
    phoneNumInput.addEventListener('input', () => {
      const d = data();
      const raw = phoneNumInput.value.trim();
      if (raw.startsWith('+')) {
        const parsed = splitPhone(raw, d.phoneCountry || 'VN');
        d.phoneCountry = parsed.iso;
        d.phoneLocal = parsed.local;
        phoneNumInput.value = parsed.local;
        d.phone = parsed.local ? parsed.dial + parsed.local.replace(/\D/g, '') : '';
        syncPhoneUi(parsed.iso);
      } else {
        const c = PHONE_BY_ISO.get(d.phoneCountry || 'VN') || PHONE_COUNTRIES[0];
        let localClean = raw;
        if (c.iso === 'VN' && /^0\d{8,}$/.test(raw.replace(/\s+/g, ''))) {
          localClean = raw.replace(/\s+/g, '').slice(1);
        }
        d.phoneLocal = localClean;
        const digits = localClean.replace(/\D/g, '');
        d.phone = digits ? c.dial + digits : '';
      }
      d.filledBy = { ...d.filledBy, phone: 'staff', country: 'staff' };
      queueSave();
      render();
    });
    addressField.control.addEventListener('input', () => { const d = data(); d.address = addressField.control.value; d.filledBy = { ...d.filledBy, address: 'staff' }; queueSave(); });
    notesField.control.addEventListener('input', () => { const d = data(); d.specialRequests = notesField.control.value; d.filledBy = { ...d.filledBy, special_requests: 'staff' }; queueSave(); });
    dateField.control.addEventListener('change', () => { const d = data(); d.diningDate = dateField.control.value; d.filledBy = { ...d.filledBy, check_in_date: 'staff' }; render(); queueSave(); });
    timeField.control.addEventListener('change', () => { const d = data(); d.diningTime = timeField.control.value; d.filledBy = { ...d.filledBy, dining_time: 'staff' }; render(); queueSave(); });
    zoneField.control.addEventListener('change', () => { const d = data(); d.roomTypeId = zoneField.control.value; d.roomAuto = !d.roomTypeId; render(); queueSave(); });
    guestsField.control.addEventListener('input', () => {
      const v = parseInt(guestsField.control.value, 10);
      data().adults = Number.isInteger(v) ? Math.max(1, Math.min(30, v)) : 0; render();
      if (data().adults) queueSave();
    });

    agreeCreate.addEventListener('click', async () => {
      if (AGREEMENT_LOCKED) return;
      const id = currentId; agreeCreate.disabled = true;
      try {
        await flushProfile(id);
        data(id).agreement = await api(base(id) + '/agreement', { method: 'POST', body: '{}' });
        say('Đã tạo phiếu xác nhận đặt bàn.');
      } catch (e) { say('Không tạo được phiếu xác nhận: ' + e.message, true); }
      finally { if (id === currentId) render(); }
    });
    agreeSend.addEventListener('click', async () => {
      if (AGREEMENT_LOCKED) return;
      const id = currentId; agreeSend.disabled = true;
      try {
        data(id).agreement = await api(base(id) + '/agreement/send', { method: 'POST', body: '{}' });
        say('Đã gửi link phiếu xác nhận đặt bàn cho thực khách.');
      } catch (e) { say('Không gửi được: ' + e.message, true); }
      finally { if (id === currentId) render(); }
    });

    function hasBooking() {
      const c = state.rows.find((r) => r.id === currentId);
      return !!(c && c.reservation_code && !['cancelled', 'expired'].includes(c.reservation_status));
    }
    function missingFields(d) {
      const m = [];
      if (!String(d.name || '').trim()) m.push('tên thực khách');
      if (!String(d.phone || '').trim()) m.push('số điện thoại');
      if (!hasBooking()) {
        if (!d.diningDate) m.push('ngày dùng bữa');
        const rt = tableZones.find((x) => x.id === d.roomTypeId);
        if (rt && (Number(d.adults) || 2) > Number(rt.max_adults)) m.push(`khu vực "${rt.name}" tối đa ${rt.max_adults} khách`);
      }
      return m;
    }
    function fillDepositLines(box, dep, d) {
      box.append(
        el('div', 'co-dep-amount', Number(dep.amount || 0).toLocaleString('vi-VN') + ' ₫'),
        el('div', null, 'Thực khách: ' + (dep.guest_name || d.name || '—')),
        el('div', null, 'Cọc giữ bàn ' + (dep.deposit_pct ?? 30) + '% · Trừ 100% hóa đơn')
      );
      if (dep.bank) box.append(el('div', null, [dep.bank.name, dep.bank.account, dep.bank.holder].filter(Boolean).join(' · ')));
      if (dep.description) box.append(el('div', null, 'Nội dung CK: ' + dep.description));
    }

    const money = (n) => Number(n || 0).toLocaleString('vi-VN') + ' đ';
    function payInfo(dep, d) {
      const bank = dep.bank || {};
      return {
        tag: 'Cọc giữ bàn ' + (dep.deposit_pct ?? 30) + '% · VietQR',
        holder: String(bank.holder || 'CHATOST').toUpperCase(),
        amount: money(dep.amount),
        rows: [
          ['Thực khách', dep.guest_name || d.name || '—'],
          ['Lịch dùng bữa', [d.diningTime || '19:00', fmtDateShort(d.diningDate)].filter(Boolean).join(' · ') || '—', 'accent'],
          ['Ngân hàng', bank.name || '—'],
          ['Số tài khoản', bank.account || '—', 'mono copy'],
          ['Chủ tài khoản', String(bank.holder || '—').toUpperCase()],
        ],
        content: dep.description || '',
      };
    }
    async function copy(text, button) {
      try { await navigator.clipboard.writeText(text); const old = button.textContent; button.textContent = '✓ Đã chép'; setTimeout(() => { button.textContent = old; }, 1200); }
      catch { say('Không sao chép được, vui lòng chọn và chép tay.', true); }
    }
    function payCard(dep, d, hasQr) {
      const p = payInfo(dep, d);
      const card = el('div', 'co-pc');
      const top = el('div', 'co-pc-top');
      const qrWrap = el('div', 'co-pc-qr');
      if (hasQr) { const q = el('img'); q.src = dep.qr_data_url; q.alt = 'Mã QR đặt cọc bàn'; qrWrap.append(q); }
      qrWrap.append(el('span', 'co-pc-scan', 'Quét mã VietQR'));
      const head = el('div', 'co-pc-head');
      head.append(el('span', 'co-pc-tag', p.tag), el('strong', 'co-pc-holder', p.holder), el('span', 'co-pc-label', 'TIỀN CỌC GIỮ BÀN'), el('span', 'co-pc-amount', p.amount));
      top.append(qrWrap, head);
      const rows = el('div', 'co-pc-rows');
      for (const [k, v, cls] of p.rows) {
        const row = el('div', 'co-pc-row'); const val = el('span', 'co-pc-val ' + (cls || ''), v);
        row.append(el('span', 'co-pc-key', k), val);
        if (cls && cls.includes('copy') && v !== '—') { const c = el('button', 'co-pc-copy', '⧉'); c.type = 'button'; c.setAttribute('aria-label', 'Sao chép số tài khoản'); c.addEventListener('click', () => copy(v, c)); row.append(c); }
        rows.append(row);
      }
      const content = el('div', 'co-pc-content');
      const ch = el('div', 'co-pc-content-head'); const cc = el('button', 'co-pc-copytext', 'Sao chép'); cc.type = 'button';
      cc.addEventListener('click', () => copy(p.content, cc));
      ch.append(el('span', null, 'NỘI DUNG CHUYỂN KHOẢN'), cc);
      content.append(ch, el('strong', null, p.content || '—'));
      const total = el('div', 'co-pc-total'); total.append(el('span', null, 'Khấu trừ 100% vào hóa đơn'), el('strong', null, p.amount));
      card.append(top, rows, content, total);
      return card;
    }

    async function depositPng(dep, d) {
      const p = payInfo(dep, d); const S = 2, W = 560, H = 640;
      const cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S;
      const g = cv.getContext('2d'); g.scale(S, S);
      const font = (w, s) => `${w} ${s}px "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif`;
      const rr = (x, y, w, h, r, fill, stroke) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); } };
      const fit = (t, max) => { t = String(t); while (g.measureText(t).width > max && t.length > 1) t = t.slice(0, -2) + '…'; return t; };
      rr(0, 0, W, H, 18, '#f3f8f6', '#c9dfd8');
      rr(24, 24, 160, 160, 14, '#ffffff', '#d8e7e2');
      if (dep.qr_data_url) { const img = new Image(); img.src = dep.qr_data_url; await img.decode().catch(() => {}); g.imageSmoothingEnabled = false; g.drawImage(img, 34, 34, 140, 140); g.imageSmoothingEnabled = true; }
      g.fillStyle = '#0f766e'; g.font = font(700, 12); g.textAlign = 'center'; g.fillText('Quét mã VietQR', 104, 204); g.textAlign = 'left';
      g.font = font(700, 12.5); const tw = g.measureText(p.tag).width + 20; rr(204, 28, tw, 26, 8, '#e2f2ec'); g.fillStyle = '#0f766e'; g.fillText(p.tag, 214, 45);
      g.fillStyle = '#0f3d3e'; g.font = font(800, 17); g.fillText(fit(p.holder, 330), 204, 84);
      g.strokeStyle = '#d8e7e2'; g.beginPath(); g.moveTo(204, 100); g.lineTo(W - 24, 100); g.stroke();
      g.fillStyle = '#5c7270'; g.font = font(700, 11.5); g.fillText('TIỀN CỌC GIỮ BÀN', 204, 124);
      g.fillStyle = '#0f766e'; g.font = font(800, 32); g.fillText(fit(p.amount, 330), 204, 164);
      g.setLineDash([4, 4]); g.beginPath(); g.moveTo(24, 228); g.lineTo(W - 24, 228); g.stroke(); g.setLineDash([]);
      let y = 244;
      for (const [k, v, cls] of p.rows) {
        rr(24, y, W - 48, 40, 10, '#ffffff', '#d8e7e2');
        g.fillStyle = '#5c7270'; g.font = font(500, 13.5); g.fillText(k, 40, y + 25);
        g.textAlign = 'right'; g.font = cls && cls.includes('mono') ? '600 13.5px Consolas, monospace' : font(700, 13.5);
        g.fillStyle = cls && cls.includes('accent') ? '#0f766e' : '#0f3d3e'; g.fillText(fit(v, 300), W - 40, y + 25); g.textAlign = 'left';
        y += 48;
      }
      rr(24, y + 2, W - 48, 70, 12, '#e2f2ec', '#bfe0d6');
      g.fillStyle = '#0f766e'; g.font = font(800, 11.5); g.fillText('NỘI DUNG CHUYỂN KHOẢN', 40, y + 26);
      g.fillStyle = '#0f3d3e'; g.font = font(800, 16); g.fillText(fit(p.content || '—', W - 80), 40, y + 54);
      y += 90;
      g.strokeStyle = '#d8e7e2'; g.beginPath(); g.moveTo(24, y); g.lineTo(W - 24, y); g.stroke();
      g.fillStyle = '#5c7270'; g.font = font(600, 13.5); g.fillText('Khấu trừ 100% vào hóa đơn dùng bữa', 40, y + 32);
      g.textAlign = 'right'; g.fillStyle = '#0f766e'; g.font = font(800, 19); g.fillText(p.amount, W - 40, y + 33); g.textAlign = 'left';
      return cv.toDataURL('image/png');
    }

    boardSave.addEventListener('click', async () => {
      const d = data(); if (!d.deposit) return;
      try { const url = await depositPng(d.deposit, d); const a = document.createElement('a'); a.href = url; a.download = 'qr-coc-ban-' + String(d.deposit.description || 'chatost').replace(/[^A-Za-z0-9]+/g, '-') + '.png'; a.click(); }
      catch (e) { say('Không tạo được ảnh: ' + e.message, true); }
    });

    function drawBoard() {
      const d = data(); const dep = d.deposit; if (!dep) { board.hidden = true; return; }
      const ok = dep.qr_data_url && /^data:image\/(png|jpeg|webp|gif);base64,/.test(dep.qr_data_url);
      boardInfo.replaceChildren(payCard(dep, d, ok));
      boardSend.hidden = false;
      boardTitle.textContent = dep.sent_at ? 'Mã QR cọc giữ bàn · đã gửi khách' : 'Mã QR cọc giữ bàn · sẵn sàng gửi';
    }
    function openBoard() { board.hidden = false; drawBoard(); boardClose.focus({ preventScroll: true }); }
    function closeBoard() { board.hidden = true; depCreate.focus({ preventScroll: true }); }

    async function createDeposit(id) {
      depCreate.disabled = true;
      try {
        const dd = data(id);
        say('Đang lưu thông tin bàn và tạo mã QR…');
        await flushProfile(id);
        const created = await api(base(id) + '/deposit', {
          method: 'POST',
          body: JSON.stringify({
            send: false,
            room_type_id: dd.roomTypeId || (tableZones[0] && tableZones[0].id) || undefined,
            adults: Number(dd.adults) || 2,
            dining_time: dd.diningTime || '19:00',
            special_requests: dd.specialRequests || '',
          }),
        });
        if (!hasBooking()) loadList();
        data(id).deposit = { ...created, sent_at: created.sent_at || (created.status === 'sent' ? new Date().toISOString() : null), paid: created.status === 'paid' || created.paid };
        if (id === currentId) { render(); openBoard(); }
        say('Đã tạo mã QR đặt cọc giữ bàn. Kiểm tra rồi bấm “Gửi QR cho khách”.');
      } catch (e) { say(e.message === 'Not Found' ? 'Chức năng đặt cọc chưa sẵn sàng.' : e.message, true); if (id === currentId) render(); }
    }
    async function sendDeposit(id) {
      depCreate.disabled = true; boardSend.disabled = true;
      try {
        let image = null; try { image = await depositPng(data(id).deposit, data(id)); } catch {}
        const r = await api(base(id) + '/deposit/send', { method: 'POST', body: JSON.stringify({ image_data_url: image }) });
        data(id).deposit = { ...data(id).deposit, sent_at: (r && r.sent_at) || new Date().toISOString() };
        say('Đã gửi mã QR đặt cọc bàn vào đoạn chat của thực khách.');
        if (id === currentId) closeBoard();
      } catch (e) { say('Gửi QR chưa thành công: ' + e.message, true); }
      finally { boardSend.disabled = false; if (id === currentId) render(); }
    }

    depCreate.addEventListener('click', () => {
      const step = depCreate.dataset.step;
      if (step === 'send') sendDeposit(currentId);
      else createDeposit(currentId);
    });
    boardSend.addEventListener('click', () => sendDeposit(currentId));
    depView.addEventListener('click', openBoard);
    boardClose.addEventListener('click', closeBoard);
    board.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeBoard(); } });
    aiBtn.addEventListener('click', () => analyze(currentId));
    handle.addEventListener('click', () => { root.classList.add('info-open'); nameField.control.focus({ preventScroll: true }); });
    closeBtn.addEventListener('click', () => { root.classList.remove('info-open'); handle.focus({ preventScroll: true }); });

    function show(id) {
      if (isConv(id)) forget(id);
      currentId = id; say(''); render();
      aiBtn.disabled = !isConv(id); board.hidden = true;
      if (isConv(id)) loadRemote(id);
    }
    function forget(id) { forms.delete(id); }

    let spinning = 0;
    async function analyze(id) {
      if (!isConv(id) || aiBtn.classList.contains('spinning')) return;
      const started = Date.now(); const ticket = ++spinning;
      aiBtn.classList.add('spinning'); aiBtn.setAttribute('aria-busy', 'true'); say('AI đang đọc hội thoại và điền thông tin đặt bàn…');
      try {
        await api(base(id) + '/analyze', { method: 'POST', body: '{}' });
        data(id).integrated = true;
        await loadProfile(id);
        say('Đã tích hợp: thông tin thực khách và lịch đặt bàn đã được cập nhật.');
      } catch (e) {
        say('Tích hợp chưa thành công: ' + e.message, true);
      } finally {
        await new Promise((ok) => setTimeout(ok, Math.max(0, 800 - (Date.now() - started))));
        if (ticket === spinning) { aiBtn.classList.remove('spinning'); aiBtn.removeAttribute('aria-busy'); }
      }
    }

    function onEvent(name, payload) {
      const id = payload && payload.conversation_id; if (!id) return;
      if (name === 'profile.updated') applyProfile(payload);
      else if (name === 'agreement.updated') { data(id).agreement = payload; if (id === currentId) render(); }
      else if (name === 'deposit.created' || name === 'deposit.paid') { data(id).deposit = { ...(data(id).deposit || {}), ...payload, paid: name === 'deposit.paid' || payload.paid }; if (id === currentId) render(); }
    }

    show(BOOKING_ID);
    function setInsights() {}
    return { panel, handle, show, forget, onEvent, setInsights };
  }

  function start() { renderList(); loadList(); connect(); }
  if (state.token) start(); else showLogin();
  if (window.matchMedia('(min-width: 761px)').matches) root.classList.add('open');
})();
