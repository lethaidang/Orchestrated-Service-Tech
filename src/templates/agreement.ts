export function escapeHtml(value: any): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtDateVi(iso: any): string {
  const m = String(iso || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '—');
}

export function renderAgreement(snapshot: any, token: string): string {
  const s = snapshot || {};
  const accepted = s.status === 'accepted' || Boolean(s.accepted_at);
  const currency = escapeHtml(s.currency || 'VND');
  const totalStr = s.total != null && Number(s.total) > 0 ? `${Number(s.total).toLocaleString('vi-VN')} ${currency}` : 'Theo thực đơn gọi món';
  const depositStr = s.deposit_amount != null && Number(s.deposit_amount) > 0 ? `${Number(s.deposit_amount).toLocaleString('vi-VN')} ${currency}` : 'Không yêu cầu cọc trước';
  const openHours = `${String(s.check_in_time || '10:30').slice(0, 5)} – ${String(s.check_out_time || '22:30').slice(0, 5)}`;

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Phiếu xác nhận đặt bàn — ${escapeHtml(s.property_name || 'ChatOST')}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    body { font-family: "Plus Jakarta Sans", system-ui, sans-serif; background: #eef6f3; color: #0f3d3e; margin: 0; padding: 28px 16px; line-height: 1.6; }
    main { max-width: 680px; margin: 0 auto; background: #fff; border: 1px solid #d8e7e2; border-radius: 14px; padding: 32px; box-shadow: 0 12px 30px rgba(15, 61, 62, 0.06); }
    .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #0f766e; margin: 0 0 6px; }
    h1 { margin: 0 0 6px; font-size: 26px; font-weight: 800; color: #0f3d3e; line-height: 1.2; }
    .sub { margin: 0 0 24px; color: #5c7270; font-size: 14px; }
    dl { display: grid; grid-template-columns: 160px 1fr; gap: 10px 16px; padding: 18px; border-radius: 10px; background: #f3f8f6; border: 1px solid #d8e7e2; margin: 0 0 24px; font-size: 14px; font-variant-numeric: tabular-nums; }
    dt { color: #5c7270; font-weight: 500; }
    dd { margin: 0; font-weight: 700; color: #0f3d3e; }
    h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.08em; color: #5c7270; margin: 0 0 10px; }
    ol { padding-left: 18px; display: grid; gap: 8px; font-size: 14px; color: #2b4c4c; margin: 0; }
    .accept { margin-top: 28px; padding-top: 20px; border-top: 1px solid #d8e7e2; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    button { padding: 12px 24px; border: 0; border-radius: 10px; background: #0f766e; color: #fff; font-weight: 700; font-size: 15px; cursor: pointer; font-family: inherit; }
    button:hover { background: #0c5d57; }
    .badge { padding: 8px 14px; border-radius: 8px; background: #dcfce7; color: #166534; border: 1px solid #bbf7d0; font-weight: 700; font-size: 14px; }
    @media (max-width: 560px) { dl { grid-template-columns: 1fr; gap: 4px; } dd { margin-bottom: 8px; } main { padding: 22px 18px; } }
  </style>
</head>
<body>
  <main>
    <p class="eyebrow">Phiếu Xác Nhận Đặt Bàn</p>
    <h1>${escapeHtml(s.property_name || 'ChatOST')}</h1>
    <p class="sub">${escapeHtml(s.property_address || '')} · Giờ mở cửa ${escapeHtml(openHours)}</p>
    <dl>
      <dt>Mã đặt bàn</dt><dd>${escapeHtml(s.booking_code || 'Đang giữ chỗ')}</dd>
      <dt>Thực khách</dt><dd>${escapeHtml(s.full_name || '—')}</dd>
      <dt>Số điện thoại</dt><dd>${escapeHtml(s.phone || '—')}</dd>
      ${s.address ? `<dt>Địa chỉ</dt><dd>${escapeHtml(s.address)}</dd>` : ''}
      <dt>Ngày &amp; giờ dùng bữa</dt><dd>${escapeHtml(fmtDateVi(s.check_in))} · ${escapeHtml(s.dining_time || '19:00')}</dd>
      <dt>Số lượng khách</dt><dd>${escapeHtml(s.adults ?? 2)} khách</dd>
      <dt>Khu vực bàn</dt><dd>${escapeHtml(s.room_name || s.zone_name || 'Theo sắp xếp của nhà hàng')}</dd>
      <dt>Yêu cầu đặc biệt</dt><dd>${escapeHtml(s.special_requests || 'Không có')}</dd>
      <dt>Mức gói / Cọc giữ bàn</dt><dd>${escapeHtml(totalStr)} (Cọc: ${escapeHtml(depositStr)})</dd>
    </dl>
    <h2>Lưu ý giữ bàn tại nhà hàng</h2>
    <ol>
      <li>Nhà hàng giữ bàn tối đa 15 phút kể từ khung giờ đã đặt; nếu đến trễ hơn, vui lòng báo trước để lễ tân hỗ trợ giữ chỗ.</li>
      <li>Tiền đặt cọc giữ bàn (nếu có) sẽ được khấu trừ 100% trực tiếp vào hóa đơn dùng bữa của quý khách.</li>
      <li>Khi cần thay đổi số lượng khách, khung giờ hoặc yêu cầu món chay/dị ứng thực phẩm, vui lòng báo sớm trước ít nhất 2 tiếng.</li>
      <li>Đối với đặt Phòng VIP hoặc đoàn từ 8 khách trở lên, bàn được xác nhận chính thức ngay sau khi hoàn tất đặt cọc theo hướng dẫn.</li>
      <li>Nhà hàng phục vụ từ ${escapeHtml(openHours)} hằng ngày (nhận gọi món cuối cùng lúc 21:45).</li>
    </ol>
    <div class="accept">
      ${
        accepted
          ? '<span class="badge">✓ Quý khách đã xác nhận thông tin đặt bàn</span>'
          : `<form method="post" action="/a/${escapeHtml(token)}/accept"><button type="submit">Xác nhận đặt bàn</button></form>`
      }
    </div>
  </main>
</body>
</html>`;
}
