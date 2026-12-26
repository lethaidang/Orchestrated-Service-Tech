---
name: phong-cach-quan
description: Phong cách giao diện riêng của chủ dự án ChatOS / Your Hearths (màu logo xanh dương nhạt, vàng, cam, xanh lá tươi; phẳng, không giống web AI). Đọc TRƯỚC khi sửa bất kỳ giao diện nào — CSS, React (frontend/src), khung chat khách (frontend/widget), trang đăng nhập, workspace, platform, invite, index.html — và khi thêm màn hình hay thành phần mới. Dùng để giao diện không giống "web do AI làm".
---

# Phong cách riêng — giao diện ChatOS

Chủ dự án giữ **màu logo** (xanh dương nhạt, vàng ngọn lửa, cam trái tim, xanh lá tươi đế sen), nhưng giao diện phải trông **do người làm**:
phẳng, chữ có chân cho tiêu đề, đường kẻ mảnh, ít bóng — không như mẫu web AI (mảng màu loang, glow, thẻ bo tròn to, nảy, nghiêng 3D).
Repo có thêm skill `hallmark` (.claude/skills/hallmark): dùng bộ soi `sloplint` của nó để bắt lỗi kiểu AI trước khi đưa lên.

**Ngoại lệ — KHÔNG đụng vào:** trang đăng nhập (frontend/src/features/auth/*, phần CSS .co-login-* trong 05 và 02). Chủ dự án muốn giữ nguyên cả giao diện lẫn code; khối .co-login-wrap trong 01 giữ màu cũ cho nó.

## 1. Màu — chỉ dùng biến, không viết mã màu lẻ

Biến nằm ở `frontend/chatos/css/01-ds-mau-va-khung.css` (lớp `.co`). Trang khác (index.html, widget, workspace, platform, invite) chép **đúng** các giá trị này.

| Vai trò | Biến | Giá trị |
|---|---|---|
| Nền trang (xanh dương nhạt) | `--co-canvas` | `#edf4fb` |
| Mặt thẻ, khung chat | `--co-surface` | `#fcfeff` (không dùng #fff tinh) |
| Nền phụ | `--co-soft` | `#e2edf8` |
| Đường kẻ | `--co-line` / `--co-line-2` | `#cfdeee` / `#dfe9f4` |
| Chữ chính (xanh than) | `--co-ink` | `#13294b` |
| Chữ phụ | `--co-sub` / `--co-faint` | `#3d5068` / `#52657c` |
| Nhấn chính (xanh bong bóng) | `--co-brand` / hover | `#2a62b8` / `#1f4f9a` |
| Nền được chọn | `--co-tint` | `#dcebfb` |
| Xanh than (thanh trên, khối đậm) | `--co-night` | `#13294b` |
| Vàng ngọn lửa (số chưa đọc, nút ✦ Tích hợp, vạch nhấn) | `--co-flame` | `#ffcf4d` |
| Cam trái tim (khu Món) | `--co-heart` / chữ `--co-amber` | `#f39a3d` / `#9a4a0c` |
| Xanh lá tươi (trực tuyến, đã thanh toán, giao hàng) | `--co-leaf` / bg | `#2a7a34` / `#e6f5e3` |

Quy tắc:
- Nút chính luôn xanh bong bóng. Vàng và cam chỉ là điểm nhấn nhỏ (số, vạch, nhãn khu vực), không tô cả mảng lớn.
- Chữ trên nền vàng / cam dùng xanh than, không dùng chữ trắng.
- Chữ phụ phải đạt tương phản 4.5:1 trên `--co-surface` và `--co-canvas`.
- Không gradient (nhất là tím–xanh), không mảng màu loang, không glow màu.

## 2. Chữ

- Chữ thường: **Be Vietnam Pro** (400/500/600), 15px, line-height 1.45.
- Tiêu đề, tên quán, tên khách đang mở, số tiền lớn: **Lora** (chữ có chân, đủ dấu tiếng Việt), đậm 600, không in nghiêng trừ lời chào.
- Nhãn nhỏ ("Hôm nay", "Ghi chú"): chữ thường, nhỏ hơn một bậc, không giãn chữ, không in hoa (luật Hallmark).
- Không dùng chữ cực đậm 800 cho tiêu đề to kiểu landing page AI.

## 3. Hình khối

- Bo góc: 4px (ô nhập, nút nhỏ), 8px (thẻ, khung lớn). Chỉ avatar và chấm trạng thái là tròn. **Không** bo 16–24px, không nút "viên thuốc" to.
- Ngăn cách bằng **đường kẻ mảnh 1px** `--co-line` hoặc kẻ đứt (như sổ order), hạn chế đổ bóng.
- Đổ bóng tối đa: `0 1px 0 rgba(60,40,20,.06), 0 10px 24px -16px rgba(60,40,20,.28)`. Không bóng màu, không glow, không `drop-shadow` phát sáng.
- Nút chính: nền xanh bong bóng phẳng, chữ trắng ngả xanh, bo 4px. Nút phụ: nền trong suốt, viền `--co-line`, chữ mực.

## 4. CẤM — những thứ làm web trông "do AI làm"

- Nền `radial-gradient` loang nhiều màu, blob mờ, vòng tròn trang trí, kính mờ (`backdrop-filter: blur`).
- Gradient trên nút, chữ gradient, viền phát sáng.
- Hiệu ứng nghiêng 3D (`rotateX`), nảy, trượt dài khi mở trang. Chuyển động chỉ để báo trạng thái, ≤ 150ms, tắt khi `prefers-reduced-motion`.
- Câu khẩu hiệu sáo rỗng kiểu "Một không gian. Mọi cuộc trò chuyện." — chữ trên giao diện nói việc cụ thể, giọng chủ quán.
- Biểu tượng emoji làm icon trang trí, huy hiệu "✨ AI" lấp lánh. (Ngoại lệ: nút **"✦ Tích hợp"** giữ nguyên chữ và vị trí — quy tắc của chủ nhà.)
- Nhãn viên thuốc tô màu cho mọi thứ; chỉ dùng nhãn cho trạng thái thật sự cần nhìn nhanh.

## 5. Chất liệu "quán"

- Danh sách, hoá đơn, đơn món: dòng kẻ đứt giữa tên món và giá (như thực đơn), giá căn phải, số dạng `tabular-nums`.
- Thẻ đơn / bill: giống phiếu order giấy — nền `--co-surface`, mép trên kẻ đứt.
- Tiêu đề khu vực: chữ Lora + một vạch vàng ngắn 2px bên dưới, không icon tròn tô màu.

## 6. Kiểm tra trước khi xong

1. Chạy `node .claude/skills/hallmark/scripts/sloplint.mjs <file css/html> --scope app`: không còn FAIL; `grep` không có `radial-gradient`, gradient trên nút, `backdrop-filter`, `rotateX`, mã màu lẻ ngoài khối biến.
2. Chụp màn hình thật (máy tính 1440px và điện thoại 390px) và tự nhìn: có chỗ nào trông như mẫu AI không?
3. `npx tsc --noEmit -p .`, `npm run format:check`, `npx vitest run` phải qua. Sửa React thì chạy `npm run build:frontend` và commit `frontend/public/app`.
