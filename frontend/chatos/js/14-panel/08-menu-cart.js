// Panel phải "Tích Hợp ChatOS" — Tab Món: tìm món, chọn món, giỏ hàng, nút "Lên đơn & tạo QR".
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js/14-panel (bên trong hàm buildInfoPanel) theo thứ tự tên.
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
  // nhóm món: mỗi nhóm một màu logo (biểu tượng đĩa trên thẻ món)
  const cats = [...new Set(menu.map((m) => m.category || 'Món'))];
  if (d.menuCat && !cats.includes(d.menuCat)) d.menuCat = '';
  const tone = (c) => ['heart', 'blue', 'leaf', 'flame'][Math.max(0, cats.indexOf(c)) % 4];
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
  find.placeholder = 'Tìm món, vd. phở, trà đào…';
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
      const card = el('div', 'co-food ' + tone(m.category || 'Món') + (q ? ' picked' : ''));
      const top = el('div', 'co-food-top');
      top.append(el('span', 'co-food-ico'));
      top.firstChild.append(icon('dish'));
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
      card.append(top, el('strong', 'co-food-name', m.name));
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
  // đầu thẻ: chuyển màu xanh logo, chữ vàng, ô tìm món ngay trong đầu thẻ
  const hero = el('div', 'co-menu-hero'),
    title = el('div', 'co-menu-title');
  title.append(icon('dish'), el('strong', null, 'Lên món cho khách'), el('span', null, menu.length + ' món'));
  hero.append(title, find);
  box.append(hero, chips, grid);
  // phiếu gọi món: dính ở đáy panel như giỏ hàng app đặt đồ ăn
  const n = d.cart.reduce((s, x) => s + x.qty, 0),
    sub = d.cart.reduce((s, x) => s + x.price * x.qty, 0);
  const cart = el('div', 'co-cart' + (n ? '' : ' empty'));
  if (!n) cart.append(el('div', 'co-cart-head', 'Chưa chọn món — bấm + ở món khách gọi'));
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
          throw new Error(
            'Địa chỉ giao ngoài vùng giao của quán — kiểm tra lại với chủ quán trước khi lên đơn giao hàng.',
          );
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
      'Đã lên đơn — kiểm tra bill QR rồi bấm “Gửi khách”.',
    ),
  );
  cart.append(make);
  box.append(cart);
}
