-- Đặt tài xế giao hàng qua hãng (Grab, hoặc chế độ thử): mã chuyến, trạng thái, tài xế, phí hãng tính, thu hộ.
alter table svc_order.orders add column if not exists courier jsonb;
