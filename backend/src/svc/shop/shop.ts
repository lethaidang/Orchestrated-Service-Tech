// Shop-service: thông tin quán (giờ mở cửa, tiền ship mặc định, tài khoản ngân hàng) và thực đơn.
// Sở hữu dữ liệu: svc_shop.properties, svc_shop.menu_items. Giá luôn lấy từ thực đơn ở server.
import { query } from '../../db.js';
import { isIsoDate } from '../../shared/security.js';
import { FnbError } from '../../shared/errors.js';
import { plain } from '../../shared/text.js';
const TZ = '+07:00';

export async function getShop(propertyId: string) {
  const r = (
    await query<any>(
      "select id,name,address,to_char(open_time,'HH24:MI') open_time,to_char(close_time,'HH24:MI') close_time,delivery_fee,bank_bin,bank_account,bank_account_name,bank_name,theme,ai_rules,shippers from svc_shop.properties where id=$1",
      [propertyId],
    )
  ).rows[0];
  if (!r) throw new FnbError('Không tìm thấy cửa hàng.', 404);
  return r;
}

export async function getMenu(propertyId: string) {
  return (
    await query<any>(
      'select id,category,name,description,price from svc_shop.menu_items where property_id=$1 and is_active order by category,sort,name',
      [propertyId],
    )
  ).rows.map((m: any) => ({ ...m, price: Number(m.price) }));
}

// Trang Thực đơn của nhân viên: cả món đang tạm hết, để bật lại được.
export async function getMenuForStaff(propertyId: string) {
  return (
    await query<any>(
      'select id,category,name,description,price,is_active from svc_shop.menu_items where property_id=$1 order by category,sort,name',
      [propertyId],
    )
  ).rows.map((m: any) => ({ ...m, price: Number(m.price) }));
}

// "Hết món" / "Còn món": món tạm hết thì AI và panel không đưa ra nữa (getMenu chỉ lấy món đang bán).
export async function setMenuItemActive(propertyId: string, id: string, isActive: boolean) {
  const r = await query<any>(
    'update svc_shop.menu_items set is_active=$3 where id=$1 and property_id=$2 returning id,category,name,description,price,is_active',
    [id, propertyId, isActive],
  );
  if (!r.rows[0]) throw new FnbError('Không tìm thấy món.', 404);
  return { ...r.rows[0], price: Number(r.rows[0].price) };
}

// Shipper quen của quán (cột shippers): tên + số điện thoại, tối đa 20 người, bỏ dòng thiếu hoặc trùng số.
export interface Shipper {
  name: string;
  phone: string;
}
export function normalizeShippers(raw: any): Shipper[] {
  const out: Shipper[] = [];
  for (const s of Array.isArray(raw) ? raw : []) {
    const name = String(s?.name ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 60),
      phone = String(s?.phone ?? '').replace(/[^\d+]/g, '');
    if (name && /^\+?\d{9,15}$/.test(phone) && !out.some((o) => o.phone === phone)) out.push({ name, phone });
    if (out.length === 20) break;
  }
  return out;
}

// Bộ màu quán (cột theme). Khớp với ràng buộc trong migration 0050 và CSS [data-theme] ở giao diện.
export const SHOP_THEMES = ['logo', 'cam', 'la', 'ngoc'] as const;
export type ShopTheme = (typeof SHOP_THEMES)[number];

// Luật riêng cho AI do chủ quán đặt. Thiếu trường nào thì dùng mặc định: AI làm đủ việc như trước.
export interface AiRules {
  /** true: nhân viên tự bấm "✦ Tích hợp". false: AI tự lên đơn, gửi bill QR, giữ bàn, đánh dấu đã thu khi khách báo chuyển khoản. */
  manual_integrate: boolean;
  take_orders: boolean;
  book_tables: boolean;
  quote_delivery: boolean;
  tone: 'than_mat' | 'lich_su';
  greeting: string;
  extra_rules: string;
}
export const DEFAULT_AI_RULES: AiRules = {
  manual_integrate: true,
  take_orders: true,
  book_tables: true,
  quote_delivery: true,
  tone: 'than_mat',
  greeting: '',
  extra_rules: '',
};
const cleanText = (value: unknown, max: number) =>
  String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .trim()
    .slice(0, max);
export function normalizeAiRules(raw: any): AiRules {
  const r = raw && typeof raw === 'object' ? raw : {};
  const flag = (key: 'manual_integrate' | 'take_orders' | 'book_tables' | 'quote_delivery') =>
    typeof r[key] === 'boolean' ? r[key] : DEFAULT_AI_RULES[key];
  return {
    manual_integrate: flag('manual_integrate'),
    take_orders: flag('take_orders'),
    book_tables: flag('book_tables'),
    quote_delivery: flag('quote_delivery'),
    tone: r.tone === 'lich_su' ? 'lich_su' : 'than_mat',
    greeting: cleanText(r.greeting, 300),
    extra_rules: cleanText(r.extra_rules, 1500),
  };
}

// Món: ưu tiên menu_item_id, nếu không có thì khớp tên (không dấu); giá lấy từ thực đơn
export async function priceItems(propertyId: string, items: any[]) {
  if (!Array.isArray(items) || !items.length) throw new FnbError('Đơn cần ít nhất một món.');
  const menu = await getMenu(propertyId);
  const out: any[] = [];
  for (const it of items) {
    const qty = Number(it?.qty ?? it?.quantity ?? 1);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99)
      throw new FnbError('Số lượng mỗi món phải từ 1 đến 99.');
    const want = plain(it?.name || '');
    const m =
      menu.find((x: any) => x.id === it?.menu_item_id) ||
      menu.find((x: any) => plain(x.name) === want) ||
      (want.length >= 3
        ? menu.find((x: any) => plain(x.name).includes(want) || want.includes(plain(x.name)))
        : undefined);
    if (!m) throw new FnbError(`Không có món "${it?.name || it?.menu_item_id}" trong thực đơn.`);
    out.push({
      menu_item_id: m.id,
      name: m.name,
      price: m.price,
      qty,
      note: it?.note ? String(it.note).slice(0, 200) : undefined,
    });
  }
  return out;
}

// "2026-12-20" + "19:00" → thời điểm theo giờ Việt Nam
export function vnTime(date: string, time: string) {
  if (!isIsoDate(date) || !/^([01]?\d|2[0-3]):[0-5]\d$/.test(String(time)))
    throw new FnbError('Ngày hoặc giờ không hợp lệ (cần YYYY-MM-DD và HH:MM).');
  const t = String(time).padStart(5, '0');
  const d = new Date(`${date}T${t}:00${TZ}`);
  if (!Number.isFinite(d.getTime())) throw new FnbError('Ngày hoặc giờ không hợp lệ.');
  return d;
}
const hhmm = (d: Date) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
export function checkOpen(s: any, when: Date, label: string) {
  if (when.getTime() < Date.now() - 60_000) throw new FnbError(`${label} không thể ở trong quá khứ.`);
  const t = hhmm(when);
  if (t < s.open_time || t > s.close_time)
    throw new FnbError(
      `Quán mở cửa ${s.open_time}–${s.close_time}; ${label.toLowerCase()} ${t} nằm ngoài giờ mở cửa.`,
    );
}

// Toàn bộ thông tin quán (AI dùng làm ngữ cảnh)
export async function getProperty(propertyId: string) {
  return (await query<any>('select * from svc_shop.properties where id=$1', [propertyId])).rows[0] || null;
}
export async function getPropertyBySlug(slug: string) {
  return (
    (
      await query<any>(
        'select id,name,slug,address,timezone,currency,check_in_time,check_out_time,hold_minutes,max_discount_pct,public_api_key,allowed_origins from svc_shop.properties where slug=$1',
        [slug],
      )
    ).rows[0] || null
  );
}
