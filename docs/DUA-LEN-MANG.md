# Đưa ChatOS lên mạng miễn phí: Render + Supabase

Render chạy web, Supabase giữ toàn bộ dữ liệu (chat, đơn, ảnh, tin thoại). File `render.yaml` đã ghi sẵn cách cài và chạy.

## Bước 1 — Supabase (nơi giữ dữ liệu)
1. Vào https://supabase.com, tạo tài khoản → **New project**.
2. Region: **Singapore**. Đặt mật khẩu database **chỉ gồm chữ và số** (ký tự đặc biệt dễ làm hỏng chuỗi kết nối), lưu lại.
3. Nếu có mục **Data API**, tắt đi (web không dùng).
4. Tạo xong, bấm **Connect** → chọn **Session pooler** → chép chuỗi `postgresql://...`. Thay `[YOUR-PASSWORD]` bằng mật khẩu ở trên.
   Không dùng "Direct connection": Render không nối được tới địa chỉ đó (chỉ có IPv6).

## Bước 2 — Render (nơi chạy web)
1. Vào https://render.com, đăng nhập bằng **GitHub**.
2. **New → Blueprint** → chọn repo `Orchestrated-Service-Tech` (cho phép Render đọc repo nếu được hỏi).
3. Điền hai ô:
   - `DATABASE_URL`: chuỗi ở bước 1.
   - `GEMINI_API_KEY`: khoá AI trong file `.env` trên máy. Chưa có thì để trống, AI trả lời bằng câu soạn sẵn.
   - `GOOGLE_MAPS_API_KEY` (không bắt buộc): khoá Google Maps để tìm đúng số nhà khi đặt shipper. Để trống thì dùng bản đồ miễn phí OpenStreetMap.
4. Bấm **Apply**, chờ vài phút. Xong sẽ có địa chỉ dạng `https://yourshearth.onrender.com`.
5. Mã đăng nhập nhân viên: mở dịch vụ **yourshearth → Environment → `STAFF_TOKEN`** (Render tự tạo).

**Đừng tạo Postgres trên Render:** bản miễn phí ở đó hết hạn sau 30 ngày.

## Bước 3 — Kiểm tra
1. Mở web: phải thấy ô "Mã nhân viên", không được vào thẳng hộp thư.
2. Đăng nhập, mở một chat, tab Món: có thực đơn.
3. Gửi ảnh và tin thoại, tải lại trang: vẫn còn.

## Giới hạn của bản miễn phí
- Render cho web ngủ sau 15 phút không có ai vào. Web tự gọi chính mình 10 phút một lần để khỏi ngủ (tắt bằng biến `KEEP_AWAKE=0`). Chỉ giữ **một** dịch vụ web, vì một web chạy suốt tháng dùng khoảng 744 trong 750 giờ miễn phí.
- Supabase: 500 MB, gồm cả ảnh và tin thoại. 1 tuần không hoạt động thì bị tạm dừng, vào trang Supabase bật lại.
- Chỉ chạy **một** máy chủ, không nhân nhiều bản.

Khi có vốn: nâng gói Render để web không ngủ, nâng gói Supabase để thêm dung lượng. Dữ liệu giữ nguyên, không phải sửa code.

## Cập nhật web
Đẩy code lên nhánh `main` là Render tự cập nhật.

## Biến khác (không bắt buộc)
| Biến | Khi nào cần |
|---|---|
| `PUBLIC_BASE_URL` | Dùng tên miền riêng, vd. `https://chat.example.com`. Trên Render tự lấy địa chỉ `onrender.com`. |
| `ALLOWED_ORIGIN` | Gắn khung chat vào web khác: điền địa chỉ web đó. |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | Dùng AI khác Gemini. |

Không đưa mật khẩu hay khoá nào lên GitHub hoặc gửi qua chat.

## Giới hạn gửi tin
Mỗi khách 30 tin/phút, mỗi IP 120 tin/phút. Sửa trong `backend/src/svc/inbox/widget-routes.ts`.
