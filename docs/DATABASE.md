# Thiết kế cơ sở dữ liệu ChatOS (ERD)

Mẫu chung cho backend. Lấy từ cấu trúc thật sau khi chạy hết 38 migration trong `backend/supabase/migrations/` (đến `0038_gessage_reactions.sql`, ngày 22/12/2026).

- **Hệ quản trị:** PostgreSQL (Supabase trên web thật; PGlite khi chạy trên máy).
- **Mỗi micro-service một schema riêng** (migration `0036_service_schemas.sql`, xem [MICROSERVICES.md](MICROSERVICES.md)). Service chỉ đọc ghi schema của mình:

| Schema | Service | Bảng |
|---|---|---|
| `svc_auth` | auth | staff_users, staff_sessions |
| `svc_shop` | shop | properties, menu_items |
| `svc_order` | order | orders |
| `svc_booking` | booking | dining_tables, table_bookings |
| `svc_inbox` | inbox | conversations, messages, conversation_summaries, quick_replies, media_files |
| `svc_customer` | customer | guest_profiles, private_files (guest_companions: của bản khách sạn cũ, không còn dùng) |
| `svc_channel` | channel | channel_accounts |
| `svc_ai` | ai | kb_chunks, open_questions, ai_shorthand, review_pairs |
| `public` | bản khách sạn cũ (code đã xoá 22/12/2026) | room_types, rooms, reservations, payments… |

Sơ đồ bên dưới ghi tên bảng không kèm schema; khoá ngoại chéo schema vẫn giữ ở giai đoạn 1.
- **Đổi cấu trúc:** chỉ bằng migration mới `00NN_ten.sql`, thêm tên vào danh sách trong `backend/src/db.ts`. Không sửa migration đã chạy.
- **Quy ước:** khoá chính `id uuid` (dữ liệu nghiệp vụ) hoặc `id bigint identity` (dữ liệu nhiều dòng như tin nhắn); tiền `bigint` theo đồng; giờ `timestamptz`; mọi bảng nghiệp vụ có `property_id` (một quán = một property).

Ký hiệu trong sơ đồ: `||--o{` = một – nhiều, `||--o|` = một – không hoặc một. `PK` khoá chính, `FK` khoá ngoại, `UK` duy nhất.

## 1. ERD phần đang dùng (quán ăn)

```mermaid
erDiagram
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
        text delivery_status "queued, sent, delivered, read, failed"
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

## 2. Từ điển dữ liệu (bảng đang dùng)

Cột in đậm là bắt buộc (`not null`). Xoá một quán (`properties`) thì mọi dữ liệu của quán bị xoá theo (`on delete cascade`).

### properties: thông tin quán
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

### channel_accounts: tài khoản kênh (Fanpage, Instagram, Zalo OA)
| Cột | Kiểu | Ghi chú |
|---|---|---|
| **id** | uuid | |
| **property_id** | uuid → properties | |
| **channel** | text | `messenger`, `instagram`, `zalo` |
| **external_account_id** | text | Page id / OA id; webhook tìm tài khoản theo cột này |
| **display_name** | text | |
| access_token, app_secret, verify_token | text | Bí mật của kênh, không trả ra API |
| **status** | text | `active`, `disabled` |

### conversations: một khách trên một kênh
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

### messages: tin nhắn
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

### guest_profiles: hồ sơ khách (1–1 với conversation)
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

### menu_items: thực đơn
`id` uuid · **property_id** · **category** · **name** · description · **price** bigint · **sort** int · **is_active** boolean.

### dining_tables: bàn
`id` uuid · **property_id** · **code** · **area** · **seats** int · **is_active**.

### orders: đơn món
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

### table_bookings: đặt bàn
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

### staff_users, staff_sessions: đăng nhập nhân viên
| Bảng | Cột | Ghi chú |
|---|---|---|
| staff_users | **id** uuid, **email** (duy nhất), **password_hash**, display_name, created_at | Mật khẩu lưu dạng `scrypt$N$salt$hash`, không lưu mật khẩu gốc |
| staff_sessions | **token_hash** (PK), **user_id** → staff_users, created_at, **expires_at** | Chỉ lưu sha256 của mã phiên; hạn 30 ngày; xoá tài khoản thì phiên bị xoá theo |

### Bảng phụ cho AI và nhân viên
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

## 3. Bảng của bản khách sạn cũ (còn trong DB, code đã xoá)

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

## 4. Quy tắc cho backend

1. **Luôn lọc theo `property_id`** trong mọi truy vấn của nhân viên, kể cả khi đã có `id`.
2. **Tiền là số nguyên đồng** (`bigint`), không dùng số thực.
3. **Giá món lấy từ `menu_items` trên server** lúc lên đơn rồi chụp vào `orders.items`; không tin giá client gửi.
4. **Không tự đổi trạng thái tiền:** `payment_status = 'paid'` chỉ đặt khi nhân viên bấm "Đã nhận tiền".
5. **Thông tin cá nhân** (`guest_profiles`, `orders.guest_phone`, `messages`) chỉ trả qua API có `x-staff-token`.
6. **Đổi cấu trúc** bằng migration mới, viết kiểu `if not exists` để chạy lại không lỗi.
