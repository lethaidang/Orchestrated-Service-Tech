// Panel phải "Tích Hợp ChatOS" — Tab Giao hàng: tìm địa chỉ trên bản đồ → bảng địa chỉ · quãng đường · phí ship (riêng, không cần đơn).
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js/14-panel (bên trong hàm buildInfoPanel) theo thứ tự tên.
// Khung "Đặt shipper giao hàng": tìm địa chỉ → bảng địa chỉ · km · phí ship. Chạy riêng, không cần đơn và không sửa đơn.
// Bản đồ thế giới (Leaflet + OpenStreetMap): ghim quán, ghim khách và nét đứt nối 2 điểm. Tạo 1 lần, panel vẽ lại chỉ đổi ghim;
// chỉ căn khung khi đổi địa chỉ (giữ chỗ nhân viên đang kéo / phóng to). Tải Leaflet lỗi → ẩn bản đồ.
const SHOP_AT = [10.7651858, 106.6871501],
  LEAFLET = '/public/vendor/leaflet/leaflet',
  shipMapFrame = el('div', 'co-map-frame');
let shipMap, shipPins, shipView, leaflet;
const loadLeaflet = () =>
  (leaflet ||= new Promise((ok, fail) => {
    const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: LEAFLET + '.css' });
    const js = Object.assign(document.createElement('script'), { src: LEAFLET + '.js', onerror: fail });
    js.onload = () => ok(window.L);
    document.head.append(css, js);
  }));
function updateShipMap(ship) {
  loadLeaflet().then(
    (L) => {
      if (!shipMap) {
        shipMap = L.map(shipMapFrame, { worldCopyJump: true, minZoom: 1 });
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© OpenStreetMap',
        }).addTo(shipMap);
        shipPins = L.layerGroup().addTo(shipMap);
        // tab ẩn → khung co về 0: bỏ qua, không thì bản đồ lệch nửa khung mỗi lần đổi tab; hiện lại / đổi cỡ thì vẽ lại
        new ResizeObserver(() => shipMapFrame.offsetWidth && shipMap.invalidateSize()).observe(shipMapFrame);
      }
      const to = ship?.to ? [ship.to.lat, ship.to.lon] : null,
        pin = (at, color, name) =>
          L.circleMarker(at, { radius: 7, color, fillColor: color, fillOpacity: 0.85 })
            .bindTooltip(name)
            .addTo(shipPins);
      shipPins.clearLayers();
      pin(SHOP_AT, '#0f766e', 'Quán');
      if (to) {
        pin(to, '#d97706', 'Khách');
        L.polyline([SHOP_AT, to], { color: '#0f766e', dashArray: '6 6' }).addTo(shipPins);
      }
      if (String(to) !== shipView)
        to ? shipMap.fitBounds([SHOP_AT, to], { padding: [24, 24] }) : shipMap.setView(SHOP_AT, 2);
      shipView = String(to);
    },
    () => (shipMapFrame.hidden = true),
  );
}
function drawShip(d) {
  shipBox.replaceChildren();
  shipChip.textContent = d.dShip ? 'Đã chọn địa chỉ' : 'Chưa chọn địa chỉ';
  shipChip.className = 'co-chip-status ' + (d.dShip ? 'sent' : 'none');
  shipBox.append(
    addressPicker(
      'Địa chỉ hoặc link Google Maps…',
      async (qt, id) => (data(id).dShip = qt), // { address, km, minutes, fee, out_of_zone?, straight_line?, to }
      'Đã chọn địa chỉ giao.',
    ),
  );
  if (d.dShip) shipBox.append(shipTable(d.dShip));
  shipBox.append(shipMapFrame);
  updateShipMap(d.dShip);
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
  if (fee == null)
    step('wallet', 'Phí ship', 'Ngoài vùng giao — cần kiểm tra lại với chủ quán', 'fee out-of-zone');
  else step('wallet', 'Phí ship', money(fee), 'fee');
  return card;
}
