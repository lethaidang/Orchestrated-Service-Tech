# Kế hoạch, việc cần làm, nhật ký và báo cáo

Gộp từ các file kế hoạch và báo cáo theo ngày. Mỗi phần giữ nguyên nội dung gốc. Mục lục:

1. Việc cần làm
2. Kế hoạch SaaS + microservices
3. Nhật ký thay đổi
4. Báo cáo triển khai SaaS
5. Báo cáo rà soát 24/12
6. Báo cáo kiểm toán code 24/12
7. Kiểm toán toàn bộ mã nguồn 24/12
8. Gia cố bảo mật 24/12
9. Khoá hội thoại 24/12
10. Sửa lỗi 24/12
11. Sửa CI typecheck 24/12
12. Sửa CI ranh giới runtime 24/12

---

## Việc cần làm

<!-- trước đây: docs/LICH-SU.md -->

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
| — | Panel Codex / Claude trong Orca (20/12) | Plugin "Claude & Codex Sky", xem `tools/orca-theme/codex/PROMPT-THEME-CODEX.md`. Commit `86a956e`. |
| 2 | Cứu DB cũ | Đã sửa bằng `pg_resetwal`. DB chính `.data/pglite` giờ có **15 hội thoại, 122 tin nhắn, 15 hồ sơ khách** (dữ liệu tới 23:52 ngày 4/12/2026), đã nâng cấp lên migration 0023. |
| 3 | Lưu code hôm nay | Commit `8745a4d`, đã push lên nhánh **`fnb-local`** trên GitHub. |
| 4 | So sánh 2 hướng code | Xem mục "So sánh" bên dưới. |
| — | Xoá `.data` khỏi lịch sử git | `main` và `fnb-local` trên GitHub không còn commit nào chứa `.data`. |
| 1.1 | Chuyển repo sang Private | Theo ghi chú tại thời điểm cập nhật 20/12/2026: repo và 2 commit cũ trả 404 với người ngoài; cần xác minh lại trên GitHub khi cần. |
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

### ⚠️ Ghi chú lịch sử về sự cố GitHub (chưa xác minh hiện trạng)

> **Lưu ý rà soát 24/12/2026:** phần dưới là ghi chú cũ và mâu thuẫn với mục 1.1 ở phía trên. Mã nguồn trong ZIP không thể xác nhận quyền hiển thị repository hay trạng thái cache của GitHub. Không làm theo bước chuyển Private hoặc kết luận repository đang Public chỉ dựa trên ghi chú này; hãy kiểm tra trực tiếp mục Settings → General → Danger Zone và mở các commit bằng cửa sổ ẩn danh trước khi thao tác.

Tại thời điểm ghi chú cũ, repo `github.com/lethaidang/Orchestrated-Service-Tech` được ghi nhận là **đang công khai**, và người ghi chú cho rằng GitHub vẫn mở được 2 commit cũ có dữ liệu khách hàng:
`2ef6f8242cf9b60a58254119f45d2cb26afe169c` và `10d0c7cf4e1071272877288e75e42600b49b536e` (commit "refactor: modernize stack…").

#### Các bước xử lý lịch sử (chỉ thực hiện sau khi đã xác minh)
1. Kiểm tra visibility thực tế tại https://github.com/lethaidang/Orchestrated-Service-Tech/settings.
2. Chỉ đổi visibility khi repository vẫn đang Public và chủ sở hữu quyết định cần chuyển Private.

#### Yêu cầu GitHub xử lý cache (nếu xác minh vẫn còn dữ liệu nhạy cảm truy cập được)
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

#### Nếu dữ liệu cá nhân thật đã từng bị truy cập công khai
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
- Web chạy: `npm run dev` → http://localhost:3000 (mặc định đăng nhập bằng username + password; demo bypass local chỉ bật bằng `CHATOS_DEV_BYPASS=1`).
- Khi đưa lên server thật: điền `PUBLIC_BASE_URL`, `ALLOWED_ORIGIN`, đổi `STAFF_TOKEN`.
- Bản sao lưu lịch sử git trước khi xoá `.data` (giữ tới khi xong việc 1, rồi xoá):
  `C:\Users\PC\AppData\Local\Temp\claude\s\279428850027\scratchpad\repo-backup-before-purge.bundle`
  `C:\Users\PC\AppData\Local\Temp\claude\s\279428850027\scratchpad\github-main-before-purge.bundle`

---

## Kế hoạch SaaS + microservices

<!-- trước đây: docs/LICH-SU.md -->

**Phiên bản:** 1.0  
**Ngày:** 24/12/2026  
**Phạm vi:** Kế hoạch sản phẩm, kiến trúc backend, bảo mật, vận hành và thương mại hóa. Chưa thay đổi mã nguồn ứng dụng.

---

### 1. Tầm nhìn và mục tiêu

Xây dựng ChatOS thành nền tảng SaaS B2B cho nhà hàng, quán cà phê, chuỗi F&B và đơn vị kinh doanh dịch vụ ăn uống tại Việt Nam.

**Định vị:** một nền tảng hợp nhất hội thoại đa kênh, AI chăm sóc khách, quản lý đơn/đặt bàn và vận hành nhiều chi nhánh.

Sản phẩm phải có khả năng:

- Phục vụ nhiều doanh nghiệp (tenant) trên cùng nền tảng nhưng cách ly dữ liệu tuyệt đối.
- Mỗi doanh nghiệp có nhiều chi nhánh, nhân viên, tài khoản kênh và chính sách AI riêng.
- Bán theo gói tháng/năm, đo được mức sử dụng và tự động áp dụng hạn mức.
- Chịu được webhook trùng, nhà cung cấp bên ngoài gián đoạn, worker chết và deploy lỗi.
- Theo dõi được hoạt động, chi phí AI, doanh thu SaaS, lỗi và lịch sử thao tác.
- Có thể tách từng domain thành microservice thực sự khi có nhu cầu tải, đội ngũ hoặc yêu cầu triển khai độc lập.

**Nguyên tắc đã giữ từ các yêu cầu trước:** giao diện nhân viên đăng nhập bằng username + password; không có trang đăng ký công khai. Tài khoản được tạo bởi quản trị nền tảng hoặc qua lời mời từ chủ doanh nghiệp.

### 2. Hiện trạng đã xác minh từ mã nguồn

Dự án đang có một nền móng tốt:

- Node.js 22+, TypeScript, Fastify 5.
- PostgreSQL/Supabase trong môi trường triển khai; PGlite cho local/test.
- 10 domain module: auth, shop, order, payment, shipping, booking, inbox, customer, channel, ai.
- Có schema `svc_*`, cổng `index.ts` và test ranh giới module.
- Có tích hợp AI provider, Messenger/Instagram/Zalo/web widget, VietQR, menu, order, booking.
- Có OpenAPI, migrations, GitHub Actions và tài liệu vận hành.

Tuy nhiên, cần gọi đúng tên kiến trúc: đây hiện là **modular monolith có ranh giới domain**, chưa phải 10 microservice độc lập. Các module vẫn được đăng ký vào cùng Fastify process và dùng một PostgreSQL.

#### Các khoảng trống phải giải quyết trước khi bán nhiều khách hàng

1. `backend/src/server.ts` lấy một `property` mặc định theo slug `hostia-demo-homestay`, rồi truyền object này vào các route. Đây chưa phải cơ chế chọn tenant/location theo người dùng đang đăng nhập.
2. `svc_auth.staff_users` và `staff_sessions` hiện chưa có quan hệ membership/role rõ ràng tới doanh nghiệp và chi nhánh. Các tài khoản đăng nhập chưa có quyền khác nhau theo owner/manager/agent.
3. Hook xác thực hiện chuyển session hợp lệ thành `STAFF_TOKEN` chung cho các route inbox cũ. Điều này đủ cho ứng dụng đơn tenant hiện tại nhưng không đủ làm ranh giới quyền cho SaaS nhiều tenant.
4. `property_members` trong migration ban đầu dùng `auth.users` của Supabase, trong khi tài khoản nhân viên mới là bảng `staff_users` tự quản lý. Cần thiết kế lại quan hệ này, không thể mặc định hai hệ tài khoản đã liên thông.
5. `shared/events.ts` dùng `EventEmitter` trong bộ nhớ tiến trình. Khi chạy nhiều instance, instance khác không nhận sự kiện; không thể dùng nó làm event bus phân tán.
6. Rate limiter hiện có trạng thái trong bộ nhớ tiến trình. Khi scale nhiều instance, hạn mức không còn nhất quán.
7. Media/ảnh/tệp đang được lưu qua lớp file-store và có phần dữ liệu nằm trong PostgreSQL. Cần chuyển sang object storage riêng cho sản phẩm thương mại.
8. `payment` hiện là thanh toán đơn F&B/VietQR, chưa phải hệ thống thu phí thuê bao ChatOS. Hai domain phải tách riêng.
9. Chưa có subscription, entitlements, usage metering, onboarding doanh nghiệp, platform admin và audit log đầy đủ.

**Kết luận:** chưa nên tách server ngay. Làm multi-tenancy, authorization và reliability trước; sau đó tách các service có lý do vận hành thực tế.

### 3. Kiến trúc mục tiêu

#### 3.1. Kiến trúc đích

```mermaid
flowchart TB
  C1[Staff Web App]
  C2[Customer Web Widget]
  C3[Meta / Instagram / Zalo]
  C4[Platform Admin]

  EDGE[CDN / WAF / TLS]
  GW[API Gateway / BFF]

  ID[Identity & Tenant]
  IN[Inbox & Conversation]
  CH[Channel Connectors]
  AI[AI Orchestrator]
  COM[Commerce: Menu / Order / Booking / Shipping]
  BILL[SaaS Billing & Usage]
  MEDIA[Media Service]
  NOTI[Notification Worker]

  BUS[Durable Event Bus / Job Queue]
  DB[(PostgreSQL - service-owned data)]
  REDIS[(Redis - cache / distributed limits)]
  OBJ[(Private Object Storage)]
  OBS[Logs / Metrics / Traces / Alerts]

  C1 --> EDGE
  C2 --> EDGE
  C3 --> EDGE
  C4 --> EDGE
  EDGE --> GW
  GW --> ID
  GW --> IN
  GW --> COM
  GW --> BILL
  GW --> MEDIA
  CH --> BUS
  IN --> BUS
  BUS --> AI
  BUS --> NOTI
  BUS --> COM
  ID --> DB
  IN --> DB
  CH --> DB
  AI --> DB
  COM --> DB
  BILL --> DB
  MEDIA --> OBJ
  GW --> REDIS
  ID --> OBS
  IN --> OBS
  CH --> OBS
  AI --> OBS
  COM --> OBS
  BILL --> OBS
```

#### 3.2. Triển khai theo hai nấc

**Nấc A — Microservice-ready (bắt buộc cho pilot):**

- Giữ một repository và có thể giữ một app deployment ban đầu.
- Mỗi domain có interface/cổng riêng, schema riêng, migration riêng, API contract riêng.
- Không truy vấn trực tiếp bảng của domain khác.
- Giao tiếp nội bộ qua interface; các tác vụ bất đồng bộ đi qua outbox/queue.
- Mỗi request đều có `tenant_id`, actor, request ID và authorization context.
- Không tạo thêm service chỉ để có nhiều thư mục hoặc nhiều tên gọi.

**Nấc B — Microservices độc lập (khi đủ điều kiện):**

- Mỗi service có process, deployment, health/readiness, scaling, secrets và database ownership riêng.
- Không có foreign key xuyên database; dùng ID và domain events.
- Giao tiếp đồng bộ qua HTTP/gRPC với timeout/circuit breaker; giao tiếp bất đồng bộ qua message broker.
- Có retry, idempotency, dead-letter queue và tracing xuyên service.

#### 3.3. Các service đích

| Service | Trách nhiệm | Ưu tiên tách |
|---|---|---:|
| Identity & Tenant | Login, session, organization, location, membership, RBAC | Cao |
| API Gateway / BFF | Routing, auth context, rate limit, response composition | Cao |
| Inbox | Conversation, message, assignment, handoff, SSE/realtime | Cao |
| Channel Connectors | Meta, Instagram, Zalo, webhooks, send/receive | Rất cao |
| AI Orchestrator | LLM routing, prompt, RAG, tool calls, AI usage, human handoff | Rất cao |
| Commerce | Shop/menu, order, booking, shipping và nghiệp vụ F&B | Trung bình |
| SaaS Billing & Usage | Plans, subscriptions, invoices, quotas, usage metering | Cao |
| Media | Upload, scan, private storage, signed URL, retention | Trung bình |
| Notification/Worker | Retry, reminders, outbound jobs, scheduled jobs | Cao |
| Platform Admin | Quản trị khách hàng, support, plan override, system status | Trung bình |

Không cần biến 10 module hiện tại thành 10 server ngay. Nhóm service trên là ranh giới triển khai mục tiêu; `payment` hiện tại của đơn hàng thuộc Commerce, còn `SaaS Billing` là domain độc lập.

### 4. Multi-tenancy — ưu tiên số 1

#### 4.1. Domain model đề xuất

```text
platform_admins
organizations (tenant)
locations (chi nhánh; kế thừa property hiện tại nếu phù hợp)
users (tài khoản đăng nhập)
organization_memberships (user ↔ tenant + role)
location_memberships (user ↔ location, nếu cần giới hạn chi nhánh)
sessions
invitations
roles / permissions
```

Mỗi nghiệp vụ có ít nhất một `tenant_id`; dữ liệu vận hành theo chi nhánh có thêm `location_id` hoặc giữ `property_id` như khóa chi nhánh trong giai đoạn chuyển tiếp.

#### 4.2. Quy tắc cách ly bắt buộc

- `tenant_id` phải được lấy từ session/membership đã xác thực, không tin tenant ID do browser gửi lên.
- Không có query business-data nào chạy nếu thiếu tenant context.
- Mọi query đọc/ghi phải lọc tenant; mọi unique constraint nghiệp vụ phải tính cả tenant/location thích hợp.
- Dùng composite foreign key khi hai bản ghi cùng tenant để ngăn liên kết chéo tenant.
- Dùng PostgreSQL Row-Level Security làm lớp bảo vệ thứ hai; app DB role không được bypass RLS trong hoạt động thông thường.
- Nếu dùng connection pool, tenant context phải được đặt trong transaction (`SET LOCAL`) và không rò sang request tiếp theo.
- Job, webhook, SSE, media token và background worker cũng phải mang tenant context.
- Có bộ test âm: tenant A không đọc, sửa, xóa, tải file, subscribe event hay gọi webhook của tenant B được.

#### 4.3. Roles ban đầu

| Role | Phạm vi |
|---|---|
| Platform Super Admin | Toàn nền tảng, hỗ trợ và quản lý tenant |
| Organization Owner | Toàn bộ tenant, billing và mời nhân viên |
| Organization Admin | Cấu hình, nhân viên, kênh và dữ liệu tenant |
| Branch Manager | Quản lý các chi nhánh được cấp quyền |
| Agent / Staff | Hộp thư và tác vụ được phân công |
| Analyst / Read-only | Chỉ xem báo cáo được cấp |

Mọi endpoint phải kiểm tra permission ở backend. Ẩn nút trên frontend không được xem là phân quyền.

### 5. Identity, login và quản lý tài khoản

- Giữ trang login username + password; không có public sign-up.
- Tài khoản đầu tiên của doanh nghiệp được tạo bởi platform admin hoặc sales/onboarding; chủ doanh nghiệp mời nhân viên sau khi đăng nhập.
- Session nên chuyển sang cookie `HttpOnly`, `Secure`, `SameSite` phù hợp; có CSRF protection cho thao tác thay đổi dữ liệu. Tránh giữ bearer token dài hạn ở vùng JavaScript đọc được.
- Có revoke session theo thiết bị, logout mọi thiết bị, rotate session và chính sách hết hạn.
- Thêm MFA (TOTP/passkey) cho owner và platform admin.
- Password hashing dùng cấu hình đạt khuyến nghị OWASP; bảo vệ reset password bằng token một lần, hết hạn ngắn và không tiết lộ tài khoản có tồn tại hay không.
- Audit các hành động login fail/success, đổi mật khẩu, mời nhân viên, đổi role, đổi cấu hình kênh.
- `STAFF_TOKEN` chỉ tồn tại như credential nội bộ giữa hệ thống trong giai đoạn chuyển đổi; không dùng làm định danh/role của nhân viên và không gửi xuống browser.

### 6. Backend reliability và giao tiếp service

#### 6.1. Event-driven workflows

Ví dụ inbound message:

1. Webhook nhận request, kiểm chữ ký và xác định channel account → tenant/location.
2. Ghi sự kiện inbound và idempotency key.
3. Trả ACK sớm cho Meta/Zalo.
4. Worker xử lý message, lưu hội thoại, gọi AI khi được phép.
5. Nếu cần nhân viên, phát sự kiện handoff.
6. Outbound worker gửi câu trả lời; cập nhật delivery status.
7. Retry có exponential backoff + jitter; lỗi cuối chuyển DLQ và có màn hình replay.

#### 6.2. Bắt buộc có

- Transactional outbox: ghi thay đổi nghiệp vụ và event trong cùng transaction.
- Inbox/deduplication: xử lý webhook hoặc event trùng một cách idempotent.
- Idempotency key cho gửi tin, tạo order, tạo payment, tạo booking và webhook billing.
- Timeout cho mọi HTTP/LLM/provider call.
- Retry chỉ cho lỗi tạm thời; không retry mù các lỗi 4xx nghiệp vụ.
- Circuit breaker/bulkhead cho provider ngoài.
- DLQ, replay tool và dashboard job.
- Distributed rate limiter thay cho Map trong bộ nhớ khi chạy nhiều instance.
- Outbox/queue phải giữ được dữ liệu khi app restart hoặc deploy.

Giai đoạn đầu có thể dùng PostgreSQL outbox + một job runner/Redis queue. Khi tách service thực sự, chọn broker bền vững như NATS JetStream hoặc RabbitMQ sau một spike kỹ thuật; chỉ chọn một broker chính, không triển khai cả hai nếu không có nhu cầu.

### 7. Data platform và file storage

- PostgreSQL managed ở region phù hợp với khách hàng và yêu cầu pháp lý; schema/service ownership rõ ràng.
- Migrations có version, lock, backup trước migration rủi ro, kiểm tra backward compatibility và quy trình rollback.
- Dùng expand → backfill → switch reads/writes → contract; không đổi lớn schema và code trong cùng một bước khó rollback.
- Index theo tenant/location và pattern truy vấn thực tế; có query plan review cho inbox và reporting.
- Ảnh, audio, PDF và tài liệu chuyển sang private object storage (S3-compatible/R2/Supabase Storage); DB chỉ lưu metadata + object key.
- File được kiểm MIME/extension/size, chống path traversal, có signed URL thời hạn ngắn, retention và deletion lifecycle.
- Backup database tự động, PITR khi gói hỗ trợ; backup object storage và kiểm thử restore định kỳ.
- Đặt mục tiêu RPO/RTO bằng văn bản trước khi chọn gói hạ tầng; không quảng cáo SLA khi chưa có monitoring và năng lực hỗ trợ tương ứng.

### 8. AI platform — chất lượng và kiểm soát chi phí

- Mỗi tenant có knowledge base, prompt, tone, menu, chính sách và cấu hình riêng.
- Retrieval/vector search bắt buộc lọc theo tenant/location; test chéo tenant.
- Không dùng hội thoại của khách hàng A để trả lời hoặc huấn luyện cho khách hàng B nếu không có căn cứ và đồng ý phù hợp.
- Có provider adapter cho Gemini/OpenAI/Anthropic; model routing và fallback cấu hình được.
- Timeout, token limits, per-tenant budgets, per-conversation rate limits và circuit breaker.
- Ghi usage theo tenant: model, input/output tokens, latency, success/fail, cost estimate; che/redact dữ liệu nhạy cảm trong log.
- AI tool calls có quyền hạn tối thiểu; hành động có hệ quả tài chính (chốt đơn, xác nhận thanh toán, hủy booking) phải theo quy tắc xác nhận rõ ràng.
- Có human handoff, câu trả lời dự phòng và màn hình review câu trả lời AI.
- Phát hành prompt theo version; có regression dataset và đánh giá chất lượng trước khi đưa prompt/model mới lên production.
- Cho phép BYOK (khách tự nhập API key) ở gói phù hợp; mã hóa secret bằng KMS/envelope encryption, không lưu plain text.

### 9. Kết nối kênh và tích hợp bên ngoài

#### Channel lifecycle

- Mỗi channel account thuộc một tenant và location.
- Lưu token/secret đã mã hóa; có trạng thái kết nối, thời điểm hết hạn, reconnect flow và health indicator.
- Quản lý webhook verify/signature, subscription, provider API version và quyền truy cập.
- Có sandbox/test mode; webhook fixtures; kiểm tra chữ ký và replay attack.
- Không giả định tất cả kênh có cùng khả năng sửa/thu hồi tin nhắn; capability matrix theo provider.
- Có idempotency theo provider event/message ID; bảo toàn thứ tự cần thiết.
- Lưu consent, nguồn dữ liệu và sự kiện khách yêu cầu xóa/ẩn theo chính sách.

Điều kiện thương mại: hoàn tất yêu cầu app review, quyền và chính sách của Meta/Zalo cùng hướng dẫn kết nối cho khách hàng; không coi API key developer của đội dự án là tích hợp đã sẵn sàng bán đại trà.

### 10. SaaS Billing và monetization

Tách thành service/bounded context riêng; không dùng bảng `orders` hoặc `payment` cho thu phí thuê bao.

#### Data model

```text
plans
plan_features / entitlements
subscriptions
subscription_items
invoices
billing_payment_attempts
billing_webhook_events
usage_events
usage_daily_rollups
coupons / trials (nếu cần)
```

#### Gói sản phẩm đề xuất để thử nghiệm

| Gói | Khách hàng | Giới hạn để xác định khi pilot |
|---|---|---|
| Starter | Quán nhỏ | 1 chi nhánh, số nhân viên/kênh/hội thoại/AI credits giới hạn |
| Growth | Nhà hàng đang phát triển | Nhiều nhân viên, nhiều kênh, AI và báo cáo nâng cao |
| Business | Chuỗi F&B | Nhiều chi nhánh, phân quyền nâng cao, export, API và hỗ trợ ưu tiên |
| Enterprise | Khách hàng lớn | SLA theo hợp đồng, cấu hình riêng, SSO/retention/integration riêng |

Chưa chốt giá cho đến khi phỏng vấn khách hàng và tính cost-to-serve. Các đơn vị đo nên thử nghiệm: số chi nhánh, số nhân viên, channel accounts, số cuộc hội thoại, AI credits/tokens và storage.

#### Quy tắc billing

- Có trial, active, past_due, grace_period, suspended, canceled.
- Webhook thanh toán có verify signature, event deduplication và reconciliation.
- Không khóa/xóa dữ liệu khách ngay khi thanh toán trễ; có grace period, cảnh báo và chế độ read-only theo hợp đồng.
- Có trang hóa đơn, lịch sử thanh toán, thay đổi gói, hủy/gia hạn và tải dữ liệu.
- Thanh toán đơn ăn/uống của nhà hàng với khách cuối và thanh toán phí SaaS với ChatOS phải khác bảng, khác webhook secret, khác báo cáo và khác quyền truy cập.

### 11. Platform Admin và trải nghiệm người dùng

#### Các giao diện

1. **Marketing website:** giới thiệu sản phẩm, bảng giá, tính năng, tài liệu, chính sách, liên hệ/demo.
2. **Staff application:** login username/password, inbox, AI, menu/order/booking và analytics.
3. **Tenant settings:** doanh nghiệp, chi nhánh, nhân viên, phân quyền, kết nối kênh, knowledge base, AI budgets, subscription.
4. **Platform admin:** tenant list, trạng thái thanh toán, usage, health, impersonation có kiểm soát/audit, support tickets, feature flags và incidents.

#### Sitemap/SEO

- Sitemap chỉ dành cho website marketing và tài liệu công khai.
- Dashboard, login, API, tenant data và các trang riêng tư phải `noindex`/được bảo vệ; không dùng sitemap để liệt kê màn hình nội bộ.
- Có sitemap index nếu nội dung marketing/help lớn; canonical URL, robots và structured data phù hợp.

### 12. Security, privacy và compliance

#### Kỹ thuật

- Lập threat model cho tenant isolation, account takeover, webhook spoofing, SSRF, file upload, prompt injection, secret leakage và abuse.
- Dùng OWASP ASVS 5.0 làm checklist verification; lấy Level 2 làm baseline mục tiêu cho ứng dụng xử lý dữ liệu doanh nghiệp, điều chỉnh theo risk assessment.
- Kiểm tra dependency, secret scanning, SAST, container scanning và SBOM trong CI.
- TLS, secrets manager, encryption at rest, mã hóa channel tokens/API keys và log redaction.
- Audit log append-only cho hành động nhạy cảm.
- Penetration test độc lập trước khi đưa khách hàng có dữ liệu thật lên diện rộng.

#### Việt Nam

Cần tư vấn pháp lý trước launch để xác định vai trò của ChatOS và từng khách hàng (bên kiểm soát/xử lý dữ liệu), mục đích xử lý, thông báo/đồng ý, lưu trữ, xóa, quyền của chủ thể dữ liệu, chia sẻ với Meta/Zalo/LLM provider, chuyển dữ liệu xuyên biên giới và hợp đồng xử lý dữ liệu.

Các văn bản cần đưa vào legal checklist:

- Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15, hiệu lực 01/01/2026.
- Nghị định 356/2025/NĐ-CP hướng dẫn Luật Bảo vệ dữ liệu cá nhân, hiệu lực 01/01/2026.
- Luật Trí tuệ nhân tạo số 134/2025/QH15, hiệu lực 01/03/2026.
- Luật Thương mại điện tử số 122/2025/QH15, hiệu lực 01/07/2026; cần đánh giá phạm vi áp dụng dựa trên cách ChatOS cung cấp widget/đặt hàng/kết nối người mua và nhà bán.

Không kết luận chỉ dựa trên tên gọi SaaS. Phạm vi nghĩa vụ cụ thể phải được luật sư/đơn vị compliance rà theo cách xử lý dữ liệu và mô hình kinh doanh thực tế.

### 13. CI/CD, infrastructure và observability

#### Environments

- `local`: PGlite/test fixtures và mock provider.
- `staging`: gần giống production, dùng test tenant/channel credentials.
- `production`: database, object storage, queue và secrets riêng; không dùng demo seed hoặc dev reset.

#### Pipeline

1. Format/lint/typecheck.
2. Unit + integration tests.
3. Tenant isolation and authorization tests.
4. OpenAPI contract validation + generated client drift check.
5. Dependency/security scanning + secret scan.
6. Build frontend/widget/backend Docker image.
7. Migration compatibility check.
8. Deploy staging → smoke tests → manual/automated approval → production.
9. Post-deploy health checks; rollback strategy and migration compatibility.

#### Observability

- Structured logs với `request_id`, `trace_id`, `tenant_id` (không ghi PII nhạy cảm), `service`, `version`.
- OpenTelemetry traces qua gateway → service → queue → LLM/provider.
- Metrics: request rate/error/latency, queue depth/age, webhook lag, AI token/cost, DB pool, storage, billing errors.
- Alert theo symptom: login failures, webhook backlog, provider outage, DB saturation, error budget.
- Status page và incident runbook; không chỉ có một endpoint `/health`.

#### Hạ tầng tối thiểu trước pilot

- Managed PostgreSQL có backup/PITR phù hợp.
- App runtime trả phí hoặc container platform ổn định; không dùng Render Free làm production.
- Redis/queue khi bắt đầu xử lý job phân tán.
- Private object storage.
- Domain, TLS, DNS, CDN/WAF.
- Error monitoring, logs, metrics và alerts.
- Secrets manager và tách credentials theo environment.

### 14. Roadmap triển khai

Thời lượng dưới đây là timebox kế hoạch để ước lượng phạm vi, không phải cam kết tiến độ. Chỉ chuyển phase khi tiêu chí nghiệm thu đạt.

#### Phase 0 — Product discovery & architecture (1–2 tuần)

**Deliverables:**
- Product Requirement Document (PRD) cho nhóm khách hàng đầu tiên.
- User flows: platform admin, owner, manager, staff, customer.
- Domain model và ERD multi-tenant.
- Architecture Decision Records (ADR) cho database, queue, storage, auth, deployment.
- Threat model và data inventory.
- Kế hoạch chuyển dữ liệu từ 1 property hiện tại sang 1 tenant + 1 location.

**Gate:** xác định ICP, MVP scope, channel integrations và cách thu tiền.

#### Phase 1 — SaaS foundation & tenant isolation (2–4 tuần)

**Deliverables:**
- Tenant, location, user, memberships, roles, sessions, invitations.
- Username/password login giữ nguyên UI; account provisioning không có public sign-up.
- Tenant context middleware và permission policy.
- Tenant-scoped DB queries, RLS và audit log.
- Migration/backfill dữ liệu hiện tại.
- Tests chứng minh tenant A không truy cập tenant B.

**Gate:** 0 test cross-tenant leak; không route nghiệp vụ nào dùng `property` global mặc định để xác định tenant người dùng.

#### Phase 2 — Backend reliability (2–3 tuần)

**Deliverables:**
- Outbox + worker + idempotency + retry/DLQ.
- Webhook ACK nhanh và xử lý nền.
- Distributed rate limits.
- Cross-instance realtime (Redis/NATS), không dùng riêng EventEmitter trong process.
- Object storage và signed media URLs.
- Timeout/circuit breaker cho AI/channel providers.

**Gate:** test webhook trùng, worker restart, queue retry và multi-instance realtime.

#### Phase 3 — SaaS control plane & billing (2–3 tuần)

**Deliverables:**
- Platform admin tạo tenant và mời owner.
- Tenant settings, staff management, role management.
- Plans, entitlements, subscriptions, invoices, usage metering.
- Billing webhook verify/dedup/reconcile.
- Usage enforcement và grace period.

**Gate:** có thể onboarding tenant, thay gói, thu tiền thử nghiệm và xem được usage/cost.

#### Phase 4 — Pilot F&B (2–4 tuần)

**Deliverables:**
- Onboarding 3–5 doanh nghiệp thiết kế pilot.
- Kết nối kênh theo quy trình chính thức.
- AI knowledge base theo tenant, human handoff và safe actions.
- Runbooks cho support, reconnect kênh, webhook replay và dữ liệu.
- E2E test và load test cơ bản.

**Gate:** khách hàng hoàn thành onboarding không cần sửa DB thủ công; không lẫn dữ liệu; support xử lý được sự cố thường gặp.

#### Phase 5 — Extract true microservices & scale (sau pilot)

Thứ tự xem xét:

1. Channel webhooks/connectors — traffic và retry độc lập.
2. AI workers — giới hạn concurrency, model cost, timeout và scaling độc lập.
3. Notifications/background jobs — lịch chạy và retry riêng.
4. Identity/Tenant — ranh giới bảo mật quan trọng, có thể tách khi auth/session ổn định.
5. Inbox/Commerce — chỉ tách khi tải, ownership team hoặc release cadence cần thiết.
6. SaaS Billing — tách riêng khi cần payment workflows/reporting/compliance độc lập.

Mỗi lần tách phải có benchmark, ADR, contract test, migration plan, rollback và dashboard trước khi chuyển traffic.

### 15. Tiêu chí nghiệm thu sản phẩm thương mại

#### Bảo mật và dữ liệu

- Tenant A không thể đọc/sửa/xóa dữ liệu tenant B ở API, SQL, media, SSE, queue, logs và AI retrieval.
- Owner không thể tự cấp quyền platform admin.
- Mọi thao tác nhạy cảm đều có audit trail.
- Có quy trình export/delete tenant và retention policy.
- Secrets không xuất hiện trong response/log/source control.

#### Độ tin cậy

- Webhook/event xử lý idempotent.
- Provider outage không làm mất webhook; có retry + DLQ + replay.
- Có backup và đã diễn tập restore.
- Có health/readiness, metrics, alert và incident runbook.
- Có staging/prod isolation và rollback được.

#### Thương mại

- Platform admin có thể tạo tenant và gán plan.
- Tenant owner có thể mời nhân viên và kết nối kênh.
- Usage hiển thị rõ và enforcement theo plan.
- Có billing lifecycle, invoice/payment history và xử lý quá hạn.
- Có terms of service, privacy notice, DPA, SLA/support policy và quy trình hoàn/hủy theo chính sách.

#### Trải nghiệm

- Login không có đăng ký công khai.
- Onboarding rõ ràng, có checklist trạng thái kết nối kênh.
- Responsive, accessibility cơ bản, empty/loading/error states đầy đủ.
- Tài liệu hướng dẫn cho owner và agent.

### 16. Chỉ số cần đo

- Time-to-first-value: từ tạo tenant đến nhận tin nhắn đầu tiên.
- Channel connection success rate.
- Webhook processing latency và retry rate.
- AI containment / handoff rate, AI response latency, thumbs up/down.
- Conversations per tenant, monthly active locations/users.
- AI cost per tenant và gross margin per plan.
- Trial-to-paid conversion, churn, expansion revenue.
- Support ticket volume và time-to-resolution.

Chưa đặt cam kết uptime, giá bán hay SLA trước khi có dữ liệu pilot và chi phí vận hành thật.

### 17. Những thứ cần chuẩn bị

#### Quyết định từ chủ dự án

- Chọn ICP đầu tiên: quán đơn lẻ, nhà hàng nhiều chi nhánh hay chuỗi.
- Chọn kênh bắt buộc có ở MVP: Messenger, Instagram, Zalo, website.
- Chọn phạm vi MVP: inbox + AI + order hay phải có booking/shipping ngay.
- Quyết định có cho khách tự đăng ký không: kế hoạch này mặc định **không có public sign-up**, onboarding do platform admin/sales thực hiện.
- Chọn gói/metric thử nghiệm và chính sách dùng AI.
- Xác nhận dữ liệu demo hiện tại được chuyển thành tenant pilot hay phải làm sạch hoàn toàn.

#### Tài khoản/hạ tầng

- GitHub organization/repository và branch protection.
- Domain chính, ví dụ `chatos.vn` (chỉ là gợi ý, cần kiểm tra khả dụng trước khi mua).
- Domain app/admin tách khỏi marketing site nếu cần.
- Managed Postgres, object storage, queue/cache, hosting trả phí.
- Secrets manager, monitoring/error tracking.
- Meta Developer App, quyền Instagram/Messenger, Zalo OA developer access và tài khoản thanh toán doanh nghiệp.
- Tài khoản email gửi lời mời, hóa đơn và cảnh báo.

#### Nhân sự tối thiểu

- Product owner/domain expert F&B.
- Backend engineer chịu trách nhiệm tenant/auth/data/events.
- Frontend engineer cho console/onboarding/admin.
- QA automation cho tenant isolation, integration và E2E.
- DevOps/Security (có thể part-time ở giai đoạn đầu).
- Tư vấn pháp lý/kế toán để rà hợp đồng, dữ liệu cá nhân, thuế và hóa đơn.

### 18. Quyết định kiến trúc đề xuất

1. **Không viết lại toàn bộ dự án.** Giữ Fastify/TypeScript và 10 domain module hiện có; refactor bằng adapter, interface và migration có kiểm soát.
2. **Không tách 10 service ngay.** Hoàn thiện modular boundaries và tenant isolation; sau đó tách Channel, AI workers và Notifications trước vì có lý do tải/retry rõ.
3. **Không dùng một `STAFF_TOKEN` chung làm authorization.** Mọi request phải gắn user + tenant + permission; service-to-service có machine identity riêng.
4. **Tách SaaS Billing khỏi F&B Order Payment.** Khác mục đích, quyền, webhook và báo cáo.
5. **Không dùng hosting/database free cho dữ liệu khách hàng thật.** Chỉ dùng staging/preview; production cần backup, monitoring và plan hỗ trợ phù hợp.
6. **Không launch rộng khi chưa có tenant-isolation tests và quy trình restore.** Đây là hai điều kiện go/no-go.

---

### Nguồn kỹ thuật và pháp lý để tham chiếu

- [OWASP ASVS 5.0.0](https://asvs.owasp.org/) — baseline kiểm thử bảo mật ứng dụng.
- [OpenTelemetry](https://opentelemetry.io/docs/what-is-opentelemetry/) — tracing, metrics và logs theo hướng vendor-neutral.
- [AWS Transactional Outbox Pattern](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) — tránh dual-write không nhất quán giữa DB và event broker.
- [Supabase Row Level Security](https://supabase.com/features/row-level-security) — tham chiếu cho lớp cách ly dữ liệu ở DB.
- [OWASP ASVS Downloads](https://asvs.owasp.org/downloads/) — checklist stable release.
- [Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15](https://vanban.chinhphu.vn/default.aspx?docid=214590&pageid=27160) — hiệu lực 01/01/2026.
- [Nghị định 356/2025/NĐ-CP](https://chinhphu.vn/?classid=0&docid=216387&pageid=27160) — hướng dẫn thi hành Luật Bảo vệ dữ liệu cá nhân.
- [Luật Trí tuệ nhân tạo 134/2025/QH15](https://vanban.chinhphu.vn/?docid=216334&orggroupid=1&pageid=27160) — hiệu lực 01/03/2026.
- [Luật Thương mại điện tử 122/2025/QH15](https://chinhphu.vn/?classid=1&docid=216503&orggroupid=1&pageid=27160) — hiệu lực 01/07/2026.

*Đây là kế hoạch kỹ thuật/sản phẩm, không thay thế tư vấn pháp lý hoặc kiểm toán bảo mật độc lập.*

---

## Nhật ký thay đổi

<!-- trước đây: docs/LICH-SU.md -->

Mỗi ngày một mục, ngày mới nhất ở trên. Ghi: đã làm gì, kết quả, việc còn dở.

---

### 22/12/2026

#### Bản đồ thế giới ở tab Giao hàng
- Tìm địa chỉ được mọi nước (vẫn ưu tiên quanh quán); dán toạ độ / link Google Maps ở nước nào cũng được.
- Hình bản đồ (Leaflet 1.9.4 + OpenStreetMap, miễn phí) kéo, phóng to được: chưa chọn thì thấy cả thế giới với ghim quán; chọn rồi thì ghim quán + khách.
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
- Test `tests/boundaries.test.ts` khoá ranh giới (service đọc bảng của service khác → test báo lỗi). Tài liệu: `docs/KY-THUAT.md`.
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
- Thêm `npm start`: luôn chạy bản chính thức, từ chối mã `demo-staff`. Hướng dẫn: `docs/KY-THUAT.md`.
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
| Dọn tài liệu: prompt theme vào `tools/orca-theme/claude/` và `tools/orca-theme/codex/`, sửa lại link | ✅ Đã commit |
| Bong bóng tin nhân viên màu xanh trời nhạt | ✅ Commit `ccff35e` |
| Menu ⋯ của tin nhắn: thu hồi, sửa, xoá phía bạn | ✅ Commit `ccff35e` |
| Khách gửi tin liên tục, bỏ giới hạn 4 giây | ✅ Commit `ccff35e` |

Tất cả nằm trên nhánh `chatos-cap-nhat-12-2026`, đã đẩy lên GitHub; chưa gộp vào `main`.

Kiểm tra: tsc qua, **85/85 test qua**, thử thật trên trình duyệt. Việc còn mở: `docs/LICH-SU.md`.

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
- Rủi ro: khung chat web không còn lớp chống gửi dồn dập (L11 trong `docs/LICH-SU.md`).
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
- Prompt, ảnh, cách cài lại, bảng chỉnh nhanh: `tools/orca-theme/codex/PROMPT-THEME-CODEX.md`. Đã commit `86a956e`.

---

### 19/12/2026

#### Theme Claude chuyển động trong Orca (mod `sky-garden`, không thuộc code web)
- **Lúc Claude làm:** trời đêm full bề ngang, hiện thẳng, sắc nét giống ảnh mẫu: trăng, mây ô vuông, sao, cây. Làm xong thì tan thành sao (1,2 giây).
- **Làm xong:** cụm gọn ở giữa (64 cột, 8 dòng): nhân vật cam nhún nhảy, pháo bông hai màu, 16 bông hoa, dòng chúc mừng cầu vồng. Gửi tin mới thì tan biến.
- Bản to full bề ngang gây khó chịu nên đã thu gọn. Vẽ bằng Raster + blit cho nhẹ. 12/12 test qua.
- Cài ở `C:\Users\PC\.claude\skills\sky-garden`; bản lưu code trong dự án: `tools/orca-theme/claude/sky-garden/`; các bản cũ ở `C:\Users\PC\.claude\backups\`.
- Prompt, ảnh, bảng chỉnh nhanh: `tools/orca-theme/claude/PROMPT-THEME-CLAUDE.md`. Bảng màu web: `docs/KY-THUAT.md`.
- Web có thử full bề ngang do hiểu nhầm, đã hoàn tác hết.
- **Codex:** plugin Orca "Claude & Codex Sky", hai panel bên phải (trời đêm cho Claude, trời sáng cho Codex), cài ở `C:\Users\PC\.orca\codex-sky`, bản lưu `tools/orca-theme/codex/`.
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

#### Cập nhật `docs/KY-THUAT.md` (AI đã học gì)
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

---

## Báo cáo triển khai SaaS

<!-- trước đây: docs/LICH-SU.md -->

**Ngày:** 24/12/2026  
**Cơ sở:** `Orchestrated-Service-Tech-audited.zip`  
**Định hướng:** SaaS F&B multi-tenant; quản trị tài khoản theo lời mời; kiến trúc modular monolith + worker, sẵn sàng tách domain khi đạt điều kiện.

> **Reliability follow-up 24/12/2026:** báo cáo này là snapshot triển khai ban đầu. Source hiện đã tiếp tục tới migration `0047_expire_legacy_media.sql`: webhook nhận event vào durable queue trước ACK, outbox consumer hand-off AI và persist SSE idempotent, rate limit dùng PostgreSQL, widget origins theo tenant, media cũ/mới có expiry, và AI pricing không hợp lệ chuyển sang `unknown`. Xem `docs/LICH-SU.md` và `docs/KY-THUAT.md` để biết trạng thái mới nhất.

### 1. Những gì đã được xây trong source

#### SaaS identity và tenant

- Organization/workspace, branch/property, membership và grant theo chi nhánh.
- Session được ánh xạ tới organization/branch và role; API F&B lấy property từ request-scoped tenant context.
- Bỏ implicit membership khi login. Có tài khoản hợp lệ nhưng không có membership active thì không truy cập được workspace.
- Không có public signup endpoint; account được tạo qua lời mời một lần hoặc lệnh bootstrap Platform Admin. Tài khoản đã tồn tại phải xác minh username/mật khẩu hiện tại mới được nhận membership.
- Role: `owner`, `admin`, `manager`, `agent`, `viewer`; viewer bị chặn mọi mutation. Agent chỉ được thao tác hội thoại/đơn hàng/đặt bàn theo allowlist trong các branch được cấp quyền, không được quản trị kênh, quick replies hoặc xóa dữ liệu. Chưa có phân công/assignment theo từng hội thoại; các API workspace tiếp tục kiểm tra role tại từng route. Owner mới có thể quản lý owner/admin.
- Chuyển branch chỉ khi membership có quyền. Lời mời mặc định scope vào branch hiện tại; re-invitation thay thế grant cũ nhưng không tự đổi role của membership đang active. Kiểm tra xung đột email/username được tách độc lập khi nhận lời mời; thay đổi vai trò/chủ sở hữu serialize theo organization lock để tránh race condition làm mất owner cuối cùng.
- Migration legacy chỉ ánh xạ tài khoản demo/legacy vào workspace tương ứng, không cấp owner toàn cục cho mọi workspace.

#### Onboarding và quản trị

- `Dockerfile` + `compose.yaml`: chạy PostgreSQL/pgvector, API và worker thành các container độc lập trên local/staging.
- `/platform`: console cho Platform Admin để xem metrics, danh sách doanh nghiệp, tạo organization/branch và tùy chọn tạo owner invitation.
- `/invite`: chấp nhận invitation token dùng một lần; nhân viên tạo username/password trong luồng invitation, không phải đăng ký tự do.
- `/workspace`: workspace console cho branch, members, invitations, kênh, store settings, plan/usage.
- `npm run admin:create`: bootstrap Platform Admin từ môi trường bảo mật, không có public super-admin signup.

#### Kênh và secrets

- Workspace có API để quản lý Messenger, Instagram, Zalo OA channel accounts và bật/tắt kênh.
- Access token, app secret và verify token được mã hóa AES-256-GCM khi ghi nếu `CHANNEL_CREDENTIALS_ENCRYPTION_KEY` đã cấu hình. Có CLI `npm run admin:encrypt-channel-credentials` để chuyển credential plaintext cũ sang ciphertext sau khi backup database.
- Backend không trả credential bí mật trong API danh sách hoặc API kết nối.
- Website widget hiện hữu giữ nguyên public-key flow.

**Giới hạn:** mã nguồn có cấu hình và persistence kênh, nhưng mỗi provider vẫn cần credentials thật, cấu hình ứng dụng/webhook/permission của Meta hoặc Zalo và kiểm thử sandbox. Không tuyên bố đã xác thực kết nối tài khoản provider thật.

#### Subscription, usage và quota

- Plans `trial`, `starter`, `growth`, `scale` là dữ liệu khởi tạo; chưa phải bảng giá thương mại được phê duyệt.
- Subscription, trial 14 ngày, invoices, usage events và audit logs.
- Hạn mức branch, seats, channels, inbound messages và AI replies.
- AI quota được reserve trong transaction và có idempotency key; inbound quota cho phép xử lý tin nhắn chạm đúng ngưỡng, không bị hụt một lượt.
- Entitlement được đánh giá theo từng request: subscription active/trial còn hạn, past_due có grace period 3 ngày, canceled-at-period-end còn kỳ được trả phí; khi hết hiệu lực, mutation bị chặn HTTP 402 nhưng workspace/billing vẫn đọc được. Platform Admin không bị áp quota tenant.
- Platform Admin có API cập nhật plan/status thuê bao; kích hoạt lại mở kỳ billing mới, trial reset 14 ngày và hỗ trợ hủy vào cuối kỳ. Đây là thao tác thủ công, chưa có provider tự thu phí.

**Giới hạn:** chưa có checkout, recurring billing, webhook chữ ký nhà cung cấp, reconciliation, refund hoặc invoice-payment state machine cho tiền thuê bao ChatOS. Entitlement hiện thực thi theo trạng thái subscription đã ghi trong DB; chưa có payment provider để tự động chuyển trạng thái này. Payment/VietQR hiện hữu phục vụ đơn hàng F&B, không phải SaaS billing.

#### Worker và outbox

- Worker chạy độc lập bằng `npm run worker`.
- Durable jobs dùng PostgreSQL, lease, `FOR UPDATE SKIP LOCKED`, retry và dead-letter; lease hết hạn sau lần thử cuối được chuyển sang dead-letter thay vì chạy vượt retry budget.
- Scheduled jobs dọn dữ liệu cũ và hết hạn trial.
- Outbox events có retry budget, `dead_at`, `last_error`; worker không đánh dấu đã publish nếu chưa có consumer.
- Migration `0042_outbox_dead_letters.sql` thêm max attempts và trạng thái dead-letter; `0043_outbox_lease_owner.sql` bảo vệ ownership của outbox lease.

**Giới hạn:** hiện chưa có Kafka/NATS/RabbitMQ và chưa có consumer nghiệp vụ cho `inbox.message.received`; event không có consumer sẽ được giữ lại, retry rồi chuyển dead-letter thay vì bị mất âm thầm. Muốn microservices độc lập phải thêm broker, consumers idempotent, schema versioning và remote service contracts.

#### Nền tảng triển khai

- CI workflow chạy dependency install, TypeScript typecheck, Vitest, frontend syntax, architecture check và widget build.
- Render blueprint định nghĩa web API và worker thành hai dịch vụ riêng, dùng paid always-on plan.
- Deploy hooks chỉ gọi sau khi validation thành công và cần cấu hình GitHub Secrets.
- `/health`, `/robots.txt`, `/sitemap.xml`; OpenAPI được cập nhật cho tenant, invite, billing và Platform Admin API.
- Tài liệu vận hành, ERD, API contract và kiến trúc đã được đồng bộ với 47 migrations.

#### Hardening bổ sung trong bản cập nhật 24/12/2026

- Migration `0044_tenant_rls_ai_delivery.sql` + `0045_fix_recursive_tenant_rls.sql`: runtime role `chatos_app`, `FORCE ROW LEVEL SECURITY` trên operational/control-plane tables, explicit policy cho `staff_users`/`staff_sessions`, AI usage/budget ledger và inbound/outbound idempotency fields.
- PostgreSQL query/transaction đặt `SET LOCAL ROLE chatos_app`, truyền tenant context bằng `set_config(..., true)`; seed sau migration chạy system context để không bypass RLS vô tình.
- Reply, translation, transcription reserve AI credit trước provider call; usage ledger ghi provider/model/token/audio/estimated USD, idempotency key, `reserved/settled/failed/unknown`; workspace có budget control theo tenant.
- Inbound webhook dùng provider message ID làm replay key khi có, ghi message + durable job chung transaction rồi ACK; worker tuần tự theo conversation.
- Outbound message + delivery job được lưu chung transaction; trạng thái `queued/sending/sent/failed/unknown`; retry tự động chỉ với lỗi adapter xác định retryable; kết quả mơ hồ không retry mù. Owner/admin/manager có API và UI để đối soát `unknown` thành sent/failed; thao tác không phát sinh lần gửi mới.
- Hệ thống chủ động gắn cờ nhân viên nếu AI đã chạy nhưng chưa lưu được kết quả, tránh gọi model lần nữa và tính phí/gửi câu trả lời trùng. Cleanup đánh dấu reservation AI bị treo quá 10 phút thành `unknown` để ledger không giữ trạng thái `reserved` vô hạn; provider xác nhận thất bại sẽ giải phóng USD reserve, nhưng credit attempt vẫn được ghi nhận.
- Full-source audit follow-up: migration 0045 removes recursive RLS between properties and organization_properties; bootstrap, public media capability lookup, demo seed/reset and backfill run under explicit system context. Google Maps short-link expansion now enforces exact HTTPS host allowlists, rejects deceptive/user-info hosts and non-Google redirects, and pins the request to validated public DNS addresses. Malformed encoded links no longer throw from coordinate parsing.
- AI reply hard-budget now reserves for up to five provider rounds used by tool execution; the max-round constant is shared with providerAgent loops. Translation and transcription continue to reserve one call. Regression checks were added for deceptive Maps URLs and five-round USD reservations.

**Giới hạn:** không thể bảo đảm exactly-once tuyệt đối với Meta/Zalo khi provider có thể nhận tin nhưng ACK bị mất. Trường hợp mơ hồ phải đối soát trước khi replay; client bên ngoài cũng phải gửi `Idempotency-Key` cố định cho retries. RLS cần PostgreSQL staging/production thật và kiểm tra privilege; PGlite local không chứng minh RLS. Chi phí USD là ước tính theo `AI_MODEL_PRICING_JSON` và reserve `AI_MAX_REQUEST_COST_USD`, không thay thế invoice đối soát.

### 2. Kiến trúc thực tế

**Hiện tại:** modular monolith + background worker. Domain modules có schema/module boundary trong cùng một tiến trình Fastify; worker là tiến trình deploy riêng dùng chung PostgreSQL. Đây chưa phải hệ microservices độc lập với database ownership riêng, broker và deployment từng domain.

**Lộ trình tách:** Channel ingress → AI worker → Notifications → Billing → Identity/Tenant → Inbox/Commerce; chỉ tách khi có contract, owner dữ liệu, telemetry, retry/idempotency, migration plan và rollback.

### 3. Kiểm tra đã thực hiện trong môi trường tạo bản

- 45 migration có tên trong migration registry của `backend/src/db.ts`.
- `scripts/check-saas-contract.mjs`: đạt, 22 operations tenant/platform được đối chiếu với route registration.
- `scripts/check-architecture.mjs`: đạt; kiểm tra migration registry, SaaS files, hai CLI vận hành và projection subscription entitlement trong session context.
- `Dockerfile`, `compose.yaml`, `.dockerignore` và `.env.docker.example` đã bổ sung; cấu hình Compose được parse YAML.
- `scripts/check-frontend-syntax.mjs`: đạt, 26 source files và bundle ChatOS ghép thực tế.
- RBAC agent/viewer, quota inbound chạm ngưỡng, entitlement hết hạn, invitation xác thực tài khoản cũ và worker retry/dead-letter đã có test hồi quy; chưa thể thực thi Vitest do thiếu package cục bộ.
- TypeScript `transpileModule`: 92 tệp backend source + test, 0 lỗi cú pháp/transpile. Có regression assertion yêu cầu tài khoản có subscription còn hiệu lực phải nhận `tenant.subscription_active=true`.
- Bộ test hiện có 24 tệp; đã bổ sung test hồi quy cho agent role, quota inbound và lease job hết hạn; runtime test chưa chạy được.
- `docs/openapi.yaml`, `render.yaml`, `compose.yaml`, `.github/workflows/ci-cd.yml`, `.github/dependabot.yml`: parse YAML thành công.
- `package.json`, `tsconfig.json`: parse JSON thành công; tổng cộng 8 JSON và 5 YAML được parse thành công. 31 tệp JavaScript backend/frontend/scripts qua `node --check`.
- YAML workflow đã được đối chiếu cú pháp và xác nhận `actions/checkout@v7`, `actions/setup-node@v7`; Render blueprint dùng `autoDeployTrigger: off` để deploy hook của CI kiểm soát thời điểm triển khai.
- Thêm test hồi quy cho tenant isolation, invitation re-grant và outbox dead-letter; kiểm tra TypeScript syntax cho các test này.

### 4. Kiểm tra chưa chạy được

Môi trường đóng gói không có dependencies cục bộ đầy đủ:

- `npm run typecheck` dừng vì không tìm thấy `@types/node` (`TS2688`).
- `npm test` dừng vì `vitest` chưa được cài.
- `npm run build:widget` dừng vì `vite` chưa được cài.
- `npm ci --offline` không thể cài dependency do cache thiếu `yargs-parser@18.1.3` (`ENOTCACHED`); registry không truy cập được trong phiên làm việc.
- Do đó chưa chạy migrations thật trên Supabase/PostgreSQL, chưa thực thi test PGlite/Vitest và chưa chạy `vite build` hoàn chỉnh. Docker Engine không có trong môi trường kiểm tra nên chưa build/run image hoặc Compose stack.
- Không có tài khoản/credentials provider thật để kiểm thử Meta, Instagram, Zalo hoặc luồng gửi email.
- Không có payment provider SaaS để kiểm thử thu phí recurring.
- Không có trình duyệt thực/production staging trong môi trường này để nghiệm thu visual hoặc tải.

Các kiểm tra cú pháp/tĩnh không thay thế typecheck hoặc runtime tests.

### 5. Bắt buộc trước khi bán thương mại

1. Cài dependencies và chạy toàn bộ `npm run ci` trên CI thật; sửa mọi type/test/build regression còn lại.
2. Deploy staging PostgreSQL riêng; chạy toàn bộ migration 0001–0045 và rehearsal backup/restore.
3. Chạy tenant-isolation tests trên hai organization với đầy đủ role và mọi endpoint F&B; thêm penetration test/BOLA/IDOR review.
4. Kết nối Meta/Zalo sandbox, kiểm chữ ký, retry, replay, duplicate webhook và gửi tin hai chiều.
5. Chọn SaaS billing provider; triển khai checkout, webhook signature, idempotency, reconciliation, refunds và invoice ledger.
6. Cấu hình transactional email cho invite, verification và billing notice; token mời hiện phải chia sẻ thủ công.
7. Bổ sung dashboard/alert cho jobs, outbox dead-letter, AI spend, DB pool, webhook failures và tenant quotas.
8. Hoàn thiện backup/PITR, retention/export/delete data, privacy policy, terms, DPA, incident response và đánh giá pháp lý.
9. Pilot với 3–5 nhà hàng, đo chi phí AI/kênh/hạ tầng và xác nhận bảng giá trước khi mở public onboarding.

**Kết luận:** source hiện có SaaS foundation và luồng workspace/platform/invitation có thể tiếp tục kiểm thử staging. Chưa thể coi là production-approved hoặc sẵn sàng thu tiền thật cho đến khi các kiểm tra runtime, provider integrations, billing và go-live checklist hoàn tất.

---

## Báo cáo rà soát 24/12

<!-- trước đây: docs/LICH-SU.md -->

**Ngày:** 24/12/2026  
**Nguồn:** `Orchestrated-Service-Tech-redesigned.zip`  
**Phạm vi:** backend, frontend, migration, CI/CD, cấu hình triển khai, tài liệu và asset tĩnh.

> **Ghi chú lịch sử:** Báo cáo này phản ánh bản `redesigned` trước khi triển khai SaaS trong tháng 12/2026. Một số cấu hình (ví dụ Render Free) và số lượng migration/test không còn là hiện trạng của source tree hiện tại. Dùng `docs/LICH-SU.md` và `docs/KY-THUAT.md` làm tài liệu vận hành mới nhất.

### Kết luận

Đã rà soát và gia cố thêm các điểm có thể xác minh trực tiếp từ mã nguồn. Không đổi tên các biến cũ trong các phần đã chỉnh; chỉ bổ sung biến cấu hình mới khi cần. Luồng đăng nhập vẫn là **username + password**, không có API/luồng đăng ký công khai.

Đây là rà soát tĩnh sâu, **không phải chứng nhận bảo mật hoặc xác nhận production-ready**: môi trường hiện tại không cài được dependencies còn thiếu nên chưa chạy được toàn bộ TypeScript typecheck, Vitest, Vite build hoặc kiểm thử trình duyệt.

### Các điểm đã rà soát và gia cố

1. **TLS tới Postgres/Supabase:** trước đây kết nối mã hóa nhưng đặt `rejectUnauthorized: false`, không xác minh chứng chỉ máy chủ. Hiện mặc định bật xác minh CA/hostname; có thể cung cấp CA bằng `DATABASE_SSL_CA_FILE` hoặc `DATABASE_SSL_CA_BASE64`. Không nên tắt xác minh TLS để xử lý lỗi kết nối.
2. **Production database:** app từ chối khởi động production khi thiếu `DATABASE_URL`, tránh vô tình lưu dữ liệu vào PGlite trên filesystem tạm của hosting.
3. **Đăng nhập:** migration `0039_staff_usernames.sql` chuyển username từ phần trước `@` của email cũ, xử lý tên dài/trùng và giới hạn username sinh ra không vượt 80 ký tự; giữ nguyên password hash. Có kiểm tra đăng nhập bằng username, giới hạn thử sai và không có đăng ký công khai.
4. **Rate limit:** Map giới hạn request có giới hạn số key, tránh tăng bộ nhớ không giới hạn khi nhận quá nhiều ID/IP khác nhau.
5. **Sitemap:** URL chuẩn production không lấy từ Host header tùy ý do client gửi; có test hồi quy cho trường hợp này.
6. **Frontend CI:** kiểm tra cú pháp không chỉ từng file JS riêng lẻ mà còn kiểm tra bundle ChatOS được ghép theo đúng thứ tự chạy thực tế.
7. **Kiểm thử:** sửa test production trong `channels.test.ts` để cung cấp/khôi phục `DATABASE_URL` khi dựng app với `NODE_ENV=production`.
8. **Tài liệu:** đồng bộ số migration, cấu trúc CSS, hành vi deploy qua GitHub Actions/Render, cấu hình TLS; ghi rõ PDF API ở thư mục gốc là bản lịch sử, tài liệu Markdown/OpenAPI là bản hiện hành.

### Kết quả kiểm tra thực hiện được

| Hạng mục | Kết quả |
|---|---:|
| Tệp TypeScript/TSX phân tích cú pháp | 79 tệp, 0 lỗi cú pháp |
| Tệp JavaScript qua `node --check` | 28 tệp, 0 lỗi |
| JavaScript frontend và bundle ChatOS ghép thực tế | 26 tệp nguồn + bundle, đạt |
| CSS | 12 tệp parse được |
| JSON / YAML / HTML | 8 / 3 / 3 tệp parse được |
| SVG / ảnh raster | 79 / 16 tệp hợp lệ |
| Migration | 39 file; 39 file được đăng ký; không thiếu/thừa |
| OpenAPI | 61 operation; khớp 61 route API/vận hành được khai báo |
| Smoke test logic bảo mật | Rate limit, so sánh token, chặn IP nội bộ/reserved IPv4/IPv6 và cấu hình TLS DB: đạt |
| Bộ test Vitest | 21 tệp test; chưa thể chạy runtime trong môi trường này |
| Liên kết Markdown nội bộ | 46 liên kết; 0 liên kết gãy |
| Quét mẫu secret phổ biến | Không phát hiện chuỗi khớp mẫu khóa riêng tư/API key đã kiểm tra |
| `npm ci --dry-run --offline` | Dependency graph/lockfile được npm chấp nhận |

Kiểm tra asset trong `frontend/index.html`: CSS/JS ChatOS được phục vụ bằng route động `/chatos.css` và `/chatos.js`; widget và logo được phục vụ từ `frontend/public`. Đây là chủ đích của server, không phải file tĩnh bị thiếu.

### Những kiểm tra chưa thể chạy

- `npm ci --offline` dừng vì npm cache không có tarball `yargs-parser@18.1.3`; kết nối npm registry trong môi trường làm việc không ổn định/không truy cập được.
- `npm run typecheck` chưa chạy được thực chất vì thiếu `@types/node` trong `node_modules`.
- `npm test` chưa chạy được vì thiếu lệnh `vitest`.
- `npm run build:widget` chưa chạy được vì thiếu lệnh `vite`.
- Không thực thi migration trên một database Postgres/Supabase thật.
- Không hoàn thành visual browser test ở các viewport: môi trường chặn điều hướng tới localhost và `file://`. Vì vậy không ghi nhận screenshot/responsive browser test là đạt.

Không đóng gói `.env`, `.data`, `node_modules`, database dump hoặc file log runtime; chỉ có `.env.example`.

Sau khi cài dependencies thành công, CI trên GitHub sẽ chạy lại `npm run typecheck`, `npm test`, `npm run check:frontend` và `npm run build:widget` trước khi cho phép deploy.

### Lưu ý triển khai

- `render.yaml` đang để `plan: free` cho preview/thử nghiệm. Render nêu rõ Free web services không dành cho ứng dụng production; có spin-down, cold start và filesystem tạm. Dùng compute plan trả phí cho ứng dụng mà nhân viên/khách phụ thuộc.
- Supabase Free có giới hạn database 500 MB và có thể pause project sau một tuần có hoạt động database thấp. Ảnh/tin thoại lưu trong DB sẽ chiếm quota đó; cần kế hoạch backup/restore trước khi lưu dữ liệu thật.
- Deploy tự động cần cấu hình GitHub Actions secret `RENDER_DEPLOY_HOOK_URL`. Nếu thiếu secret, workflow không thể kích hoạt deploy hook.
- `API-CONTRACT.pdf` ở thư mục gốc là bản lịch sử; dùng `docs/KY-THUAT.md` và `docs/openapi.yaml`.

Tài liệu tham khảo vận hành: [Render Free instances](https://render.com/docs/free), [Render deploy hooks](https://render.com/docs/deploy-hooks), [Supabase SSL database connections](https://supabase.com/docs/guides/database/connecting-to-postgres), [Supabase Free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing).

---

## Báo cáo kiểm toán code 24/12

<!-- trước đây: docs/LICH-SU.md -->

**Ngày:** 24/12/2026  
**Phạm vi:** `Orchestrated-Service-Tech-saas-platform.zip` và các thay đổi sửa lỗi trong lượt kiểm toán này.  
**Kết luận:** Đã rà soát mã nguồn, sửa các lỗi logic có thể xác định an toàn và bổ sung regression test. Chưa đủ bằng chứng để chứng nhận production vì không thể chạy TypeScript typecheck, Vitest, Vite build, Docker build hoặc migration trên PostgreSQL thật trong môi trường hiện tại.

### 1. Kiểm tra đã chạy

| Kiểm tra | Kết quả |
|---|---|
| `npm run check:frontend` | Đạt: 26 file nguồn và bundle ChatOS được kiểm tra cú pháp |
| `npm run check:architecture` | Đạt: 43 migration được đăng ký, các thành phần SaaS/worker/bootstrap/UI hiện diện |
| `npm run check:saas:contract` | Đạt: 20 operation tenant/platform được mô tả trong API contract |
| TypeScript parser độc lập | Đạt: 93 file `.ts/.tsx`, 0 lỗi phân tích cú pháp |
| `node --check` | Đạt: 34 file `.js/.mjs`, 0 lỗi cú pháp |
| JSON | Đạt: 8 file hợp lệ |
| CSS | Đạt: 15 file, ngoặc khối cân bằng |
| HTML | Đạt: 6 file parse được |
| YAML | Đạt: 5 file hợp lệ |

#### Kiểm tra chưa thể chạy

- `npm run typecheck`: không chạy được vì `node_modules` thiếu type definition `node` (`TS2688`).
- `npm test`: không chạy được vì không có executable `vitest` (`vitest: not found`).
- `npm run build:widget`: không chạy được vì không có executable `vite` (`vite: not found`).
- Không có Docker/psql khả dụng để build container hoặc chạy migration trên PostgreSQL thật.
- Không có credential sandbox Meta/Zalo/PayOS để xác minh webhook và gửi/nhận thật.

Lỗi trên là giới hạn môi trường kiểm thử; không được hiểu là test runtime đã đạt.

### 2. Lỗi đã phát hiện và sửa trong lượt kiểm toán

#### Critical — Rò rỉ sự kiện hội thoại giữa tenant qua SSE

Luồng phát SSE trước đó không giới hạn sự kiện theo `propertyId`, có nguy cơ gửi sự kiện hội thoại của doanh nghiệp khác đến phiên nhân viên đã đăng nhập. Đã bổ sung `propertyId` vào event, phát sự kiện có scope và lọc stream theo tenant context. Cleanup stream chuyển sang vòng đời response `close/error`. Có regression test cho sự kiện của property khác.

#### High — Bỏ qua quota khi nhân viên bật AI trả lời tiếp

Endpoint handoff sang AI có thể gọi LLM mà không reserve quota. Đã thêm `consumeAiQuota` với idempotency key dựa trên guest message và cập nhật mode hội thoại theo điều kiện nguyên tử để chặn hai request cùng resume.

#### High — Hai request có thể giữ trùng một bàn

Trước đây kiểm tra chỗ trống và `INSERT` diễn ra tách rời. Hai request đồng thời có thể cùng chọn một bàn. Đã chuyển luồng đặt bàn vào transaction: khóa các bàn đủ điều kiện bằng `FOR UPDATE`, kiểm tra lại availability ở câu lệnh tiếp theo rồi mới insert. Đã thêm regression test concurrent booking; test runtime chưa chạy được do thiếu Vitest.

#### High — Hai lần xác nhận thanh toán đồng thời có thể gửi tin nhắn trùng

Đã thêm `markOrderPaid`: chuyển trạng thái `unpaid/qr_sent -> paid` bằng một câu `UPDATE ... WHERE payment_status <> 'paid' RETURNING`. Chỉ request thắng chuyển trạng thái mới gửi thông báo cho khách. Đã sửa route và test gọi đồng thời hai request.

#### High — AI resume và quota/entitlement không nhất quán

Đã đồng bộ các trạng thái active, trialing, past_due trong grace period và canceled có `cancel_at_period_end` giữa resolver và quota checker. Đã thêm assertion hồi quy ở tenant tests.

#### High — Lời mời có nguy cơ gắn quyền vào tài khoản người khác

Đã yêu cầu tài khoản tồn tại xác minh đúng username và mật khẩu hiện tại; truy vấn hiện lấy `password_hash`; từ chối tài khoản demo. Lời mời tạo workspace và owner invitation nằm trong cùng transaction để tránh workspace mồ côi.

#### High — Phân quyền chi nhánh không đúng kỳ vọng

Đã chuẩn hóa owner/admin là quyền toàn workspace; manager/agent/viewer chịu giới hạn chi nhánh. Danh sách member được lọc theo vùng chi nhánh manager có thể quản lý; agent bị chặn thao tác quản trị không thuộc phạm vi công việc.

#### High — Thiếu consumer outbox làm dead-letter hàng loạt

Inbound pipeline trước đó ghi event `inbox.message.received` dù worker không có consumer tương ứng. Đã bỏ producer chưa có consumer và để lại ghi chú rõ: chỉ bật phát event sau khi có consumer bền vững. Worker vẫn có cơ chế lease/retry/dead-letter cho các event được dùng sau này.

#### High — Thiếu credential kênh trong production giả trạng thái gửi thành công

Meta/Zalo adapter trước đó có nhánh mock trả `sent` khi thiếu access token. Đã thay bằng trạng thái `failed` trong production, chỉ giữ mock ở môi trường không production và thêm regression test.

#### High — DNS rebinding ở tải file âm thanh bên ngoài

Đã dùng safe fetch với resolve/pin IP công khai, chặn IP private/reserved và giới hạn byte/timeout; không theo redirect tùy ý.

### 3. Rủi ro và phần còn thiếu cần xử lý trước khi bán

Các mục dưới đây là vấn đề còn tồn tại hoặc chưa đủ bằng chứng để xác nhận an toàn. Không nên quảng bá bản hiện tại là production-ready.

#### P1 — Dịch và chuyển giọng nói chưa được tính quota/usage

`translateMessageInBackground`, endpoint dịch thủ công và `transcribePending` có thể gọi nhà cung cấp AI mà không ghi nhận usage tương ứng với gói thuê bao. Endpoint dịch thủ công cũng cần giới hạn kích thước nội dung và rate limit. Điều này tạo khả năng phát sinh chi phí ngoài hạn mức.

**Cần làm:** thêm metric/price unit riêng cho translation và transcription; reserve usage nguyên tử trước khi gọi provider; đặt giới hạn ký tự, dung lượng audio, số tệp mỗi request và rate limit; thể hiện rõ usage trong Billing.

#### P1 — Chưa có allowlist domain widget theo tenant

CORS hiện dựa trên `ALLOWED_ORIGIN` toàn cục. Khách hàng nhúng widget trên domain riêng sẽ cần cấu hình global, không có quản lý `widget_origins` theo tenant.

**Cần làm:** quản lý danh sách origin theo workspace/chi nhánh và tra cứu ở preflight theo `Origin`; chỉ phản hồi credential/header phù hợp cho origin đã xác minh.

#### P1 — Xác minh chữ ký Zalo chưa được kiểm chứng với sự kiện OA thật

`zalo.ts` còn TODO về canonicalization `data` (raw JSON byte so với JSON được chuẩn hóa). Unit test chỉ xác minh cùng một giả định của code, chưa chứng minh tương thích với payload thật.

**Cần làm:** lấy webhook mẫu từ Zalo OA test app, xác minh công thức/chữ ký theo tài liệu chính thức và thêm fixture nguyên bản đã ẩn thông tin bí mật.

#### P1 — Webhook đến đồng thời có thể kích hoạt nhiều lượt AI trên một hội thoại

`processInbound` lưu message trong transaction nhưng phần gọi `replyAsAi` chạy sau transaction; hai webhook cùng conversation có thể xử lý song song và tạo phản hồi không đúng thứ tự.

**Cần làm:** tạo per-conversation serialized queue/lease hoặc durable job theo `conversation_id`, giữ thứ tự message và idempotency; không giữ DB transaction trong lúc chờ LLM.

#### P1 — Gửi tin outbound chưa có cơ chế retry bền vững

`sendOutbound` ghi message `queued`, gọi adapter đồng bộ rồi cập nhật kết quả. Nếu provider nhận tin nhưng process chết trước khi cập nhật DB, trạng thái có thể mắc ở `queued`; nếu provider lỗi tạm thời thì chưa có worker retry/reconcile chuẩn cho mọi kênh.

**Cần làm:** durable outbound job, idempotency/provider message ID, trạng thái `sending/sent/failed/unknown`, retry có backoff và reconciliation để tránh gửi trùng.

#### P1 — Cách ly tenant vẫn chủ yếu ở application layer

Các query/service sử dụng `property_id` và tenant context, nhưng chưa có một lớp PostgreSQL RLS đầy đủ áp dụng nhất quán cho schema vận hành mới khi backend kết nối bằng credential có quyền cao.

**Cần làm:** bổ sung DB-level defense-in-depth: RLS theo tenant/property, transaction-local tenant context, test cross-tenant trực tiếp ở cấp DB; rà các bảng liên kết và background worker.

#### P2 — Rate limit trong bộ nhớ tiến trình

Rate limit hiện là Map trong process. Khi chạy nhiều API replicas, mỗi replica có bộ đếm riêng và restart sẽ reset.

**Cần làm:** dùng Redis/shared store hoặc gateway rate limiting cho login, invitation, widget, translation, webhook và API công khai.

#### P2 — Chưa có email provider cho lời mời

Hiện token invitation được trả một lần trong API để chủ doanh nghiệp chia sẻ thủ công.

**Cần làm:** tích hợp email provider, template có thời hạn, trạng thái gửi/lỗi, resend/revoke và audit event.

#### P2 — Billing thuê bao chưa kết nối cổng thanh toán SaaS

Đã có plan/subscription/usage/invoice foundation; thanh toán QR cho đơn F&B không phải thanh toán thuê bao ChatOS. Chưa có checkout, recurring payment, webhook xác nhận giao dịch hay quy trình đối soát thuê bao.

**Cần làm:** chọn nhà cung cấp billing/payment, webhook signature + idempotency, cập nhật subscription có audit, retry/reconciliation và hóa đơn phù hợp yêu cầu pháp lý.

#### P2 — Chưa phải microservices độc lập

Hệ thống hiện vẫn là modular monolith Fastify cộng worker tách tiến trình; các domain vẫn chia sẻ một PostgreSQL. Outbox/EventBus chưa có consumer nghiệp vụ thực tế.

**Cần làm:** chỉ tách Channel/AI/Billing khi có bounded context, ownership dữ liệu, API/event contract, deploy độc lập và observability; không tạo service rỗng.

### 4. Ghi chú đánh giá

- Frontend `is_platform_admin` được `/auth/me` trả trong cả `user` và `tenant`; việc chuẩn hóa frontend đọc từ `tenant` không phải một lỗi backend.
- Không thể xác nhận giao diện trực quan trên nhiều viewport ở lượt kiểm toán này.
- Không thể kết luận mọi đường code là bug-free khi chưa chạy đầy đủ dependency, test, DB integration và provider sandbox.

### 5. Khuyến nghị điều kiện nghiệm thu production

1. `npm ci` thành công từ lockfile trong CI sạch.
2. `npm run typecheck`, `npm test`, `npm run build:widget` và `npm run ci` đều xanh.
3. Apply toàn bộ migration trên PostgreSQL staging mới và trên bản nâng cấp từ dữ liệu cũ.
4. Chạy test cách ly tenant, RBAC, race-condition booking/payment, webhook retry và outbound idempotency.
5. Test Meta/Zalo/PayOS bằng sandbox và widget trên domain khách hàng thật.
6. Test backup/restore, rate limit phân tán, quan sát lỗi/trace và kịch bản database/network/provider mất kết nối.

**Kết luận cuối:** Đã sửa một số lỗi bảo mật và race condition có thể xác định từ mã nguồn; các kiểm tra cú pháp/contract hiện đạt. Tuy nhiên còn các hạng mục P1 ở billing AI, CORS widget, xác minh Zalo, xử lý webhook đồng thời và outbound retry. Chưa đủ điều kiện xác nhận thương mại production.

---

## Kiểm toán toàn bộ mã nguồn 24/12

<!-- trước đây: docs/LICH-SU.md -->

**Ngày:** 24/12/2026  
**Source audited:** `Orchestrated-Service-Tech-saas-platform` hardening archive, followed by this audit pass.  
**Kết luận:** Đã kiểm tra toàn bộ source tree, chạy các kiểm tra tĩnh khả dụng và sửa một số lỗi có bằng chứng. **Chưa đủ cơ sở để kết luận production-ready** vì thiếu PostgreSQL staging, provider sandbox và dependencies đầy đủ để chạy test/typecheck/build.

> **Follow-up reliability patch:** sau báo cáo này, source đã được cập nhật tới migration `0047_expire_legacy_media.sql`: webhook durable acceptance jobs, outbox consumer persist SSE idempotent, DB-backed rate limit, tenant widget origins, expiry/revocation cho media cũ và mới, Zalo App ID/timestamp normalization, và AI pricing unknown-state. Xem `docs/LICH-SU.md` để biết kết quả mới nhất và các kiểm chứng còn thiếu.

### 1. Phạm vi

- 343 file dự án sau các thay đổi của lượt audit; không tính `node_modules`.
- 94 file TypeScript/TSX được transpile bằng TypeScript compiler toàn cục để kiểm tra cú pháp.
- 34 file JavaScript/MJS được chạy `node --check`.
- 24 file test Vitest.
- 45 migration SQL đã đăng ký trong `backend/src/db.ts`.
- 8 JSON và 5 YAML được parse.
- Rà soát sâu luồng tenant/RLS, bootstrap, auth/session, channel webhooks, AI usage/budget, outbound delivery, SSE, SSRF, worker/outbox, CI/deployment và cấu hình secrets.

### 2. Kết quả kiểm tra tự động

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| `scripts/check-architecture.mjs` | Đạt | 45 migration được đăng ký; static architecture assertions đạt |
| `scripts/check-saas-contract.mjs` | Đạt | 22 tenant/platform operations được mô tả trong API contract |
| `scripts/check-frontend-syntax.mjs` | Đạt | 26 source files và bundle ChatOS ghép thực tế |
| `node --check` | Đạt | 34 file JS/MJS |
| TypeScript `transpileModule` | Đạt cú pháp | 94 file, 0 syntax diagnostics; **không phải semantic typecheck** |
| JSON | Đạt | 8 file |
| YAML | Đạt | 5 file |
| Kiểm tra mẫu secret phổ biến | Không phát hiện | Không thấy private-key block hoặc chuỗi API key khớp các pattern đã quét; không thay thế secret scanner chuyên dụng |
| `npm run typecheck` | Chưa chạy được | Thiếu `@types/node`, TS2688 |
| `npm test -- --run` | Chưa chạy được | `vitest: not found` |
| `npm run build:widget` | Chưa chạy được | `vite: not found` |
| PostgreSQL migration/RLS integration | Chưa chạy | Không có PostgreSQL/psql/Docker trong môi trường audit |
| Meta/Zalo provider sandbox | Chưa chạy | Không có credentials/tài khoản OA/Page test |

Các static checks không chứng minh các route hoặc query chạy đúng ở runtime.

### 3. Lỗi đã phát hiện và sửa

#### 3.1. RLS đệ quy và trusted system context

- Policy của `svc_tenant.organization_properties` có nhánh tra cứu `svc_shop.properties`, trong khi policy của `properties` lại tra cứu mapping. Điều này tạo vòng tham chiếu RLS.
- Thêm migration `0045_fix_recursive_tenant_rls.sql` để thay policy mapping bằng điều kiện system/platform-admin/organization scope; widget-key capability vẫn nằm ở policy của `properties`.
- Bổ sung trusted `system context` cho các luồng bootstrap property, seed/reset demo, backfill và lookup media token cần quyền hệ thống.
- Đăng ký migration 0045 trong migration registry và cập nhật static architecture checks.

#### 3.2. SSRF khi mở link Google Maps

- Bộ lọc trước đó so khớp URL thô, có thể bị đánh lừa bởi user-info/host lookalike như `google.com@127.0.0.1`.
- Thêm kiểm tra URL bằng parser, HTTPS-only, exact hostname allowlist, chặn credentials/port bất thường và chỉ theo redirect tới Google Maps host.
- Thêm request helper DNS-resolve + IP validation + IP pinning để tránh DNS-rebinding giữa kiểm tra và kết nối.
- Chặn lỗi percent-encoding không hợp lệ làm route trả HTTP 500.

#### 3.3. Dự trữ ngân sách AI thấp hơn số vòng model tối đa

- Một reply có thể gọi model nhiều vòng để xử lý tool calls. Reservation ban đầu chỉ theo một vòng không phản ánh worst case.
- Đồng bộ giới hạn vòng gọi của Anthropic/OpenAI/Gemini với `MAX_PROVIDER_ROUNDS_PER_REPLY = 5` và reserve tối đa năm lần `AI_MAX_REQUEST_COST_USD` cho một reply khi bật hard budget.
- Translation/transcription vẫn reserve theo một provider call.
- Bổ sung regression assertions cho reservation và giới hạn vòng gọi.

#### 3.4. Phần hardening kế thừa từ bản trước

- Tenant-scoped RLS/runtime role, AI usage ledger, durable job lease/retry/dead-letter.
- Webhook inbound deduplication và outbound state machine `queued/sending/sent/failed/unknown`.
- Không tự retry khi provider outcome của outbound mơ hồ; cần reconciliation để không gửi trùng mù.
- Giới hạn `unknown` AI reservation cần đối soát sau thời gian chờ.

### 4. Rủi ro còn tồn tại — cần xử lý trước khi pilot/production

#### P1 — Chưa thực thi RLS trên PostgreSQL thật

RLS migration 0044–0045 mới được rà tĩnh. PGlite không mô phỏng đầy đủ role, `FORCE ROW LEVEL SECURITY`, ownership, `SET ROLE` và quyền thực tế như PostgreSQL. Cần chạy cả fresh install và upgrade từ database đã ở 0044, kiểm tra role `chatos_app` không phải owner/superuser/BYPASSRLS, quyền `SET ROLE`, rồi chạy bộ test đọc/ghi chéo hai tenant bằng chính runtime credential. **Không đưa dữ liệu khách hàng thật vào trước bước này.**

#### P1 — Chữ ký Zalo chưa được xác minh bằng payload OA thật

`backend/src/svc/channel/zalo.ts` còn TODO về cách canonicalize trường `data` khi tính `sha256(appId + data + timeStamp + OAsecretKey)`. Code hiện giả định raw request body chính là representation được ký. Unit test dựa trên cùng giả định không chứng minh tương thích với Zalo OA. Cần lấy webhook fixture nguyên bản từ OA sandbox, xác minh theo tài liệu/SDK chính thức trước khi bật production.

#### P1 — SSE realtime chỉ là EventEmitter trong một process

`backend/src/shared/events.ts` giữ sự kiện trong EventEmitter cục bộ. API và worker chạy thành hai process/service riêng (`npm run worker`), do đó event do worker phát — ví dụ AI reply, outbound delivery, background translation/transcription — không tự tới SSE client đang kết nối API. Dữ liệu DB vẫn được lưu, nhưng UI có thể không cập nhật cho đến khi người dùng tải lại hoặc SSE reconnect. Cần PostgreSQL LISTEN/NOTIFY, Redis Pub/Sub hoặc realtime broker dùng chung, kèm test API/worker chạy ở hai process.

#### P1 — Webhook còn xử lý đồng bộ phần lưu message/reaction trước ACK

Webhook route chờ `processInbound`/reaction handler xong mới trả response. Đã có durable inbound job cho AI processing nhưng chưa chuyển toàn bộ webhook receipt sang inbox table + ACK nhanh rồi worker xử lý mọi phần tiếp theo. Khi DB chậm hoặc webhook chứa nhiều event, provider có thể timeout và gửi lại. Cần kiểm thử duplicate/retry và cân nhắc enqueue raw verified event trong transaction rồi ACK ngay.

#### P2 — Rate limiter là Map trong bộ nhớ

`backend/src/shared/security.ts` dùng `Map` riêng từng process. Khi deploy nhiều API replicas hoặc restart, bộ đếm không được chia sẻ và bị reset; hiệu quả chống brute-force/abuse giảm theo số replicas. Chuyển login, invitation, widget và public endpoint limits sang Redis/shared store hoặc gateway rate limit.

#### P2 — Outbox domain event chưa có consumer nghiệp vụ

`writeOutboxEvent()` hiện không có call-site trong source và không thấy handler `onDomainEvent()` thực tế đăng ký ngoài test. Worker có bộ khung claim/dispatch/retry/DLQ, nhưng không nên xem đây là event bus đang phục vụ domain workflows. Inbound/outbound hiện dùng durable jobs trực tiếp; khi thêm domain outbox producer phải thêm consumer idempotent, schema versioning và contract tests trước.

#### P2 — Widget origin chưa được quản lý theo tenant

Migration legacy có `properties.allowed_origins`, nhưng CORS ở `backend/src/server.ts` hiện dựa vào danh sách global `ALLOWED_ORIGIN`. Điều này không đủ cho SaaS mà mỗi tenant nhúng widget trên domain riêng. Cần xác minh public key ↔ tenant ↔ Origin ở backend, quản lý origin đã xác minh theo tenant và kiểm thử preflight/credential; không dùng wildcard để giải quyết.

#### P2 — Media URL là bearer capability không có expiry riêng

`/media/:token` dùng token ngẫu nhiên mạnh và truy vấn trong system context. Đây là capability URL; nếu bị lộ qua log/chat/referrer thì có thể truy cập cho đến khi media bị xóa. Cân nhắc signed URL thời hạn ngắn, revoke/expiry và chính sách cache phù hợp trước khi dùng cho dữ liệu nhạy cảm.

#### P2 — AI cost ledger vẫn là ước tính phụ thuộc pricing config

`AI_MODEL_PRICING_JSON` là cấu hình optional. Nếu thiếu hoặc không khớp model name, ledger giữ lại khoản reserve thay vì có cost thực tế. Reservation 5 vòng giúp kiểm soát worst-case ở mức ứng dụng nhưng không phải cam kết tuyệt đối về hóa đơn provider; cần điền bảng giá hiện hành, theo dõi usage dashboard của provider và đối soát hóa đơn. Một provider call có thể có retry nội bộ như Gemini fallback.

#### P2 — Billing SaaS chưa có payment lifecycle đầy đủ

Source có plans/subscriptions/usage/invoices foundation nhưng chưa có checkout/recurring payment, webhook thanh toán SaaS có signature verify, reconciliation, refund và invoice-payment state machine. Thanh toán QR đơn F&B không thay thế SaaS subscription billing.

### 5. Các lưu ý triển khai

1. Tách credential migration khỏi runtime credential; runtime không nên kết nối bằng role sở hữu bảng hoặc superuser. Migration 0044 cần quyền quản trị đủ để tạo/grant role.
2. Chạy staging PostgreSQL tương đương production, apply migration 0001–0045 trên DB sạch và DB upgrade từ 0044.
3. Test tenant A/B trên API, SQL trực tiếp qua runtime role, media, SSE, queue, AI retrieval và mọi branch/role.
4. Test webhook fixture thật, chữ ký, duplicate delivery, timeout/retry, provider outage, worker crash/restart và DLQ replay.
5. Chạy `npm ci` từ lockfile trong CI sạch; sau đó bắt buộc `npm run typecheck`, `npm test`, `npm run build:widget`, `npm run ci` và Docker build.
6. Bật shared rate limit và cross-process realtime trước khi scale API/worker thành nhiều instance.
7. Cấu hình `AI_MODEL_PRICING_JSON` theo giá/model đang sử dụng; thử quota hard limit, failed/unknown provider result, multi-tool reply và reconciliation.
8. Dùng production secrets manager; `.env.example` chỉ là mẫu. Không đưa `.env`, `.data`, database dump hoặc log có PII vào artifact.

### 6. Kết luận audit

Source hiện có nền tảng multi-tenant, RBAC, quota AI, PostgreSQL-backed jobs và outbound reconciliation tốt hơn bản ban đầu. Trong lượt audit này đã sửa lỗi RLS đệ quy/bootstrap context, SSRF Maps và under-reservation AI. Tuy nhiên **chưa xác minh được RLS ở PostgreSQL runtime, chữ ký Zalo OA, cross-process SSE và rate limiting phân tán**. Đây là các rủi ro còn lại phải giải quyết/kiểm thử trước khi đưa ChatOS SaaS vào pilot với dữ liệu và khách hàng thật.

---

## Gia cố bảo mật 24/12

<!-- trước đây: docs/LICH-SU.md -->

**Cập nhật:** 24/12/2026  
**Source:** `Orchestrated-Service-Tech-saas-platform`  
**Migration mới nhất:** `0045_fix_recursive_tenant_rls.sql`

### Phạm vi đã triển khai

#### 1. Database tenant isolation

- PostgreSQL dùng role runtime `chatos_app` (`NOLOGIN`, không `SUPERUSER`, `CREATEDB`, `CREATEROLE` hoặc `BYPASSRLS`). Runtime query/transaction chạy `SET LOCAL ROLE chatos_app` và set tenant context bằng transaction-local settings: property, organization, user, role, platform-admin, system và widget key.
- Bật và `FORCE ROW LEVEL SECURITY` cho operational tables ở schema `svc_*` và legacy `public`; bảng có `property_id` lọc trực tiếp, bảng liên kết dùng `conversation_id`, `guest_profile_id`, `room_type_id` hoặc `reservation_id`; bảng không có tenant locator bị khóa system-only.
- Tenant control-plane (organizations, branch grants, memberships, invitations, subscription, usage, audit, jobs, outbox) có policy theo organization; AI usage chỉ đọc được trong organization hiện hành; AI budget chỉ owner/admin được sửa. Catalog plan cho phép tenant đọc nhưng system/platform admin mới được ghi.
- `staff_users`: nhân viên chỉ đọc tài khoản là thành viên active của organization đang chọn; thao tác tạo/sửa account chỉ chạy dưới system context. `staff_sessions` system-only. Runtime role chỉ SELECT migration registry, không được sửa lịch sử migration.
- Sau khi migration 0044 áp dụng, seed chạy trong trusted system context để không bị RLS chặn hoặc phải hạ bảo vệ.

**Điều kiện bắt buộc:** RLS có hiệu lực trên PostgreSQL. PGlite local/test không chứng minh được policy, role và privilege tương đương production. Phải chạy migration trên Postgres staging, xác minh owner/role/`current_user`, quyền `SET ROLE`, `rolsuper` và `rolbypassrls`; production nên tách credential triển khai/migration khỏi credential runtime và giới hạn truy cập `DATABASE_URL`.

#### 2. AI budget và usage ledger

- Mọi đường gọi reply, translation và transcription đều reserve quota trước provider call bằng transaction + idempotency key. Translation giới hạn 5.000 ký tự; transcription giới hạn audio 25 MB; prompt context bị giới hạn theo `AI_MAX_CONTEXT_CHARS`; có request timeout và per-conversation rate limit.
- Mỗi operation ghi organization/property/conversation, operation, provider/model, input/output tokens, audio bytes, status, idempotency key và USD cost estimate.
- Owner/admin cấu hình `monthly_limit_usd` và hard-limit trong workspace (`/workspace`); backend reserve `AI_MAX_REQUEST_COST_USD` cho mỗi provider round. Một reply reserve tối đa 5 round theo `MAX_PROVIDER_ROUNDS_PER_REPLY` để bao phủ tool calls; translation/transcription reserve 1 round. Actual cost được ước lượng từ `AI_MODEL_PRICING_JSON`.
- Provider xác nhận thất bại: giải phóng USD reserve nhưng vẫn ghi một AI credit attempt. Kết quả không rõ (`unknown`): giữ reserve, không gọi model lại với cùng idempotency key. Reservation treo quá 10 phút được cleanup thành `unknown`.
- Có kiểm soát chi phí theo tổ chức, nhưng số USD vẫn là ước lượng, không phải số thanh toán cuối cùng. Nếu pricing chưa cấu hình hoặc provider tính phí khác với mô hình token/audio, cần đối chiếu invoice thực tế. `AI_MAX_REQUEST_COST_USD` là mức reserve, không phải trần chi phí provider có thể vượt.

#### 3. Webhook inbound và outbound delivery

- Webhook inbound xác thực/chuẩn hóa event, sau đó ghi message + unique idempotency key + durable `inbox.process-inbound` job trong cùng PostgreSQL transaction. Chỉ ACK provider sau khi commit; webhook trùng được trả kết quả duplicate. Khi provider có message ID, khóa replay dùng provider message ID; nếu thiếu thì dùng canonical payload hash.
- Worker dùng PostgreSQL jobs, lease, `FOR UPDATE SKIP LOCKED`, retry/backoff và dead-letter. Các job inbound/outbound của cùng conversation được claim tuần tự; không giữ DB transaction khi chờ LLM hoặc channel provider.
- Outbound message + durable delivery job được ghi cùng transaction. Trạng thái: `queued → sending → sent|failed|unknown`. `Idempotency-Key` cố định giúp client retry không sinh thêm message/job. Frontend ChatOS đã gửi stable key cho text, file và voice.
- Chỉ lỗi provider xác nhận chưa nhận (ví dụ HTTP 429 theo adapter) mới tự retry. Timeout, lỗi socket/5xx sau khi bắt đầu gửi, hoặc worker chết ở trạng thái `sending` chuyển `unknown` và không retry mù.
- Có endpoint `POST /api/v1/inbox/messages/{messageId}/reconcile` và nút trong UI cho owner/admin/manager. Chỉ đối soát `unknown`, có audit log; `resolution=sent` đánh dấu đã gửi, `resolution=not_sent` chuyển failed để nhân viên chủ động gửi thành tin mới. Endpoint đối soát không phát sinh lần gửi nào.

**Giới hạn nền tảng:** không thể hứa exactly-once tuyệt đối nếu provider đã nhận tin nhưng ACK bị mất và API provider không có idempotency/reconciliation tương ứng. Client bên ngoài ChatOS phải gửi `Idempotency-Key` cố định khi retry; bỏ header vẫn được hỗ trợ tương thích nhưng không có bảo đảm chống duplicate ở lớp HTTP.

### Cấu hình liên quan

| Biến | Mục đích |
|---|---|
| `AI_MAX_REQUESTS_PER_CONVERSATION_PER_MINUTE` | Giới hạn tốc độ AI theo hội thoại, mặc định 10 |
| `AI_MAX_CONTEXT_CHARS` | Giới hạn lịch sử được đưa vào prompt, mặc định 16.000 |
| `AI_MAX_REQUEST_COST_USD` | USD reserve mỗi provider call khi hard budget bật, mặc định 0.05 |
| `AI_MODEL_PRICING_JSON` | Bảng đơn giá USD theo model và token/audio; phải cập nhật từ bảng giá provider đã xác minh |
| `DATABASE_URL` | Kết nối Postgres; giữ secret này trong secrets manager, không đưa vào client/log |

Ví dụ `AI_MODEL_PRICING_JSON` trong `.env.example` chỉ là cấu trúc mẫu. Các giá trị `0` trong đó là placeholder, không dùng làm bảng giá production.

### Kiểm tra đã chạy trên source

- Architecture check: đạt; 45 migrations đã đăng ký, nhận diện tenant RLS, AI usage ledger, reconciliation và cleanup.
- Frontend syntax check: đạt; 26 file nguồn và bundle ChatOS ghép theo thứ tự chạy.
- SaaS OpenAPI contract check: đạt; 22 tenant/platform operations được đối chiếu.
- TypeScript syntax transpile: 94 file backend/frontend/scripts, 0 lỗi cú pháp (global TypeScript compiler; đây không phải typecheck).
- JavaScript `node --check`: đạt cho backend/frontend/scripts.
- YAML parse: `docs/openapi.yaml`, `render.yaml`, `compose.yaml`, CI workflow đều hợp lệ.
- Bổ sung regression tests cho outbound idempotency, reconciliation và AI budget ledger.

### Chưa thể xác nhận trong môi trường hiện tại

- Chưa chạy Vitest/runtime tests, full `tsc --noEmit`, Vite production build hoặc `npm run ci`: workspace thiếu `node_modules`, `@types/node`, `vitest` và `vite`.
- Chưa apply migration trên PostgreSQL/Supabase thật và chưa test trực tiếp RLS với hai tenant.
- Chưa có credentials sandbox Meta/Instagram/Zalo để test signature, duplicate webhooks, outbound 429/5xx/timeout và kiểm tra kết quả unknown.
- Chữ ký/canonicalization webhook Zalo còn cần fixture từ OA sandbox thật.

### Trình tự nghiệm thu staging trước production

1. `npm ci` trên CI sạch; chạy `npm run typecheck`, `npm test`, `npm run build:widget`, `npm run ci`.
2. Tạo Postgres staging sạch và một bản có dữ liệu nâng cấp; chạy migrations 0001–0045; kiểm tra `chatos_app` không owner/superuser/bypassrls và thử SQL đọc chéo hai tenant.
3. Test toàn bộ API, media, SSE, worker, retrieval và control-plane với hai organization; thử `RESET ROLE`/quyền trực tiếp theo threat model và tách credential runtime/migration.
4. Test webhook duplicate/replay, worker restart, provider 429, 5xx, timeout, process-kill ở trạng thái sending; xác minh mọi kết quả mơ hồ là `unknown` và không gửi lại tự động.
5. Chạy Meta/Zalo sandbox thật; xác minh signature, mapping provider message ID, policy retry và UI reconciliation.
6. Cấu hình dashboard/alert cho queue age, dead-letter, unknown outbound, AI spend/reservations, database pool và provider errors.

**Kết luận:** các thay đổi đã được đưa vào source và qua kiểm tra cú pháp/contract tĩnh. Chưa được gọi là production-ready cho tới khi các gate PostgreSQL, Vitest/typecheck/build và provider sandbox ở trên đạt.


### Full-source audit follow-up

- Added migration `0045_fix_recursive_tenant_rls.sql` to repair the `organization_properties` policy. The widget-key check belongs on `svc_shop.properties`; the mapping table policy now checks only system/platform/organization scope, avoiding a circular RLS reference.
- `propertyByPublicKey` resolves the property using its public widget key, then reads its organization mapping in a separate trusted system context.
- Server bootstrap property lookup, dev demo seed/reset, media capability-token lookup, and startup backfill now explicitly use trusted system context after PostgreSQL RLS is enabled.
- The architecture check now guards against the recursive policy and unscoped system bootstrap regressions.
- Google Maps short-link expansion now requires an exact HTTPS hostname allowlist, rejects user-info/deceptive hosts and non-Google redirects, and uses DNS-pinned public-IP requests with a response-size limit. Malformed percent escapes no longer break address lookup.
- AI reply hard-budget reservation now covers the maximum five tool-call rounds before the first provider request; providerAgent loops and the budget multiplier share `MAX_PROVIDER_ROUNDS_PER_REPLY`. Translation/transcription still reserve one provider round.
- Added regression assertions for `google.com@127.0.0.1`, deceptive Google subdomains, external redirect rejection and malformed URL escapes; the AI ledger test now checks the five-round reservation.
- These changes are statically checked; still run migrations and authorization tests on real PostgreSQL before production use.

---

## Khoá hội thoại 24/12

<!-- trước đây: docs/LICH-SU.md -->

**Date:** 2026-12-24  
**Base:** `ChatOS-SaaS-deep-runtime-audit-2026-12-24.zip`  
**Scope:** Close the previously documented AI/staff handoff race for conversation state changes and outbound delivery.

### Changes

- Added `withConversationLock()` in `backend/src/db.ts`.
  - PostgreSQL uses a session-level advisory lock keyed by conversation ID, held on a dedicated small lock pool so a lock holder can still use the normal query pool without pool starvation/deadlock.
  - PGlite uses a process-local keyed mutex; PGlite is not a multi-process production database.
  - Lock release is attempted in `finally`; a connection is destroyed if unlock fails, preventing a pooled connection from leaking a held advisory lock.
- Serialized AI side-effect tools (`learn_shorthand`, `book_table`, `create_order`, `handoff_to_human`) against staff takeover/send.
- Serialized AI's final control check and durable outbound enqueue, including fallback replies.
- Serialized staff takeover/release, text messages, attachments, payment messages/bills/QR, owner knowledge-answer sends, and web-channel staff messages.
- Serialized worker outbound delivery across the final AI-control check and provider call. This makes the ordering explicit: whichever operation obtains the conversation lock first completes its protected transition before the competing operation proceeds.
- Added architecture assertions so future changes cannot silently remove these lock integrations.
- Documented the concurrency model and PGlite limitation in `docs/KY-THUAT.md`.

### Verification performed

| Check | Result |
|---|---|
| ZIP extraction and CRC on input archive | PASS; 397 entries, no CRC error |
| `npm run check:frontend` | PASS; 26 source files and assembled widget bundle |
| `npm run check:architecture` | PASS; 48 migrations registered and conversation-lock assertions present |
| `npm run check:saas:contract` | PASS; 22 tenant/platform route operations |
| TypeScript transpile parser | PASS; 95 backend TS/TSX files, 0 parse/transpile diagnostics |
| `node --check` | PASS; 36 JS/MJS/CJS files, 0 syntax errors |
| JSON/YAML parsing | PASS; 8 JSON and 5 YAML files |
| `npm ci --dry-run --offline --ignore-scripts` | PASS; npm accepted lockfile/dependency graph |

### Blocked / not claimed as passed

- Actual `npm ci` timed out because the environment could not resolve `registry.npmjs.org` (`EAI_AGAIN`).
- `npm run typecheck` remains blocked by missing `@types/node` (`TS2688`).
- `npm test` remains blocked because `vitest` is not installed.
- `npm run build:widget` remains blocked because `vite` is not installed.
- PostgreSQL migrations/RLS/advisory lock behavior have not been exercised against a real PostgreSQL staging database.
- Provider sandbox tests, crash/timeout chaos tests, and cross-process load tests remain outstanding.

### Important limitation

The advisory lock coordinates only code paths that acquire this shared lock. It materially closes the known AI/staff race in the wired paths, but it is not a substitute for PostgreSQL integration tests or a complete review of every future conversation mutation path. Provider delivery still cannot guarantee universal exactly-once semantics where the provider has no idempotency contract; ambiguous outcomes must remain `unknown` and be reconciled, never blindly resent.

---

## Sửa lỗi 24/12

<!-- trước đây: docs/LICH-SU.md -->

**Ngày cập nhật:** 24/12/2026  
**Source baseline:** `ChatOS-SaaS-full-audit-2026-12-24.zip`  
**Migration mới nhất:** `0047_expire_legacy_media.sql`  
**Mô hình triển khai hiện tại:** Fastify modular monolith + PostgreSQL-backed worker; chưa phải microservices với database/broker riêng.

### 1. Tóm tắt

Đợt này xử lý các vấn đề còn lại trong báo cáo full audit: webhook ACK trước khi có durable hand-off, xử lý đồng thời event trong một hội thoại, SSE giữa nhiều process, rate limit riêng từng process, widget domain allowlist, media link không hết hạn/không thu hồi được, Zalo App ID/timestamp, và AI cost metering thiếu an toàn khi chưa có bảng giá hợp lệ.

Không sửa lịch sử các migration đã chạy; chỉ thêm migration `0047`. Source đã đăng ký đủ **47 migrations** trong `backend/src/db.ts`.

### 2. Thay đổi đã thực hiện

#### 2.1. Database tenant isolation

- Giữ PostgreSQL runtime role `chatos_app` không có `SUPERUSER`, `CREATEDB`, `CREATEROLE` hoặc `BYPASSRLS`; request/worker query đặt `SET LOCAL ROLE chatos_app` và context tenant ở transaction scope.
- Migration `0045_fix_recursive_tenant_rls.sql` gỡ vòng policy `organization_properties` ↔ `properties`; property public-key lookup và mapping organization chạy trong hai context riêng.
- Bootstrap, seed, backfill và lookup media token cần quyền hệ thống chạy dưới trusted `system context`.
- RLS áp dụng fail-closed cho bảng thiếu tenant locator và chỉ cho `system context` đọc/ghi bảng quản trị thích hợp.

**Giới hạn kiểm chứng:** chưa có PostgreSQL staging ở môi trường này. PGlite/unit test không chứng minh được RLS, quyền owner, `SET ROLE` hoặc `BYPASSRLS` trên PostgreSQL thật.

#### 2.2. Inbound webhook và outbox

- Meta/Zalo webhook xác minh chữ ký rồi chuẩn hóa event và ghi job `channel.accept-inbound` vào PostgreSQL trước khi trả HTTP 2xx.
- Job có idempotency key dùng provider message ID khi có; fallback hash canonical payload khi thiếu ID.
- Worker serialize `channel.accept-inbound` theo external conversation key để tránh xử lý đồng thời cùng một khách.
- Worker tạo message và `inbox.message.received` outbox event trong cùng transaction.
- Outbox consumer `inbox.message.received` persist `message.created`/`conversation.updated` vào realtime stream bằng stable `event_key`, rồi enqueue `inbox.process-inbound` với idempotency key theo message ID.
- `inbox.process-inbound` tiếp tục serialize theo `conversationId`; reaction webhook cũng được đưa vào durable job queue.
- Provider retry không tạo thêm message/job cho cùng provider message ID. Nếu DB không ghi được job, endpoint trả lỗi để provider có thể retry, không ACK event chưa được lưu.

#### 2.3. Outbound delivery

- Message và outbound job được ghi trong cùng transaction.
- Client nên gửi `Idempotency-Key` ổn định qua các lần HTTP retry.
- Worker dùng các trạng thái `queued → sending → sent/failed/unknown`, lease, retry và dead-letter.
- Chỉ lỗi được adapter xác định chắc chắn retry an toàn (ví dụ HTTP 429) mới tự retry.
- Timeout, mất socket, lỗi 5xx sau khi gửi hoặc worker chết khi trạng thái `sending` chuyển thành `unknown`; không tự gửi lại mù.
- API đối soát `sent|not_sent` chỉ cập nhật trạng thái, không gọi provider. Điều này tránh resend tự động khi provider có thể đã nhận tin.

**Giới hạn:** Meta/Zalo Send API không cung cấp một cam kết idempotency đồng nhất cho mọi loại tin. Không thể bảo đảm exactly-once tuyệt đối qua ranh giới mạng; `unknown` cần đối soát.

#### 2.4. Realtime / SSE liên tiến trình

- SSE production đọc `svc_platform.realtime_events` theo `property_id` và cursor ID; API và worker process dùng chung PostgreSQL stream.
- Inbound `message.created` và `conversation.updated` được persist idempotent từ transactional outbox; outbox retry không tạo event trùng.
- Các projection event khác vẫn được ghi sau transaction với tối đa 3 lần thử; lỗi cuối được log và UI phải refetch dữ liệu khi reconnect. SSE chỉ là notification stream, không phải nguồn dữ liệu nghiệp vụ duy nhất.
- Dọn realtime event cũ hơn 7 ngày qua worker cleanup.

#### 2.5. Rate limit dùng chung

- Dùng `svc_platform.rate_limit_buckets` trong PostgreSQL thay vì Map riêng theo process.
- Subject được SHA-256 trước khi lưu; counter tăng nguyên tử bằng UPSERT.
- Login, invitation và widget dùng chung limiter; DB limiter không hoạt động thì request bị từ chối an toàn.
- Worker dọn bucket hết hạn.

#### 2.6. Widget origin theo tenant

- Owner/Admin thiết lập `allowed_origins` theo từng property/branch.
- Chỉ nhận HTTPS origin chính xác, không path/query/hash; origin được kiểm ở CORS và widget routes.
- Cache CORS ngắn hạn; global `ALLOWED_ORIGIN` không thay cho allowlist widget theo tenant.

#### 2.7. Media URL

- Media mới có `expires_at` theo `MEDIA_URL_TTL_DAYS` (mặc định 365 ngày, giới hạn cấu hình tối đa 10 năm) và `revoked_at`.
- Owner/Admin/Manager có thể thu hồi media link bằng `DELETE /api/v1/inbox/media/{token}`.
- Media trả `private, no-store`, `noindex`, `nosniff`.
- Migration `0047_expire_legacy_media.sql` gán hạn 365 ngày từ `created_at` cho các record cũ chưa có `expires_at`; `findMedia` từ chối mọi record hết hạn hoặc đã thu hồi.
- Worker xóa file/record hết hạn và record đã thu hồi sau thời gian giữ 30 ngày.

#### 2.8. Zalo webhook

- Channel account lưu App ID; webhook phải khớp App ID đã cấu hình.
- Kiểm tra timestamp freshness (mặc định ±5 phút; cấu hình tối đa 15 phút) để giảm replay.
- Timestamp epoch giây được chuẩn hóa sang milliseconds khi tạo `createdAt`; timestamp milliseconds giữ nguyên.
- Chữ ký so sánh constant-time.

**Giới hạn kiểm chứng:** có unit fixture dùng raw-body formula và smoke test cho timestamp giây/milliseconds, nhưng chưa có raw webhook fixture đã ẩn secret lấy từ một Zalo OA sandbox thật. Cần xác nhận canonical raw body/signature ở môi trường provider.

#### 2.9. AI cost / quota

- Mọi reply, translation và transcription reserve AI quota trước provider call, với idempotency key; kết quả mơ hồ giữ reserve và không gọi lại mù.
- `AI_MAX_REQUEST_COST_USD` là reserve mỗi provider round. Reply dùng tools reserve tối đa `MAX_PROVIDER_ROUNDS_PER_REPLY = 5`; translation/transcription reserve một round.
- API cấu hình budget trả cả `provider_round_reservation_usd` và `reservation_cost_usd` tối đa cho một reply.
- Giá model chỉ chấp nhận số hữu hạn không âm; giá sai/không có giá hoặc thiếu usage metadata khiến ledger ở `unknown` và giữ reserve, không hiển thị reserve như actual cost đã quyết toán.
- Mock fallback không gọi provider được ghi cost bằng 0.
- Workspace có thể xem USD estimate, số operation chưa được định giá, token/audio và budget theo tenant.

**Giới hạn:** USD là estimate dựa trên `AI_MODEL_PRICING_JSON`, token/audio được provider trả hoặc ước lượng. Hard budget là cơ chế reserve, không thể bảo đảm hóa đơn provider tuyệt đối nếu bảng giá/token/tool/audio khác cấu hình. Cần đối chiếu invoice định kỳ.

#### 2.10. SSRF và tài liệu

- Google Maps URL được phân tích bằng URL parser, allowlist hostname chính xác và safe DNS-pinned fetch; chặn user-info/lookalike host như `google.com@127.0.0.1`.
- Đồng bộ API Contract, OpenAPI, ERD, operations runbook, migration registry và architecture checks.

### 3. Kiểm tra đã chạy được

| Kiểm tra | Kết quả |
|---|---|
| `npm run check:frontend` | Đạt — 26 source files và bundle ChatOS |
| `npm run check:architecture` | Đạt — 47 migrations và các assertion reliability/security |
| `npm run check:saas:contract` | Đạt — 22 tenant/platform operations được đối chiếu |
| TypeScript `transpileModule` | 97 file `.ts/.tsx` source, 0 syntax diagnostics; không phải semantic typecheck |
| `node --check` | Các file `.js/.mjs/.cjs` trong backend/frontend/scripts đạt |
| JSON parsing | 8 file hợp lệ |
| YAML parsing | 5 file hợp lệ |
| Zalo module smoke check | Đạt với epoch giây, milliseconds và công thức signature đang triển khai |

### 4. Kiểm tra chưa thể thực hiện

- `npm run typecheck` chưa chạy được: `@types/node` không có trong `node_modules` (`TS2688`).
- `npm test` chưa chạy được: thiếu executable `vitest`.
- `npm run build:widget` chưa chạy được: thiếu executable `vite`.
- Không có PostgreSQL/psql/Docker để apply 47 migrations và kiểm tra RLS trực tiếp.
- Không có credential Meta/Zalo sandbox để kiểm thử webhook, gửi/nhận thật và xác minh chữ ký Zalo bằng OA payload thực.
- Không có browser/production staging để nghiệm thu UI và realtime giữa hai process.

Không được hiểu các kiểm tra tĩnh là runtime tests đã đạt.

### 5. Các blocker còn lại trước khi bán production

1. Chạy `npm ci` từ lockfile trong CI sạch, sau đó `npm run ci` và sửa mọi lỗi semantic/runtime phát sinh.
2. Apply migration từ đầu và upgrade migration trên PostgreSQL staging; kiểm tra owner, `chatos_app`, `SET ROLE`, `rolsuper`/`rolbypassrls`, tenant A/B và mọi worker context.
3. Chạy Meta/Zalo OA sandbox; lưu fixture webhook thật đã redacted và xác minh raw body/signature, retry, replay, reactions.
4. Kiểm thử outbound crash/timeout/429/5xx và reconciliation trong sandbox.
5. Đối chiếu `AI_MODEL_PRICING_JSON` với bảng giá/invoice thực tế của model/provider được bật; hiệu chỉnh `AI_MAX_REQUEST_COST_USD` theo prompt/token/tool thực tế.
6. Chọn SaaS billing provider phù hợp và có merchant credentials; hiện chưa có checkout, recurring payment, billing webhook, reconciliation/refund hoặc invoice-payment state machine cho phí thuê bao ChatOS. QR F&B hiện có không được dùng thay thế.
7. Cấu hình monitoring/alert cho jobs/outbox dead-letter, unknown outbound, stale AI reservations, rate-limit store, SSE persist failures và DB health; diễn tập backup/restore.

**Kết luận:** Đã cập nhật source để khắc phục các lỗi có thể xử lý ở mức code và migration trong môi trường hiện tại. Đây chưa phải xác nhận production-ready, vì semantic/runtime tests, PostgreSQL staging và provider sandbox vẫn là điều kiện bắt buộc.

---

## Sửa CI typecheck 24/12

<!-- trước đây: docs/LICH-SU.md -->

**Date:** 2026-12-24  
**Base archive:** `ChatOS-SaaS-full-project-2026-12-24.zip` retained in this conversation  
**Scope:** full extracted project tree, including backend, frontend, migrations, tests, scripts, Docker/Compose configuration, GitHub Actions, and project documentation.

### Audit result

Compared with the retained base archive:

- 4 existing files modified.
- 7 files added.
- 0 files deleted.
- 358 project files in the resulting tree (excluding generated `node_modules` content and Git metadata).

This is a static/source-level audit. It is not a production-readiness certification.

### Modified files

#### `backend/tests/channels.test.ts`

- Replaced direct `.duplicate` access on the `processInbound()` union return type with Vitest `toHaveProperty` assertions. The test calls `processInbound()` with `deferAi: true`; the assertions still verify property presence and the expected boolean values without unsafe casts.
- Removed an unsafe `any`-style timestamp assertion and narrowed `createdAt` before converting it to milliseconds. `Date` values use `getTime()`; string values use `Date.parse()`; missing values become `NaN` and fail the expectation.

#### `backend/src/shared/events.ts`

- Gave `organizationId` the default `null` value while preserving its nullable type. This allows callers whose tenant context is `string | undefined` to pass it without a TypeScript argument error.
- Used `??` for tenant fallback so the behavior is explicit and does not treat an empty string as a missing value.

#### `package.json`

- Added `check:assets`, which runs the new local static-asset reference checker.
- Added that check to the aggregate `ci` script.
- No dependencies were added and `package-lock.json` was not changed.

#### `.github/workflows/ci-cd.yml`

- Added a validation step to run `npm run check:assets` before architecture and API-contract checks.
- Kept the existing validation-before-Render-deploy dependency intact.

### Added files

#### `scripts/check-static-assets.mjs`

Scans frontend HTML `src`/`href` attributes and CSS `url(...)` references, then verifies relative local targets exist within the project. External URLs, data URLs, fragment-only references, and root-relative URLs are intentionally excluded. This is a static path check; it does not discover arbitrary URLs assembled dynamically in JavaScript or validate runtime network responses.

#### Leaflet vendor images

Added the five filenames used by the vendored Leaflet 1.9.4 defaults:

- `frontend/public/vendor/leaflet/images/layers.png`
- `frontend/public/vendor/leaflet/images/layers-2x.png`
- `frontend/public/vendor/leaflet/images/marker-icon.png`
- `frontend/public/vendor/leaflet/images/marker-icon-2x.png`
- `frontend/public/vendor/leaflet/images/marker-shadow.png`

These are locally generated, dimension-compatible replacement PNGs. They are not copied official binary assets from the Leaflet upstream package. The project already contains Leaflet's license file; retain its existing license and attribution.

#### `docs/LICH-SU.md`

This audit and change report.

### Checks completed

| Check | Result |
|---|---|
| Frontend syntax checker | PASS — 26 source files and assembled ChatOS bundle |
| Static asset references | PASS — 19 HTML/CSS files scanned; 3 relative local references verified |
| Architecture checker | PASS — 48 migrations registered and architecture assertions passed |
| SaaS API contract checker | PASS — 22 tenant/platform operations |
| TypeScript syntax transpilation | PASS — 100 executable `.ts`/`.tsx` files, 0 syntax diagnostics |
| TypeScript declaration parsing | PASS — 2 `.d.ts` files, 0 parse diagnostics |
| JavaScript syntax | PASS — 37 `.js`/`.mjs` files, 0 syntax errors |
| JSON parsing | PASS — 8 files |
| YAML parsing | PASS — 5 files |
| HTML parsing | PASS — 6 files |
| CSS parsing | PASS — 15 files |
| SVG XML parsing | PASS — 79 files |
| PNG integrity | PASS — 21 files |
| Relative source imports | PASS — 379 relative import/export/dynamic-import references resolved to source files |
| npm lockfile/dependency graph dry run | PASS — `npm ci --dry-run --offline --ignore-scripts --no-audit --no-fund` accepted the lockfile |

### Checks not completed / environment limitations

- Full `npm run typecheck` remains blocked because the workspace does not have installed `@types/node` (`TS2688`).
- `npm test` (Vitest) and `npm run build:widget` (Vite) were not run because dependencies could not be installed in this environment. The offline npm cache is missing at least one required package tarball; the online install attempt did not complete successfully.
- No real PostgreSQL staging database was available to execute migrations and verify RLS/tenant isolation with runtime credentials.
- No Meta/Instagram/Zalo provider sandbox credentials were available. In particular, Zalo webhook signature canonicalization still needs a real OA fixture.
- Docker image build, browser end-to-end, multi-process/load/chaos tests, and backup/restore rehearsal were not run.

### Required next verification on GitHub/staging

1. Commit and push this patch, then rerun the `CI/CD` workflow. Treat the run as the authority for full TypeScript typecheck, Vitest, and Vite build.
2. Run migrations against a clean staging database and an upgraded database; test cross-tenant reads/writes using the actual runtime DB role.
3. Verify provider webhook signatures and outbound retry/unknown-result reconciliation using provider sandbox fixtures.
4. Run Docker build, smoke tests, and backup/restore rehearsal before production use.

The checks above do not establish that the project is production-ready.

---

## Sửa CI ranh giới runtime 24/12

<!-- trước đây: docs/LICH-SU.md -->

**Date:** 2026-12-24  
**Scope:** Follow-up to GitHub Actions run at commit `7e61a8131e9e70f12d15694c6e1f05bf052261bd`.

### Reported failures and changes

#### 1. Missing migration file `0048_widget_async_actions.sql`

- The CI log showed `ENOENT` while `initDb()` attempted to read `backend/supabase/migrations/0048_widget_async_actions.sql`.
- The required migration is included in this patch at that exact repository path. It adds persisted `assistant_action` and `assistant_action_at` columns and the corresponding message index.
- `backend/src/db.ts` now resolves the migration directory and `seed.sql` relative to the module location (`backend/src/db.ts`), instead of assuming the process working directory is always the repository root.
- The CI workflow runs the architecture/required-file check before database-backed tests, so a missing migration is reported before Vitest attempts to initialize the database.

#### 2. Secondary `app.close()` errors during failed setup

- `backend/tests/channels.test.ts` and `backend/tests/extract.test.ts` now use optional cleanup for an app that might not have been assigned if `beforeAll` fails.
- Database cleanup runs in `finally`, so a failed app close does not skip `closeDb()`.
- This does not suppress the original setup/migration error; it only prevents a misleading secondary cleanup error.

#### 3. Service boundary tests

- Cross-service imports were changed to use the relevant public `index.ts` entry point.
- `worker.ts` now imports inbox operations through `backend/src/svc/inbox/index.ts`.
- `backend/tests/boundaries.test.ts` now defines exact table-level allowlists for documented domain integrations and infrastructure adapters. It still fails on any unlisted cross-domain table reference; it does not broadly disable the boundary assertions.

### Verification performed on this source tree

- `npm run check:architecture`: PASS (48 migrations registered, required files present).
- `npm run check:saas:contract`: PASS (22 tenant/platform operations).
- `npm run check:frontend`: PASS (26 source files and assembled ChatOS bundle).
- `npm run check:assets`: PASS (19 HTML/CSS files; 3 local references verified).
- TypeScript parser/transpiler check: PASS (95 `.ts`/`.tsx` files; zero syntax/transpile diagnostics).
- JavaScript `node --check`: PASS.
- JSON parse: PASS (8 files).
- YAML parse: PASS (5 files).
- Boundary allowlist mirror check: PASS.

### Not claimed as verified

- Full `npm test` / Vitest runtime suite was not run in this workspace because Vitest and runtime dependencies are not installed here.
- Full `tsc --noEmit` was not rerun in this workspace for the same dependency limitation. The GitHub run supplied by the user had proceeded to unit/integration tests, so its TypeScript typecheck step had completed before these failures.
- PostgreSQL-backed integration behavior and provider sandbox behavior are not certified by these static checks.

### Important deployment note

When applying the patch through GitHub's web UI, upload `backend/supabase/migrations/0048_widget_async_actions.sql` as a real tracked file. The CI error indicates that the commit being tested did not contain this file at the path used by `initDb()`.
