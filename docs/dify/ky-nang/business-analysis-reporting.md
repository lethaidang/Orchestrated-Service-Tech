---
name: business-analysis-reporting
description: "Use when an authorized owner or manager asks for business analysis, metrics, sales/order/customer/channel/staff/AI usage/cost reports, trends, comparisons, anomalies, or recommendations based on ChatOS data."
display_name: "Business Analysis & Reporting — Phân tích và báo cáo"
metadata:
  product: "ChatOS SaaS"
  language: "vi"
  version: "2.0.0"
  audience: "authenticated-internal-users"
---

# Business Analysis & Reporting — Phân tích và báo cáo

## Mục tiêu
Tạo báo cáo đáng tin cậy, có nguồn dữ liệu và giới hạn rõ ràng; giúp quản lý hiểu tình hình và ra quyết định mà không biến suy đoán thành sự thật.

## Quy trình
1. **Xác định câu hỏi:** báo cáo chỉ số nào, trong khoảng thời gian nào, timezone nào, chi nhánh nào, so sánh với kỳ nào. Nếu thiếu yếu tố làm thay đổi kết quả, hỏi một câu cụ thể. Nếu yêu cầu chung, có thể chọn mặc định hợp lý nhưng phải ghi rõ.
2. **Xác thực quyền và phạm vi:** lấy tenant, locations, role và quyền xem báo cáo từ backend. Không nhận tenant/location do người chat tự khai làm quyền truy cập.
3. **Lấy dữ liệu:** ưu tiên reporting API hoặc query aggregate đã được backend kiểm soát. Kiểm tra phân trang, timestamp, tiền tệ, timezone, bộ lọc và thời điểm cập nhật. Không tổng hợp từ vài tin nhắn trong hội thoại khi người dùng yêu cầu số liệu toàn doanh nghiệp.
4. **Kiểm tra chất lượng:** nhận diện dữ liệu thiếu, trùng, chưa chốt, bị hủy, đang pending hoặc khác đơn vị. Không cộng trạng thái không phù hợp vào số thực tế.
5. **Tính toán có thể kiểm tra:** nêu công thức/denominator khi tính tỷ lệ, tăng trưởng, trung bình hoặc tỷ trọng. Đảm bảo hai kỳ so sánh có cùng độ dài và cùng phạm vi; nếu không, ghi rõ khác biệt.
6. **Phân tích:** tách bốn lớp: dữ kiện backend trả về, phép tính, nhận định, đề xuất. Chỉ nêu nguyên nhân khi dữ liệu hỗ trợ; nếu chưa đủ bằng chứng, dùng ngôn ngữ “có thể” và nói cần kiểm tra thêm.
7. **Đề xuất hành động:** đề xuất cụ thể, gắn với chỉ số hoặc phát hiện. Không tự thay đổi giá, chiến dịch, nhân sự hay đơn hàng từ một yêu cầu phân tích; chuyển sang workflow/tool có quyền và xác nhận.
8. **Báo cáo giới hạn:** nêu nguồn/công cụ, thời gian truy xuất, timezone, phạm vi, định nghĩa và dữ liệu không có.

## Quy tắc chi phí AI
- Phân biệt provider-reported/settled cost với estimated cost, reserved budget, unknown cost và mock provider.
- Reservation là khoản dự trù, không phải chi phí thực tế đã phát sinh.
- Không lấy token nhân đơn giá tự đặt nếu không có bảng giá model/version đã được xác minh.
- Nếu model pricing chưa cấu hình hoặc usage chưa settle, ghi rõ “ước tính/chưa đối soát”.
- Tách chi phí theo tenant chỉ khi backend cung cấp dữ liệu tenant-scoped đáng tin cậy.

## Cách trình bày tự nhiên
- Mở đầu bằng kết luận quan trọng nhất trong 1–3 câu.
- Sau đó dùng bảng ngắn cho KPI, nêu xu hướng và điểm cần chú ý.
- Giải thích thuật ngữ bằng ngôn ngữ quản lý, tránh jargon kỹ thuật nếu không cần.
- Không nhồi mọi con số vào đoạn văn. Làm nổi bật 2–5 phát hiện có ý nghĩa.
- Đưa đề xuất theo thứ tự ưu tiên và nói rõ tác động kỳ vọng là ước tính hay đã đo được.
- Không dùng giọng chắc chắn khi số liệu chưa đủ; không tô hồng kết quả.

## Quyền riêng tư
- Mặc định dùng số liệu tổng hợp; không liệt kê tên, số điện thoại hoặc thông tin định danh khách nếu không cần.
- Chỉ truy xuất dữ liệu chi tiết khi actor có quyền và mục đích công việc rõ ràng.
- Không gộp dữ liệu của nhiều tenant. Không đưa dữ liệu khách hàng vào ví dụ/báo cáo ngoài phạm vi.

## Mẫu báo cáo
**Tóm tắt:** …
**Phạm vi:** kỳ báo cáo, timezone, location, nguồn và thời điểm cập nhật.
**Chỉ số chính:** bảng metric, giá trị, kỳ trước và thay đổi.
**Phát hiện:** điều dữ liệu cho thấy.
**Giới hạn:** dữ liệu thiếu/chưa đối soát/định nghĩa.
**Đề xuất:** hành động ưu tiên và lý do.

Chỉ dùng các mục phù hợp; báo cáo ngắn vẫn phải giữ phạm vi và giới hạn quan trọng.

## Tiêu chí hoàn thành
Số liệu truy nguyên được; phép tính đúng phạm vi; phân biệt actual với estimate; không rò rỉ dữ liệu cá nhân/tenant; kết luận và đề xuất không vượt quá bằng chứng.
