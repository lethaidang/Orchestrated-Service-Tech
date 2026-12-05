# Mẫu bản thỏa thuận lưu trú & kịch bản AI — ChatOST

> **⚠️ BẢN NHÁP — KHÔNG GỬI CHO KHÁCH.** Chủ cơ sở sẽ cung cấp mẫu thỏa thuận đã được rà soát pháp lý.
> Khi có, đặt file vào `templates/agreement-legal.html` (dùng cùng tên placeholder ở mục 3); hệ thống chỉ gửi mẫu đó.
> Trước khi có mẫu pháp lý, chức năng thỏa thuận tạm tắt và AI chuyển thẳng sang gửi QR đặt cọc.

> Ghi chú cho chủ cơ sở: đây là **mẫu tham khảo** cho homestay / khách sạn nhỏ, không phải tư vấn pháp lý.
> Hãy rà soát và điều chỉnh (đặc biệt mục giá, cọc, huỷ phòng, nội quy) cho đúng thực tế cơ sở của bạn.
> Các mức huỷ phòng bên dưới là **mặc định** và có thể thay đổi theo từng cơ sở.
> Không có điều khoản giảm giá / khuyến mãi (chủ cơ sở chưa áp dụng).

---

## 1. Mẫu bản thỏa thuận (Việt – Anh)

Placeholder dùng cú pháp `{{ten}}`. Mọi giá trị phải được escape HTML khi hiển thị.

### BẢN THỎA THUẬN LƯU TRÚ · STAY AGREEMENT

**Mã đặt phòng / Booking code:** {{booking_code}} · **Ngày lập / Issued:** {{created_at}}

#### 1. Các bên & thông tin đặt phòng · Parties & booking details

**VI.** Bên cung cấp dịch vụ lưu trú: **{{property_name}}**, địa chỉ {{property_address}} ("Cơ sở").
Khách lưu trú: **{{guest_full_name}}**, điện thoại {{guest_phone}}, quốc tịch {{guest_country}}, giấy tờ tùy thân: {{id_type_label}} ("Khách").
Phòng: **{{room_name}}** · Nhận phòng: **{{check_in_date}}** từ {{check_in_time}} · Trả phòng: **{{check_out_date}}** trước {{check_out_time}} · {{nights}} đêm · {{adults}} người lớn, {{children}} trẻ em.

**EN.** Accommodation provider: **{{property_name}}**, {{property_address}} (the "Property").
Guest: **{{guest_full_name}}**, phone {{guest_phone}}, nationality {{guest_country}}, ID document: {{id_type_label}} (the "Guest").
Room: **{{room_name}}** · Check-in: **{{check_in_date}}** from {{check_in_time}} · Check-out: **{{check_out_date}}** by {{check_out_time}} · {{nights}} night(s) · {{adults}} adult(s), {{children}} child(ren).

#### 2. Giá, tiền cọc & thanh toán · Price, deposit & payment

**VI.** Tổng tiền phòng: **{{total_amount}}**. Khách đặt cọc **{{deposit_pct}}% = {{deposit_amount}}** bằng chuyển khoản qua mã QR ngân hàng do Cơ sở gửi; đặt phòng được giữ khi Cơ sở nhận đủ tiền cọc. Số còn lại **{{balance_amount}}** thanh toán khi nhận phòng. Giá đã bao gồm thuế, phí theo báo giá; chi phí dịch vụ phát sinh (nếu có) thanh toán riêng.

**EN.** Total room price: **{{total_amount}}**. The Guest pays a deposit of **{{deposit_pct}}% = {{deposit_amount}}** by bank transfer using the QR code sent by the Property; the booking is secured once the full deposit is received. The remaining **{{balance_amount}}** is paid at check-in. Prices include taxes and fees as quoted; any extra services are charged separately.

#### 3. Thủ tục nhận phòng · Check-in requirements

**VI.** Khi nhận phòng, Khách xuất trình bản gốc {{id_type_label}} còn hiệu lực. Cơ sở thực hiện **khai báo tạm trú** cho Khách với cơ quan công an theo quy định pháp luật Việt Nam. Người đi cùng cũng cần xuất trình giấy tờ tùy thân.

**EN.** At check-in the Guest presents the original, valid {{id_type_label}}. The Property registers the Guest's temporary residence with the local police as required by Vietnamese law. Accompanying guests must also present valid ID.

#### 4. Nội quy · House rules

**VI.**
- Giữ yên tĩnh từ 22:00 đến 07:00.
- Không hút thuốc trong phòng và khu vực trong nhà.
- Khách đến thăm cần báo lễ tân; không ở lại qua đêm nếu chưa đăng ký.
- Thú cưng theo chính sách của từng loại phòng; vui lòng báo trước.
- Khách chịu trách nhiệm bồi thường hư hỏng tài sản do mình gây ra, theo giá trị thực tế.
- Không mang chất cấm, vũ khí, vật dễ cháy nổ vào cơ sở.

**EN.**
- Quiet hours 22:00–07:00.
- No smoking in rooms or indoor areas.
- Visitors must be announced at reception; unregistered overnight stays are not allowed.
- Pets follow each room type's policy; please inform us in advance.
- The Guest is responsible for damage they cause, at actual repair/replacement cost.
- Illegal substances, weapons and flammable/explosive items are not allowed.

#### 5. Huỷ phòng & hoàn tiền (mặc định) · Cancellation & refund (default)

**VI.**
- Huỷ **từ 7 ngày trở lên** trước ngày nhận phòng: hoàn **100%** tiền cọc.
- Huỷ **từ 3 đến dưới 7 ngày**: hoàn **50%** tiền cọc.
- Huỷ **dưới 3 ngày**, không đến (no-show) hoặc rời đi sớm: **không hoàn** tiền cọc.
- Tiền hoàn được chuyển về tài khoản Khách đã chuyển cọc trong vòng 7 ngày làm việc.

**EN.**
- Cancel **7 days or more** before check-in: **100%** of the deposit refunded.
- Cancel **3 to less than 7 days** before: **50%** of the deposit refunded.
- Cancel **less than 3 days** before, no-show or early departure: deposit **not refunded**.
- Refunds go back to the paying account within 7 business days.

#### 6. Bảo vệ dữ liệu cá nhân · Personal data notice

**VI.** Ảnh {{id_type_label}} và thông tin cá nhân của Khách chỉ được dùng để làm thủ tục nhận phòng và khai báo tạm trú; được lưu trữ bảo mật, chỉ nhân viên có thẩm quyền được xem, và **tự động xoá sau 30 ngày**. Khách có quyền yêu cầu xem, chỉnh sửa hoặc xoá dữ liệu bằng cách nhắn tin cho Cơ sở. Việc xử lý dữ liệu tuân theo Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân.

**EN.** Photos of the Guest's {{id_type_label}} and personal details are used only for check-in and temporary residence registration; they are stored securely, visible only to authorised staff, and **deleted automatically after 30 days**. The Guest may ask to access, correct or delete their data by messaging the Property. Processing follows Decree 13/2023/ND-CP on personal data protection.

#### 7. Xác nhận · Acceptance

**VI.** Bằng việc nhập đúng họ tên và bấm **"Tôi đã đọc và đồng ý"**, Khách xác nhận thông tin trên là chính xác và đồng ý với các điều khoản của bản thỏa thuận này. Thời điểm đồng ý được Cơ sở ghi nhận.

**EN.** By typing your full name and pressing **"I have read and agree"**, you confirm the details above are correct and accept the terms of this agreement. The time of acceptance is recorded by the Property.

---

## 2. Kịch bản AI hỏi thông tin (mỗi lần một câu, ≤ 2 câu)

| Bước | Tiếng Việt | English |
|---|---|---|
| Họ tên | Dạ để em giữ phòng, anh/chị cho em xin **họ và tên** người nhận phòng ạ? | To hold the room, may I have the **full name** of the guest checking in? |
| Số điện thoại | Anh/chị cho em xin **số điện thoại** để tiện liên hệ khi nhận phòng ạ. | Could you share a **phone number** we can reach you on for check-in? |
| Quốc tịch | Anh/chị mang **quốc tịch** nào ạ? Em hỏi để chuẩn bị đúng giấy tờ khai báo tạm trú. | What is your **nationality**? This helps us prepare the residence registration. |
| Loại giấy tờ | Anh/chị sẽ dùng **căn cước công dân** hay **hộ chiếu** khi nhận phòng ạ? | Will you check in with a **national ID card** or a **passport**? |
| Xin đồng ý gửi ảnh | Để làm thủ tục nhận phòng và khai báo tạm trú, anh/chị vui lòng gửi ảnh giấy tờ ạ; ảnh chỉ dùng cho thủ tục này và tự xoá sau 30 ngày. Anh/chị **đồng ý** chứ ạ? | For check-in and residence registration we need a photo of your ID; it is used only for this and deleted after 30 days. Do you **agree**? |
| Ảnh CCCD | Anh/chị gửi giúp em ảnh **mặt trước** và **mặt sau** căn cước, chụp rõ nét, không lóa ạ. | Please send clear photos of the **front** and **back** of your ID card. |
| Ảnh hộ chiếu | Anh/chị gửi giúp em ảnh **trang thông tin** hộ chiếu (trang có ảnh), chụp rõ nét ạ. | Please send a clear photo of your passport's **information page** (the one with your photo). |
| Gửi thỏa thuận | Em gửi anh/chị **bản thỏa thuận lưu trú**: {{agreement_link}} — anh/chị đọc và bấm "Đồng ý" giúp em ạ. | Here is your **stay agreement**: {{agreement_link}} — please read it and press "Agree". |
| Gửi QR cọc | Em gửi **mã QR đặt cọc {{deposit_amount}}** (nội dung: {{payment_description}}); phòng được giữ ngay khi bên em nhận cọc ạ. | Here is the **deposit QR for {{deposit_amount}}** (reference: {{payment_description}}); your room is secured as soon as we receive it. |
| Khách hỏi giảm giá | Dạ hiện bên em áp dụng **giá cố định** cho mọi đặt phòng, mong anh/chị thông cảm ạ. | Our prices are **fixed** for all bookings at the moment — thank you for understanding. |

---

## 3. Danh sách placeholder

| Placeholder | Ý nghĩa | Định dạng |
|---|---|---|
| `{{property_name}}` | Tên cơ sở | văn bản |
| `{{property_address}}` | Địa chỉ cơ sở | văn bản |
| `{{booking_code}}` | Mã đặt phòng | như hệ thống, ví dụ `HIA-7K2Q9` |
| `{{created_at}}` | Ngày lập thỏa thuận | `dd/mm/yyyy HH:mm` |
| `{{guest_full_name}}` | Họ tên khách | văn bản |
| `{{guest_phone}}` | Số điện thoại | E.164, ví dụ `+84 912 345 678` |
| `{{guest_country}}` | Quốc tịch | tên nước tiếng Việt (EN: tên tiếng Anh) |
| `{{id_type_label}}` | Loại giấy tờ | VI: "căn cước công dân" / "hộ chiếu"; EN: "national ID card" / "passport" |
| `{{room_name}}` | Hạng phòng | văn bản |
| `{{check_in_date}}`, `{{check_out_date}}` | Ngày nhận / trả phòng | `dd/mm/yyyy` |
| `{{check_in_time}}`, `{{check_out_time}}` | Giờ nhận / trả phòng | `HH:mm` |
| `{{nights}}` | Số đêm | số nguyên |
| `{{adults}}`, `{{children}}` | Số người lớn / trẻ em | số nguyên |
| `{{total_amount}}` | Tổng tiền | `1.700.000 ₫` |
| `{{deposit_pct}}` | Tỷ lệ cọc | số, không kèm `%` (mẫu đã có `%`) |
| `{{deposit_amount}}` | Tiền cọc | `510.000 ₫` |
| `{{balance_amount}}` | Số còn lại | `1.190.000 ₫` |
| `{{agreement_link}}` | Link thỏa thuận cho khách | URL đầy đủ `/a/<token>` |
| `{{payment_description}}` | Nội dung chuyển khoản | `HIA7K2Q9 COC` (không dấu) |
