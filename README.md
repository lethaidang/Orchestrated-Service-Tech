# ChatOS (OSTAI) — tài liệu chung

Mọi tài liệu của dự án nằm trong file này. Ba file riêng vẫn giữ vì máy đọc chúng:

- `docs/AI-HOC.md`: AI đọc mỗi lần trả lời khách. **Muốn dạy AI thì sửa file này.**
- `CLAUDE.md`: quy tắc cho Claude khi sửa code.
- `docs/openapi.yaml`: API dạng OpenAPI 3.1 cho Swagger / Postman.

(`docs/theme-claude/` là theme của công cụ lập trình Orca, không thuộc website.)

<a id="muc-luc"></a>

## Mục lục

| # | Mục | Đọc khi |
|---|---|---|
| 1 | [Giới thiệu và chạy thử](#gioi-thieu) | Lần đầu mở dự án |
| 2 | [Bản đồ dự án: file nào làm gì](#ban-do) | Muốn sửa X thì mở file nào |
| 3 | [Làm việc nhóm](#lam-viec-nhom) | Trước khi sửa code: nhánh, kiểm tra, đưa code lên |
| 4 | [Đưa lên mạng (Render + Supabase)](#dua-len-mang) | Chạy web thật |
| 5 | [Kiến trúc micro-service](#microservices) | 10 service và luật ranh giới |
| 6 | [Cơ sở dữ liệu (ERD)](#database) | Bảng, cột, quan hệ |
| 7 | [API](#api) | Gọi ở đâu, gửi gì, nhận gì, lỗi nào |
| 8 | [AI: đã học gì, dạy thế nào](#ai) | Xem AI biết gì; muốn dạy thì sửa docs/AI-HOC.md |
| 9 | [Giao diện, màu, logo, theme](#giao-dien) | Đổi màu, logo, bill |
| 10 | [Việc cần làm](#viec-can-lam) | Lỗi đang mở, việc tiếp theo |
| 11 | [Nhật ký thay đổi](#nhat-ky) | Đã làm gì, ngày nào |

---

<a id="gioi-thieu"></a>

## 1. Giới thiệu và chạy thử

Hộp thư hợp nhất cho quán F&B: khách nhắn qua Messenger / Instagram / Zalo / widget web, AI trả lời, nhân viên tiếp quản khi cần.

**Thành viên mới:** đọc [mục "Bản đồ dự án"](#ban-do) (file nào làm gì) và [mục "Làm việc nhóm"](#lam-viec-nhom) (cách làm việc nhóm). Mục lục tài liệu: [mục "Mục lục"](#muc-luc).

### Chạy

```bash
npm install
npm run dev            # http://localhost:3000, mở /inbox (bản thử: tải lại trang là xoá chat)
npm start              # bản chính thức, cần STAFF_TOKEN riêng; xem mục "Đưa lên mạng" bên dưới
npx tsc --noEmit -p .  # kiểm tra kiểu
npm test               # test, chạy lần lượt từng file
npm run format         # căn lề code (Prettier)
npm run build:widget   # build khung chat khách → frontend/public/widget.js
```

Cấu hình trong `.env` (mẫu: `.env.example`). Không bao giờ ghi key thật vào `.env.example`.

### Thư mục

| Đường dẫn | Nội dung |
|---|---|
| `backend/src/server.ts` | Cổng chính: khởi động Fastify, đăng ký API, phục vụ trang web |
| `backend/src/svc/<service>/` | 10 micro-service (auth, shop, order, payment, shipping, booking, inbox, customer, channel, ai): logic + API `routes.ts` + cổng `index.ts`. Xem [mục "Kiến trúc micro-service"](#microservices) |
| `backend/src/gateway/` | API gộp dữ liệu nhiều service + ghép file giao diện nhân viên |
| `backend/src/shared/` | Dùng chung: bảo mật, lỗi, sự kiện trực tiếp, kho file |
| `backend/supabase/migrations/` | Cấu trúc database (PGlite khi dev, Postgres khi có `DATABASE_URL`) |
| `backend/tests/` | Test tự động (Vitest) |
| `frontend/index.html` | Trang web |
| `frontend/chatos/js/`, `css/` | Giao diện nhân viên, mỗi file một phần màn hình; server ghép thành `/chatos.js`, `/chatos.css` |
| `frontend/widget/widget.ts` | Khung chat của khách (nguồn) |
| `frontend/public/` | Logo, cờ, `widget.js` (bản build) |
| `docs/` | Tài liệu |
| `.data/` | Dữ liệu local (DB, ảnh), không commit |

### API sửa / thu hồi / xoá tin nhắn

Cần header `x-staff-token`. `:id` là mã tin nhắn.

| API | Tác dụng |
|---|---|
| `PATCH /api/v1/inbox/messages/:id` với `{ "text": "…" }` | Sửa nội dung; khách thấy "Đã chỉnh sửa" |
| `POST /api/v1/inbox/messages/:id/recall` | Thu hồi: xoá nội dung ở cả hai bên |
| `DELETE /api/v1/inbox/messages/:id` | Chỉ ẩn phía nhân viên, khách vẫn thấy |
| `PUT /api/v1/inbox/messages/:id/reaction` với `{ "emoji": "❤️" }` | Thả cảm xúc (`null` để bỏ), tự gửi sang Messenger / Instagram / Zalo |
| `POST /api/v1/chat/messages/:id/reaction` (khung chat web) | Khách thả cảm xúc |

Lỗi: `400` mã tin sai hoặc nội dung trống, `401` thiếu/sai token, `404` không có tin, `409` không được phép (tin của khách, tin đã thu hồi, sửa tin có tệp, tin đã gửi qua kênh ngoài).

Sự kiện SSE: `message.updated` khi sửa / thu hồi, `message.deleted` khi xoá phía nhân viên.

### API chuyển hội thoại (AI ↔ nhân viên)

Mọi API inbox cần header `x-staff-token: <STAFF_TOKEN>` (dev: `demo-staff`).

Mỗi hội thoại có một người xử lý:
- `ai` — AI tự trả lời khách.
- `staff` — AI im lặng, nhân viên trả lời qua `POST /api/v1/inbox/conversations/:id/messages`.

#### Xem ai đang xử lý

```
GET /api/v1/inbox/conversations/:id/handoff
```

#### Chuyển

```
POST /api/v1/inbox/conversations/:id/handoff
Content-Type: application/json

{ "to": "staff", "reason": "Khách muốn đổi đơn" }   // reason tuỳ chọn
{ "to": "ai" }
```

- `to: "staff"` → AI ngừng trả lời. Nếu có `reason`, hội thoại được gắn cờ 🔔 "Cần nhân viên" kèm lý do (tối đa 200 ký tự).
- `to: "ai"` → AI trả lời lại; cờ "Cần nhân viên" được tắt.

Kết quả (cả GET và POST):

```json
{
  "id": "…", "mode": "human", "handled_by": "staff",
  "needs_staff_at": "2026-12-15T12:00:00Z", "needs_staff_reason": "Khách muốn đổi đơn",
  "unread_count": 0, "last_message_preview": "…", "last_message_at": "…"
}
```

Lỗi: `400` khi `to` sai, `401` thiếu/sai token, `404` không có hội thoại.

Mỗi lần chuyển phát sự kiện `conversation.updated` trên `GET /api/v1/inbox/stream` (SSE) để mọi màn hình inbox cập nhật ngay.

Lối tắt cũ vẫn chạy: `POST …/:id/takeover` (= `to: "staff"`), `POST …/:id/release` (= `to: "ai"`).

Ngoài ra AI tự gắn cờ "Cần nhân viên" khi gặp câu nó không trả lời được (không đổi người xử lý); cờ tự tắt khi nhân viên nhắn khách.

---

<a id="ban-do"></a>

## 2. Bản đồ dự án: file nào làm gì

Đọc file này trước khi sửa code. Mỗi file code cũng có 1–3 dòng giải thích ở đầu file.

### 1. Nhìn tổng thể

```
OST AI/
├── backend/                 MÁY CHỦ (TypeScript, Fastify, Postgres)
│   ├── src/
│   │   ├── server.ts        Cổng chính (API Gateway): khởi động, đăng ký API, phục vụ trang web
│   │   ├── db.ts            Kết nối database + chạy migration
│   │   ├── gateway/         API gộp dữ liệu nhiều service + ghép file giao diện
│   │   ├── shared/          Dùng chung: bảo mật, lỗi, sự kiện trực tiếp, kho file
│   │   └── svc/             10 micro-service (mỗi service một thư mục, xem mục 3)
│   ├── supabase/
│   │   ├── migrations/      Cấu trúc database, chạy theo thứ tự số 0001 → 0038
│   │   └── seed.sql         Dữ liệu mẫu cho database mới (tên quán)
│   └── tests/               Test tự động (Vitest), 20 file
├── frontend/                GIAO DIỆN (JavaScript, CSS thuần, không framework)
│   ├── index.html           Trang web: đầu trang, logo, chỗ đặt ChatOS + khung chat
│   ├── chatos/              Giao diện NHÂN VIÊN (hộp thư), tách nhiều file nhỏ (mục 2)
│   │   ├── js/              Server ghép thành /chatos.js
│   │   └── css/             Server ghép thành /chatos.css
│   ├── widget/widget.ts     Khung chat cho KHÁCH trên web quán (nguồn)
│   └── public/              File phục vụ thẳng: logo, cờ, widget.js (bản build, không sửa tay)
├── docs/                    AI-HOC.md (dạy AI), openapi.yaml, theme Orca; tài liệu chung là README.md này
├── package.json             Lệnh chạy: dev, start, test, format, build:widget
├── tsconfig.json            Cấu hình TypeScript
├── vite.config.ts           Build widget khách
├── render.yaml              Cấu hình chạy trên Render (web thật)
├── .env.example             Mẫu biến môi trường (khoá AI, database…), không chứa khoá thật
└── .prettierrc         Quy tắc căn lề code (npm run format)
```

**Không đưa lên GitHub:** `.env` (khoá thật), `.data/` (database và ảnh trên máy), `node_modules/`.

### 2. Frontend: giao diện nhân viên (`frontend/chatos/`)

Giao diện được chia thành nhiều file nhỏ. Khi trang tải, server (`backend/src/gateway/frontend-assets.ts`) **ghép các file theo thứ tự tên** (01, 02, …) thành một file `/chatos.js` chạy trong một hàm chung. Vì vậy:
- Biến và hàm khai báo ở file trước dùng được ở file sau, không cần `import`.
- **Thứ tự file quan trọng.** File mới phải đặt số đúng chỗ, ví dụ `06b-ten.js` hoặc đổi số.
- Bản chạy thử (`npm run dev`) ghép lại mỗi lần tải trang: sửa file rồi F5 là thấy ngay.

#### JavaScript: `frontend/chatos/js/`

| File | Phần giao diện |
|---|---|
| `01-config.js` | Hằng số (kênh, bộ lọc, màu avatar), trạng thái chung `state` |
| `02-helpers.js` | Hàm dùng chung: `el()` tạo thẻ, `icon()`, định dạng giờ, `api()` gọi máy chủ (tự gửi mã đăng nhập), avatar |
| `03-layout.js` | Dựng khung: cột trái (tìm, lọc, danh sách, tài khoản) + khung giữa (đầu chat, tin nhắn, ô soạn) |
| `04-voice-record.js` | Ghi âm tin nhắn thoại |
| `05-layout-mount.js` | Gắn khung vào trang, tạo panel phải, hộp "Câu cần chủ nhà trả lời" |
| `06-conversation-list.js` | Cột trái: vẽ danh sách chat, lọc, tìm, sắp xếp, ⋯ ghim / xoá |
| `07-conversation-view.js` | Khung giữa: mở một chat, đầu chat, vẽ tin nhắn |
| `08-messages.js` | Từng tin: bong bóng, ⋯ sửa / thu hồi / xoá, ☺ thả cảm xúc, tệp, nghe tin thoại, gửi tin |
| `09-live-updates.js` | Cập nhật trực tiếp (SSE): tin mới, đơn / bàn đổi từ máy khác |
| `10-dev-simulator.js` | Bản chạy thử: giả lập khách nhắn |
| `11-login.js` | Màn đăng nhập email + mật khẩu |
| `12-events.js` | Bấm / gõ ở cột trái và khung giữa |
| `13-attachments.js` | Gửi ảnh / tệp cho khách, cuộn xem tin cũ |
| `14-panel/` | Panel phải "Tích Hợp ChatOS", nằm trong hàm `buildInfoPanel()` (bảng dưới) |
| `15-start.js` | Khởi động trang |

**Panel phải: `frontend/chatos/js/14-panel/`.** Các file này là thân của hàm `buildInfoPanel()`. Biến ở đây chỉ dùng trong panel; phần còn lại của trang gọi panel qua `info.show()`, `info.onEvent()`… (khai báo `panelApi` ở file cuối).

| File | Phần |
|---|---|
| `01-countries-phone.js` | Quốc gia, mã điện thoại +84…, dữ liệu từng chat (`forms`) |
| `02-header-quick-replies.js` | Đầu panel (✦ Tích hợp, ⋯) + mẫu trả lời nhanh |
| `03-guest-form.js` | Thẻ tóm tắt AI + ô thông tin khách, chọn mã quốc gia |
| `04-tabs.js` | 4 tab Khách · Món · Giao hàng · Đặt bàn, ghi chú, giỏ món lưu trên máy |
| `05-server-sync.js` | Tải / tự lưu hồ sơ khách, đơn, đặt bàn |
| `06-render.js` | Vẽ lại panel theo tab đang mở |
| `07-order-bill.js` | Tab Món: đơn đã lên, bill QR (vẽ ảnh bill), gửi bill, đã nhận tiền |
| `08-menu-cart.js` | Tab Món: tìm món, chọn món, giỏ, "Lên đơn & tạo QR" |
| `09-delivery.js` | Tab Giao hàng: tìm địa chỉ → bảng địa chỉ · km · phí ship (riêng, không cần đơn) |
| `10-booking.js` | Tab Đặt bàn |
| `11-events.js` | Bấm / gõ trong panel |
| `12-summary-ai.js` | Tóm tắt AI, ✦ Tích hợp, cập nhật trực tiếp, `panelApi` |

#### CSS: `frontend/chatos/css/`

| File | Phần |
|---|---|
| `01-base.css` | **Biến màu `--co-*`**, phông chữ, khung 3 cột |
| `02-conversation-list.css` | Cột trái |
| `03-conversation-view.css` | Cột giữa: tin nhắn, ô soạn, ghi âm |
| `04-panel.css` | Cột phải: thông tin khách, QR, mẫu trả lời |
| `05-small-screens.css` | Máy tính bảng, điện thoại |
| `06-panel-fnb.css` | Đơn món, giao hàng, đặt bàn, bill, 4 tab |
| `07-theme-details.css` | Màu theo logo (vàng, xanh) |
| `08-notes.css` | Ghi chú (tab Món) |
| `09-menu-tab.css` | Tab Món gọn |
| `10-login.css` | Màn đăng nhập |

CSS ghép theo thứ tự nên **file sau đè file trước**. Muốn đổi màu chung thì sửa biến ở `01-base.css`, đừng thêm luật đè ở cuối.

#### Khung chat của khách (widget)

- **Nguồn:** `frontend/widget/widget.ts`.
- **Sau khi sửa phải chạy** `npm run build:widget`. Lệnh này ghi ra `frontend/public/widget.js`; commit cả hai file.
- Trang web gắn widget bằng thẻ `<script src="/widget.js" data-key=… data-mode="inline">` trong `frontend/index.html`.

### 3. Backend: 10 micro-service (`backend/src/svc/`)

Mỗi service một thư mục, cùng một khuôn:

| File trong service | Vai trò |
|---|---|
| `index.ts` | **Cổng vào.** Service khác chỉ import từ đây |
| `routes.ts` | API (đường dẫn `/api/v1/...`) của service |
| các file còn lại | Logic + truy vấn database trong **schema riêng** `svc_<tên>` |

| Service | Lo việc gì | File chính |
|---|---|---|
| `auth` | Đăng nhập nhân viên, phiên 30 ngày | `staff-auth.ts`, `routes.ts` |
| `shop` | Thông tin quán, giờ mở cửa, thực đơn, tính giá | `shop.ts` |
| `order` | Đơn món, trạng thái đơn, đọc món từ lời khách | `order.ts` |
| `payment` | VietQR, bill, gửi QR, đã nhận tiền | `payment.ts`, `vietqr.ts`, `routes.ts` |
| `shipping` | Bản đồ, quãng đường, tiền ship | `maps.ts` (giá ship: `SHIP_PRICE`) |
| `booking` | Bàn trống, giữ bàn | `booking.ts` |
| `inbox` | Chat, tin nhắn, đường đi 1 tin (`pipeline.ts`), tóm tắt, dịch, tin thoại, widget | `pipeline.ts`, `conversation.ts`, `routes.ts` |
| `customer` | Hồ sơ khách | `profile.ts` |
| `channel` | Messenger, Instagram, Zalo, web | `meta.ts`, `zalo.ts`, `routes.ts` |
| `ai` | Trợ lý AI, công cụ AI, AI dự phòng, AI tự học | `agent.ts`, `extract.ts`, `knowledge.ts` |

File phụ trong service (mỗi file có 1–2 dòng giải thích ở đầu):

| File | Làm gì |
|---|---|
| `inbox/message-actions.ts` | Nhân viên sửa / thu hồi / xoá tin, thả cảm xúc (gửi lại kênh nếu được) |
| `inbox/widget-routes.ts` | API cho khung chat trên web quán: cấu hình, khách gửi tin, tải tin mới, thả cảm xúc |
| `inbox/media.ts` | Tệp đính kèm (ảnh, PDF, Word, Excel, tin thoại): lưu và tìm |
| `inbox/transcribe.ts` | Chép lời tin nhắn thoại thành chữ |
| `inbox/translation.ts` | Dịch tin khách nước ngoài sang tiếng Việt và ngược lại |
| `inbox/maintenance.ts` | Dọn dữ liệu chạy 1 lần sau khi cập nhật |
| `inbox/demo.ts` | Chat mẫu cho bản chạy thử (không chạy ở bản chính thức) |
| `channel/types.ts` | Kiểu dữ liệu chung của các kênh (tin đến, cảm xúc, adapter gửi tin) |
| `payment/payment-card.ts` | Lưu ảnh thẻ thanh toán (PNG) thành tệp đính kèm |

Chi tiết từng service, dữ liệu và luật ranh giới: [mục "Kiến trúc micro-service"](#microservices). Bảng database: [mục "Cơ sở dữ liệu"](#database). Mọi API: [mục "API"](#api) và [openapi.yaml](docs/openapi.yaml).

**Ngoài các service:**

| Thư mục / file | Vai trò |
|---|---|
| `backend/src/server.ts` | Khởi động, đăng ký API mọi service, phục vụ `index.html`, `/chatos.js`, `/chatos.css`, `/widget.js`, logo, cờ |
| `backend/src/gateway/composite-routes.ts` | API gộp nhiều service: `GET …/conversations/:id/fnb` (đơn + đặt bàn mới nhất) |
| `backend/src/gateway/frontend-assets.ts` | Ghép `frontend/chatos/js` và `css` |
| `backend/src/shared/security.ts` | So sánh mã an toàn, giới hạn số lần gọi, kiểm tra ngày giờ, chặn tải file nội bộ |
| `backend/src/shared/http.ts` | `staffOnly()` kiểm tra nhân viên, `run()` đổi lỗi nghiệp vụ thành 4xx |
| `backend/src/shared/errors.ts` | `FnbError`: lỗi nghiệp vụ có mã HTTP |
| `backend/src/shared/events.ts` | `broadcast()`: đẩy sự kiện trực tiếp tới trang nhân viên |
| `backend/src/shared/file-store.ts` | Lưu / đọc file trong `.data/` |
| `backend/src/shared/text.ts` | Tạo mã đơn, bỏ dấu tiếng Việt |
| `backend/src/db.ts` | Kết nối database, danh sách migration |

### 4. Muốn sửa X thì mở file nào

| Muốn sửa | Mở file |
|---|---|
| Màu giao diện nhân viên | `frontend/chatos/css/01-base.css` (+ `frontend/index.html`, `frontend/widget/widget.ts` nếu đổi màu chung) |
| Danh sách chat bên trái | `frontend/chatos/js/06-conversation-list.js`, CSS `02-conversation-list.css` |
| Bong bóng tin nhắn | `frontend/chatos/js/08-messages.js`, CSS `03-conversation-view.css` |
| Tab Món / giỏ hàng | `frontend/chatos/js/14-panel/08-menu-cart.js`, CSS `09-menu-tab.css` |
| Bill QR (toạ độ chữ, mẫu ảnh) | `frontend/chatos/js/14-panel/07-order-bill.js` (`BILL_BOX`), ảnh `frontend/public/brand/bill-christmas.png` |
| Tab Giao hàng (tìm địa chỉ, phí ship) | `frontend/chatos/js/14-panel/09-delivery.js` |
| Tab Đặt bàn | `frontend/chatos/js/14-panel/10-booking.js` |
| Màn đăng nhập | `frontend/chatos/js/11-login.js`, CSS `10-login.css` |
| Khung chat của khách | `frontend/widget/widget.ts`, rồi `npm run build:widget` |
| Tài khoản nhân viên | migration mới (xem `backend/supabase/migrations/0034_staff_accounts.sql`) |
| Giá ship | `SHIP_PRICE` trong `backend/src/svc/shipping/maps.ts` |
| Lời dặn / kiến thức của AI | `docs/AI-HOC.md` (sửa là có hiệu lực ngay, không cần sửa code) |
| Công cụ AI (đặt món, đặt bàn…) | `toolDefs` + `executeTool` trong `backend/src/svc/ai/agent.ts` |
| AI dự phòng (khi không có khoá AI) | `mockAgent` trong `backend/src/svc/ai/agent.ts` |
| Cách lên đơn, tính tiền | `backend/src/svc/order/order.ts` |
| Nội dung tin "đã nhận tiền", bill | `PAID_MESSAGE`, `BILL_CAPTION` trong `backend/src/svc/payment/routes.ts` |
| Thực đơn mẫu, tên quán | migration mới; dữ liệu mẫu ở `backend/supabase/seed.sql` |
| Kết nối Messenger / Zalo | `backend/src/svc/channel/meta.ts`, `zalo.ts` |

---

<a id="lam-viec-nhom"></a>

## 3. Làm việc nhóm

Nhóm có nhiều người cùng sửa backend và frontend. Mục tiêu là không giẫm lên code của nhau và không làm hỏng web thật.

### 1. Lần đầu lấy code sau khi sắp xếp lại (22/12/2026)

Ngày 22/12/2026 dự án được chuyển sang 2 thư mục `backend/` và `frontend/`:

| Trước | Bây giờ |
|---|---|
| `src/` | `backend/src/` |
| `tests/` | `backend/tests/` |
| `supabase/` | `backend/supabase/` |
| `index.html` | `frontend/index.html` |
| `public/chatos.js` (một file 1.919 dòng) | `frontend/chatos/js/*.js` (26 file theo từng phần màn hình) |
| `public/chatos.css` | `frontend/chatos/css/*.css` (10 file) |
| `src/widget.ts` | `frontend/widget/widget.ts` |
| `public/` (logo, cờ, widget.js) | `frontend/public/` |
| `src/gateway/fnb.ts` | `backend/src/gateway/composite-routes.ts` |

Ngoài ra toàn bộ code được căn lề lại bằng Prettier.

**Nếu bạn KHÔNG có code đang sửa dở:**

```bash
git checkout main
git pull
npm install
```

**Nếu bạn ĐANG có code sửa dở:**
1. Lưu lại thay đổi của bạn: `git stash`, hoặc commit vào nhánh riêng.
2. Chạy `git pull` rồi `npm install`.
3. Lấy lại thay đổi: `git stash pop`, hoặc `git merge main` vào nhánh của bạn.

Git thường tự nhận ra file đã đổi chỗ. Nếu bị xung đột:
- **File backend** (`src/…`): mở file cùng tên trong `backend/src/…` và sửa lại đúng chỗ đó.
- **`chatos.js` / `chatos.css`**: file cũ không còn nữa.
  - Tìm đoạn mình đã sửa trong [mục "Bản đồ dự án"](#ban-do) mục 2 hoặc bằng tìm kiếm (`Ctrl+Shift+F` trong VS Code).
  - Chép thay đổi sang file nhỏ tương ứng.
- **Chỉ khác về căn lề**: chạy `npm run format` sau khi gộp, rồi kiểm tra lại.

### 2. Mỗi lần làm một việc

```bash
git checkout main && git pull         # lấy code mới nhất
git checkout -b ten/viec-can-lam      # ví dụ: thanh/sua-tab-mon
npm run dev                           # http://localhost:3000, mã nhân viên thử: demo-staff
# ... sửa code ...
npm run format                        # căn lề code
npx tsc --noEmit -p .                 # kiểm tra kiểu: phải không có lỗi
npm test                              # chạy toàn bộ test: phải qua hết
git add <file đã sửa>
git commit -m "Sửa tab Món: ..."
git push -u origin ten/viec-can-lam
```

Sau đó mở Pull Request trên GitHub để người khác xem trước khi gộp vào `main`.

**Không đưa code thẳng vào `main`.** Mỗi lần `main` thay đổi, Render tự cập nhật web thật (https://yourshearth.onrender.com).

### 3. Chia việc để không giẫm chân nhau

- **Frontend** chủ yếu sửa trong `frontend/chatos/js/` và `frontend/chatos/css/`.
  - Mỗi file là một phần màn hình, nên hai người làm hai phần khác nhau sẽ ít khi xung đột.
- **Backend** chủ yếu sửa trong `backend/src/svc/<service>/`.
  - Nên chia việc theo service: một người lo order + payment, một người lo inbox, …
- **Đổi API** (đường dẫn, dữ liệu gửi / nhận):
  - Cập nhật [mục "API"](#api) và [openapi.yaml](docs/openapi.yaml) trong cùng Pull Request.
  - Báo người làm frontend.
- **Đổi database:**
  - Luôn tạo migration mới `backend/supabase/migrations/00NN_ten.sql` và thêm tên vào `backend/src/db.ts`.
  - **Không sửa migration cũ**, vì web thật đã chạy nó rồi.
  - Hai người cùng tạo migration thì thống nhất số thứ tự trước.
  - Cập nhật [mục "Cơ sở dữ liệu"](#database).

### 4. Luật code

- **Service khác chỉ được import qua `index.ts`** của service đó.
  - Mỗi service chỉ đọc / ghi bảng trong schema của mình (`svc_<tên>`).
  - Test `backend/tests/boundaries.test.ts` sẽ báo lỗi nếu vi phạm. Chi tiết: [mục "Kiến trúc micro-service"](#microservices).
- **File mới phải có 1–3 dòng chú thích ở đầu**: file làm gì, thuộc service / màn hình nào.
- **Đặt tên rõ ràng**: theo việc file / hàm làm (`createOrder`, `09-delivery.js`), tránh tên chung chung như `utils`, `helper2`, `new`.
- **Frontend không dùng `import`.** Các file được ghép theo thứ tự tên (xem [mục "Bản đồ dự án"](#ban-do) mục 2).
  - Thêm file mới thì đặt số đúng chỗ.
  - Hiện chữ của khách bằng `textContent` / `el()`, không dùng `innerHTML`.
- **Sửa widget khách** (`frontend/widget/widget.ts`): chạy `npm run build:widget` và commit cả `frontend/public/widget.js`.
- **Không commit `.env`, `.data/`, khoá API, mật khẩu.** Khoá thật chỉ nhập trên Render (mục Environment).

### 5. Quy tắc của chủ quán cho AI và panel "Tích hợp ChatOS"

- Panel chỉ được điền khi nhân viên bấm "✦ Tích hợp". Không bao giờ tự điền.
- QR thanh toán chỉ gửi khi nhân viên tự bấm.
- AI không giảm giá, không bịa thông tin. Thiếu dữ liệu thì nói sẽ kiểm tra lại với quán.
- AI trả lời đúng câu khách hỏi trước. Chỉ hỏi tên / SĐT khi khách đã đặt.

Test tự động kiểm tra các quy tắc này. Test báo lỗi nghĩa là đã làm sai quy tắc: sửa code, đừng sửa test.

### 6. Lệnh hay dùng

| Lệnh | Tác dụng |
|---|---|
| `npm run dev` | Chạy thử trên máy (cổng 3000, tải lại trang là làm lại demo) |
| `npm start` | Chạy như web thật (cần `STAFF_TOKEN` trong `.env`) |
| `npm test` | Chạy toàn bộ test |
| `npx vitest run backend/tests/fnb.test.ts` | Chạy một file test |
| `npx tsc --noEmit -p .` | Kiểm tra kiểu TypeScript |
| `npm run format` | Căn lề toàn bộ code |
| `npm run format:check` | Chỉ kiểm tra căn lề, không sửa |
| `npm run build:widget` | Build khung chat khách ra `frontend/public/widget.js` |

Tài khoản nhân viên trên web thật: đăng nhập bằng email + mật khẩu (hỏi chủ dự án).

---

<a id="dua-len-mang"></a>

## 4. Đưa lên mạng (Render + Supabase)

Render chạy web, Supabase giữ toàn bộ dữ liệu (chat, đơn, ảnh, tin thoại). File `render.yaml` đã ghi sẵn cách cài và chạy.

### Bước 1 — Supabase (nơi giữ dữ liệu)
1. Vào https://supabase.com, tạo tài khoản → **New project**.
2. Region: **Singapore**. Đặt mật khẩu database **chỉ gồm chữ và số** (ký tự đặc biệt dễ làm hỏng chuỗi kết nối), lưu lại.
3. Nếu có mục **Data API**, tắt đi (web không dùng).
4. Tạo xong, bấm **Connect** → chọn **Session pooler** → chép chuỗi `postgresql://...`. Thay `[YOUR-PASSWORD]` bằng mật khẩu ở trên.
   Không dùng "Direct connection": Render không nối được tới địa chỉ đó (chỉ có IPv6).

### Bước 2 — Render (nơi chạy web)
1. Vào https://render.com, đăng nhập bằng **GitHub**.
2. **New → Blueprint** → chọn repo `Orchestrated-Service-Tech` (cho phép Render đọc repo nếu được hỏi).
3. Điền hai ô:
   - `DATABASE_URL`: chuỗi ở bước 1.
   - `GEMINI_API_KEY`: khoá AI trong file `.env` trên máy. Chưa có thì để trống, AI trả lời bằng câu soạn sẵn.
   - `GOOGLE_MAPS_API_KEY` (không bắt buộc): khoá Google Maps để tìm đúng số nhà khi đặt shipper. Để trống thì dùng bản đồ miễn phí OpenStreetMap.
4. Bấm **Apply**, chờ vài phút. Xong sẽ có địa chỉ dạng `https://yourshearth.onrender.com`.
5. Mã đăng nhập nhân viên: mở dịch vụ **yourshearth → Environment → `STAFF_TOKEN`** (Render tự tạo).

**Đừng tạo Postgres trên Render:** bản miễn phí ở đó hết hạn sau 30 ngày.

### Bước 3 — Kiểm tra
1. Mở web: phải thấy ô "Mã nhân viên", không được vào thẳng hộp thư.
2. Đăng nhập, mở một chat, tab Món: có thực đơn.
3. Gửi ảnh và tin thoại, tải lại trang: vẫn còn.

### Giới hạn của bản miễn phí
- Render cho web ngủ sau 15 phút không có ai vào. Web tự gọi chính mình 10 phút một lần để khỏi ngủ (tắt bằng biến `KEEP_AWAKE=0`). Chỉ giữ **một** dịch vụ web, vì một web chạy suốt tháng dùng khoảng 744 trong 750 giờ miễn phí.
- Supabase: 500 MB, gồm cả ảnh và tin thoại. 1 tuần không hoạt động thì bị tạm dừng, vào trang Supabase bật lại.
- Chỉ chạy **một** máy chủ, không nhân nhiều bản.

Khi có vốn: nâng gói Render để web không ngủ, nâng gói Supabase để thêm dung lượng. Dữ liệu giữ nguyên, không phải sửa code.

### Cập nhật web
Đẩy code lên nhánh `main` là Render tự cập nhật.

### Biến khác (không bắt buộc)
| Biến | Khi nào cần |
|---|---|
| `PUBLIC_BASE_URL` | Dùng tên miền riêng, vd. `https://chat.example.com`. Trên Render tự lấy địa chỉ `onrender.com`. Cũng là địa chỉ ghi trong `sitemap.xml`. |
| `ALLOWED_ORIGIN` | Gắn khung chat vào web khác: điền địa chỉ web đó (nhiều web thì cách nhau bằng dấu phẩy). Bản chạy thật **chỉ** cho tên miền của chính web và các web ghi ở đây gọi API; web lạ bị chặn. |
| `DATABASE_CA_CERT` | Bật kiểm tra chứng chỉ khi nối Supabase (xem "Bảo mật kết nối database" bên dưới). |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | Dùng AI khác Gemini. |

Không đưa mật khẩu hay khoá nào lên GitHub hoặc gửi qua chat.

### Giới hạn gửi tin
Mỗi khách 30 tin/phút, mỗi IP 120 tin/phút. Sửa trong `backend/src/svc/inbox/widget-routes.ts`.
Bộ đếm có trần bộ nhớ (10.000 khách/IP cùng lúc): quá thì bỏ người cũ nhất, máy chủ không bị đầy RAM khi bị spam.

### Bắt buộc khi chạy thật
- Thiếu `DATABASE_URL` thì web **không khởi động** (báo lỗi rõ), để không lặng lẽ dùng DB tạm rồi mất hết dữ liệu.
- Thiếu `STAFF_TOKEN` (hoặc vẫn để `demo-staff`) cũng không khởi động.
- Kênh Messenger / Instagram / Zalo chưa có access token thì tin gửi đi báo **lỗi** (bấm gửi lại sau khi kết nối), không giả vờ "đã gửi". Trên máy thì vẫn giả lập để chạy thử.

### Bảo mật kết nối database (TLS)
Kết nối tới Supabase luôn được mã hoá. Để server **kiểm tra chứng chỉ** (chống bị nghe lén giả danh Supabase):
1. Supabase → Project Settings → Database → SSL Configuration → **Download certificate**.
2. Render → Environment → thêm biến `DATABASE_CA_CERT`, dán toàn bộ nội dung file (gồm dòng `-----BEGIN CERTIFICATE-----`).
3. Lưu, Render tự chạy lại. Nhật ký không còn dòng "CHƯA kiểm tra chứng chỉ" là xong.

Chưa đặt biến này thì web vẫn chạy như cũ (mã hoá, chưa kiểm tra chứng chỉ) và nhật ký có cảnh báo. Thêm `?sslmode=verify-full` vào `DATABASE_URL` thì kiểm tra bằng chứng chỉ có sẵn của hệ thống (dùng cho Postgres có chứng chỉ công khai). `sslmode=disable` hoặc `localhost` thì không dùng TLS.

### Tải file từ ngoài (chống SSRF)
Tin thoại / tệp khách gửi qua link chỉ được tải từ `https` công khai. Chặn localhost, mạng nội bộ, IP dành riêng (IPv4 và IPv6, kể cả dạng `::ffff:127.0.0.1`, NAT64, 6to4), link có mật khẩu và chuyển hướng. IP được kiểm tra **ngay lúc kết nối** nên tên miền không thể đổi sang IP nội bộ sau khi kiểm tra (DNS rebinding). Tối đa 25 MB, 30 giây.

### Chạy bằng Docker
```bash
docker build -t chatos .
docker run -p 3000:3000 -e DATABASE_URL=... -e STAFF_TOKEN=... -e GEMINI_API_KEY=... chatos
```
Image chạy bản thật (`NODE_ENV=production`), nên phải có `DATABASE_URL` và `STAFF_TOKEN`. Có sẵn kiểm tra sức khoẻ qua `/version`.

### Kiểm tra tự động (CI)
Mỗi lần đẩy lên `main` hoặc mở pull request, GitHub Actions (`.github/workflows/ci.yml`) chạy: kiểm tra kiểu, kiểm tra định dạng, toàn bộ test (2 phần song song) và build Docker. Xem kết quả ở tab **Actions** trên GitHub.

### Google: robots.txt và sitemap.xml
`/robots.txt` cho Google tìm trang chủ, chặn `/api/`, `/media/` (file khách gửi) và `/inbox`. `/sitemap.xml` liệt kê trang chủ theo `PUBLIC_BASE_URL`.

---

<a id="microservices"></a>

## 5. Kiến trúc micro-service

ChatOS được chia thành **10 service**. Mỗi service có dữ liệu riêng (*service-per-database*) và tự giữ các API của mình. Service này không được đọc dữ liệu của service khác. Cần dữ liệu thì gọi hàm ở cổng `index.ts` của service sở hữu.

**Giai đoạn 1 (đang chạy):**
- Các service vẫn chạy chung một server và một Postgres.
- **Mỗi service có một schema riêng** (`svc_order`, `svc_booking`…), đóng vai trò database riêng của service đó.
- Ranh giới được khoá bằng test `backend/tests/boundaries.test.ts`. Code vi phạm thì test báo lỗi.
- Nhờ vậy, tách một service ra server và database riêng sau này chỉ cần đổi cách gọi hàm, không phải viết lại logic (xem mục 5).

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
- Bảng của bản khách sạn cũ (phòng, đặt phòng, payOS) vẫn còn trong database ở schema `public`, nhưng code đã xoá (22/12/2026): không service nào đọc / ghi các bảng này.

### 2. Danh sách service

| Service | Lo việc gì | Dữ liệu riêng (schema.bảng) | API của service | Gọi tới service |
|---|---|---|---|---|
| **auth** | Đăng nhập nhân viên bằng tên đăng nhập (hoặc email) + mật khẩu, phiên đăng nhập 30 ngày, chặn dò mật khẩu | `svc_auth.staff_users`, `svc_auth.staff_sessions` | `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout` | (không) |
| **shop** | Thông tin quán (giờ mở cửa, tiền ship mặc định, tài khoản ngân hàng), thực đơn, tính giá món ở server | `svc_shop.properties`, `svc_shop.menu_items` | `GET /api/v1/inbox/menu`, `GET /api/v1/inbox/shop` | shipping |
| **order** | Đơn món (mang về / giao / tại quán), trạng thái đơn, trạng thái thanh toán của đơn, đọc món từ lời khách | `svc_order.orders` | `POST /api/v1/inbox/conversations/:id/orders`, `PATCH /api/v1/inbox/orders/:id` | shop, inbox |
| **payment** | Mã VietQR + bill, nội dung chuyển khoản, gửi bill / QR cho khách, đánh dấu đã nhận tiền | (chưa có bảng riêng) | `GET /api/v1/inbox/orders/:id/qr`, `POST …/send-bill`, `POST …/send-qr`, `POST …/paid` | order, customer, shop, inbox |
| **shipping** | Gợi ý địa chỉ, quãng đường từ quán, tiền ship kiểu Grab | (không lưu dữ liệu) | `GET/POST /api/v1/inbox/maps/suggest`, `GET/POST /api/v1/inbox/maps/quote` | ai (chuẩn hoá chữ) |
| **booking** | Bàn của quán, tìm bàn trống, giữ bàn, đổi trạng thái đặt bàn | `svc_booking.dining_tables`, `svc_booking.table_bookings` | `GET /api/v1/inbox/tables`, `POST /api/v1/inbox/conversations/:id/bookings`, `PATCH /api/v1/inbox/bookings/:id` | shop, inbox |
| **inbox** | Hội thoại, tin nhắn, đường đi của một tin (nhận → AI → gửi trả), tóm tắt, mẫu trả lời nhanh, file đính kèm, dịch, chép lời tin thoại, widget chat, sự kiện trực tiếp | `svc_inbox.conversations`, `messages`, `conversation_summaries`, `quick_replies`, `media_files` | 27 API `/api/v1/inbox/conversations…`, `/messages…`, `/quick-replies…`, `/stream`, widget `/api/v1/chat/*`, `/api/v1/widget/config` | ai, channel, customer, order, booking, shop, shipping |
| **customer** | Hồ sơ khách (tên, SĐT, quốc gia, địa chỉ, ghi chú), ảnh giấy tờ (tự xoá đúng hạn) | `svc_customer.guest_profiles`, `guest_companions`, `private_files` | `GET/PUT /api/v1/inbox/conversations/:id/profile` | inbox |
| **channel** | Kết nối Messenger, Instagram, Zalo, web: nhận webhook, kiểm tra chữ ký, gửi tin ra kênh | `svc_channel.channel_accounts` | `GET/POST /api/v1/webhooks/meta`, `POST /api/v1/webhooks/zalo` | inbox |
| **ai** | Trợ lý AI trả lời khách, công cụ đặt món / đặt bàn, đọc chữ viết tắt, học câu trả lời của chủ quán, câu hỏi chờ chủ quán | `svc_ai.kb_chunks`, `open_questions`, `ai_shorthand`, `review_pairs` | `GET /api/v1/inbox/open-questions`, `POST …/:id/answer`, `POST …/:id/send` | inbox, order, booking, shop, customer, shipping |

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

### 5. Giai đoạn 2: tách hẳn từng service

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

---

<a id="database"></a>

## 6. Cơ sở dữ liệu (ERD)

Mẫu chung cho backend. Lấy từ cấu trúc thật sau khi chạy hết 38 migration trong `backend/supabase/migrations/` (đến `0038_gessage_reactions.sql`, ngày 22/12/2026).

- **Hệ quản trị:** PostgreSQL (Supabase trên web thật; PGlite khi chạy trên máy).
- **Mỗi micro-service một schema riêng** (migration `0036_service_schemas.sql`, xem [mục "Kiến trúc micro-service"](#microservices)). Service chỉ đọc ghi schema của mình:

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

### 1. ERD phần đang dùng (quán ăn)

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
| staff_users | **id** uuid, **email** (duy nhất), **password_hash**, display_name, created_at | Mật khẩu lưu dạng `scrypt$N$salt$hash`, không lưu mật khẩu gốc |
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

---

<a id="api"></a>

## 7. API

Tài liệu mô tả mọi API của ChatOS: gọi ở đâu, gửi gì, nhận gì, lỗi nào. Viết từ code thật trong các file `routes.ts` của từng service (`backend/src/svc/*/`, xem [mục "Kiến trúc micro-service"](#microservices)) (bản `26b26ef`, 21/12/2026).

> Bản chuẩn **OpenAPI 3.1** (nhập vào Swagger UI, Postman, Redocly): [`docs/openapi.yaml`](docs/openapi.yaml). Thiết kế cơ sở dữ liệu (ERD): [mục "Cơ sở dữ liệu"](#database).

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
| Hộp thư nhân viên (`/api/v1/inbox/*`) | `x-staff-token: <mã phiên hoặc STAFF_TOKEN>` | Mã phiên từ `POST /api/v1/auth/login` (tên đăng nhập + mật khẩu), hoặc biến `STAFF_TOKEN` trên Render. Bản chạy thử trên máy: `demo-staff` |
| Webhook kênh (`/api/v1/webhooks/*`) | Chữ ký của Meta / Zalo | Meta: `x-hub-signature-256`; Zalo: chữ ký OA |

Sai hoặc thiếu mã → `401 {"error":"Unauthorized"}`.

### 2. Lỗi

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

### 3. Hệ thống

#### `GET /version`
Không cần xác thực. Cho biết web đang chạy bản nào và AI có hoạt động không.

```json
{ "commit": "26b26ef", "ai": "gemini", "last_error": null, "last_ok": "2026-12-21T12:00:00.000Z" }
```

- `ai`: `"gemini"` khi có khoá AI, `"none"` khi chưa có (AI trả lời bằng câu soạn sẵn).
- `last_error`: lỗi gần nhất khi gọi AI, hoặc `null`.

---

### 4. Widget chat của khách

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

### 5. Hộp thư nhân viên

Header: `x-staff-token`.

#### 5.1 Cuộc chat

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
Gửi ảnh / tệp. Body là **dữ liệu tệp thô**, `content-type` là loại tệp (vd. `image/png`). Query: `filename`, `caption`. Tối đa 20 MB. Nhận `201` với tin vừa gửi.

##### `POST /api/v1/inbox/conversations/:id/read`
Đánh dấu đã đọc. Nhận `{ "id", "unread_count": 0, "last_read_at" }`.

##### `POST /api/v1/inbox/conversations/:id/pin`
Gửi `{ "pinned": true }`. Nhận `{ "id", "is_pinned", "last_message_at" }`.

##### `DELETE /api/v1/inbox/conversations/:id`
Xoá cuộc chat. Nhận `{ "deleted": true, "id": "uuid" }`.

##### `POST /api/v1/inbox/conversations/:id/translate`
Dịch câu nhân viên định gửi. Gửi `{ "text": "…", "language": "en" }` (`en` | `ko` | `zh` | `ja`). Nhận `{ "translation": "…" }`.

#### 5.2 Chuyển AI ↔ nhân viên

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

#### 5.3 Sửa / thu hồi / xoá tin

| API | Việc |
|---|---|
| `PATCH /api/v1/inbox/messages/:id` | Sửa nội dung, gửi `{ "text": "…" }` |
| `POST /api/v1/inbox/messages/:id/recall` | Thu hồi (khách cũng không thấy nữa) |
| `DELETE /api/v1/inbox/messages/:id` | Ẩn phía nhân viên (khách vẫn thấy) |
| `PUT /api/v1/inbox/messages/:id/reaction` | Thả cảm xúc như Messenger, gửi `{ "emoji": "❤️" }` (một trong ❤️ 😆 😮 😢 😠 👍); `{ "emoji": null }` để bỏ. Mỗi tin một cảm xúc của quán, tự gửi sang Messenger / Instagram / Zalo của khách. Kênh báo lỗi thì vẫn lưu và trả thêm `channel_error`. Lỗi: `400` cảm xúc lạ, `404` không có tin, `409` tin đã thu hồi |

#### 5.4 Tích hợp AI và hồ sơ khách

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

#### 5.5 Câu trả lời mẫu (⚡ Mẫu trả lời nhanh)

| API | Gửi | Nhận |
|---|---|---|
| `GET /api/v1/inbox/quick-replies` | | `[{ "id": 1, "title": "Wifi", "text": "…", "created_at": "…" }]` |
| `POST /api/v1/inbox/quick-replies` | `{ "title": "Wifi", "text": "Dạ wifi quán là…" }` (`text` bắt buộc, tối đa 2000 ký tự) | `201` + câu mẫu |
| `DELETE /api/v1/inbox/quick-replies/:id` | | `{ "deleted": true }` |

Câu mẫu chỉ được chèn vào ô nhắn; nhân viên tự bấm gửi.

#### 5.6 Câu hỏi AI chưa trả lời được

| API | Việc |
|---|---|
| `GET /api/v1/inbox/open-questions` | Danh sách câu khách hỏi mà AI chưa biết |
| `POST /api/v1/inbox/open-questions/:id/answer` | Chủ quán trả lời `{ "answer": "…" }` → AI học luôn; các câu cùng chủ đề cũng được đóng |
| `POST /api/v1/inbox/open-questions/:id/send` | Gửi câu trả lời đó cho khách (chỉ khi nhân viên bấm) |

#### 5.7 Cập nhật trực tiếp (realtime)

##### `GET /api/v1/inbox/stream`
Server-Sent Events. Giữ kết nối mở, mỗi 25 giây có dòng `: heartbeat`.

```
event: message.created
data: { "id": 5, "conversation_id": "uuid", "role": "guest", "content": "…" }
```

Các sự kiện: `message.created`, `conversation.updated`, `conversation.deleted` (và các sự kiện đơn / tin khác do server phát).

---

### 6. Quán ăn: thực đơn, đơn món, giao hàng, đặt bàn

Header: `x-staff-token`.

Trạng thái dùng chung:

| Loại | Giá trị |
|---|---|
| Hình thức đơn (`fulfillment`) | `takeaway` (mang về), `delivery` (giao), `dine_in` (ăn tại quán) |
| Trạng thái đơn (`status`) | `confirmed`, `preparing`, `ready`, `delivering`, `completed`, `cancelled` |
| Thanh toán (`payment_status`) | `unpaid`, `qr_sent`, `paid` |
| Đặt bàn (`status`) | `booked`, `seated`, `completed`, `cancelled`, `no_show` |

#### 6.1 Thông tin quán

- `GET /api/v1/inbox/menu`: thực đơn, mảng `{ id, name, category, price, … }`.
- `GET /api/v1/inbox/shop`: `{ name, address, open_time: "07:00", close_time: "22:00", delivery_fee, ship_price: { … } }`.

#### 6.2 Đơn món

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

#### 6.3 Bản đồ giao hàng

##### `POST /api/v1/inbox/maps/suggest`
Gửi `{ "q": "383 Nguyễn Trãi" }` (có thể là link Google Maps hoặc toạ độ). Tìm được mọi nước, ưu tiên gần quán. Nhận mảng gợi ý `{ place_id, main, secondary, address, approx? }` (`approx: true` = vị trí ước lượng theo số nhà bạn gõ).

##### `POST /api/v1/inbox/maps/quote`
Gửi `{ "place_id": "…", "address": "…" }`. Nhận `{ address, km, minutes, fee, shop: { lat, lon }, to: { lat, lon } }` (`shop` / `to` để ghim bản đồ).

Xa hơn 50 km (`SHIP_PRICE.maxKm`) hoặc không có đường bộ: `fee: null, out_of_zone: true` (ngoài vùng giao, không tự tính tiền). Ở nước khác thì `km` là đường chim bay, `minutes: null, straight_line: true`.

**Khi bản đồ chặn máy chủ:** cả hai trả `502 { "need": ["https://…"] }`. Trình duyệt tự mở các link đó, rồi gửi lại cùng yêu cầu kèm `"fetched": { "<link>": <json> }`. Tối đa 3 vòng.

(`GET` cùng đường dẫn với query `q` / `place_id`, `address` vẫn chạy nhưng không có cơ chế lấy giúp.)

#### 6.4 Đặt bàn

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

### 7. Webhook kênh (Meta, Zalo gọi vào)

| API | Ai gọi | Ghi chú |
|---|---|---|
| `GET /api/v1/webhooks/meta` | Meta lúc cài webhook | Trả lại `hub.challenge` nếu `hub.verify_token` đúng; sai → `403` |
| `POST /api/v1/webhooks/meta` | Messenger / Instagram | Kiểm chữ ký; nhận `{ "success": true, "processed": 1, "reactions": 0 }`. Sự kiện `message_reactions` (khách thả cảm xúc) lưu vào `guest_reaction` |
| `POST /api/v1/webhooks/zalo` | Zalo OA | Tìm OA theo `oa_id`, kiểm chữ ký; nhận `{ "success": true, "processed": 1, "reactions": 0 }`. Sự kiện `user_reacted_message` lưu vào `guest_reaction` |

Tin khách từ mọi kênh đi chung một đường: lưu tin → AI trả lời (nếu không tạm dừng) → phát sự kiện `message.created`.

---

### 8. Chỉ có ở bản chạy thử (không có trên web thật)

| API | Việc |
|---|---|
| `POST /api/v1/inbox/dev/reset` | Làm lại dữ liệu demo |
| `POST /api/v1/inbox/dev/simulate` | Giả một tin khách: `{ "channel": "zalo", "text": "…", "sender_name": "Khách demo" }` |
| `GET /api/v1/inbox/dev/migrations` | Danh sách migration đã chạy |

### 9. Tệp tĩnh

`GET /` (trang ChatOS), `/chatos.js`, `/chatos.css`, `/widget.js`, `/brand/:name`, `/flags/:name`, `/media/:name` (ảnh / tệp đã gửi trong chat).

---

<a id="ai"></a>

## 8. AI: đã học gì, dạy thế nào

*Cập nhật 19/12/2026, số liệu lấy từ code và DB đang chạy. File này chỉ để **xem**. Muốn **dạy** AI thì sửa [`AI-HOC.md`](docs/AI-HOC.md) (xem mục 8).*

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

---

<a id="giao-dien"></a>

## 9. Giao diện, màu, logo, theme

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
| Prompt theme Claude chuyển động trong Orca | `docs/theme-claude/PROMPT-THEME-CLAUDE.md` |
| Prompt panel trời sáng cho Codex, trời đêm cho Claude | `C:\Users\PC\.orca\codex-sky-tai-lieu\PROMPT-THEME-CODEX.md` (giữ trong Orca, không nằm trong dự án) |
| Kiến thức cho AI trả lời khách | `docs/AI-HOC.md` |
| Việc cần làm / nhật ký | mục "Việc cần làm" / "Nhật ký" trong README.md |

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
Đọc mục "Giao diện" trong README.md rồi tạo theme "[tên theme]" cho ChatOS.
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

<a id="viec-can-lam"></a>

## 10. Việc cần làm

### 🐞 Lỗi & rủi ro đang mở (20/12/2026)

| # | Lỗi / rủi ro | Hậu quả | Cách xử lý đề xuất |
|---|---|---|---|
| L1 | **F5 xoá cả DB đang dùng** (`.data/pglite`) | Bản chạy thử dùng chung DB với dữ liệu thật đã cứu. F5 xoá hết chat thật. 8 chat test tạo ngày 19/12 đã bị xoá khi thử tính năng này; bản sao lưu gần nhất là `.data/pglite-backup-2026-12-19-truoc-8-chat` (trước khi tạo 8 chat đó). | ✅ **Không sửa — chủ dự án chốt 19/12:** đang test nhiều tính năng nên muốn F5 xoá và tạo chat mới. Chỉ xem lại khi cần giữ dữ liệu thật. |
| L2 | F5 xoá luôn **đơn / đặt bàn** tạo từ chat | Mất lịch sử đơn sau mỗi lần tải lại. | Giữ nếu muốn demo sạch; nếu cần giữ đơn thì bỏ bước xoá trong `resetInbox` (`backend/src/server.ts`). |
| L3 | F5 không xoá **ảnh/tệp khách gửi** trên ổ đĩa | Dòng trong DB mất nhưng file vẫn nằm ở `.data/media` → rác dồn dần (đã dọn tay 19/12). | Xoá file theo `storage_path` trước khi xoá chat. |
| L4 | Mở 2 tab, F5 ở một tab | Tab kia vẫn hiện chat cũ (đã bị xoá) tới khi tải lại. | Server phát sự kiện "inbox.reset" để mọi tab tải lại danh sách. |
| L5 | `npx vitest run` mặc định **báo lỗi 10–12 file** | `beforeAll` hết 10 giây do PGlite khởi tạo chậm khi chạy song song — không phải code hỏng. Phải chạy `--no-file-parallelism` (77/77 qua) hoặc `--hookTimeout 120000`. | ✅ **Đã xong 20/12:** dùng `npm test` (đã đặt sẵn chạy lần lượt từng file). Muốn nhanh hơn: chạy 3 cửa sổ với `npx vitest run --no-file-parallelism --shard=1/3`, `2/3`, `3/3` (85/85 qua). |
| L6 | **PGlite hỏng khi tắt server đột ngột** | Đã xảy ra 4/12 và 15/12. | Tắt bằng Ctrl+C; thêm sao lưu DB tự động. |
| L7 | Bảng phí ship (16.000đ 2 km đầu + 5.000đ/km) lấy từ trang tổng hợp | Có thể lệch giá Grab thật. | Kiểm lại trên app Grab, sửa `SHIP_PRICE` trong `backend/src/svc/shipping/maps.ts`. |
| L8 | QR đặt cọc chưa quét thử bằng app ngân hàng | Chưa chắc ra đúng MB 525662611 / số tiền / nội dung. | Tự quét 1 lần. |
| L10 | ~~`.env` chưa có khoá AI~~ | ✅ **Đã xong 19/12:** đã điền `GEMINI_API_KEY`. Thử thật: "Phở bò bao nhiêu vậy?" → "Dạ phở bò tái có giá 65.000đ ạ." | — |
| L9 | ~~Code mới chỉ nằm trên máy này~~ | ✅ **Đã xong 20/12:** nhánh `chatos-cap-nhat-12-2026` đã đẩy lên GitHub. | Gộp vào `main` khi chủ dự án duyệt. |
| L11 | ~~Khung chat web không chống gửi dồn dập~~ | ✅ **Đã xong 21/12:** 30 tin/phút mỗi khách, 120 tin/phút mỗi IP. | — |
| L12 | Thu hồi / sửa tin chỉ có tác dụng với khung chat web | Tin đã gửi qua Messenger, Instagram, Zalo, Telegram vẫn còn bên khách; hai mục bị khoá và ghi lý do. | Tìm hiểu từng kênh có cho thu hồi / sửa qua API không rồi mới làm. |
| L13 | ~~Icon tab in chữ "ChatOST"~~ | ✅ **Đã xong 21/12:** đổi sang `frontend/public/brand/chatos-icon.png`, xoá `chatos-logo.png`. | — |

### ✅ Đã xong

| # | Việc | Kết quả |
|---|---|---|
| — | Menu ⋯ của tin nhắn (20/12) | Thu hồi, chỉnh sửa, xoá phía bạn. Migration `0029_message_actions.sql`, test `backend/tests/message-actions.test.ts`. Commit `ccff35e`. |
| — | Khách gửi tin liên tục (20/12) | Bỏ giới hạn 4 giây, gửi lần lượt đúng thứ tự. Commit `ccff35e`. |
| — | Tin nhân viên màu xanh trời nhạt (20/12) | `frontend/chatos/css/`. Commit `ccff35e`. |
| — | Panel Codex / Claude trong Orca (20/12) | Plugin "Claude & Codex Sky", tài liệu ở `C:\Users\PC\.orca\codex-sky-tai-lieu\PROMPT-THEME-CODEX.md` (giữ trong Orca, không nằm trong dự án). Commit `86a956e`. |
| 2 | Cứu DB cũ | Đã sửa bằng `pg_resetwal`. DB chính `.data/pglite` giờ có **15 hội thoại, 122 tin nhắn, 15 hồ sơ khách** (dữ liệu tới 23:52 ngày 4/12/2026), đã nâng cấp lên migration 0023. |
| 3 | Lưu code hôm nay | Commit `8745a4d`, đã push lên nhánh **`fnb-local`** trên GitHub. |
| 4 | So sánh 2 hướng code | Xem mục "So sánh" bên dưới. |
| — | Xoá `.data` khỏi lịch sử git | `main` và `fnb-local` trên GitHub không còn commit nào chứa `.data`. |
| 1.1 | Chuyển repo sang Private | Đã kiểm tra: repo và 2 commit cũ trả 404 với người ngoài. |
| — | Chuyển sửa bảo mật từ `main` | `backend/src/shared/security.ts`: so sánh token chống đo thời gian, ngày/giờ phải có thật, chặn tải file từ localhost/mạng nội bộ; ID sai định dạng trả 400 thay vì 500. Test: `backend/tests/security.test.ts` (59/59 qua). **Chưa commit.** |
| 1.2 | Gửi yêu cầu GitHub Support | Đã gửi (15/12/2026). Chờ GitHub phản hồi qua email. |
| — | Đổi nhánh chính | `main` trên GitHub = bản F&B (`cc08ccf`). Bản "modernize stack" cũ giữ ở nhánh `modernize-stack`. |
| — | Dọn file tạm | Đã xoá ~760MB file tạm; giữ 2 file backup lịch sử git. |
| — | Dọn project (19/12) | Xoá code khách sạn không còn dùng (`backend/src/services/availability.ts`, `reservations.ts`), `frontend/public/brand/chatos-logo.svg`, `debug.log`; xoá toàn bộ sao lưu DB, `.data/media`, `.data/private`, `.data/payment-cards` (chủ dự án chốt xoá hết — **dữ liệu thật đã cứu từ 4/12 không còn**). Gom 3 file ghi chú vào `docs/`. |

**Còn lại (khi muốn):**
- Khi GitHub Support xác nhận xong: xoá 2 file `.bundle` ở thư mục tạm (chúng chứa lịch sử cũ có `.data`).
- Xoá nhánh `fnb-local` trên GitHub nếu không cần (giờ giống hệt `main`).

`.data/` (không bị git theo dõi) giờ chỉ còn `pglite` — DB chạy thử (F5 xoá và tạo lại chat mẫu).

---

### ⚠️ Việc 1 — BẠN PHẢI TỰ LÀM (cần tài khoản GitHub của bạn)

Repo `github.com/lethaidang/Orchestrated-Service-Tech` **đang công khai**, và GitHub vẫn mở được 2 commit cũ có ảnh riêng tư của khách, ảnh thẻ thanh toán và DB có tên/SĐT/nội dung chat:
`2ef6f8242cf9b60a58254119f45d2cb26afe169c` và `10d0c7cf4e1071272877288e75e42600b49b536e` (commit "refactor: modernize stack…").

#### Bước 1.1 — Chuyển repo sang Private (làm ngay, 1 phút)
1. Mở https://github.com/lethaidang/Orchestrated-Service-Tech/settings
2. Kéo xuống cuối, phần **Danger Zone** → **Change repository visibility** → **Make private**.
3. Gõ tên repo để xác nhận.

#### Bước 1.2 — Nhờ GitHub xoá hẳn commit cũ khỏi bộ nhớ đệm
1. Mở https://support.github.com/contact → chọn mục yêu cầu xoá dữ liệu nhạy cảm (remove sensitive data / cached views).
2. Dán nội dung sau:

```
Repository: lethaidang/Orchestrated-Service-Tech
I accidentally committed private customer data (uploaded images, payment card images,
and a database file) under the .data/ directory. I have rewritten history and
force-pushed so that no branch references these commits anymore.
Please remove the cached views and garbage-collect these unreachable commits:
- 2ef6f8242cf9b60a58254119f45d2cb26afe169c
- 10d0c7cf4e1071272877288e75e42600b49b536e
There are no forks and no pull requests.
```

#### Bước 1.3 — Nếu `.data/private` có ảnh giấy tờ của khách thật
Coi như ảnh đã có thể bị người khác tải trong thời gian repo công khai. Cân nhắc báo cho khách liên quan.

---

### So sánh 2 hướng code trên GitHub

| | `main` (commit 12/12 "modernize stack") | `fnb-local` (bản trên máy này) |
|---|---|---|
| Hướng sản phẩm | Vẫn dựa trên schema khách sạn (phòng, reservations), thêm cột F&B (`dining_time`) | F&B thật: thực đơn, đơn món, giao hàng + shipper, đặt bàn |
| Tính năng mới hôm nay | Không có | API chuyển AI ↔ nhân viên, đặt bàn tự ghim, "Khách đã đến" + ghi chú nội bộ, panel Đơn hàng 3 bước |
| Bảo mật | **Có nhiều sửa tốt**: kiểm chữ ký webhook PayOS, chặn tải file từ IP nội bộ (SSRF), kiểm đường dẫn file, kiểm UUID đầu vào (`backend/src/shared/security.ts`) | Chưa có các sửa này |
| Migration DB | Viết lại từ đầu (0001–0005) → **không dùng được với DB đang có** | 0001–0023, khớp DB đã cứu |
| Thư viện | Mới hơn (PGlite 0.6, TypeScript 7), dùng `bun.lock` | PGlite 0.3, `package-lock.json` |
| Test | 13 file test, chưa chạy kiểm | 14 file, **54/54 qua** |
| File rác | Còn `.backup-*`, `reports/`, ảnh `aistudio`, file `.tmp` | Đã dọn |

#### Đề xuất
1. Lấy **`fnb-local` làm bản chính**: nó chạy được với DB thật, có đủ tính năng F&B và test đều qua.
2. **Chuyển các sửa bảo mật** từ `main` sang (`backend/src/shared/security.ts` và chỗ gọi nó) theo từng phần nhỏ, mỗi phần có test.
3. Sau đó đưa `fnb-local` thành `main` trên GitHub (cần bạn đồng ý vì sẽ thay `main`).
4. Chưa nâng PGlite lên 0.6: phải thử trên bản sao DB trước, vì đổi phiên bản có thể làm DB không mở được.

---

### Ghi chú khác
- Web chạy: `npm run dev` → http://localhost:3000 (nhân viên: `x-staff-token: demo-staff`).
- Khi đưa lên server thật: điền `PUBLIC_BASE_URL`, `ALLOWED_ORIGIN`, đổi `STAFF_TOKEN`.
- Bản sao lưu lịch sử git trước khi xoá `.data` (giữ tới khi xong việc 1, rồi xoá):
  `C:\Users\PC\AppData\Local\Temp\claude\s\279428850027\scratchpad\repo-backup-before-purge.bundle`
  `C:\Users\PC\AppData\Local\Temp\claude\s\279428850027\scratchpad\github-main-before-purge.bundle`

---

<a id="nhat-ky"></a>

## 11. Nhật ký thay đổi

Mỗi ngày một mục, ngày mới nhất ở trên. Ghi: đã làm gì, kết quả, việc còn dở.

---

### 24/12/2026

- **AI chỉ trả lời chuyện của quán**: câu ngoài lề (thời tiết, tình cảm, bài tập, lập trình, tin tức…) xin phép một câu; câu vừa ngoài lề vừa hỏi quán thì trả lời phần quán.
- **AI trả lời như nhân viên thật, giọng nghiêm túc**: ngắn, đúng ý, không văn máy, emoji chỉ ở câu chào / cảm ơn; không tự nhắc mình là AI, bị hỏi thẳng thì không nói dối. Khách tự nói giới tính ("mình là con gái") thì gọi theo. Thêm mục "Hiểu khách quán ăn" trong `docs/AI-HOC.md`.
- **Giao diện**: biểu tượng nét mảnh thay emoji; màu theo logo (xanh bong bóng cho nút chính, vàng ngọn lửa cho điểm nhấn, xanh lá chỉ cho trạng thái); nhãn thông tin khách đậm, rõ.
- **Điện thoại / iPad**: chạm tin nhắn mới hiện nút; khung chat tràn màn hình; chừa tai thỏ; cài được thành app (manifest + biểu tượng 192/512/180).
- **Cấu trúc**: CSS hết khai báo chồng nhau (gộp 41 chỗ, đã so hiển thị 7 màn hình); bỏ câu hỏi khách sạn cũ; gom 12 file tài liệu vào README.md này.
- Kiểm tra: tsc qua, 126/126 test qua, chụp màn hình máy tính, điện thoại, iPad.

### 22/12/2026

#### Bản đồ thế giới ở tab Giao hàng
- Tìm địa chỉ được mọi nước (vẫn ưu tiên quanh quán); dán toạ độ / link Google Maps ở nước nào cũng được.
- Bản đồ Google Maps nhúng (giống hệt Google Maps, miễn phí, không cần khoá): chưa chọn địa chỉ thì thấy vị trí quán; chọn rồi thì chỉ đường từ quán tới khách.
- Đã nhận tiền (đơn giao hàng) → tự sang tab Giao hàng, mã đơn đưa shipper ở đó; shipper giao xong bấm "Đã giao thành công" luôn (tên / SĐT shipper không bắt buộc). Dòng ghim và nhãn danh sách chat chuyển xanh "Đã thanh toán".
- Xa hơn 50 km (sửa ở `SHIP_PRICE.maxKm`) hoặc nước khác: ghi "Ngoài vùng giao — cần kiểm tra lại với chủ quán", không tính tiền, không lên đơn giao được; AI cũng không báo phí.
- Codex làm phần giao diện bản đồ, Claude làm máy chủ, test và gộp.

#### Thả cảm xúc 2 chiều: quán ↔ khách trên mọi kênh
- Khung chat web: khách có nút ☺ cạnh mỗi tin để thả cảm xúc; thấy cảm xúc quán thả sau tối đa 2,5 giây.
- Messenger / Instagram / Zalo: quán thả thì tự gửi sang kênh của khách; khách thả thì webhook lưu lại và nhân viên thấy ngay.
- Bên nhân viên: góc bong bóng hiện cả cảm xúc của khách và của quán; danh sách chat hiện "Khách đã thả ❤️ vào một tin nhắn".
- Migration `0038_guest_reactions.sql` (cột `guest_reaction`, `reaction_at`). API mới `POST /api/v1/chat/messages/:id/reaction`.
- **Chủ quán cần bật:** trong ứng dụng Meta, mục Webhooks, tích `message_reactions` (cả Page và Instagram). Trong ứng dụng Zalo, mục Webhook, bật sự kiện "người dùng thả cảm xúc" (`user_reacted_message`). Chưa bật thì khách thả trên Messenger / Zalo nhân viên không thấy, nhưng chiều quán → khách vẫn chạy.
- Đã thử 2 trình duyệt (khách và nhân viên). 118/118 test qua (thêm 9 test).

#### Thả cảm xúc cho tin nhắn (như Messenger)
- Rê chuột vào tin, bấm ☺ để mở thanh 6 cảm xúc: ❤️ 😆 😮 😢 😠 👍. Cảm xúc hiện ở góc dưới bong bóng. Bấm lại đúng cảm xúc đó, hoặc bấm vào nó ở góc bong bóng, để bỏ.
- Mỗi tin một cảm xúc của quán. Lưu trên máy chủ (migration `0037_message_reactions.sql`, cột `svc_inbox.messages.reaction`), nên mọi máy nhân viên thấy ngay.
- API `PUT /api/v1/inbox/messages/:id/reaction`.
- Đã thử trên trình duyệt. 109/109 test qua (thêm 2 test).

#### Tab Giao hàng chạy riêng, không phụ thuộc đơn
- Tìm địa chỉ → hiện bảng địa chỉ · km · phí ship. Có đơn hay chưa đều dùng được, và không sửa vào đơn, nên hết lỗi "Không tìm thấy đơn" khi đơn trên panel đã cũ.
- Bỏ phần shipper (tên / SĐT shipper, Đặt shipper, chỉnh tiền ship, shipper thu của khách, chép cho shipper) theo ý chủ dự án.
- Lên đơn hay huỷ đơn không xoá địa chỉ đã chọn. Lên đơn vẫn dùng địa chỉ này nếu có (đơn giao tận nơi).
- Đã thử trên trình duyệt: tìm địa chỉ trước khi lên đơn, sau khi lên đơn, và đổi địa chỉ đều đúng. 107/107 test qua.

#### Mẫu trả lời nhanh về lại nút ⋯
- Bỏ khối "⚡ Mẫu trả lời nhanh" trong tab Khách. Mẫu trả lời chỉ còn ở nút ⋯ trên đầu panel, như trước 21/12.
- File CSS đổi tên thành `08-notes.css` (chỉ còn phần ghi chú).
- Đã chụp màn hình kiểm tra. 107/107 test qua.

#### Xoá code của bản khách sạn cũ
- **File đã xoá:**
  - `backend/src/legacy/`: giá phòng, đặt cọc payOS, văn bản thoả thuận.
  - `customer/companions.ts` và `companion-routes.ts` (người đi cùng).
  - `ai/reception.ts`: lễ tân dự phòng cho phòng, không còn chỗ nào gọi tới. Phần còn dùng (đọc lịch sử chat, câu hỏi chờ chủ quán) đã chuyển sang `ai/knowledge.ts`.
  - `backend/supabase/tests/double_booking.sql`.
  - 8 test của bản cũ.
- **Đã gỡ:**
  - Vòng lặp nhả phòng giữ chỗ (30 giây / lần) trong server.
  - Dữ liệu mẫu phòng / dịch vụ trong `seed.sql`.
  - Các biến `PAYOS_*` trong `.env.example`.
  - CSS người đi cùng.
- **Chưa đụng:**
  - Các bảng cũ trong database (schema `public`, `guest_companions`) vẫn còn trên web thật. Xoá bảng là việc không lấy lại được, nên cần chủ dự án đồng ý trước.
  - Migration cũ giữ nguyên, vì web thật đã chạy chúng.
- **Kiểm tra:**
  - Kiểm tra kiểu không lỗi; 107/107 test qua.
  - Màn hình giống trước.

#### Sắp xếp lại dự án cho nhóm 5 người (backend / frontend)
- Chia thành 2 thư mục:
  - `backend/` gồm `src`, `tests`, `supabase`;
  - `frontend/` gồm `index.html`, giao diện nhân viên `chatos/`, khung chat khách `widget/`, file tĩnh `public/`.
- Tách giao diện nhân viên thành nhiều file theo từng phần màn hình:
  - `chatos.js` (1.919 dòng) → 26 file trong `frontend/chatos/js/`;
  - `chatos.css` → 10 file trong `frontend/chatos/css/`.
  - Server ghép lại khi tải trang (`backend/src/gateway/frontend-assets.ts`).
  - Đã chụp màn hình so trước / sau: giống hệt (chỉ khác đồng hồ).
- Mỗi file code có chú thích đầu file.
- Đổi tên `gateway/fnb.ts` → `gateway/composite-routes.ts`.
- Căn lề toàn bộ code bằng Prettier (`npm run format`).
- Test mới `backend/tests/frontend.test.ts` kiểm tra file ghép đúng cú pháp và đủ mọi file nguồn.
- Tài liệu mới:
  - `docs/README.md` (mục lục);
  - `docs/CAU-TRUC-DU-AN.md` (file nào làm gì);
  - `docs/LAM-VIEC-NHOM.md` (cách lấy code sau khi sắp xếp, tạo nhánh, luật code).
- Sửa mọi đường dẫn cũ trong tài liệu.

#### Chia ChatOS thành micro-service, mỗi service một database riêng
- 10 service trong `src/svc/`: auth, shop, order, payment, shipping, booking, inbox, customer, channel, ai. Mỗi service tự giữ logic, API (`routes.ts`) và cổng `index.ts`; service khác chỉ được gọi qua cổng này.
- Database: mỗi service một schema riêng (`svc_order`, `svc_booking`…), migration 0036 chuyển bảng về đúng service. Bản khách sạn cũ giữ ở `public` (`src/legacy/`).
- Bỏ hết truy vấn chéo: ví dụ payment hỏi order và customer thay vì join bảng; danh sách chat lấy hội thoại ở inbox rồi hỏi theo lô đơn / đặt bàn / hồ sơ khách.
- Gateway (`src/server.ts` + `src/gateway/`) không đọc database, chỉ định tuyến và gộp dữ liệu.
- Test `tests/boundaries.test.ts` khoá ranh giới (service đọc bảng của service khác → test báo lỗi). Tài liệu: `docs/MICROSERVICES.md`.
- Giai đoạn 2 (tách hẳn ra server / database riêng) đã có lộ trình trong tài liệu; chưa làm vì tốn thêm tiền máy chủ.

---

### 21/12/2026

#### Tab Giao hàng chỉ còn ô tìm địa chỉ
- Theo chủ dự án: nhân viên tự tìm địa chỉ và đặt shipper. Đơn chưa có địa chỉ thì tab Giao hàng không nhắc "Đơn … chưa có địa chỉ giao" nữa.

#### AI tự học chữ viết tắt mới + tự tra đơn / bàn của khách
- Công cụ `learn_shorthand`: gặp chữ viết tắt / viết sai mới mà hiểu chắc (vd. "kb" = không biết, "zìa" = về), AI lưu vào bảng `ai_shorthand` (migration 0033); từ đó cả AI lẫn bộ trả lời dự phòng hiểu ngay. Chỉ lưu chữ có thật trong tin khách vừa gửi, 1 chữ, nghĩa ngắn.
- Công cụ `my_orders`: khách hỏi đơn / bàn của mình → tra trạng thái thật. Code tra sẵn và đưa cho AI; AI nói "đang làm / đang giao / đã nhận tiền" trái hệ thống thì `fixStatusClaims` thay bằng câu đúng.
- Thêm chữ lóng có sẵn: thui, nka, lém, mih, mag, kb, bik, hum, dzui….
- `/version` báo thêm AI đang dùng (gemini / none) và mã lỗi AI gần nhất, để tìm lỗi trên web thật.

#### Tập AI trả lời khách (thử thật ~60 tình huống với Gemini) + xưng anh/chị theo tên
- Xưng hô theo tên (ý chủ quán): tên rõ nam → "anh" (Tuấn, Hùng, có "Văn"), rõ nữ → "chị" (Lan, Hương, có "Thị"), tên dùng cho cả hai (Minh, Anh, Linh, Hà, Khánh…) → "anh/chị". Khách tự xưng ("a muốn…", "c lấy…") thì theo khách. Tên lấy từ hồ sơ / tin "tên + SĐT" / "tên X" / tên Zalo (`titleFor`, `selfTitle`, `nameNextToPhone`).
- Chỉ lên đơn / giữ bàn khi tin cuối của khách là lời đồng ý thật (`guestSaysYes`): trước đây khách chỉ gửi thêm tên sau khi AI đọc lại đơn là AI lên đơn luôn.
- Chặn SĐT sai (`validPhone`: 10 số bắt đầu 0, hoặc +84), chặn báo phí ship cho cả quận (`vagueAddress`).
- Giờ mơ hồ ("mai 7h") → AI hỏi sáng hay tối (`ambiguousHour`). Sửa lỗi đọc "7h còn" thành "7 giocon".
- Gemini quá tải (503) → hỏi lại sau 1,5 giây rồi hỏi mẫu dự phòng gemini-3.1-flash-lite (`geminiGenerate`, đổi bằng LLM_BACKUP_MODEL) trước khi dùng câu soạn sẵn (câu soạn sẵn không hiểu ngữ cảnh).
- Bài học thêm trong `docs/AI-HOC.md`: không khen vị / không gian quán, không bịa cách thanh toán / thời gian làm món, dị ứng nói rõ theo tên + mô tả món, hỏi đường thì gửi địa chỉ + link Google Maps, câu "hỏi lại quán" nhắc đúng điều khách hỏi.

#### AI học cách trả lời khách + đọc chữ viết tắt
- `docs/AI-HOC.md` thêm mục "Đọc tin khách viết tắt, không dấu, gõ sai" (bảng ko/dc/j/z/bn/mik/sđt/7h30/20k…, tên món không dấu, ví dụ) và "Mẫu trả lời khách" (gợi ý món, khách giục, khiếu nại, huỷ/đổi, xin giảm giá, chào tạm biệt). AI luôn trả lời có dấu, không bắt chước viết tắt.
- Bộ trả lời theo luật (khi chưa có khoá AI) và bộ dò khiếu nại cũng hiểu chữ viết tắt (`expandShort` trong `src/services/extract.ts`).
- Tin khách viết tắt / không dấu: AI thật nhận kèm bản đã giải nghĩa và danh sách món trong thực đơn khớp với tin (`menuMatches`), để không bảo "quán không có" món đang bán (thử thật: "cf sua da" trước đây bị trả lời là không có).

#### Trình duyệt luôn lấy bản giao diện mới
- Trang, `chatos.js`, `chatos.css`, `widget.js` gửi `cache-control: no-cache`: trước đây trình duyệt có thể giữ file cũ nên sửa xong trên web mà máy nhân viên vẫn chạy bản cũ.

#### Bản đồ chặn máy chủ Render → trình duyệt lấy giúp
- Photon và Nominatim chặn máy chủ Render nên trên web thật vẫn báo "Bản đồ đang bận". Giờ máy chủ báo lại link chưa lấy được, trình duyệt của nhân viên (mạng quán không bị chặn) lấy giúp rồi gửi lại (`withBrowserHelp`, POST `/maps/suggest` và `/maps/quote`).

#### Tìm vị trí giao hàng chính xác mà vẫn miễn phí
- Dán link Google Maps (kể cả link rút gọn maps.app.goo.gl khách gửi) hoặc toạ độ vào ô tìm → lấy đúng điểm ghim, km tính từ đó. Không cần khoá, không tốn tiền.
- Gõ số nhà mà bản đồ chưa có → ước lượng vị trí giữa 2 số đã biết gần nhất cùng dãy chẵn/lẻ (vd. 375 và 391 → 383).

#### Sửa lỗi "Bản đồ đang bận" trên web thật
- Photon (dịch vụ tìm địa chỉ miễn phí) hay chặn máy chủ dùng chung như Render. Giờ lỗi thì thử lại 1 lần rồi tìm bằng Nominatim (cũng OpenStreetMap); nhật ký Render ghi rõ dịch vụ nào lỗi, mã gì.

#### Bản đồ Google cho phần giao hàng
- Có `GOOGLE_MAPS_API_KEY` (bật Places API (New) + Routes API) thì ô tìm địa chỉ dùng Google: đúng số nhà như app Grab, km tính theo đường xe máy. Không có khoá hoặc khoá lỗi thì tự quay về OpenStreetMap.

#### Tìm địa chỉ giao hàng đúng hơn
- OpenStreetMap thiếu phần lớn số nhà ở VN và chưa biết tên quận cũ (gõ "142 Lê Lợi" ra "125 Lê Lợi", "25 Lê Thánh Tôn" ra "25 Lê Duẩn"). Giờ gõ số nhà + tên đường thì gợi ý đầu là đúng chữ đã gõ, km tính gần đúng theo con đường đó; gợi ý sai tên đường bị bỏ (`suggestPlaces` trong `src/services/maps.ts`).

#### Nút "🤖 AI trả lời tiếp"
- Nhân viên nhắn khách thì AI tạm dừng 10 phút, chat chuyển hẳn cho nhân viên thì AI dừng tới khi được gọi lại. Nút ở đầu khung chat (chỉ hiện lúc AI đang dừng) cho AI trả lời tiếp ngay; khách đang chờ thì AI trả lời luôn tin cuối (`replyAsAi`, cột `ai_resumed_at`).

#### Web không ngủ trên Render miễn phí
- Web tự gọi địa chỉ công khai của mình 10 phút một lần (`src/server.ts`), nên khách không phải chờ web thức dậy. Tắt bằng `KEEP_AWAKE=0`.

#### AI làm nhân viên booking F&B
- Thi thử bằng Gemini thật, sửa các lỗi lộ ra: tạo đơn trùng khi khách nói "chốt" (so món theo thực đơn), đặt bàn kèm món mà món không được lưu (`book_table` nhận `items`, tạo đơn ăn tại quán), giữ bàn / lên đơn khi khách chưa xác nhận (`guestConfirmed`), đoán giới tính theo tên.
- Hết bàn, ngoài giờ, món không có: AI nhận được lý do để mời khách chọn lại. Đơn AI lên xong thì gắn cờ nhắc nhân viên gửi QR.

#### AI vui vẻ, luôn trả lời khách
- Theo chủ dự án (thay cho quy tắc "không biết → im lặng"): AI đáp mọi tin nhắn bằng giọng vui vẻ. Chuyện ngoài lề thì tự đáp ngắn; câu về quán mà chưa có dữ liệu thì nói sẽ hỏi lại quán và gắn cờ "Cần nhân viên". Khách khiếu nại, dị ứng thì nhẹ nhàng, không đùa. Vẫn không bịa, không giảm giá.

#### ✦ Tích hợp chọn sẵn món vào giỏ
- Theo chủ dự án (thay cho quy tắc "lên món làm tay"): bấm ✦ Tích hợp, AI đọc chat và điền giỏ ở tab Món. Không ghi đè món nhân viên đã chọn, không chọn lại món đã lên đơn. Lên đơn, gửi QR, địa chỉ giao và shipper vẫn do nhân viên làm.

#### Bill QR chỉ tính tiền món, tiền ship riêng
- Theo chủ dự án: QR và tổng thanh toán chỉ gồm tiền món, không địa chỉ, không phí ship. Tiền ship shipper thu riêng (đơn đã trả tiền món thì shipper chỉ thu ship).
- Đơn đã thanh toán vẫn tìm / đổi được địa chỉ giao để đặt shipper. Bỏ hẳn nút "✓ Khách đã nhận món". Đơn cũ chưa gửi QR được tính lại (`0031_total_food_only.sql`).

#### AI không tự lên đơn giao tận nơi
- Theo chủ dự án: khách chốt đơn giao thì AI gắn cờ "Cần nhân viên" kèm món, địa chỉ, tên, SĐT và báo khách chờ xác nhận. Nhân viên tự lên đơn. Đơn mang về AI vẫn lên được; khách hỏi phí ship AI vẫn trả lời.

#### Chạy miễn phí trên Render + Supabase
- Thêm `render.yaml`. Khi dùng Postgres, ảnh / tệp / tin thoại nằm trong DB (migration `0030_files_in_db.sql`), nên web ngủ không mất. Chạy trên máy vẫn lưu trong `.data`.
- Sửa các chỗ không chạy được với Supabase: quyền `auth.*`, số thứ tự tin trả về dạng chữ, mã hoá đường truyền, web sập khi DB ngắt kết nối. Bật RLS cho mọi bảng.
- Đã thử qua giao thức Postgres với quyền giới hạn như Supabase. Chưa thử trên Supabase và Render thật.

#### Chuẩn bị đưa web lên mạng
- Thêm `npm start`: luôn chạy bản chính thức, từ chối mã `demo-staff`. Hướng dẫn: `docs/DUA-LEN-MANG.md`.
- Sửa lỗi thực đơn trống ngay sau lần đăng nhập đầu tiên.
- Giới hạn gửi tin của khách: 30 tin/phút mỗi khách, 120 tin/phút mỗi IP.
- Cập nhật thư viện có lỗ hổng (`@fastify/static` 11, `cross-spawn`). Icon tab dùng biểu tượng mới.

#### Sửa câu trả lời mẫu
- Bấm câu mẫu giờ đưa nội dung vào ô soạn tin, con trỏ nằm sẵn để sửa rồi tự gửi. Trước đó bấm không có gì xảy ra vì panel có hàm trùng tên với ô soạn tin.
- Đã thử trên Chrome cỡ máy tính và điện thoại; 85/85 test qua.
- File: `public/chatos.js`.

---

### 20/12/2026

#### Tóm tắt hôm nay
| Việc | Trạng thái |
|---|---|
| Lưu toàn bộ code web ChatOS (44 file) và theme Claude / Codex (27 file) | ✅ Commit `8025020`, `86a956e` |
| Panel trời sáng cho Codex, trời đêm cho Claude trong Orca | ✅ Đã cài, đã commit |
| Dọn tài liệu: prompt theme vào `docs/theme-claude/` và `docs/theme-codex/`, sửa lại link | ✅ Đã commit |
| Bong bóng tin nhân viên màu xanh trời nhạt | ✅ Commit `ccff35e` |
| Menu ⋯ của tin nhắn: thu hồi, sửa, xoá phía bạn | ✅ Commit `ccff35e` |
| Khách gửi tin liên tục, bỏ giới hạn 4 giây | ✅ Commit `ccff35e` |

Tất cả nằm trên nhánh `chatos-cap-nhat-12-2026`, đã đẩy lên GitHub; chưa gộp vào `main`.

Kiểm tra: tsc qua, **85/85 test qua**, thử thật trên trình duyệt. Việc còn mở: `docs/VIEC-CAN-LAM.md`.

#### Logo mới trên thanh đầu trang
- Góc trái: logo "ChatOS by Yours Hearth" thay logo cũ in sai chữ "ChatOST". Góc phải: logo Yours Hearth. Cả hai nền trong suốt; màn hình nhỏ chỉ hiện biểu tượng.
- Nhãn "Trợ lý AI · Trực tuyến" có nền xanh đậm cho dễ đọc; dời mây khỏi chữ.
- Còn lại: icon trên tab trình duyệt vẫn là `chatos-logo.png` cũ.
- File: `index.html`, `public/brand/chatos-yours-hearth.png`, `public/brand/yours-hearth.png`.

#### Voice, đính tệp và nút Tích hợp màu cam
- Icon nét mảnh mới cho đính tệp và voice. Khi ghi âm có thanh riêng: huỷ, đồng hồ, sóng âm theo micro thật, gửi. Tin thoại có trình phát mới, tua được.
- Sửa lỗi: tệp chọn cho khách này không còn gửi nhầm sang khách khác (mỗi hội thoại một khay); Enter hai lần không gửi trùng; gửi voice lỗi thì giữ bản ghi để gửi lại; micro không bị bật mãi khi bấm hai lần; tin mới tới không ngắt tin thoại đang nghe.
- Nút **✦ Tích hợp** và tab ChatOS trên điện thoại chuyển sang màu cam.
- Kiểm tra: 85/85 test, 31 tình huống trên Chrome với micro giả. Chưa thử micro thật, Safari/iPhone, Messenger/Zalo thật. Khung chat của khách trên web vẫn dùng trình phát cũ.
- File: `public/chatos.js`, `public/chatos.css`. Nhánh `voice-dinh-tep-dat-ban`.

#### Làm lại phần Đặt bàn
- Tab Đặt bàn: form màu cam vàng; giữ bàn xong hiện **phiếu "Đặt bàn thành công"** kiểu vé. Khách chat web cũng thấy phiếu khi AI giữ bàn; nhân viên tự giữ bàn thì không tự nhắn cho khách.
- Đầu khung chat không còn dòng đặt bàn; nhãn giờ đặt trong danh sách chat vẫn giữ.
- Nút **Khách đã đến** / **Khách huỷ** (có hỏi lại) ghi chú vào đoạn chat, chỉ nhân viên thấy: xanh khi đến, đỏ khi huỷ.
- File: `public/chatos.js`, `public/chatos.css`, `src/widget.ts`, `public/widget.js`, `src/services/fnb.ts`, `tests/fnb.test.ts`. Nhánh `voice-dinh-tep-dat-ban`.

#### Khách gửi tin liên tục, bỏ giới hạn 4 giây
- Bỏ giới hạn 4 giây ở cả máy chủ (xoá `src/services/send-cooldown.ts`) và khung chat khách. Nút gửi không bị khoá lúc chờ AI; tin hiện ngay, rồi gửi lần lượt theo đúng thứ tự. Một tin lỗi mạng không làm kẹt tin sau.
- Sửa thêm: tin nhân viên gửi sát lúc AI trả lời có thể không hiện bên khách (đã tái hiện được, giờ hiện đủ). Dấu "đang trả lời…" luôn nằm cuối đoạn chat.
- Không đổi: nhân viên vừa nhắn thì AI nghỉ 10 phút, trừ chat đã gửi QR thanh toán.
- Rủi ro: khung chat web không còn lớp chống gửi dồn dập (L11 trong `docs/VIEC-CAN-LAM.md`).
- File: `src/routes/api.ts`, `src/widget.ts`, `public/widget.js`, `tests/routes.test.ts`. Đã commit `ccff35e`.

#### Bong bóng tin nhân viên màu xanh trời nhạt
- Nền `#cdeaff` (chuyển màu `#d6eeff` → `#b3defd`), viền `#8ecbf5`, chữ `#0b2f57`. Tin gửi lỗi vẫn nền đỏ nhạt để dễ nhận ra.
- File: `public/chatos.css`. Đã commit `ccff35e`.

#### Menu ⋯ cho từng tin nhắn
- Rê chuột vào bong bóng chat → ⋯ → **Thu hồi tin nhắn**, **Chỉnh sửa tin nhắn**, **Xoá phía bạn**. Tin của khách chỉ có "Xoá phía bạn".
- Thu hồi: xoá hẳn nội dung, hai bên thấy "Tin nhắn đã được thu hồi", AI không đọc tin đó nữa. Sửa: hai bên thấy "Đã chỉnh sửa". Xoá phía bạn: chỉ ẩn bên nhân viên, khách vẫn thấy.
- Câu AI đã học từ tin nhắn cũng đổi theo khi sửa và bị xoá khi thu hồi (chỉ với câu học từ hôm nay trở đi).
- Giới hạn: tin đã gửi qua Messenger / Instagram / Zalo / Telegram thật thì không thu hồi hoặc sửa được từ ChatOS; hai mục đó bị khoá và ghi lý do. Không sửa được tin có ảnh hoặc tệp.
- File: `src/services/message-actions.ts`, `supabase/migrations/0029_message_actions.sql`, `src/routes/inbox.ts`, `src/routes/api.ts`, `src/widget.ts`, `public/chatos.js`, `public/chatos.css`. Test: `tests/message-actions.test.ts`. Đã commit `ccff35e`.

#### Panel trời sáng cho Codex, trời đêm cho Claude (plugin Orca, không thuộc code web)
- Plugin "Claude & Codex Sky" có hai panel ở thanh bên phải của Orca, cài ở `C:\Users\PC\.orca\codex-sky`.
- **Codex:** trời sáng, mặt trời, mây bay tách rời, nhân vật đám mây tím `>_`. Làm xong thì tỏa nắng, hoa rơi, dòng "Chúc mừng bạn đã hoàn thành!", không pháo hoa.
- **Claude:** trời đêm; làm xong thì có pháo hoa, trăng, mây và sao giữ nguyên.
- Sửa lỗi panel kẹt ở "đang làm" khi phiên còn lệnh chạy nền (vd. `npm run dev`): giờ theo trạng thái riêng của agent.
- Chuyển plugin từ nạp kiểu dev sang **cài chính thức** để dùng lâu dài; quyền giữ nguyên (chỉ đọc workspace và trạng thái agent). Chưa thử tắt mở lại hoặc cập nhật Orca.
- Đã thử với Codex và Claude thật từ lúc làm tới lúc xong. Chưa thử lúc bấm dừng và lúc agent chờ trả lời.
- Prompt, ảnh, cách cài lại, bảng chỉnh nhanh: `docs/theme-codex/PROMPT-THEME-CODEX.md`. Đã commit `86a956e`.

---

### 19/12/2026

#### Theme Claude chuyển động trong Orca (mod `sky-garden`, không thuộc code web)
- **Lúc Claude làm:** trời đêm full bề ngang, hiện thẳng, sắc nét giống ảnh mẫu: trăng, mây ô vuông, sao, cây. Làm xong thì tan thành sao (1,2 giây).
- **Làm xong:** cụm gọn ở giữa (64 cột, 8 dòng): nhân vật cam nhún nhảy, pháo bông hai màu, 16 bông hoa, dòng chúc mừng cầu vồng. Gửi tin mới thì tan biến.
- Bản to full bề ngang gây khó chịu nên đã thu gọn. Vẽ bằng Raster + blit cho nhẹ. 12/12 test qua.
- Cài ở `C:\Users\PC\.claude\skills\sky-garden`; bản lưu code trong dự án: `docs/theme-claude/sky-garden/`; các bản cũ ở `C:\Users\PC\.claude\backups\`.
- Prompt, ảnh, bảng chỉnh nhanh: `docs/theme-claude/PROMPT-THEME-CLAUDE.md`. Bảng màu web: `docs/THEME.md`.
- Web có thử full bề ngang do hiểu nhầm, đã hoàn tác hết.
- **Codex:** plugin Orca "Claude & Codex Sky", hai panel bên phải (trời đêm cho Claude, trời sáng cho Codex), cài ở `C:\Users\PC\.orca\codex-sky`, bản lưu `docs/theme-codex/`.
- Còn lại: chủ quán xem thử trong Orca thật (gõ `/reload-plugins`).

#### Đổi tên dự án HostIA → OSTAI
- Thư mục `C:\Users\PC\Downloads\HostIA` → `C:\Users\PC\Downloads\OSTAI`. Chữ hiển thị đổi trong README, CLAUDE.md, NHAT-KY, chú thích index.html / chatos.js, dòng log server.
- Giữ nguyên tên kỹ thuật (không vỡ DB / widget đã nhúng): header `x-hostia-key`, bảng `hostia_migrations`, slug `hostia-demo-homestay`, khoá localStorage `hostia_*`, chỗ đánh dấu `__HOSTIA_WIDGET_KEY__`, tên global `HostIAWidget`, migration cũ.

#### Đổi sang bảng màu trời xanh – địa cầu – lá xanh
- Thanh trên + đầu panel: xanh coban `#1a4fae` chuyển sang xanh trời `#3d93db` (có vệt sáng); nền xanh trời nhạt `#eaf5fd` + mây trắng; nút chính / Gửi / bộ lọc đang chọn: **lá xanh** `#3ba33a` chữ trắng; liên kết / tên khách / tin AI: xanh coban `#1e6fd0`; tin nhân viên: xanh lá nhạt.
- Kiểm tra: tsc qua, chụp màn hình thật. *Chưa commit.*

#### Đổi tên ChatOST → ChatOS
- Đổi toàn bộ chữ hiển thị, mã nguồn, test, tài liệu (README, CLAUDE.md, docs/). Đổi tên file: `public/chatos.js`, `public/chatos.css`, `public/brand/chatos-logo.png` (đường dẫn `/chatos.js`, `/chatos.css`). Khoá localStorage đổi thành `chatos.*` (mã nhân viên / giỏ đã lưu ở trình duyệt cũ không dùng lại).
- Migration cũ giữ nguyên (lịch sử); thêm `0028_rename_chatos.sql` đổi tên quán mẫu thành "ChatOS Bistro" trong DB.
- Còn lại: **ảnh logo** `chatos-logo.png` vẫn in chữ "ChatOST" trong hình — cần file logo mới.
- Kiểm tra: tsc qua, chụp màn hình thật. *Chưa commit.*

#### AI không biết → im lặng + cờ "Cần nhân viên"; nhân viên trả lời → AI tự học
- AI (Gemini hoặc dự phòng) không trả lời được câu khách: **không nhắn gì cho khách** (bỏ câu "em đã báo nhân viên…"), chỉ gắn cờ 🔔 "AI chưa trả lời được: <câu khách>". Danh sách chat có bộ lọc mới **🔔 Cần nhân viên**.
- Nhân viên **tự gõ** trả lời trong chat đang có cờ đó → lưu cặp (câu khách, câu nhân viên) vào `kb_chunks` (`learnFromStaff` trong `src/channels/pipeline.ts`, gọi ở route gửi tin của nhân viên). Lần sau khách hỏi tương tự, AI trả lời theo đúng thông tin và cách nhân viên đã trả lời. Tin tự động (QR, "đã thanh toán") và chat không có cờ thì không học.
- Giữ nguyên: khách đòi gặp nhân viên / khiếu nại vẫn được AI đáp "đã báo nhân viên" và chuyển người.
- Thử thật (Gemini): "Quán có chỗ cho thú cưng…" → AI im lặng, có cờ; nhân viên trả lời; khách khác hỏi "Cho chó vào quán được không em?" → AI trả lời đúng câu nhân viên.

#### Đổi sang bảng màu trời – biển
- Thanh trên: xanh đại dương `#0b3768` chuyển sang `#1c63a6` có vệt sáng; nền xanh trời nhạt `#eef6fc` + mây trắng; nút chính / Gửi / bộ lọc: xanh trời sáng `#3fa9f5` chữ trắng; liên kết / tin AI: xanh biển `#1f6fb8`; tin nhân viên: xanh cỏ nhạt; avatar xen xanh biển / xanh cỏ.
- Kiểm tra: tsc qua, chụp màn hình thật. *Chưa commit.*

#### Đổi sang bảng màu "rừng nắng sớm" + thêm chi tiết cho đỡ đơn điệu
- Thay bảng kem/rêu bằng màu lấy từ ảnh rừng: xanh rừng sâu `#12352c`, xanh ngọc lục `#2e7d4f`, nắng chanh `#c6e05a`, sương bạc hà `#eef5ec`, chữ `#16302a`.
- Chi tiết: thanh trên cùng và đầu panel có gradient + tia nắng chéo; nền trang có quầng sáng; cột danh sách có quầng nắng góc trái; nút Gửi / nút chính / bộ lọc là gradient chanh có bóng; tin AI có vệt xanh bên trái; dòng chat đang chọn có vạch nắng chanh; avatar logo gradient. Widget khách: đầu khung và nút mở cũng gradient.
- Kiểm tra: tsc qua, chụp màn hình thật. *Chưa commit.*

#### Đổi màu toàn trang theo bảng màu sáng (kem · xanh rêu · xanh chanh · tím lavender)
- Thanh trên cùng + đầu panel: xanh rêu đậm `#34401a`; nền kem `#f6f0e2`, thẻ `#fffdf8`, viền `#e3d9c1`; nút chính / Gửi / bộ lọc đang chọn: xanh chanh `#c3d14b` (chữ `#2b3010`); liên kết / nút phụ: xanh rêu `#5e7a1e`; tin AI: lavender `#f0eafb` chữ tím khói `#3a2d5e`; chữ: than tím `#2b2733`. Màu cảnh báo / lỗi / thành công và màu từng kênh (Messenger, Zalo…) giữ nguyên.
- File: `public/chatos.css`, `index.html`, `src/widget.ts`, `public/widget.js`, màu avatar trong `public/chatos.js`. Kiểm tra: tsc qua, test routes + integration qua, chụp màn hình thật. *Chưa commit.*

#### Dạy AI tách tên + SĐT khách gõ liền một dòng
- `docs/AI-HOC.md` có mục mới **"Đọc tên và số điện thoại khách"** (5 ví dụ: "thái đăng 0932915390", số trước tên, có dấu gạch, có dấu chấm, xuống dòng). Tích hợp (Gemini) đọc mục này mỗi lần chạy (`aiSection` trong `src/services/agent.ts`); chủ quán thêm ví dụ vào đó là AI học theo. Tên AI trả về được viết hoa ("thái đăng" → "Thái Đăng").
- Bộ đọc theo luật (khi Gemini bận / lỗi, `src/services/extract.ts`): sửa 2 lỗi — số đứng trước tên không lấy được tên; "Lê Thái Đăng - 0932…" dính dấu gạch.
- Kiểm tra: tsc qua; test mới trong `tests/extract.test.ts`, `tests/ai-hoc.test.ts`; các file test đều qua khi chạy riêng (chạy chung bị quá giờ vì máy chỉ còn ~2,6 GB RAM trống). Thử thật với Gemini: quán xin tên + SĐT → "0932915390 thái đăng" và "thái đăng 0932915390" đều ra Thái Đăng · +84932915390. *Chưa commit.*

#### Lên món + shipper làm tay, không liên quan AI
- Theo chủ dự án: ✦ Tích hợp **chỉ điền Thông tin khách** (tên, SĐT, quốc gia, địa chỉ khách đưa) + tóm tắt. Bỏ hẳn việc AI đọc món để điền sẵn giỏ (`orderDraftFromChat` trong `src/channels/pipeline.ts`, `draft_order` của `/analyze`, phần điền giỏ trong `public/chatos.js`).
- Kiểm tra: tsc qua, **77/77 test qua** (gộp 2 test giỏ món thành 1 test "không điền giỏ, không tạo đơn"). Thử thật: Hoàng Yến → địa chỉ 25 Lê Thánh Tôn; Đức Anh → Trần Đức Anh, +84903456789; không còn giỏ điền sẵn. *Chưa commit.*

#### Địa chỉ khách đưa → Thông tin khách; shipper làm tay
- Theo chủ dự án: địa chỉ AI hỏi khách là để dán vào **Thông tin khách**, không liên quan đặt shipper. Bấm ✦ Tích hợp: ô Địa chỉ lấy địa chỉ khách đưa (địa chỉ giao khách trả lời, không có thì nơi ở); **không tự điền tab Giao hàng** (không tìm bản đồ, không tính km/phí) — chỉ báo "khách muốn giao tận nơi — đặt shipper ở tab Giao hàng" (`src/channels/pipeline.ts`, `public/chatos.js`).
- Kiểm tra: tsc qua, **78/78 test qua** (sửa 2 test trong `tests/extract.test.ts`). Thử thật với chat Hoàng Yến (Gemini): Địa chỉ = "25 Lê Thánh Tôn, Bến Nghé, Q1", giỏ 2 phở + 1 trà đào, tab Giao hàng để trống. *Chưa commit.*

#### Đã có khoá Gemini
- Điền `GEMINI_API_KEY` vào `.env`, khởi động lại server. Thử 5 câu: báo giá, giờ mở cửa, từ chối giảm giá, địa chỉ, nhận món rồi hỏi mang về hay giao — đều đúng và ngắn (0,6–2,7 giây).

#### Cập nhật `docs/KIEN-THUC-AI.md` (AI đã học gì)
- Viết lại theo dữ liệu đang chạy: 9 quy tắc + 5 ví dụ (từ `AI-HOC.md`), 7 công cụ, 10 món, 7 bàn, phí ship theo km, 0 câu chủ quán dạy, AI dự phòng. Ghi rõ `.env` chưa có khoá AI nên đang chạy AI dự phòng.

#### File kiến thức cho AI: `docs/AI-HOC.md`
- Chuyển nguyên phần Dịch vụ + Quy tắc của lời dặn AI từ `src/services/agent.ts` sang `docs/AI-HOC.md`; thêm 3 mục trống cho chủ quán tự ghi: Quy tắc thêm, Thông tin thêm về quán, Câu hỏi thường gặp. AI đọc lại file mỗi lần trả lời (sửa là có hiệu lực ngay); chú thích `<!-- -->` và mục trống không gửi cho AI.
- Tên/địa chỉ/giờ mở cửa/phí ship và thực đơn vẫn ở DB (panel dùng chung), câu chủ nhà trả lời vẫn ở `kb_chunks`.
- Kiểm tra: tsc qua, **78/78 test qua** (thêm `tests/ai-hoc.test.ts`). `.env` chưa có khoá AI nên chưa thử được với AI thật — đang chạy bộ trả lời theo luật (không đọc file này). *Chưa commit.*

#### Dọn project
- Xoá file không dùng: `src/services/availability.ts`, `src/services/reservations.ts` (code khách sạn cũ, không chỗ nào gọi), `public/brand/chatos-logo.svg`, `debug.log`.
- Xoá theo chủ dự án chốt: 4 bản sao lưu DB (gồm dữ liệu thật đã cứu từ 4/12), `.data/media`, `.data/private`, `.data/payment-cards` (~155MB). `.data/` chỉ còn `pglite`.
- Gom `NHAT-KY.md`, `VIEC-CAN-LAM.md`, `KIEN-THUC-AI.md` vào `docs/`.
- Kiểm tra: tsc qua, **77/77 test qua**, web vẫn chạy. *Chưa commit.*

#### F5 = làm lại demo (chỉ bản chạy thử)
- Mỗi lần tải lại / mở lại trang: xoá hết chat (kèm tin nhắn, thông tin khách, tóm tắt…) và đơn / đặt bàn lên từ chat, tạo lại 5 chat mẫu; xoá giỏ món lưu trên máy và cuộc chat của khung "Trợ lý AI" (API `POST /api/v1/inbox/dev/reset` trong `src/server.ts`, gọi từ `public/chatos.js`). Bản production không có.
- Kiểm tra: tsc qua, **77/77 test qua** (`--no-file-parallelism`), thêm test reset trong `tests/channels.test.ts`. Thử thật: 9 chat → F5 → còn 5 chat mẫu, khung trợ lý AI chỉ còn lời chào. *Chưa commit.*

#### Tách địa chỉ khách khỏi giao hàng + thẻ giao hàng mới (tab 🛵 Giao hàng)
- **Địa chỉ trong Thông tin khách không còn liên quan tới giao hàng:** chọn địa chỉ giao không tự điền vào Thông tin khách nữa; tab Giao hàng / tab Món / Lên đơn không lấy địa chỉ khách làm địa chỉ giao; bill QR chỉ in địa chỉ giao của đơn (`src/services/fnb.ts`). Chọn "Giao tận nơi" mà chưa chọn địa chỉ giao → bấm Lên đơn sẽ chuyển sang tab Giao hàng và nhắc chọn.
- **Thẻ giao hàng 3 bước** (thay bảng cũ): 📍 Giao tới → 🛣️ Quãng đường từ quán (km · phút) → 🛵 Phí ship, nối bằng đường chấm; chưa chọn địa chỉ thì thẻ hiện mờ. Vẫn dùng OpenStreetMap (chủ quán chọn giữ, không dùng Google).
- Kiểm tra: tsc qua, **68/68 test qua** (cần `--hookTimeout 120000` vì PGlite khởi tạo chậm khi chạy song song). Chụp thật trên server DB tạm: tìm "Bitexco" → 2,5 km · ~4 phút → 19.000đ, ô địa chỉ khách vẫn trống. *Chưa commit.*
- Sau đó: **thẻ giao hàng chỉ hiện khi đã chọn địa chỉ giao**, chưa chọn thì ẩn (chỉ còn ô tìm).

#### "✦ Tích hợp" đọc đúng thông tin khách
- ❗ **Phát hiện: mọi khoá AI trong `.env` đang trống** (ANTHROPIC / OPENAI / GEMINI) → Tích hợp và trợ lý trả lời khách đều chạy không có AI.
- **Có khoá AI → AI đọc cả đoạn chat và điền mọi ô** (trước đây AI chỉ được lấp ô quy tắc bỏ trống, nên quy tắc sai thì AI không sửa được). Chống bịa: tên/SĐT AI trả về phải có trong tin nhắn của khách; quốc gia chỉ khi khách nói rõ. Ô AI bỏ trống → lấy theo quy tắc. Nhận cả `GCP_API_KEY`.
- **Sửa quy tắc (chạy cả khi không có khoá):** tên khi quán hỏi "cho em xin tên…"; khách tự gửi "Trần Văn Hùng 0903 456 789"; "I'm from the US" là quốc tịch US chứ không phải tên; địa chỉ "ở chung cư…, 23 Nguyễn Hữu Thọ, Q7" và tiếng Anh "delivered to …"; cắt địa chỉ ở cuối câu.
- **Tab 🍜 Món chỉ còn việc lên món** (theo yêu cầu): bỏ 3 nút Mang về / Giao tận nơi / Ăn tại quán, bỏ tiền ship và nút "Chọn địa chỉ giao"; giỏ chỉ hiện "Tổng tiền món". Hình thức đơn lấy theo tab Giao hàng: đã chọn địa chỉ giao → Giao tận nơi (cộng phí ship vào bill), chưa chọn → Mang về. Tích hợp chỉ đọc món khách gọi, không chọn hình thức nhận. Thử thật: Tích hợp điền 2 phở bò tái → chọn Bitexco → Lên đơn = giao tận nơi 130.000 + 19.000 = 149.000đ.
- **Bill QR gọn lại:** chi tiết đơn chỉ còn "- Món: … (danh sách món)" và "- Phí phát sinh: …" (tiền ship, mang về = 0); bỏ dòng địa chỉ giao và dòng hình thức nhận; server không còn gửi địa chỉ trong dữ liệu bill. Người nhận (quán) + người chuyển (tên khách) giữ nguyên. Chụp thật: 2 Phở bò tái 130.000 + phí phát sinh 19.000 = 149.000đ.
- **Trợ lý hỏi khách theo thứ tự khi đặt món (cả khi chưa có khoá AI):** món → "mang về hay giao tận nơi?" → (giao) "xin địa chỉ giao hàng" → báo nhân viên lên đơn. Khách chỉ ghi tên món ("2 phở bò tái") cũng được hiểu là đặt món; trả lời địa chỉ trống không sau khi quán hỏi cũng được nhận.
- **Bấm ✦ Tích hợp:** điền giỏ tab Món; khách chọn giao tận nơi + có địa chỉ → tab Giao hàng tự có địa chỉ, km, phí ship (lễ tân vẫn tự bấm Lên đơn — giữ quy tắc chỉ điền khi bấm Tích hợp).
- ❗ **Sửa lỗi bản đồ chọn sai địa chỉ:** trước đây lấy gợi ý đầu tiên ("02 Hải Triều" → "2 Hàm Nghi"); giờ chỉ nhận gợi ý có tên đường/địa điểm khớp chữ khách viết, không khớp thì không đoán (lễ tân tự tìm; AI nói nhân viên báo phí ship). Thử thật: Hải Triều 2,5 km · Lê Thánh Tôn 2,7 km · Rex 2,2 km. **74/74 test qua.** *Chưa commit.*
- **Hộp thư còn đúng 8 chat test, tạo mới qua AI thật** (sao lưu trước ở `.data/pglite-backup-2026-12-19-truoc-8-chat`): Hoàng Yến (giao tận nơi), Đức Anh (mang về), Ngọc Lan (nơi ở khác địa chỉ giao), John Smith (khách nước ngoài), Bảo Ngọc (đặt bàn), Thu Trang (giờ mở cửa + địa chỉ quán), Quốc Huy (xin giảm giá), Minh Khoa (hỏi phí ship Q7). Chạy thử phát hiện và sửa 4 lỗi (có test cho từng lỗi, 76/76 qua):
  - AI dự phòng: "Giảm 20% được không quán" bị gửi cả thực đơn (chữ "giảm" khớp nhầm "giá") → nhận cả "giảm 20%", "10% được không", "bớt 20k" là xin giảm giá; mẫu hỏi giá chỉ khớp đúng chữ "giá".
  - Địa chỉ giao lấy nhầm nơi ở ("nhà mình ở 12 Trần Phú, Đà Lạt") → ship 300 km, 1.506.000đ. Giờ bỏ câu nơi ở khỏi địa chỉ giao (trừ khi chính câu đó nói giao tới nhà).
  - Bản đồ không hiểu tên phường/quận cũ ("25 Lê Thánh Tôn, Bến Nghé, Quận 1") → thử lại với "số nhà + tên đường", vẫn không đoán.
  - Tên "John Smith, +1 415 555 0123. I'm from the US" (chưa ai hỏi tên) không lấy được → giờ lấy được.
- **Dọn hộp thư, chỉ giữ chat test ChatOS:** sao lưu DB vào `.data/pglite-backup-2026-12-19-truoc-xoa-chat` rồi xoá 14 chat thời khách sạn/homestay (11 chat mẫu cũ `demo-rich-*`, `demo-messenger-*`, `demo-instagram-*`, `demo-zalo-*`, `demo-web-*`; "Minh Duyệt"; chat web "Kiểm tra phòng trống"). Còn 13 chat: 12 khách thử `demo-test-1…12` + 1 chat web có bill QR. `seedInbox` (src/server.ts) đổi sang 5 chat mẫu quán ăn (giao tận nơi, mang về, đặt bàn, giờ mở cửa, khách nước ngoài), chỉ tạo khi hộp thư trống; bỏ đặt phòng mẫu `INBOX-DEMO-RES`. 74/74 test qua.
- **Tab Giao hàng không còn chữ "Mang về / Giao tận nơi":** nhãn trạng thái đơn chưa có địa chỉ là "Chưa có địa chỉ giao"; gợi ý "Đơn … chưa có địa chỉ giao. Tìm & chọn địa chỉ để tính tiền ship và đặt shipper."; thông báo chọn địa chỉ chỉ nói tiền ship theo km. Bỏ hằng `FULFILL` không còn dùng. AI vẫn hỏi khách "mang về hay giao tận nơi" như cũ. Chụp thật: đơn khách chọn mang về → tab Giao hàng không có chữ đó.
- **Tách hẳn Lên món ↔ shipper ↔ địa chỉ khách:** Lên đơn không còn gắn shipper; tab Giao hàng trước khi có đơn chỉ chọn địa chỉ giao (bỏ ô shipper đặt trước và nút sang tab Món) — shipper nhập sau khi đơn đã lên. Tab Món sau khi lên đơn chỉ hiện món + "Tổng tiền món" (phí ship/tổng thanh toán nằm ở bước Thanh toán và bill). Ô **Địa chỉ** của khách giờ chỉ lấy nơi ở khách tự nói ("nhà mình ở …", hàm `findHomeAddress`), không lấy địa chỉ giao ("giao tới / ship về"); AI cũng được dặn như vậy. **74/74 test qua**, chụp thật: ô địa chỉ khách trống, tab Giao hàng có 2,5 km · 19.000đ, đơn lên xong tab Món chỉ còn món.
- Thử 6 đoạn chat mẫu: trước sửa sai/thiếu ở 4 đoạn → sau sửa đúng cả 6. Thêm test quy tắc + test giả lập AI. **72/72 test qua.** Chụp thật: bấm Tích hợp → Trần Văn Hùng · 45 Lê Thánh Tôn, Bến Nghé, Q1 · 0903 456 789. *Chưa commit.*

### 16/12/2026

#### Dọn dẹp
- Xoá `.data/pglite-demo-20261215` (DB thử đã hỏng) và `.data/pglite-hong-20261215` (bản hỏng gốc). Còn lại: `pglite` (DB chính) và `pglite-saoluu-20261215` (sao lưu đã kiểm tra mở được: 15 hội thoại, 165 tin nhắn).

#### Luồng lên món mới (khung "🍜 Đặt món ăn")
- **1. Lên món:** hiện cả thực đơn theo nhóm (Món chính, Món nhẹ, Đồ uống…), mỗi món có **＋ / −** để chọn số lượng. ✦ Tích hợp vẫn điền sẵn số lượng từ đoạn chat.
- **Lên đơn & tạo QR:** tạo đơn và **hiện sẵn mã QR** (số tiền, nội dung chuyển khoản, tài khoản quán) ngay trong panel — chưa gửi khách.
- **2. Thanh toán:** nút **📤 Gửi khách** (gửi QR vào chat) và **✓ Đã nhận tiền** (hỏi xác nhận trước).
- Bấm **Đã nhận tiền** → đơn chuyển "đã thanh toán" và **tự nhắn khách**: "Dạ quán đã nhận được thanh toán … cho đơn …. Đơn của anh/chị đã được lên thành công ạ!" + "ghé quán lấy món" (mang về) hoặc "quán sẽ giao tới …" (giao tận nơi). Chỉ nhắn lần đầu, bấm lại không nhắn trùng.

#### Bill QR thanh toán (mẫu Giáng Sinh)
- **Tài khoản nhận tiền** đổi sang **MB Bank · STK 525662611 · LÊ THÁI ĐĂNG** (migration `0024_shop_bank_mb.sql`, đã áp dụng vào DB thật).
- Lên đơn xong, panel hiện **ảnh bill** theo mẫu: thẻ VietQR (MB), người nhận, **người chuyển = tên khách lấy từ Thông tin khách** (AI/nhân viên sửa tên → bill vẽ lại), tổng bill đồ ăn (kèm danh sách món), tiền shipper, địa chỉ giao, tổng thanh toán, nội dung chuyển khoản.
- **Nội dung CK = TÊN KHÁCH + MÃ ĐƠN** (vd. `NGUYEN MINH ANH DONDNMFM8`), tối đa 25 ký tự theo VietQR — tên dài thì cắt bớt tên, luôn giữ đủ mã đơn.
- **Backend tự kiểm tra** trước khi gửi: có tên khách, tổng món khớp, tiền ship > 0 và có địa chỉ (đơn giao), tổng = món + ship. Hiện ✓/⚠ trên panel; còn ⚠ thì hỏi lại trước khi gửi.
- **📤 Gửi khách** → gửi đúng ảnh bill đang xem vào chat, caption: "Dạ em gửi anh/chị mã QR kèm theo bill ở bên dưới, anh/chị xem xét rồi thanh toán giúp em ạ." → đơn chuyển "Đã gửi QR". Route mới `POST /api/v1/inbox/orders/:id/send-bill`.

#### Bill giống hệt mẫu + tin nhắn nhận tiền mới (cập nhật sáng 16/12)
- Bill giờ dùng **nguyên ảnh mẫu Giáng Sinh** chủ quán gửi (`public/brand/bill-christmas.png`, 864×1152: ông già Noel, người tuyết, cây thông, thẻ VietQR·MB…). Panel chỉ thay phần theo từng đơn: **mã QR, tên khách, tổng bill đồ ăn (kèm món), tiền shipper, địa chỉ giao, tổng thanh toán, nội dung CK** — chữ cũ được che bằng nền lấy từ chính ảnh mẫu nên không thấy vết. Toạ độ nằm trong `BILL_BOX` (`public/chatos.js`) nếu sau này đổi mẫu khác cùng bố cục.
- Bấm **Đã nhận tiền** → khách nhận: "Dạ em đã nhận được khoản thanh toán của mình rồi nha." *(xuống dòng)* "Hiện chúng em đã lên món cho mình nha, anh/chị vui lòng đợi để gửi món đến mình ạ."

#### Huỷ đơn & giữ thông tin panel
- **Huỷ đơn** → khung "Đặt món ăn" và "Đặt shipper" trở về như lúc chưa điền (giỏ trống, "Mang về"). Tải lại trang hay huỷ từ máy khác cũng vậy — đơn đã huỷ không hiện lại trên panel (dòng tóm tắt đầu chat vẫn ghi "Đã huỷ" làm lịch sử).
- **Panel luôn giữ thông tin khi thoát / tải lại web:** những gì nhân viên tự gõ (tên, SĐT, địa chỉ, quốc gia, ghi chú) giờ hiện lại cả ở chat chưa bấm Tích hợp (trước đây bị ẩn); phần AI điền vẫn chỉ hiện sau "✦ Tích hợp". Giỏ món đang chọn + hình thức nhận được lưu trên máy theo từng chat.
- Đã kiểm tra bằng giao diện thật: gõ tên + chọn món → tải lại vẫn còn; lên đơn → huỷ → khung trống, tải lại vẫn trống.

#### Bản đồ giao hàng (Google Maps) trong "Đặt shipper giao hàng"
- **Điểm bắt đầu = địa chỉ quán**, đổi thành **212B/2B Nguyễn Trãi, Cầu Ông Lãnh, Hồ Chí Minh 700000, Việt Nam** (migration `0025_shop_address_hcm.sql` + `seed.sql`; AI cũng trả lời khách địa chỉ này).
- **Thanh tìm kiếm điểm đến** → gợi ý địa chỉ (Google Places, chỉ VN, ưu tiên quanh TP.HCM) → chọn → hiện **địa chỉ đến, số km, số phút (xe máy, Google Routes), tiền ship**, cập nhật luôn địa chỉ + tiền ship vào đơn; **bản đồ đường đi** (Maps Embed) hiện trong panel. Đơn đã thanh toán thì khoá, không đổi.
- **Tiền ship kiểu GrabExpress Siêu Tốc**: 16.000đ cho 2 km đầu + 5.000đ/km, làm tròn lên 1.000đ (`SHIP_PRICE` trong `src/services/maps.ts`). Nguồn là các trang tổng hợp, chưa có bảng giá chính thức 2026 → cần kiểm lại trên app Grab.
- ⚠️ **Cần khoá Google:** thêm `GOOGLE_MAPS_API_KEY` vào `.env` (bật Places API (New), Routes API, Maps Embed API). Chưa có khoá thì panel báo rõ, phần còn lại vẫn chạy.
- Test: `tests/maps.test.ts` (giả lập Google, không gọi thật) — **67/67 test qua**. Giao diện chụp thật cả 2 trạng thái (chưa có khoá / có khoá với dữ liệu giả lập).

#### Bản đồ giao hàng — chỉnh theo yêu cầu (bỏ "Từ quán", bảng nhỏ, chạy ngay không cần khoá)
- Ẩn dòng "Từ quán". **Thanh tìm địa chỉ giao hàng luôn hiện**: chưa có `GOOGLE_MAPS_API_KEY` thì dùng bản đồ miễn phí **OpenStreetMap** (Photon tìm địa chỉ, chỉ VN; OSRM tính km theo đường đi, xuất phát từ hẻm 212B Nguyễn Trãi); có khoá thì tự chuyển sang Google (kèm bản đồ đường đi).
- Chọn gợi ý → **bảng nhỏ: Địa chỉ giao · Quãng đường (km, ~phút) · Tiền ship**; cập nhật địa chỉ + tiền ship + km vào đơn. Ô "Chỉnh tiền ship (nếu cần)" vẫn sửa tay được.
- **Số km lưu trong đơn** (migration `0026_order_delivery_km.sql`) → tải lại vẫn còn; đổi địa chỉ tay không kèm km thì km cũ bị xoá cho khỏi sai.
- Đã chạy thật với OpenStreetMap: "142 Lê Lợi Bến Thành" → chọn → 1,9 km · ~3 phút · 16.000 ₫. **68/68 test qua.**

#### Chỉ dùng OpenStreetMap + giao diện lên món mới + khách thử (chiều 16/12)
- **Bỏ Google Maps**, chỉ dùng **OpenStreetMap** (Photon + OSRM, miễn phí, không cần khoá). Đã xoá `GOOGLE_MAPS_API_KEY` khỏi `.env.example`.
- **Giao diện "Lên món" làm lại:** nút lọc nhóm món (Tất cả · Món chính · Món nhẹ · Tráng miệng · Đồ uống) → lưới món 2 cột (＋ / −, món đã chọn tô màu) → **🛒 Giỏ hàng** → chọn hình thức bằng 3 nút **🥡 Mang về · 🛵 Giao tận nơi · 🍽️ Ăn tại quán** → Tiền món / Tiền ship / Tổng cộng → nút lớn **"Lên đơn & tạo QR · tổng tiền"**.
- **Thanh tìm địa chỉ giao hàng chỉ nằm ở khung "Đặt shipper giao hàng"** (theo yêu cầu): chọn "Giao tận nơi" là tìm được ngay, kể cả trước khi lên đơn; địa chỉ + km + tiền ship đã chọn được dùng khi bấm Lên đơn (server nhận tiền ship/km do nhân viên lên đơn; đơn AI tạo vẫn dùng phí mặc định). Sau khi lên đơn vẫn đổi được địa chỉ ở đó.
- Sửa lỗi do mình gây ra hôm 15/12: 2 menu "⋯" bị đổi nhầm class (`co-menu` → `co-dishes`) nên mất kiểu thả xuống — đã khôi phục.
- **12 khách thử** (`demo-test-1` … `demo-test-12`) trên Messenger/Zalo/Instagram/Web, AI đã trả lời thật: đặt món giao tận nơi, mang về, đặt bàn, hỏi giờ/địa chỉ, đổi món, khách nước ngoài, xin giảm giá, huỷ bàn, khiếu nại/gặp nhân viên, đặt bàn + gọi món trước, hỏi phí ship Q7. Inbox: 27 hội thoại.
- Sao lưu DB thật mới: `.data/pglite-saoluu-20261216` (sau lần web bị tắt do thiếu RAM — DB vẫn ổn).
- **67/67 test qua.**

#### Tài liệu "AI biết gì" (`KIEN-THUC-AI.md`)
- Ghi lại: vai trò, quy tắc, quy trình đặt món/đặt bàn, 6 công cụ, thực đơn, bàn, thông tin quán, kiến thức chủ quán dạy (0 câu; 2 câu đang chờ), AI dự phòng, kết quả thử với 12 khách thử, chỗ cần sửa.
- ❗ **Phát hiện:** AI chính (Gemini) **bịa địa chỉ quán "123 Nguyễn Huệ, Q1"** vì lời dặn AI không có địa chỉ/giờ/phí ship; phí ship AI dùng (15.000đ cố định) lệch với panel (theo km); AI dự phòng trả lời lạc đề câu hỏi phí ship. **Chưa sửa — chờ chủ quán đồng ý.**

#### Phí ship thống nhất + AI trả lời ngắn gọn + panel dạng tab (tối 16/12)
- **Phí ship:** AI có công cụ `quote_delivery` (OpenStreetMap, cùng cách tính với panel: 16.000đ 2 km đầu + 5.000đ/km). Khi AI lên đơn giao hàng, **server** tự tính phí theo km — AI gửi kèm phí / "nguồn đơn staff" cũng bị bỏ qua (trước đây AI có thể tự đặt). Phí mặc định 15.000đ → **16.000đ** (migration `0027_default_ship_fee.sql`). AI dự phòng + gợi ý trả lời nhân viên trả lời đúng cách tính phí ship.
- **AI hết bịa địa chỉ:** lời dặn AI có "SHOP FACTS" (tên, địa chỉ, giờ mở cửa, cách tính phí ship).
- **AI trả lời ngắn, đúng câu, không lề mề:** lời dặn mới (câu đầu trả lời thẳng, tối đa 2 câu ~35 từ, không xã giao thừa, không gửi lại cả thực đơn, 1 câu hỏi/lượt) + ví dụ đúng/sai. Thử AI thật: 6/6 câu đúng & ngắn (7–14 từ), địa chỉ đúng, phí ship theo km.
- **Panel Tích hợp ChatOS làm lại dạng tab:** thanh khách luôn hiện (avatar · tên · kênh · SĐT · đủ/thiếu) + 4 tab **👤 Khách · 🍜 Món · 🛵 Giao hàng · 🍽️ Đặt bàn** (mỗi lúc 1 phần, chấm màu báo trạng thái, nhớ tab theo từng chat). Tab Món: nút "📍 Chọn địa chỉ giao →" chuyển sang tab Giao hàng. Nút hình thức nhận: biểu tượng trên, chữ dưới.
- ⚠️ **Phát hiện & chặn nguy cơ hỏng DB:** 4 tiến trình `tsx watch` cũ (các lần `npm run dev` trước) cùng chạy → mỗi lần sửa code cả 4 cùng mở DB thật. Đã tắt cả 4; DB thật vẫn ổn (27 hội thoại, 304 tin). Thêm **khoá DB** (server thứ 2 mở cùng DB sẽ dừng + báo rõ) và **đóng DB an toàn khi Ctrl+C**.
- **68/68 test qua.**

#### Bấm tab nào cũng dùng được, không cần làm theo thứ tự
- 4 tab luôn bấm được (kể cả khi chưa chọn chat — mỗi tab nhắc chọn chat).
- Tab **Giao hàng** dùng ngay khi chưa lên đơn: tìm & chọn địa chỉ (tự chuyển "Giao tận nơi"), **nhập tên/SĐT shipper trước** — tất cả tự gắn vào đơn khi bấm "Lên đơn & tạo QR". Đơn mang về đã lên → chọn địa chỉ ở đây là tự chuyển sang giao tận nơi kèm phí theo km.
- Địa chỉ giao chọn trên bản đồ tự điền vào Thông tin khách nếu đang trống.
- Đã thử: vào tab Giao hàng trước → địa chỉ (3 km, 21.000đ) + shipper "Anh Tuấn" → mới chọn món → lên đơn: đơn đúng giao tận nơi, phí 21.000đ, 3 km, shipper Anh Tuấn. **68/68 test qua.**

#### Đặt bàn
- **Huỷ bàn** ("✖ Khách huỷ đặt bàn") → khung "Đặt bàn" trở về form trống ban đầu (cả ngày/giờ/số người đã gõ), bỏ ghim chat, dòng tóm tắt đầu chat không còn hiện bàn đã huỷ. Tải lại / huỷ ở máy khác cũng vậy.
- **Giao diện form mới:** Ngày chiếm cả hàng · **Giờ** là danh sách 24h (07:00 → 22:00, mỗi 30 phút, theo giờ mở cửa; hôm nay thì ẩn giờ đã qua) — hết cảnh "07:00 CH" khó hiểu và bị tràn · **Số người** dùng nút **− n người ＋**.

#### Kết quả kiểm tra
- `tsc` qua · **64/64 test qua** (thêm test: Đã nhận tiền nhắn khách đúng 1 lần, đúng câu mới; bill lấy tên từ Thông tin khách, số liệu đúng, gửi ảnh kèm caption).
- Chụp ảnh bill thật và luồng Gửi khách trên server phụ dùng DB thử (không gửi cho khách thật).
- ⚠️ Chưa quét thử QR bằng app ngân hàng — nên tự quét 1 lần để chắc chắn ra đúng MB 525662611 / số tiền / nội dung.
- Chụp màn hình thật cả 3 bước (chọn món bằng ＋, QR hiện sẵn, sau khi nhận tiền) trên server phụ dùng DB thử, không đụng DB thật.

#### Còn dở
- Chưa commit: panel 2 khung, gửi tin liên tục, Tích hợp điền đơn, luồng lên món mới.
- Đề xuất: sao lưu DB tự động.

---

### 15/12/2026

#### Dọn dự án
- Xoá file thừa: thư mục `.backup-multilang`, `.backup-review-drafts`, `docs/`, `reports/`, `scripts/`, file `.tmp`.
- Gom hướng dẫn chạy, cấu trúc thư mục và tài liệu API vào `README.md`.
- Gỡ một API key Gemini thật bị ghi nhầm vào `.env.example` (chưa từng lên git).
- Chạy `claude doctor`: không có lỗi cài đặt.

#### Tính năng mới
- **API chuyển hội thoại AI ↔ nhân viên:** `GET/POST /api/v1/inbox/conversations/:id/handoff` với `{to:'staff'|'ai', reason}`. Chuyển sang nhân viên thì AI im lặng, có lý do thì gắn cờ 🔔. Giữ `/takeover` và `/release` làm lối tắt.
- **Đặt bàn:** giữ bàn xong thì tự ghim chat. Nút **✅ Khách đã đến** và **✖ Khách huỷ đặt bàn** bỏ ghim. "Khách đã đến" thêm ghi chú 🔒 chỉ nhân viên thấy (khách không thấy, AI không đọc). Migration `0023_staff_notes.sql`.
- **Panel Tích hợp ChatOS:** gộp đơn món và shipper thành một khung **"Đơn hàng"** 3 bước: 1. Lên món → 2. Thanh toán (📤 Tạo & gửi QR, ✓ Đã nhận tiền) → 3. Giao hàng (🛵 Đặt shipper, ✓ Đã giao xong). Thêm nút ✖ Huỷ đơn; bỏ ô chọn trạng thái.
- **Panel (cập nhật tối):** tách lại thành 2 khung luôn hiện — **🍜 Đặt món ăn** (1. Lên món → 2. Thanh toán, Huỷ đơn, Đơn mới) và **🛵 Đặt shipper giao hàng** (địa chỉ, tiền ship, shipper thu của khách, tên/SĐT shipper, Đặt shipper, Đã giao xong, Chép cho shipper). Chưa chọn chat thì 2 khung hiện mờ kèm lời nhắc. *Chưa commit.*
- **Gửi tin liên tục:** bỏ giới hạn 4 giây giữa các tin của nhân viên (cả trình duyệt và server); tin xếp hàng gửi lần lượt, giữ đúng thứ tự. Giới hạn 4 giây cho khách gửi qua widget vẫn giữ (chống spam). *Chưa commit.*
- **✦ Tích hợp điền cả đơn:** ngoài thông tin khách, AI đọc món khách gọi (khớp thực đơn, theo ý cuối — vd. đổi 3 ly thành 2) và hình thức nhận, rồi **điền sẵn giỏ** "Đặt món ăn" + chọn sẵn "Giao tận nơi" nếu khách muốn giao. Nhân viên kiểm tra rồi tự bấm "Lên đơn" → khung shipper hiện với địa chỉ khách. Chat đã có đơn đang xử lý thì không điền. Có khoá AI thì dùng Gemini (thử lại khi Gemini báo bận 503), không có thì đọc theo quy tắc. *Chưa commit.*
- **Widget khách:** bỏ thanh tiến trình "Chọn món → Lên đơn → Thanh toán → Hoàn tất".

#### Cứu dữ liệu
- DB chính `.data/pglite` bị hỏng từ 4/12 (file WAL ghi dở khi app tắt đột ngột: *could not locate a valid checkpoint record*). Mọi bản sao trong git cũng hỏng.
- Lỡ xoá `.data/pglite-run` (có lẽ là bản đang chạy được) — dữ liệu sau 4/12 trong đó đã mất.
- Sửa bằng `pg_resetwal` (PostgreSQL 17) trên bản sao → cứu được **15 hội thoại, 122 tin nhắn, 15 hồ sơ khách** (tới 23:52 ngày 4/12), nâng cấp lên migration 0023 và đặt làm DB chính.

#### Bảo mật
- Phát hiện repo GitHub **công khai** và commit cũ chứa `.data/` (ảnh riêng tư của khách, ảnh thẻ thanh toán, DB có tên/SĐT/nội dung chat).
- Viết lại lịch sử git bỏ `.data`, force-push. Chủ dự án đã chuyển repo sang **Private** và **gửi yêu cầu GitHub Support** xoá 2 commit cũ (`2ef6f82…`, `10d0c7c…`).
- Chuyển các sửa bảo mật cần thiết từ bản "modernize stack": so sánh token chống đo thời gian, ngày/giờ phải có thật (chặn 31/2, 25:00), chặn tải file từ localhost/mạng nội bộ, ID sai định dạng trả 400 thay vì 500. File `src/utils/security.ts`, test `tests/security.test.ts`.

#### Git
- Commit: `cc7d344` (dọn file, bỏ theo dõi `.data`), `8745a4d` (tính năng hôm nay), `cc08ccf` (bảo mật).
- `main` trên GitHub = bản F&B (`cc08ccf`). Bản "modernize stack" giữ ở nhánh `modernize-stack`.

#### Kết quả kiểm tra
- `npx tsc --noEmit -p .` qua · `npx vitest run`: **59/59 test qua** · đã chụp màn hình thật panel và chat.

#### Còn dở
- ⚠️ **Rủi ro DB:** PGlite hỏng nếu tiến trình server bị tắt đột ngột (đã xảy ra với DB demo hôm nay, và có lẽ là nguyên nhân hỏng DB ngày 4/12). Tắt web bằng **Ctrl+C**, đừng tắt cửa sổ / kill. Nên thêm sao lưu DB tự động.
- Xoá `.data/pglite-demo-20261215` (giờ đã hỏng, chỉ là dữ liệu thử), `.data/pglite-hong-20261215` khi chắc chắn không cần.
- Khi GitHub Support xác nhận: xoá 2 file `.bundle` backup lịch sử cũ trong thư mục tạm.
- Có thể xoá nhánh `fnb-local` (giống hệt `main`).

---

### 12/12/2026
- Commit `10d0c7c` "refactor: modernize stack, dependencies, and chatos UI configuration" (làm bằng công cụ khác): nâng PGlite 0.6, TypeScript 7, viết lại migration 0001–0005, thêm `src/utils/security.ts`. Hướng này tách khỏi bản F&B; nay nằm ở nhánh `modernize-stack`.

### 11/12/2026
- Mốc lưu tự động của một phiên agent (`6fa58bc`), không có thay đổi tính năng.

### 05/12/2026
- "Clean commit without secret": commit gốc của repo (lúc này `.data/` bị commit nhầm — đã xử lý ngày 15/12; mã mới sau khi viết lại lịch sử: `c4cb2d4`).
- "Harden booking integrations and Gemini configuration" (mã mới: `6392cdf`).

### 04/12/2026
- DB `.data/pglite` bị hỏng (lần cuối chạy tốt: 16:55 GMT). Được phát hiện và cứu ngày 15/12.

### 28/11/2026
- Chủ dự án chốt quy tắc cho panel "Tích hợp ChatOS": chỉ điền khi lễ tân bấm "✦ Tích hợp"; QR do lễ tân tự bấm gửi; không giảm giá, không bịa thông tin.

---
*Các mục trước 15/12 được dựng lại từ lịch sử git và ghi chú dự án.*
