---
name: phong-cach-quan
description: Phong cách giao diện riêng của chủ dự án ChatOS / Your Hearths — giữ bố cục và màu logo gốc (xanh than, xanh bong bóng, vàng ngọn lửa, cam trái tim, xanh lá), bỏ dấu vết "web do AI làm", thêm chi tiết thủ công. Đọc TRƯỚC khi sửa bất kỳ giao diện nào — CSS (frontend/chatos/css), React (frontend/src), khung chat khách (frontend/widget + public/widget.js), workspace, platform, invite, index.html — và khi thêm màn hình hay thành phần mới.
---

# Phong cách riêng — giao diện ChatOS

Chủ dự án chọn (27/12/2026): **giữ bố cục, không thiết kế lại từ đầu**.
Chủ dự án chọn thêm (01/01/2027, theo ảnh mẫu phần mềm bán hàng): trang nhân viên nhìn **trưởng thành, cứng cáp, đơn giản như phần mềm kinh doanh**.
Mục tiêu: nhìn như công cụ làm việc thật, không như mẫu web AI.

## 0. Không được đụng

- **Trang đăng nhập** (`frontend/src/features/auth/*`, CSS `.co-login-*` trong 02 và 05): giữ nguyên cả code lẫn giao diện.
- **Nút "✦ Tích hợp"**: giữ chữ, vị trí, cách hoạt động. Từ 02/01/2027 là nút xanh phẳng như nút chính (trước đó vàng cam), theo ảnh mẫu chủ dự án gửi.
- Bố cục 3 cột, bốn tab Khách / Món / Giao hàng / Đặt bàn.

## 1. Màu — bảng gốc ở `frontend/chatos/css/01-ds-mau-va-khung.css`

Xanh than `#102868` (thanh trên, khối đậm) · xanh bong bóng `#2454b4` (màu nhấn duy nhất: nút chính, tab đang mở, dòng đang chọn) ·
đỏ `--co-alert` (số chưa đọc, cần nhân viên) · xanh lá (đã trả tiền, giao hàng) · nâu cam (đang làm, cảnh báo). Nền trắng và xám trung tính (`--co-canvas`, `--co-chat-bg`).
Dùng biến `--co-*`; trang khác chép đúng giá trị này.

## 2. Dấu vết AI — CẤM

- Dải sọc nhiều màu dưới thanh trên (chủ dự án đã bỏ, 27/12).
- Nền loang màu (nhiều `radial-gradient` mờ chồng nhau), vòng tròn trang trí, glow/`drop-shadow` phát sáng quanh logo.
- Chữ IN HOA giãn cách cho nhãn nhỏ (`text-transform: uppercase` + `letter-spacing`): dùng chữ thường.
- Chuỗi chấm giữa kiểu khẩu hiệu ("Messenger · Instagram · Zalo · Web") làm tiêu đề phụ.
- Nghiêng 3D (`rotateX`, `perspective`), nảy, trượt lên khi mở trang; vệt sáng lướt, chấm nhấp nháy, vòng "ping".
- `transition: all`; hiệu ứng không có bản tắt cho "giảm chuyển động".
- Khẩu hiệu sáo rỗng ("Mọi cuộc trò chuyện. Một không gian."), icon emoji thay biểu tượng thật.

## 3. Chi tiết thủ công — NÊN (xem `frontend/chatos/css/06-ds-chi-tiet-dac-sac.css`)

- Các cột sát nhau, tràn hết màn hình, ngăn bằng đường kẻ 1px; không thẻ nổi, không bóng đổ (trừ menu, hộp nổi).
- Góc: thẻ 6px, nút / ô nhập / nhãn 4px; chỉ ảnh khách, số đếm, công tắc là tròn.
- Khung tin nhắn nền xám phẳng, bong bóng khách trắng không viền; không hoạ tiết, không chấm ô ly.
- Cuộc chat đang chọn: nền xanh nhạt + vạch xanh 3px bên trái. Nhãn trạng thái trong danh sách: đặc màu, chữ trắng.
- Điểm nhận diện: cột trái xanh than `--night`, mục đang mở có vạch vàng ngọn lửa. Đây là chỗ nổi bật duy nhất, phần còn lại trắng xám.
- Dòng chat 3 tầng: tên + giờ · câu cuối + số chưa đọc · hàng nhãn (kênh, đơn, bàn). Không tiêu đề to, không ô biểu tượng trang trí.
- Tab panel phải: chữ xanh + gạch chân, không tô nền, không mỗi tab một màu.
- Chuyển động chỉ đổi màu nền/viền ≤ 150ms, bọc trong `prefers-reduced-motion: no-preference`.
- Chữ: Inter 14px, đậm nhất 600 (trang đăng nhập giữ Be Vietnam Pro); câu chữ giọng chủ quán, ngắn, cụ thể.

## 4. Kiểm tra trước khi đưa lên

1. `node .claude/skills/hallmark/scripts/sloplint.mjs <bản sao css/html> --scope app` — không thêm FAIL mới so với trước khi sửa.
2. `grep` file vừa sửa: không có `rotateX`, `perspective`, `uppercase`, nền nhiều `radial-gradient`.
3. Chụp màn hình thật (máy tính + điện thoại), so với ảnh trước; trang đăng nhập phải giống hệt.
4. `npm run typecheck`, `format:check`, các `check:*`, `npx vitest run` qua hết; sửa React thì `npm run build:frontend`.
