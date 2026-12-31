// Payment-service: QR VietQR + bill của đơn, nội dung chuyển khoản. Không giữ dữ liệu riêng (giai đoạn 1):
// đọc đơn qua order-service, tên khách qua customer-service, tài khoản ngân hàng qua shop-service.
import { FnbError } from '../../shared/errors.js';
import { plain } from '../../shared/text.js';
import { vietQrDataUrl } from './vietqr.js';
import { getShop } from '../shop/index.js';
import { getOrder } from '../order/index.js';
import { getProfile } from '../customer/index.js';

// Nội dung chuyển khoản: TÊN KHÁCH (không dấu) + MÃ ĐƠN, tối đa 25 ký tự (giới hạn VietQR) — cắt bớt tên, luôn giữ đủ mã đơn để đối soát.
export function transferNote(name: string, code: string) {
  const c = code.replace(/-/g, '').toUpperCase();
  const n = plain(name)
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, Math.max(0, 24 - c.length))
    .trim();
  return n ? `${n} ${c}` : c;
}

// QR VietQR + dữ liệu bill của đơn; nhân viên xem ở panel rồi tự bấm gửi (không tự gửi).
// Tên khách lấy từ "Thông tin khách" (mới nhất, AI/nhân viên vừa sửa) trước, rồi mới tới tên lúc lên đơn.
export async function orderQr(propertyId: string, id: string) {
  const o = await getOrder(propertyId, id);
  if (!o) throw new FnbError('Không tìm thấy đơn.', 404);
  const s = await getShop(propertyId);
  if (!s.bank_bin || !s.bank_account) throw new FnbError('Chưa cấu hình tài khoản ngân hàng của quán.', 409);
  const profile = o.conversation_id ? await getProfile(o.conversation_id) : null;
  const customer = String(profile?.full_name || o.guest_name || '').trim();
  const items = (o.items || []) as any[],
    subtotal = Number(o.subtotal),
    total = Number(o.total),
    ship = total > subtotal ? Number(o.delivery_fee) : 0; // đơn cũ (trước 01/01/2027) chỉ thu tiền món
  const description = transferNote(customer, o.code);
  const qr = await vietQrDataUrl({
    bin: s.bank_bin,
    account: s.bank_account,
    amount: total,
    addInfo: description,
    holder: s.bank_account_name || s.name,
  });
  // Kiểm tra lại bill trước khi gửi khách
  const sumItems = items.reduce((t, x) => t + Number(x.price) * Number(x.qty), 0);
  const money = (n: number) => n.toLocaleString('vi-VN') + ' ₫';
  const checks = [
    {
      ok: !!customer,
      text: customer
        ? `Tên khách: ${customer}`
        : 'Chưa có tên khách — bấm ✦ Tích hợp hoặc nhập ở Thông tin khách',
    },
    {
      ok: sumItems === subtotal,
      text:
        `Tổng món: ${money(subtotal)}` + (sumItems === subtotal ? '' : ` (cộng lại được ${money(sumItems)})`),
    },
    ...(ship
      ? [
          {
            ok: o.delivery_km != null,
            text:
              o.delivery_km != null
                ? `Phí ship: ${money(ship)} (${o.delivery_km.toLocaleString('vi-VN')} km)`
                : `Phí ship ${money(ship)} là tạm tính. Chọn địa chỉ ở tab Giao hàng để tính đúng`,
          },
        ]
      : o.fulfillment === 'delivery' && !o.delivery_fee
        ? [{ ok: false, text: 'Bill chưa có phí ship: địa chỉ ngoài vùng giao, hỏi lại chủ quán' }]
        : []),
    {
      ok: subtotal + ship === total,
      text:
        `Tổng thanh toán: ${money(total)}` +
        (subtotal + ship === total ? '' : ` (món và ship cộng lại được ${money(subtotal + ship)})`),
    },
  ];
  return {
    order_id: o.id,
    code: o.code,
    amount: total,
    description,
    qr_data_url: qr,
    bank: { name: s.bank_name, account: s.bank_account, holder: s.bank_account_name },
    bill: {
      shop: s.name,
      customer,
      fulfillment: o.fulfillment,
      items: items.map((x) => ({ name: x.name, qty: Number(x.qty), price: Number(x.price) })),
      subtotal,
      delivery_fee: ship,
      total,
    }, // bill QR gồm tiền món và phí ship; không in địa chỉ
    checks,
    ready: checks.every((c) => c.ok),
  };
}
