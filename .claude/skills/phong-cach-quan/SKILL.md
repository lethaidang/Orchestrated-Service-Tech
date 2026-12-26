---
name: phong-cach-quan
description: Phong cách giao diện riêng của chủ dự án ChatOS / Your Hearths — giữ bố cục và màu logo gốc (xanh than, xanh bong bóng, vàng ngọn lửa, cam trái tim, xanh lá), bỏ dấu vết "web do AI làm", thêm chi tiết thủ công. Đọc TRƯỚC khi sửa bất kỳ giao diện nào — CSS (frontend/chatos/css), React (frontend/src), khung chat khách (frontend/widget + public/widget.js), workspace, platform, invite, index.html — và khi thêm màn hình hay thành phần mới.
---

# Phong cách riêng — giao diện ChatOS

Chủ dự án chọn (27/12/2026): **giữ bố cục + màu gốc, sửa chi tiết**. Không thiết kế lại từ đầu, không đổi bảng màu.
Mục tiêu: nhìn như người tự code, có chất riêng của quán — không như mẫu web AI.

## 0. Không được đụng

- **Trang đăng nhập** (`frontend/src/features/auth/*`, CSS `.co-login-*` trong 02 và 05): giữ nguyên cả code lẫn giao diện.
- **Nút "✦ Tích hợp"**: giữ chữ, vị trí, cách hoạt động VÀ kiểu viên vàng cam chuyển màu như cũ. Đây là ngoại lệ có chủ đích; không thêm vệt sáng, nhấp nháy.
- Bố cục 3 cột, các tab Khách / Món / Giao hàng / Đặt bàn, màu từng tab.

## 1. Màu — bảng gốc ở `frontend/chatos/css/01-ds-mau-va-khung.css`

Xanh than `#102868` (thanh trên, khối đậm) · xanh bong bóng `#2454b4` (nút chính) · vàng ngọn lửa `#ffd060` (số chưa đọc, nhấn) ·
cam trái tim `#f8a828`/`#ff8a3d` (món) · xanh lá `#2f7d2a`/`#2f9e44` (giao hàng, trực tuyến). Nền trang xanh trời nhạt **phẳng** `#e6f0fb`.
Dùng biến `--co-*`; trang khác chép đúng giá trị này.

## 2. Dấu vết AI — CẤM

- Nền loang màu (nhiều `radial-gradient` mờ chồng nhau), vòng tròn trang trí, glow/`drop-shadow` phát sáng quanh logo.
- Chữ IN HOA giãn cách cho nhãn nhỏ (`text-transform: uppercase` + `letter-spacing`): dùng chữ thường.
- Chuỗi chấm giữa kiểu khẩu hiệu ("Messenger · Instagram · Zalo · Web") làm tiêu đề phụ.
- Nghiêng 3D (`rotateX`, `perspective`), nảy, trượt lên khi mở trang; vệt sáng lướt, chấm nhấp nháy, vòng "ping".
- `transition: all`; hiệu ứng không có bản tắt cho "giảm chuyển động".
- Khẩu hiệu sáo rỗng ("Mọi cuộc trò chuyện. Một không gian."), icon emoji thay biểu tượng thật.

## 3. Chi tiết thủ công — NÊN (xem `frontend/chatos/css/06-ds-chi-tiet-dac-sac.css`)

- Dải 4 màu logo (xanh · xanh lá · vàng · cam, sọc cứng 3px) dưới thanh trên thay cho vạch đơn.
- Nền khung tin nhắn chấm nhỏ như giấy ô ly; nhãn ngày viền đứt như tem.
- Cuộc chat đang chọn: vạch vàng→cam 4px bên trái, ảnh đại diện viền vàng mảnh.
- Thẻ món: vạch vàng→cam hiện trên đầu khi rê / đã chọn.
- Thanh cuộn mảnh màu xanh logo; bóng mềm, thấp (≤ 12px blur cho thẻ nhỏ).
- Chuyển động chỉ đổi màu nền/viền ≤ 150ms, bọc trong `prefers-reduced-motion: no-preference`.
- Chữ: Be Vietnam Pro; câu chữ giọng chủ quán, ngắn, cụ thể.

## 4. Kiểm tra trước khi đưa lên

1. `node .claude/skills/hallmark/scripts/sloplint.mjs <bản sao css/html> --scope app` — không thêm FAIL mới so với trước khi sửa.
2. `grep` file vừa sửa: không có `rotateX`, `perspective`, `uppercase`, nền nhiều `radial-gradient`.
3. Chụp màn hình thật (máy tính + điện thoại), so với ảnh trước; trang đăng nhập phải giống hệt.
4. `npm run typecheck`, `format:check`, các `check:*`, `npx vitest run` qua hết; sửa React thì `npm run build:frontend`.
