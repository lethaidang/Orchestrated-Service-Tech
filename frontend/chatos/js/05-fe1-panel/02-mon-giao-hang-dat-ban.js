// Panel phải: tab Món (đơn, bill QR, giỏ), Giao hàng, Đặt bàn.
// Phụ trách: FE-1. Gồm các phần (theo thứ tự): 07-order-bill, 08-menu-cart, 09-delivery, 10-booking. GHÉP-GỌN
// Panel phải "Tích Hợp ChatOS" — Tab Món: đơn đã lên, bill QR thanh toán (vẽ ảnh bill), gửi bill, đã nhận tiền.
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js/05-fe1-panel (bên trong hàm buildInfoPanel) theo thứ tự tên.
// Đặt món ăn: 1. Lên món → 2. Thanh toán (QR / đã nhận tiền). Giao hàng nằm ở khung "Đặt shipper giao hàng".
function step(n, title, state, sub) {
  const s = el('div', 'co-step ' + state),
    h = el('div', 'co-step-head');
  h.append(
    el('span', 'co-step-dot', state === 'done' ? '✓' : String(n)),
    el('strong', null, n + '. ' + title),
  );
  if (sub) h.append(el('small', null, sub));
  const body = el('div', 'co-step-body');
  s.append(h, body);
  orderBox.append(s);
  return body;
}
const patchOrder = (id, o, body) =>
  api('/api/v1/inbox/orders/' + o.id, { method: 'PATCH', body: JSON.stringify(body) }).then((r) => {
    data(id).order = r;
  });
// Bill QR thanh toán (mẫu Giáng Sinh) tạo sẵn ngay khi lên đơn: server trả QR + số liệu + danh sách kiểm tra,
// panel vẽ ảnh bill để nhân viên xem trước; "Gửi khách" gửi đúng ảnh này. Tên/địa chỉ khách đổi → vẽ lại.
const billCache = new Map();
const billKey = (o) => [o.id, o.total, data().name || ''].join('|');
function billCard(o) {
  const key = billKey(o),
    box = el('div', 'co-bill-card');
  if (!billCache.has(key)) {
    billCache.set(key, { loading: true });
    api('/api/v1/inbox/orders/' + o.id + '/qr')
      .then(async (q) => {
        const blob = await drawBill(q);
        billCache.set(key, { q, blob, url: URL.createObjectURL(blob) });
      })
      .catch((e) => billCache.set(key, { error: e.message }))
      .finally(() => {
        if (data().order && data().order.id === o.id) render();
      });
  }
  const s = billCache.get(key);
  if (s.loading) {
    box.append(el('p', 'co-fnb-hint', 'Đang tạo bill QR…'));
    return box;
  }
  if (s.error) {
    box.append(el('p', 'co-fnb-hint bad', 'Chưa tạo được bill: ' + s.error));
    return box;
  }
  const checks = el('ul', 'co-bill-checks');
  for (const c of s.q.checks) checks.append(el('li', c.ok ? 'ok' : 'bad', (c.ok ? '✓ ' : '⚠ ') + c.text));
  const img = el('img', 'co-bill-img');
  img.src = s.url;
  img.alt = 'Bill QR thanh toán đơn ' + s.q.code;
  img.title = 'Bấm để xem lớn';
  img.addEventListener('click', () => window.open(s.url, '_blank'));
  box.append(checks, img);
  return box;
}
async function sendBill(o) {
  const s = billCache.get(billKey(o));
  if (!s || !s.blob) throw new Error('Bill chưa tạo xong, đợi một chút rồi bấm lại.');
  if (!s.q.ready && !confirm('Bill còn mục cần kiểm tra (⚠). Vẫn gửi cho khách?'))
    throw new Error('Đã huỷ gửi.');
  const r = await api('/api/v1/inbox/orders/' + o.id + '/send-bill', {
    method: 'POST',
    body: s.blob,
    headers: { 'content-type': 'image/png' },
  });
  if (!r.order) throw new Error(r.error || 'Gửi bill không thành công.');
  if (r.message) upsertMessage(r.message);
  return r.order;
}
// Vẽ bill: dùng nguyên ảnh mẫu Giáng Sinh (public/brand/bill-christmas.png, 864×1152) rồi chỉ thay phần theo từng đơn:
// mã QR, tên khách, chi tiết đơn, tổng thanh toán, nội dung CK. Che chữ cũ bằng cách kéo giãn 1 cột nền sạch ngay cạnh
// (giữ đúng màu / gradient của mẫu). Đổi mẫu khác cùng bố cục thì chỉ cần sửa toạ độ trong BILL_BOX.
const BILL_TEMPLATE = '/brand/bill-christmas.png';
const BILL_BOX = {
  qrSx: 580,
  qr: [586, 144, 186, 180],
  qrDraw: [590, 148, 178],
  infoSx: 124,
  name: [140, 627, 600, 30],
  nameY: 642,
  detail: [140, 688, 630, 76],
  lines: [702, 726, 750],
  textX: 150,
  ink: '#2b1d16',
  red: '#8f1b1b',
  totSx: [
    [217, 840, 35],
    [226, 875, 51],
  ],
  tot: [218, 432],
  totX: 434,
  totY: [858, 887, 910],
};
async function drawBill(q) {
  const B = BILL_BOX,
    W = 864,
    H = 1152,
    cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  const load = async (src) => {
    const i = new Image();
    i.src = src;
    await i.decode();
    return i;
  };
  const [tpl, qr] = await Promise.all([load(BILL_TEMPLATE), load(q.qr_data_url)]);
  await document.fonts.load('700 18px "Be Vietnam Pro"').catch(() => {});
  await document.fonts.load('400 18px "Be Vietnam Pro"').catch(() => {});
  g.drawImage(tpl, 0, 0, W, H);
  const F = '"Be Vietnam Pro", system-ui, sans-serif';
  const patch = (sx, x, y, w, h) => g.drawImage(tpl, sx, y, 1, h, x, y, w, h);
  const vnd = (n) => Number(n || 0).toLocaleString('vi-VN') + ' VNĐ';
  // một dòng chữ có phần in đậm: parts = [[chữ, đậm?], …]; dài quá maxW thì tự thu nhỏ
  const rich = (parts, x, y, size, maxW, color, align = 'left') => {
    let s = size;
    const width = () =>
      parts.reduce((t, [txt, b]) => {
        g.font = (b ? '700 ' : '400 ') + s + 'px ' + F;
        return t + g.measureText(txt).width;
      }, 0);
    while (width() > maxW && s > 11) s -= 0.5;
    let cx = align === 'center' ? x - width() / 2 : x;
    g.fillStyle = color;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    for (const [txt, b] of parts) {
      g.font = (b ? '700 ' : '400 ') + s + 'px ' + F;
      g.fillText(txt, cx, y);
      cx += g.measureText(txt).width;
    }
  };
  // 1) mã QR (thẻ VietQR · MB giữ nguyên chữ của mẫu: LÊ THÁI ĐĂNG, STK 525662611)
  patch(B.qrSx, B.qr[0], B.qr[1], B.qr[2], B.qr[3]);
  g.imageSmoothingEnabled = false;
  g.drawImage(qr, B.qrDraw[0], B.qrDraw[1], B.qrDraw[2], B.qrDraw[2]);
  g.imageSmoothingEnabled = true;
  // 2) người chuyển (tên khách)
  patch(B.infoSx, B.name[0], B.name[1], B.name[2], B.name[3]);
  rich([[(q.bill.customer || '—').toUpperCase(), true]], B.textX, B.nameY, 19, 600, B.ink);
  // 3) chi tiết đơn: chỉ món — không in địa chỉ, không tính tiền ship
  patch(B.infoSx, B.detail[0], B.detail[1], B.detail[2], B.detail[3]);
  const dishes = q.bill.items.map((x) => x.qty + ' ' + x.name).join(', '),
    mw = 620;
  rich(
    [
      ['- Món: ', false],
      [vnd(q.bill.subtotal), true],
      [' (' + dishes + ')', false],
    ],
    B.textX,
    B.lines[0],
    17.5,
    mw,
    B.ink,
  );
  // 4) tổng thanh toán + nội dung chuyển khoản (2 cột nền: nửa trên / nửa dưới, tránh góc bo của khung vàng)
  for (const [sx, y0, h] of B.totSx) patch(sx, B.tot[0], y0, B.tot[1], h);
  rich([['TỔNG THANH TOÁN: ' + vnd(q.amount), true]], B.totX, B.totY[0], 25, 430, B.red, 'center');
  rich([['Nội dung chuyển khoản:', false]], B.totX, B.totY[1], 16.5, 430, B.ink, 'center');
  rich([[q.description, true]], B.totX, B.totY[2], 17, 430, B.ink, 'center');
  return await new Promise((ok, bad) =>
    cv.toBlob((b) => (b ? ok(b) : bad(new Error('Không tạo được ảnh bill'))), 'image/png'),
  );
}
function drawOrder(d) {
  const o = d.order;
  orderBox.replaceChildren();
  const paidOpen = o && o.payment_status === 'paid' && !['completed', 'cancelled'].includes(o.status);
  orderChip.textContent = o ? (paidOpen ? 'Đã thanh toán' : ORDER_ST[o.status] || o.status) : 'Chưa có đơn';
  orderChip.className =
    'co-chip-status ' +
    (!o
      ? 'none'
      : o.status === 'cancelled'
        ? 'void'
        : o.status === 'completed' || paidOpen
          ? 'accepted'
          : 'sent');
  if (!o) {
    const box = el('div', 'co-pick');
    orderBox.append(box);
    drawCart(d, box);
    return;
  }
  const open = !['completed', 'cancelled'].includes(o.status),
    paid = o.payment_status === 'paid';
  const hero = el('div', 'co-book-hero co-order-hero'),
    heroTxt = el('div');
  heroTxt.append(
    el('strong', null, o.fulfillment === 'delivery' ? 'Đơn giao tận nơi' : 'Đơn mang về'),
    el(
      'span',
      null,
      (paidOpen ? 'Đã thanh toán' : ORDER_ST[o.status] || o.status) + ' · ' + money(o.subtotal),
    ),
  );
  hero.append(icon('dish'), heroTxt, el('span', 'co-book-table', o.code));
  orderBox.append(hero);
  // 1. món đã lên
  const b1 = step(1, 'Lên món', 'done', o.code);
  const items = el('ul', 'co-fnb-items');
  for (const it of o.items) {
    const li = el('li');
    li.append(
      el('span', null, it.qty + ' × ' + it.name + (it.note ? ' (' + it.note + ')' : '')),
      el('b', null, money(it.price * it.qty)),
    );
    items.append(li);
  }
  b1.append(items);
  b1.append(line('Tổng tiền món', money(o.subtotal), 'total')); // chỉ món — phí ship / shipper ở tab Giao hàng
  if (o.wanted_at)
    b1.append(
      line(
        'Khách hẹn',
        new Date(o.wanted_at).toLocaleString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          day: '2-digit',
          month: '2-digit',
        }),
      ),
    );
  // 2. thanh toán: nhân viên tự bấm gửi QR (quy tắc chủ quán)
  const b2 = step(
    2,
    'Thanh toán',
    paid ? 'done' : open ? 'now' : 'todo',
    PAY_ST[o.payment_status] || o.payment_status,
  );
  if (!paid && open) {
    b2.append(billCard(o));
    const acts = el('div', 'co-box-actions');
    const send = btn(
      o.payment_status === 'qr_sent' ? 'Gửi lại cho khách' : 'Gửi khách',
      o.payment_status === 'qr_sent' ? '' : 'primary',
    );
    send.title = 'Gửi ảnh bill (QR + chi tiết đơn) vào đoạn chat kèm lời nhắn mời khách thanh toán.';
    send.addEventListener('click', () =>
      act(
        send,
        async (id) => {
          data(id).order = await sendBill(o);
        },
        'Đã gửi bill QR cho khách.',
      ),
    );
    const got = btn('✓ Đã nhận tiền', o.payment_status === 'qr_sent' ? 'primary' : '');
    got.title = 'Bấm khi khách đã chuyển khoản. Quán sẽ nhắn khách là đã nhận tiền.';
    got.addEventListener('click', () => {
      if (
        confirm(
          'Xác nhận đã nhận ' +
            money(o.total) +
            ' cho đơn ' +
            o.code +
            '? Khách sẽ được báo đã nhận tiền và đang lên món.',
        )
      )
        act(
          got,
          async (id) => {
            const dd = data(id);
            dd.order = await api('/api/v1/inbox/orders/' + o.id + '/paid', { method: 'POST', body: '{}' });
            if (dd.order.fulfillment === 'delivery') dd.tab = 'ship'; // mã đơn chuyển sang tab Giao hàng
          },
          o.fulfillment === 'delivery'
            ? 'Đã nhận tiền, mã đơn ' + o.code + ' đã sang tab Giao hàng.'
            : 'Đã nhận tiền và báo khách đang lên món.',
        );
    });
    acts.append(send, got);
    b2.append(acts);
  } else if (paid)
    b2.append(
      el(
        'p',
        'co-fnb-hint',
        'Đã nhận tiền' +
          (o.paid_at
            ? ' lúc ' +
              new Date(o.paid_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
            : '') +
          '.',
      ),
    );
  // cuối khung
  const acts = el('div', 'co-box-actions co-order-foot');
  if (open) {
    const cancel = btn('Huỷ đơn');
    // huỷ đơn → khung "Đặt món ăn" và "Đặt shipper" trở về như lúc chưa điền
    cancel.addEventListener('click', () => {
      if (confirm('Huỷ đơn ' + o.code + '?'))
        act(
          cancel,
          async (id) => {
            await patchOrder(id, o, { status: 'cancelled' });
            const dd = data(id);
            Object.assign(dd, { order: null, cart: [] });
          },
          'Đã huỷ đơn ' + o.code + '.',
        );
    });
    acts.append(cancel);
  }
  const fresh = btn('Đơn mới');
  fresh.title = 'Lên thêm một đơn khác cho khách này';
  fresh.addEventListener('click', () => {
    d.order = null;
    d.cart = [];
    render();
  });
  acts.append(fresh);
  orderBox.append(acts);
}
// Panel phải "Tích Hợp ChatOS" — Tab Món: tìm món, chọn món, giỏ hàng, nút "Lên đơn & tạo QR".
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js/05-fe1-panel (bên trong hàm buildInfoPanel) theo thứ tự tên.
// Lên món: đầu thẻ + tìm món → nhóm món → lưới thẻ món (+ / −) → phiếu gọi món dính đáy + Lên đơn. Chỉ lên món — không có hình thức nhận / giao hàng
// (đã chọn địa chỉ ở tab Giao hàng thì đơn là Giao tận nơi; chưa chọn thì là Mang về). Bill QR chỉ tính tiền món.
function drawCart(d, box) {
  const setQty = (m, n) => {
    const have = d.cart.find((x) => x.menu_item_id === m.id),
      q = Math.max(0, Math.min(99, n));
    if (!q) d.cart = d.cart.filter((x) => x !== have);
    else if (have) have.qty = q;
    else d.cart.push({ menu_item_id: m.id, name: m.name, price: Number(m.price), qty: q });
    render();
  };
  // nhóm món
  const cats = [...new Set(menu.map((m) => m.category || 'Món'))];
  if (d.menuCat && !cats.includes(d.menuCat)) d.menuCat = '';
  const chips = el('div', 'co-cat-chips');
  for (const c of ['', ...cats]) {
    const b = btn(c || 'Tất cả', 'chip' + ((d.menuCat || '') === c ? ' on' : ''));
    b.addEventListener('click', () => {
      d.menuCat = c;
      render();
    });
    chips.append(b);
  }
  // ô tìm món (giữ chữ đang gõ khi vẽ lại)
  const find = el('input', 'co-input co-dish-find');
  find.type = 'search';
  find.placeholder = 'Tìm món';
  find.value = d.menuFind || '';
  find.setAttribute('aria-label', 'Tìm món');
  const plain = (t) =>
    String(t || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .toLowerCase();
  const grid = el('div', 'co-menu-grid');
  const drawList = () => {
    grid.replaceChildren();
    const k = plain(find.value.trim());
    if (!menu.length) return grid.append(el('p', 'co-fnb-hint', 'Đang tải thực đơn…'));
    for (const m of menu) {
      if (d.menuCat && (m.category || 'Món') !== d.menuCat) continue;
      if (k && !plain(m.name).includes(k)) continue;
      const q = (d.cart.find((x) => x.menu_item_id === m.id) || {}).qty || 0;
      const card = el('div', 'co-food' + (q ? ' picked' : ''));
      const foot = el('div', 'co-food-foot');
      foot.append(el('b', 'co-food-price', money(m.price)));
      const ctl = el('div', 'co-food-qty');
      if (q) {
        const minus = btn('−');
        minus.setAttribute('aria-label', 'Bớt ' + m.name);
        minus.addEventListener('click', () => setQty(m, q - 1));
        ctl.append(minus, el('b', null, String(q)));
      }
      const plus = btn('+', 'primary');
      plus.setAttribute('aria-label', 'Thêm ' + m.name);
      plus.addEventListener('click', () => setQty(m, q + 1));
      ctl.append(plus);
      foot.append(ctl);
      card.append(el('strong', 'co-food-name', m.name));
      if (m.description) card.append(el('span', 'co-food-desc', m.description));
      card.append(foot);
      grid.append(card);
    }
    if (!grid.children.length)
      grid.append(el('p', 'co-fnb-hint', 'Không có món nào khớp “' + find.value.trim() + '”.'));
  };
  find.addEventListener('input', () => {
    d.menuFind = find.value;
    drawList();
  });
  drawList();
  // đầu thẻ: xanh than, chữ vàng, ô tìm món ngay trong đầu thẻ
  const hero = el('div', 'co-menu-hero'),
    title = el('div', 'co-menu-title');
  title.append(icon('dish'), el('strong', null, 'Thực đơn'), el('span', null, menu.length + ' món'));
  hero.append(title, find);
  box.append(hero, chips, grid);
  // phiếu gọi món: dính ở đáy panel như giỏ hàng app đặt đồ ăn
  const n = d.cart.reduce((s, x) => s + x.qty, 0),
    sub = d.cart.reduce((s, x) => s + x.price * x.qty, 0);
  const cart = el('div', 'co-cart' + (n ? '' : ' empty'));
  if (!n) cart.append(el('div', 'co-cart-head', 'Chưa có món nào'));
  else {
    const head = el('div', 'co-cart-head');
    head.append(icon('dish'), el('span', null, 'Phiếu gọi món'), el('span', 'co-cart-count', n + ' phần'));
    cart.append(head);
    for (const it of d.cart) {
      const r = el('div', 'co-cart-row');
      r.append(el('span', null, it.qty + ' × ' + it.name), el('b', null, money(it.price * it.qty)));
      cart.append(r);
    }
    const t = el('div', 'co-cart-sum');
    t.append(el('span', null, 'Tổng tiền món'), el('b', null, money(sub)));
    cart.append(t);
  }
  const make = btn(n ? 'Lên đơn & tạo QR · ' + money(sub) : 'Lên đơn & tạo QR', 'primary co-make');
  make.disabled = !n;
  make.title = 'Tạo đơn và bill QR thanh toán; nhân viên xem lại rồi tự bấm gửi khách.';
  make.addEventListener('click', () =>
    act(
      make,
      async (id) => {
        clearTimeout(saveTimer);
        const dd = data(id),
          pick = dd.dShip; // địa chỉ giao chọn ở tab Giao hàng → giao tận nơi; không có → mang về
        if (pick && pick.fee == null)
          throw new Error('Địa chỉ nằm ngoài vùng giao. Hỏi lại chủ quán trước khi lên đơn giao.');
        await saveNow(id); // tên/SĐT/địa chỉ đang gõ dở cũng được dùng
        dd.order = await api(base(id) + '/orders', {
          method: 'POST',
          body: JSON.stringify({
            fulfillment: pick ? 'delivery' : 'takeaway',
            items: dd.cart.map(({ menu_item_id, qty }) => ({ menu_item_id, qty })),
            guest_name: dd.name,
            guest_phone: dd.phone,
            ...(pick
              ? { address: dd.dShip.address, delivery_fee: dd.dShip.fee, delivery_km: dd.dShip.km }
              : {}),
          }),
        });
        dd.cart = [];
      },
      'Đã lên đơn. Xem lại bill rồi bấm “Gửi khách”.',
    ),
  );
  cart.append(make);
  box.append(cart);
}
// Panel phải "Tích Hợp ChatOS" — Tab Giao hàng: tìm địa chỉ trên bản đồ → bảng địa chỉ · quãng đường · phí ship (riêng, không cần đơn).
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js/05-fe1-panel (bên trong hàm buildInfoPanel) theo thứ tự tên.
// Khung "Đặt shipper giao hàng": tìm địa chỉ → bảng địa chỉ · km · phí ship. Chạy riêng, không cần đơn và không sửa đơn.
// Bản đồ Google (nhúng, giống hệt Google Maps, không cần khoá): có địa chỉ khách → chỉ đường từ quán tới khách;
// chưa có → vị trí quán. Chỉ nạp lại khi đổi địa chỉ (giữ chỗ nhân viên đang kéo / phóng to).
const SHOP_AT = '10.7651858,106.6871501',
  shipMapFrame = el('div', 'co-map-frame'),
  shipMapIframe = Object.assign(document.createElement('iframe'), {
    title: 'Bản đồ giao hàng',
    loading: 'lazy',
  });
shipMapFrame.append(shipMapIframe);
let shipMapSrc = '';
function updateShipMap(ship) {
  const to = ship?.to ? ship.to.lat + ',' + ship.to.lon : ship?.address || '';
  const src =
    'https://maps.google.com/maps?hl=vi&output=embed&' +
    (to ? 'saddr=' + SHOP_AT + '&daddr=' + encodeURIComponent(to) : 'q=' + SHOP_AT + '&z=16');
  if (src !== shipMapSrc) shipMapIframe.src = shipMapSrc = src;
}
// Địa chỉ giao liên kết với thẻ Khách và với đơn: chọn ở đây → ghi vào ô "Địa chỉ" của khách, và cập nhật đơn giao hàng
// đang có (kể cả đã thanh toán: tiền ship trả riêng cho shipper, backend cho đổi). Tải lại trang thì lấy lại từ đơn.
function drawShip(d) {
  shipBox.replaceChildren();
  const o = d.order && d.order.fulfillment === 'delivery' ? d.order : null;
  const shown =
    d.dShip ||
    (o && o.address
      ? {
          address: o.address,
          km: o.delivery_km == null ? null : Number(o.delivery_km),
          fee: Number(o.delivery_fee),
        }
      : null);
  const ready = o && (o.payment_status === 'paid' || o.status === 'completed'); // đã nhận tiền → xanh, có mã đơn
  shipChip.textContent = ready
    ? o.status === 'completed'
      ? 'Đã giao'
      : 'Mã ' + o.code
    : shown
      ? 'Đã chọn địa chỉ'
      : 'Chưa chọn địa chỉ';
  shipChip.className = 'co-chip-status ' + (ready ? 'accepted' : shown ? 'sent' : 'none');
  shipBox.append(
    addressPicker(
      'Địa chỉ hoặc link Google Maps…',
      async (qt, id) => {
        const dd = data(id); // qt: { address, km, minutes, fee, out_of_zone?, straight_line?, to }
        dd.dShip = qt;
        dd.address = qt.address;
        dd.filledBy = { ...dd.filledBy, address: 'staff' };
        await saveNow(id);
        const oo = dd.order;
        if (oo && oo.fulfillment === 'delivery')
          dd.order = await api('/api/v1/inbox/orders/' + oo.id, {
            method: 'PATCH',
            body: JSON.stringify({
              address: qt.address,
              delivery_km: qt.km,
              ...(qt.fee != null ? { delivery_fee: qt.fee } : {}),
            }),
          });
      },
      o ? 'Đã đổi địa chỉ giao của đơn.' : 'Đã chọn địa chỉ giao.',
      (shown && shown.address) || d.address || '',
    ),
  );
  if (shown) shipBox.append(shipTable(shown));
  if (o) shipBox.append(shipperCard(o));
  shipBox.append(shipMapFrame);
  updateShipMap(shown);
}
// Tìm địa chỉ giao hàng (OpenStreetMap): gõ ≥ 3 chữ → gợi ý (mọi nước, ưu tiên gần quán) → chọn → tính km từ quán + tiền ship kiểu Grab.
// Bản đồ miễn phí chặn máy chủ web → trình duyệt này lấy giúp các link máy chủ chưa lấy được rồi gửi lại (tối đa 3 lượt)
const MAP_HOSTS = ['photon.komoot.io', 'nominatim.openstreetmap.org', 'router.project-osrm.org'];
async function mapApi(path, params) {
  const fetched = {};
  for (let round = 0; ; round++) {
    const r = await api(path, { method: 'POST', body: JSON.stringify({ ...params, fetched }) });
    if (!r || !Array.isArray(r.need) || !r.need.length || round >= 3) return r;
    await Promise.all(
      r.need
        .filter((u) => MAP_HOSTS.includes(new URL(u).host) && !(u in fetched))
        .map(async (u) => {
          try {
            const res = await fetch(u, { signal: AbortSignal.timeout(10000) });
            fetched[u] = res.ok ? await res.json() : null;
          } catch {
            fetched[u] = null;
          }
        }),
    );
  }
}
function addressPicker(placeholder, onPick, okText, initial = '') {
  const wrap = el('div', 'co-map-picker');
  const search = input({ type: 'search', placeholder, className: 'co-input co-map-search' });
  search.value = initial; // địa chỉ đang có (đơn / thẻ Khách): bấm vào ô là hiện gợi ý
  const list = el('ul', 'co-map-suggest');
  list.hidden = true;
  search.addEventListener('focus', () => {
    if (list.hidden && search.value.trim().length >= 3) search.dispatchEvent(new Event('input'));
  });
  let timer = null,
    seq = 0;
  search.addEventListener('input', () => {
    clearTimeout(timer);
    const q = search.value.trim();
    if (q.length < 3) {
      list.hidden = true;
      return;
    }
    timer = setTimeout(async () => {
      const my = ++seq;
      try {
        const rows = await mapApi('/api/v1/inbox/maps/suggest', { q });
        if (my !== seq) return;
        list.replaceChildren();
        if (!Array.isArray(rows) || !rows.length) {
          list.append(el('li', 'empty', rows && rows.error ? rows.error : 'Không tìm thấy địa chỉ phù hợp'));
          list.hidden = false;
          return;
        }
        for (const s of rows) {
          const li = el('li');
          li.append(el('strong', null, s.main), el('small', null, s.secondary));
          li.tabIndex = 0;
          const pick = () =>
            act(
              search,
              async (id) => {
                list.hidden = true;
                say('Đang tính quãng đường…');
                const qt = await mapApi('/api/v1/inbox/maps/quote', {
                  place_id: s.place_id,
                  address: s.address || '',
                });
                if (!qt.address) throw new Error(qt.error || 'Không lấy được địa chỉ.');
                await onPick(qt, id);
              },
              okText,
            );
          li.addEventListener('click', pick);
          li.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') pick();
          });
          list.append(li);
        }
        list.hidden = false;
      } catch (e) {
        say(e.message, true);
      }
    }, 350);
  });
  wrap.append(search, list);
  return wrap;
}
// thẻ giao hàng 3 bước: địa chỉ giao tới → quãng đường từ quán → phí ship (chỉ hiện khi đã có địa chỉ giao)
// Shipper: đã thanh toán → mã đơn sẵn ở đây để đưa shipper (không cần bước chờ) → shipper giao xong → "Đã giao thành công":
// máy chủ nhắn khách chúc ngon miệng + cảm ơn, mã đơn ghim ở đầu chat tự ẩn.
function shipperCard(o) {
  const card = el('div', 'co-shipper');
  const head = el('div', 'co-shipper-code');
  const txt = el('div');
  txt.append(el('small', null, 'Mã đơn đưa shipper'), el('strong', null, o.code));
  const copy = btn('Chép mã');
  copy.addEventListener('click', () =>
    navigator.clipboard
      .writeText(o.code)
      .then(() => say('Đã chép mã ' + o.code + '.'))
      .catch(() => say('Không chép được, anh/chị đọc mã ' + o.code + ' cho shipper nhé.', true)),
  );
  head.append(txt, copy);
  card.append(head);
  const hint = (t) => card.append(el('p', 'co-fnb-hint', t));
  if (o.status === 'completed') return (hint('Đã giao thành công, đã gửi lời cảm ơn cho khách.'), card);
  if (o.payment_status !== 'paid') return (hint('Khách thanh toán xong mới giao cho shipper.'), card);
  // không cần bước chờ shipper: đã nhận tiền → mã đơn ở đây; shipper giao xong → bấm luôn (tên / SĐT shipper ghi nếu có)
  const name = input({ placeholder: 'Tên shipper', value: o.shipper_name || '' });
  const phone = input({ placeholder: 'SĐT shipper', type: 'tel', value: o.shipper_phone || '' });
  const done = btn('✓ Đã giao thành công', 'primary');
  done.addEventListener('click', () => {
    if (confirm('Shipper đã giao đơn ' + o.code + ' cho khách? Khách sẽ nhận lời chúc ngon miệng và cảm ơn.'))
      act(
        done,
        (id) =>
          patchOrder(id, o, {
            ...(name.value.trim() ? { shipper_name: name.value } : {}),
            ...(phone.value.trim() ? { shipper_phone: phone.value } : {}),
            status: 'completed',
          }),
        'Đã giao xong và gửi lời cảm ơn cho khách.',
      );
  });
  const row = el('div', 'co-shipper-who');
  row.append(name, phone);
  card.append(row, done);
  return card;
}
function shipTable({ address, km, minutes, fee, straight_line }) {
  const card = el('div', 'co-route');
  const step = (ico, k, v, cls) => {
    const r = el('div', 'co-route-step' + (cls ? ' ' + cls : '')),
      t = el('div', 'co-route-txt');
    t.append(el('small', null, k), el('strong', null, v));
    const i = el('span', 'co-route-ico');
    i.append(icon(ico));
    r.append(i, t);
    card.append(r);
  };
  const way = straight_line ? ' (đường chim bay)' : minutes ? ' · ~' + minutes + ' phút' : '';
  step('pin', 'Giao tới', address);
  step('route', 'Quãng đường từ quán', km != null ? km.toLocaleString('vi-VN') + ' km' + way : '— km');
  if (fee == null) step('wallet', 'Phí ship', 'Ngoài vùng giao, hỏi lại chủ quán', 'fee out-of-zone');
  else step('wallet', 'Phí ship', money(fee), 'fee');
  return card;
}
// Panel phải "Tích Hợp ChatOS" — Tab Đặt bàn: tìm bàn trống, giữ bàn, đổi trạng thái.
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js/05-fe1-panel (bên trong hàm buildInfoPanel) theo thứ tự tên.
function drawBooking(d) {
  const b = d.booking;
  bookBox.replaceChildren();
  bookChip.textContent = b ? BOOK_ST[b.status] || b.status : 'Chưa đặt';
  bookChip.className =
    'co-chip-status ' +
    (!b
      ? 'none'
      : ['cancelled', 'no_show'].includes(b.status)
        ? 'void'
        : b.status === 'booked'
          ? 'sent'
          : 'accepted');
  if (b) {
    const at = (o) => new Date(b.booked_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', ...o });
    const ticket = el('article', 'co-ticket ' + b.status),
      top = el('div', 'co-ticket-top'),
      rows = el('div', 'co-ticket-rows');
    top.append(
      el('span', 'co-ticket-mark', '✓'),
      el('strong', null, b.status === 'booked' ? 'Đặt bàn thành công' : BOOK_ST[b.status] || b.status),
      el('span', 'co-ticket-code', b.code),
    );
    const info = [
      ['clock', 'Giờ đến', at({ hour: '2-digit', minute: '2-digit' })],
      ['calendar', 'Ngày', at({ weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })],
      ['users', 'Số người', b.party_size + ' người'],
      ['table', 'Bàn', [b.table_code, b.area].filter(Boolean).join(' · ')],
      ['user', 'Khách', b.guest_name],
      ['phone', 'Điện thoại', b.guest_phone],
    ];
    for (const [ico, k, v] of info)
      if (v) {
        const r = el('div', 'co-ticket-row');
        const key = el('span');
        key.append(icon(ico), k);
        r.append(key, el('strong', null, v));
        rows.append(r);
      }
    ticket.append(top, rows);
    bookBox.append(ticket);
    // huỷ bàn → khung "Đặt bàn" trở về form trống như ban đầu
    const setStatus = (b2, status, msg) =>
      b2.addEventListener(
        'click',
        () =>
          (status !== 'cancelled' || window.confirm('Khách huỷ đặt bàn ' + b.code + '?')) &&
          act(
            b2,
            async (id) => {
              const r = await api('/api/v1/inbox/bookings/' + b.id, {
                method: 'PATCH',
                body: JSON.stringify({ status }),
              });
              const dd = data(id);
              if (r.status === 'cancelled')
                Object.assign(dd, { booking: null, bDate: null, bTime: null, bSize: null, bFree: null });
              else dd.booking = r;
            },
            msg,
          ),
      );
    const fresh = btn('Đặt bàn khác');
    fresh.addEventListener('click', () => {
      d.booking = null;
      render();
    });
    const acts = el('div', 'co-box-actions co-ticket-acts');
    if (b.status === 'booked') {
      const arrived = btn('Khách đã đến', 'primary');
      setStatus(arrived, 'seated', 'Đã ghi nhận khách đến.');
      const cancel = btn('Khách huỷ', 'co-cancel');
      setStatus(cancel, 'cancelled', 'Đã huỷ đặt bàn.');
      acts.append(arrived, cancel);
    }
    acts.append(fresh);
    bookBox.append(acts);
    return;
  }
  const ymd = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(t);
  const today = ymd(new Date()),
    dayAfter = (n) => ymd(new Date(Date.parse(today + 'T12:00:00+07:00') + n * 864e5));
  const weekday = (v) =>
    new Date(v + 'T12:00:00+07:00').toLocaleDateString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      weekday: 'long',
    });
  const ddmm = (v) => v.slice(8, 10) + '/' + v.slice(5, 7);
  const date = input({ type: 'date', min: today, value: d.bDate && d.bDate >= today ? d.bDate : today });
  date.classList.add('co-book-other');
  const hm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const mins = (t, def) => {
    const [h, m] = String(t || def)
      .split(':')
      .map(Number);
    return h * 60 + (m || 0);
  };
  const nowVN = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
  // giờ nhận đặt: theo giờ mở cửa, mỗi 30 phút, hôm nay thì bỏ giờ đã qua
  const slots = [];
  for (
    let m = Math.ceil(mins(shopInfo.open_time, '07:00') / 30) * 30;
    m <= mins(shopInfo.close_time, '22:00');
    m += 30
  )
    if (date.value !== today || m > mins(nowVN)) slots.push(hm(m));
  const time = {
    value: slots.includes(d.bTime) ? d.bTime : slots.includes('19:00') ? '19:00' : slots[0] || '',
  };
  const people = Math.max(1, Math.min(50, Number(d.bSize) || 2));
  const size = { value: String(people) };
  const keep = () => {
    d.bDate = date.value;
    d.bTime = time.value;
    d.bSize = people;
    d.bFree = null;
  };
  const pick = (k, v) => {
    keep();
    d[k] = v;
    render();
  };
  const choice = (cls, on, onClick, ...kids) => {
    const b = el('button', cls + (on ? ' on' : ''));
    b.type = 'button';
    b.setAttribute('aria-pressed', String(on));
    b.append(...kids);
    b.addEventListener('click', onClick);
    return b;
  };
  const section = (label, ...kids) => {
    const x = el('div', 'co-book-sec');
    x.append(el('span', 'co-book-label', label), ...kids);
    return x;
  };
  // thẻ đầu: xanh than như nền logo, chữ vàng ngọn lửa
  const card = el('div', 'co-book-form'),
    hero = el('div', 'co-book-hero'),
    heroTxt = el('div');
  heroTxt.append(el('strong', null, 'Giữ bàn cho khách'), el('span', null, 'Chọn ngày, giờ đến và số người'));
  hero.append(icon('calendar'), heroTxt);
  const body = el('div', 'co-book-body');
  // ngày: hôm nay · ngày mai · ngày kia · ngày khác (lịch)
  const days = el('div', 'co-book-days');
  for (const [n, name] of [
    [0, 'Hôm nay'],
    [1, 'Ngày mai'],
    [2, ''],
  ]) {
    const v = dayAfter(n);
    days.append(
      choice(
        'co-book-day',
        date.value === v,
        () => pick('bDate', v),
        el('b', null, name || weekday(v)),
        el('small', null, ddmm(v)),
      ),
    );
  }
  const other = el(
    'label',
    'co-book-day other' + ([0, 1, 2].some((n) => dayAfter(n) === date.value) ? '' : ' on'),
  );
  other.append(el('b', null, 'Khác'), date);
  days.append(other);
  date.addEventListener('change', () => pick('bDate', date.value));
  // giờ: lưới nút theo buổi
  const times = el('div', 'co-book-times');
  if (!slots.length)
    times.append(el('p', 'co-fnb-hint', 'Hôm nay đã hết giờ nhận đặt bàn, chọn ngày khác nhé.'));
  for (const [name, from, to] of [
    ['Sáng', 0, 660],
    ['Trưa', 660, 840],
    ['Chiều', 840, 1020],
    ['Tối', 1020, 1440],
  ]) {
    const list = slots.filter((x) => mins(x) >= from && mins(x) < to);
    if (!list.length) continue;
    const grid = el('div', 'co-book-slots');
    for (const x of list) grid.append(choice('co-book-slot', time.value === x, () => pick('bTime', x), x));
    const g = el('div', 'co-book-period');
    g.append(el('small', null, name), grid);
    times.append(g);
  }
  // số người: − n + và chọn nhanh
  const stepper = el('div', 'co-dish-qty co-book-people');
  const minus = btn('−');
  minus.setAttribute('aria-label', 'Bớt 1 người');
  minus.disabled = people <= 1;
  const plus = btn('+');
  plus.setAttribute('aria-label', 'Thêm 1 người');
  plus.disabled = people >= 50;
  minus.addEventListener('click', () => pick('bSize', people - 1));
  plus.addEventListener('click', () => pick('bSize', people + 1));
  const count = el('b');
  count.append(icon('users'), people + ' người');
  stepper.append(minus, count, plus);
  const quick = el('div', 'co-book-quick');
  for (const n of [2, 4, 6, 8, 10])
    quick.append(choice('co-book-slot', people === n, () => pick('bSize', n), String(n)));
  const peopleRow = el('div', 'co-book-people-row');
  peopleRow.append(stepper, quick);
  body.append(section('Ngày', days), section('Giờ đến', times), section('Số người', peopleRow));
  card.append(hero, body);
  bookBox.append(card);
  // tóm tắt + kiểm tra bàn trống
  const sum = el('div', 'co-book-sum');
  sum.append(
    icon('clock'),
    el(
      'span',
      null,
      weekday(date.value).replace(/^./, (c) => c.toUpperCase()) +
        ' ' +
        ddmm(date.value) +
        (time.value ? ' · ' + time.value : '') +
        ' · ' +
        people +
        ' người',
    ),
  );
  bookBox.append(sum);
  const check = btn('Kiểm tra bàn trống', 'primary co-book-check');
  check.disabled = !time.value;
  check.addEventListener('click', () =>
    act(check, async (id) => {
      keep();
      const q = new URLSearchParams({ date: date.value, time: time.value, party_size: size.value });
      data(id).bFree = await api('/api/v1/inbox/tables?' + q);
    }),
  );
  if (!d.bFree) return bookBox.append(check);
  const t = d.bFree.tables && d.bFree.tables[0];
  const res = el('div', 'co-book-result' + (t ? '' : ' bad'));
  if (!t) {
    res.append(
      el('strong', null, 'Khung giờ này đã hết bàn phù hợp'),
      el('span', null, 'Thử giờ khác hoặc ngày khác nhé.'),
    );
    return bookBox.append(res, check);
  }
  const head = el('div', 'co-book-result-head');
  head.append(
    el('strong', null, 'Còn ' + d.bFree.tables.length + ' bàn trống'),
    el('span', 'co-book-table', t.code),
  );
  res.append(head, el('span', null, 'Gợi ý ' + t.code + ' · ' + t.area + ' · ' + t.seats + ' chỗ'));
  const hold = btn('Giữ bàn ' + t.code, 'co-book-hold');
  hold.addEventListener('click', () =>
    act(
      hold,
      async (id) => {
        clearTimeout(saveTimer);
        await saveNow(id);
        const dd = data(id);
        dd.booking = await api(base(id) + '/bookings', {
          method: 'POST',
          body: JSON.stringify({
            date: date.value,
            time: time.value,
            party_size: Number(size.value),
            guest_name: dd.name,
            guest_phone: dd.phone,
          }),
        });
        dd.bFree = null;
      },
      'Đã giữ bàn.',
    ),
  );
  res.append(hold);
  bookBox.append(res);
}
