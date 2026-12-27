-- Khách nhắn "đã chuyển khoản": AI ghi mốc này để lễ tân kiểm tra app ngân hàng (chưa phải đã nhận tiền).
alter table svc_order.orders add column if not exists transfer_claimed_at timestamptz;
-- Shipper quen của quán [{name, phone}]: đơn giao hàng vừa thu tiền thì tự chọn người đang ít đơn nhất.
alter table svc_shop.properties add column if not exists shippers jsonb not null default '[]'::jsonb;
