# CLAUDE.md

Bộ nguyên tắc giúp giảm các lỗi thường gặp khi AI viết code (dựa trên andrej-karpathy-skills, giấy phép MIT). Dùng kèm với các quy tắc riêng của dự án ở cuối file.

**Đánh đổi:** Các nguyên tắc này ưu tiên cẩn thận hơn nhanh. Việc nhỏ, đơn giản thì tự cân nhắc.

## 1. Suy nghĩ trước khi code

**Không tự đoán. Không giấu chỗ chưa hiểu. Nói rõ các lựa chọn.**

Trước khi làm:
- Nói rõ các giả định của mình. Nếu không chắc thì hỏi.
- Nếu yêu cầu có nhiều cách hiểu, nêu ra các cách hiểu đó — đừng tự chọn một cách mà không nói.
- Nếu có cách làm đơn giản hơn thì nói ra. Thấy không hợp lý thì góp ý lại.
- Nếu có chỗ chưa rõ thì dừng lại, nói rõ chỗ nào chưa hiểu và hỏi.

## 2. Đơn giản trước tiên

**Viết ít code nhất mà vẫn giải quyết được vấn đề. Không làm thừa "phòng khi cần".**

- Không thêm tính năng ngoài những gì được yêu cầu.
- Không tạo lớp trừu tượng cho đoạn code chỉ dùng một lần.
- Không thêm "tuỳ biến" hay "cấu hình" khi không ai yêu cầu.
- Không xử lý lỗi cho những tình huống không thể xảy ra.
- Nếu viết 200 dòng mà 50 dòng là đủ thì viết lại.

Tự hỏi: "Một kỹ sư giàu kinh nghiệm có thấy chỗ này phức tạp quá không?" Nếu có thì làm gọn lại.

## 3. Sửa đúng chỗ cần sửa

**Chỉ động vào những gì bắt buộc. Chỉ dọn phần mình làm bừa.**

Khi sửa code có sẵn:
- Không tiện tay "cải thiện" code, chú thích hay định dạng bên cạnh.
- Không viết lại những gì đang chạy tốt.
- Theo đúng phong cách code hiện có, kể cả khi mình muốn viết khác.
- Thấy code thừa không liên quan thì nhắc — đừng tự xoá.

Khi thay đổi của mình để lại phần thừa:
- Xoá import/biến/hàm mà CHÍNH thay đổi của mình làm cho không còn dùng.
- Không xoá code thừa có từ trước, trừ khi được yêu cầu.

Cách kiểm tra: mỗi dòng thay đổi đều phải bắt nguồn trực tiếp từ yêu cầu của người dùng.

## 4. Làm theo mục tiêu kiểm chứng được

**Đặt tiêu chí "xong" rõ ràng. Lặp lại cho đến khi kiểm chứng được.**

Biến yêu cầu thành mục tiêu kiểm chứng được:
- "Thêm kiểm tra dữ liệu" → "Viết test cho dữ liệu sai, rồi làm cho test qua"
- "Sửa lỗi" → "Viết test tái hiện lỗi, rồi làm cho test qua"
- "Viết lại X" → "Đảm bảo test qua cả trước và sau khi sửa"

Với việc nhiều bước, nêu kế hoạch ngắn:
```
1. [Bước] → kiểm tra: [cách kiểm tra]
2. [Bước] → kiểm tra: [cách kiểm tra]
3. [Bước] → kiểm tra: [cách kiểm tra]
```

Tiêu chí rõ ràng giúp tự làm tới nơi tới chốn. Tiêu chí mơ hồ ("làm cho nó chạy") thì phải hỏi lại liên tục.

---

## Quy tắc riêng của dự án (OSTAI / ChatOS)

- Trả lời chủ dự án bằng tiếng Việt.
- Công nghệ: Fastify + PGlite, TypeScript. Chạy thử: `npm run dev` (http://localhost:3000, header nhân viên `x-staff-token: demo-staff`).
- Mọi thay đổi đều phải kiểm tra: `npx tsc --noEmit -p .` và `npx vitest run` phải qua hết; sửa giao diện thì chụp màn hình thật để xem.
- Quy tắc của chủ nhà cho AI và panel "Tích hợp ChatOS":
  - Thông tin khách TỰ NÓI (họ tên, SĐT, quốc gia, địa chỉ): AI lưu thẳng vào hồ sơ và panel hiện ngay (chủ dự án đổi quy tắc ngày 28/12/2026); AI không ghi đè ô lễ tân đã gõ. Lên món không dính tới địa chỉ / giao hàng (tab Món không có địa chỉ, không có nút chuyển tab qua lại); đơn giao tận nơi khách thanh toán xong thì panel tự chuyển địa chỉ khách sang tab Giao hàng, tự chọn vị trí khớp nhất (ưu tiên đúng số nhà) và gắn vào đơn (không khớp thì để trống cho lễ tân sửa); tab Giao hàng luôn có bản đồ và ô địa chỉ để lễ tân sửa, kể cả trước khi có đơn — chủ dự án chọn ngày 30/12/2026. Giỏ món, cách nhận, vị trí + km + phí ship ở tab Giao hàng (khi khách muốn giao tận nơi), bản nháp đặt bàn: AI tự điền khi khách nhắn xong (chủ dự án đổi quy tắc ngày 31/12/2026), nút "✦ Tích hợp" để đọc lại ngay; không đè phần lễ tân đã sửa, không tự lên đơn / giữ bàn từ panel. Bấm "✦ Tích hợp" lần sau thì khách đổi chỗ nào đổi theo chỗ đó: giỏ món, cách nhận, giờ, bản nháp đặt bàn, và cả đơn chưa trả tiền / bàn đang giữ; khách và lễ tân cùng đổi một ô thì theo ý mới nhất của khách (số phần, cách nhận, giờ, số người; tên, SĐT, địa chỉ khách nói lại SAU khi lễ tân gõ), ghi chú lễ tân thì giữ và nối thêm. Tự chạy thì chỉ báo, không sửa đơn / bàn; riêng khi khách đã đồng ý chốt (quán đọc lại / hỏi chốt rồi khách "ok", hoặc khách tự nói "chốt") thì AI tự làm y như bấm "✦ Tích hợp", còn bấm lên đơn / giữ bàn trên panel vẫn là nhân viên. Đơn đã trả tiền hoặc khách báo đã chuyển khoản thì không sửa, chỉ báo lễ tân — chủ dự án chọn ngày 01/01/2027.
  - Công tắc trong Cài đặt quán → Luật cho AI: "Nhân viên tự bấm ✦ Tích hợp" (`ai_rules.manual_integrate`, mặc định bật). Bật: như các quy tắc ở đây, nhân viên lên đơn giao, gửi QR, bấm "Đã thu tiền". Tắt: AI tự làm hết (`backend/src/svc/inbox/autopilot.ts`): lưu thông tin khách; khách chốt thì lên đơn (đơn giao tự tìm địa chỉ, tính phí ship), giữ bàn, gửi bill QR; khách đổi ý khi chưa trả tiền thì sửa và gửi lại bill; khách nói đã chuyển khoản thì tự đánh dấu đã thu và nhắc lễ tân đối chiếu ngân hàng. Không tự làm: huỷ đơn, đơn từ 15 phần, tiệc từ 15 người, chưa tính được phí ship, khách nói số tiền khác bill, và không tự đặt tài xế của hãng (mất tiền thật) — chủ dự án chọn ngày 01/01/2027.
  - Khách nói "đã chuyển khoản" thì AI chỉ ghi mốc và báo lễ tân kiểm tra; chỉ lễ tân bấm "Đã thu tiền". Đơn giao hàng vừa thu tiền thì tự gắn shipper quen đang ít đơn nhất (nếu quán đã lưu danh sách).
  - Tổng bill đơn giao tận nơi = tiền món + phí ship, thu chung một QR (món 60k + ship 20k = 80k); tài xế thu hộ cũng thu cả hai. Phí ship lấy theo vị trí địa chỉ khách lúc tạo QR, chưa có vị trí thì tạm tính và bill nhắc kiểm tra. Khách đã trả tiền thì không đổi số đã trả — chủ dự án chọn ngày 01/01/2027.
  - QR đặt cọc cần đủ họ tên, số điện thoại, quốc gia và ngày nhận phòng (ảnh giấy tờ không bắt buộc), và do lễ tân tự bấm gửi.
  - Không giảm giá, không bịa thông tin — thiếu dữ liệu thì nói sẽ kiểm tra lại với chủ nhà.
  - Trả lời đúng câu khách hỏi trước; chỉ hỏi tên/SĐT/quốc tịch khi khách đã đặt phòng. Với dịch vụ (vd. đưa đón sân bay): báo giá, chờ khách đồng ý, rồi mới hỏi chi tiết.
