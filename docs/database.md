# Cơ sở dữ liệu HostIA

Schema MVP dùng PostgreSQL/Supabase. Tất cả tiền lưu bằng `bigint` theo VND; giá đêm lấy từ `rate_calendar`, nếu ngày chưa có dòng thì dùng `room_types.base_price`.

## Các nhóm bảng

- `properties`, `property_members`: cơ sở lưu trú và nhân viên (owner, manager, receptionist).
- `room_types`, `rooms`, `room_type_media`, `rate_calendar`: hạng phòng, phòng vật lý, ảnh/video và giá theo ngày.
- `guests`, `conversations`, `messages`: hồ sơ khách và lịch sử hội thoại đa kênh, gồm dữ liệu gọi tool.
- `reservations`, `reservation_rooms`, `payments`, `webhook_events`: đặt phòng, giữ phòng, thanh toán và sự kiện webhook. `daterange` dùng khoảng ngày nửa mở `[check-in, check-out)`; exclusion constraint ngăn đặt trùng, nhưng cho phép khách kế tiếp nhận phòng đúng ngày khách trước trả phòng.
- `kb_chunks`: nội dung tri thức với embedding 1536 chiều; `services`, `reservation_services`: dịch vụ bổ sung và dịch vụ gắn với đặt phòng.

RLS được bật trên mọi bảng. Nhân viên đã đăng nhập chỉ đọc/ghi dữ liệu thuộc property họ tham gia trong `property_members`. `auth.users`, role `authenticated` và `auth.uid()` là API riêng của Supabase; khi chạy PostgreSQL thuần cần tự cấu hình schema/API tương thích Supabase trước khi áp migration. Migration cài `btree_gist` và `vector` để dùng exclusion constraint và pgvector.

## Chạy migration, seed và kiểm thử

Với Supabase CLI đang chạy local:

```sh
supabase start
supabase db reset
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f supabase/tests/double_booking.sql
```

`supabase db reset` áp migration và seed theo cấu hình Supabase. Nếu dùng PostgreSQL riêng, cài extension `btree_gist` và `vector`, chuẩn bị `auth.users`, `auth.uid()` và role `authenticated`, rồi chạy lần lượt:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/0001_init.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/seed.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/double_booking.sql
```

Test chạy trong transaction rồi rollback; kết quả mong đợi là dòng `PASS` xác nhận đặt trùng bị từ chối, đặt liền ngày được chấp nhận và hold hết hạn giải phóng phòng.
