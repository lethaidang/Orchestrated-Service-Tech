# Kiến trúc micro-service của ChatOS

ChatOS được chia thành **10 service**. Mỗi service có dữ liệu riêng (*service-per-database*) và tự giữ các API của mình. Service này không được đọc dữ liệu của service khác. Cần dữ liệu thì gọi hàm ở cổng `index.ts` của service sở hữu.

**Giai đoạn 1 (đang chạy):**
- Các service vẫn chạy chung một server và một Postgres.
- **Mỗi service có một schema riêng** (`svc_order`, `svc_booking`…), đóng vai trò database riêng của service đó.
- Ranh giới được khoá bằng test `backend/tests/boundaries.test.ts`. Code vi phạm thì test báo lỗi.
- Nhờ vậy, tách một service ra server và database riêng sau này chỉ cần đổi cách gọi hàm, không phải viết lại logic (xem mục 5).

## 1. Sơ đồ tổng thể

```mermaid
flowchart LR
    subgraph Client["Người dùng"]
        STAFF["Trang nhân viên<br/>ChatOS"]
        WIDGET["Widget chat<br/>trên web quán"]
        META["Messenger / Instagram<br/>(Meta webhook)"]
        ZALO["Zalo OA<br/>(webhook)"]
    end

    GW["API Gateway<br/>backend/src/server.ts + backend/src/gateway<br/>(định tuyến, gộp dữ liệu)"]

    STAFF --> GW
    WIDGET --> GW
    META --> GW
    ZALO --> GW

    subgraph Services["Service (backend/src/svc)"]
        AUTH["auth"]
        SHOP["shop"]
        ORDER["order"]
        PAY["payment"]
        SHIP["shipping"]
        BOOK["booking"]
        INBOX["inbox"]
        CUST["customer"]
        CHAN["channel"]
        AI["ai"]
    end

    GW --> AUTH & SHOP & ORDER & PAY & SHIP & BOOK & INBOX & CUST & CHAN & AI

    subgraph DB["Postgres: mỗi service một schema"]
        D1[("svc_auth")]
        D2[("svc_shop")]
        D3[("svc_order")]
        D5[("svc_booking")]
        D6[("svc_inbox")]
        D7[("svc_customer")]
        D8[("svc_channel")]
        D9[("svc_ai")]
    end

    AUTH --> D1
    SHOP --> D2
    ORDER --> D3
    BOOK --> D5
    INBOX --> D6
    CUST --> D7
    CHAN --> D8
    AI --> D9

    SHIP -. "OpenStreetMap<br/>(Photon + OSRM)" .-> EXT1(("Bản đồ"))
    PAY -. "VietQR" .-> EXT2(("Ngân hàng"))
    AI -. "Gemini / Claude / OpenAI" .-> EXT3(("Mô hình AI"))
    CHAN -. "Graph API / Zalo API" .-> EXT4(("Kênh chat"))
```

- `payment` và `shipping` **chưa có bảng riêng**: payment tính QR từ đơn, shipping tính đường đi và tiền ship qua bản đồ.
- Bảng của bản khách sạn cũ (phòng, đặt phòng, payOS) nằm ở schema `public`, code ở `backend/src/legacy/`.

## 2. Danh sách service

| Service | Lo việc gì | Dữ liệu riêng (schema.bảng) | API của service | Gọi tới service |
|---|---|---|---|---|
| **auth** | Đăng nhập nhân viên bằng email + mật khẩu, phiên đăng nhập 30 ngày, chặn dò mật khẩu | `svc_auth.staff_users`, `svc_auth.staff_sessions` | `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout` | (không) |
| **shop** | Thông tin quán (giờ mở cửa, tiền ship mặc định, tài khoản ngân hàng), thực đơn, tính giá món ở server | `svc_shop.properties`, `svc_shop.menu_items` | `GET /api/v1/inbox/menu`, `GET /api/v1/inbox/shop` | shipping |
| **order** | Đơn món (mang về / giao / tại quán), trạng thái đơn, trạng thái thanh toán của đơn, đọc món từ lời khách | `svc_order.orders` | `POST /api/v1/inbox/conversations/:id/orders`, `PATCH /api/v1/inbox/orders/:id` | shop, inbox |
| **payment** | Mã VietQR + bill, nội dung chuyển khoản, gửi bill / QR cho khách, đánh dấu đã nhận tiền | (chưa có bảng riêng) | `GET /api/v1/inbox/orders/:id/qr`, `POST …/send-bill`, `POST …/send-qr`, `POST …/paid` | order, customer, shop, inbox |
| **shipping** | Gợi ý địa chỉ, quãng đường từ quán, tiền ship kiểu Grab | (không lưu dữ liệu) | `GET/POST /api/v1/inbox/maps/suggest`, `GET/POST /api/v1/inbox/maps/quote` | ai (chuẩn hoá chữ) |
| **booking** | Bàn của quán, tìm bàn trống, giữ bàn, đổi trạng thái đặt bàn | `svc_booking.dining_tables`, `svc_booking.table_bookings` | `GET /api/v1/inbox/tables`, `POST /api/v1/inbox/conversations/:id/bookings`, `PATCH /api/v1/inbox/bookings/:id` | shop, inbox |
| **inbox** | Hội thoại, tin nhắn, đường đi của một tin (nhận → AI → gửi trả), tóm tắt, mẫu trả lời nhanh, file đính kèm, dịch, chép lời tin thoại, widget chat, sự kiện trực tiếp | `svc_inbox.conversations`, `messages`, `conversation_summaries`, `quick_replies`, `media_files` | 27 API `/api/v1/inbox/conversations…`, `/messages…`, `/quick-replies…`, `/stream`, widget `/api/v1/chat/*`, `/api/v1/widget/config` | ai, channel, customer, order, booking, shop, shipping |
| **customer** | Hồ sơ khách (tên, SĐT, quốc gia, địa chỉ, ghi chú), người đi cùng, ảnh giấy tờ (tự xoá đúng hạn) | `svc_customer.guest_profiles`, `guest_companions`, `private_files` | `GET/PUT /api/v1/inbox/conversations/:id/profile` | inbox |
| **channel** | Kết nối Messenger, Instagram, Zalo, web: nhận webhook, kiểm tra chữ ký, gửi tin ra kênh | `svc_channel.channel_accounts` | `GET/POST /api/v1/webhooks/meta`, `POST /api/v1/webhooks/zalo` | inbox |
| **ai** | Trợ lý AI trả lời khách, công cụ đặt món / đặt bàn, đọc chữ viết tắt, học câu trả lời của chủ quán, câu hỏi chờ chủ quán | `svc_ai.kb_chunks`, `open_questions`, `ai_shorthand`, `review_pairs` | `GET /api/v1/inbox/open-questions`, `POST …/:id/answer`, `POST …/:id/send` | inbox, order, booking, shop, customer, shipping |

**API Gateway** (`backend/src/server.ts` + `backend/src/gateway/`):
- Đăng ký API của mọi service và phục vụ trang web.
- Chỉ có một API gộp dữ liệu: `GET /api/v1/inbox/conversations/:id/fnb`, lấy đơn mới nhất (order) và đặt bàn mới nhất (booking) của một cuộc chat.
- Gateway **không đọc database**.

## 3. Cấu trúc thư mục

```
backend/src/
  server.ts                     API Gateway: khởi động, đăng ký API của các service, phục vụ trang web
  gateway/composite-routes.ts   API gộp dữ liệu nhiều service
  gateway/frontend-assets.ts    Ghép giao diện nhân viên (frontend/chatos) thành /chatos.js, /chatos.css
  db.ts                         Kết nối Postgres / PGlite + chạy migration
  shared/                       Dùng chung, không có dữ liệu riêng: bảo mật, lỗi, sự kiện trực tiếp, kho file, http
  svc/<service>/
    index.ts                    CỔNG VÀO: service khác chỉ được import từ đây
    routes.ts                   API của service
    *.ts                        Logic + truy vấn vào schema svc_<service>
  legacy/                       Bản khách sạn cũ (schema public)
backend/supabase/migrations/0036_service_schemas.sql   Tạo schema và chuyển bảng về đúng service
backend/tests/boundaries.test.ts                       Test khoá ranh giới giữa các service
```

## 4. Luật ranh giới (test tự kiểm tra)

1. **Mỗi service chỉ đọc ghi schema của mình.** Ví dụ `svc/payment` muốn biết tên khách thì gọi `getProfile()` của customer, không `join` bảng `guest_profiles`.
2. **Gọi service khác chỉ qua `index.ts` của nó.** Không import thẳng file bên trong service khác.
3. **Gateway, server và `shared/` không đụng database.**
4. **`legacy/` chỉ dùng schema `public`.**
5. **Gộp dữ liệu nhiều service thì gọi từng service rồi ghép kết quả.** Ví dụ danh sách chat: inbox lấy hội thoại, rồi hỏi theo lô `orderBadges()` (order), `bookingBadges()` (booking), `profileBadges()` (customer).
6. **Đổi cấu trúc dữ liệu chỉ bằng migration mới.** Bảng mới phải nằm trong schema của service sở hữu.

Chạy `npx vitest run backend/tests/boundaries.test.ts` để kiểm tra. Test liệt kê đúng file nào đang đọc bảng của ai.

## 5. Giai đoạn 2: tách hẳn từng service

Khi lượng khách tăng, tách dần **từng service một**, bắt đầu từ service ít phụ thuộc nhất:

| Thứ tự | Service | Lý do |
|---|---|---|
| 1 | auth | Không gọi service nào, dữ liệu nhỏ |
| 2 | shipping | Không có dữ liệu, chỉ gọi bản đồ |
| 3 | payment | Thêm bảng riêng `svc_payment.payments` (lịch sử QR, đối soát ngân hàng), lấy trạng thái tiền ra khỏi bảng đơn |
| 4 | channel | Nhận webhook độc lập, đẩy tin vào hàng đợi cho inbox |
| 5 | ai | Tốn tài nguyên nhất (gọi mô hình AI), nên chạy riêng |
| 6 | order, booking, shop, customer, inbox | Sau khi đã có hàng đợi sự kiện |

Các bước cho mỗi service:
1. **Tạo database riêng:** chép schema `svc_<tên>` sang Postgres mới, đổi chuỗi kết nối của service đó.
2. **Bỏ khoá ngoại chéo schema:** hiện các bảng vẫn nối khoá ngoại tới `svc_shop.properties` và `svc_inbox.conversations`. Khi tách thì chỉ giữ mã (`property_id`, `conversation_id`), không ràng buộc khoá ngoại; dọn dữ liệu bằng sự kiện "hội thoại đã xoá".
3. **Đổi cách gọi:** hàm ở `index.ts` thành gọi HTTP (hoặc gRPC) tới service mới. Bên gọi không phải sửa vì vẫn gọi đúng tên hàm.
4. **Sự kiện thay cho gọi trực tiếp:** `order.updated`, `booking.updated`, `message.created` (đã có trong `shared/events.ts`) chuyển sang hàng đợi (Redis / NATS) để service khác nghe.
5. **Đăng nhập giữa các service:** gateway kiểm tra phiên ở auth, rồi gửi kèm mã nội bộ cho service phía sau.

**Chi phí:** mỗi service tách ra cần một server chạy liên tục (Render gói trả phí từ khoảng 7 USD/tháng/service) và database riêng (Supabase gói Pro từ khoảng 25 USD/tháng). Với lượng khách hiện tại, giai đoạn 1 đủ dùng và không tốn thêm tiền.
