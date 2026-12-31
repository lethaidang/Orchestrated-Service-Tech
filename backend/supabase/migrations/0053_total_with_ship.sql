-- Chủ dự án đổi ngày 01/01/2027: tổng thanh toán (bill QR) = tiền món + phí ship (thay cho 0031_total_food_only.sql).
-- Chỉ tính lại đơn giao đang mở mà chưa gửi QR; đơn đã gửi QR / đã trả tiền giữ nguyên số khách đã thấy.
update svc_order.orders set total=subtotal+delivery_fee
 where fulfillment='delivery' and payment_status='unpaid' and status not in ('completed','cancelled') and total=subtotal;
