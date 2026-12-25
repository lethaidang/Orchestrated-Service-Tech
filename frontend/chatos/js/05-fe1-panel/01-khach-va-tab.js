// Panel phải: quốc gia / SĐT, đầu panel, thông tin khách, 4 tab, đồng bộ máy chủ, vẽ panel.
// Phụ trách: FE-1. Gồm các phần (theo thứ tự): 01-countries-phone, 02-header-quick-replies, 03-guest-form, 04-tabs, 05-server-sync, 06-render. GHÉP-GỌN
// Panel phải "Tích Hợp ChatOS" — Danh sách quốc gia, mã điện thoại (+84…), tách / ghép số điện thoại; dữ liệu từng chat `forms`.
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js/05-fe1-panel (bên trong hàm buildInfoPanel) theo thứ tự tên.
// ID photos are uploaded to the staff-only API and shown through authenticated fetches (blob URLs), never public URLs.
const COUNTRY_CODES =
  'VN US GB FR DE JP KR CN TW HK SG TH MY ID PH KH LA MM AU NZ CA IN RU IT ES NL BE CH AT SE NO DK FI IE PT PL CZ HU GR TR IL AE SA QA EG ZA NG KE MA BR AR CL CO PE MX UA RO BG HR RS SK SI LT LV EE IS LU MT CY BD PK LK NP MN KZ UZ BN TL MO'.split(
    ' ',
  );
let names;
try {
  names = new Intl.DisplayNames(['vi'], { type: 'region' });
} catch {
  names = { of: (c) => c };
}
const countries = COUNTRY_CODES.map((code) => ({ code, name: names.of(code) || code }));
const first = countries.shift();
countries.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
countries.unshift(first); // Việt Nam on top
// Mã điện thoại quốc tế cho ô "Số điện thoại" (mặc định +84). Số được lưu đầy đủ dạng +84912345678.
const DIAL = {
  VN: '84',
  US: '1',
  GB: '44',
  FR: '33',
  DE: '49',
  JP: '81',
  KR: '82',
  CN: '86',
  TW: '886',
  HK: '852',
  SG: '65',
  TH: '66',
  MY: '60',
  ID: '62',
  PH: '63',
  KH: '855',
  LA: '856',
  MM: '95',
  AU: '61',
  NZ: '64',
  CA: '1',
  IN: '91',
  RU: '7',
  IT: '39',
  ES: '34',
  NL: '31',
  BE: '32',
  CH: '41',
  AT: '43',
  SE: '46',
  NO: '47',
  DK: '45',
  FI: '358',
  IE: '353',
  PT: '351',
  PL: '48',
  CZ: '420',
  HU: '36',
  GR: '30',
  TR: '90',
  IL: '972',
  AE: '971',
  SA: '966',
  QA: '974',
  EG: '20',
  ZA: '27',
  NG: '234',
  KE: '254',
  MA: '212',
  BR: '55',
  AR: '54',
  CL: '56',
  CO: '57',
  PE: '51',
  MX: '52',
  UA: '380',
  RO: '40',
  BG: '359',
  HR: '385',
  RS: '381',
  SK: '421',
  SI: '386',
  LT: '370',
  LV: '371',
  EE: '372',
  IS: '354',
  LU: '352',
  MT: '356',
  CY: '357',
  BD: '880',
  PK: '92',
  LK: '94',
  NP: '977',
  MN: '976',
  KZ: '7',
  UZ: '998',
  BN: '673',
  TL: '670',
  MO: '853',
};
// "+84912345678" → { cc: 'VN', local: '912345678' }; mã trùng (+1 Mỹ/Canada, +7 Nga/Kazakhstan) ưu tiên `prefer`.
function splitPhone(phone, prefer) {
  const s = String(phone || '').replace(/[^\d+]/g, '');
  if (!s.startsWith('+')) return { cc: prefer || 'VN', local: String(phone || '') };
  const n = s.slice(1);
  const hits = COUNTRY_CODES.filter((c) => n.startsWith(DIAL[c])).sort(
    (a, b) => DIAL[b].length - DIAL[a].length,
  );
  if (!hits.length) return { cc: prefer || 'VN', local: s };
  const cc = hits.find((c) => c === prefer && DIAL[c].length === DIAL[hits[0]].length) || hits[0];
  return { cc, local: n.slice(DIAL[cc].length) };
}
// Ghép mã + số nhân viên gõ (bỏ số 0 đầu: 0912… → +84912…). Gõ cả "+…" thì giữ nguyên số quốc tế đó.
function joinPhone(cc, local) {
  const t = String(local || '').trim();
  if (!t) return '';
  if (t.startsWith('+')) return '+' + t.replace(/\D/g, '');
  return '+' + DIAL[cc] + t.replace(/\D/g, '').replace(/^0+/, '');
}

// conversationId -> { name, phone, country, address, notes, filledBy:{}, order, booking, cart, remote }
const forms = new Map();
let currentId = null;
const isConv = (id) => id && id !== BOOKING_ID;
const base = (id) => '/api/v1/inbox/conversations/' + encodeURIComponent(id);
// Panel phải "Tích Hợp ChatOS" — Đầu panel (nút ✦ Tích hợp, ⋯) + "Mẫu trả lời nhanh".
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js/05-fe1-panel (bên trong hàm buildInfoPanel) theo thứ tự tên.
const panel = el('aside', 'co-info');
panel.setAttribute('aria-label', 'Tích hợp ChatOS');
const head = el('header', 'co-info-head');
const closeBtn = el('button', 'co-info-close', '✕');
closeBtn.type = 'button';
closeBtn.setAttribute('aria-label', 'Đóng bảng Tích hợp ChatOS');
// "Tích hợp": AI re-reads the whole chat, refreshes the summary and auto-fills the guest details.
const aiBtn = el('button', 'co-ai');
aiBtn.type = 'button';
aiBtn.append(el('span', 'co-ai-icon', '✦'), el('span', null, 'Tích hợp'));
aiBtn.title = 'AI đọc lại đoạn chat, tóm tắt và tự điền thông tin';
aiBtn.setAttribute('aria-label', 'Tích hợp: AI phân tích đoạn chat');
// "⋯": câu trả lời mẫu nhân viên tự tạo. Bấm một câu → chèn vào ô nhắn (nhân viên tự bấm gửi); có thể thêm / xoá câu.
const moreBtn = el('button', 'co-more', '⋯');
moreBtn.type = 'button';
moreBtn.title = 'Câu trả lời mẫu của bạn';
moreBtn.setAttribute('aria-label', 'Câu trả lời mẫu của bạn');
moreBtn.setAttribute('aria-expanded', 'false');
head.append(el('h3', null, 'Tích hợp ChatOS'), aiBtn, moreBtn, closeBtn);
const quick = el('section', 'co-quick');
quick.hidden = true;
const quickTop = el('div', 'co-quick-head');
const quickX = el('button', 'co-quick-x', '✕');
quickX.type = 'button';
quickX.setAttribute('aria-label', 'Đóng câu trả lời mẫu');
quickTop.append(el('strong', null, 'Câu trả lời mẫu'), el('small', null, 'Bấm để chèn vào ô nhắn'), quickX);
const quickList = el('div', 'co-quick-list');
const quickForm = el('form', 'co-quick-form');
const qTitle = el('input');
qTitle.placeholder = 'Tên gợi ý (vd. Wifi, Chỗ đậu xe)';
qTitle.maxLength = 80;
qTitle.setAttribute('aria-label', 'Tên gợi ý');
const qText = el('textarea');
qText.rows = 3;
qText.placeholder = 'Nội dung câu trả lời gửi khách…';
qText.maxLength = 2000;
qText.setAttribute('aria-label', 'Nội dung gợi ý');
const qSave = el('button', 'co-btn primary', '＋ Lưu gợi ý');
qSave.type = 'submit';
quickForm.append(qTitle, qText, qSave);
quick.append(quickTop, quickList, quickForm);
const closeQuick = () => {
  quick.hidden = true;
  moreBtn.setAttribute('aria-expanded', 'false');
};
quickX.addEventListener('click', closeQuick);
function drawQuick(rows) {
  quickList.replaceChildren();
  if (!rows.length) {
    quickList.append(el('div', 'co-quick-empty', 'Chưa có câu mẫu nào. Tạo câu đầu tiên ở bên dưới.'));
    return;
  }
  for (const q of rows) {
    const row = el('div', 'co-quick-row');
    const use = el('button', 'co-quick-item');
    use.type = 'button';
    use.title = 'Chèn vào ô nhắn';
    use.append(el('strong', null, q.title), el('span', null, q.text));
    use.addEventListener('click', () => {
      closeQuick();
      root.classList.remove('info-open'); // điện thoại: đóng ngăn kéo để thấy ô nhắn
      composeText(q.text);
    });
    const del = el('button', 'co-quick-del', '🗑');
    del.type = 'button';
    del.title = 'Xoá câu mẫu';
    del.setAttribute('aria-label', 'Xoá câu mẫu ' + q.title);
    del.addEventListener('click', async () => {
      if (!confirm('Xoá câu mẫu “' + q.title + '”?')) return;
      try {
        await api('/api/v1/inbox/quick-replies/' + q.id, { method: 'DELETE', body: '{}' });
        row.remove();
        if (!quickList.querySelector('.co-quick-row')) drawQuick([]);
      } catch (e) {
        say('Không xoá được câu mẫu: ' + e.message, true);
      }
    });
    row.append(use, del);
    quickList.append(row);
  }
}
async function loadQuick() {
  quickList.replaceChildren(el('div', 'co-quick-empty', 'Đang tải…'));
  try {
    drawQuick(await api('/api/v1/inbox/quick-replies'));
  } catch (e) {
    quickList.replaceChildren(el('div', 'co-quick-empty', 'Không tải được: ' + e.message));
  }
}
moreBtn.addEventListener('click', () => {
  if (!quick.hidden) {
    closeQuick();
    return;
  }
  quick.hidden = false;
  moreBtn.setAttribute('aria-expanded', 'true');
  loadQuick();
});
quickForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = qText.value.trim();
  if (!text) {
    qText.focus();
    return;
  }
  qSave.disabled = true;
  try {
    await api('/api/v1/inbox/quick-replies', {
      method: 'POST',
      body: JSON.stringify({ title: qTitle.value.trim(), text }),
    });
    qTitle.value = '';
    qText.value = '';
    await loadQuick();
  } catch (err) {
    say('Không lưu được câu mẫu: ' + err.message, true);
  } finally {
    qSave.disabled = false;
  }
});
// Panel phải "Tích Hợp ChatOS" — Thẻ tóm tắt AI + các ô thông tin khách (họ tên, SĐT, chọn mã quốc gia, quốc gia, địa chỉ).
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js/05-fe1-panel (bên trong hàm buildInfoPanel) theo thứ tự tên.
const note = el('p', 'co-info-note');
const form = el('form', 'co-info-form');
form.noValidate = true;
// AI summary card: what this guest wants, the facts they gave, open questions, and a next step for staff.
const insights = el('section', 'co-insights');
const insightHead = el('div', 'co-box-head');
const insightTime = el('span', 'co-sum-time');
const readBtn = el('button', 'co-btn co-read');
readBtn.type = 'button';
readBtn.append(el('span', 'co-ai-icon', '✦'), el('span', null, 'AI đọc đoạn chat'));
readBtn.title = 'AI đọc toàn bộ đoạn chat và tóm tắt ý khách';
// (readBtn did the same as "✦ Tích hợp"; kept detached so existing state code still works)
const insightTitle = el('strong');
insightTitle.append(el('span', 'co-spark', '✦'), document.createTextNode(' AI tóm tắt khách'));
insightHead.append(insightTitle, insightTime);
const insightBody = el('div', 'co-insight-body');
insights.append(insightHead, insightBody);
form.addEventListener('submit', (e) => e.preventDefault());

const nameField = field('name', 'Họ và tên', 'input', {
  type: 'text',
  autocomplete: 'name',
  placeholder: 'Nguyễn Văn A',
});
const phoneField = field('phone', 'Số điện thoại', 'input', {
  type: 'tel',
  inputMode: 'tel',
  autocomplete: 'tel-national',
  placeholder: '912 345 678',
});
// nút chọn mã quốc gia trước ô số: [cờ] +84 ▾ → mở danh sách các nước có cờ + ô tìm (ảnh cờ trong /flags,
// vì Windows không vẽ được cờ emoji mà hiện chữ "VN", "KR")
const ccSelect = { value: 'VN' }; // mã quốc gia đang chọn cho số điện thoại
const ccBox = el('span', 'co-cc');
const ccBtn = el('button', 'co-cc-btn');
ccBtn.type = 'button';
ccBtn.setAttribute('aria-haspopup', 'listbox');
ccBtn.setAttribute('aria-expanded', 'false');
const ccMenu = el('div', 'co-cc-menu');
ccMenu.hidden = true;
const ccFind = el('input', 'co-cc-find');
ccFind.type = 'search';
ccFind.placeholder = 'Tìm nước hoặc mã (vd. Hàn, +82)';
ccFind.setAttribute('aria-label', 'Tìm quốc gia');
const ccList = el('div', 'co-cc-list');
ccList.setAttribute('role', 'listbox');
ccList.setAttribute('aria-label', 'Mã quốc gia của số điện thoại');
for (const c of countries) {
  const o = el('button', 'co-cc-opt');
  o.type = 'button';
  o.dataset.cc = c.code;
  o.setAttribute('role', 'option');
  o.dataset.find = (c.name + ' ' + c.code + ' +' + DIAL[c.code]).toLowerCase();
  o.append(flagImg(c.code), el('span', 'co-cc-name', c.name), el('span', 'co-cc-code', '+' + DIAL[c.code]));
  ccList.append(o);
}
ccMenu.append(ccFind, ccList);
ccBox.append(ccBtn, ccMenu);
const phoneRow = el('span', 'co-phone');
phoneRow.append(ccBox, phoneField.control);
function flagImg(cc) {
  const i = el('img', 'co-flag');
  i.src = '/flags/' + cc.toLowerCase() + '.svg';
  i.alt = '';
  i.width = 22;
  i.height = 16;
  i.decoding = 'async';
  i.onerror = () => {
    i.hidden = true;
  };
  return i;
}
function closeCc() {
  ccMenu.hidden = true;
  ccBtn.setAttribute('aria-expanded', 'false');
}
ccBtn.addEventListener('click', () => {
  if (!ccMenu.hidden) {
    closeCc();
    return;
  }
  ccMenu.hidden = false;
  ccBtn.setAttribute('aria-expanded', 'true');
  ccFind.value = '';
  filterCc();
  ccList.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  ccFind.focus();
});
function filterCc() {
  const q = ccFind.value.trim().toLowerCase();
  for (const o of ccList.children) o.hidden = !!q && !o.dataset.find.includes(q);
}
ccFind.addEventListener('input', filterCc);
ccFind.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeCc();
    ccBtn.focus();
  }
  if (e.key === 'Enter') {
    e.preventDefault();
    [...ccList.children].find((o) => !o.hidden)?.click();
  }
});
ccList.addEventListener('click', (e) => {
  const o = e.target.closest('.co-cc-opt');
  if (!o) return;
  pickCc(o.dataset.cc);
  closeCc();
  phoneField.control.focus();
});
document.addEventListener('click', (e) => {
  if (!ccMenu.hidden && !ccBox.contains(e.target)) closeCc();
});
phoneField.wrap.append(phoneRow);
phoneField.control.id = 'co-phone-local';
phoneField.wrap.htmlFor = phoneField.control.id; // bấm chữ "Số điện thoại" → vào ô số
function showCc(cc) {
  ccSelect.value = cc;
  ccBtn.replaceChildren(flagImg(cc), el('span', null, '+' + DIAL[cc]), el('span', 'co-cc-caret', '▾'));
  ccBtn.setAttribute(
    'aria-label',
    'Mã quốc gia: ' + (countries.find((c) => c.code === cc)?.name || cc) + ' +' + DIAL[cc] + ' (bấm để đổi)',
  );
  for (const o of ccList.children) o.setAttribute('aria-selected', String(o.dataset.cc === cc));
}
const addressField = field('address', 'Địa chỉ', 'textarea', {
  rows: 2,
  maxLength: 300,
  autocomplete: 'street-address',
  placeholder: 'Số nhà, đường, phường/xã, quận/huyện…',
});
// Panel phải "Tích Hợp ChatOS" — Tải thực đơn / thông tin quán, ghi chú, 4 tab Khách · Món · Giao hàng · Đặt bàn, giỏ món lưu trên máy.
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js/05-fe1-panel (bên trong hàm buildInfoPanel) theo thứ tự tên.
// ---- F&B: đơn món (mang về / giao hàng + shipper + QR) và đặt bàn ----
const money = (n) => Number(n || 0).toLocaleString('vi-VN') + ' ₫';
const ORDER_ST = {
  confirmed: 'Đã xác nhận',
  preparing: 'Đang làm',
  ready: 'Xong món',
  delivering: 'Đang giao',
  completed: 'Hoàn tất',
  cancelled: 'Đã huỷ',
};
const PAY_ST = { unpaid: 'Chưa thanh toán', qr_sent: 'Đã gửi QR', paid: 'Đã thanh toán' };
const BOOK_ST = {
  booked: 'Đã giữ bàn',
  seated: 'Khách đã đến',
  completed: 'Hoàn tất',
  cancelled: 'Đã huỷ',
  no_show: 'Khách không đến',
};
const options = (sel, map, value) => {
  sel.replaceChildren(
    ...Object.entries(map).map(([v, t]) => {
      const o = el('option', null, t);
      o.value = v;
      return o;
    }),
  );
  sel.value = value;
};
let menu = [];
let shopInfo = {}; // tên + địa chỉ quán: điểm lấy hàng của shipper
// gọi từ start(): bản chính thức chỉ có mã nhân viên sau khi đăng nhập
function loadShop() {
  api('/api/v1/inbox/menu')
    .then((rows) => {
      menu = Array.isArray(rows) ? rows : [];
      render();
    })
    .catch(() => {});
  api('/api/v1/inbox/shop')
    .then((s) => {
      shopInfo = s || {};
      render();
    })
    .catch(() => {});
}

const orderBox = el('div', 'co-fnb');
const bookBox = el('div', 'co-fnb');
const msg = el('p', 'co-info-msg');
msg.setAttribute('role', 'status');
const section = (cls, icon, title, tag, ...kids) => {
  const s = el('section', 'co-sec ' + cls);
  const h = el('div', 'co-sec-head');
  h.append(el('span', 'co-sec-icon', icon), el('span', 'co-sec-title', title));
  if (tag) h.append(tag);
  s.append(h, ...kids);
  return s;
};
const orderChip = el('span', 'co-chip-status'),
  bookChip = el('span', 'co-chip-status');
// Thẻ khách: đầu thẻ tóm tắt (avatar chữ cái · tên · kênh · đủ/thiếu), rồi Họ tên → Địa chỉ → SĐT
// 📌 Ghi chú của nhân viên về khách (lưu theo từng khách; AI không tự viết vào đây)
const notesInput = el('textarea', 'co-input co-notes');
notesInput.rows = 3;
notesInput.maxLength = 2000;
notesInput.placeholder = 'Vd. Ít cay · không hành · dị ứng đậu phộng · khách quen…';
notesInput.setAttribute('aria-label', 'Ghi chú và lưu ý về khách');
const notesField = el('label', 'co-field co-notes-field');
const notesLabel = el('span', 'co-label', 'Ghi chú & lưu ý');
notesLabel.append(el('span', 'co-sec-tag', 'Chỉ nhân viên thấy'));
notesField.append(notesLabel, notesInput);
const guestSec = section('guest', '', '', null, nameField.wrap, addressField.wrap, phoneField.wrap);
const gAvatar = el('span', 'co-g-avatar'),
  gName = el('strong', 'co-g-name'),
  gSub = el('small', 'co-g-sub'),
  gChip = el('span', 'co-chip-status');
const gText = el('div', 'co-g-text');
gText.append(gName, gSub);
// thanh thông tin khách luôn hiện trên cùng (avatar · tên · kênh · SĐT · đủ/thiếu)
const guestBar = el('div', 'co-guest-bar');
guestBar.append(gAvatar, gText, gChip);
guestSec.querySelector('.co-sec-head').remove();
function drawGuestHead(d) {
  const c = state.rows.find((r) => r.id === currentId);
  const name = String(d.name || '').trim();
  gName.textContent = name || 'Khách chưa có tên';
  gAvatar.textContent = name
    ? name
        .split(/\s+/)
        .filter(Boolean)
        .slice(-2)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
    : '?';
  gSub.textContent = [
    c ? (CHANNELS[c.channel]?.label || c.channel) + ' · ' + displayName(c) : '',
    d.phone || '',
  ]
    .filter(Boolean)
    .join(' · ');
  const miss = [
    ['họ tên', name],
    ['địa chỉ', d.address],
    ['SĐT', d.phone],
  ]
    .filter(([, v]) => !String(v || '').trim())
    .map(([k]) => k);
  gChip.textContent = !miss.length
    ? '✓ Đủ thông tin'
    : miss.length === 1
      ? 'Thiếu ' + miss[0]
      : 'Thiếu ' + miss.length + ' mục';
  gChip.className = 'co-chip-status ' + (miss.length ? 'sent' : 'accepted');
  gChip.hidden = !isConv(currentId); // khung chat thử "Trợ lý AI": không đánh giá thiếu/đủ
  gChip.title = miss.length
    ? 'Thiếu: ' + miss.join(', ') + '. Bấm “✦ Tích hợp” để điền từ đoạn chat, hoặc nhập tay.'
    : '';
}
const orderSec = section('order', '', 'Đặt món ăn', orderChip, notesField, orderBox); // ghi chú (ít cay, dị ứng…) nằm trên đầu, thấy trước khi lên món
const shipChip = el('span', 'co-chip-status'),
  shipBox = el('div', 'co-fnb');
const shipSec = section('ship', '', 'Giao hàng', shipChip, shipBox);
const bookSec = section('book', '', 'Đặt bàn', bookChip, bookBox);
// Bố cục: thanh khách (luôn hiện) → 4 tab: Khách · Món · Giao hàng · Đặt bàn — mỗi lúc chỉ hiện 1 phần cho gọn.
// Tab đang mở nhớ theo từng chat; chấm màu trên tab = trạng thái (có đơn / đã gửi QR / đã giữ bàn…).
form.append(guestSec, orderSec, shipSec, bookSec);
const TABS = [
  ['guest', 'user', 'Khách', guestSec, gChip],
  ['order', 'dish', 'Món', orderSec, orderChip],
  ['ship', 'truck', 'Giao hàng', shipSec, shipChip],
  ['book', 'calendar', 'Đặt bàn', bookSec, bookChip],
];
const tabBar = el('div', 'co-tabs');
tabBar.setAttribute('role', 'tablist');
tabBar.setAttribute('aria-label', 'Các phần của bảng Tích hợp');
const tabBtns = {};
for (const [k, ico, label] of TABS) {
  const b = el('button', 'co-tab');
  b.type = 'button';
  b.dataset.k = k; // màu riêng của từng tab (CSS)
  b.setAttribute('role', 'tab');
  const ic = el('span', 'co-tab-icon');
  ic.append(icon(ico));
  b.append(ic, el('span', 'co-tab-label', label), el('i', 'co-tab-dot'));
  b.addEventListener('click', () => switchTab(k));
  tabBtns[k] = b;
  tabBar.append(b);
}
function switchTab(k) {
  data().tab = k;
  render();
  form.scrollTop = 0;
}
function drawTabs(d, conv) {
  const tab = d.tab || (conv ? 'order' : 'guest');
  for (const [k, , label, sec, chip] of TABS) {
    const on = k === tab,
      b = tabBtns[k];
    sec.hidden = !on;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', String(on));
    const st = conv ? (chip.className.match(/\b(sent|accepted|void)\b/) || [])[0] || '' : ''; // chưa chọn chat: không hiện chấm
    b.querySelector('.co-tab-dot').className = 'co-tab-dot ' + st;
    b.title = label + (chip.textContent ? ': ' + chip.textContent : '');
  }
}
panel.append(head, quick, guestBar, tabBar, note, form, msg); // thông báo nằm dưới vùng cuộn → luôn thấy

const handle = el('button', 'co-info-handle');
handle.type = 'button';
handle.insertAdjacentHTML(
  'beforeend',
  '<span class="co-info-handle-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path class="bubble" d="M4.5 3.5h15A2.5 2.5 0 0 1 22 6v10a2.5 2.5 0 0 1-2.5 2.5H10l-5.5 3v-3A2.5 2.5 0 0 1 2 16V6a2.5 2.5 0 0 1 2.5-2.5Z"/><path class="spark" d="m12 6 1.4 4.6L18 12l-4.6 1.4L12 18l-1.4-4.6L6 12l4.6-1.4Z"/></svg></span>',
);
handle.append(el('span', 'co-info-handle-label', 'ChatOS'));
handle.setAttribute('aria-label', 'Mở bảng Tích hợp ChatOS');

function btn(text, kind) {
  const b = el('button', 'co-btn' + (kind ? ' ' + kind : ''), text);
  b.type = 'button';
  return b;
}
function field(key, label, tag, attrs) {
  const wrap = el('label', 'co-field');
  const control = el(tag, 'co-input');
  Object.assign(control, attrs);
  wrap.append(el('span', 'co-label', label), control);
  return { key, wrap, control };
}
function say(text, bad) {
  msg.textContent = text || '';
  msg.classList.toggle('bad', !!bad);
}
// Giỏ món đang chọn (chưa lên đơn) + hình thức nhận: lưu trên máy theo từng chat, thoát web / tải lại vẫn còn.
// (Thông tin khách, đơn, đặt bàn đã lưu trên máy chủ.)
const cartKey = (id) => 'chatos.cart.' + id;
function loadCart(id) {
  try {
    const v = JSON.parse(localStorage.getItem(cartKey(id)) || 'null');
    return v && Array.isArray(v.cart) ? v : null;
  } catch {
    return null;
  }
}
// dShip = địa chỉ giao đã chọn ở tab Giao hàng (riêng, không phụ thuộc đơn): { address, km, minutes, fee }
function saveCart(id, d) {
  try {
    if (d.cart.length || d.dShip || d.tab)
      localStorage.setItem(
        cartKey(id),
        JSON.stringify({ cart: d.cart, dShip: d.dShip || null, menuCat: d.menuCat || '', tab: d.tab || '' }),
      );
    else localStorage.removeItem(cartKey(id));
  } catch {
    /* bộ nhớ trình duyệt bị chặn */
  }
}
function data(id = currentId) {
  if (!forms.has(id)) {
    const saved = isConv(id) ? loadCart(id) : null;
    forms.set(id, {
      name: '',
      phone: '',
      phoneCc: '',
      notes: '',
      country: 'VN',
      address: '',
      filledBy: {},
      order: null,
      booking: null,
      cart: saved ? saved.cart : [],
      dShip: saved ? saved.dShip || null : null,
      menuCat: saved ? saved.menuCat || '' : '',
      tab: saved ? saved.tab || '' : '',
      remote: false,
    });
  }
  return forms.get(id);
}
// Panel phải "Tích Hợp ChatOS" — Đồng bộ với máy chủ: tải hồ sơ khách, đơn, đặt bàn; tự lưu khi nhân viên sửa.
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js/05-fe1-panel (bên trong hàm buildInfoPanel) theo thứ tự tên.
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
  try {
    applyProfile({ conversation_id: id, ...(await api(base(id) + '/profile')) }, true);
  } catch {
    /* backend not ready */
  }
}
async function loadFnb(id) {
  // đơn gần nhất đã huỷ → coi như chưa có đơn (khung đặt món / shipper để trống)
  try {
    const r = await api(base(id) + '/fnb');
    data(id).order = r.order && r.order.status !== 'cancelled' ? r.order : null;
    data(id).booking = r.booking && r.booking.status !== 'cancelled' ? r.booking : null;
  } catch {
    /* none yet */
  }
  if (id === currentId) render();
}
async function loadRemote(id) {
  // đã từng bấm "✦ Tích hợp" (mốc lưu trên máy chủ) → luôn hiện lại dữ liệu đã điền, kể cả sau khi tải lại trang
  try {
    const p = await api(base(id) + '/profile');
    if (p.integrated_at || data(id).integrated) applyProfile({ conversation_id: id, ...p }, true);
    else {
      // chưa tích hợp: vẫn hiện lại những gì NHÂN VIÊN đã tự gõ (đã lưu trên máy chủ) — phần AI chỉ hiện sau "✦ Tích hợp"
      const d = data(id),
        by = p.filled_by || {},
        staff = (k) => by[k] === 'staff' && p[k] != null && p[k] !== '';
      if (staff('full_name')) d.name = p.full_name;
      if (staff('phone')) d.phone = p.phone;
      if (staff('address')) d.address = p.address;
      if (staff('country')) d.country = String(p.country).toUpperCase();
      if (p.notes) d.notes = p.notes; // ghi chú luôn do nhân viên viết
      d.filledBy = Object.fromEntries(Object.entries(by).filter(([, v]) => v === 'staff'));
    }
  } catch {
    /* backend not ready */
  }
  await loadFnb(id);
}
let saveTimer = null;
async function saveNow(id, keepalive) {
  const d = data(id);
  const p = await api(base(id) + '/profile', {
    method: 'PUT',
    keepalive: !!keepalive,
    body: JSON.stringify({
      full_name: d.name,
      phone: d.phone,
      country: d.country,
      address: d.address,
      notes: d.notes,
    }),
  });
  if (p && p.filled_by) d.filledBy = p.filled_by;
  return p;
}
function queueSave() {
  const id = currentId;
  if (!isConv(id)) return;
  clearTimeout(saveTimer);
  saveId = id;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveNow(id).catch((e) => say('Chưa lưu được thông tin: ' + e.message, true));
  }, 600);
}
// vừa gõ mà chuyển chat / đóng tab / tải lại trang: lưu ngay, không chờ 0,6 giây
let saveId = null;
function flushPending(keepalive) {
  if (!saveTimer || !saveId) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  saveNow(saveId, keepalive).catch(() => {});
}
window.addEventListener('pagehide', () => flushPending(true));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushPending(true);
});
// Panel phải "Tích Hợp ChatOS" — Vẽ lại panel theo tab đang mở.
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js/05-fe1-panel (bên trong hàm buildInfoPanel) theo thứ tự tên.
// ---- render ----
function render() {
  const d = data();
  if (document.activeElement !== nameField.control) nameField.control.value = d.name;
  // số đã lưu (+84…) → mã quốc gia + phần số; chưa có số thì mã theo quốc gia của khách (AI điền khi bấm Tích hợp)
  const sp = splitPhone(d.phone, d.phoneCc || d.country);
  showCc(d.phone ? sp.cc : d.phoneCc || (DIAL[d.country] ? d.country : 'VN'));
  if (document.activeElement !== phoneField.control) phoneField.control.value = d.phone ? sp.local : '';
  if (document.activeElement !== notesInput) notesInput.value = d.notes || '';
  if (document.activeElement !== addressField.control) addressField.control.value = d.address || '';
  drawGuestHead(d);
  const conv = isConv(currentId);
  // lời nhắc ngắn: chỉ hiện khi chưa chọn chat, hoặc chat chưa từng bấm Tích hợp
  note.textContent = conv
    ? '✦ Bấm “Tích hợp” để AI đọc chat và điền thông tin khách.'
    : 'Chọn một cuộc chat ở danh sách để bắt đầu.';
  note.hidden = conv && !!d.integrated;
  if (!conv) {
    // chưa chọn chat: vẫn bấm được mọi tab, mỗi tab nhắc chọn chat (đơn / giao hàng / đặt bàn gắn với từng khách)
    for (const [box, chip, what] of [
      [orderBox, orderChip, 'lên món'],
      [shipBox, shipChip, 'tìm địa chỉ giao hàng'],
      [bookBox, bookChip, 'đặt bàn'],
    ]) {
      box.replaceChildren(
        el('p', 'co-fnb-hint', 'Chọn một cuộc chat khách ở danh sách bên trái để ' + what + '.'),
      );
      chip.textContent = '';
      chip.className = 'co-chip-status none';
    }
    drawTabs(d, false);
    return;
  }
  saveCart(currentId, d);
  drawOrder(d);
  drawShip(d);
  drawBooking(d);
  drawTabs(d, true);
}
// nút gọi API: khoá khi đang chạy, báo lỗi tiếng Việt từ máy chủ
async function act(button, fn, okText) {
  const id = currentId;
  if (button) button.disabled = true;
  try {
    await fn(id);
    if (okText) say(okText);
  } catch (e) {
    say(e.message, true);
  } finally {
    if (button) button.disabled = false;
    if (id === currentId) render();
  }
}
const line = (k, v, cls) => {
  const r = el('div', 'co-fnb-row' + (cls ? ' ' + cls : ''));
  r.append(el('span', null, k), el('strong', null, v));
  return r;
};
const input = (attrs) => {
  const i = el('input', 'co-input');
  Object.assign(i, attrs);
  return i;
};
