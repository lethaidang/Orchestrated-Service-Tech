// Panel phải "Tích Hợp ChatOS" — Tab Giao hàng: tìm địa chỉ trên bản đồ, quãng đường, tiền ship, shipper.
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js/14-panel (bên trong hàm buildInfoPanel) theo thứ tự tên.
// Khung "Đặt shipper giao hàng"
function drawShip(d) {
  const o = d.order;
  shipBox.replaceChildren();
  const done = o && o.status === 'completed';
  shipChip.textContent = !o
    ? 'Chưa có đơn'
    : o.status === 'cancelled'
      ? 'Đơn đã huỷ'
      : done
        ? o.fulfillment === 'delivery'
          ? 'Đã giao'
          : 'Khách đã nhận'
        : o.fulfillment !== 'delivery'
          ? 'Chưa chọn địa chỉ'
          : o.status === 'delivering'
            ? 'Đang giao'
            : o.shipper_name
              ? 'Đã có shipper'
              : 'Chưa đặt shipper';
  shipChip.className =
    'co-chip-status ' +
    (!o || o.status === 'cancelled' || (!done && o.fulfillment !== 'delivery')
      ? 'none'
      : done
        ? 'accepted'
        : 'sent');
  if (!o) {
    // chưa lên đơn: chỉ chọn địa chỉ giao (km, phí ship). Shipper đặt sau, khi đơn đã có — không dính tới phần Lên món.
    shipChip.textContent = d.dShip ? 'Đã chọn địa chỉ' : 'Chưa chọn địa chỉ';
    shipChip.className = 'co-chip-status ' + (d.dShip ? 'sent' : 'none');
    shipBox.append(
      addressPicker(
        '🔍 Địa chỉ hoặc link Google Maps…',
        async (qt, id) => {
          const dd = data(id);
          dd.dShip = { address: qt.address, km: qt.km, minutes: qt.minutes, fee: qt.fee };
        },
        '📍 Đã chọn địa chỉ giao — tiền ship tính theo km.',
      ),
    );
    if (d.dShip) shipBox.append(shipTable(d.dShip.address, d.dShip.km, d.dShip.minutes, d.dShip.fee)); // chưa chọn địa chỉ → ẩn thẻ
    shipBox.append(el('p', 'co-fnb-hint', 'Đặt shipper sau khi đơn đã lên.'));
    return;
  }
  if (o.status === 'cancelled') return;
  if (done) {
    if (o.shipper_name)
      shipBox.append(line('Shipper', o.shipper_name + (o.shipper_phone ? ' · ' + o.shipper_phone : '')));
    return;
  }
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
function addressPicker(placeholder, onPick, okText) {
  const wrap = el('div', 'co-map-picker');
  const search = input({ type: 'search', placeholder, className: 'co-input co-map-search' });
  const list = el('ul', 'co-map-suggest');
  list.hidden = true;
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
function shipTable(address, km, minutes, fee) {
  const card = el('div', 'co-route');
  const step = (ico, k, v, cls) => {
    const r = el('div', 'co-route-step' + (cls ? ' ' + cls : '')),
      t = el('div', 'co-route-txt');
    t.append(el('small', null, k), el('strong', null, v));
    r.append(el('span', 'co-route-ico', ico), t);
    card.append(r);
  };
  step('📍', 'Giao tới', address);
  step(
    '🛣️',
    'Quãng đường từ quán',
    km != null ? km.toLocaleString('vi-VN') + ' km' + (minutes ? ' · ~' + minutes + ' phút' : '') : '— km',
  );
  step('🛵', 'Phí ship', money(fee), 'fee');
  return card;
}
function deliveryMap(o) {
  const wrap = el('div', 'co-map');
  wrap.append(
    addressPicker(
      '🔍 Đổi địa chỉ hoặc link Maps…',
      async (qt, id) => {
        await patchOrder(id, o, { address: qt.address, delivery_fee: qt.fee, delivery_km: qt.km });
        quotes.set(o.id, qt);
      },
      '📍 Đã cập nhật địa chỉ giao — tiền ship tính theo số km.',
    ),
  );
  if (o.address) {
    const qt = quotes.get(o.id);
    wrap.append(
      shipTable(o.address, o.delivery_km, qt && qt.address === o.address ? qt.minutes : null, o.delivery_fee),
    );
  }
  return wrap;
}
// quán tự đặt shipper (lấy tại quán → giao tới khách). Tiền ship khách trả riêng cho shipper, không nằm trong bill QR.
function drawDelivery(o, box) {
  const going = o.status === 'delivering',
    bill = o.subtotal + o.delivery_fee,
    cod = Math.max(0, o.payment_status === 'paid' ? bill - o.total : bill);
  const finish = (text, ok) => {
    const b = btn(text, going ? 'primary' : '');
    b.addEventListener('click', () => act(b, (id) => patchOrder(id, o, { status: 'completed' }), ok));
    return b;
  };
  if (o.fulfillment !== 'delivery') {
    // nhân viên tự tìm địa chỉ giao: chỉ có ô tìm, không nhắc theo đơn (chọn xong mới có phí ship + shipper)
    box.append(
      addressPicker(
        '🔍 Địa chỉ hoặc link Google Maps…',
        async (qt, id) => {
          await patchOrder(id, o, {
            fulfillment: 'delivery',
            address: qt.address,
            delivery_fee: qt.fee,
            delivery_km: qt.km,
          });
          quotes.set(o.id, qt);
        },
        '🛵 Đã thêm địa chỉ giao — tiền ship tính theo km.',
      ),
    );
    return;
  }
  box.append(deliveryMap(o));
  const feeRow = el('div', 'co-fnb-row co-fee');
  const fee = input({
    type: 'number',
    min: 0,
    max: 1000000,
    step: 1000,
    value: o.delivery_fee,
    className: 'co-input co-fee-input',
  });
  fee.setAttribute('aria-label', 'Tiền ship');
  const saveFee = () => {
    const v = Math.max(0, Math.round(Number(fee.value) || 0));
    if (v === Number(o.delivery_fee)) return;
    act(fee, (id) => patchOrder(id, o, { delivery_fee: v }), 'Đã cập nhật tiền ship.');
  };
  fee.addEventListener('change', saveFee);
  fee.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      fee.blur();
    }
  });
  const feeWrap = el('span', 'co-fee-wrap');
  feeWrap.append(fee, el('em', null, '₫'));
  feeRow.append(el('span', null, 'Chỉnh tiền ship (nếu cần)'), feeWrap);
  box.append(
    feeRow,
    line(
      'Shipper thu của khách',
      money(cod) + (o.payment_status === 'paid' ? ' (món đã trả)' : ' (món + ship)'),
      'cod',
    ),
  );
  const sName = input({ type: 'text', value: o.shipper_name || '', placeholder: 'Tên shipper' });
  const sPhone = input({ type: 'tel', value: o.shipper_phone || '', placeholder: 'SĐT shipper' });
  const pair = el('div', 'co-fnb-pair');
  pair.append(sName, sPhone);
  box.append(pair);
  const acts = el('div', 'co-box-actions');
  const book = btn(going ? 'Cập nhật shipper' : '🛵 Đặt shipper', going ? '' : 'primary');
  book.addEventListener('click', () =>
    act(
      book,
      async (id) => {
        if (!sName.value.trim()) {
          sName.focus();
          throw new Error('Nhập tên shipper trước.');
        }
        const body = { shipper_name: sName.value, shipper_phone: sPhone.value };
        if (!going) body.status = 'delivering';
        await patchOrder(id, o, body);
      },
      going ? 'Đã cập nhật shipper.' : '✅ Đã giao đơn cho shipper ' + (sName.value.trim() || '') + '.',
    ),
  );
  acts.append(book);
  if (going) acts.append(finish('✓ Đã giao xong', 'Đơn đã giao xong.'));
  if (o.address) {
    const copyBtn = btn('⧉ Chép cho shipper');
    copyBtn.addEventListener('click', async () => {
      const text = [
        `Đơn ${o.code}`,
        `Lấy tại: ${shopInfo.name || ''} - ${shopInfo.address || ''}`,
        `Giao tới: ${o.address}`,
        `Khách: ${[o.guest_name, o.guest_phone].filter(Boolean).join(' - ')}`,
        ...o.items.map((x) => `${x.qty} x ${x.name}`),
        `Tiền món: ${money(o.subtotal)}`,
        `Tiền ship: ${money(o.delivery_fee)}`,
        `Thu của khách: ${money(cod)}${o.payment_status === 'paid' ? ' (tiền món đã chuyển khoản)' : ' (món + ship)'}`,
      ].join('\n');
      try {
        await navigator.clipboard.writeText(text);
        say('Đã chép thông tin giao hàng — dán gửi cho shipper.');
      } catch {
        say('Không chép được, hãy chép tay.', true);
      }
    });
    acts.append(copyBtn);
  }
  box.append(acts);
}
