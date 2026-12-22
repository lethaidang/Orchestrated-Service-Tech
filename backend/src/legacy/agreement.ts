// Bản khách sạn cũ: vẽ văn bản thoả thuận đặt phòng (HTML). Quán ăn không dùng.
export function escapeHtml(v: unknown) {
  return String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}
const viCountry = new Intl.DisplayNames(['vi'], { type: 'region' }),
  enCountry = new Intl.DisplayNames(['en'], { type: 'region' });
const money = (n: any) => String(Number(n || 0).toLocaleString('vi-VN')) + ' ' + String.fromCodePoint(0x20ab);
const date = (v: any) => {
  const d = new Date(v);
  return Number.isNaN(+d)
    ? String(v ?? '')
    : new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(d);
};
export function renderAgreement(s: any, token: string) {
  const idVi = s.id_type === 'cccd' ? 'căn cước công dân' : 'hộ chiếu',
    idEn = s.id_type === 'cccd' ? 'national ID card' : 'passport',
    country = String(s.country || '')
      .trim()
      .toUpperCase(),
    viName = country ? viCountry.of(country) : '',
    enName = country ? enCountry.of(country) : '';
  const d: any = {
    booking_code: s.booking_code || '',
    created_at: new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(s.created_at || Date.now())),
    property_name: s.property_name || '',
    property_address: s.property_address || '',
    guest_full_name: s.full_name || s.guest_full_name || '',
    guest_phone: s.phone || s.guest_phone || '',
    guest_country_vi: viName,
    guest_country_en: enName,
    id_type_vi: idVi,
    id_type_en: idEn,
    room_name: s.room_name || '—',
    check_in_date: date(s.check_in),
    check_out_date: date(s.check_out),
    check_in_time: s.check_in_time || '14:00',
    check_out_time: s.check_out_time || '12:00',
    nights:
      s.nights ?? Math.max(1, Math.round((Date.parse(s.check_out) - Date.parse(s.check_in)) / 86400000)),
    adults: s.adults ?? 2,
    children: s.children ?? 0,
    total_amount: money(s.total),
    deposit_pct: s.deposit_pct ?? 30,
    deposit_amount: money(
      s.deposit_amount ?? Math.ceil((Number(s.total || 0) * Number(s.deposit_pct ?? 30)) / 100 / 1000) * 1000,
    ),
    balance_amount: money(
      s.balance_amount ??
        Number(s.total || 0) -
          Number(
            s.deposit_amount ??
              Math.ceil((Number(s.total || 0) * Number(s.deposit_pct ?? 30)) / 100 / 1000) * 1000,
          ),
    ),
  };
  const e = escapeHtml;
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bản thỏa thuận lưu trú · Stay Agreement</title><style>*{box-sizing:border-box}body{margin:0;background:#eef8fa;color:#173b46;font:16px/1.65 system-ui,sans-serif}.page{max-width:760px;margin:32px auto;padding:36px;background:white;border:1px solid #c9e5ea;border-radius:18px;box-shadow:0 12px 34px #164b5818}h1{color:#087e8b;font-size:26px;margin:0 0 4px}h2{color:#087e8b;border-bottom:1px solid #d7edf0;padding-bottom:5px;font-size:19px;margin-top:30px}h3{font-size:16px;color:#25636d}.meta{color:#4c737c}.en{color:#385d66}.accept{background:#f0fbfc;border:1px solid #b8e0e5;border-radius:12px;padding:18px;margin-top:28px}input{font:inherit;padding:10px;border:1px solid #91c7ce;border-radius:8px;width:100%;margin:6px 0 12px}button{background:#087e8b;color:white;border:0;border-radius:8px;padding:12px 18px;font:inherit;cursor:pointer}@media(max-width:640px){.page{margin:0;padding:22px;border-radius:0}h1{font-size:22px}}@media print{body{background:white}.page{margin:0;border:0;box-shadow:none;max-width:none;padding:0}.accept{display:none}}</style></head><body><main class="page"><h1>BẢN THỎA THUẬN LƯU TRÚ · STAY AGREEMENT</h1><p class="meta"><b>Mã đặt phòng / Booking code:</b> ${e(d.booking_code)} · <b>Ngày lập / Issued:</b> ${e(d.created_at)}</p>
<section><h2>1. Các bên & thông tin đặt phòng · Parties & booking details</h2><p><b>VI.</b> Bên cung cấp dịch vụ lưu trú: <b>${e(d.property_name)}</b>, địa chỉ ${e(d.property_address)} (“Cơ sở”). Khách lưu trú: <b>${e(d.guest_full_name)}</b>, điện thoại ${e(d.guest_phone)}, quốc tịch ${e(d.guest_country_vi)}, giấy tờ tùy thân: ${e(d.id_type_vi)} (“Khách”). Phòng: <b>${e(d.room_name)}</b> · Nhận phòng: <b>${e(d.check_in_date)}</b> từ ${e(d.check_in_time)} · Trả phòng: <b>${e(d.check_out_date)}</b> trước ${e(d.check_out_time)} · ${e(d.nights)} đêm · ${e(d.adults)} người lớn, ${e(d.children)} trẻ em.</p><p class="en"><b>EN.</b> Accommodation provider: <b>${e(d.property_name)}</b>, ${e(d.property_address)} (the “Property”). Guest: <b>${e(d.guest_full_name)}</b>, phone ${e(d.guest_phone)}, nationality ${e(d.guest_country_en)}, ID document: ${e(d.id_type_en)} (the “Guest”). Room: <b>${e(d.room_name)}</b> · Check-in: <b>${e(d.check_in_date)}</b> from ${e(d.check_in_time)} · Check-out: <b>${e(d.check_out_date)}</b> by ${e(d.check_out_time)} · ${e(d.nights)} night(s) · ${e(d.adults)} adult(s), ${e(d.children)} child(ren).</p></section>
<section><h2>2. Giá, tiền cọc & thanh toán · Price, deposit & payment</h2><p><b>VI.</b> Tổng tiền phòng: <b>${e(d.total_amount)}</b>. Khách đặt cọc <b>${e(d.deposit_pct)}% = ${e(d.deposit_amount)}</b> bằng chuyển khoản qua mã QR ngân hàng do Cơ sở gửi; đặt phòng được giữ khi Cơ sở nhận đủ tiền cọc. Số còn lại <b>${e(d.balance_amount)}</b> thanh toán khi nhận phòng. Giá đã bao gồm thuế, phí theo báo giá; dịch vụ phát sinh thanh toán riêng.</p><p class="en"><b>EN.</b> Total room price: <b>${e(d.total_amount)}</b>. The Guest pays a deposit of <b>${e(d.deposit_pct)}% = ${e(d.deposit_amount)}</b> by bank transfer using the QR code sent by the Property; the booking is secured once received. Remaining <b>${e(d.balance_amount)}</b> is due at check-in. Extra services are charged separately.</p></section>
<section><h2>3. Thủ tục nhận phòng · Check-in requirements</h2><p><b>VI.</b> Khi nhận phòng, Khách xuất trình bản gốc ${e(d.id_type_vi)} còn hiệu lực. Cơ sở thực hiện khai báo tạm trú theo quy định pháp luật Việt Nam. Người đi cùng cũng cần xuất trình giấy tờ tùy thân hợp lệ.</p><p class="en"><b>EN.</b> At check-in the Guest presents the original, valid ${e(d.id_type_en)}. The Property registers the Guest's temporary residence as required by Vietnamese law. Accompanying guests must present valid ID.</p></section>
<section><h2>4. Nội quy · House rules</h2><p><b>VI.</b> Giữ yên tĩnh 22:00–07:00; không hút thuốc trong phòng và khu vực trong nhà; khách thăm cần báo lễ tân và không ở qua đêm nếu chưa đăng ký; thú cưng theo chính sách từng phòng; Khách bồi thường hư hỏng do mình gây ra theo chi phí thực tế; không mang chất cấm, vũ khí, vật dễ cháy nổ.</p><p class="en"><b>EN.</b> Quiet hours 22:00–07:00; no smoking indoors; visitors must be announced and unregistered overnight stays are not allowed; pets follow room policy; the Guest is responsible for damage at actual cost; prohibited substances, weapons and flammable items are not allowed.</p></section>
<section><h2>5. Hủy phòng & hoàn tiền (mặc định) · Cancellation & refund (default)</h2><p><b>VI.</b> Hủy từ 7 ngày trước ngày nhận phòng: hoàn 100% tiền cọc; từ 3 đến dưới 7 ngày: hoàn 50%; dưới 3 ngày, không đến hoặc rời sớm: không hoàn cọc. Tiền hoàn chuyển về tài khoản đã thanh toán trong 7 ngày làm việc.</p><p class="en"><b>EN.</b> Cancel 7 or more days before check-in: 100% deposit refunded; 3 to under 7 days: 50%; under 3 days, no-show or early departure: no refund. Refunds return to the paying account within 7 business days.</p></section>
<section><h2>6. Bảo vệ dữ liệu cá nhân · Personal data notice</h2><p><b>VI.</b> Ảnh ${e(d.id_type_vi)} và thông tin cá nhân chỉ dùng cho thủ tục nhận phòng và khai báo tạm trú, được lưu bảo mật, chỉ nhân viên có thẩm quyền xem và tự động xóa sau 30 ngày. Khách có thể yêu cầu xem, chỉnh sửa hoặc xóa dữ liệu bằng cách nhắn tin cho Cơ sở. Việc xử lý tuân theo Nghị định 13/2023/NĐ-CP.</p><p class="en"><b>EN.</b> Photos of the Guest's ${e(d.id_type_en)} and personal details are used only for check-in and residence registration, stored securely, visible only to authorised staff, and deleted automatically after 30 days. The Guest may request access, correction or deletion by messaging the Property. Processing follows Decree 13/2023/ND-CP.</p></section>
<section><h2>7. Xác nhận · Acceptance</h2><p><b>VI.</b> Bằng việc nhập đúng họ tên và bấm “Tôi đã đọc và đồng ý”, Khách xác nhận thông tin chính xác và đồng ý với điều khoản này. Cơ sở ghi nhận thời điểm đồng ý.</p><p class="en"><b>EN.</b> By typing your full name and pressing “I have read and agree”, you confirm the details are correct and accept these terms. The Property records the acceptance time.</p><form class="accept" method="post" action="/a/${encodeURIComponent(token)}/accept"><label>Họ tên xác nhận / Full name<input name="full_name" required value="${e(d.guest_full_name)}"></label><button type="submit">Tôi đã đọc và đồng ý / I have read and agree</button></form></section></main></body></html>`;
}
