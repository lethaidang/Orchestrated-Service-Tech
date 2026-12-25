# ChatOS (OSTAI)

Hộp thư hợp nhất cho quán F&B: khách nhắn qua Messenger / Instagram / Zalo / widget web, AI trả lời, nhân viên tiếp quản khi cần.

**Tài liệu đầy đủ: [docs/README.md](docs/README.md)** (hướng dẫn nhóm, kiến trúc, database, API, đưa lên mạng, nhật ký). File riêng máy đọc: `docs/AI-HOC.md` (dạy AI), `backend/openapi.yaml` (OpenAPI 3.1), `CLAUDE.md` (quy tắc cho Claude).

**Thành viên mới:** đọc [docs/README.md](docs/README.md), phần 1 "Hướng dẫn nhóm" (ai phụ trách gì, file nào làm gì, cách làm việc).

### Chạy

```bash
npm install
npm run dev            # http://localhost:3000, mở /inbox (bản thử: tải lại trang là xoá chat)
npm start              # bản chính thức, cần STAFF_TOKEN riêng; xem docs/README.md mục "Đưa lên mạng"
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
| `backend/src/svc/<service>/` | 11 service (auth, tenant, shop, order, payment, shipping, booking, inbox, customer, channel, ai): logic + API `routes.ts` + cổng `index.ts`. Xem [docs/README.md](docs/README.md#kiến-trúc-service) |
| `backend/src/gateway/` | API gộp dữ liệu nhiều service + ghép file giao diện nhân viên |
| `backend/src/shared/` | Dùng chung: bảo mật, lỗi, sự kiện trực tiếp, kho file |
| `backend/supabase/migrations/` | Cấu trúc database (PGlite khi dev, Postgres khi có `DATABASE_URL`) |
| `backend/tests/` | Test tự động (Vitest) |
| `frontend/index.html` | Trang web |
| `frontend/chatos/js/`, `css/` | Giao diện nhân viên, mỗi file một phần màn hình; server ghép thành `/chatos.js`, `/chatos.css` |
| `frontend/widget/widget.ts` | Khung chat của khách (nguồn) |
| `frontend/public/` | Logo, cờ, `widget.js` (bản build) |
| `docs/README.md` | Toàn bộ tài liệu (hướng dẫn nhóm, kỹ thuật, nhật ký) |
| `docs/AI-HOC.md` | Kiến thức AI đọc mỗi lần trả lời khách: sửa file này để dạy AI |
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

