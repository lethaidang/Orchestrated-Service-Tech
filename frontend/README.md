# frontend/ — giao diện ChatOS

Không có bước build cho giao diện nhân viên: server ghép file và phục vụ thẳng. Phân công: [docs/NHOM.md](../docs/NHOM.md).

| Thư mục / file | Là gì | Phụ trách |
|---|---|---|
| `index.html` | Trang hộp thư nhân viên (khung 3 cột), nạp `/chatos.css` và `/chatos.js` | FE-1 |
| `chatos/js/` | JS hộp thư, ghép **theo thứ tự tên** thành `/chatos.js`. `01`–`13`, `15`: cột trái, khung chat, tin nhắn, đăng nhập… | FE-1 |
| `chatos/js/14-panel/` | Panel phải "Tích hợp ChatOS": thông tin khách, tab Món / Giao hàng / Đặt bàn, bill QR | FE-1 |
| `chatos/css/` | CSS hộp thư, ghép theo thứ tự tên thành `/chatos.css`. Biến màu `--co-*` ở `01-base.css` | DS |
| `widget/widget.ts` | Khung chat cho **khách** gắn trên web quán (màu ở chuỗi CSS đầu file) | FE-2 (màu: DS) |
| `public/widget.js` | File build từ `widget.ts`, **không sửa tay** | FE-2 |
| `platform/` | Trang quản trị nền tảng `/platform` (tạo doanh nghiệp, gói dịch vụ) | FE-2 (CSS: DS) |
| `workspace/` | Trang chủ quán quản lý doanh nghiệp `/workspace` (nhân viên, chi nhánh, kênh) | FE-2 (CSS: DS) |
| `invite/` | Trang nhận lời mời `/invite` (đặt tên đăng nhập, mật khẩu) | FE-2 (CSS: DS) |
| `public/brand/` | Logo, icon app, mẫu bill | DS |
| `public/flags/`, `public/vendor/` | Cờ quốc gia, thư viện bên ngoài | — |

Mỗi file JS / CSS có một dòng chú thích đầu file nói nó làm gì. Bản đồ chi tiết "muốn sửa X thì mở file nào": [docs/CAU-TRUC-DU-AN.md](../docs/CAU-TRUC-DU-AN.md).

## Kiểm tra trước khi đưa lên

```bash
npm run check:frontend   # cú pháp mọi file JS và bản ghép /chatos.js
npm run check:assets     # đường dẫn ảnh / file trong HTML, CSS
npm run build:widget     # sau khi sửa widget/widget.ts
```

Sửa giao diện thì chụp màn hình thật (máy tính và điện thoại) gửi kèm khi nhờ review.
