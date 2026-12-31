-- "✦ Tích hợp" lần sau sửa đơn / bàn đang có theo tin mới của khách. Mốc tin đã tính vào đơn / bàn:
-- bấm lại không cộng "thêm 1 trà đào" lần nữa.
alter table svc_order.orders add column if not exists chat_read_id bigint;
alter table svc_booking.table_bookings add column if not exists chat_read_id bigint;
