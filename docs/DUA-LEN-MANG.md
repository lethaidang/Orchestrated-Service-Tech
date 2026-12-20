# Đưa ChatOS lên mạng

## Cài đặt trên hosting
| Mục | Giá trị |
|---|---|
| Node | 22 trở lên |
| Lệnh cài | `npm ci` |
| Lệnh chạy | `npm start` (luôn chạy bản chính thức: cần đăng nhập, không xoá chat khi tải lại trang) |
| Cổng | Hosting tự đặt qua `PORT`; không có thì dùng 3000 |

Hosting phải giữ một máy chủ chạy liên tục, chỉ **một bản** (không nhân nhiều máy). Loại chỉ chạy web tĩnh hoặc serverless (GitHub Pages, Vercel, Netlify) không dùng được.

## Biến môi trường
Nhập trong trang quản lý hosting, không đưa lên GitHub.

| Biến | Bắt buộc | Ghi chú |
|---|---|---|
| `STAFF_TOKEN` | Có | Mã đăng nhập của nhân viên. Đặt chuỗi dài, khó đoán. `demo-staff` bị từ chối. |
| `DATABASE_URL` | Nên có | Postgres (có `vector`, `btree_gist`, `pgcrypto`, vd. Supabase). Để trống thì dữ liệu nằm trong `.data/pglite`. |
| `GEMINI_API_KEY` hoặc `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | Để AI trả lời thật | |
| `PUBLIC_BASE_URL` | Có | Địa chỉ web thật, vd. `https://chat.example.com` |
| `ALLOWED_ORIGIN` | Khi gắn widget ở web khác | Địa chỉ web đó, nhiều địa chỉ cách nhau bằng dấu phẩy |

## Ổ lưu cố định
Gắn ổ cố định (persistent disk) vào thư mục `.data` của dự án. Ảnh, tệp và tin thoại luôn nằm ở đây; không gắn thì mất mỗi lần cập nhật web.

## Kiểm tra sau khi lên mạng
1. Mở web: phải thấy ô "Mã nhân viên", không được vào thẳng hộp thư.
2. Đăng nhập, mở tab Món: có thực đơn.
3. Nhắn thử từ khung chat khách, tải lại trang: tin vẫn còn.
4. Ghi âm: chỉ chạy khi web dùng `https`.

## Giới hạn gửi tin
Mỗi khách 30 tin/phút, mỗi IP 120 tin/phút. Vượt mức thì khách thấy lời nhắn đợi một phút. Sửa trong `src/routes/api.ts`.
