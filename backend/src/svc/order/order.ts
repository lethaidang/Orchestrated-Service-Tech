// Order-service: đơn món (mang về / giao hàng / tại quán) và trạng thái thanh toán của đơn.
// Sở hữu dữ liệu: svc_order.orders. Món và giá hỏi shop-service; tiền ship do code server đưa vào.
import { query } from '../../db.js';
import { ACTIVE_TRIP } from '../shipping/index.js';
import { broadcast } from '../../shared/events.js';
import { FnbError } from '../../shared/errors.js';
import { makeCode, plain } from '../../shared/text.js';
import { getShop, priceItems, vnTime, checkOpen, normalizeShippers } from '../shop/index.js';

export const FULFILLMENTS = ['takeaway', 'delivery', 'dine_in'] as const;
export const ORDER_STATUSES = [
  'confirmed',
  'preparing',
  'ready',
  'delivering',
  'completed',
  'cancelled',
] as const;

// "Tích hợp": đọc lời khách → món có trong thực đơn + số lượng + hình thức nhận. Chỉ để điền sẵn giỏ, không tạo đơn.
const QTY_WORDS: Record<string, number> = {
  mot: 1,
  hai: 2,
  ba: 3,
  bon: 4,
  tu: 4,
  nam: 5,
  sau: 6,
  bay: 7,
  tam: 8,
  chin: 9,
  muoi: 10,
};
export type OrderDraft = { items: { menu_item_id: string; name: string; price: number; qty: number }[] };
const UNIT = 'phan|to|ly|coc|dia|suat|chai|lon|bat|hop|mieng|cai|tach';
const NUMBER = new RegExp(`^(?:\\d{1,2}|${Object.keys(QTY_WORDS).join('|')})$`);
const toQty = (word: string) => Math.min(99, QTY_WORDS[word] || Number(word));
type Dish = { id: string; name: string; price: number };
/** Các món khách nhắc trong một câu. "phở bò" → Phở bò tái khi trong thực đơn chỉ có một món khớp dài nhất. */
function findDishes(words: string[], menu: Dish[]) {
  const names = menu.map((dish) => ({
    dish,
    parts: plain(dish.name.replace(/\(.*?\)/g, ''))
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  }));
  const found: { dish: Dish; start: number; end: number }[] = [];
  for (let i = 0; i < words.length; i++) {
    let best: { dish: Dish; length: number; isFull: boolean }[] = [];
    for (const { dish, parts } of names)
      for (let from = 0; from < parts.length; from++) {
        let length = 0;
        while (parts[from + length] && parts[from + length] === words[i + length]) length++;
        // một chữ thì chỉ nhận chữ đầu tên món hoặc tên món một chữ, và không dính vào chữ lạ ("bánh mì" không phải Bánh flan)
        const isAlone =
          (!words[i + 1] || AFTER_DISH.test(words[i + 1]!)) &&
          (!words[i - 1] || BEFORE_DISH.test(words[i - 1]!));
        const isDish =
          length >= 2 ||
          (length === 1 && (parts.length === 1 || (from === 0 && isAlone) || words[i] === 'flan'));
        if (!isDish) continue;
        const hit = { dish, length, isFull: length === parts.length };
        if (!best.length || length > best[0]!.length) best = [hit];
        else if (length === best[0]!.length && !best.some((x) => x.dish.id === dish.id)) best.push(hit);
      }
    const full = best.filter((x) => x.isFull);
    const pick = full.length === 1 ? full[0] : best.length === 1 ? best[0] : null; // nhiều món cùng khớp: không đoán
    if (pick) found.push({ dish: pick.dish, start: i, end: i + pick.length });
    if (best.length) i += best[0]!.length - 1;
  }
  return found;
}
const BEFORE_DISH = new RegExp(
  `^(?:\\d+|${Object.keys(QTY_WORDS).join('|')}|${UNIT}|cho|lay|dat|goi|voi|va|them|huy|bot|doi|thanh|sang|mon|minh|em|anh|chi|la|order|and|one|two|beef)$`,
);
const AFTER_DISH =
  /^(?:\d+|voi|va|nha|nhe|a|ah|giao|ship|mang|thoi|di|nua|cho|roi|cung|them|khong|it|nong|mot|hai|ba|moi|thanh|sang|and|please|correct)$/;
/**
 * Đọc món theo thứ tự khách nhắn (mỗi dòng một tin), không cần AI: gọi, thêm, bớt, bỏ, đổi, chốt lại.
 * Nhắc lại món đã gọi thì thay số lượng, không cộng dồn. "2 món A với B" là mỗi món 1 phần.
 * expand: giải viết tắt ("cf" → "ca phe") trước khi so tên món.
 */
export function orderDraftFromText(
  guestText: string,
  menu: Dish[],
  expand: (text: string) => string = plain,
): OrderDraft {
  const cart = new Map<string, { dish: Dish; qty: number }>();
  let lastDish = '';
  for (const line of guestText.split('\n')) {
    // "bỏ" và "bò" giống nhau khi bỏ dấu: đổi "bỏ" thành "huy" trước
    const text = expand(line.normalize('NFC').replace(/(?<!\p{L})bỏ(?!\p{L})/giu, 'huy'));
    // tin chỉ có số ("2 tô", "1"): số lượng của món vừa nhắc
    const alone = text.match(new RegExp(`^(\\w+)(?: (?:${UNIT}))?$`))?.[1];
    if (alone && NUMBER.test(alone) && toQty(alone) && cart.has(lastDish)) {
      cart.get(lastDish)!.qty = toQty(alone);
      continue;
    }
    const each = text.match(/\bmoi (?:mon|thu|loai)\s+(?:(?:co|lay|cho|minh)\s+)*(\w+)/)?.[1];
    const eachQty = each && NUMBER.test(each) ? toQty(each) : null;
    const isFinalList = /\b(?:lay|chi|cho|chot)\b.*\bthoi\b\W*(?:(?:nha|nhe|a)\b\W*)?$/.test(text);
    let isRestarted = false;
    for (const clause of text.split(/[,.;!?]+|\bnhung\b/)) {
      const words = clause.split(/[^a-z0-9]+/).filter(Boolean);
      const dishes = findDishes(words, menu);
      if (!dishes.length) continue;
      const before = words.slice(0, dishes[0]!.start).join(' ');
      const isQuestion =
        /\b(?:bao nhieu|gia|how much)\b|\bco\b.*\bkhong\b|\bla gi\b/.test(clause) &&
        !/\b(?:cho|lay|dat|goi|chot)\b/.test(before);
      const isSwap = /\bdoi\b/.test(before);
      const isRemoval =
        new RegExp(
          `\\b(?:huy|khong (?:lay|can|an|uong|dat)|khoi(?: lay)?)(?: (?:mon|may|het|\\d+|${UNIT}))*$`,
        ).test(before) || /\b(?:huy|bo) (?:mon|\d+)?\s*$/.test(before + ' ');
      const isLess = new RegExp(`\\bbot(?: (?:\\w+))?(?: (?:${UNIT}))?$`).test(before);
      if (isFinalList && !isRemoval && !isLess && !isSwap && !isRestarted) {
        cart.clear(); // "lấy … thôi": khách chốt lại danh sách
        isRestarted = true;
      }
      let swappedQty: number | null = null;
      dishes.forEach(({ dish, start, end }, index) => {
        const previous = dishes[index - 1]?.end ?? 0;
        let at = start - 1;
        if (at >= previous && new RegExp(`^(?:${UNIT})$`).test(words[at]!)) at--;
        let qty = at >= previous && NUMBER.test(words[at]!) ? toQty(words[at]!) : null;
        // "phở bò 2 tô"
        if (!qty && NUMBER.test(words[end] ?? '') && new RegExp(`^(?:${UNIT})$`).test(words[end + 1] ?? ''))
          if (dishes[index + 1]?.start !== end + 2) qty = toQty(words[end]!);
        const current = cart.get(dish.id);
        const lead = words.slice(previous, start).join(' ');
        if (isRemoval) return void cart.delete(dish.id);
        if (isSwap && index === 0 && dishes.length > 1) {
          swappedQty = current?.qty ?? qty;
          return void cart.delete(dish.id);
        }
        if (isLess) {
          if (current && current.qty > (qty ?? 1)) current.qty -= qty ?? 1;
          else cart.delete(dish.id);
          return;
        }
        if (isQuestion && !qty) return;
        // "sinh tố hay trà đào nhỉ": khách còn phân vân, chưa gọi món nào
        if (dishes.length > 1 && /\b(?:hay|hoac)\b/.test(clause)) return;
        lastDish = dish.id;
        const isMore = /\bthem\b/.test(lead) || words[end] === 'nua';
        const wanted = qty ?? eachQty ?? swappedQty ?? (isMore ? 1 : (current?.qty ?? 1));
        const next = isMore && current ? Math.min(99, current.qty + wanted) : wanted;
        if (next > 0) cart.set(dish.id, { dish, qty: next });
      });
    }
  }
  return {
    items: [...cart.values()].map(({ dish, qty }) => ({
      menu_item_id: dish.id,
      name: dish.name,
      price: Number(dish.price),
      qty,
    })),
  };
}
// Khách muốn nhận món thế nào (lấy lời nói sau cùng): giao tận nơi / mang về / ăn tại quán; chưa nói → null
export function wantedFulfillment(guestText: string): (typeof FULFILLMENTS)[number] | null {
  const text = ' ' + plain(guestText) + ' ',
    last = (re: RegExp) => {
      let i = -1;
      for (const h of text.matchAll(re)) i = h.index ?? i;
      return i;
    };
  const ways: [(typeof FULFILLMENTS)[number], number][] = [
    [
      'delivery',
      last(
        /giao (?:(?:giup|cho) (?:minh|em|anh|chi|toi)? ?)?(hang|tan noi|ve|den|toi|qua)|ship(per)?\b|tan noi|deliver/g,
      ),
    ],
    ['takeaway', last(/mang ve|lay ve|tu (den|qua) lay|ghe lay|take ?away|pick ?up/g)],
    ['dine_in', last(/an (tai|o) quan|an tai cho|dine in/g)],
  ];
  const best = ways.filter((w) => w[1] >= 0).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : null;
}

// trusted: tiền ship + km do CODE server đưa vào (nhân viên chọn trên bản đồ, hoặc server tự tính cho đơn AI) — không lấy từ nội dung AI gửi
export async function createOrder(
  propertyId: string,
  b: any,
  trusted: { delivery_fee?: number | null; delivery_km?: number | null } = {},
) {
  const s = await getShop(propertyId);
  const fulfillment = FULFILLMENTS.includes(b.fulfillment) ? b.fulfillment : 'takeaway';
  if (!String(b.guest_name || '').trim() || !String(b.guest_phone || '').trim())
    throw new FnbError('Cần họ tên và số điện thoại để lên đơn.');
  // Đơn giao hàng lên trước, chưa cần địa chỉ: khách thanh toán xong, panel mới gắn địa chỉ + vị trí (tab Giao hàng).
  const items = await priceItems(propertyId, b.items);
  let wanted: Date | null = null;
  if (b.date && b.time) {
    wanted = vnTime(b.date, b.time);
    checkOpen(s, wanted, fulfillment === 'delivery' ? 'Giờ giao' : 'Giờ lấy món');
  }
  // Tiền ship: có số km đã tính (bản đồ) → dùng phí theo km; chưa tính được → phí mặc định của quán
  const staffFee =
    trusted.delivery_fee !== undefined && trusted.delivery_fee !== null ? Number(trusted.delivery_fee) : null;
  if (staffFee !== null && !(Number.isInteger(staffFee) && staffFee >= 0 && staffFee <= 1000000))
    throw new FnbError('Tiền ship phải từ 0 đến 1.000.000 ₫.');
  const km =
    trusted.delivery_km != null && Number(trusted.delivery_km) >= 0 && Number(trusted.delivery_km) <= 1000
      ? Number(trusted.delivery_km)
      : null;
  const subtotal = items.reduce((a, x) => a + x.price * x.qty, 0),
    fee = fulfillment === 'delivery' ? (staffFee ?? Number(s.delivery_fee)) : 0;
  const r = (
    await query<any>(
      `insert into svc_order.orders(property_id,conversation_id,code,fulfillment,items,subtotal,delivery_fee,total,guest_name,guest_phone,address,wanted_at,notes,source,delivery_km)
   values($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning *`,
      [
        propertyId,
        b.conversation_id || null,
        makeCode('DON'),
        fulfillment,
        JSON.stringify(items),
        subtotal,
        fee,
        subtotal + fee, // bill QR gồm cả phí ship
        String(b.guest_name).trim(),
        String(b.guest_phone).trim(),
        String(b.address || '').trim() || null,
        wanted ? wanted.toISOString() : null,
        b.notes || null,
        b.source || 'ai_chat',
        fulfillment === 'delivery' ? km : null,
      ],
    )
  ).rows[0];
  const out = orderPayload(r);
  await broadcast('order.updated', out, propertyId);
  return out;
}

// Nhân viên cập nhật đơn trong panel: trạng thái, hình thức, địa chỉ, shipper, tiền ship, món
export async function updateOrder(propertyId: string, id: string, b: any) {
  const old = (
    await query<any>('select * from svc_order.orders where id=$1 and property_id=$2', [id, propertyId])
  ).rows[0];
  if (!old) throw new FnbError('Không tìm thấy đơn.', 404);
  const s = await getShop(propertyId);
  const next: any = {};
  if (b.status !== undefined) {
    if (!ORDER_STATUSES.includes(b.status)) throw new FnbError('Trạng thái đơn không hợp lệ.');
    next.status = b.status;
  }
  if (b.fulfillment !== undefined) {
    if (!FULFILLMENTS.includes(b.fulfillment)) throw new FnbError('Hình thức không hợp lệ.');
    next.fulfillment = b.fulfillment;
  }
  for (const k of ['address', 'shipper_name', 'shipper_phone', 'notes'])
    if (b[k] !== undefined)
      next[k] =
        String(b[k] ?? '')
          .trim()
          .slice(0, 500) || null;
  const items = b.items !== undefined ? await priceItems(propertyId, b.items) : old.items;
  let wanted: Date | null = null;
  if (b.date && b.time) {
    wanted = vnTime(b.date, b.time);
    checkOpen(s, wanted, 'Giờ hẹn');
  }
  const fulfillment = next.fulfillment || old.fulfillment;
  if (
    next.status === 'delivering' &&
    fulfillment === 'delivery' &&
    !(next.shipper_name !== undefined ? next.shipper_name : old.shipper_name)
  )
    throw new FnbError('Chọn shipper trước khi chuyển sang "Đang giao".');
  // Khách đã trả phí ship trong bill: đổi địa chỉ thì giữ số đã trả (panel báo phần lệch so với bản đồ).
  const isShipPaid = old.payment_status === 'paid' && Number(old.total) > Number(old.subtotal);
  const subtotal = items.reduce((a: number, x: any) => a + Number(x.price) * Number(x.qty), 0),
    fee =
      fulfillment === 'delivery'
        ? Number(
            b.delivery_fee !== undefined && !isShipPaid
              ? b.delivery_fee
              : old.fulfillment === 'delivery'
                ? old.delivery_fee
                : s.delivery_fee,
          )
        : 0;
  if (
    b.delivery_fee !== undefined &&
    !(
      Number.isInteger(Number(b.delivery_fee)) &&
      Number(b.delivery_fee) >= 0 &&
      Number(b.delivery_fee) <= 1000000
    )
  )
    throw new FnbError('Tiền ship phải từ 0 đến 1.000.000 ₫.');
  // total = tiền món + phí ship (bill QR). Đơn đã thanh toán giữ nguyên số khách đã trả; đơn cũ đã gửi QR chỉ có tiền món
  // thì cũng giữ, tới khi món hoặc phí ship đổi.
  const isSameMoney = subtotal === Number(old.subtotal) && fee === Number(old.delivery_fee);
  if (old.payment_status === 'paid' && subtotal !== Number(old.subtotal))
    throw new FnbError('Đơn đã thanh toán, không đổi được tổng tiền.', 409);
  // số km (chọn trên bản đồ); đổi địa chỉ mà không kèm km → xoá km cũ cho khỏi sai
  const km = b.delivery_km === undefined || b.delivery_km === null ? null : Number(b.delivery_km);
  if (km !== null && !(km >= 0 && km <= 1000)) throw new FnbError('Quãng đường không hợp lệ.');
  const r = (
    await query<any>(
      `update svc_order.orders set status=coalesce($3,status),fulfillment=$4,address=case when $5::boolean then $6 else address end,
   shipper_name=case when $7::boolean then $8 else shipper_name end,shipper_phone=case when $9::boolean then $10 else shipper_phone end,
   notes=case when $11::boolean then $12 else notes end,items=$13::jsonb,subtotal=$14,delivery_fee=$15,total=$16,
   delivery_km=case when $17::boolean then $18::numeric else delivery_km end,wanted_at=coalesce($19,wanted_at),
   chat_read_id=coalesce($20,chat_read_id),updated_at=now()
   where id=$1 and property_id=$2 returning *`,
      [
        id,
        propertyId,
        next.status || null,
        fulfillment,
        'address' in next,
        next.address ?? null,
        'shipper_name' in next,
        next.shipper_name ?? null,
        'shipper_phone' in next,
        next.shipper_phone ?? null,
        'notes' in next,
        next.notes ?? null,
        JSON.stringify(items),
        subtotal,
        fee,
        old.payment_status === 'paid' || isSameMoney ? Number(old.total) : subtotal + fee,
        b.delivery_km !== undefined || 'address' in next,
        km,
        wanted?.toISOString() ?? null,
        b.chat_read_id ?? null,
      ],
    )
  ).rows[0];
  const out = orderPayload(r);
  await broadcast('order.updated', out, propertyId);
  return out;
}
/**
 * Tên, SĐT người nhận của đơn chưa trả tiền theo hồ sơ khách.
 * Đơn đã trả tiền / khách báo đã chuyển khoản thì không sửa: trả về mã đơn để báo lễ tân.
 */
export async function updateOrderContact(
  propertyId: string,
  conversationId: string,
  name: string,
  phone: string,
): Promise<string[]> {
  const rows = (
    await query<any>(
      `update svc_order.orders set guest_name=$3,guest_phone=$4,updated_at=now()
        where property_id=$1 and conversation_id=$2 and status not in ('completed','cancelled')
          and payment_status<>'paid' and transfer_claimed_at is null
          and (guest_name<>$3 or guest_phone<>$4) returning *`,
      [propertyId, conversationId, name, phone],
    )
  ).rows;
  for (const row of rows) await broadcast('order.updated', orderPayload(row), propertyId);
  const kept = await query<any>(
    `select code from svc_order.orders
      where property_id=$1 and conversation_id=$2 and status not in ('completed','cancelled')
        and (guest_name<>$3 or guest_phone<>$4) order by created_at`,
    [propertyId, conversationId, name, phone],
  );
  return kept.rows.map((row: any) => row.code);
}
export async function markOrderPaid(propertyId: string, id: string) {
  const transitioned = (
    await query<any>(
      `update svc_order.orders
          set payment_status='paid',paid_at=now(),updated_at=now()
        where id=$1 and property_id=$2 and payment_status <> 'paid'
        returning *`,
      [id, propertyId],
    )
  ).rows[0];
  if (transitioned) {
    const order = orderPayload(transitioned);
    await broadcast('order.updated', order, propertyId);
    return { order, newlyPaid: true };
  }
  const existing = await getOrder(propertyId, id);
  if (!existing) throw new FnbError('Không tìm thấy đơn.', 404);
  return { order: existing, newlyPaid: false };
}

// Khách nhắn "đã chuyển khoản": ghi mốc trên đơn chưa thanh toán gần nhất của cuộc chat để lễ tân kiểm tra.
// KHÔNG đánh dấu đã thanh toán: quán chưa thấy tiền, chỉ lễ tân bấm "Đã thu tiền" sau khi xem app ngân hàng.
export async function claimTransfer(propertyId: string, conversationId: string) {
  const r = (
    await query<any>(
      `update svc_order.orders set transfer_claimed_at=now(),updated_at=now()
        where id=(select id from svc_order.orders
                   where property_id=$1 and conversation_id=$2 and payment_status<>'paid' and status<>'cancelled'
                   order by created_at desc limit 1)
        returning *`,
      [propertyId, conversationId],
    )
  ).rows[0];
  if (!r) return null;
  const out = orderPayload(r);
  await broadcast('order.updated', out, propertyId);
  return out;
}

// Đơn giao hàng vừa thu tiền mà chưa có shipper: chọn shipper quen đang ít đơn dở nhất (bằng nhau thì người đứng trước).
// Chỉ gắn tên + số shipper; lễ tân vẫn tự chuyển "Đang giao" khi shipper lấy hàng.
export async function assignShipper(propertyId: string, orderId: string) {
  const order = await getOrder(propertyId, orderId);
  if (!order || order.fulfillment !== 'delivery' || order.shipper_name) return null;
  if (order.status === 'completed' || order.status === 'cancelled') return null;
  const shippers = normalizeShippers((await getShop(propertyId))?.shippers);
  if (!shippers.length) return null;
  const busy = new Map<string, number>();
  for (const row of (
    await query<any>(
      `select shipper_phone, count(*)::int n from svc_order.orders
        where property_id=$1 and shipper_phone is not null and status not in ('completed','cancelled')
        group by shipper_phone`,
      [propertyId],
    )
  ).rows)
    busy.set(String(row.shipper_phone), Number(row.n));
  const pick = shippers.reduce((best, s) =>
    (busy.get(s.phone) ?? 0) < (busy.get(best.phone) ?? 0) ? s : best,
  );
  const r = (
    await query<any>(
      `update svc_order.orders set shipper_name=$3,shipper_phone=$4,updated_at=now()
        where id=$1 and property_id=$2 and shipper_name is null returning *`,
      [orderId, propertyId, pick.name, pick.phone],
    )
  ).rows[0];
  if (!r) return null;
  const out = orderPayload(r);
  await broadcast('order.updated', out, propertyId);
  return out;
}

export async function markOrder(propertyId: string, id: string, field: 'qr_sent' | 'paid') {
  if (field === 'paid') return (await markOrderPaid(propertyId, id)).order;
  const r = (
    await query<any>(
      "update svc_order.orders set payment_status=case when payment_status='paid' then 'paid' else 'qr_sent' end,qr_sent_at=now(),updated_at=now() where id=$1 and property_id=$2 returning *",
      [id, propertyId],
    )
  ).rows[0];
  if (!r) throw new FnbError('Không tìm thấy đơn.', 404);
  const out = orderPayload(r);
  await broadcast('order.updated', out, propertyId);
  return out;
}

export async function getOrder(propertyId: string, id: string) {
  const o = (
    await query<any>('select * from svc_order.orders where id=$1 and property_id=$2', [id, propertyId])
  ).rows[0];
  return o ? orderPayload(o) : null;
}
export async function latestOrder(conversationId: string) {
  const o = (
    await query<any>(
      'select * from svc_order.orders where conversation_id=$1 order by created_at desc limit 1',
      [conversationId],
    )
  ).rows[0];
  return o ? orderPayload(o) : null;
}

export function orderPayload(o: any) {
  return {
    id: o.id,
    conversation_id: o.conversation_id,
    code: o.code,
    source: o.source,
    fulfillment: o.fulfillment,
    status: o.status,
    items: o.items || [],
    subtotal: Number(o.subtotal),
    delivery_fee: Number(o.delivery_fee),
    total: Number(o.total),
    guest_name: o.guest_name,
    guest_phone: o.guest_phone,
    address: o.address,
    delivery_km: o.delivery_km == null ? null : Number(o.delivery_km),
    wanted_at: o.wanted_at,
    shipper_name: o.shipper_name,
    shipper_phone: o.shipper_phone,
    payment_status: o.payment_status,
    qr_sent_at: o.qr_sent_at,
    paid_at: o.paid_at,
    transfer_claimed_at: o.transfer_claimed_at ?? null,
    notes: o.notes,
    courier: o.courier ?? null,
    created_at: o.created_at,
    updated_at: o.updated_at,
  };
}

// Đơn gần đây của 1 hội thoại (mới nhất trước); minutes: chỉ lấy đơn chưa huỷ tạo trong N phút qua
export async function ordersForConversation(
  conversationId: string,
  o: { limit?: number; minutes?: number } = {},
) {
  return (
    await query<any>(
      `select * from svc_order.orders where conversation_id=$1 and ($2::int is null or (status<>'cancelled' and created_at>now()-make_interval(mins=>$2::int))) order by created_at desc limit $3`,
      [conversationId, o.minutes ?? null, o.limit ?? 50],
    )
  ).rows.map(orderPayload);
}
export async function qrSentFor(conversationId: string) {
  return !!(
    await query<any>(
      'select 1 from svc_order.orders where conversation_id=$1 and qr_sent_at is not null limit 1',
      [conversationId],
    )
  ).rows[0];
}
/** Đơn AI vừa lên trong chat, chưa gửi bill QR. */
export async function unbilledAiOrders(conversationId: string): Promise<string[]> {
  const r = await query<any>(
    `select id from svc_order.orders
      where conversation_id=$1 and source='ai_chat' and payment_status='unpaid' and qr_sent_at is null
        and status in ('confirmed','preparing') and created_at>now()-interval '1 hour' order by created_at`,
    [conversationId],
  );
  return r.rows.map((row: any) => row.id);
}
/** Tin nhắn đã nằm trong đơn gần nhất: tin trước lúc lên đơn, và tin đã đọc để sửa đơn. */
export async function lastOrderMark(conversationId: string): Promise<{ at: string | null; read_id: number }> {
  const r = (
    await query<any>(
      "select max(created_at) t,max(chat_read_id) read_id from svc_order.orders where conversation_id=$1 and status<>'cancelled'",
      [conversationId],
    )
  ).rows[0];
  return { at: r?.t ?? null, read_id: Number(r?.read_id ?? 0) };
}
/**
 * Đơn còn sửa được theo ý mới của khách. null: đã trả tiền, khách báo đã chuyển khoản (đổi tổng lúc này là lệch tiền),
 * món đã xong / đang giao, hoặc đang có tài xế.
 */
export async function orderForEdit(propertyId: string, conversationId: string, id: string) {
  const o = (
    await query<any>(
      `select * from svc_order.orders where id=$1 and property_id=$2 and conversation_id=$3
        and status in ('confirmed','preparing') and payment_status<>'paid' and transfer_claimed_at is null`,
      [id, propertyId, conversationId],
    )
  ).rows[0];
  if (!o || (o.courier && ACTIVE_TRIP.includes(o.courier.status))) return null;
  return { ...orderPayload(o), chat_read_id: Number(o.chat_read_id ?? 0) };
}
// Bản chạy thử: xoá đơn lên từ chat khi làm lại demo
export async function deleteChatOrders(propertyId: string) {
  await query('delete from svc_order.orders where property_id=$1 and conversation_id is not null', [
    propertyId,
  ]);
}
// Danh sách chat: đơn mới nhất của mỗi hội thoại + đã gửi QR chưa
export async function orderBadges(conversationIds: string[]) {
  const m = new Map<string, any>();
  if (!conversationIds.length) return m;
  for (const o of (
    await query<any>(
      'select distinct on (conversation_id) conversation_id,code,status,total,fulfillment,payment_status from svc_order.orders where conversation_id=any($1::uuid[]) order by conversation_id,created_at desc',
      [conversationIds],
    )
  ).rows)
    m.set(o.conversation_id, { ...o, total: Number(o.total) });
  for (const r of (
    await query<any>(
      'select distinct conversation_id from svc_order.orders where conversation_id=any($1::uuid[]) and qr_sent_at is not null',
      [conversationIds],
    )
  ).rows)
    m.set(r.conversation_id, { ...m.get(r.conversation_id), qr_sent: true });
  return m;
}

// Trang Đơn hàng: đơn trong một khoảng thời gian (thường là một ngày theo giờ máy nhân viên), mới nhất trước.
export async function listOrders(propertyId: string, from: string, to: string) {
  const start = new Date(from);
  const end = new Date(to);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start)
    throw new FnbError('Khoảng thời gian chưa hợp lệ.');
  if (end.getTime() - start.getTime() > 32 * 24 * 3600 * 1000)
    throw new FnbError('Chỉ xem được tối đa 31 ngày một lần.');
  return (
    await query<any>(
      `select id,conversation_id,code,fulfillment,status,items,subtotal,delivery_fee,total,guest_name,guest_phone,address,
              wanted_at,payment_status,paid_at,notes,source,created_at,
              shipper_name,shipper_phone,transfer_claimed_at
         from svc_order.orders where property_id=$1 and created_at>=$2 and created_at<$3
        order by created_at desc limit 300`,
      [propertyId, start.toISOString(), end.toISOString()],
    )
  ).rows.map((o: any) => ({
    ...o,
    subtotal: Number(o.subtotal),
    delivery_fee: Number(o.delivery_fee),
    total: Number(o.total),
  }));
}
