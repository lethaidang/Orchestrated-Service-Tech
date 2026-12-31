// Bản đồ giao hàng (OpenStreetMap, miễn phí, không cần khoá): gợi ý địa chỉ khách (Photon), quãng đường quán → khách (OSRM),
// tiền ship tính theo kiểu Grab. Dùng ở phần "Lên món" (khi chọn Giao tận nơi) và khung "Đặt shipper giao hàng".
import { FnbError } from '../../shared/errors.js';
import { fetchSafeExternalRedirect } from '../../shared/security.js';
import { fold } from '../ai/index.js';
import { AsyncLocalStorage } from 'node:async_hooks';

// Toạ độ quán (Hẻm 212B Nguyễn Trãi, Cầu Ông Lãnh, Q1 — tra từ OpenStreetMap): điểm xuất phát khi tính đường.
export const SHOP_COORD = { lat: 10.7651858, lon: 106.6871501 };
const UA = { 'User-Agent': 'ChatOS-inbox/1.0 (restaurant staff inbox)' };

// Tiền ship tham khảo GrabExpress Siêu Tốc (xe máy, TP.HCM): 16.000đ cho 2 km đầu, mỗi km tiếp theo 5.000đ,
// làm tròn lên bội 1.000đ. Nguồn: các trang tổng hợp giá Grab (không có bảng giá chính thức 2026) —
// kiểm tra lại trên app Grab rồi sửa 3 số dưới đây nếu khác.
// maxKm: xa hơn thì "ngoài vùng giao" — không tự tính tiền, nhân viên kiểm tra lại với chủ quán.
export const SHIP_PRICE = { baseKm: 2, baseFee: 16000, perKm: 5000, maxKm: 50 };
export function grabShipFee(km: number) {
  const extra = Math.max(0, km - SHIP_PRICE.baseKm) * SHIP_PRICE.perKm;
  return Math.ceil((SHIP_PRICE.baseFee + extra) / 1000) * 1000;
}

// Bản đồ miễn phí hay chặn máy chủ dùng chung (Render) → máy chủ báo lại các link chưa lấy được, trình duyệt của nhân viên
// tự lấy giúp (Photon / Nominatim / OSRM đều cho phép) rồi gửi lại; máy chủ chạy lại với dữ liệu đó.
const BROWSER_HOSTS = ['photon.komoot.io', 'nominatim.openstreetmap.org', 'router.project-osrm.org'];
const helper = new AsyncLocalStorage<{ fetched: Record<string, any>; need: Set<string> }>();
export async function withBrowserHelp<T>(
  fetched: any,
  fn: () => Promise<T>,
): Promise<T | { error: string; need: string[] }> {
  const st = { fetched: fetched && typeof fetched === 'object' ? fetched : {}, need: new Set<string>() };
  try {
    return await helper.run(st, fn);
  } catch (e) {
    if (e instanceof FnbError && e.statusCode === 502 && st.need.size)
      return { error: e.message, need: [...st.need] };
    throw e;
  }
}
async function osmJson(url: string) {
  const st = helper.getStore();
  if (st && url in st.fetched) {
    if (st.fetched[url] == null) throw new FnbError('Bản đồ đang bận, thử lại sau ít giây.', 502);
    return st.fetched[url];
  }
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!r || !r.ok) {
    console.error('Bản đồ lỗi', new URL(url).host, r ? r.status : 'không kết nối được');
    if (st && BROWSER_HOSTS.includes(new URL(url).host)) st.need.add(url);
    throw new FnbError('Bản đồ đang bận, thử lại sau ít giây.', 502);
  }
  return r.json() as any;
}
// Photon hay chặn / giới hạn máy chủ dùng chung (vd. Render) → thử lại 1 lần rồi chuyển sang Nominatim (cũng dữ liệu OpenStreetMap)
async function osmPlaces(q: string): Promise<{ p: any; lat: number; lon: number }[]> {
  const url =
    'https://photon.komoot.io/api/?' +
    new URLSearchParams({
      q,
      limit: '10',
      lat: String(SHOP_COORD.lat),
      lon: String(SHOP_COORD.lon),
      lang: 'default',
    });
  const j = await osmJson(url)
    .catch(() => new Promise((ok) => setTimeout(ok, 400)).then(() => osmJson(url)))
    .catch(() => null);
  if (j)
    return (j.features || []).map((f: any) => ({
      p: f.properties,
      lon: f.geometry.coordinates[0],
      lat: f.geometry.coordinates[1],
    }));
  // tìm trong vùng quanh quán trước (bounded): không thì cùng tên đường ở tỉnh khác lên đầu (12 Nguyễn Huệ → Kon Tum)
  const nomi = (bounded: string) =>
    osmJson(
      'https://nominatim.openstreetmap.org/search?' +
        new URLSearchParams({
          q,
          format: 'jsonv2',
          addressdetails: '1',
          limit: '10',
          'accept-language': 'vi',
          viewbox: '106.35,11.15,107.05,10.35',
          bounded,
        }),
    );
  let n = await nomi('1');
  if (!n?.length) n = await nomi('0');
  return (n || []).map((x: any) => {
    const a = x.address || {};
    return {
      lat: Number(x.lat),
      lon: Number(x.lon),
      p: {
        housenumber: a.house_number,
        street: a.road,
        name: x.name || undefined,
        locality: a.suburb || a.quarter,
        district: a.city_district,
        city: a.city || a.state,
        country: a.country,
        countrycode: String(a.country_code || '').toUpperCase(),
      },
    };
  });
}
async function photon(q: string) {
  return (await osmPlaces(q)).map(({ p, lat, lon }) => {
    const main = [p.housenumber, p.street].filter(Boolean).join(' ') || p.name || '';
    const secondary = [p.housenumber || p.street ? p.name : null, p.locality, p.district, p.city]
      .filter((x: any) => x && x !== main)
      .join(', ');
    return {
      place_id: `osm:${lat},${lon}`,
      main,
      secondary,
      address: [main, secondary, p.country || (p.countrycode === 'VN' ? 'Việt Nam' : '')]
        .filter(Boolean)
        .join(', '),
      p,
      lat,
      lon,
    };
  });
}
const near = (s: any) =>
  Math.hypot(s.lat - SHOP_COORD.lat, (s.lon - SHOP_COORD.lon) * Math.cos((SHOP_COORD.lat * Math.PI) / 180));
const out = ({ p: _p, lat: _a, lon: _o, ...s }: any) => s;
// "142 Lê Lợi, Bến Thành" → số nhà "142", tên đường "Lê Lợi"; không bắt đầu bằng số nhà → null
export function splitAddress(text: string) {
  const m = /^\s*(?:số\s*)?(\d+[a-z]?(?:\/\d+[a-z]?)*)\s+(?:(?:đường|duong|đ\.)\s+)?([^,]+)/iu.exec(text);
  if (!m) return null;
  const street = m[2]!.replace(/\s+(?:p|q|phường|phuong|quận|quan)\.?\s*\d+.*$/iu, '').trim(); // "Lê Lợi quận 1" → "Lê Lợi"
  return street.length >= 2 ? { number: m[1]!.toLowerCase(), street } : null;
}
// Gợi ý địa chỉ khi nhân viên gõ (mọi nước, ưu tiên quanh quán).
// OpenStreetMap thiếu phần lớn số nhà ở VN và chưa biết tên quận cũ → gõ "số nhà + tên đường" thì gợi ý đầu là ĐÚNG địa chỉ đã gõ,
// vị trí lấy theo con đường đó (gần quán nhất) để tính km gần đúng; bỏ gợi ý sai tên đường (gõ Lê Thánh Tôn ra Lê Duẩn).
// Có GOOGLE_MAPS_API_KEY → dùng Google Maps (có số nhà VN như app Grab: Places API (New) + Routes API); khoá lỗi → quay về OpenStreetMap.
const gKey = () => process.env.GOOGLE_MAPS_API_KEY || '';
async function googleJson(url: string, body: any, fields?: string) {
  const r = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'X-Goog-Api-Key': gKey(),
      ...(fields ? { 'X-Goog-FieldMask': fields } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!r || !r.ok) {
    console.error('Google Maps lỗi', r?.status, await r?.text().catch(() => ''));
    throw new FnbError('Bản đồ đang bận, thử lại sau ít giây.', 502);
  }
  return r.json() as any;
}
async function googleSuggest(q: string) {
  const j = await googleJson('https://places.googleapis.com/v1/places:autocomplete', {
    input: q,
    languageCode: 'vi',
    locationBias: {
      circle: { center: { latitude: SHOP_COORD.lat, longitude: SHOP_COORD.lon }, radius: 30000 },
    },
  });
  return (j.suggestions || [])
    .map((s: any) => s.placePrediction)
    .filter(Boolean)
    .slice(0, 6)
    .map((p: any) => {
      const main = p.structuredFormat?.mainText?.text || p.text?.text || '',
        secondary = p.structuredFormat?.secondaryText?.text || '';
      return {
        place_id: 'g:' + p.placeId,
        main,
        secondary,
        address: p.text?.text || [main, secondary].filter(Boolean).join(', '),
      };
    });
}
// Toạ độ trong link Google Maps / chuỗi "lat, lng" (khách gửi vị trí, nhân viên bấm Chia sẻ → dán). Link rút gọn thì mở ra để lấy link đầy đủ.
export function coordsIn(text: string) {
  const raw = String(text || '');
  // A malformed percent escape in a customer-supplied URL must not turn address lookup into HTTP 500.
  const t = (() => {
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  })();
  const m =
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(t) ||
    /[?&](?:q|query|ll|destination|daddr)=(?:loc:)?(-?\d+\.\d+),\s*(-?\d+\.\d+)/.exec(t) ||
    /\/(?:place|search|dir\/[^/]*)\/(-?\d+\.\d+),\s*\+?(-?\d+\.\d+)/.exec(t) ||
    /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(t) ||
    /^\s*(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})\s*$/.exec(t);
  if (!m) return null;
  const lat = Number(m[1]),
    lon = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null; // mọi nơi trên thế giới
}
const GOOGLE_MAPS_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'g.co',
  'google.com',
  'www.google.com',
  'maps.google.com',
  'google.com.vn',
  'www.google.com.vn',
  'maps.google.com.vn',
  'google.co.uk',
  'www.google.co.uk',
  'maps.google.co.uk',
  'google.co.jp',
  'www.google.co.jp',
  'maps.google.co.jp',
  'google.com.au',
  'www.google.com.au',
  'maps.google.com.au',
]);

// Only accept real HTTPS Google Maps hosts. Parsing hostname (rather than matching the raw URL)
// blocks lookalikes such as google.com@127.0.0.1, google.com.evil.test and credential tricks.
export function isGoogleMapsUrl(rawUrl: string) {
  try {
    const url = new URL(rawUrl);
    const host = url.hostname.toLowerCase().replace(/\.+$/, '');
    return (
      url.protocol === 'https:' && !url.username && !url.password && !url.port && GOOGLE_MAPS_HOSTS.has(host)
    );
  } catch {
    return false;
  }
}

export async function expandGoogleMapsLink(
  initialUrl: string,
  requestRedirect: typeof fetchSafeExternalRedirect = fetchSafeExternalRedirect,
) {
  let url = initialUrl;
  for (let i = 0; i < 4 && isGoogleMapsUrl(url) && !coordsIn(url); i++) {
    const response = await requestRedirect(url, {
      timeoutMs: 8_000,
      maxBytes: 1024 * 1024,
      headers: UA,
    }).catch(() => null);
    if (!response) return url;
    if (!response.location) {
      const html = response.statusCode === 200 ? response.body.toString('utf8') : '';
      const c = /@(-?\d+\.\d+),(-?\d+\.\d+)|center=(-?\d+\.\d+)%2C(-?\d+\.\d+)/.exec(html);
      return c ? `@${c[1] || c[3]},${c[2] || c[4]}` : url;
    }
    let next: string;
    try {
      next = new URL(response.location, url).toString();
    } catch {
      return url;
    }
    if (!isGoogleMapsUrl(next)) return url;
    url = next;
  }
  return url;
}
async function pinnedPlace(q: string) {
  const link = /https?:\/\/\S+/.exec(q)?.[0];
  if (link && !isGoogleMapsUrl(link)) return [];
  const c = coordsIn(link ? await expandGoogleMapsLink(link) : q);
  if (!c) return link ? [] : null;
  const r = await osmJson(
    'https://nominatim.openstreetmap.org/reverse?' +
      new URLSearchParams({
        lat: String(c.lat),
        lon: String(c.lon),
        format: 'jsonv2',
        zoom: '18',
        'accept-language': 'vi',
      }),
  ).catch(() => null);
  const name = String(r?.display_name || '').replace(/,\s*\d{4,6}(?=,)/, '');
  return [
    {
      place_id: `osm:${c.lat},${c.lon}`,
      main: '📍 Vị trí chính xác (đã ghim)',
      secondary: name.replace(/,\s*Việt Nam$/, '') || `${c.lat}, ${c.lon}`,
      address: name || `${c.lat}, ${c.lon}`,
    },
  ];
}
// Số nhà OpenStreetMap không có → ước lượng giữa 2 số đã biết gần nhất cùng dãy chẵn/lẻ trên đường đó (vd. biết 375 và 391 → 383 ở giữa)
const num = (s: string) => (/^\d+/.test(s || '') && !s.includes('/') ? parseInt(s) : NaN);
function between(n: number, known: any[]) {
  const side = known
    .filter((s: any) => {
      const k = num(String(s.p.housenumber || ''));
      return k > 0 && k % 2 === n % 2;
    })
    .map((s: any) => ({ k: num(String(s.p.housenumber)), s }));
  const lo = side.filter((x) => x.k < n).sort((a, b) => b.k - a.k)[0],
    hi = side.filter((x) => x.k > n).sort((a, b) => a.k - b.k)[0];
  const far = (a: any, b: any) => Math.hypot(a.lat - b.lat, a.lon - b.lon) > 0.03; // > ~3 km: 2 đoạn đường trùng tên ở 2 quận → không nội suy
  if (lo && hi && !far(lo.s, hi.s)) {
    const t = (n - lo.k) / (hi.k - lo.k);
    return {
      lat: +(lo.s.lat + (hi.s.lat - lo.s.lat) * t).toFixed(7),
      lon: +(lo.s.lon + (hi.s.lon - lo.s.lon) * t).toFixed(7),
      from: `số ${lo.k} và ${hi.k}`,
    };
  }
  const one = [lo, hi].filter(Boolean).sort((a: any, b: any) => Math.abs(a.k - n) - Math.abs(b.k - n))[0];
  return one && Math.abs(one.k - n) <= 40 ? { lat: one.s.lat, lon: one.s.lon, from: `số ${one.k}` } : null;
}
export async function suggestPlaces(input: string) {
  const q = String(input || '')
    .trim()
    .slice(0, 500);
  if (q.length < 3) return [];
  const pinned = await pinnedPlace(q);
  if (pinned) return pinned;
  if (q.length > 200) return [];
  if (gKey()) {
    try {
      return await googleSuggest(q);
    } catch {
      /* khoá sai / hết hạn mức → dùng OpenStreetMap bên dưới */
    }
  }
  const typed = splitAddress(q);
  if (!typed) return (await photon(q)).slice(0, 6).map(out);
  const said = fold(q).split(/[\s,]+/),
    rest = q
      .split(',')
      .slice(1)
      .map((x) => x.trim())
      .join(', ');
  // bản đồ không biết tên phường / quận cũ ("Bến Nghé, Quận 1") → tìm thêm "số nhà + tên đường" để ra đúng số nhà nếu bản đồ có
  const short = `${typed.number} ${typed.street}`;
  const [a, b, c] = await Promise.all([
    photon(q),
    photon([typed.street, rest].filter(Boolean).join(', ')).catch(() => []),
    short === q ? [] : photon(short).catch(() => []),
  ]);
  const seen = new Set<string>(),
    onStreet = [...a, ...b, ...c].filter((s: any) => {
      const st = fold(s.p.street || s.p.name || '')
        .replace(/^(duong|hem \S+) /, '')
        .split(/\s+/)
        .filter(Boolean);
      const k = s.main + '|' + s.secondary;
      if (seen.has(k) || !st.length || !st.every((w) => said.includes(w))) return false;
      seen.add(k);
      return true;
    });
  // đúng số nhà: lấy cái gần quán nhất (đường trùng tên ở tỉnh khác xuống sau)
  const exact = onStreet
    .filter((s: any) => String(s.p.housenumber || '').toLowerCase() === typed.number)
    .sort((x: any, y: any) => near(x) - near(y))[0];
  if (exact) return [exact, ...onStreet.filter((s: any) => s !== exact)].slice(0, 6).map(out);
  const base = [...onStreet].sort((x: any, y: any) => near(x) - near(y))[0];
  if (!base) return [];
  const est = /^\d+$/.test(typed.number) ? between(parseInt(typed.number), onStreet) : null;
  if (est)
    return [
      {
        approx: true,
        place_id: `osm:${est.lat},${est.lon}`,
        main: q,
        secondary: 'Đúng địa chỉ bạn gõ · vị trí ước lượng theo ' + est.from + ' trên bản đồ',
        address: q,
      },
      ...onStreet.slice(0, 5).map(out),
    ];
  const where = [base.p.street || base.p.name, base.p.locality || base.p.district, base.p.city]
    .filter(Boolean)
    .join(', ');
  return [
    {
      approx: true,
      place_id: base.place_id,
      main: q,
      secondary: 'Đúng địa chỉ bạn gõ · km tính gần đúng theo đường ' + where,
      address: q,
    },
    ...onStreet.slice(0, 5).map(out),
  ];
}

// Quãng đường từ quán tới điểm đã chọn + tiền ship, kèm toạ độ quán (shop) và điểm giao (to) để ghim bản đồ.
// Xa hơn SHIP_PRICE.maxKm → ngoài vùng giao (fee null). Không có đường bộ (nước khác, bên kia biển) → km đường chim bay.
type LatLon = { lat: number; lon: number };
const RAD = Math.PI / 180;
const crowKm = ({ lat, lon }: LatLon) => {
  const h =
    Math.sin(((lat - SHOP_COORD.lat) * RAD) / 2) ** 2 +
    Math.cos(SHOP_COORD.lat * RAD) * Math.cos(lat * RAD) * Math.sin(((lon - SHOP_COORD.lon) * RAD) / 2) ** 2;
  return Math.round(127420 * Math.asin(Math.sqrt(h))) / 10; // 2 × bán kính Trái Đất 6.371 km, làm tròn 0,1 km
};
function quoted(address: string, to: LatLon | null, road?: { meters: number; seconds: number }) {
  const km = road ? Math.round(road.meters / 100) / 10 : crowKm(to!),
    far = !road || km > SHIP_PRICE.maxKm;
  return {
    address: String(address || '')
      .trim()
      .slice(0, 300),
    km,
    minutes: road ? Math.max(1, Math.round(road.seconds / 60)) : null,
    fee: far ? null : grabShipFee(km),
    ...(far ? { out_of_zone: true } : {}),
    ...(road ? {} : { straight_line: true }),
    shop: SHOP_COORD,
    to,
  };
}
export async function deliveryQuote(placeId: string, address: string) {
  if (String(placeId || '').startsWith('g:')) {
    // Google: đường đi xe máy (không có thì ô tô) từ quán tới địa điểm đã chọn
    const id = placeId.slice(2),
      origin = { location: { latLng: { latitude: SHOP_COORD.lat, longitude: SHOP_COORD.lon } } };
    const route = (travelMode: string) =>
      googleJson(
        'https://routes.googleapis.com/directions/v2:computeRoutes',
        { origin, destination: { placeId: id }, travelMode },
        'routes.distanceMeters,routes.duration,routes.legs.endLocation',
      ).then(
        (j) => j.routes?.[0],
        () => null,
      );
    const r = (await route('TWO_WHEELER')) || (await route('DRIVE')),
      end = r?.legs?.[0]?.endLocation?.latLng;
    if (r?.distanceMeters)
      return quoted(address, end ? { lat: end.latitude, lon: end.longitude } : null, {
        meters: r.distanceMeters,
        seconds: parseInt(r.duration || '0'),
      });
    // không có đường bộ → lấy toạ độ địa điểm để tính đường chim bay
    const loc = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(id)}`, {
      headers: { 'X-Goog-Api-Key': gKey(), 'X-Goog-FieldMask': 'location' },
      signal: AbortSignal.timeout(10_000),
    })
      .then((x) => x.json())
      .then(
        (j: any) => j.location,
        () => null,
      );
    if (!loc) throw new FnbError('Không tìm được đường đi tới địa chỉ này.', 422);
    return quoted(address, { lat: loc.latitude, lon: loc.longitude });
  }
  const m = /^osm:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(String(placeId || ''));
  if (!m) throw new FnbError('Địa điểm không hợp lệ.');
  const to = { lat: Number(m[1]), lon: Number(m[2]) };
  if (crowKm(to) > SHIP_PRICE.maxKm) return quoted(address, to); // đã quá vùng giao → khỏi hỏi đường (xuyên lục địa rất chậm)
  const r = (
    await osmJson(
      `https://router.project-osrm.org/route/v1/driving/${SHOP_COORD.lon},${SHOP_COORD.lat};${to.lon},${to.lat}?overview=false`,
    )
  ).routes?.[0];
  if (!r?.distance) throw new FnbError('Không tìm được đường đi tới địa chỉ này.', 422);
  return quoted(address, to, { meters: r.distance, seconds: r.duration });
}

// Cách tính phí ship bằng lời (cho AI và gợi ý trả lời nhân viên)
export const shipRuleText = () =>
  `phí ship tính theo km đường đi từ quán: ${SHIP_PRICE.baseFee.toLocaleString('vi-VN')}đ cho ${SHIP_PRICE.baseKm} km đầu, mỗi km tiếp theo ${SHIP_PRICE.perKm.toLocaleString('vi-VN')}đ`;

// Chỉ có quận / phường / thành phố ("q7", "Quận Bình Thạnh", "Thủ Đức") → chưa đủ để tính phí ship (một quận dài cả chục km)
const AREAS =
  'binh thanh|phu nhuan|go vap|tan binh|tan phu|thu duc|binh tan|nha be|cu chi|hoc mon|binh chanh|can gio|thu thiem|sai gon|saigon|ho chi minh|hcm|tphcm|sg|viet nam|vietnam|vn';
export function vagueAddress(text: string) {
  const rest = fold(text)
    .replace(
      /\b(quan|q|phuong|p|huyen|thanh pho|tp|district|ward|city|thi xa|xa)\b\.?\s*(\d+|[a-z]+(\s+[a-z]+)?)?/g,
      ' ',
    )
    .replace(new RegExp('\\b(' + AREAS + ')\\b', 'g'), ' ')
    .replace(
      /\b(ship|giao|toi|qua|den|o|tai|khu vuc|gan|ben|duoc|khong|ko|k|dc|hok|bao nhieu|phi|nhieu|nha|nhe|a|ad|shop|minh|em)\b/g,
      ' ',
    )
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return rest.length < 3;
}
// Panel Tích hợp: địa chỉ khách nói (AI lưu vào tab Khách) → tự bấm gợi ý khớp nhất như nhân viên chọn tay → km + phí ship.
// Khác quoteAddress (AI báo phí): nhận gợi ý "đúng địa chỉ bạn gõ, km gần đúng" để giữ số nhà khách nói.
// Gợi ý phải khớp tên đường / tên địa điểm và số nhà khách nói; không khớp hay chỉ có quận / phường → null, nhân viên tự chọn.
const STREET_WORDS = new Set(['duong', 'd', 'pho', 'hem', 'ngo', 'ngach', 'kiet', 'so']);
const houseNumber = (text: string) => /^\s*(?:so\s*)?(\d+[a-z]?(?:\/\d+[a-z]?)*)\s/.exec(fold(text))?.[1];
export async function locateAddress(text: string) {
  const q = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
  if (q.length < 3 || vagueAddress(q)) return null;
  const said = new Set(fold(q).match(/[a-z]+/g) || []),
    number = houseNumber(q),
    pinned = /https?:\/\//.test(q) || coordsIn(q) !== null; // link Google Maps / toạ độ: gợi ý là điểm đã ghim
  const fits = (s: any) => {
    if (pinned || s.approx) return true;
    const name = (fold(s.main).match(/[a-z]+/g) || []).filter((w) => !STREET_WORDS.has(w)),
      other = houseNumber(s.main);
    return name.length > 0 && name.every((w) => said.has(w)) && (!number || !other || other === number);
  };
  // bản đồ không biết tên phường / quận cũ → thử lại với phần trước dấu phẩy đầu ("25 Lê Thánh Tôn")
  const street = q.split(',')[0]!.trim();
  // Nhiều tỉnh trùng tên đường ("10 Nguyễn Huệ, quận 1" ra Lao Bảo cách 400 km): chỉ nhận chỗ xa khi khách nói tên nơi đó.
  const isNearOrSaid = (s: any) => {
    const m = /^osm:(-?[\d.]+),(-?[\d.]+)$/.exec(s.place_id);
    if (pinned || !m || crowKm({ lat: Number(m[1]), lon: Number(m[2]) }) <= SHIP_PRICE.maxKm) return true;
    const parts = fold(s.secondary || '')
      .split(',')
      .map((x) => x.replace(/^\s*(?:tinh|thanh pho|tp)\s+/, '').trim());
    return parts.some((x) => x.length > 3 && fold(q).includes(x) && !fold(s.main).includes(x));
  };
  for (const t of street && street !== q ? [q, street] : [q]) {
    const best = (await suggestPlaces(t)).find((s: any) => fits(s) && isNearOrSaid(s));
    // OpenStreetMap hay kèm tên cửa hàng / phường mới vào địa chỉ → giữ đúng chữ khách nói, vị trí lấy theo bản đồ.
    // Link / toạ độ đã ghim thì lấy tên trên bản đồ.
    const keepWords = !pinned && (best?.approx || String(best?.place_id).startsWith('osm:'));
    if (best) return deliveryQuote(best.place_id, keepWords ? q : best.address);
  }
  return null;
}

/** Báo phí ngay trong lúc khách đang chờ trả lời: bản đồ chậm hoặc lỗi thì thôi (null), không để khách đợi. */
export function quoteSoon(address: string, ms = 8000) {
  return Promise.race([
    quoteAddress(address).catch(() => null),
    new Promise<null>((resolve) => setTimeout(resolve, ms, null).unref()),
  ]);
}
// AI: địa chỉ khách viết bằng chữ → địa điểm khớp nhất trên bản đồ → km + phí ship (null nếu không tìm được)
export async function quoteAddress(text: string) {
  // chỉ nhận gợi ý có tên đường / tên địa điểm khớp chữ khách viết (vd. "02 Hải Triều" ≠ "2 Hàm Nghi"); không khớp → null, không đoán
  const said = fold(text),
    words = (s: string) => fold(s).match(/[a-z]+/g) || [];
  // nhiều đường trùng tên (Nguyễn Huệ ở Q1 và ở tỉnh khác) → đẩy cái xa quán (> ~30 km) xuống sau, còn lại giữ thứ tự
  const away = (s: any) => {
    const m = /^osm:(-?[\d.]+),(-?[\d.]+)$/.exec(s.place_id);
    return m && near({ lat: Number(m[1]), lon: Number(m[2]) }) > 0.3 ? 1 : 0;
  };
  const pick = async (q: string) =>
    (await suggestPlaces(q))
      .filter((s: any) => {
        if (s.approx) return false;
        const w = words(s.main);
        return w.length > 0 && w.every((x) => said.includes(x));
      })
      .sort((a: any, b: any) => away(a) - away(b))[0];
  // bản đồ không biết tên phường/quận cũ ("Bến Nghé, Quận 1") → thử lại với phần "số nhà + tên đường" trước dấu phẩy đầu
  const street = text.split(',')[0]!.trim(),
    tries = [
      text,
      street !== text.trim() && /\d+[a-z]?(?:\/\d+)*\s+\p{L}/u.test(street) ? street : '',
      splitAddress(text)?.street || '', // bản đồ dự phòng không hiểu số nhà → tìm theo tên đường (km gần đúng)
    ].filter(Boolean);
  // lấy kết quả đầu tiên ở gần quán; chỉ có kết quả xa (nước khác, tỉnh khác) thì dùng nó → báo ngoài vùng giao
  let best: any, far: any;
  for (const t of tries) {
    const s = await pick(t);
    if (s && !away(s)) {
      best = s;
      break;
    }
    far ||= s;
  }
  best ||= far;
  if (!best) return null;
  const q = await deliveryQuote(best.place_id, best.address);
  return { ...q, matched: best.address };
}
