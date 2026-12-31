# agente — AI trả lời khách của ChatOS đã học được gì

Tài liệu cho chủ quán: AI (trợ lý trả lời khách trên web, Messenger, Instagram, Zalo) biết gì, làm được gì, không được làm gì, và học thêm từ đâu.
Cập nhật: 26/12/2026.

## 1. AI lấy kiến thức từ đâu

| Nguồn | Nội dung | Sửa ở đâu |
|---|---|---|
| `docs/AI-HOC.md` | Quy tắc, giọng văn, cách xưng hô, mẫu câu, viết tắt, quy tắc F&B | Sửa file, lưu lại là AI dùng ngay |
| Thực đơn (database) | Tên món, giá, mô tả. AI nhận **nguyên văn** mỗi lần trả lời | Trang quản lý thực đơn |
| Thông tin quán (database) | Tên, địa chỉ, giờ mở cửa, link bản đồ, phí ship | Trang quản lý doanh nghiệp |
| Câu nhân viên đã trả lời | Câu hỏi AI chưa biết → nhân viên trả lời → AI nhớ, lần sau tự trả lời | Tự động (bảng `kb_chunks`) |
| Viết tắt mới | Khách dùng chữ tắt mới mà AI hiểu chắc nghĩa → AI tự lưu | Tự động |

## 2. AI làm được gì

- **Trả lời câu hỏi về quán:** giờ mở cửa, "giờ này còn mở không" (AI biết giờ hiện tại), địa chỉ + link bản đồ, phí ship tới một địa chỉ cụ thể.
- **Thực đơn:** gửi thực đơn khi khách xin, báo giá từng món, gợi ý tối đa 2–3 món có trong thực đơn.
- **Đặt món:** món + số lượng → mang về hay giao → (giao: địa chỉ) → họ tên → SĐT → đọc lại đơn (mang về: kèm **đúng tổng tiền**) → chỉ tạo đơn khi khách xác nhận.
- **Đặt bàn:** ngày + giờ + số người → kiểm tra bàn trống → họ tên → SĐT → đọc lại → giữ bàn khi khách xác nhận.
- **Hỏi đơn / bàn của mình:** tra đúng trạng thái đơn, không đoán.
- **Hiểu khách viết nhanh:** viết tắt, không dấu, gõ sai ("cf sua da bn z", "phowr bof", "ship qua q7 dc hok", "20k").
- **Đọc tên + SĐT** khách gõ liền một dòng ("thái đăng 0932915390").
- **Xưng hô:** tên rõ nam → "anh", rõ nữ → "chị", không rõ → "mình"; khách tự xưng thì theo khách.
- **Nhiều ngôn ngữ:** khách nhắn tiếng Anh / Hàn / Trung / Nhật → trả lời đúng tiếng đó.

## 3. AI không được làm (quy tắc chủ quán)

- **Không bịa:** không tự thêm thành phần, giá, khuyến mãi, thời gian làm món / giao hàng. Không có trong thực đơn hay thông tin quán → "em hỏi lại quán / bếp" và báo nhân viên.
- **Không tự khen món:** không "ngon", "đậm đà", "rất được yêu thích", "bán chạy", "hợp cho các bé". Có bước lọc trong code tự bỏ các cụm này trước khi gửi khách.
- **Chay, dị ứng, cay, hành…:** chỉ nói đúng mô tả món. Tên món có ghi thì nói ngay ("cà phê sữa đá có sữa"); không ghi thì hỏi bếp, không bao giờ nói "không có".
- **Không giảm giá.** Thanh toán chỉ có VietQR do **nhân viên** gửi; tiền mặt, quẹt thẻ… thì hỏi lại quán.
- **Chỉ nói chuyện quán và F&B:** thời tiết, chuyện cười, bài tập, code, bóng đá, giá vàng, quán khác… → từ chối lịch sự một câu, mời khách hỏi về quán.
- **Không tự huỷ / đổi đơn, không nhận tiệc lớn (từ 15 người), không xử lý khiếu nại một mình** → báo nhân viên.
- **Không tự lên đơn / giữ bàn từ panel "Tích hợp ChatOS":** AI tự điền sẵn khi khách nhắn xong, nhân viên kiểm tra rồi mới bấm. Không đè phần nhân viên đã sửa.
- **Nhân viên đã nhắn tay** trong một cuộc chat thì AI dừng ở cuộc đó, đến khi bấm "AI trả lời tiếp".

## 4. Giọng trả lời

- Câu đầu trả lời thẳng điều khách hỏi; tối đa khoảng 3 câu ngắn (~45 chữ), trừ khi gửi thực đơn hoặc đọc lại đơn.
- Lịch sự kiểu nhân viên trẻ nhắn Messenger: "Dạ … ạ / nha", không "Tôi", không "bạn", không câu máy móc ("Rất vui được hỗ trợ", "Dưới đây là").
- Không thành ngữ, không câu đệm ("ghé lúc nào em cũng vui"), tối đa một câu hỏi mỗi lần.

## 5. Đợt học 26/12/2026 (8 vòng, tới 99 câu khách mỗi vòng)

| Lỗi tìm thấy | Đã sửa |
|---|---|
| Tự thêm thành phần ("rắc đậu phộng" với khách dị ứng, "sữa đặc", "thịt ba chỉ") | AI nhận thực đơn + mô tả nguyên văn; quy tắc chỉ dùng đúng chữ trong mô tả |
| Tự khen "khách hay gọi", "rất được yêu thích", "hợp cho các bé" | Bỏ mẫu sai trong AI-HOC.md + bộ lọc trong code |
| Câu lạc đề "vạn sự khởi đầu nan" | Cấm thành ngữ; "thôi để sau" chỉ đáp một câu ngắn |
| Ăn chay: tự kết luận "không có món chay" | Hỏi lại bếp |
| Đọc lại đơn mang về thiếu tổng tiền | Phải đọc đúng tổng mới được chốt |
| Gemini chậm bị ngắt → câu soạn sẵn sai | Chuyển ngay sang mẫu dự phòng; câu soạn sẵn nhận ra câu hỏi không có dấu "?" |

Vòng đầu 52/58 câu đạt; vòng cuối các câu đều đúng thực đơn và đúng quy tắc.

## 6. Muốn AI biết thêm

- Thông tin quán (wifi, chỗ gửi xe, món chay…): ghi vào mục **"Thông tin thêm về quán"** hoặc **"Câu hỏi thường gặp"** trong `docs/AI-HOC.md`.
- Thành phần món: ghi đủ vào **mô tả món** trong thực đơn (AI chỉ biết đúng chữ trong mô tả).
- Câu khách hỏi mà AI chưa biết: nhân viên trả lời một lần trong hộp thư, AI tự nhớ cho lần sau.
