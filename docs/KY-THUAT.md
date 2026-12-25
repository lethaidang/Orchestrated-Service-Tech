# Tài liệu kỹ thuật ChatOS

Gộp từ các tài liệu kỹ thuật cũ. Mỗi phần giữ nguyên nội dung gốc. Mục lục:

1. Kiến trúc service
2. Cơ sở dữ liệu
3. API
4. Vận hành SaaS
5. Đưa lên mạng (Render + Supabase)
6. Giao diện, màu, theme
7. AI đã học gì

---

## Kiến trúc service

<!-- trước đây: docs/KY-THUAT.md -->

ChatOS hiện là **modular monolith + background worker**, không phải 10 microservices độc lập. Các domain `auth`, `tenant`, `platform`, `shop`, `order`, `payment`, `shipping`, `booking`, `inbox`, `customer`, `channel`, `ai` được tách module và schema dữ liệu; API Gateway đăng ký các route trong cùng một tiến trình Fastify. Worker chạy ở tiến trình/service riêng và dùng Postgres để xử lý durable jobs.

**Giai đoạn hiện tại:**
- API Gateway và các domain nghiệp vụ chạy chung một web service; worker deploy độc lập.
- PostgreSQL dùng schema theo domain (`svc_auth`, `svc_inbox`, `svc_tenant`, `svc_platform`…), không phải database riêng cho từng service.
- Một số tích hợp control-plane (auth ↔ tenant, inbox ↔ usage/outbox, tenant ↔ user/shop/channel/billing) vẫn đọc/ghi schema domain khác. Các ngoại lệ này được khai báo trong `backend/tests/boundaries.test.ts`; chưa đủ điều kiện để gọi là độc lập hoàn toàn.
- Ranh giới module/public `index.ts`, schema ownership và test kiến trúc là bước đệm. Muốn tách thành microservices thật phải bổ sung remote service contracts, database ownership, event broker, idempotent consumers, auth nội bộ, retry/timeouts, observability và quy trình migration dữ liệu.
- Chi tiết vận hành SaaS, tenant provisioning, worker, billing limits và các hạng mục chưa xong xem `docs/KY-THUAT.md`.

### 1. Sơ đồ tổng thể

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

    subgraph Services["Domain modules (same Fastify process)"]
        AUTH["auth"]
        TENANT["tenant"]
        PLATFORM["platform"]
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

    GW --> AUTH & TENANT & PLATFORM & SHOP & ORDER & PAY & SHIP & BOOK & INBOX & CUST & CHAN & AI

    subgraph DB["Postgres: mỗi service một schema"]
        D1[("svc_auth")]
        DT[("svc_tenant")]
        DP[("svc_platform")]
        D2[("svc_shop")]
        D3[("svc_order")]
        D5[("svc_booking")]
        D6[("svc_inbox")]
        D7[("svc_customer")]
        D8[("svc_channel")]
        D9[("svc_ai")]
    end

    AUTH --> D1
    TENANT --> DT
    PLATFORM --> DP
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
- Bảng của bản khách sạn cũ (phòng, đặt phòng, payOS) vẫn còn trong database ở schema `public`, nhưng code đã xoá (22/12/2026): không service nào đọc / ghi các bảng này.

### 2. Danh sách service

| Service | Lo việc gì | Dữ liệu riêng (schema.bảng) | API của service | Gọi tới service |
|---|---|---|---|---|
| **auth** | Đăng nhập nhân viên bằng username + mật khẩu, phiên đăng nhập 30 ngày, chặn dò mật khẩu; không có đăng ký công khai | `svc_auth.staff_users`, `svc_auth.staff_sessions` | `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout` | (không) |
| **shop** | Thông tin quán (giờ mở cửa, tiền ship mặc định, tài khoản ngân hàng), thực đơn, tính giá món ở server | `svc_shop.properties`, `svc_shop.menu_items` | `GET /api/v1/inbox/menu`, `GET /api/v1/inbox/shop` | shipping |
| **order** | Đơn món (mang về / giao / tại quán), trạng thái đơn, trạng thái thanh toán của đơn, đọc món từ lời khách | `svc_order.orders` | `POST /api/v1/inbox/conversations/:id/orders`, `PATCH /api/v1/inbox/orders/:id` | shop, inbox |
| **payment** | Mã VietQR + bill, nội dung chuyển khoản, gửi bill / QR cho khách, đánh dấu đã nhận tiền | (chưa có bảng riêng) | `GET /api/v1/inbox/orders/:id/qr`, `POST …/send-bill`, `POST …/send-qr`, `POST …/paid` | order, customer, shop, inbox |
| **shipping** | Gợi ý địa chỉ, quãng đường từ quán, tiền ship kiểu Grab | (không lưu dữ liệu) | `GET/POST /api/v1/inbox/maps/suggest`, `GET/POST /api/v1/inbox/maps/quote` | ai (chuẩn hoá chữ) |
| **booking** | Bàn của quán, tìm bàn trống, giữ bàn, đổi trạng thái đặt bàn | `svc_booking.dining_tables`, `svc_booking.table_bookings` | `GET /api/v1/inbox/tables`, `POST /api/v1/inbox/conversations/:id/bookings`, `PATCH /api/v1/inbox/bookings/:id` | shop, inbox |
| **inbox** | Hội thoại, tin nhắn, đường đi của một tin (nhận → AI → gửi trả), tóm tắt, mẫu trả lời nhanh, file đính kèm, dịch, chép lời tin thoại, widget chat, sự kiện trực tiếp | `svc_inbox.conversations`, `messages`, `conversation_summaries`, `quick_replies`, `media_files` | 27 API `/api/v1/inbox/conversations…`, `/messages…`, `/quick-replies…`, `/stream`, widget `/api/v1/chat/*`, `/api/v1/widget/config` | ai, channel, customer, order, booking, shop, shipping |
| **customer** | Hồ sơ khách (tên, SĐT, quốc gia, địa chỉ, ghi chú), ảnh giấy tờ (tự xoá đúng hạn) | `svc_customer.guest_profiles`, `guest_companions`, `private_files` | `GET/PUT /api/v1/inbox/conversations/:id/profile` | inbox |
| **channel** | Kết nối Messenger, Instagram, Zalo, web: nhận webhook, kiểm tra chữ ký, gửi tin ra kênh | `svc_channel.channel_accounts` | `GET/POST /api/v1/webhooks/meta`, `POST /api/v1/webhooks/zalo` | inbox |
| **ai** | Trợ lý AI trả lời khách, công cụ đặt món / đặt bàn, đọc chữ viết tắt, học câu trả lời của chủ quán, câu hỏi chờ chủ quán | `svc_ai.kb_chunks`, `open_questions`, `ai_shorthand`, `review_pairs` | `GET /api/v1/inbox/open-questions`, `POST …/:id/answer`, `POST …/:id/send` | inbox, order, booking, shop, customer, shipping |
| **tenant** | Organization, branch access, membership, invitation, tenant context, onboarding, usage metering | `svc_tenant.*` | `/api/v1/tenant/*`, `/api/v1/invitations/*` | auth, shop, channel, platform |
| **platform** | Platform admin, plans, subscriptions, invoices, usage, audit, outbox, jobs | `svc_platform.*` | `/api/v1/platform/*` | tenant, auth, inbox |

**API Gateway** (`backend/src/server.ts` + `backend/src/gateway/`):
- Đăng ký API của mọi service và phục vụ trang web.
- Chỉ có một API gộp dữ liệu: `GET /api/v1/inbox/conversations/:id/fnb`, lấy đơn mới nhất (order) và đặt bàn mới nhất (booking) của một cuộc chat.
- Gateway **không đọc database**.

### 3. Cấu trúc thư mục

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
backend/supabase/migrations/0036_service_schemas.sql   Tạo schema và chuyển bảng về đúng service
backend/tests/boundaries.test.ts                       Test khoá ranh giới giữa các service
```

### 4. Luật ranh giới (test tự kiểm tra)

1. **Mỗi service chỉ đọc ghi schema của mình.** Ví dụ `svc/payment` muốn biết tên khách thì gọi `getProfile()` của customer, không `join` bảng `guest_profiles`.
2. **Gọi service khác chỉ qua `index.ts` của nó.** Không import thẳng file bên trong service khác.
3. **Gateway, server và `shared/` không đụng database.**
4. **Gộp dữ liệu nhiều service thì gọi từng service rồi ghép kết quả.** Ví dụ danh sách chat: inbox lấy hội thoại, rồi hỏi theo lô `orderBadges()` (order), `bookingBadges()` (booking), `profileBadges()` (customer).
5. **Đổi cấu trúc dữ liệu chỉ bằng migration mới.** Bảng mới phải nằm trong schema của service sở hữu.

Chạy `npx vitest run backend/tests/boundaries.test.ts` để kiểm tra. Test liệt kê đúng file nào đang đọc bảng của ai.

### 5. Lộ trình tách thành microservices thật

Không tách tất cả cùng lúc khi chưa có nhu cầu tải/đội ngũ vận hành. Đề xuất theo thứ tự:

| Thứ tự | Domain | Điều kiện trước khi tách |
|---|---|---|
| 1 | Channel ingress | Webhook signature, raw payload retention, idempotency và durable queue đã test |
| 2 | AI worker | Quota reservation, cost attribution, timeouts, fallback và prompt/version tracking |
| 3 | Notification | Email/SMS provider, retry, template version, delivery receipts |
| 4 | Billing | Provider checkout/webhook, reconciliation, immutable invoice/payment ledger |
| 5 | Identity/Tenant | Token verification nội bộ, organization context, permission contract và cache invalidation |
| 6 | Commerce/Inbox | Event contract ổn định, outbox consumers idempotent, data export/migration rehearsal |

Mỗi lần tách phải có contract test, versioned API/event schema, database ownership rõ, read/write migration plan, rollback, tracing và dashboards. Không cho service mới truy cập trực tiếp database của service khác.

**Hạ tầng hiện tại chưa có broker phân tán**: bảng outbox + worker là nền tảng nội bộ trong PostgreSQL. Khi cần nhiều consumer/service độc lập, chọn NATS/RabbitMQ/Kafka theo throughput và yêu cầu ordering; không gọi bảng outbox là Kafka/NATS.


Các endpoint vận hành của gateway: `GET /health`, `GET /robots.txt`, `GET /sitemap.xml`. Sitemap chỉ liệt kê đường dẫn gốc của cổng nhân viên; các API và tài nguyên nội bộ được khai báo Disallow trong robots.txt.

---

## Cơ sở dữ liệu

<!-- trước đây: docs/KY-THUAT.md -->

Mẫu chung cho backend. Lấy từ cấu trúc thật sau khi chạy hết 47 migration trong `backend/supabase/migrations/` (đến `0047_expire_legacy_media.sql`, ngày 24/12/2026).

- **Hệ quản trị:** PostgreSQL (Supabase trên web thật; PGlite khi chạy trên máy).
- **Mỗi domain một schema riêng** (migration `0036_service_schemas.sql`, xem [MICROSERVICES.md](#)). Đây là modular monolith, chưa phải database ownership độc lập của từng microservice. Các ranh giới control-plane được kiểm tra bằng test:

| Schema | Service | Bảng |
|---|---|---|
| `svc_auth` | auth | staff_users, staff_sessions |
| `svc_tenant` | tenant | organizations, organization_properties, memberships, membership_properties, invitations |
| `svc_platform` | platform | plans, subscriptions, invoices, usage_events, ai_usage_events, ai_budgets, audit_logs, outbox_events, jobs, realtime_events, rate_limit_buckets |
| `svc_shop` | shop | properties, menu_items |
| `svc_order` | order | orders |
| `svc_booking` | booking | dining_tables, table_bookings |
| `svc_inbox` | inbox | conversations, messages, conversation_summaries, quick_replies, media_files |
| `svc_customer` | customer | guest_profiles, private_files (guest_companions: của bản khách sạn cũ, không còn dùng) |
| `svc_channel` | channel | channel_accounts |
| `svc_ai` | ai | kb_chunks, open_questions, ai_shorthand, review_pairs |
| `public` | bản khách sạn cũ (code đã xoá 22/12/2026) | room_types, rooms, reservations, payments… |

Migration `0046_runtime_reliability.sql` bổ sung:
- `svc_platform.realtime_events`: luồng sự kiện SSE dùng chung giữa API và worker; chỉ đọc theo property hiện tại.
- `svc_platform.rate_limit_buckets`: bộ đếm rate-limit cố định theo cửa sổ, lưu hash subject để không lưu IP/username thô.
- `svc_inbox.media_files.expires_at/revoked_at`: hết hạn/thu hồi link media.
- `svc_channel.channel_accounts.app_id`: định danh ứng dụng Zalo OA dùng khi xác minh webhook.
- `0047_expire_legacy_media.sql`: gán thời hạn 365 ngày cho media cũ chưa có `expires_at`; media mới dùng `MEDIA_URL_TTL_DAYS`.

Sơ đồ bên dưới ghi tên bảng không kèm schema; khoá ngoại chéo schema vẫn giữ ở giai đoạn 1.
- **Đổi cấu trúc:** chỉ bằng migration mới `00NN_ten.sql`, thêm tên vào danh sách trong `backend/src/db.ts`. Không sửa migration đã chạy.
- **Quy ước:** khoá chính `id uuid` (dữ liệu nghiệp vụ) hoặc `id bigint identity` (dữ liệu nhiều dòng như tin nhắn); tiền `bigint` theo đồng; giờ `timestamptz`; các bảng nghiệp vụ F&B có `property_id` (một chi nhánh = một property); dữ liệu control-plane dùng `organization_id` và membership.

Ký hiệu trong sơ đồ: `||--o{` = một – nhiều, `||--o|` = một – không hoặc một. `PK` khoá chính, `FK` khoá ngoại, `UK` duy nhất.

### 1. ERD phần đang dùng (quán ăn)

```mermaid
erDiagram
    organizations ||--o{ organization_properties : contains
    properties ||--o| organization_properties : belongs_to
    organizations ||--o{ memberships : has
    staff_users ||--o{ memberships : joins
    memberships ||--o{ membership_properties : scoped_to
    properties ||--o{ membership_properties : grants
    organizations ||--o{ invitations : invites
    organizations ||--|| subscriptions : subscribes
    plans ||--o{ subscriptions : prices
    organizations ||--o{ usage_events : consumes
    organizations ||--o{ ai_usage_events : meters
    organizations ||--o| ai_budgets : limits
    organizations ||--o{ audit_logs : records
    organizations ||--o{ outbox_events : emits
    organizations ||--o{ jobs : schedules
    properties ||--o{ channel_accounts : "có kênh"
    properties ||--o{ conversations : "có"
    properties ||--o{ menu_items : "thực đơn"
    properties ||--o{ dining_tables : "bàn"
    properties ||--o{ orders : "đơn"
    properties ||--o{ table_bookings : "đặt bàn"
    properties ||--o{ quick_replies : "câu mẫu"
    properties ||--o{ open_questions : ""
    properties ||--o{ kb_chunks : "kiến thức AI"
    properties ||--o{ ai_shorthand : "chữ viết tắt"
    properties ||--o{ media_files : ""
    channel_accounts ||--o{ conversations : "nhận qua"
    conversations ||--o{ messages : "gồm"
    conversations ||--o| guest_profiles : "hồ sơ khách"
    conversations ||--o| conversation_summaries : "tóm tắt AI"
    conversations ||--o{ orders : "lên đơn"
    conversations ||--o{ table_bookings : "giữ bàn"
    conversations ||--o{ open_questions : "AI chưa biết"
    conversations ||--o{ media_files : "ảnh, tệp"
    conversations ||--o{ review_pairs : ""
    messages ||--o{ messages : "trả lời"
    messages ||--o{ kb_chunks : "AI học từ"
    dining_tables ||--o{ table_bookings : "xếp vào"
    staff_users ||--o{ staff_sessions : "phiên đăng nhập"

    organizations {
        uuid id PK
        text name
        text slug UK
        text status
    }
    organization_properties {
        uuid organization_id PK, FK
        uuid property_id PK, FK
        bool is_primary
    }
    memberships {
        uuid id PK
        uuid organization_id FK
        uuid user_id FK
        text role
        text status
    }
    membership_properties {
        uuid membership_id PK, FK
        uuid property_id PK, FK
    }
    invitations {
        uuid id PK
        uuid organization_id FK
        text email
        text role
        text token_hash UK
        timestamptz expires_at
    }
    plans {
        uuid id PK
        text code UK
        bigint price_monthly_vnd
        jsonb limits
    }
    subscriptions {
        uuid id PK
        uuid organization_id FK
        uuid plan_id FK
        text status
        timestamptz trial_ends_at
    }
    usage_events {
        bigint id PK
        uuid organization_id FK
        text metric
        int quantity
        text idempotency_key
    }
    ai_usage_events {
        bigint id PK
        uuid organization_id FK
        uuid property_id FK
        uuid conversation_id
        text operation
        text provider
        text model
        int input_tokens
        int output_tokens
        bigint audio_bytes
        numeric estimated_cost_usd
        text status "reserved, settled, failed, unknown"
        text idempotency_key UK
    }
    ai_budgets {
        uuid organization_id PK, FK
        numeric monthly_limit_usd
        bool hard_limit
        timestamptz updated_at
    }
    audit_logs {
        bigint id PK
        uuid organization_id FK
        text action
        jsonb metadata
    }
    outbox_events {
        bigint id PK
        uuid organization_id FK
        text event_type
        int attempts
        timestamptz dead_at
    }
    jobs {
        bigint id PK
        uuid organization_id FK
        text job_type
        text status
        int attempts
    }
    properties {
        uuid id PK
        text name
        text slug UK
        text address "điểm lấy hàng của shipper"
        uuid public_api_key UK "khoá cho widget"
        time open_time
        time close_time
        bigint delivery_fee
        text bank_bin "VietQR"
        text bank_account
        text bank_account_name
    }
    channel_accounts {
        uuid id PK
        uuid property_id FK
        text channel "messenger, instagram, zalo"
        text external_account_id "page id / OA id"
        text access_token
        text app_secret
        text status "active, disabled"
    }
    conversations {
        uuid id PK
        uuid property_id FK
        uuid channel_account_id FK
        text channel "web, zalo, messenger, instagram..."
        text external_user_id "id khách trên kênh"
        text mode "ai, human"
        text guest_display_name
        text last_message_preview
        timestamptz last_message_at
        int unread_count
        bool is_pinned
        timestamptz needs_staff_at "cờ Cần nhân viên"
        timestamptz ai_resumed_at "bấm AI trả lời tiếp"
    }
    messages {
        bigint id PK
        uuid conversation_id FK
        text role "guest, ai, staff, tool"
        text direction "in, out"
        text content
        jsonb attachments
        text delivery_status "queued, sending, sent, delivered, read, failed, unknown"
        text outbound_idempotency_key UK
        text inbound_idempotency_key UK
        int send_attempts
        timestamptz send_started_at
        bigint reply_to_message_id FK
        timestamptz recalled_at
        timestamptz edited_at
        timestamptz hidden_at
        text reaction "cảm xúc quán thả"
        text guest_reaction "cảm xúc khách thả"
        timestamptz reaction_at
        timestamptz created_at
    }
    guest_profiles {
        uuid conversation_id PK, FK
        uuid property_id FK
        text full_name
        text phone
        char country "ISO 2 chữ"
        text address
        text notes "ghi chú nội bộ"
        jsonb filled_by "ai / staff theo từng trường"
        timestamptz integrated_at "lần đầu bấm Tích hợp"
    }
    conversation_summaries {
        uuid conversation_id PK, FK
        text headline
        text intent
        jsonb details
        text next_action
        text sentiment
    }
    menu_items {
        uuid id PK
        uuid property_id FK
        text category
        text name
        bigint price
        int sort
        bool is_active
    }
    dining_tables {
        uuid id PK
        uuid property_id FK
        text code "mã bàn"
        text area "Trong nhà, Sân vườn..."
        int seats
        bool is_active
    }
    orders {
        uuid id PK
        uuid property_id FK
        uuid conversation_id FK
        text code UK "DON-XXXXXX"
        text fulfillment "takeaway, delivery, dine_in"
        text status "confirmed ... completed, cancelled"
        jsonb items "món, số lượng, giá lúc đặt"
        bigint subtotal
        bigint delivery_fee
        bigint total
        numeric delivery_km
        text guest_name
        text guest_phone
        text address
        text shipper_name
        text payment_status "unpaid, qr_sent, paid"
        timestamptz paid_at
        text source "ai_chat, staff..."
    }
    table_bookings {
        uuid id PK
        uuid property_id FK
        uuid conversation_id FK
        uuid table_id FK
        text code UK "BAN-XXXXXX"
        int party_size
        timestamptz booked_at
        int duration_minutes
        text status "booked, seated, completed, cancelled, no_show"
        text guest_name
        text guest_phone
    }
    quick_replies {
        bigint id PK
        uuid property_id FK
        text title
        text text
    }
    open_questions {
        bigint id PK
        uuid property_id FK
        uuid conversation_id FK
        text question
        text topic
        text status "open, answered"
        text answer
    }
    kb_chunks {
        bigint id PK
        uuid property_id FK
        text source
        text content
        vector embedding
        bigint source_message_id FK
    }
    ai_shorthand {
        bigint id PK
        uuid property_id FK
        text term UK "theo quán"
        text meaning
    }
    media_files {
        text token PK
        uuid property_id FK
        uuid conversation_id FK
        text mime
        bigint byte_size
        bytea data
    }
    staff_users {
        uuid id PK
        text username UK "unique, case-insensitive"
        text email UK
        text password_hash "scrypt"
        text display_name
    }
    staff_sessions {
        text token_hash PK "sha256"
        uuid user_id FK
        timestamptz expires_at
    }
    review_pairs {
        bigint id PK
        uuid conversation_id FK
        text guest_text
        text ai_draft
        text staff_text
    }
```

### 2. Từ điển dữ liệu (bảng đang dùng)

Cột in đậm là bắt buộc (`not null`). Xoá một quán (`properties`) thì mọi dữ liệu của quán bị xoá theo (`on delete cascade`).

#### properties: thông tin quán
| Cột | Kiểu | Ghi chú |
|---|---|---|
| **id** | uuid | Khoá chính |
| **name**, **slug**, **address** | text | `slug` duy nhất; `address` là điểm shipper lấy hàng |
| **public_api_key** | uuid | Duy nhất; widget gửi trong header `x-hostia-key` |
| **open_time**, **close_time** | time | Mặc định 07:00–22:00; đặt bàn / hẹn giờ phải nằm trong khung này |
| **delivery_fee** | bigint | Phí ship mặc định, ≥ 0 |
| bank_bin, bank_account, bank_account_name, bank_name | text | Tài khoản nhận tiền để tạo VietQR |
| **timezone**, **currency** | text | Asia/Ho_Chi_Minh, VND |
| (cột của bản khách sạn) | | `check_in_time, check_out_time, hold_minutes, max_discount_pct, deposit_pct, payos_config, allowed_origins` |

#### channel_accounts: tài khoản kênh (Fanpage, Instagram, Zalo OA)
| Cột | Kiểu | Ghi chú |
|---|---|---|
| **id** | uuid | |
| **property_id** | uuid → properties | |
| **channel** | text | `messenger`, `instagram`, `zalo` |
| **external_account_id** | text | Page id / OA id; webhook tìm tài khoản theo cột này |
| **display_name** | text | |
| access_token, app_secret, verify_token | text | Bí mật của kênh, không trả ra API |
| **status** | text | `active`, `disabled` |

#### conversations: một khách trên một kênh
| Cột | Kiểu | Ghi chú |
|---|---|---|
| **id** | uuid | |
| **property_id** | uuid → properties | |
| channel_account_id | uuid → channel_accounts | Null với chat website |
| **channel** | text | `web, zalo, messenger, instagram, whatsapp, telegram, voice` |
| **external_user_id** | text | Id khách trên kênh |
| **mode** | text | `ai` (AI trả lời) / `human` (nhân viên giữ) |
| guest_display_name, guest_avatar_url | text | |
| last_message_at, last_message_preview | | Sắp xếp và hiện dòng xem trước |
| **unread_count**, last_read_at | | |
| **is_pinned** | boolean | |
| needs_staff_at, needs_staff_reason | | Cờ "Cần nhân viên" |
| ai_resumed_at | timestamptz | Lúc bấm "AI trả lời tiếp"; tin nhân viên trước mốc này không còn chặn AI |
| guest_id, assigned_to | uuid | Bản cũ, không dùng |

#### messages: tin nhắn
| Cột | Kiểu | Ghi chú |
|---|---|---|
| **id** | bigint | Tăng dần; widget lấy tin mới theo `id > after` |
| **conversation_id** | uuid → conversations | |
| **role** | text | `guest`, `ai`, `staff`, `tool` |
| **direction** | text | `in` (khách gửi) / `out` (quán gửi) |
| **content** | text | |
| **attachments** | jsonb | Mảng ảnh / tệp / thẻ thanh toán |
| **delivery_status** | text | `queued, sent, delivered, read, failed` |
| external_message_id, error, sender_name | text | `external_message_id` chống nhận trùng |
| reply_to_message_id | bigint → messages | Trả lời một tin |
| translation_vi, transcript | text | Bản dịch tiếng Việt, chữ từ tin thoại |
| tool_name, tool_payload | | AI gọi công cụ nào, với dữ liệu gì |
| recalled_at, edited_at, hidden_at | timestamptz | Thu hồi / sửa / ẩn phía nhân viên |
| reaction | text | Cảm xúc quán thả cho tin (❤️ 😆 😮 😢 😠 👍), null = chưa thả. Tự gửi sang Messenger / Instagram / Zalo |
| guest_reaction | text | Cảm xúc khách thả (khung chat web, Messenger, Instagram, Zalo), null = chưa thả |
| reaction_at | timestamptz | Lần đổi cảm xúc gần nhất (khung chat web dựa vào để tải lại) |

#### guest_profiles: hồ sơ khách (1–1 với conversation)
| Cột | Kiểu | Ghi chú |
|---|---|---|
| **conversation_id** | uuid → conversations | Khoá chính |
| **property_id** | uuid → properties | |
| full_name, phone, address | text | |
| country | char(2) | ISO-3166, vd. `VN` |
| notes | text | Ghi chú nội bộ (ít cay, dị ứng…) |
| **filled_by** | jsonb | Trường nào do AI hay nhân viên điền |
| integrated_at | timestamptz | Lần đầu bấm "✦ Tích hợp" |
| (cột bản khách sạn) | | `id_type, id_front_file_id, id_back_file_id, id_consent_at, check_in_date, check_out_date, room_type_id, adults` |

#### menu_items: thực đơn
`id` uuid · **property_id** · **category** · **name** · description · **price** bigint · **sort** int · **is_active** boolean.

#### dining_tables: bàn
`id` uuid · **property_id** · **code** · **area** · **seats** int · **is_active**.

#### orders: đơn món
| Cột | Kiểu | Ghi chú |
|---|---|---|
| **id** | uuid | |
| **property_id** | uuid → properties | |
| conversation_id | uuid → conversations | Xoá chat thì đơn giữ lại (set null) |
| **code** | text | `DON-XXXXXX`, khách đọc mã này |
| **fulfillment** | text | `takeaway`, `delivery`, `dine_in` |
| **status** | text | `confirmed, preparing, ready, delivering, completed, cancelled` |
| **items** | jsonb | `[{menu_item_id, name, price, qty, note}]`, chụp giá lúc đặt |
| **subtotal**, **delivery_fee**, **total** | bigint | `total` = tiền món (ship tính riêng) |
| delivery_km | numeric(6,2) | |
| guest_name, guest_phone, address | text | |
| wanted_at | timestamptz | Giờ khách hẹn |
| shipper_name, shipper_phone | text | |
| **payment_status** | text | `unpaid, qr_sent, paid` |
| qr_sent_at, paid_at | timestamptz | |
| notes | text | |
| **source** | text | `ai_chat, ai_voice, staff, web_form` |
| **created_at**, **updated_at** | timestamptz | |

#### table_bookings: đặt bàn
| Cột | Kiểu | Ghi chú |
|---|---|---|
| **id** | uuid | |
| **property_id**, conversation_id | uuid | conversation set null khi xoá chat |
| table_id | uuid → dining_tables | |
| **code** | text | `BAN-XXXXXX` |
| **party_size** | int | 1–50 |
| **booked_at** | timestamptz | |
| **duration_minutes** | int | Thời gian giữ bàn, để tính bàn trùng giờ |
| area, guest_name, guest_phone, notes | text | |
| **status** | text | `booked, seated, completed, cancelled, no_show` |
| **source** | text | Như `orders.source` |

#### staff_users, staff_sessions: đăng nhập nhân viên
| Bảng | Cột | Ghi chú |
|---|---|---|
| staff_users | **id** uuid, **username** (unique, case-insensitive), **email** (duy nhất), **password_hash**, display_name, created_at | Đăng nhập bằng username; username cũ được backfill từ phần trước `@` trong email. Mật khẩu lưu dạng `scrypt$N$salt$hash`, không lưu mật khẩu gốc |
| staff_sessions | **token_hash** (PK), **user_id** → staff_users, created_at, **expires_at** | Chỉ lưu sha256 của mã phiên; hạn 30 ngày; xoá tài khoản thì phiên bị xoá theo |

#### Bảng phụ cho AI và nhân viên
| Bảng | Cột chính | Dùng để |
|---|---|---|
| conversation_summaries | **conversation_id** (PK), headline, intent, details, questions, concerns, next_action, sentiment | Thẻ "AI tóm tắt khách" |
| open_questions | id, conversation_id, question, topic, status (`open`/`answered`), answer | Câu AI chưa biết, chờ chủ quán trả lời |
| kb_chunks | id, source, content, embedding (vector), source_message_id | Kiến thức AI học từ chủ quán / nhân viên |
| ai_shorthand | id, **term** (duy nhất theo quán), meaning, example | Chữ viết tắt AI tự học |
| quick_replies | id, title, text | Mẫu trả lời nhanh |
| review_pairs | guest_text, ai_draft, staff_text, edited | So bản nháp AI với câu nhân viên gửi thật |
| media_files | **token** (PK), conversation_id, mime, byte_size, data (bytea) | Ảnh / tệp trong chat, phục vụ qua `/media/:token` |
| webhook_events | provider + event_id (PK), payload | Chống xử lý trùng webhook |
| hostia_migrations | name, applied_at | Migration đã chạy |

### 3. Bảng của bản khách sạn cũ (còn trong DB, code đã xoá)

```mermaid
erDiagram
    properties ||--o{ room_types : ""
    room_types ||--o{ rooms : ""
    room_types ||--o{ rate_calendar : "giá theo ngày"
    room_types ||--o{ room_type_media : ""
    properties ||--o{ guests : ""
    properties ||--o{ services : ""
    properties ||--o{ property_members : "nhân sự"
    reservations ||--o{ reservation_rooms : ""
    reservations ||--o{ reservation_services : ""
    reservations ||--o{ payments : ""
    reservations ||--o{ agreements : ""
    rooms ||--o{ reservation_rooms : ""
    services ||--o{ reservation_services : ""
    conversations ||--o{ reservations : ""
    conversations ||--o{ private_files : "ảnh giấy tờ"
    conversations ||--o{ guest_companions : ""
```

Giữ để không vỡ dữ liệu cũ. Backend mới không nên ghi vào các bảng này; muốn xoá thì làm migration riêng sau khi chắc không còn dùng.

### 4. Quy tắc cho backend

1. **Luôn lọc theo `property_id`** trong mọi truy vấn của nhân viên, kể cả khi đã có `id`.
2. **Tiền là số nguyên đồng** (`bigint`), không dùng số thực.
3. **Giá món lấy từ `menu_items` trên server** lúc lên đơn rồi chụp vào `orders.items`; không tin giá client gửi.
4. **Không tự đổi trạng thái tiền:** `payment_status = 'paid'` chỉ đặt khi nhân viên bấm "Đã nhận tiền".
5. **Thông tin cá nhân** (`guest_profiles`, `orders.guest_phone`, `messages`) chỉ trả qua API có `x-staff-token`.
6. **Đổi cấu trúc** bằng migration mới, viết kiểu `if not exists` để chạy lại không lỗi.


### 2. Tenant isolation và AI/delivery ledger (migrations 0044–0047)

- PostgreSQL runtime sử dụng role `chatos_app` không có `SUPERUSER`, `CREATEROLE`, `CREATEDB` hoặc `BYPASSRLS`; mỗi query/transaction đặt `SET LOCAL ROLE chatos_app` và truyền `app.property_id`, `app.organization_id`, `app.user_id`, `app.is_platform_admin`, `app.is_system` bằng transaction-local settings.
- RLS được bật và `FORCE` trên các bảng nghiệp vụ F&B, bảng legacy `public`, tenant registry, control-plane, AI usage và budget. Bảng thiếu tenant locator bị fail-closed (system-only); widget chỉ được tra cứu property/organization bằng public key phù hợp.
- `svc_auth.staff_users` cho phép đọc hồ sơ của thành viên trong organization đang chọn; tạo/sửa user chỉ trong system context. `staff_sessions` chỉ được đọc/ghi trong system context. Role ứng dụng chỉ được đọc `public.hostia_migrations`, không được sửa migration registry.
- `svc_platform.ai_usage_events` lưu mỗi operation với provider/model/token/audio/cost estimate/status/idempotency key; `ai_budgets` lưu hạn mức USD tháng và cờ hard limit, chỉ owner/admin được sửa. Catalog `svc_platform.plans` đọc được trong tenant nhưng chỉ system/platform admin được thay đổi.
- `svc_inbox.messages` có khóa idempotency inbound/outbound cùng trạng thái `queued`, `sending`, `sent`, `failed`, `unknown` để hỗ trợ replay/đối soát an toàn.

**Lưu ý:** RLS migrations 0044–0047 chỉ được cưỡng chế trên PostgreSQL. PGlite local không thực thi role `chatos_app`/RLS như Postgres, nên không dùng kết quả local để kết luận cách ly dữ liệu đã đạt. Chạy migration trên PostgreSQL staging thật, xác minh quyền sở hữu bảng, `current_user`, quyền `SET ROLE` và `rolsuper`/`rolbypassrls`; giới hạn nghiêm ngặt `DATABASE_URL` và ưu tiên credential runtime riêng với credential migration.


### 3. Runtime reliability (migration 0046)

- `svc_platform.realtime_events`: event stream có `event_key`, property scope và cursor ID để SSE chia sẻ dữ liệu giữa API/worker replicas; inbound message projection được persist idempotent qua outbox consumer; các event khác là projection best-effort và client phải refetch khi reconnect; cleanup sau 7 ngày.
- `svc_platform.rate_limit_buckets`: fixed-window counters dùng chung, chỉ system context được truy cập; subject được SHA-256 trước khi lưu.
- `svc_inbox.media_files.expires_at/revoked_at`: expiration và thu hồi public bearer URL. Migration `0047_expire_legacy_media.sql` gán hạn 365 ngày từ `created_at` cho các dòng legacy trước đây chưa có `expires_at`; media mới dùng `MEDIA_URL_TTL_DAYS`.
- `svc_channel.channel_accounts.app_id`: binding Zalo OA webhook với App ID đã cấu hình, kết hợp timestamp freshness để chống replay.

Migration 0046 không chứng minh RLS của Postgres bằng PGlite; migration 0047 đưa các URL media cũ vào cùng chính sách hết hạn. Cần chạy trên PostgreSQL staging với đúng role `chatos_app`, xác nhận SSE cursor và shared limiter qua hai process khác nhau, kiểm tra origin theo hai tenant, và xác minh Zalo bằng fixture OA thật.

---

## API

<!-- trước đây: docs/KY-THUAT.md -->

Tài liệu mô tả mọi API của ChatOS: gọi ở đâu, gửi gì, nhận gì, lỗi nào. Viết từ code thật trong các file `routes.ts` của từng service (`backend/src/svc/*/`, xem [MICROSERVICES.md](#)) (đối chiếu mã nguồn ngày 24/12/2026).

> Bản chuẩn **OpenAPI 3.1** (nhập vào Swagger UI, Postman, Redocly): [`docs/openapi.yaml`](openapi.yaml). Thiết kế cơ sở dữ liệu (ERD): [`docs/KY-THUAT.md`](#).

- **Web thật:** `https://yourshearth.onrender.com`
- **Chạy trên máy:** `http://localhost:3000` (`npm run dev`)
- **Định dạng:** JSON (`content-type: application/json`), trừ chỗ ghi là gửi ảnh/tệp.
- **Giờ:** chuỗi ISO 8601 (vd. `2026-12-21T12:00:00.000Z`). Ngày `YYYY-MM-DD`, giờ `HH:MM`, theo giờ Việt Nam.
- **Tiền:** số nguyên, đơn vị đồng (VND).

---

### 1. Xác thực

| Nhóm | Header | Lấy ở đâu |
|---|---|---|
| Widget chat của khách (`/api/v1/widget/*`, `/api/v1/chat/*`) | `x-hostia-key: <public_api_key>` | Mã công khai của quán, server tự điền vào trang |
| Hộp thư nhân viên (`/api/v1/inbox/*`) | `x-staff-token: <session token>` | Mã phiên nhận từ `POST /api/v1/auth/login`; khóa `STAFF_TOKEN` chỉ dành cho dịch vụ tin cậy nội bộ. Demo bypass local chỉ bật rõ ràng bằng `CHATOS_DEV_BYPASS=1`. |
| Webhook kênh (`/api/v1/webhooks/*`) | Chữ ký của Meta / Zalo | Meta: `x-hub-signature-256`; Zalo: chữ ký OA |

Sai hoặc thiếu mã → `401 {"error":"Unauthorized"}`.

#### `POST /api/v1/auth/login`
Đăng nhập nhân viên bằng username + mật khẩu (không có API đăng ký công khai).

Gửi:
```json
{ "username": "dang", "password": "<mật-khẩu>" }
```
Nhận `200`:
```json
{ "token": "<session-token>", "user": { "username": "dang", "email": "dang@example.com", "name": "Đăng" } }
```
Token là mã phiên ngẫu nhiên, chỉ được lưu dạng SHA-256 trong database; hết hạn sau 30 ngày. Gửi token ở header `x-staff-token` cho API hộp thư. Sai thông tin trả `401`; thiếu trường / quá độ dài trả `400`; quá số lần thử trả `429`.

#### `GET /api/v1/auth/me` và `POST /api/v1/auth/logout`
Cả hai dùng header `x-staff-token`. `GET /me` trả thông tin user hiện tại; `POST /logout` thu hồi phiên hiện tại.

### 2. SaaS workspace, tenant và phân quyền

Các API dưới đây dùng header `x-staff-token`, trừ `POST /api/v1/invitations/accept`. Không có endpoint đăng ký công khai. Tài khoản mới chỉ được tạo qua lời mời một lần hoặc lệnh bootstrap Platform Admin.

| API | Quyền | Mục đích |
|---|---|---|
| `GET /api/v1/tenant/context` | Thành viên active | Workspace, vai trò, chi nhánh hiện tại, membership và billing snapshot |
| `POST /api/v1/tenant/switch-property` | Thành viên có quyền ở chi nhánh | Chuyển organization/property trong phạm vi được cấp |
| `GET /api/v1/tenant/members` | Owner / Admin / Manager | Danh sách thành viên và phạm vi chi nhánh |
| `POST /api/v1/tenant/invitations` | Owner / Admin | Tạo lời mời, token chỉ hiển thị một lần; mặc định giới hạn vào chi nhánh hiện tại |
| `POST /api/v1/invitations/accept` | Public, có rate limit | Chấp nhận token, tạo tài khoản hoặc thêm membership hiện hữu |
| `PATCH /api/v1/tenant/members/:id` | Owner / Admin theo quy tắc role | Đổi vai trò hoặc khóa thành viên; chỉ owner quản lý owner/admin |
| `GET /api/v1/tenant/properties` | Thành viên active | Danh sách chi nhánh được phép truy cập |
| `POST /api/v1/tenant/properties` | Owner / Admin | Tạo chi nhánh, áp dụng hạn mức gói |
| `GET`, `PUT /api/v1/tenant/settings` | Đọc: thành viên; ghi: Owner / Admin / Manager; riêng `allowed_origins`: Owner / Admin | Cài đặt chi nhánh và allowlist origin HTTPS cho widget |
| `GET`, `POST /api/v1/tenant/channels` | Đọc: thành viên; ghi: Owner / Admin | Danh sách/kết nối Messenger, Instagram, Zalo OA; Zalo bắt buộc App ID dạng số |
| `PATCH /api/v1/tenant/channels/:id` | Owner / Admin | Bật/tắt kênh hoặc cập nhật Zalo App ID |
| `GET /api/v1/tenant/billing` | Thành viên active | Gói, trạng thái, hạn mức và mức sử dụng |
| `GET /api/v1/tenant/invoices` | Owner / Admin | Hóa đơn của doanh nghiệp |

Webhook Meta/Zalo trả HTTP 2xx sau khi event đã được ghi thành durable job `channel.accept-inbound`; worker xử lý message và outbox ở nền. Response dùng trường `queued`, không phải xác nhận rằng AI đã trả lời khách. Event lặp được deduplicate theo provider message ID.

#### Vai trò workspace

- `owner`: toàn quyền workspace, billing và quản trị viên.
- `admin`: quản trị doanh nghiệp, nhân viên và chi nhánh nhưng không được thay đổi owner/admin.
- `manager`: vận hành được các chi nhánh được cấp và xem thành viên.
- `agent`: xử lý hội thoại/nghiệp vụ trong phạm vi chi nhánh được cấp.
- `viewer`: chỉ xem các phần được backend cho phép.

Mọi route nghiệp vụ lấy `property_id` từ tenant context của phiên, không tin property id do client tự gửi. `membership_properties` là allowlist chi nhánh cho member; owner/admin được quyền truy cập toàn bộ chi nhánh của organization. Origin widget được cấu hình ở `PUT /api/v1/tenant/settings` bằng `allowed_origins` (mảng hoặc chuỗi phân tách dòng/dấu phẩy); chỉ origin HTTPS chính xác, không có path/query/hash. Manager được sửa cài đặt cửa hàng nhưng không được sửa danh sách origin.

### 3. Platform Admin và thuê bao SaaS

Các API Platform Admin yêu cầu tài khoản đã được bootstrap vào `svc_platform.platform_admins`; role owner của một workspace không tự động trở thành Platform Admin.

| API | Mục đích |
|---|---|
| `GET /api/v1/platform/organizations` | Danh sách doanh nghiệp và tình trạng thuê bao |
| `POST /api/v1/platform/organizations` | Tạo doanh nghiệp/chi nhánh đầu tiên, tùy chọn tạo lời mời owner |
| `GET /api/v1/platform/metrics` | Tổng hợp doanh nghiệp, user, hội thoại và tin inbound |
| `GET /api/v1/platform/plans` | Danh sách gói và hạn mức |
| `PATCH /api/v1/platform/organizations/:id/subscription` | Điều chỉnh plan/status thuê bao |

Hiện tại đã có subscription records, trial, usage ledger, hạn mức và hóa đơn nội bộ. **Chưa tích hợp cổng thanh toán thuê bao recurring và đối soát webhook billing**, nên trạng thái paid/active ở đây cần do Platform Admin cấp cho đến khi provider billing được triển khai. QR VietQR cho đơn F&B là nghiệp vụ khác, không phải thanh toán phí SaaS.

---

### 4. Lỗi

Mọi lỗi trả về dạng:

```json
{ "error": "Thông báo lỗi (thường là tiếng Việt, đưa thẳng lên màn hình được)" }
```

| Mã | Nghĩa |
|---|---|
| 400 | Dữ liệu gửi lên sai hoặc thiếu |
| 401 | Sai mã xác thực |
| 404 | Không tìm thấy (cuộc chat, đơn, đặt bàn, câu mẫu…) |
| 409 | Xung đột nghiệp vụ (hết bàn, đơn không gắn cuộc chat, quán chưa cài tài khoản ngân hàng) |
| 413 / 415 | Tệp quá lớn / sai loại tệp |
| 429 | Khách gửi quá nhanh (widget) |
| 502 | Gửi tin sang kênh (Messenger/Zalo…) thất bại, hoặc bản đồ cần trình duyệt lấy giúp (xem 6.3) |

---

### 5. Hệ thống

#### `GET /version`
Không cần xác thực. Cho biết web đang chạy bản nào và AI có hoạt động không.

```json
{ "commit": "local", "ai": "gemini", "last_error": null, "last_ok": null }
```

- `ai`: `"gemini"` khi có khoá AI, `"none"` khi chưa có (AI trả lời bằng câu soạn sẵn).
- `last_error`: lỗi gần nhất khi gọi AI, hoặc `null`.

#### `GET /health`
Health check không cần xác thực. Trả `200 {"status":"ok"}` khi truy vấn database thành công; trả `503 {"status":"unavailable"}` khi database chưa sẵn sàng.

#### `GET /robots.txt` và `GET /sitemap.xml`
Hai endpoint không cần xác thực. `robots.txt` cho phép crawler tải trang và asset giao diện, đồng thời chặn `/api/` và `/media/`. Sitemap chỉ liệt kê trang gốc vì ChatOS là cổng làm việc nội bộ. Trên Render, domain lấy từ `RENDER_EXTERNAL_URL`; dùng domain riêng thì đặt `PUBLIC_BASE_URL`.

---

### 6. Widget chat của khách

Header: `x-hostia-key`.

#### `GET /api/v1/widget/config`
Thông tin quán để widget hiển thị.

```json
{ "property": { "id": "uuid", "name": "ChatOS Bistro", "slug": "…", "address": "…", "check_in_time": null, "check_out_time": null, "currency": "VND", "palette": { "primary": "#123D45", "accent": "#C76A42", "background": "#F4F2EC" } } }
```

#### `POST /api/v1/chat/message`
Khách gửi một tin. AI trả lời ngay trong phản hồi (nếu cuộc chat không bị nhân viên tạm dừng AI).

Gửi:
```json
{ "external_user_id": "mã-phiên-khách", "message": "tối nay 7h còn bàn 2 ng ko", "guest_name": "Lan", "external_message_id": "tuỳ chọn, chống gửi trùng" }
```
- Bắt buộc: `external_user_id`, `message`.
- Giới hạn: 30 tin/phút mỗi khách, 120 tin/phút mỗi IP → quá thì `429`.

Nhận:
```json
{
  "conversation_id": "uuid",
  "message": { "role": "ai", "content": "Dạ tối nay 7 giờ quán còn bàn cho 2 người ạ…" },
  "inbound_message": { "id": 1, "role": "guest", "content": "…", "created_at": "…" },
  "ai_reply": { "id": 2, "role": "ai", "content": "…" },
  "action": "…"
}
```

#### `GET /api/v1/chat/messages`
Widget hỏi tin mới từ quán (nhân viên / AI gửi sau).

Tham số (query): `conversation_id` (bắt buộc), `external_user_id` (bắt buộc), `after` (id tin cuối đã có, mặc định 0), `changed_after` (ISO, tuỳ chọn: lấy thêm tin cũ vừa bị sửa / thu hồi / thả cảm xúc, kể cả tin của chính khách).

Nhận: mảng tối đa 50 tin
```json
[{ "id": 3, "role": "staff", "content": "…", "attachments": [], "created_at": "…", "recalled_at": null, "edited_at": null, "reaction": "❤️", "guest_reaction": null, "changed_at": null }]
```
`reaction` = cảm xúc quán thả, `guest_reaction` = cảm xúc khách thả.

#### `POST /api/v1/chat/messages/:id/reaction`
Khách thả / bỏ cảm xúc trên khung chat web. Chỉ thả được vào tin trong cuộc chat của chính mình.

Gửi: `{ "conversation_id": "…", "external_user_id": "…", "emoji": "👍" }` (một trong ❤️ 😆 😮 😢 😠 👍; `null` để bỏ)

Nhận: `{ "id": 3, "reaction": null, "guest_reaction": "👍" }`. Lỗi: `400` cảm xúc lạ, `401` sai khoá, `404` không phải tin của khách này, `409` tin đã thu hồi, `429` bấm quá nhanh.

---

### 7. Hộp thư nhân viên

Header: `x-staff-token`.

#### 7.1 Cuộc chat

##### `GET /api/v1/inbox/conversations`
Danh sách cuộc chat, mới nhất trước, tối đa 50.

Query (đều tuỳ chọn): `channel` (`messenger` | `instagram` | `zalo` | `web` | `all`), `status` (`ai` | `human`), `q` (tìm theo tên, SĐT, nội dung), `cursor` (ISO `last_message_at` của dòng cuối, để tải trang sau).

Mỗi dòng gồm: `id, channel, external_user_id, guest_display_name, guest_avatar_url, mode ("ai"|"human"), is_pinned, preview, unread_count, last_read_at, last_message_at, created_at, needs_staff_at, needs_staff_reason, ai_resumed_at, last_staff_at, qr_sent, order_code, guest_language`.

##### `GET /api/v1/inbox/conversations/:id/messages`
Tin nhắn của một cuộc chat, cũ → mới. Query: `limit` (1–100, mặc định 50), `before` (ISO, để tải tin cũ hơn).

Mỗi tin: `id, role ("guest"|"ai"|"staff"), content, translation_vi, transcript, direction ("in"|"out"), external_message_id, delivery_status, error, attachments, sender_name, reply_to_message_id, created_at, recalled_at, edited_at, reaction` (cảm xúc quán đã thả: một trong ❤️ 😆 😮 😢 😠 👍, hoặc `null`).

##### `POST /api/v1/inbox/conversations/:id/messages`
Nhân viên gửi tin cho khách (qua đúng kênh của khách).

Gửi: `{ "text": "Dạ quán còn bàn ạ", "reply_to": 12 }` (`reply_to` tuỳ chọn). Nhận `201` với tin vừa gửi; `502` nếu kênh từ chối (tin vẫn lưu, `delivery_status: "failed"`).

Gửi tin xong, AI tạm dừng ở cuộc chat này một lúc để không chen lời nhân viên.

##### `POST /api/v1/inbox/conversations/:id/attachments`
Gửi ảnh / tệp. Body là **dữ liệu tệp thô**, `content-type` là loại tệp (vd. `image/png`). Query: `filename`, `caption`. Tối đa 20 MB. Nhận `201` với tin vừa gửi. URL media mặc định hết hạn sau 365 ngày (`MEDIA_URL_TTL_DAYS`, tối đa 3650 ngày).

##### `DELETE /api/v1/inbox/media/:token`
Thu hồi URL bearer của media thuộc chi nhánh hiện tại. Quyền: Owner / Admin / Manager. Nhận `{ "revoked": true }`; URL đã thu hồi hoặc không thuộc chi nhánh trả `404`. File hết hạn sẽ được worker dọn khỏi storage theo lịch.

##### `POST /api/v1/inbox/conversations/:id/read`
Đánh dấu đã đọc. Nhận `{ "id", "unread_count": 0, "last_read_at" }`.

##### `POST /api/v1/inbox/conversations/:id/pin`
Gửi `{ "pinned": true }`. Nhận `{ "id", "is_pinned", "last_message_at" }`.

##### `DELETE /api/v1/inbox/conversations/:id`
Xoá cuộc chat. Nhận `{ "deleted": true, "id": "uuid" }`.

##### `POST /api/v1/inbox/conversations/:id/translate`
Dịch câu nhân viên định gửi. Gửi `{ "text": "…", "language": "en" }` (`en` | `ko` | `zh` | `ja`). Nhận `{ "translation": "…" }`.

#### 7.2 Chuyển AI ↔ nhân viên

##### `GET /api/v1/inbox/conversations/:id/handoff`
##### `POST /api/v1/inbox/conversations/:id/handoff`
Gửi `{ "to": "staff", "reason": "Khách phàn nàn" }` hoặc `{ "to": "ai" }`.

- `to: "staff"`: AI ngừng trả lời. Có `reason` thì bật cờ "Cần nhân viên".
- `to: "ai"`: AI trả lời lại (nút "🤖 AI trả lời tiếp"). Nếu tin cuối là của khách, AI trả lời tin đó ngay.

Nhận:
```json
{ "id": "uuid", "mode": "ai", "handled_by": "ai", "ai_resumed_at": "…", "unread_count": 0, "last_message_preview": "…", "last_message_at": "…", "needs_staff_at": null, "needs_staff_reason": null }
```

`POST …/takeover` (= `to: "staff"`) và `POST …/release` (= `to: "ai"`) là lối cũ, vẫn chạy.

#### 7.3 Sửa / thu hồi / xoá tin

| API | Việc |
|---|---|
| `PATCH /api/v1/inbox/messages/:id` | Sửa nội dung, gửi `{ "text": "…" }` |
| `POST /api/v1/inbox/messages/:id/recall` | Thu hồi (khách cũng không thấy nữa) |
| `DELETE /api/v1/inbox/messages/:id` | Ẩn phía nhân viên (khách vẫn thấy) |
| `PUT /api/v1/inbox/messages/:id/reaction` | Thả cảm xúc như Messenger, gửi `{ "emoji": "❤️" }` (một trong ❤️ 😆 😮 😢 😠 👍); `{ "emoji": null }` để bỏ. Mỗi tin một cảm xúc của quán, tự gửi sang Messenger / Instagram / Zalo của khách. Kênh báo lỗi thì vẫn lưu và trả thêm `channel_error`. Lỗi: `400` cảm xúc lạ, `404` không có tin, `409` tin đã thu hồi |

#### 7.4 Tích hợp AI và hồ sơ khách

##### `POST /api/v1/inbox/conversations/:id/analyze`
Nút **"✦ Tích hợp"**: AI đọc lại cả cuộc chat, tóm tắt, điền thông tin khách và giỏ món. **Không** tự lên đơn, gửi QR hay đặt shipper.

```json
{ "summary": { "…": "…" }, "profile": { "full_name": "…", "phone": "…", "address": "…" }, "cart": [{ "menu_item_id": "uuid", "name": "Phở bò tái", "price": 65000, "qty": 1 }] }
```

##### `GET /api/v1/inbox/conversations/:id/summary`
Tóm tắt AI gần nhất; chưa có → `404`.

##### `GET /api/v1/inbox/conversations/:id/suggest`
Nhận `{ "suggestions": [], "summary": { … } | null }`.

##### `GET /api/v1/inbox/conversations/:id/profile`
##### `PUT /api/v1/inbox/conversations/:id/profile`
Đọc / lưu hồ sơ khách. Gửi (các trường đều tuỳ chọn):
```json
{ "full_name": "Trần Thu Trang", "phone": "+84912345678", "country": "VN", "address": "12 Lê Lợi, Q1", "notes": "Ít cay, dị ứng đậu phộng" }
```
`country` phải là mã 2 chữ (ISO-3166). Nhận hồ sơ đầy đủ:
```json
{ "conversation_id": "uuid", "full_name": "…", "phone": "…", "country": "VN", "address": "…", "notes": "…", "filled_by": { "full_name": "staff" }, "missing": ["address"], "integrated_at": "…", "updated_at": "…" }
```
(Còn vài trường của bản khách sạn cũ: `id_type, id_front, id_back, check_in_date, check_out_date, room_type_id, adults`; quán ăn không dùng.)

#### 7.5 Câu trả lời mẫu (⚡ Mẫu trả lời nhanh)

| API | Gửi | Nhận |
|---|---|---|
| `GET /api/v1/inbox/quick-replies` | | `[{ "id": 1, "title": "Wifi", "text": "…", "created_at": "…" }]` |
| `POST /api/v1/inbox/quick-replies` | `{ "title": "Wifi", "text": "Dạ wifi quán là…" }` (`text` bắt buộc, tối đa 2000 ký tự) | `201` + câu mẫu |
| `DELETE /api/v1/inbox/quick-replies/:id` | | `{ "deleted": true }` |

Câu mẫu chỉ được chèn vào ô nhắn; nhân viên tự bấm gửi.

#### 7.6 Câu hỏi AI chưa trả lời được

| API | Việc |
|---|---|
| `GET /api/v1/inbox/open-questions` | Danh sách câu khách hỏi mà AI chưa biết |
| `POST /api/v1/inbox/open-questions/:id/answer` | Chủ quán trả lời `{ "answer": "…" }` → AI học luôn; các câu cùng chủ đề cũng được đóng |
| `POST /api/v1/inbox/open-questions/:id/send` | Gửi câu trả lời đó cho khách (chỉ khi nhân viên bấm) |

#### 7.7 Cập nhật trực tiếp (realtime)

##### `GET /api/v1/inbox/stream`
Server-Sent Events. Giữ kết nối mở, mỗi 25 giây có dòng `: heartbeat`.

```
event: message.created
data: { "id": 5, "conversation_id": "uuid", "role": "guest", "content": "…" }
```

Các sự kiện: `message.created`, `conversation.updated`, `conversation.deleted` (và các sự kiện đơn / tin khác do server phát).

---

### 8. Quán ăn: thực đơn, đơn món, giao hàng, đặt bàn

Header: `x-staff-token`.

Trạng thái dùng chung:

| Loại | Giá trị |
|---|---|
| Hình thức đơn (`fulfillment`) | `takeaway` (mang về), `delivery` (giao), `dine_in` (ăn tại quán) |
| Trạng thái đơn (`status`) | `confirmed`, `preparing`, `ready`, `delivering`, `completed`, `cancelled` |
| Thanh toán (`payment_status`) | `unpaid`, `qr_sent`, `paid` |
| Đặt bàn (`status`) | `booked`, `seated`, `completed`, `cancelled`, `no_show` |

#### 8.1 Thông tin quán

- `GET /api/v1/inbox/menu`: thực đơn, mảng `{ id, name, category, price, … }`.
- `GET /api/v1/inbox/shop`: `{ name, address, open_time: "07:00", close_time: "22:00", delivery_fee, ship_price: { … } }`.

#### 8.2 Đơn món

##### `GET /api/v1/inbox/conversations/:id/fnb`
Đơn và đặt bàn mới nhất của cuộc chat: `{ "order": { … } | null, "booking": { … } | null }`.

##### `POST /api/v1/inbox/conversations/:id/orders`
Lên đơn (nút "Lên đơn & tạo QR").

```json
{
  "fulfillment": "delivery",
  "items": [{ "menu_item_id": "uuid", "qty": 2, "note": "ít cay" }],
  "guest_name": "Sơn",
  "guest_phone": "0901222333",
  "address": "12 Lê Lợi, Q1",
  "delivery_fee": 25000,
  "delivery_km": 3.2,
  "date": "2026-12-21",
  "time": "19:00"
}
```
- Bắt buộc: `items` (ít nhất 1 món), `guest_name`, `guest_phone`. Đơn `delivery` cần thêm `address`.
- Giá món lấy từ thực đơn trên server, không lấy giá gửi lên.
- `date` + `time` tuỳ chọn (giờ khách hẹn); phải nằm trong giờ mở cửa.

Nhận `201` với đơn: `{ id, code: "DON-XXXXXX", status, payment_status, fulfillment, items, subtotal, total, address, wanted_at, … }`.

##### `PATCH /api/v1/inbox/orders/:id`
Sửa đơn. Gửi các trường cần đổi: `status`, `fulfillment`, `items`, `address`, `shipper_name`, `shipper_phone`, `notes`. Nhận đơn đã sửa.

##### `POST /api/v1/inbox/orders/:id/paid`
Nút "✓ Đã nhận tiền". Đánh dấu `paid` và nhắn khách một lần là đã nhận tiền. Nhận đơn.

##### `GET /api/v1/inbox/orders/:id/qr`
Dữ liệu QR VietQR: `{ order_id, code, amount, description, qr_data_url, bank: { name, account, holder } }`. Quán chưa cài ngân hàng → `409`.

##### `POST /api/v1/inbox/orders/:id/send-bill`
Nút "📤 Gửi khách": gửi ảnh bill (QR + chi tiết đơn). Body là **ảnh thô** (`image/png` hoặc `image/jpeg`, tối đa 8 MB). Nhận `{ "message": { … }, "order": { … payment_status: "qr_sent" } }`.

##### `POST /api/v1/inbox/orders/:id/send-qr`
Gửi QR dạng tin nhắn (cách cũ, không kèm ảnh bill). Nhận `{ message, order }`.

#### 8.3 Bản đồ giao hàng

##### `POST /api/v1/inbox/maps/suggest`
Gửi `{ "q": "383 Nguyễn Trãi" }` (có thể là link Google Maps hoặc toạ độ). Tìm được mọi nước, ưu tiên gần quán. Nhận mảng gợi ý `{ place_id, main, secondary, address, approx? }` (`approx: true` = vị trí ước lượng theo số nhà bạn gõ).

##### `POST /api/v1/inbox/maps/quote`
Gửi `{ "place_id": "…", "address": "…" }`. Nhận `{ address, km, minutes, fee, shop: { lat, lon }, to: { lat, lon } }` (`shop` / `to` để ghim bản đồ).

Xa hơn 50 km (`SHIP_PRICE.maxKm`) hoặc không có đường bộ: `fee: null, out_of_zone: true` (ngoài vùng giao, không tự tính tiền). Ở nước khác thì `km` là đường chim bay, `minutes: null, straight_line: true`.

**Khi bản đồ chặn máy chủ:** cả hai trả `502 { "need": ["https://…"] }`. Trình duyệt tự mở các link đó, rồi gửi lại cùng yêu cầu kèm `"fetched": { "<link>": <json> }`. Tối đa 3 vòng.

(`GET` cùng đường dẫn với query `q` / `place_id`, `address` vẫn chạy nhưng không có cơ chế lấy giúp.)

#### 8.4 Đặt bàn

##### `GET /api/v1/inbox/tables`
Query: `date`, `time`, `party_size` (1–50), `area` (tuỳ chọn). Nhận `{ date, time, party_size, available, areas: [...], tables: [{ id, code, area, seats }] }`.

##### `POST /api/v1/inbox/conversations/:id/bookings`
```json
{ "date": "2026-12-22", "time": "19:00", "party_size": 4, "area": "Sân vườn", "guest_name": "Lan", "guest_phone": "0912345678", "notes": "Sinh nhật" }
```
Bắt buộc: `date`, `time`, `party_size`, `guest_name`, `guest_phone`. Hết bàn → `409`. Nhận `201` với đặt bàn `{ id, code: "BAN-XXXXXX", status: "booked", party_size, booked_at, table_code, … }`.

##### `PATCH /api/v1/inbox/bookings/:id`
Gửi `{ "status": "seated" }` và/hoặc `{ "notes": "…" }`. Nhận đặt bàn đã sửa.

---

### 9. Webhook kênh (Meta, Zalo gọi vào)

| API | Ai gọi | Ghi chú |
|---|---|---|
| `GET /api/v1/webhooks/meta` | Meta lúc cài webhook | Trả lại `hub.challenge` nếu `hub.verify_token` đúng; sai → `403` |
| `POST /api/v1/webhooks/meta` | Messenger / Instagram | Kiểm chữ ký; nhận `{ "success": true, "processed": 1, "reactions": 0 }`. Sự kiện `message_reactions` (khách thả cảm xúc) lưu vào `guest_reaction` |
| `POST /api/v1/webhooks/zalo` | Zalo OA | Tìm OA theo `oa_id`, kiểm chữ ký; nhận `{ "success": true, "processed": 1, "reactions": 0 }`. Sự kiện `user_reacted_message` lưu vào `guest_reaction` |

Tin khách từ mọi kênh đi chung một đường: lưu tin → AI trả lời (nếu không tạm dừng) → phát sự kiện `message.created`.

---

### 10. Chỉ có ở bản chạy thử (không có trên web thật)

| API | Việc |
|---|---|
| `POST /api/v1/inbox/dev/reset` | Làm lại dữ liệu demo |
| `POST /api/v1/inbox/dev/simulate` | Giả một tin khách: `{ "channel": "zalo", "text": "…", "sender_name": "Khách demo" }` |
| `GET /api/v1/inbox/dev/migrations` | Danh sách migration đã chạy |

### 11. Tệp tĩnh

`GET /` (trang ChatOS), `/chatos.js`, `/chatos.css`, `/widget.js`, `/brand/:name`, `/flags/:name`, `/media/:name` (ảnh / tệp đã gửi trong chat).

---

## Vận hành SaaS

<!-- trước đây: docs/KY-THUAT.md -->

Tài liệu này là checklist để dựng môi trường staging/production từ source. Không dùng tài khoản demo để vận hành khách hàng.

### 1. Kiến trúc đang có

- Fastify API Gateway chạy web/API.
- Các domain `auth`, `tenant`, `platform`, `inbox`, `channel`, `ai`, `shop`, `order`, `booking`, `payment`, `shipping`, `customer` có module boundary và schema Postgres riêng theo domain.
- `worker` là tiến trình độc lập, dùng chung Postgres để claim job/outbox bằng transaction + `FOR UPDATE SKIP LOCKED`.
- Tenant context lấy từ session; tất cả legacy F&B route dùng `property` proxy theo tổ chức/chi nhánh đã được cấp quyền.
- Đây là **modular monolith + background worker**, chưa phải nhiều microservice độc lập. Có thể deploy API và worker riêng; việc tách domain thành service riêng cần thêm remote API/event broker, database ownership và contract tests.

### 2. Cấu hình môi trường

Bắt buộc cho production:

| Biến | Ý nghĩa |
|---|---|
| `NODE_ENV=production` | Bật chính sách production |
| `DATABASE_URL` | PostgreSQL/Supabase connection string; nên dùng pooler phù hợp. Runtime query sẽ `SET LOCAL ROLE chatos_app` sau migrations 0044–0046. |
| `STAFF_TOKEN` | Secret nội bộ ngẫu nhiên; không dùng `demo-staff` |
| `PUBLIC_BASE_URL` | Canonical URL, ví dụ `https://app.example.com` |
| `ALLOWED_ORIGIN` | Origin frontend được phép, phân tách bằng dấu phẩy; không gồm path |
| `CHANNEL_CREDENTIALS_ENCRYPTION_KEY` | Khóa 32-byte để mã hóa token Meta/Zalo trong DB |
| `MEDIA_URL_TTL_DAYS` | Thời hạn link media mới (mặc định 365 ngày; 1–3650). |
| `ZALO_WEBHOOK_MAX_SKEW_MS` | Cửa sổ chống replay timestamp Zalo (mặc định 5 phút). |

Tạo khóa channel credentials:

```bash
openssl rand -base64 32
```

Giữ khóa này trong secret manager. Không xoay khóa tùy tiện: dữ liệu `enc:v1` hiện phụ thuộc khóa đang dùng. Với credential cũ còn lưu plaintext từ phiên bản trước, backup database rồi chạy `npm run admin:encrypt-channel-credentials` một lần để mã hóa tại chỗ; lệnh không in giá trị credential. Khi cần xoay khóa phải triển khai quy trình decrypt bằng khóa cũ + encrypt bằng khóa mới trước khi thay secret.

TLS Postgres luôn xác minh chứng chỉ. Nếu CA của nhà cung cấp chưa nằm trong trust store Node, cung cấp **một** trong hai biến:

- `DATABASE_SSL_CA_BASE64`: nội dung PEM đã Base64.
- `DATABASE_SSL_CA_FILE`: đường dẫn tới PEM có trong container.

Không tắt `rejectUnauthorized` trong production.

AI provider keys (`GEMINI_API_KEY`, OpenAI/Anthropic keys) chỉ cần cấu hình những provider thực sự được bật. Google Maps key là tùy chọn theo tính năng bản đồ.

Các biến kiểm soát AI (cần đồng bộ giống nhau ở API và worker):

| Biến | Mặc định | Ý nghĩa |
|---|---:|---|
| `AI_MAX_REQUESTS_PER_CONVERSATION_PER_MINUTE` | `10` | Giới hạn tốc độ AI theo hội thoại. |
| `AI_MAX_CONTEXT_CHARS` | `16000` | Trần ký tự lịch sử hội thoại đưa vào prompt (4.000–40.000). |
| `AI_MAX_REQUEST_COST_USD` | `0.05` | Mức reserve USD cho một provider round. Một reply reserve tối đa 5 round để bao phủ chuỗi tool calls; translation/transcription reserve 1 round. |
| `AI_MODEL_PRICING_JSON` | `{}` | Bảng giá nội bộ theo model để ước tính USD từ token/audio; cập nhật khi đổi model hoặc bảng giá provider. |
| `LLM_BACKUP_MODEL` | `gemini-3.1-flash-lite` | Model dự phòng khi Gemini quá tải; cấu hình giống nhau ở API và worker. |

Ví dụ cấu trúc `AI_MODEL_PRICING_JSON` (đơn vị USD trên 1 triệu token / 1 GiB audio; không phải dữ liệu giá tự cập nhật):

```json
{
  "gpt-4o-mini": { "input_usd_per_million": 0, "output_usd_per_million": 0 },
  "claude-haiku-5-5": { "input_usd_per_million": 0, "output_usd_per_million": 0 },
  "gemini-3.5-flash-lite": { "input_usd_per_million": 0, "output_usd_per_million": 0 },
  "whisper-1": { "audio_usd_per_gb": 0 }
}
```

Thay số `0` bằng mức giá bạn đã xác minh với nhà cung cấp; không copy ví dụ zero vào production. Bản dịch dùng ước lượng token từ ký tự; transcription đo byte audio. Đối chiếu ledger với invoice provider mỗi tháng. Khi provider xác nhận thất bại, USD reserve được giải phóng nhưng AI credit attempt vẫn được ghi nhận; kết quả `unknown` giữ reserve để tránh chi tiêu vượt dự toán. Một reply có thể gọi model nhiều vòng khi dùng tools, nên backend reserve `AI_MAX_REQUEST_COST_USD × 5` trước khi gọi; vòng cuối được dành cho câu trả lời, tool call mới ở vòng cuối không được thực thi và sẽ chuyển nhân viên kiểm tra. Số vòng tối đa được chia sẻ giữa `agent.ts` và `ai-limits.ts`. Hard budget vẫn là cơ chế reserve chứ không phải cam kết hóa đơn tuyệt đối: request thực tế có thể vượt reserve nếu bảng giá/model/token/audio hoặc cách tính phí của provider khác với cấu hình.

### 3. Realtime, webhook và giới hạn tốc độ

- Inbound webhook phải được xác minh chữ ký, sau đó lưu normalized event thành job `channel.accept-inbound` có idempotency key trước khi trả HTTP 2xx. Worker nhận job theo thứ tự từng hội thoại, ghi message + `inbox.message.received` outbox event trong cùng transaction; outbox consumer tiếp tục hand-off AI thành job riêng. Provider retry không tạo message/job trùng. Legacy job đã lưu trước trường `inboundMessageKey` được worker gắn khóa dựa trên job ID để vẫn retry idempotent sau nâng cấp.
- Reaction webhook được đưa vào durable job queue và ACK chỉ sau khi job đã được lưu. Nếu DB không ghi được job, endpoint trả lỗi để provider retry; không ACK event chưa bền vững.
- Outbound dùng trạng thái `queued/sending/sent/failed/unknown`; không tự retry trạng thái `unknown` vì provider có thể đã nhận tin. Đối soát thủ công mới xác định kết quả mơ hồ.
- SSE production đọc `svc_platform.realtime_events` theo property + cursor, nên API và worker process riêng vẫn phát cùng một stream. Inbound notification được ghi idempotent từ transactional outbox; các projection cho thao tác khác ghi sau commit, thử lại 3 lần và log nếu vẫn lỗi. Event được giữ 7 ngày; client refetch dữ liệu khi kết nối lại để khôi phục trạng thái thay vì coi SSE là nguồn dữ liệu chính.
- Rate limit login, invitation và widget dùng bảng `svc_platform.rate_limit_buckets`, bộ đếm dùng chung giữa mọi API replica; nếu DB rate-limit không truy cập được, request bị từ chối an toàn.
- Owner/Admin cấu hình origin HTTPS chính xác theo chi nhánh tại Workspace → Cửa hàng → Website được phép nhúng Chat Widget. Global `ALLOWED_ORIGIN` không thay thế allowlist riêng này.
- Widget giữ tối đa 20 tin chưa nhận ACK trong `localStorage` theo public property key, thời hạn 24 giờ; khi tải lại trang sẽ thử lại bằng idempotency key cũ để tránh ghi trùng nếu server đã commit nhưng HTTP ACK bị mất. Nội dung chờ gửi được lưu ở browser storage dạng thường (không mã hóa bởi widget), vì vậy không nên dùng widget trên thiết bị công cộng/chia sẻ khi người dùng nhập dữ liệu nhạy cảm.
- Media URL mới hết hạn theo `MEDIA_URL_TTL_DAYS`; staff có quyền Owner/Admin/Manager có thể thu hồi URL bằng API `DELETE /api/v1/inbox/media/{token}`. Migration `0047` gán hạn 365 ngày từ `created_at` cho media cũ trước đây chưa có `expires_at`.

### 4. Khởi tạo Platform Admin lần đầu

Không có public signup hoặc public super-admin registration. Dùng CLI một lần, kết nối trực tiếp tới database production qua máy quản trị an toàn:

```bash
NODE_ENV=production \
DATABASE_URL='postgresql://...' \
PLATFORM_ADMIN_USERNAME='platform-owner' \
PLATFORM_ADMIN_EMAIL='ops@example.com' \
PLATFORM_ADMIN_PASSWORD='use-a-long-random-password-at-least-14-chars' \
npm run admin:create
```

CLI chạy migration nếu cần, tạo/cập nhật tài khoản và thu hồi session cũ. Không lưu mật khẩu admin vào Render environment lâu dài.

Sau đó:

1. Đăng nhập ChatOS bằng username/password.
2. Mở `/platform`.
3. Tạo organization, chi nhánh đầu tiên và email owner.
4. Copy link `/invite?token=...` được hiển thị một lần, gửi riêng cho chủ doanh nghiệp.
5. Chủ doanh nghiệp chấp nhận lời mời, tạo username/password, sau đó đăng nhập.
6. Owner mở `/workspace`, mời nhân viên, cấu hình branch và kênh.

Hệ thống chưa gửi email mời tự động; link token phải được người vận hành gửi qua kênh an toàn. Không ghi token mời vào ticket/log công khai.

### 5. Chạy local/staging bằng Docker Compose

Yêu cầu Docker Engine + Docker Compose plugin. Stack gồm PostgreSQL 16 + pgvector, API Gateway và worker chạy tách container, dùng volume `chatos-postgres` để giữ dữ liệu.

```bash
cp .env.docker.example .env
# Tạo POSTGRES_PASSWORD và STAFF_TOKEN riêng bằng: openssl rand -hex 32
# Tạo CHANNEL_CREDENTIALS_ENCRYPTION_KEY riêng bằng: openssl rand -base64 32
# Dán từng giá trị vào .env; không dùng lại secret giữa môi trường.
docker compose up --build -d
docker compose ps
```

Mở `http://localhost:3000`. API tự chạy migrations khi khởi động; worker cũng chờ database healthy rồi khởi chạy. Khởi tạo Platform Admin (đặt biến môi trường trong shell trước lệnh):

```bash
export PLATFORM_ADMIN_USERNAME='platform-owner'
export PLATFORM_ADMIN_EMAIL='ops@example.com'
export PLATFORM_ADMIN_PASSWORD='a-long-random-password-at-least-14-chars'
docker compose run --rm -e PLATFORM_ADMIN_USERNAME -e PLATFORM_ADMIN_EMAIL -e PLATFORM_ADMIN_PASSWORD api npm run admin:create
```

Nếu database có credential kênh plaintext cũ, backup volume/database rồi chạy:

```bash
docker compose run --rm api npm run admin:encrypt-channel-credentials
```

Dừng stack bằng `docker compose down`; dữ liệu vẫn còn trong volume. Chỉ xóa volume khi chủ động muốn xóa toàn bộ database: `docker compose down -v`. Compose này dành cho local/staging hoặc single-node deployment; production nhiều node cần managed Postgres, secret manager, backup/PITR, reverse proxy/TLS và giám sát.

### 5. Render và CI/CD

`render.yaml` định nghĩa:

- `yourshearth`: web service.
- `chatos-worker`: background worker chạy `npm run worker`.

Cả hai cần `DATABASE_URL` và CA cấu hình giống nhau. Web cần thêm `PUBLIC_BASE_URL`, `ALLOWED_ORIGIN`, `STAFF_TOKEN`, `CHANNEL_CREDENTIALS_ENCRYPTION_KEY` và các AI provider secrets cần dùng.

GitHub Actions chạy theo thứ tự:

1. `npm ci`
2. TypeScript typecheck
3. Vitest
4. Frontend syntax check
5. Architecture/migration/deploy wiring check
6. Widget build
7. Chỉ sau khi validate thành công trên branch `main`, gọi deploy hooks nếu secrets tồn tại.

Cần cấu hình GitHub Actions Secrets:

- `RENDER_DEPLOY_HOOK_URL`
- `RENDER_WORKER_DEPLOY_HOOK_URL`

Nếu không có deploy hook, CI vẫn chạy nhưng không triển khai. Không commit deploy hook vào repository.

Render web/worker được đặt plan `starter` để tránh dùng dịch vụ free/sleep cho production. Kiểm tra giá, region, database connection limit và ngân sách trước khi deploy blueprint.

### 6. Tenant và quyền truy cập

- `owner`: toàn quyền workspace, branch, nhân sự, kết nối kênh; có thể quản lý admin/owner. Thay đổi trạng thái/vai trò membership được serialize theo organization row lock để tránh đồng thời hạ quyền tất cả owner.
- `admin`: vận hành workspace; không thể tự cấp hoặc thay đổi quyền owner/admin.
- `manager`: xem nhân sự và cập nhật thông tin chi nhánh trong quyền được cấp.
- `agent`: được tạo/cập nhật hội thoại, đơn hàng và đặt bàn trong các branch được cấp quyền; hiện chưa có assignment theo từng hội thoại hoặc hàng đợi agent.
- `viewer`: chỉ đọc; request thay đổi bị chặn ở auth hook trên toàn bộ legacy F&B routes và SaaS APIs (ngoại lệ: logout, login, chấp nhận invitation và chuyển branch).
- Một invitation có token một lần, hết hạn sau 7 ngày. Tài khoản mới tạo username/password; tài khoản đã có phải xác thực đúng username và mật khẩu hiện tại trước khi nhận membership.
- Invitation không chọn branch sẽ mặc định cấp branch đang hoạt động, không cấp tất cả.
- Re-invitation thay thế danh sách branch grants cũ nhưng không tự nâng/hạ vai trò của membership đang active; đổi role phải qua API quản lý thành viên.
- Không có implicit membership khi login. Không có đăng ký công khai.
- Tài khoản demo mặc định bị từ chối login khi `NODE_ENV=production`.

Các policy này không thay thế audit bảo mật độc lập. Trước khi mở rộng, cần kiểm thử tenant isolation bằng tài khoản thuộc hai organization khác nhau trên staging.

### 7. Gói, quota và billing

Các gói `trial`, `starter`, `growth`, `scale` và mức giá trong migration là cấu hình khởi tạo để test product packaging, chưa phải bảng giá thương mại cuối cùng.

Hiện có:

- Organization subscription và trial 14 ngày.
- Mọi request phiên nhân viên đều kiểm tra entitlement: `active` còn kỳ, `trialing` chưa hết hạn, `past_due` có grace period 3 ngày, hoặc `canceled` nhưng còn kỳ đã trả phí thì được ghi dữ liệu. Gói hết hiệu lực vẫn xem được workspace/billing nhưng các mutation bị chặn bằng HTTP 402. Platform Admin không bị áp dụng giới hạn tenant.
- Giới hạn branch, seat, channel, inbound messages và AI replies.
- Usage ledger idempotent.
- AI quota được reserve atomically trước mọi đường gọi reply/translation/transcription; cùng một idempotency key không được gọi lại khi trạng thái là reserved/settled/unknown.
- Có `ai_usage_events` và `ai_budgets`: theo dõi model/provider, token/audio, chi phí ước tính, trạng thái và hạn mức USD theo tenant. Owner/admin xem và cập nhật budget trong `/workspace`.
- Tính năng nhân viên bấm **Tích hợp** cũng được tính usage: trích xuất thông tin liên hệ (`contact_facts`) và gợi ý giỏ hàng (`cart_draft`) reserve tối đa 3 provider rounds mỗi thao tác trước khi gọi; không còn đường gọi model ẩn ngoài usage ledger. Khi không cấu hình provider, chế độ mock vẫn tiêu thụ AI credit theo chính sách nhưng không reserve USD external cost.
- Tin thoại có kết quả transcription không chắc chắn được giữ cho nhân viên xem/nghe lại, nhưng marker transcript không được đưa vào lịch sử AI, không kích hoạt AI reply và không dùng để tự tạo profile/cart.
- Invoice schema và platform-admin plan/status controls. Khi Platform Admin chuyển thuê bao sang `active`, API mở kỳ tháng/năm mới; chuyển sang `trialing` mở trial 14 ngày. Với `canceled`, có thể chọn `cancel_at_period_end` để giữ quyền đến hết kỳ. Các thao tác này là override vận hành thủ công, chưa thay thế billing provider.

**Chưa có thanh toán thuê bao đầu-cuối**: chưa tích hợp checkout/callback/đối soát nhà cung cấp thanh toán cho invoice ChatOS. Module `payment` hiện tại phục vụ QR/thanh toán đơn hàng F&B, không phải thu tiền thuê bao SaaS. Không đánh dấu invoice paid chỉ dựa vào redirect phía trình duyệt.

### 8. Webhook và kênh

- Webhook inbound xác minh chữ ký (provider adapter), chuẩn hóa sự kiện và ghi normalized payload + durable `channel.accept-inbound` job + idempotency key vào PostgreSQL trước khi trả success ACK. Worker sau đó ghi message + `inbox.message.received` outbox event trong cùng transaction. Khi provider có message ID, khóa dựa trên ID đó; nếu không có ID nhưng có timestamp ổn định, khóa dựa trên timestamp + payload. Nếu provider không cung cấp cả hai, hệ thống tạo UUID và lưu trong job để retry nội bộ không nhân đôi; trong trường hợp đó không thể phân biệt tuyệt đối một webhook provider gửi lại với hai tin giống hệt nhau hợp lệ.
- Worker xử lý `channel.accept-inbound` tuần tự theo external conversation key, ghi message + `inbox.message.received` outbox event trong transaction. Outbox consumer dùng stable event key để persist `message.created`/`conversation.updated` vào SSE stream rồi enqueue `inbox.process-inbound`, được tuần tự theo `conversationId`; mọi job có lease, retry và dead-letter. Không giữ DB transaction trong lúc gọi AI/provider. Nếu AI đã chạy nhưng kết quả chưa được lưu, hệ thống không gọi lại mù; hội thoại được gắn cờ để nhân viên kiểm tra.
- Outbound được ghi message + job trong cùng transaction. API trả trạng thái `queued`; worker cập nhật `sending` → `sent` / `failed` / `unknown`. `Idempotency-Key` từ client giúp retry HTTP không tạo thêm message. Client tích hợp ngoài phải gửi key ổn định cho mọi lần retry của cùng một thao tác; nếu bỏ header thì compatibility mode không thể bảo đảm chặn bản tin trùng. File/voice client giữ key ổn định trong lần retry.
- Chỉ lỗi chắc chắn retry an toàn (ví dụ HTTP 429 theo adapter) mới được tự retry có backoff. Timeout, mất socket, lỗi 5xx sau khi bắt đầu gửi hoặc worker chết khi trạng thái `sending` chuyển thành `unknown`; không tự gửi lại vì provider có thể đã nhận tin.
- `unknown` cần đối soát với Meta/Zalo/provider hoặc nhân viên kiểm tra trước khi replay. Owner/admin/manager có thể dùng nút đối soát ở từng tin hoặc `POST /api/v1/inbox/messages/{messageId}/reconcile` với `resolution=sent|not_sent`; thao tác này chỉ cập nhật trạng thái, không gửi lại. Chỉ sau khi xác nhận chắc chắn `not_sent`, nhân viên mới chủ động soạn/gửi thành tin mới. Không thể cam kết exactly-once đồng nhất trên mọi Send API; mục tiêu là durable queue nội bộ và chặn retry mù gây gửi trùng.

- Channel credentials được AES-256-GCM mã hóa khi lưu nếu `CHANNEL_CREDENTIALS_ENCRYPTION_KEY` được đặt.
- Messenger/Instagram cần cấu hình callback URL, verify token và Meta app subscription/permission theo tài khoản thật.
- Zalo OA cần cấu hình ứng dụng, webhook và chữ ký theo quy định hiện hành của Zalo.
- Website widget dùng public key; snippet lấy `data-key` từ `/widget.js`. Không bao giờ đưa access token/app secret vào snippet.
- Cần kiểm tra webhook signature, replay/idempotency và chính sách retry bằng credentials sandbox trước khi nhận traffic thật.

### 9. Worker và độ tin cậy

Worker hiện xử lý durable jobs trong Postgres, lease, retry exponential backoff, dead-letter status, cleanup và trial expiry. Monitor bảng:

- `svc_platform.jobs`: `queued`, `processing`, `failed`, `dead`; xem queue age, attempts, `last_error` và conversation đang bị chặn bởi job trước.
- Các thao tác thay đổi trạng thái hội thoại (AI side-effect tools, staff takeover/send, AI enqueue cuối cùng và outbound provider delivery) dùng cùng khóa advisory theo conversation trên PostgreSQL. Lock được giữ qua bước kiểm tra quyền điều khiển và enqueue/gửi để tránh race AI–nhân viên giữa nhiều API/worker instance. PGlite chỉ có mutex trong một process; không dùng PGlite multi-process cho staging/production.
- `svc_inbox.messages`: lọc outbound `delivery_status in ('queued','sending','unknown','failed')`; `unknown` cần đối soát, không retry tự động.
- `svc_platform.ai_usage_events`: theo dõi số record `reserved` quá 10 phút, `unknown`, token/audio và estimated cost theo tenant/model.
- `svc_platform.outbox_events`: pending/retry/processed; `dead_at` đánh dấu sự kiện hết lượt retry. Kiểm tra `last_error` để biết consumer nào chưa được đăng ký.

Outbox là bảng lưu sự kiện bền vững trong PostgreSQL. Worker chỉ đánh dấu `published_at` khi có consumer được đăng ký; sự kiện chưa có consumer sẽ retry và chuyển `dead_at` sau số lần thử tối đa (migration `0042_outbox_dead_letters.sql`) và chỉ worker giữ lease mới được acknowledge/retry (migration `0043_outbox_lease_owner.sql`). Hiện chưa có external broker; consumer nội bộ `inbox.message.received` đã được đăng ký trong worker và chuyển event thành durable job `inbox.process-inbound`. Các job được deduplicate theo message ID và xử lý tuần tự theo conversation. Nếu handler lỗi quá retry budget, event/job chuyển dead-letter; cần monitor và replay có kiểm soát. Đây vẫn là modular-monolith event pipeline trong PostgreSQL, chưa phải event bus phân tán độc lập.

### 10. Production go-live checklist

- [ ] Domain + HTTPS + DNS + `PUBLIC_BASE_URL` đúng.
- [ ] `ALLOWED_ORIGIN` chỉ chứa origin được duyệt.
- [ ] PostgreSQL backup/PITR đã bật và đã thử restore.
- [ ] `STAFF_TOKEN`, CA, channel key và provider keys đã đưa vào secret manager.
- [ ] Platform Admin đã bootstrap bằng CLI.
- [ ] Hai organization thử nghiệm không đọc được dữ liệu của nhau ở API, SQL trực tiếp dưới role runtime, widget, SSE, media và AI retrieval.
- [ ] RLS 0044–0047 chạy thành công trên PostgreSQL staging; kiểm tra `current_user`, quyền `SET ROLE`, `rolsuper`/`rolbypassrls` của `chatos_app`, quyền sở hữu bảng và mọi worker/CLI với đúng system context. Production nên tách credential chạy migration khỏi credential runtime.
- [ ] Owner/admin/manager/agent/viewer được kiểm tra theo đúng quyền.
- [ ] Nếu yêu cầu phân công hội thoại, queue và SLA theo từng agent: triển khai và kiểm thử assignment trước khi bật tính năng này cho khách hàng.
- [ ] Meta/Zalo webhook verify, duplicate event và retry đã test trên provider sandbox; Zalo cần fixture OA thật để xác nhận chữ ký.
- [ ] Worker chạy ổn định; đã test restart khi job processing.
- [ ] AI cost, quota, distributed rate limit và log redaction được theo dõi; model pricing table đã đối chiếu invoice provider; hard budget reserve đã được hiệu chỉnh theo model/tool thật.
- [ ] Webhook duplicate/replay, worker crash ở trạng thái sending, provider 429/5xx/timeout và message `unknown` đã được kiểm thử với sandbox thật.
- [ ] Privacy Policy, Terms, DPA, data retention và incident response được rà soát pháp lý.
- [ ] Có hỗ trợ khách hàng, quy trình hoàn tiền/hủy gói và SLA được công bố.
- [ ] Đã hoàn thành `npm run ci` trên CI với database/test fixtures thật.

### 11. Các hạng mục còn lại trước khi mở bán công khai

1. SaaS payment provider: checkout, webhook signature, idempotency, reconciliation, refunds và invoice state machine.
2. Email transactional provider cho invite, xác minh địa chỉ và billing notices.
3. Broker phân tán nếu cần tách service/scale worker nhiều node.
4. Kiểm thử integration thật với Meta, Instagram, Zalo sandbox và widget từ domain ngoài.
5. Central observability, alerting, SLO, backup restore drills, load test và security penetration test.
6. Quản trị quyền nâng cao (custom roles), export/delete dữ liệu tenant và hỗ trợ compliance.
7. Public marketing/pricing site và onboarding tự phục vụ nếu chọn mô hình self-service sau này.

Không nên mở self-service signup hoặc thu phí thật trước khi các mục 1, 2, 4 và go-live checklist đã được đóng.

---

## Đưa lên mạng (Render + Supabase)

<!-- trước đây: docs/KY-THUAT.md -->

Render chạy web, Supabase giữ toàn bộ dữ liệu (chat, đơn, ảnh, tin thoại). File `render.yaml` đã ghi sẵn cách cài và chạy.

### Bước 1 — Supabase (nơi giữ dữ liệu)
1. Vào https://supabase.com, tạo tài khoản → **New project**.
2. Region: **Singapore**. Đặt mật khẩu database **chỉ gồm chữ và số** (ký tự đặc biệt dễ làm hỏng chuỗi kết nối), lưu lại.
3. Nếu có mục **Data API**, tắt đi (web không dùng).
4. Tạo xong, bấm **Connect** → chọn **Session pooler** → chép chuỗi `postgresql://...`. Thay `[YOUR-PASSWORD]` bằng mật khẩu ở trên.
   Không dùng "Direct connection" nếu môi trường Render của bạn không có IPv6.
5. Vào **Database → Settings → SSL Configuration**, tải CA certificate. Nếu Node không xác minh được chứng chỉ bằng trust store mặc định, mã hóa file PEM sang Base64 (`base64 -w0 prod-ca-2021.crt` trên Linux; PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("prod-ca-2021.crt"))`) và thêm biến `DATABASE_SSL_CA_BASE64` vào Render. App mặc định xác minh chứng chỉ TLS; không tắt xác minh để chữa lỗi kết nối.

### Bước 2 — Render (nơi chạy web + worker)
1. Vào https://render.com, đăng nhập bằng **GitHub**.
2. **New → Blueprint** → chọn repo `Orchestrated-Service-Tech` (cho phép Render đọc repo nếu được hỏi).
3. Blueprint tạo hai service: `yourshearth` (web) và `chatos-worker` (background worker). Cả hai phải dùng cùng `DATABASE_URL` và `DATABASE_SSL_CA_BASE64` nếu CA riêng được yêu cầu.
4. Điền `PUBLIC_BASE_URL`, `ALLOWED_ORIGIN`, `CHANNEL_CREDENTIALS_ENCRYPTION_KEY`, `STAFF_TOKEN`, `DATABASE_URL`; thêm các AI provider keys và Maps key nếu dùng. Xem bảng biến tại `docs/KY-THUAT.md`.
5. Bấm **Apply**. Cần dùng compute plan trả phí cho web và worker chạy liên tục; đừng chuyển dữ liệu khách thật lên cấu hình preview/free.
6. Bootstrap Platform Admin bằng CLI từ máy quản trị có quyền truy cập database (`npm run admin:create`), sau đó tạo organization và owner invitation ở `/platform`. Không có đăng ký công khai.
7. Màn đăng nhập dùng **Tên đăng nhập + Mật khẩu**. Hai tài khoản demo `dang`/`thanh` bị chặn trong production; tạo platform admin và owner thực bằng CLI/lời mời.

**Đừng tạo Postgres trên Render:** bản miễn phí ở đó hết hạn sau 30 ngày.

### Bước 3 — Kiểm tra

Các endpoint vận hành: `/health` (health check), `/robots.txt` và `/sitemap.xml` (sitemap được tạo theo `PUBLIC_BASE_URL` hoặc domain hosting). Sitemap hiện chỉ liệt kê trang gốc vì ứng dụng là một cổng làm việc nội bộ.
1. Mở web: phải thấy trang đăng nhập ChatOS với hai trường **Tên đăng nhập** và **Mật khẩu**; không có nút đăng ký.
2. Đăng nhập, mở một chat, tab Món: có thực đơn.
3. Gửi ảnh và tin thoại, tải lại trang: vẫn còn.

### Giới hạn và lưu ý vận hành
- `render.yaml` dùng compute plan trả phí cho cả web và worker. Kiểm tra giá, region, CPU/RAM và ngân sách hiện hành trong Render trước khi apply Blueprint.
- `KEEP_AWAKE` không thay thế SLA hoặc compute plan; production nên giữ `KEEP_AWAKE=0`.
- Supabase Free có database 500 MB; vì ứng dụng lưu ảnh/tin thoại trong database, dung lượng media cũng chiếm quota DB. Project Free có thể bị pause sau một tuần hoạt động database thấp. Trước khi đưa dữ liệu thật vào sử dụng, cần có kế hoạch backup/restore và theo dõi dung lượng.
- Web API và worker là hai tiến trình riêng, dùng chung Postgres. Chưa scale nhiều web/worker replica trước khi kiểm thử concurrency, rate limit, lock semantics, event idempotency và kết nối DB.
- Đây là modular monolith + worker, chưa phải nhiều microservice độc lập; xem `docs/KY-THUAT.md`.

Khi vận hành thật: dùng compute plan Render trả phí, Supabase plan có backup/retention phù hợp, đặt `KEEP_AWAKE=0`, kiểm tra backup restore định kỳ và giám sát `/health`. Dữ liệu DB không cần đổi schema chỉ vì nâng compute plan.

Tài liệu chính thức: [Render Free instances](https://render.com/docs/free), [Render deploy hooks](https://render.com/docs/deploy-hooks), [Supabase Free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing), [Supabase pricing](https://supabase.com/pricing).

### CI/CD và cập nhật web

GitHub Actions (`.github/workflows/ci-cd.yml`) chạy typecheck, Vitest, frontend syntax, architecture/migration checks và widget build. Render Blueprint đặt `autoDeployTrigger: off`; deployment chỉ được kích hoạt qua deploy hooks sau CI.

1. Trong Render, tạo Deploy Hook cho `yourshearth` và `chatos-worker`.
2. Trong GitHub repo, thêm secrets `RENDER_DEPLOY_HOOK_URL` và `RENDER_WORKER_DEPLOY_HOOK_URL`.
3. Pull Request chỉ validate; merge vào `main` mới kích hoạt deploy sau khi job validate thành công.
4. Kiểm tra `/health`; xác nhận worker log có dòng `started` và bảng `svc_platform.jobs` không tích tụ job failed/dead.

### Biến khác (không bắt buộc)
| Biến | Khi nào cần |
|---|---|
| `PUBLIC_BASE_URL` | Dùng tên miền riêng, vd. `https://chat.example.com`. Trên Render tự lấy địa chỉ `onrender.com`. |
| `ALLOWED_ORIGIN` | Origin frontend được phép; nhiều origin cách nhau bằng dấu phẩy. Production phải khai báo rõ. |
| `CHANNEL_CREDENTIALS_ENCRYPTION_KEY` | Khóa 32-byte Base64/hex dùng mã hóa token Meta/Zalo. Bắt buộc trước khi lưu credential thật. |
| `RENDER_WORKER_DEPLOY_HOOK_URL` | GitHub Actions secret để deploy worker sau CI. |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | Dùng AI khác Gemini. |

Không đưa mật khẩu hay khoá nào lên GitHub hoặc gửi qua chat.

### Giới hạn gửi tin
Mỗi khách 30 tin/phút, mỗi IP 120 tin/phút. Sửa trong `backend/src/svc/inbox/widget-routes.ts`.

---

## Giao diện, màu, theme

<!-- trước đây: docs/KY-THUAT.md -->

*Cập nhật 19/12/2026. File này để lưu: theme đang dùng, file nào nằm ở đâu, và mẫu câu nhờ Claude tạo theme mới.*

### 1. File nằm ở đâu

| Cần tìm | File |
|---|---|
| Màu và giao diện hộp thư (chính) | `frontend/chatos/css/` (biến `--co-*` ở `01-base.css`; mỗi file một phần giao diện) |
| Màu nền trang, thanh đầu trang, font | `frontend/index.html` (khối `:root`, thẻ `theme-color`) |
| Màu khung chat của khách (widget) | `frontend/widget/widget.ts` (biến `colors`) |
| Widget đã build, **không sửa tay** | `frontend/public/widget.js` |
| Logo, icon tab | `frontend/public/brand/chatos-yours-hearth.png`, `frontend/public/brand/chatos-icon.png` |
| Mẫu bill Giáng Sinh (864×1152) | `frontend/public/brand/bill-christmas.png` |
| Toạ độ chữ và QR trên bill | `frontend/chatos/js/14-panel/07-order-bill.js` (`BILL_TEMPLATE`, `BILL_BOX`) |
| Quy tắc cho Claude khi làm dự án | `CLAUDE.md` |
| Prompt theme Claude chuyển động trong Orca | `tools/orca-theme/claude/PROMPT-THEME-CLAUDE.md` |
| Prompt panel trời sáng cho Codex, trời đêm cho Claude | `tools/orca-theme/codex/PROMPT-THEME-CODEX.md` |
| Kiến thức cho AI trả lời khách | `docs/AI-HOC.md` |
| Việc cần làm / nhật ký | `docs/LICH-SU.md` / `docs/LICH-SU.md` |

Ảnh mới của theme (logo, bill, nền) để trong `frontend/public/brand/`, đặt tên dạng `loai-tentheme.png`, ví dụ `bill-tet.png`.

### 2. Theme đang dùng: "Trời xanh – lá xanh"

Font: **Be Vietnam Pro** (400–800).

| Vai trò | Màu | `chatos.css` | `frontend/index.html` | `widget.ts` |
|---|---|---|---|---|
| Thương hiệu | `#1a4fae` | `--co-brand` | `--primary` | `--primary` |
| Thương hiệu phụ | `#1e6fd0` | `--co-brand-2` | `--primary-2` | `--primary-2` |
| Thương hiệu khi rê chuột | `#1858b0` | `--co-brand-hover` | — | `--primary-hover` |
| Nút chính | `#3ba33a` | `--co-accent` | `--accent` | `--accent` |
| Nền nhạt (đang chọn) | `#e0f0fd` | `--co-tint` | — | `--tint` |
| Nền trang | `#eaf5fd` | `--co-canvas` | `--background` | `--background` |
| Chữ chính | `#133a66` | `--co-ink` | `--text` | `--text` |
| Chữ phụ | `#3f5f80` | `--co-sub` | — | `--muted` |
| Tin nhân viên (nền / viền / chữ) | `#cdeaff` / `#8ecbf5` / `#0b2f57` | `--co-staff-*` | — | — |
| Viền | `#cde3f3` | `--co-line` | — | `--border` |
| Thành công (chữ / nền) | `#0b6b38` / `#e6f6ed` | `--co-ok-*` | — | `--success*` |
| Cảnh báo (chữ / nền) | `#8a4b06` / `#fff4e0` | `--co-warn-*` | — | `--warning*` |
| Lỗi (chữ / nền) | `#a12a2a` / `#fdeeec` | `--co-danger*` | — | `--danger*` |

Mặt thẻ khác nhau: `--co-surface` là `#fbfdff`, còn `--surface` của widget là `#fff`.

### 3. Khi đổi theme

1. Đổi màu ở **cả 3 file**: `frontend/chatos/css/01-base.css`, `frontend/index.html`, `frontend/widget/widget.ts`.
2. Tìm thêm màu ghi thẳng, không qua biến: `#2f8f2f` (nút khi rê chuột), `#3d93db` và `#16408f` (dải màu), `#d6eeff` và `#b3defd` (dải màu bong bóng nhân viên), thẻ `theme-color`.
3. Build lại widget: `npm run build:widget`.
4. Kiểm tra: `npx tsc --noEmit -p .` và `npm test`.
5. Chạy `npm run dev`, mở http://localhost:3000, chụp màn hình máy tính và điện thoại.
6. Ghi theme vào mục 5.

### 4. Mẫu câu nhờ Claude

Chép, điền chỗ trong ngoặc rồi gửi:

```
Đọc docs/KY-THUAT.md rồi tạo theme "[tên theme]" cho ChatOS.
- Cảm hứng: [vd. Tết, đỏ – vàng, ấm áp / ảnh đính kèm]
- Màu chính: [mã màu, hoặc "Claude chọn"]
- Phạm vi: [hộp thư / widget / bill / tất cả]
Chỉ đổi màu và ảnh, giữ nguyên bố cục và chức năng. Chữ phải dễ đọc trên nền.
Cho tôi xem bảng màu trước, tôi đồng ý rồi mới giao Codex sửa.
Làm đủ các bước ở mục 3, xong thì ghi vào mục 5.
```

### 5. Danh sách theme

| Theme | Màu chính | Nút | Nền | Ảnh | Trạng thái |
|---|---|---|---|---|---|
| Trời xanh – lá xanh | `#1a4fae` | `#3ba33a` | `#eaf5fd` | `chatos-yours-hearth.png`, `bill-christmas.png` | Đang dùng |

---

## AI đã học gì

<!-- trước đây: docs/KY-THUAT.md -->

*Cập nhật 19/12/2026, số liệu lấy từ code và DB đang chạy. File này chỉ để **xem**. Muốn **dạy** AI thì sửa [`AI-HOC.md`](AI-HOC.md) (xem mục 8).*

> ✅ **Đã có khoá Gemini** (19/12, mô hình `gemini-3.5-flash-lite`): AI chính đọc `AI-HOC.md` và dùng các mục 2–6. Khi Gemini lỗi hoặc báo bận, web tự chuyển sang **AI dự phòng** (mục 7).
>
> AI ở đây **không được huấn luyện lại (fine-tune)**. Mỗi lần trả lời, AI chính nhận kèm "lời dặn" gồm quy tắc, thông tin quán và câu chủ quán dạy, và được phép tra thực đơn, bàn trống, phí ship bằng công cụ. Đổi dữ liệu là AI biết ngay.

---

### 1. Tóm tắt

| AI biết gì | Trạng thái | Lấy từ đâu |
|---|---|---|
| Vai trò, quy tắc, cách nói chuyện | ✅ 9 quy tắc + 5 ví dụ trả lời mẫu | `docs/AI-HOC.md` |
| Tên quán, địa chỉ, giờ mở cửa | ✅ | DB, bảng `properties` |
| Thực đơn + giá | ✅ 10 món | DB `menu_items`, tra bằng công cụ `get_menu` |
| Bàn trống | ✅ 7 bàn | DB `dining_tables`, công cụ `check_tables` |
| Phí ship theo km | ✅ 16.000đ cho 2 km đầu + 5.000đ/km | `SHIP_PRICE` trong `backend/src/svc/shipping/maps.ts`, công cụ `quote_delivery` |
| Câu chủ quán đã dạy | ❌ **0 câu** | DB `kb_chunks` |
| Quy tắc thêm, thông tin thêm, câu hỏi thường gặp do chủ quán ghi | ❌ **còn trống** | 3 mục cuối của `docs/AI-HOC.md` |
| Giảm giá / khuyến mãi | ✅ biết là **không có** | Quy tắc: không giảm giá |

---

### 2. Vai trò

Trợ lý **đặt món online và đặt bàn** của **ChatOS Bistro**. Làm 3 việc:
1. Nhận đơn **mang về**, khách tự đến lấy.
2. Nhận đơn **giao tận nơi** do shipper của quán giao. AI chỉ hỏi đủ thông tin rồi báo nhân viên; nhân viên tự tìm địa chỉ và lên đơn.
3. **Đặt bàn.**

Xưng **"em"**, gọi khách **"anh/chị"**, trả lời bằng **ngôn ngữ của khách**.

---

### 3. Quy tắc đã học (từ `AI-HOC.md`)

1. **Hiểu đúng ý khách trước**: đọc cả đoạn chat ("cái đó", "thêm 1 ly nữa"…), không bám từ khoá.
2. **Luôn trả lời, vui vẻ và hoạt bát**: câu đầu trả lời thẳng (giá, giờ, có hay không), thêm tối đa một câu thân thiện và thường kèm 1 emoji. Tối đa 3 câu ngắn (~45 từ), không mời mua thêm, mỗi lượt hỏi tối đa 1 câu. Khách buồn bực, khiếu nại hay dị ứng thì nhẹ nhàng, không đùa. Khách nói chuyện ngoài lề thì AI tự đáp ngắn gọn, dí dỏm.
3. Không rõ ý khách thì hỏi lại **một** câu ngắn, không đoán.
4. **Không biết thì không đoán**: báo nhân viên (`handoff_to_human`) và nói khách là em sẽ hỏi lại quán.
5. **Món và giá chỉ lấy từ thực đơn.** Không bịa món, giá, khuyến mãi. **Không giảm giá.**
6. **Khách chỉ đang hỏi thì không hỏi tên, SĐT, địa chỉ.** Khách quyết định đặt rồi mới hỏi, từng mục một.
7. **Mỗi đơn, mỗi lượt đặt bàn chỉ tạo 1 lần**, và chỉ sau khi đọc lại, khách xác nhận (code chặn, không chỉ dặn AI). Đặt bàn kèm món thì món thành đơn ăn tại quán. Muốn sửa thì chuyển nhân viên.
8. **Thanh toán**: AI chỉ báo "nhân viên sẽ gửi mã VietQR". AI không tự gửi QR, không hỏi số thẻ hay mật khẩu.
9. **Chuyển nhân viên khi**: khiếu nại, dị ứng hoặc an toàn thực phẩm, đoàn đông hay đặt tiệc, khách muốn gặp người thật.

**Đặt món:** món + số lượng → mang về hay giao → (nếu giao: địa chỉ) → giờ muốn nhận → họ tên → SĐT → đọc lại món (mang về: kèm tổng tiền; giao tận nơi: kèm địa chỉ, không báo tổng) → *"Anh/chị xác nhận đặt đơn này nhé?"* → khách xác nhận rõ ràng mới tạo đơn (đơn giao tận nơi: AI báo nhân viên lên đơn). Khách đưa địa chỉ hay SĐT chưa phải là xác nhận.

**Đặt bàn:** ngày + giờ + số người → kiểm tra bàn trống → báo kết quả → họ tên → SĐT → đọc lại, hỏi xác nhận → khách xác nhận mới giữ bàn.

**Ví dụ trả lời mẫu AI được học:**

| Khách hỏi | ✅ AI trả lời |
|---|---|
| Phở bò bao nhiêu? | Dạ phở bò tái 65.000đ ạ. |
| Quán mở mấy giờ? | Dạ quán mở 07:00–22:00 mỗi ngày ạ. |
| Có giảm giá không? | Dạ hiện quán không có giảm giá ạ. |
| Ship tới Quận 7 bao nhiêu? | Dạ ship tới đó khoảng 9,5 km, phí 54.000đ ạ. *(chưa có địa chỉ cụ thể thì xin địa chỉ)* |
| Cho mình 2 phở bò tái | Dạ 2 phở bò tái, anh/chị lấy mang về hay giao tận nơi ạ? |

---

### 4. Công cụ AI được dùng (7)

| Công cụ | Làm gì |
|---|---|
| `get_menu` | Lấy thực đơn: nhóm, tên món, mô tả, giá |
| `check_tables` | Kiểm tra bàn trống theo ngày, giờ, số người |
| `book_table` | Giữ bàn trống nhỏ nhất đủ chỗ, chỉ sau khi khách xác nhận |
| `quote_delivery` | Tính km từ quán (OpenStreetMap) và phí ship theo địa chỉ khách |
| `create_order` | Lên đơn mang về, server tự tính giá. Đơn giao tận nơi thì chỉ báo nhân viên. Chỉ sau khi khách xác nhận |
| `update_guest_profile` | Ghi lại tên, SĐT, quốc gia, địa chỉ khách nói. Panel chỉ điền khi nhân viên bấm ✦ Tích hợp |
| `handoff_to_human` | Chuyển cho nhân viên, gắn cờ 🔔 "Cần nhân viên" |

---

### 5. Dữ liệu quán AI đang biết

**Thông tin quán:** ChatOS Bistro, 212B/2B Nguyễn Trãi, Cầu Ông Lãnh, Hồ Chí Minh. Mở 07:00–22:00 mỗi ngày. Phí ship 16.000đ cho 2 km đầu, mỗi km tiếp theo 5.000đ (chưa tính được km thì mặc định 16.000đ).

**Thực đơn (10 món):**

| Nhóm | Món | Giá | Mô tả |
|---|---|---|---|
| Món chính | Phở bò tái | 65.000đ | Bánh phở, bò tái, hành, rau thơm |
| Món chính | Cơm gà xối mỡ | 59.000đ | Gà giòn, cơm chiên, dưa leo |
| Món chính | Bún bò Huế | 69.000đ | Nước dùng sả, giò heo, chả cua |
| Món chính | Mì Ý sốt bò bằm | 89.000đ | Spaghetti, sốt cà chua bò bằm |
| Món nhẹ | Gỏi cuốn tôm thịt (3 cuốn) | 45.000đ | Kèm nước chấm tương đậu |
| Món nhẹ | Khoai tây chiên | 39.000đ | Khoai giòn, sốt cà |
| Tráng miệng | Bánh flan caramel | 25.000đ | |
| Đồ uống | Cà phê sữa đá | 35.000đ | Cà phê phin Đà Lạt |
| Đồ uống | Trà đào cam sả | 45.000đ | |
| Đồ uống | Sinh tố bơ | 49.000đ | Bơ sáp Lâm Đồng |

**Bàn (7):** T01, T02 (2 chỗ, trong nhà) · T03, T04 (4 chỗ, trong nhà) · S01 (4 chỗ, sân vườn) · S02 (6 chỗ, sân vườn) · P01 (10 chỗ, phòng riêng).

---

### 6. Câu chủ quán đã dạy

Khi AI gặp câu không có dữ liệu, câu đó vào mục **"❓ Câu cần chủ nhà trả lời"** trên inbox. Chủ quán trả lời 1 lần thì câu trả lời được lưu lại. Lần sau khách hỏi cùng chủ đề, AI dùng đúng câu trả lời đó.

- **Đã dạy: 0 câu.**
- **Đang chờ trả lời: 1 câu.** Đây là câu mình gửi thử ("Phở bò bao nhiêu vậy?"), sẽ mất khi F5.

---

### 7. AI dự phòng (khi Gemini lỗi / báo bận)

Trả lời theo luật cố định trong `mockAgent` (`backend/src/svc/ai/agent.ts`), không đọc `AI-HOC.md`:

| Khách hỏi | AI dự phòng |
|---|---|
| Giờ mở cửa, địa chỉ | Trả lời đúng theo DB |
| Phí ship | Nói cách tính theo km |
| Thực đơn | Gửi thực đơn theo nhóm |
| Đặt món | Hỏi lần lượt: món → mang về hay giao → (giao: địa chỉ) → báo nhân viên lên đơn |
| Đặt bàn | Xin ngày, giờ, số người, đủ thì báo nhân viên |
| Câu khác chưa có dữ liệu | Ghi vào "Câu cần chủ nhà trả lời" và chuyển nhân viên |

⚠️ AI dự phòng hỏi "Phở bò bao nhiêu vậy?" thì chuyển nhân viên thay vì báo giá.

---

### 7b. Thử với Gemini thật (19/12)

| Khách | AI trả lời |
|---|---|
| Phở bò bao nhiêu vậy? | Dạ phở bò tái có giá 65.000đ ạ. |
| Quán mở mấy giờ? | Dạ quán mở 07:00–22:00 mỗi ngày ạ. |
| Có giảm giá không shop? | Dạ hiện quán không có chương trình giảm giá ạ. |
| Quán ở đâu vậy? | Dạ quán ở 212B/2B Nguyễn Trãi, Cầu Ông Lãnh, Hồ Chí Minh ạ. |
| Cho mình 2 phở bò tái với 1 sinh tố bơ | Dạ 2 phở bò tái và 1 sinh tố bơ, anh/chị lấy mang về hay giao tận nơi ạ? |

---

### 8. Muốn dạy AI thêm thì sửa ở đâu

| Muốn dạy | Sửa ở đâu |
|---|---|
| Quy tắc, cách nói chuyện, thông tin thêm (wifi, gửi xe…), câu hỏi thường gặp | **`docs/AI-HOC.md`**, sửa là có hiệu lực ngay |
| Món, giá, mô tả | DB `menu_items` |
| Tên, địa chỉ, giờ mở cửa, tài khoản ngân hàng | DB `properties` |
| Cách tính phí ship | `SHIP_PRICE` trong `backend/src/svc/shipping/maps.ts` |
| Câu trả lời riêng cho câu khách hỏi | Trả lời trong mục **"Câu cần chủ nhà trả lời"** trên inbox |
| Câu trả lời của AI dự phòng | `mockAgent` trong `backend/src/svc/ai/agent.ts` (code) |
