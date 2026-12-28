// Đặt tài xế giao hàng qua hãng (GrabExpress). Có khoá Grab thì gọi thật; chưa có thì chạy CHẾ ĐỘ THỬ để xem trước
// cách đặt: không gọi hãng nào, không có tài xế thật, giao diện ghi rõ "thử".
// Khoá Grab đặt trên Render: GRAB_CLIENT_ID, GRAB_CLIENT_SECRET (tuỳ chọn GRAB_ENV=production, GRAB_API_BASE,
// GRAB_TOKEN_URL, GRAB_SCOPE). Tên trường Grab theo tài liệu đối tác GrabExpress; khi có khoá thật cần đối chiếu lại.
import { FnbError } from '../../shared/errors.js';
import { SHOP_COORD, grabShipFee as shipFee } from './maps.js';

export type CourierService = 'INSTANT' | 'SAME_DAY';
export type CourierVehicle = 'BIKE' | 'CAR';
/** Trạng thái chuyến đã quy về một bộ chung cho giao diện. */
export type CourierStatus =
  'finding' | 'assigned' | 'picking_up' | 'delivering' | 'delivered' | 'cancelled' | 'failed';

export interface CourierPlace {
  address: string;
  lat?: number | null;
  lon?: number | null;
  name?: string | null;
  phone?: string | null;
}
export interface CourierRequest {
  orderCode: string;
  service: CourierService;
  vehicle: CourierVehicle;
  origin: CourierPlace;
  destination: CourierPlace;
  items: { name: string; qty: number }[];
  /** Tài xế thu hộ tiền món (0: không thu hộ). */
  cod: number;
  note: string;
  km?: number | null;
}
export interface CourierQuote {
  service: CourierService;
  vehicle: CourierVehicle;
  fee: number;
  /** Phút từ lúc đặt tới lúc giao (ước tính của hãng). */
  eta_minutes: number | null;
}
export interface CourierDriver {
  name: string | null;
  phone: string | null;
  plate: string | null;
  vehicle: string | null;
}
export interface CourierTrip {
  delivery_id: string;
  status: CourierStatus;
  fee: number | null;
  driver: CourierDriver | null;
  tracking_url: string | null;
}
interface Provider {
  name: 'grab' | 'demo';
  live: boolean;
  quote(req: CourierRequest): Promise<CourierQuote[]>;
  book(req: CourierRequest): Promise<CourierTrip>;
  status(id: string, bookedAt: string): Promise<CourierTrip>;
  cancel(id: string): Promise<void>;
}

export const ACTIVE_TRIP: CourierStatus[] = ['finding', 'assigned', 'picking_up', 'delivering'];
/** Huỷ được khi tài xế chưa lấy hàng. */
export const CANCELLABLE_TRIP: CourierStatus[] = ['finding', 'assigned'];

// --- Grab -------------------------------------------------------------------------------------------------------
const GRAB_STATUS: Record<string, CourierStatus> = {
  QUEUEING: 'finding',
  ALLOCATING: 'finding',
  PENDING_PICKUP: 'assigned',
  PICKING_UP: 'picking_up',
  PENDING_DROP_OFF: 'delivering',
  IN_DELIVERY: 'delivering',
  IN_RETURN: 'failed',
  COMPLETED: 'delivered',
  CANCELED: 'cancelled',
  CANCELLED: 'cancelled',
  RETURNED: 'failed',
  FAILED: 'failed',
};
const isProduction = () => process.env.GRAB_ENV === 'production';
const grabBase = () =>
  process.env.GRAB_API_BASE ||
  (isProduction()
    ? 'https://partner-api.grab.com/grab-express'
    : 'https://partner-api.stg-myteksi.com/grab-express-sandbox');
const grabTokenUrl = () =>
  process.env.GRAB_TOKEN_URL ||
  (isProduction()
    ? 'https://api.grab.com/grabid/v1/oauth2/token'
    : 'https://api.stg-myteksi.com/grabid/v1/oauth2/token');

let grabToken: { value: string; until: number } | null = null;
async function grabFetch(path: string, init: { method: string; body?: unknown }) {
  const call = async (url: string, method: string, body: unknown, token?: string) => {
    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers: {
          'content-type': 'application/json',
          ...(token && { authorization: `Bearer ${token}` }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new FnbError('Không kết nối được Grab, thử lại sau ít phút.', 502);
    }
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      /* Grab trả không phải JSON */
    }
    if (!res.ok) {
      const reason = String(json?.message || json?.error_description || json?.error || res.statusText || '')
        .replace(/\s+/g, ' ')
        .slice(0, 160);
      throw new FnbError(`Grab báo lỗi (${res.status})${reason ? `: ${reason}` : ''}.`, 502);
    }
    return json;
  };
  if (!grabToken || grabToken.until < Date.now()) {
    const t = await call(grabTokenUrl(), 'POST', {
      client_id: process.env.GRAB_CLIENT_ID,
      client_secret: process.env.GRAB_CLIENT_SECRET,
      grant_type: 'client_credentials',
      scope: process.env.GRAB_SCOPE || 'grab_express.partner_deliveries',
    });
    if (!t?.access_token) throw new FnbError('Grab không cấp mã truy cập: kiểm tra lại khoá Grab.', 502);
    grabToken = { value: t.access_token, until: Date.now() + (Number(t.expires_in) || 3600) * 1000 - 60000 };
  }
  return call(grabBase() + path, init.method, init.body, grabToken.value);
}

const grabPlace = (place: CourierPlace) => ({
  address: {
    address: place.address,
    ...(place.lat != null &&
      place.lon != null && {
        coordinates: { latitude: place.lat, longitude: place.lon },
      }),
  },
  ...(place.name || place.phone
    ? {
        contact: {
          firstName: place.name || 'Khách',
          phone: { countryCode: 'VN', number: String(place.phone || '').replace(/^\+?84|^0/, '') },
        },
      }
    : {}),
});
const grabBody = (req: CourierRequest) => ({
  serviceType: req.service,
  vehicleType: req.vehicle,
  packages: req.items.map((item) => ({
    name: item.name.slice(0, 100),
    description: item.name.slice(0, 100),
    quantity: item.qty,
    dimensions: { height: 0, width: 0, depth: 0, weight: 0 },
  })),
  origin: grabPlace(req.origin),
  destination: grabPlace(req.destination),
});
const money = (v: any) => {
  const n = Number(v?.amount ?? v?.price ?? v ?? NaN);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};
const minutesUntil = (iso: any) => {
  const t = Date.parse(String(iso || ''));
  return Number.isFinite(t) ? Math.max(1, Math.round((t - Date.now()) / 60000)) : null;
};
function grabTrip(json: any, fallbackId = ''): CourierTrip {
  const courier = json?.courier || json?.driver || null;
  const vehicle = courier?.vehicle || {};
  return {
    delivery_id: String(json?.deliveryID || json?.deliveryId || fallbackId),
    status: GRAB_STATUS[String(json?.status || '').toUpperCase()] || 'finding',
    fee: money(json?.quote) ?? money(json?.amount),
    driver: courier
      ? {
          name: courier.name || [courier.firstName, courier.lastName].filter(Boolean).join(' ') || null,
          phone: courier.phone?.number || courier.phone || null,
          plate: vehicle.plateNumber || vehicle.licensePlate || null,
          vehicle: vehicle.model || vehicle.vehicleType || null,
        }
      : null,
    tracking_url: json?.trackingURL || json?.trackingUrl || null,
  };
}
const grab: Provider = {
  name: 'grab',
  live: true,
  async quote(req) {
    const out: CourierQuote[] = [];
    for (const service of ['INSTANT', 'SAME_DAY'] as const) {
      const json = await grabFetch('/v1/deliveries/quotes', {
        method: 'POST',
        body: { ...grabBody({ ...req, service }) },
      }).catch((e) => {
        if (service === 'INSTANT') throw e;
        return null; // giao trong ngày không có ở khu vực này: chỉ hiện giao ngay
      });
      for (const q of json?.quotes ?? []) {
        const fee = money(q);
        if (fee == null) continue;
        out.push({
          service: String(q?.service?.type || service).toUpperCase() === 'SAME_DAY' ? 'SAME_DAY' : 'INSTANT',
          vehicle: req.vehicle,
          fee,
          eta_minutes: minutesUntil(q?.estimatedTimeline?.dropoff),
        });
      }
    }
    return out;
  },
  async book(req) {
    const json = await grabFetch('/v1/deliveries', {
      method: 'POST',
      body: {
        merchantOrderID: req.orderCode,
        ...grabBody(req),
        paymentMethod: 'CASHLESS',
        ...(req.cod > 0 && { cashOnDelivery: { amount: req.cod } }),
        ...(req.note && { specialRequests: req.note.slice(0, 200) }),
      },
    });
    return grabTrip(json);
  },
  async status(id) {
    return grabTrip(await grabFetch(`/v1/deliveries/${encodeURIComponent(id)}`, { method: 'GET' }), id);
  },
  async cancel(id) {
    await grabFetch(`/v1/deliveries/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
};

// --- Chế độ thử: không gọi hãng, giá theo bảng ship của quán, tài xế thử ----------------------------------------
const DEMO_STEPS: [number, CourierStatus][] = [
  [20, 'finding'],
  [45, 'assigned'],
  [90, 'picking_up'],
  [180, 'delivering'],
];
const demoKm = (req: CourierRequest) => {
  if (req.km != null && Number.isFinite(Number(req.km))) return Number(req.km);
  const { lat, lon } = req.destination;
  if (lat == null || lon == null) return 3;
  const dy = (lat - SHOP_COORD.lat) * 111,
    dx = (lon - SHOP_COORD.lon) * 111 * Math.cos((SHOP_COORD.lat * Math.PI) / 180);
  return Math.round(Math.hypot(dx, dy) * 1.3 * 10) / 10; // đường đi ~ 1,3 lần đường chim bay
};
const demo: Provider = {
  name: 'demo',
  live: false,
  async quote(req) {
    const km = demoKm(req),
      fee = shipFee(km);
    return [
      { service: 'INSTANT', vehicle: 'BIKE', fee, eta_minutes: Math.round(15 + km * 4) },
      { service: 'SAME_DAY', vehicle: 'BIKE', fee, eta_minutes: null },
    ];
  },
  async book(req) {
    const fee = (await demo.quote(req)).find((q) => q.service === req.service)?.fee ?? null;
    return {
      delivery_id: 'THU-' + req.orderCode,
      status: 'finding',
      fee,
      driver: null,
      tracking_url: null,
    };
  },
  async status(id, bookedAt) {
    const seconds = (Date.now() - Date.parse(bookedAt)) / 1000;
    const status = DEMO_STEPS.find(([until]) => seconds < until)?.[1] ?? 'delivered';
    return {
      delivery_id: id,
      status,
      fee: null,
      driver:
        status === 'finding'
          ? null
          : { name: 'Tài xế thử', phone: null, plate: 'Biển số thử', vehicle: 'Xe máy' },
      tracking_url: null,
    };
  },
  async cancel() {},
};

export function courierProvider(): Provider {
  return process.env.GRAB_CLIENT_ID && process.env.GRAB_CLIENT_SECRET ? grab : demo;
}
