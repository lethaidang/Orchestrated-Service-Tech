# Tài liệu ChatOS

Toàn bộ tài liệu của dự án nằm trong file này. File còn lại trong `docs/` là [AI-HOC.md](AI-HOC.md): kiến thức AI đọc mỗi lần trả lời khách, sửa file đó để dạy AI (code đọc file này, đừng đổi tên hay chuyển chỗ).

| Phần | Đọc khi |
|---|---|
| [Phần 1: Hướng dẫn nhóm](#phần-1-hướng-dẫn-nhóm) | **Trước khi sửa code.** Ai phụ trách thư mục nào, file nào làm gì, cách tạo nhánh / kiểm tra / đưa code lên, luật code |
| [Phần 2: Kỹ thuật](#phần-2-kỹ-thuật) | Kiến trúc service, database, API, vận hành SaaS, đưa lên mạng, màu / theme, AI đã học gì |
| [Phần 3: Kế hoạch, nhật ký, báo cáo](#phần-3-kế-hoạch-nhật-ký-báo-cáo) | Việc cần làm, kế hoạch, nhật ký thay đổi, các báo cáo theo ngày |

**App Dify "ChatOS AI Assistant"** nằm ở [`docs/dify/`](dify/): `app.yaml` là luồng và lời dặn, `tri-thuc.md` và `tri-thuc-fnb.md` là kho tri thức (tải lên mục Kiến thức của Dify, chia đoạn bằng `###`; mỗi câu của khách Dify tra vài bài sát nhất, ô Mẫu lấy phần chữ đưa vào lời dặn). Từ 31/12/2026 ô Agent được thay bằng ô LLM dùng Gemini 3.1 Flash-Lite cho nhanh, nên `tep/` và `ky-nang/` (tệp, kỹ năng của Agent cũ) không còn dùng khi trả lời khách. Có `DIFY_API_KEY` thì Dify trả lời câu hỏi, tư vấn trước; ChatGPT / Gemini (bot của ChatOS) trả lời khi Dify lỗi và làm mọi việc lên đơn, giữ bàn, tính phí ship. Hai AI này học từ [AI-HOC.md](AI-HOC.md) và từ hai file `tri-thuc*.md`: mỗi tin của khách, code chọn tối đa 6 mục sát nhất gửi kèm (`backend/src/svc/ai/samples.ts`). Sửa quy tắc thì sửa AI-HOC.md; thêm tình huống mẫu thì thêm mục `###` vào `tri-thuc-fnb.md` rồi tải bài mới lên mục Kiến thức của Dify; riêng vài bài an toàn nằm thẳng trong lời dặn của `app.yaml` (có test giữ khớp). Câu cần báo nhân viên hay có thông tin nhạy cảm thì web không đưa sang Dify (`NEEDS_STAFF` trong `backend/src/svc/ai/dify.ts`).

API dạng OpenAPI 3.1 cho Swagger / Postman: [backend/openapi.yaml](../backend/openapi.yaml). Theme của công cụ lập trình (Orca): `tools/orca-theme/`.

---

## Phần 1: Hướng dẫn nhóm

### 1. Phân công

Mỗi thư mục có **một người phụ trách**, người đó review mọi thay đổi trong thư mục (GitHub tự gán qua [`.github/CODEOWNERS`](../.github/CODEOWNERS)). Ai cũng được sửa chỗ khác, nhưng phải để người phụ trách duyệt.

| Vai trò | Phụ trách | Thư mục / file |
|---|---|---|
| **FE-1** | Hộp thư nhân viên, panel "Tích hợp ChatOS", đăng nhập | `frontend/src/` (React, build ra `frontend/public/app/`), `frontend/index.html` |
| **FE-2** | Widget chat của khách, các trang SaaS | `frontend/widget/`, `frontend/public/widget.js`, phần `.js` / `.html` của `frontend/platform/`, `workspace/`, `invite/` |
| **DS** | Màu, chữ, khoảng cách, chuyển động, logo, bill | `frontend/chatos/css/`, các file `.css` trong `platform/`, `workspace/`, `invite/`, `frontend/public/brand/`, [THEME](#giao-diện-màu-theme) |
| **BE-1** | AI và hội thoại | `backend/src/svc/ai/`, `inbox/`, `customer/`, [AI-HOC.md](AI-HOC.md) |
| **BE-2** | Đăng nhập, doanh nghiệp, kênh, đơn, đặt bàn, thanh toán, DB, triển khai | `backend/src/svc/` còn lại, `backend/src/shared/`, `db.ts`, `server.ts`, `worker.ts`, `gateway/`, `cli/`, `backend/supabase/`, `Dockerfile`, `render.yaml`, `.github/` |

Test trong `backend/tests/` thuộc người phụ trách phần code mà test đó kiểm tra.

**Chỗ hai người cùng đụng:**

| Chỗ | Quy ước |
|---|---|
| CSS khung chat | DS sửa hình thức. FE-1 thêm class mới thì báo DS. Biến màu `--co-*` chỉ khai báo ở `01-ds-mau-va-khung.css`. |
| Màu widget | Nằm trong chuỗi CSS đầu `frontend/widget/widget.ts`: DS đổi màu, FE-2 build lại `widget.js`. |
| API | BE cập nhật [API-CONTRACT.md](#api) và [openapi.yaml](../backend/openapi.yaml) **trong cùng nhánh**, FE review. |
| Database | Chỉ BE-2 thêm migration. BE-1 cần bảng / cột mới thì nhờ BE-2. |
| `AI-HOC.md` | Chủ quán cũng được sửa; BE-1 review để không phá các mục code đọc theo tên. |

### 2. Bản đồ dự án

```
backend/                     MÁY CHỦ (TypeScript, Fastify, Postgres / PGlite)
├── src/server.ts            Khởi động web, đăng ký API, phục vụ giao diện
├── src/worker.ts            Tiến trình nền: gửi tin ra kênh, webhook, việc định kỳ
├── src/db.ts                Kết nối DB + danh sách migration
├── src/gateway/             API gộp nhiều service; ghép CSS giao diện thành /chatos.css
├── src/shared/              Dùng chung: lỗi, bảo mật, hàng đợi việc, sự kiện, lưu file
├── src/svc/<service>/       Mỗi domain một thư mục (bảng dưới)
├── src/cli/                 Lệnh quản trị (npm run admin:create)
├── supabase/migrations/     Cấu trúc DB, 0001 → 0049, chạy theo số
├── supabase/seed.sql        Dữ liệu mẫu
└── tests/                   Test Vitest
frontend/                    GIAO DIỆN (JS, CSS thuần, không framework, không bước build)
├── index.html               Trang hộp thư nhân viên
├── src/                     Hộp thư nhân viên + các trang quản lý (React) → public/app/ (npm run build:frontend)
├── chatos/css/              CSS hộp thư nhân viên, ghép theo thứ tự tên
├── widget/widget.ts         Khung chat cho KHÁCH (nguồn) → public/widget.js (bản build, không sửa tay)
├── platform/                /platform: quản trị nền tảng (tạo doanh nghiệp, gói)
├── workspace/               /workspace: chủ quán quản lý nhân viên, chi nhánh, kênh
├── invite/                  /invite: nhận lời mời, đặt tên đăng nhập
└── public/                  Phục vụ thẳng: brand/ (logo, bill), flags/, vendor/, widget.js
docs/                        Tài liệu (mục lục: docs/README.md)
```

**Không đưa lên GitHub:** `.env` (khoá thật), `.data/` (database và ảnh trên máy), `node_modules/`.

#### Frontend: `frontend/chatos/`

Giao diện hộp thư chạy bằng React (`frontend/src/`, build ra `frontend/public/app/inbox.js`). Giao diện cũ `chatos/js/` đã xoá (29/12/2026).

Server (`backend/src/gateway/frontend-assets.ts`) **ghép CSS theo thứ tự tên** thành `/chatos.css`:
- **Không đổi số đầu tên file.**
- CSS file sau đè file trước: đổi màu chung thì sửa biến ở `01-ds-mau-va-khung.css`, đừng thêm luật đè ở cuối.
- `npm run dev` ghép lại mỗi lần tải trang: sửa rồi F5 là thấy.

Tên file CSS có `ds` = Design. Trong mỗi file, các phần cách nhau bằng dòng chú thích mô tả phần đó.

| CSS `chatos/css/` | Phần |
|---|---|
| `01-ds-mau-va-khung.css` | **Biến màu `--co-*`**, phông chữ, khung 3 cột |
| `02-ds-danh-sach-va-khung-chat.css` | Cột trái; cột giữa: tin nhắn, ô soạn, ghi âm |
| `03-ds-panel-va-man-hinh-nho.css` | Cột phải: thông tin khách, QR, mẫu trả lời; máy tính bảng, điện thoại; đơn món, giao hàng, đặt bàn, bill, 4 tab |
| `04-ds-mau-chi-tiet-ghi-chu-mon.css` | Màu theo logo; ghi chú; tab Món |
| `05-ds-dang-nhap-va-chuyen-dong.css` | Màn đăng nhập; chuyển động: rê chuột nổi lên, bấm nhún xuống |

#### Backend: `backend/src/svc/`

Mỗi service: `index.ts` là **cổng vào** (service khác chỉ import từ đây), `routes.ts` là API `/api/v1/...`, còn lại là logic + truy vấn trong schema riêng `svc_<tên>`.

| Service | Lo việc gì | File chính |
|---|---|---|
| `ai` | Trợ lý AI, công cụ AI, AI dự phòng, AI tự học | `agent.ts`, `extract.ts`, `knowledge.ts` |
| `inbox` | Chat, tin nhắn, đường đi 1 tin, tóm tắt, dịch, tin thoại, widget | `pipeline.ts`, `conversation.ts`, `routes.ts` |
| `customer` | Hồ sơ khách | `profile.ts` |
| `auth` | Tài khoản nhân viên, đăng nhập, phiên | `staff-auth.ts`, `routes.ts` |
| `tenant` | Doanh nghiệp, chi nhánh, thành viên, lời mời, gói, hạn mức AI | `tenant.ts` |
| `channel` | Messenger, Instagram, Zalo, web | `meta.ts`, `zalo.ts`, `routes.ts` |
| `shop` | Thông tin quán, giờ mở cửa, thực đơn | `shop.ts` |
| `order` | Đơn món, trạng thái đơn | `order.ts` |
| `payment` | VietQR, bill, đã nhận tiền | `payment.ts`, `vietqr.ts`, `routes.ts` |
| `shipping` | Bản đồ, quãng đường, tiền ship | `maps.ts` (`SHIP_PRICE`) |
| `booking` | Bàn trống, giữ bàn (chặn trùng giờ) | `booking.ts` |

Chi tiết: [MICROSERVICES.md](#kiến-trúc-service), [DATABASE.md](#cơ-sở-dữ-liệu), [API-CONTRACT.md](#api).

#### Muốn sửa X thì mở file nào

| Muốn sửa | Mở file |
|---|---|
| Màu chung | `frontend/chatos/css/01-ds-mau-va-khung.css` + `frontend/index.html` + `frontend/widget/widget.ts` (xem [THEME.md](#giao-diện-màu-theme)) |
| Danh sách chat | `frontend/src/features/conversations/`, CSS `02-ds-danh-sach-va-khung-chat.css` |
| Bong bóng tin nhắn | `frontend/src/features/messages/`, CSS `02-ds-danh-sach-va-khung-chat.css` |
| Tab Món / giỏ | `frontend/src/features/customer-panel/order/`, CSS `04-ds-mau-chi-tiet-ghi-chu-mon.css` |
| Bill QR | `frontend/src/features/customer-panel/order/drawBill.ts`, ảnh `frontend/public/brand/bill-christmas.png` |
| Giao hàng / Đặt bàn | `frontend/src/features/customer-panel/` |
| Màn đăng nhập | `frontend/src/features/auth/`, CSS `05-ds-dang-nhap-va-chuyen-dong.css` |
| Khung chat của khách | `frontend/widget/widget.ts`, rồi `npm run build:widget` |
| Lời dặn / kiến thức AI | [AI-HOC.md](AI-HOC.md) (có hiệu lực ngay, không cần sửa code) |
| Công cụ AI / AI dự phòng | `toolDefs`, `executeTool`, `mockAgent` trong `backend/src/svc/ai/agent.ts` |
| Lên đơn, tính tiền | `backend/src/svc/order/order.ts` |
| Tin "đã nhận tiền", bill | `backend/src/svc/payment/routes.ts` |
| Giá ship | `SHIP_PRICE` trong `backend/src/svc/shipping/maps.ts` |
| Thực đơn mẫu, tên quán | migration mới; dữ liệu mẫu `backend/supabase/seed.sql` |
| Messenger / Zalo | `backend/src/svc/channel/meta.ts`, `zalo.ts` |

### 3. Cách làm một việc

```bash
git checkout main && git pull         # lấy code mới nhất
npm install
git checkout -b ten/viec-can-lam      # ví dụ: thanh/sua-tab-mon
npm run dev                           # http://localhost:3000
# ... sửa code ...
npm run format                        # căn lề
npx tsc --noEmit -p .                 # kiểu TypeScript: không lỗi
npm test                              # toàn bộ test
git add <file đã sửa>
git commit -m "Sửa tab Món: ..."
git push -u origin ten/viec-can-lam
```

Rồi mở Pull Request để người phụ trách duyệt. **Không đưa code thẳng vào `main`.** Gộp vào `main` thì GitHub Actions chạy lại CI; nếu đạt và có secret `RENDER_DEPLOY_HOOK_URL` thì tự deploy lên Render.

Đang có code sửa dở khi cần lấy code mới: `git stash` → `git pull` → `git stash pop` (hoặc commit vào nhánh riêng rồi `git merge main`).

**Kiểm tra thêm theo phần mình sửa:**

| Sửa | Chạy |
|---|---|
| Frontend | `npm run check:frontend`, `npm run check:assets`; chụp màn hình máy tính + điện thoại gửi kèm PR |
| Widget | `npm run build:widget`, commit cả `frontend/public/widget.js` |
| Backend | `npm run check:architecture` (ranh giới service, migration đã đăng ký) |
| API tenant / platform | `npm run check:saas:contract` |

### 4. Luật code

- **Service khác chỉ import qua `index.ts`** của service đó; mỗi service chỉ đọc / ghi bảng trong schema `svc_<tên>` của mình (`backend/tests/boundaries.test.ts` kiểm tra).
- **Database:** luôn tạo migration mới `backend/supabase/migrations/00NN_ten.sql` và thêm tên vào `backend/src/db.ts`. **Không sửa migration cũ** (web thật đã chạy). Hai người cùng tạo thì thống nhất số trước. Cập nhật [DATABASE.md](#cơ-sở-dữ-liệu).
- **File mới có 1–3 dòng chú thích đầu file**: làm gì, thuộc service / màn hình nào.
- **Đặt tên theo việc file / hàm làm** (`createOrder`, `02-mon-giao-hang-dat-ban.js`), tránh `utils`, `helper2`, `new`.
- **Frontend:** hiện chữ của khách bằng `textContent` / `el()`, không dùng `innerHTML`.
- **Không commit `.env`, `.data/`, khoá API, mật khẩu.** Khoá thật chỉ nhập trên Render (mục Environment).

### 5. Quy tắc của chủ quán cho AI và panel "Tích hợp ChatOS"

- Panel tự điền (thông tin khách, giỏ món, cách nhận, vị trí giao kèm km và phí ship, bản nháp đặt bàn) khi khách nhắn xong trong chat đang mở; nút "✦ Tích hợp" để đọc lại ngay. Không đè phần nhân viên đã sửa, không tự lên đơn / giữ bàn. (Chủ dự án đổi ngày 31/12/2026.)
- QR thanh toán chỉ gửi khi nhân viên tự bấm.
- AI không giảm giá, không bịa thông tin. Thiếu dữ liệu thì nói sẽ kiểm tra lại với quán.
- AI trả lời đúng câu khách hỏi trước. Chỉ hỏi tên / SĐT khi khách đã đặt.

Test tự động kiểm tra các quy tắc này. Test báo lỗi là đã làm sai quy tắc: sửa code, đừng sửa test.

### 6. Lệnh hay dùng

| Lệnh | Tác dụng |
|---|---|
| `npm run dev` | Chạy local (cổng 3000), đăng nhập bằng username + mật khẩu |
| `npm start` | Chạy như web thật (cần `DATABASE_URL`, `STAFF_TOKEN` trong `.env`) |
| `npm run worker` | Chạy tiến trình nền riêng |
| `npm test` / `npx vitest run backend/tests/fnb.test.ts` | Toàn bộ test / một file test |
| `npx tsc --noEmit -p .` | Kiểm tra kiểu |
| `npm run format` / `format:check` | Căn lề / chỉ kiểm tra căn lề |
| `npm run build:widget` | Build widget khách ra `frontend/public/widget.js` |
| `npm run admin:create` | Tạo tài khoản quản trị nền tảng |

Tài khoản nhân viên do quản trị viên cấp, không có đăng ký công khai. Chỉ bật `CHATOS_DEV_BYPASS=1` ở máy local khi thật sự cần chạy demo không đăng nhập.

---

## Phần 2: Kỹ thuật

### Kiến trúc service

<!-- trước đây: docs/README.md -->

ChatOS hiện là **modular monolith + background worker**, không phải 10 microservices độc lập. Các domain `auth`, `tenant`, `platform`, `shop`, `order`, `payment`, `shipping`, `booking`, `inbox`, `customer`, `channel`, `ai` được tách module và schema dữ liệu; API Gateway đăng ký các route trong cùng một tiến trình Fastify. Worker chạy ở tiến trình/service riêng và dùng Postgres để xử lý durable jobs.

**Giai đoạn hiện tại:**
- API Gateway và các domain nghiệp vụ chạy chung một web service; worker deploy độc lập.
- PostgreSQL dùng schema theo domain (`svc_auth`, `svc_inbox`, `svc_tenant`, `svc_platform`…), không phải database riêng cho từng service.
- Một số tích hợp control-plane (auth ↔ tenant, inbox ↔ usage/outbox, tenant ↔ user/shop/channel/billing) vẫn đọc/ghi schema domain khác. Các ngoại lệ này được khai báo trong `backend/tests/boundaries.test.ts`; chưa đủ điều kiện để gọi là độc lập hoàn toàn.
- Ranh giới module/public `index.ts`, schema ownership và test kiến trúc là bước đệm. Muốn tách thành microservices thật phải bổ sung remote service contracts, database ownership, event broker, idempotent consumers, auth nội bộ, retry/timeouts, observability và quy trình migration dữ liệu.
- Chi tiết vận hành SaaS, tenant provisioning, worker, billing limits và các hạng mục chưa xong xem `docs/README.md`.

#### 1. Sơ đồ tổng thể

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

#### 2. Danh sách service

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

#### 3. Cấu trúc thư mục

```
backend/src/
  server.ts                     API Gateway: khởi động, đăng ký API của các service, phục vụ trang web
  gateway/composite-routes.ts   API gộp dữ liệu nhiều service
  gateway/frontend-assets.ts    Ghép CSS giao diện nhân viên (frontend/chatos/css) thành /chatos.css
  db.ts                         Kết nối Postgres / PGlite + chạy migration
  shared/                       Dùng chung, không có dữ liệu riêng: bảo mật, lỗi, sự kiện trực tiếp, kho file, http
  svc/<service>/
    index.ts                    CỔNG VÀO: service khác chỉ được import từ đây
    routes.ts                   API của service
    *.ts                        Logic + truy vấn vào schema svc_<service>
backend/supabase/migrations/0036_service_schemas.sql   Tạo schema và chuyển bảng về đúng service
backend/tests/boundaries.test.ts                       Test khoá ranh giới giữa các service
```

#### 4. Luật ranh giới (test tự kiểm tra)

1. **Mỗi service chỉ đọc ghi schema của mình.** Ví dụ `svc/payment` muốn biết tên khách thì gọi `getProfile()` của customer, không `join` bảng `guest_profiles`.
2. **Gọi service khác chỉ qua `index.ts` của nó.** Không import thẳng file bên trong service khác.
3. **Gateway, server và `shared/` không đụng database.**
4. **Gộp dữ liệu nhiều service thì gọi từng service rồi ghép kết quả.** Ví dụ danh sách chat: inbox lấy hội thoại, rồi hỏi theo lô `orderBadges()` (order), `bookingBadges()` (booking), `profileBadges()` (customer).
5. **Đổi cấu trúc dữ liệu chỉ bằng migration mới.** Bảng mới phải nằm trong schema của service sở hữu.

Chạy `npx vitest run backend/tests/boundaries.test.ts` để kiểm tra. Test liệt kê đúng file nào đang đọc bảng của ai.

#### 5. Lộ trình tách thành microservices thật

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

### Cơ sở dữ liệu

<!-- trước đây: docs/README.md -->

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

#### 1. ERD phần đang dùng (quán ăn)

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

#### 2. Từ điển dữ liệu (bảng đang dùng)

Cột in đậm là bắt buộc (`not null`). Xoá một quán (`properties`) thì mọi dữ liệu của quán bị xoá theo (`on delete cascade`).

##### properties: thông tin quán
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

##### channel_accounts: tài khoản kênh (Fanpage, Instagram, Zalo OA)
| Cột | Kiểu | Ghi chú |
|---|---|---|
| **id** | uuid | |
| **property_id** | uuid → properties | |
| **channel** | text | `messenger`, `instagram`, `zalo` |
| **external_account_id** | text | Page id / OA id; webhook tìm tài khoản theo cột này |
| **display_name** | text | |
| access_token, app_secret, verify_token | text | Bí mật của kênh, không trả ra API |
| **status** | text | `active`, `disabled` |

##### conversations: một khách trên một kênh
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

##### messages: tin nhắn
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

##### guest_profiles: hồ sơ khách (1–1 với conversation)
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

##### menu_items: thực đơn
`id` uuid · **property_id** · **category** · **name** · description · **price** bigint · **sort** int · **is_active** boolean.

##### dining_tables: bàn
`id` uuid · **property_id** · **code** · **area** · **seats** int · **is_active**.

##### orders: đơn món
| Cột | Kiểu | Ghi chú |
|---|---|---|
| **id** | uuid | |
| **property_id** | uuid → properties | |
| conversation_id | uuid → conversations | Xoá chat thì đơn giữ lại (set null) |
| **code** | text | `DON-XXXXXX`, khách đọc mã này |
| **fulfillment** | text | `takeaway`, `delivery`, `dine_in` |
| **status** | text | `confirmed, preparing, ready, delivering, completed, cancelled` |
| **items** | jsonb | `[{menu_item_id, name, price, qty, note}]`, chụp giá lúc đặt |
| **subtotal**, **delivery_fee**, **total** | bigint | `total` = tiền món + phí ship (đơn trước 01/01/2027 đã gửi QR: chỉ tiền món) |
| delivery_km | numeric(6,2) | |
| guest_name, guest_phone, address | text | |
| wanted_at | timestamptz | Giờ khách hẹn |
| shipper_name, shipper_phone | text | |
| **payment_status** | text | `unpaid, qr_sent, paid` |
| qr_sent_at, paid_at | timestamptz | |
| notes | text | |
| **source** | text | `ai_chat, ai_voice, staff, web_form` |
| **created_at**, **updated_at** | timestamptz | |

##### table_bookings: đặt bàn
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

##### staff_users, staff_sessions: đăng nhập nhân viên
| Bảng | Cột | Ghi chú |
|---|---|---|
| staff_users | **id** uuid, **username** (unique, case-insensitive), **email** (duy nhất), **password_hash**, display_name, created_at | Đăng nhập bằng username; username cũ được backfill từ phần trước `@` trong email. Mật khẩu lưu dạng `scrypt$N$salt$hash`, không lưu mật khẩu gốc |
| staff_sessions | **token_hash** (PK), **user_id** → staff_users, created_at, **expires_at** | Chỉ lưu sha256 của mã phiên; hạn 30 ngày; xoá tài khoản thì phiên bị xoá theo |

##### Bảng phụ cho AI và nhân viên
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

#### 3. Bảng của bản khách sạn cũ (còn trong DB, code đã xoá)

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

#### 4. Quy tắc cho backend

1. **Luôn lọc theo `property_id`** trong mọi truy vấn của nhân viên, kể cả khi đã có `id`.
2. **Tiền là số nguyên đồng** (`bigint`), không dùng số thực.
3. **Giá món lấy từ `menu_items` trên server** lúc lên đơn rồi chụp vào `orders.items`; không tin giá client gửi.
4. **Không tự đổi trạng thái tiền:** `payment_status = 'paid'` chỉ đặt khi nhân viên bấm "Đã nhận tiền".
5. **Thông tin cá nhân** (`guest_profiles`, `orders.guest_phone`, `messages`) chỉ trả qua API có `x-staff-token`.
6. **Đổi cấu trúc** bằng migration mới, viết kiểu `if not exists` để chạy lại không lỗi.


#### 2. Tenant isolation và AI/delivery ledger (migrations 0044–0047)

- PostgreSQL runtime sử dụng role `chatos_app` không có `SUPERUSER`, `CREATEROLE`, `CREATEDB` hoặc `BYPASSRLS`; mỗi query/transaction đặt `SET LOCAL ROLE chatos_app` và truyền `app.property_id`, `app.organization_id`, `app.user_id`, `app.is_platform_admin`, `app.is_system` bằng transaction-local settings.
- RLS được bật và `FORCE` trên các bảng nghiệp vụ F&B, bảng legacy `public`, tenant registry, control-plane, AI usage và budget. Bảng thiếu tenant locator bị fail-closed (system-only); widget chỉ được tra cứu property/organization bằng public key phù hợp.
- `svc_auth.staff_users` cho phép đọc hồ sơ của thành viên trong organization đang chọn; tạo/sửa user chỉ trong system context. `staff_sessions` chỉ được đọc/ghi trong system context. Role ứng dụng chỉ được đọc `public.hostia_migrations`, không được sửa migration registry.
- `svc_platform.ai_usage_events` lưu mỗi operation với provider/model/token/audio/cost estimate/status/idempotency key; `ai_budgets` lưu hạn mức USD tháng và cờ hard limit, chỉ owner/admin được sửa. Catalog `svc_platform.plans` đọc được trong tenant nhưng chỉ system/platform admin được thay đổi.
- `svc_inbox.messages` có khóa idempotency inbound/outbound cùng trạng thái `queued`, `sending`, `sent`, `failed`, `unknown` để hỗ trợ replay/đối soát an toàn.

**Lưu ý:** RLS migrations 0044–0047 chỉ được cưỡng chế trên PostgreSQL. PGlite local không thực thi role `chatos_app`/RLS như Postgres, nên không dùng kết quả local để kết luận cách ly dữ liệu đã đạt. Chạy migration trên PostgreSQL staging thật, xác minh quyền sở hữu bảng, `current_user`, quyền `SET ROLE` và `rolsuper`/`rolbypassrls`; giới hạn nghiêm ngặt `DATABASE_URL` và ưu tiên credential runtime riêng với credential migration.


#### 3. Runtime reliability (migration 0046)

- `svc_platform.realtime_events`: event stream có `event_key`, property scope và cursor ID để SSE chia sẻ dữ liệu giữa API/worker replicas; inbound message projection được persist idempotent qua outbox consumer; các event khác là projection best-effort và client phải refetch khi reconnect; cleanup sau 7 ngày.
- `svc_platform.rate_limit_buckets`: fixed-window counters dùng chung, chỉ system context được truy cập; subject được SHA-256 trước khi lưu.
- `svc_inbox.media_files.expires_at/revoked_at`: expiration và thu hồi public bearer URL. Migration `0047_expire_legacy_media.sql` gán hạn 365 ngày từ `created_at` cho các dòng legacy trước đây chưa có `expires_at`; media mới dùng `MEDIA_URL_TTL_DAYS`.
- `svc_channel.channel_accounts.app_id`: binding Zalo OA webhook với App ID đã cấu hình, kết hợp timestamp freshness để chống replay.

Migration 0046 không chứng minh RLS của Postgres bằng PGlite; migration 0047 đưa các URL media cũ vào cùng chính sách hết hạn. Cần chạy trên PostgreSQL staging với đúng role `chatos_app`, xác nhận SSE cursor và shared limiter qua hai process khác nhau, kiểm tra origin theo hai tenant, và xác minh Zalo bằng fixture OA thật.

---

### API

<!-- trước đây: docs/README.md -->

Tài liệu mô tả mọi API của ChatOS: gọi ở đâu, gửi gì, nhận gì, lỗi nào. Viết từ code thật trong các file `routes.ts` của từng service (`backend/src/svc/*/`, xem [MICROSERVICES.md](#)) (đối chiếu mã nguồn ngày 24/12/2026).

> Bản chuẩn **OpenAPI 3.1** (nhập vào Swagger UI, Postman, Redocly): [`backend/openapi.yaml`](../backend/openapi.yaml). Thiết kế cơ sở dữ liệu (ERD): [`docs/README.md`](#).

- **Web thật:** `https://yourshearth.onrender.com`
- **Chạy trên máy:** `http://localhost:3000` (`npm run dev`)
- **Định dạng:** JSON (`content-type: application/json`), trừ chỗ ghi là gửi ảnh/tệp.
- **Giờ:** chuỗi ISO 8601 (vd. `2026-12-21T12:00:00.000Z`). Ngày `YYYY-MM-DD`, giờ `HH:MM`, theo giờ Việt Nam.
- **Tiền:** số nguyên, đơn vị đồng (VND).

---

#### 1. Xác thực

| Nhóm | Header | Lấy ở đâu |
|---|---|---|
| Widget chat của khách (`/api/v1/widget/*`, `/api/v1/chat/*`) | `x-hostia-key: <public_api_key>` | Mã công khai của quán, server tự điền vào trang |
| Hộp thư nhân viên (`/api/v1/inbox/*`) | `x-staff-token: <session token>` | Mã phiên nhận từ `POST /api/v1/auth/login`; khóa `STAFF_TOKEN` chỉ dành cho dịch vụ tin cậy nội bộ. Demo bypass local chỉ bật rõ ràng bằng `CHATOS_DEV_BYPASS=1`. |
| Webhook kênh (`/api/v1/webhooks/*`) | Chữ ký của Meta / Zalo | Meta: `x-hub-signature-256`; Zalo: chữ ký OA |

Sai hoặc thiếu mã → `401 {"error":"Unauthorized"}`.

##### `POST /api/v1/auth/login`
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

##### `GET /api/v1/auth/me` và `POST /api/v1/auth/logout`
Cả hai dùng header `x-staff-token`. `GET /me` trả thông tin user hiện tại; `POST /logout` thu hồi phiên hiện tại.

#### 2. SaaS workspace, tenant và phân quyền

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

##### Vai trò workspace

- `owner`: toàn quyền workspace, billing và quản trị viên.
- `admin`: quản trị doanh nghiệp, nhân viên và chi nhánh nhưng không được thay đổi owner/admin.
- `manager`: vận hành được các chi nhánh được cấp và xem thành viên.
- `agent`: xử lý hội thoại/nghiệp vụ trong phạm vi chi nhánh được cấp.
- `viewer`: chỉ xem các phần được backend cho phép.

Mọi route nghiệp vụ lấy `property_id` từ tenant context của phiên, không tin property id do client tự gửi. `membership_properties` là allowlist chi nhánh cho member; owner/admin được quyền truy cập toàn bộ chi nhánh của organization. Origin widget được cấu hình ở `PUT /api/v1/tenant/settings` bằng `allowed_origins` (mảng hoặc chuỗi phân tách dòng/dấu phẩy); chỉ origin HTTPS chính xác, không có path/query/hash. Manager được sửa cài đặt cửa hàng nhưng không được sửa danh sách origin.

#### 3. Platform Admin và thuê bao SaaS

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

#### 4. Lỗi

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

#### 5. Hệ thống

##### `GET /version`
Không cần xác thực. Cho biết web đang chạy bản nào và AI có hoạt động không.

```json
{ "commit": "local", "ai": "gemini", "last_error": null, "last_ok": null }
```

- `ai`: `"gemini"` khi có khoá AI, `"none"` khi chưa có (AI trả lời bằng câu soạn sẵn).
- `last_error`: lỗi gần nhất khi gọi AI, hoặc `null`.

##### `GET /health`
Health check không cần xác thực. Trả `200 {"status":"ok"}` khi truy vấn database thành công; trả `503 {"status":"unavailable"}` khi database chưa sẵn sàng.

##### `GET /robots.txt` và `GET /sitemap.xml`
Hai endpoint không cần xác thực. `robots.txt` cho phép crawler tải trang và asset giao diện, đồng thời chặn `/api/` và `/media/`. Sitemap chỉ liệt kê trang gốc vì ChatOS là cổng làm việc nội bộ. Trên Render, domain lấy từ `RENDER_EXTERNAL_URL`; dùng domain riêng thì đặt `PUBLIC_BASE_URL`.

---

#### 6. Widget chat của khách

Header: `x-hostia-key`.

##### `GET /api/v1/widget/config`
Thông tin quán để widget hiển thị.

```json
{ "property": { "id": "uuid", "name": "ChatOS Bistro", "slug": "…", "address": "…", "check_in_time": null, "check_out_time": null, "currency": "VND", "palette": { "primary": "#123D45", "accent": "#C76A42", "background": "#F4F2EC" } } }
```

##### `POST /api/v1/chat/message`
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

##### `POST /api/v1/chat/attachment`
Khách gửi một ảnh hoặc một tin thoại. Thân yêu cầu là nội dung tệp, `content-type` là loại tệp.

Tham số (query): `external_user_id`, `external_message_id` (bắt buộc, chống gửi trùng), `filename`.
- Nhận ảnh JPG / PNG / WEBP / GIF và ghi âm webm / ogg / mp4 / mpeg, tối đa 10 MB. Loại khác → `415`, quá nặng → `413`.
- Giới hạn: 20 tệp/phút mỗi khách, 60 tệp/phút mỗi IP → quá thì `429`.
- Tin thoại: chép lời rồi AI trả lời như tin chữ. Ảnh: AI không xem được nên bật cờ "Cần nhân viên", `ai_reply` là `null`.

Nhận: giống `POST /api/v1/chat/message`.

##### `GET /api/v1/chat/messages`
Widget hỏi tin mới từ quán (nhân viên / AI gửi sau).

Tham số (query): `conversation_id` (bắt buộc), `external_user_id` (bắt buộc), `after` (id tin cuối đã có, mặc định 0), `changed_after` (ISO, tuỳ chọn: lấy thêm tin cũ vừa bị sửa / thu hồi / thả cảm xúc, kể cả tin của chính khách).

Nhận: mảng tối đa 50 tin
```json
[{ "id": 3, "role": "staff", "content": "…", "attachments": [], "created_at": "…", "recalled_at": null, "edited_at": null, "reaction": "❤️", "guest_reaction": null, "changed_at": null }]
```
`reaction` = cảm xúc quán thả, `guest_reaction` = cảm xúc khách thả.

##### `POST /api/v1/chat/messages/:id/reaction`
Khách thả / bỏ cảm xúc trên khung chat web. Chỉ thả được vào tin trong cuộc chat của chính mình.

Gửi: `{ "conversation_id": "…", "external_user_id": "…", "emoji": "👍" }` (một trong ❤️ 😆 😮 😢 😠 👍; `null` để bỏ)

Nhận: `{ "id": 3, "reaction": null, "guest_reaction": "👍" }`. Lỗi: `400` cảm xúc lạ, `401` sai khoá, `404` không phải tin của khách này, `409` tin đã thu hồi, `429` bấm quá nhanh.

---

#### 7. Hộp thư nhân viên

Header: `x-staff-token`.

##### 7.1 Cuộc chat

###### `GET /api/v1/inbox/conversations`
Danh sách cuộc chat, mới nhất trước, tối đa 50.

Query (đều tuỳ chọn): `channel` (`messenger` | `instagram` | `zalo` | `web` | `all`), `status` (`ai` | `human`), `q` (tìm theo tên, SĐT, nội dung), `cursor` (ISO `last_message_at` của dòng cuối, để tải trang sau).

Mỗi dòng gồm: `id, channel, external_user_id, guest_display_name, guest_avatar_url, mode ("ai"|"human"), is_pinned, preview, unread_count, last_read_at, last_message_at, created_at, needs_staff_at, needs_staff_reason, ai_resumed_at, last_staff_at, qr_sent, order_code, guest_language`.

###### `GET /api/v1/inbox/conversations/:id/messages`
Tin nhắn của một cuộc chat, cũ → mới. Query: `limit` (1–100, mặc định 50), `before` (ISO, để tải tin cũ hơn).

Mỗi tin: `id, role ("guest"|"ai"|"staff"), content, translation_vi, transcript, direction ("in"|"out"), external_message_id, delivery_status, error, attachments, sender_name, reply_to_message_id, created_at, recalled_at, edited_at, reaction` (cảm xúc quán đã thả: một trong ❤️ 😆 😮 😢 😠 👍, hoặc `null`).

###### `POST /api/v1/inbox/conversations/:id/messages`
Nhân viên gửi tin cho khách (qua đúng kênh của khách).

Gửi: `{ "text": "Dạ quán còn bàn ạ", "reply_to": 12 }` (`reply_to` tuỳ chọn). Nhận `201` với tin vừa gửi; `502` nếu kênh từ chối (tin vẫn lưu, `delivery_status: "failed"`).

Gửi tin xong, AI tạm dừng ở cuộc chat này một lúc để không chen lời nhân viên.

###### `POST /api/v1/inbox/conversations/:id/attachments`
Gửi ảnh / tệp. Body là **dữ liệu tệp thô**, `content-type` là loại tệp (vd. `image/png`). Query: `filename`, `caption`. Tối đa 20 MB. Nhận `201` với tin vừa gửi. URL media mặc định hết hạn sau 365 ngày (`MEDIA_URL_TTL_DAYS`, tối đa 3650 ngày).

###### `DELETE /api/v1/inbox/media/:token`
Thu hồi URL bearer của media thuộc chi nhánh hiện tại. Quyền: Owner / Admin / Manager. Nhận `{ "revoked": true }`; URL đã thu hồi hoặc không thuộc chi nhánh trả `404`. File hết hạn sẽ được worker dọn khỏi storage theo lịch.

###### `POST /api/v1/inbox/conversations/:id/read`
Đánh dấu đã đọc. Nhận `{ "id", "unread_count": 0, "last_read_at" }`.

###### `POST /api/v1/inbox/conversations/:id/pin`
Gửi `{ "pinned": true }`. Nhận `{ "id", "is_pinned", "last_message_at" }`.

###### `DELETE /api/v1/inbox/conversations/:id`
Xoá cuộc chat. Nhận `{ "deleted": true, "id": "uuid" }`.

###### `POST /api/v1/inbox/conversations/:id/translate`
Dịch câu nhân viên định gửi. Gửi `{ "text": "…", "language": "en" }` (`en` | `ko` | `zh` | `ja`). Nhận `{ "translation": "…" }`.

##### 7.2 Chuyển AI ↔ nhân viên

###### `GET /api/v1/inbox/conversations/:id/handoff`
###### `POST /api/v1/inbox/conversations/:id/handoff`
Gửi `{ "to": "staff", "reason": "Khách phàn nàn" }` hoặc `{ "to": "ai" }`.

- `to: "staff"`: AI ngừng trả lời. Có `reason` thì bật cờ "Cần nhân viên".
- `to: "ai"`: AI trả lời lại (nút "🤖 AI trả lời tiếp"). Nếu tin cuối là của khách, AI trả lời tin đó ngay.

Nhận:
```json
{ "id": "uuid", "mode": "ai", "handled_by": "ai", "ai_resumed_at": "…", "unread_count": 0, "last_message_preview": "…", "last_message_at": "…", "needs_staff_at": null, "needs_staff_reason": null }
```

`POST …/takeover` (= `to: "staff"`) và `POST …/release` (= `to: "ai"`) là lối cũ, vẫn chạy.

##### 7.3 Sửa / thu hồi / xoá tin

| API | Việc |
|---|---|
| `PATCH /api/v1/inbox/messages/:id` | Sửa nội dung, gửi `{ "text": "…" }` |
| `POST /api/v1/inbox/messages/:id/recall` | Thu hồi (khách cũng không thấy nữa) |
| `DELETE /api/v1/inbox/messages/:id` | Ẩn phía nhân viên (khách vẫn thấy) |
| `PUT /api/v1/inbox/messages/:id/reaction` | Thả cảm xúc như Messenger, gửi `{ "emoji": "❤️" }` (một trong ❤️ 😆 😮 😢 😠 👍); `{ "emoji": null }` để bỏ. Mỗi tin một cảm xúc của quán, tự gửi sang Messenger / Instagram / Zalo của khách. Kênh báo lỗi thì vẫn lưu và trả thêm `channel_error`. Lỗi: `400` cảm xúc lạ, `404` không có tin, `409` tin đã thu hồi |

##### 7.4 Tích hợp AI và hồ sơ khách

###### `POST /api/v1/inbox/conversations/:id/analyze`
Nút **"✦ Tích hợp"**: AI đọc lại cả cuộc chat, tóm tắt, điền thông tin khách và giỏ món. **Không** tự lên đơn, gửi QR hay đặt shipper.

```json
{ "summary": { "…": "…" }, "profile": { "full_name": "…", "phone": "…", "address": "…" }, "cart": [{ "menu_item_id": "uuid", "name": "Phở bò tái", "price": 65000, "qty": 1 }] }
```

###### `GET /api/v1/inbox/conversations/:id/summary`
Tóm tắt AI gần nhất; chưa có → `404`.

###### `GET /api/v1/inbox/conversations/:id/suggest`
Nhận `{ "suggestions": [], "summary": { … } | null }`.

###### `GET /api/v1/inbox/conversations/:id/profile`
###### `PUT /api/v1/inbox/conversations/:id/profile`
Đọc / lưu hồ sơ khách. Gửi (các trường đều tuỳ chọn):
```json
{ "full_name": "Trần Thu Trang", "phone": "+84912345678", "country": "VN", "address": "12 Lê Lợi, Q1", "notes": "Ít cay, dị ứng đậu phộng" }
```
`country` phải là mã 2 chữ (ISO-3166). Nhận hồ sơ đầy đủ:
```json
{ "conversation_id": "uuid", "full_name": "…", "phone": "…", "country": "VN", "address": "…", "notes": "…", "filled_by": { "full_name": "staff" }, "missing": ["address"], "integrated_at": "…", "updated_at": "…" }
```
(Còn vài trường của bản khách sạn cũ: `id_type, id_front, id_back, check_in_date, check_out_date, room_type_id, adults`; quán ăn không dùng.)

##### 7.5 Câu trả lời mẫu (⚡ Mẫu trả lời nhanh)

| API | Gửi | Nhận |
|---|---|---|
| `GET /api/v1/inbox/quick-replies` | | `[{ "id": 1, "title": "Wifi", "text": "…", "created_at": "…" }]` |
| `POST /api/v1/inbox/quick-replies` | `{ "title": "Wifi", "text": "Dạ wifi quán là…" }` (`text` bắt buộc, tối đa 2000 ký tự) | `201` + câu mẫu |
| `DELETE /api/v1/inbox/quick-replies/:id` | | `{ "deleted": true }` |

Câu mẫu chỉ được chèn vào ô nhắn; nhân viên tự bấm gửi.

##### 7.6 Câu hỏi AI chưa trả lời được

| API | Việc |
|---|---|
| `GET /api/v1/inbox/open-questions` | Danh sách câu khách hỏi mà AI chưa biết |
| `POST /api/v1/inbox/open-questions/:id/answer` | Chủ quán trả lời `{ "answer": "…" }` → AI học luôn; các câu cùng chủ đề cũng được đóng |
| `POST /api/v1/inbox/open-questions/:id/send` | Gửi câu trả lời đó cho khách (chỉ khi nhân viên bấm) |

##### 7.7 Cập nhật trực tiếp (realtime)

###### `GET /api/v1/inbox/stream`
Server-Sent Events. Giữ kết nối mở, mỗi 25 giây có dòng `: heartbeat`.

```
event: message.created
data: { "id": 5, "conversation_id": "uuid", "role": "guest", "content": "…" }
```

Các sự kiện: `message.created`, `conversation.updated`, `conversation.deleted` (và các sự kiện đơn / tin khác do server phát).

---

#### 8. Quán ăn: thực đơn, đơn món, giao hàng, đặt bàn

Header: `x-staff-token`.

Trạng thái dùng chung:

| Loại | Giá trị |
|---|---|
| Hình thức đơn (`fulfillment`) | `takeaway` (mang về), `delivery` (giao), `dine_in` (ăn tại quán) |
| Trạng thái đơn (`status`) | `confirmed`, `preparing`, `ready`, `delivering`, `completed`, `cancelled` |
| Thanh toán (`payment_status`) | `unpaid`, `qr_sent`, `paid` |
| Đặt bàn (`status`) | `booked`, `seated`, `completed`, `cancelled`, `no_show` |

##### 8.1 Thông tin quán

- `GET /api/v1/inbox/menu`: thực đơn, mảng `{ id, name, category, price, … }`.
- `GET /api/v1/inbox/shop`: `{ name, address, open_time: "07:00", close_time: "22:00", delivery_fee, ship_price: { … } }`.

##### 8.2 Đơn món

###### `GET /api/v1/inbox/conversations/:id/fnb`
Đơn và đặt bàn mới nhất của cuộc chat: `{ "order": { … } | null, "booking": { … } | null }`.

###### `POST /api/v1/inbox/conversations/:id/orders`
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

###### `PATCH /api/v1/inbox/orders/:id`
Sửa đơn. Gửi các trường cần đổi: `status`, `fulfillment`, `items`, `address`, `shipper_name`, `shipper_phone`, `notes`. Nhận đơn đã sửa.

###### `POST /api/v1/inbox/orders/:id/paid`
Nút "✓ Đã nhận tiền". Đánh dấu `paid` và nhắn khách một lần là đã nhận tiền. Nhận đơn.

###### `GET /api/v1/inbox/orders/:id/qr`
Dữ liệu QR VietQR: `{ order_id, code, amount, description, qr_data_url, bank: { name, account, holder } }`. Quán chưa cài ngân hàng → `409`.

###### `POST /api/v1/inbox/orders/:id/send-bill`
Nút "📤 Gửi khách": gửi ảnh bill (QR + chi tiết đơn). Body là **ảnh thô** (`image/png` hoặc `image/jpeg`, tối đa 8 MB). Nhận `{ "message": { … }, "order": { … payment_status: "qr_sent" } }`.

###### `POST /api/v1/inbox/orders/:id/send-qr`
Gửi QR dạng tin nhắn (cách cũ, không kèm ảnh bill). Nhận `{ message, order }`.

##### 8.3 Bản đồ giao hàng

###### `POST /api/v1/inbox/maps/suggest`
Gửi `{ "q": "383 Nguyễn Trãi" }` (có thể là link Google Maps hoặc toạ độ). Tìm được mọi nước, ưu tiên gần quán. Nhận mảng gợi ý `{ place_id, main, secondary, address, approx? }` (`approx: true` = vị trí ước lượng theo số nhà bạn gõ).

###### `POST /api/v1/inbox/maps/quote`
Gửi `{ "place_id": "…", "address": "…" }`. Nhận `{ address, km, minutes, fee, shop: { lat, lon }, to: { lat, lon } }` (`shop` / `to` để ghim bản đồ).

Xa hơn 50 km (`SHIP_PRICE.maxKm`) hoặc không có đường bộ: `fee: null, out_of_zone: true` (ngoài vùng giao, không tự tính tiền). Ở nước khác thì `km` là đường chim bay, `minutes: null, straight_line: true`.

**Khi bản đồ chặn máy chủ:** cả hai trả `502 { "need": ["https://…"] }`. Trình duyệt tự mở các link đó, rồi gửi lại cùng yêu cầu kèm `"fetched": { "<link>": <json> }`. Tối đa 3 vòng.

(`GET` cùng đường dẫn với query `q` / `place_id`, `address` vẫn chạy nhưng không có cơ chế lấy giúp.)

##### 8.4 Đặt bàn

###### `GET /api/v1/inbox/tables`
Query: `date`, `time`, `party_size` (1–50), `area` (tuỳ chọn). Nhận `{ date, time, party_size, available, areas: [...], tables: [{ id, code, area, seats }] }`.

###### `POST /api/v1/inbox/conversations/:id/bookings`
```json
{ "date": "2026-12-22", "time": "19:00", "party_size": 4, "area": "Sân vườn", "guest_name": "Lan", "guest_phone": "0912345678", "notes": "Sinh nhật" }
```
Bắt buộc: `date`, `time`, `party_size`, `guest_name`, `guest_phone`. Hết bàn → `409`. Nhận `201` với đặt bàn `{ id, code: "BAN-XXXXXX", status: "booked", party_size, booked_at, table_code, … }`.

###### `PATCH /api/v1/inbox/bookings/:id`
Gửi `{ "status": "seated" }` và/hoặc `{ "notes": "…" }`. Nhận đặt bàn đã sửa.

---

#### 9. Webhook kênh (Meta, Zalo gọi vào)

| API | Ai gọi | Ghi chú |
|---|---|---|
| `GET /api/v1/webhooks/meta` | Meta lúc cài webhook | Trả lại `hub.challenge` nếu `hub.verify_token` đúng; sai → `403` |
| `POST /api/v1/webhooks/meta` | Messenger / Instagram | Kiểm chữ ký; nhận `{ "success": true, "processed": 1, "reactions": 0 }`. Sự kiện `message_reactions` (khách thả cảm xúc) lưu vào `guest_reaction` |
| `POST /api/v1/webhooks/zalo` | Zalo OA | Tìm OA theo `oa_id`, kiểm chữ ký; nhận `{ "success": true, "processed": 1, "reactions": 0 }`. Sự kiện `user_reacted_message` lưu vào `guest_reaction` |

Tin khách từ mọi kênh đi chung một đường: lưu tin → AI trả lời (nếu không tạm dừng) → phát sự kiện `message.created`.

---

#### 10. Chỉ có ở bản chạy thử (không có trên web thật)

| API | Việc |
|---|---|
| `POST /api/v1/inbox/dev/reset` | Làm lại dữ liệu demo |
| `POST /api/v1/inbox/dev/simulate` | Giả một tin khách: `{ "channel": "zalo", "text": "…", "sender_name": "Khách demo" }` |
| `GET /api/v1/inbox/dev/migrations` | Danh sách migration đã chạy |

#### 11. Tệp tĩnh

`GET /` (trang ChatOS), `/public/app/inbox.js`, `/chatos.css`, `/widget.js`, `/brand/:name`, `/flags/:name`, `/media/:name` (ảnh / tệp đã gửi trong chat).

---

### Vận hành SaaS

<!-- trước đây: docs/README.md -->

Tài liệu này là checklist để dựng môi trường staging/production từ source. Không dùng tài khoản demo để vận hành khách hàng.

#### 1. Kiến trúc đang có

- Fastify API Gateway chạy web/API.
- Các domain `auth`, `tenant`, `platform`, `inbox`, `channel`, `ai`, `shop`, `order`, `booking`, `payment`, `shipping`, `customer` có module boundary và schema Postgres riêng theo domain.
- `worker` là tiến trình độc lập, dùng chung Postgres để claim job/outbox bằng transaction + `FOR UPDATE SKIP LOCKED`.
- Tenant context lấy từ session; tất cả legacy F&B route dùng `property` proxy theo tổ chức/chi nhánh đã được cấp quyền.
- Đây là **modular monolith + background worker**, chưa phải nhiều microservice độc lập. Có thể deploy API và worker riêng; việc tách domain thành service riêng cần thêm remote API/event broker, database ownership và contract tests.

#### 2. Cấu hình môi trường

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

#### 3. Realtime, webhook và giới hạn tốc độ

- Inbound webhook phải được xác minh chữ ký, sau đó lưu normalized event thành job `channel.accept-inbound` có idempotency key trước khi trả HTTP 2xx. Worker nhận job theo thứ tự từng hội thoại, ghi message + `inbox.message.received` outbox event trong cùng transaction; outbox consumer tiếp tục hand-off AI thành job riêng. Provider retry không tạo message/job trùng. Legacy job đã lưu trước trường `inboundMessageKey` được worker gắn khóa dựa trên job ID để vẫn retry idempotent sau nâng cấp.
- Reaction webhook được đưa vào durable job queue và ACK chỉ sau khi job đã được lưu. Nếu DB không ghi được job, endpoint trả lỗi để provider retry; không ACK event chưa bền vững.
- Outbound dùng trạng thái `queued/sending/sent/failed/unknown`; không tự retry trạng thái `unknown` vì provider có thể đã nhận tin. Đối soát thủ công mới xác định kết quả mơ hồ.
- SSE production đọc `svc_platform.realtime_events` theo property + cursor, nên API và worker process riêng vẫn phát cùng một stream. Inbound notification được ghi idempotent từ transactional outbox; các projection cho thao tác khác ghi sau commit, thử lại 3 lần và log nếu vẫn lỗi. Event được giữ 7 ngày; client refetch dữ liệu khi kết nối lại để khôi phục trạng thái thay vì coi SSE là nguồn dữ liệu chính.
- Rate limit login, invitation và widget dùng bảng `svc_platform.rate_limit_buckets`, bộ đếm dùng chung giữa mọi API replica; nếu DB rate-limit không truy cập được, request bị từ chối an toàn.
- Owner/Admin cấu hình origin HTTPS chính xác theo chi nhánh tại Workspace → Cửa hàng → Website được phép nhúng Chat Widget. Global `ALLOWED_ORIGIN` không thay thế allowlist riêng này.
- Widget giữ tối đa 20 tin chưa nhận ACK trong `localStorage` theo public property key, thời hạn 24 giờ; khi tải lại trang sẽ thử lại bằng idempotency key cũ để tránh ghi trùng nếu server đã commit nhưng HTTP ACK bị mất. Nội dung chờ gửi được lưu ở browser storage dạng thường (không mã hóa bởi widget), vì vậy không nên dùng widget trên thiết bị công cộng/chia sẻ khi người dùng nhập dữ liệu nhạy cảm.
- Media URL mới hết hạn theo `MEDIA_URL_TTL_DAYS`; staff có quyền Owner/Admin/Manager có thể thu hồi URL bằng API `DELETE /api/v1/inbox/media/{token}`. Migration `0047` gán hạn 365 ngày từ `created_at` cho media cũ trước đây chưa có `expires_at`.

#### 4. Khởi tạo Platform Admin lần đầu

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

#### 5. Chạy local/staging bằng Docker Compose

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

#### 5. Render và CI/CD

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

#### 6. Tenant và quyền truy cập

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

#### 7. Gói, quota và billing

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

#### 8. Webhook và kênh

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

#### 9. Worker và độ tin cậy

Worker hiện xử lý durable jobs trong Postgres, lease, retry exponential backoff, dead-letter status, cleanup và trial expiry. Monitor bảng:

- `svc_platform.jobs`: `queued`, `processing`, `failed`, `dead`; xem queue age, attempts, `last_error` và conversation đang bị chặn bởi job trước.
- Các thao tác thay đổi trạng thái hội thoại (AI side-effect tools, staff takeover/send, AI enqueue cuối cùng và outbound provider delivery) dùng cùng khóa advisory theo conversation trên PostgreSQL. Lock được giữ qua bước kiểm tra quyền điều khiển và enqueue/gửi để tránh race AI–nhân viên giữa nhiều API/worker instance. PGlite chỉ có mutex trong một process; không dùng PGlite multi-process cho staging/production.
- `svc_inbox.messages`: lọc outbound `delivery_status in ('queued','sending','unknown','failed')`; `unknown` cần đối soát, không retry tự động.
- `svc_platform.ai_usage_events`: theo dõi số record `reserved` quá 10 phút, `unknown`, token/audio và estimated cost theo tenant/model.
- `svc_platform.outbox_events`: pending/retry/processed; `dead_at` đánh dấu sự kiện hết lượt retry. Kiểm tra `last_error` để biết consumer nào chưa được đăng ký.

Outbox là bảng lưu sự kiện bền vững trong PostgreSQL. Worker chỉ đánh dấu `published_at` khi có consumer được đăng ký; sự kiện chưa có consumer sẽ retry và chuyển `dead_at` sau số lần thử tối đa (migration `0042_outbox_dead_letters.sql`) và chỉ worker giữ lease mới được acknowledge/retry (migration `0043_outbox_lease_owner.sql`). Hiện chưa có external broker; consumer nội bộ `inbox.message.received` đã được đăng ký trong worker và chuyển event thành durable job `inbox.process-inbound`. Các job được deduplicate theo message ID và xử lý tuần tự theo conversation. Nếu handler lỗi quá retry budget, event/job chuyển dead-letter; cần monitor và replay có kiểm soát. Đây vẫn là modular-monolith event pipeline trong PostgreSQL, chưa phải event bus phân tán độc lập.

#### 10. Production go-live checklist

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

#### 11. Các hạng mục còn lại trước khi mở bán công khai

1. SaaS payment provider: checkout, webhook signature, idempotency, reconciliation, refunds và invoice state machine.
2. Email transactional provider cho invite, xác minh địa chỉ và billing notices.
3. Broker phân tán nếu cần tách service/scale worker nhiều node.
4. Kiểm thử integration thật với Meta, Instagram, Zalo sandbox và widget từ domain ngoài.
5. Central observability, alerting, SLO, backup restore drills, load test và security penetration test.
6. Quản trị quyền nâng cao (custom roles), export/delete dữ liệu tenant và hỗ trợ compliance.
7. Public marketing/pricing site và onboarding tự phục vụ nếu chọn mô hình self-service sau này.

Không nên mở self-service signup hoặc thu phí thật trước khi các mục 1, 2, 4 và go-live checklist đã được đóng.

---

### Đưa lên mạng (Render + Supabase)

<!-- trước đây: docs/README.md -->

Render chạy web, Supabase giữ toàn bộ dữ liệu (chat, đơn, ảnh, tin thoại). File `render.yaml` đã ghi sẵn cách cài và chạy.

#### Bước 1 — Supabase (nơi giữ dữ liệu)
1. Vào https://supabase.com, tạo tài khoản → **New project**.
2. Region: **Singapore**. Đặt mật khẩu database **chỉ gồm chữ và số** (ký tự đặc biệt dễ làm hỏng chuỗi kết nối), lưu lại.
3. Nếu có mục **Data API**, tắt đi (web không dùng).
4. Tạo xong, bấm **Connect** → chọn **Session pooler** → chép chuỗi `postgresql://...`. Thay `[YOUR-PASSWORD]` bằng mật khẩu ở trên.
   Không dùng "Direct connection" nếu môi trường Render của bạn không có IPv6.
5. Vào **Database → Settings → SSL Configuration**, tải CA certificate. Nếu Node không xác minh được chứng chỉ bằng trust store mặc định, mã hóa file PEM sang Base64 (`base64 -w0 prod-ca-2021.crt` trên Linux; PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("prod-ca-2021.crt"))`) và thêm biến `DATABASE_SSL_CA_BASE64` vào Render. App mặc định xác minh chứng chỉ TLS; không tắt xác minh để chữa lỗi kết nối.

#### Bước 2 — Render (nơi chạy web + worker)
1. Vào https://render.com, đăng nhập bằng **GitHub**.
2. **New → Blueprint** → chọn repo `Orchestrated-Service-Tech` (cho phép Render đọc repo nếu được hỏi).
3. Blueprint tạo hai service: `yourshearth` (web) và `chatos-worker` (background worker). Cả hai phải dùng cùng `DATABASE_URL` và `DATABASE_SSL_CA_BASE64` nếu CA riêng được yêu cầu.
4. Điền `PUBLIC_BASE_URL`, `ALLOWED_ORIGIN`, `CHANNEL_CREDENTIALS_ENCRYPTION_KEY`, `STAFF_TOKEN`, `DATABASE_URL`; thêm các AI provider keys và Maps key nếu dùng. Xem bảng biến tại `docs/README.md`.
5. Bấm **Apply**. Cần dùng compute plan trả phí cho web và worker chạy liên tục; đừng chuyển dữ liệu khách thật lên cấu hình preview/free.
6. Bootstrap Platform Admin bằng CLI từ máy quản trị có quyền truy cập database (`npm run admin:create`), sau đó tạo organization và owner invitation ở `/platform`. Không có đăng ký công khai.
7. Màn đăng nhập dùng **Tên đăng nhập + Mật khẩu**. Hai tài khoản demo `dang`/`thanh` bị chặn trong production; tạo platform admin và owner thực bằng CLI/lời mời.

**Đừng tạo Postgres trên Render:** bản miễn phí ở đó hết hạn sau 30 ngày.

#### Bước 3 — Kiểm tra

Các endpoint vận hành: `/health` (health check), `/robots.txt` và `/sitemap.xml` (sitemap được tạo theo `PUBLIC_BASE_URL` hoặc domain hosting). Sitemap hiện chỉ liệt kê trang gốc vì ứng dụng là một cổng làm việc nội bộ.
1. Mở web: phải thấy trang đăng nhập ChatOS với hai trường **Tên đăng nhập** và **Mật khẩu**; không có nút đăng ký.
2. Đăng nhập, mở một chat, tab Món: có thực đơn.
3. Gửi ảnh và tin thoại, tải lại trang: vẫn còn.

#### Giới hạn và lưu ý vận hành
- `render.yaml` dùng compute plan trả phí cho cả web và worker. Kiểm tra giá, region, CPU/RAM và ngân sách hiện hành trong Render trước khi apply Blueprint.
- `KEEP_AWAKE` không thay thế SLA hoặc compute plan; production nên giữ `KEEP_AWAKE=0`.
- Supabase Free có database 500 MB; vì ứng dụng lưu ảnh/tin thoại trong database, dung lượng media cũng chiếm quota DB. Project Free có thể bị pause sau một tuần hoạt động database thấp. Trước khi đưa dữ liệu thật vào sử dụng, cần có kế hoạch backup/restore và theo dõi dung lượng.
- Web API và worker là hai tiến trình riêng, dùng chung Postgres. Chưa scale nhiều web/worker replica trước khi kiểm thử concurrency, rate limit, lock semantics, event idempotency và kết nối DB.
- Đây là modular monolith + worker, chưa phải nhiều microservice độc lập; xem `docs/README.md`.

Khi vận hành thật: dùng compute plan Render trả phí, Supabase plan có backup/retention phù hợp, đặt `KEEP_AWAKE=0`, kiểm tra backup restore định kỳ và giám sát `/health`. Dữ liệu DB không cần đổi schema chỉ vì nâng compute plan.

Tài liệu chính thức: [Render Free instances](https://render.com/docs/free), [Render deploy hooks](https://render.com/docs/deploy-hooks), [Supabase Free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing), [Supabase pricing](https://supabase.com/pricing).

#### CI/CD và cập nhật web

GitHub Actions (`.github/workflows/ci-cd.yml`) chạy typecheck, Vitest, frontend syntax, architecture/migration checks và widget build. Render Blueprint đặt `autoDeployTrigger: off`; deployment chỉ được kích hoạt qua deploy hooks sau CI.

1. Trong Render, tạo Deploy Hook cho `yourshearth` và `chatos-worker`.
2. Trong GitHub repo, thêm secrets `RENDER_DEPLOY_HOOK_URL` và `RENDER_WORKER_DEPLOY_HOOK_URL`.
3. Pull Request chỉ validate; merge vào `main` mới kích hoạt deploy sau khi job validate thành công.
4. Kiểm tra `/health`; xác nhận worker log có dòng `started` và bảng `svc_platform.jobs` không tích tụ job failed/dead.

#### Biến khác (không bắt buộc)
| Biến | Khi nào cần |
|---|---|
| `PUBLIC_BASE_URL` | Dùng tên miền riêng, vd. `https://chat.example.com`. Trên Render tự lấy địa chỉ `onrender.com`. |
| `ALLOWED_ORIGIN` | Origin frontend được phép; nhiều origin cách nhau bằng dấu phẩy. Production phải khai báo rõ. |
| `CHANNEL_CREDENTIALS_ENCRYPTION_KEY` | Khóa 32-byte Base64/hex dùng mã hóa token Meta/Zalo. Bắt buộc trước khi lưu credential thật. |
| `RENDER_WORKER_DEPLOY_HOOK_URL` | GitHub Actions secret để deploy worker sau CI. |
| `CHATGPT_API_KEY` | ChatGPT trả lời khách, Gemini tự thay khi ChatGPT lỗi. Dịch tin, nghe thoại, Tích hợp vẫn dùng Gemini. |
| `CHATGPT_MODEL` | Mẫu ChatGPT, để trống = `gpt-6-luna`. |
| `DIFY_API_KEY` | Khoá API của app Dify "ChatOS AI Assistant" (chạy bản đã Xuất bản). Có khoá thì Dify trả lời câu hỏi, tư vấn; đặt bàn, lên đơn, thanh toán vẫn do bot web. Dify lỗi thì ChatGPT / Gemini thay. |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | Dùng AI khác thay hẳn Gemini cho mọi việc. |

Không đưa mật khẩu hay khoá nào lên GitHub hoặc gửi qua chat.

#### Giới hạn gửi tin
Mỗi khách 30 tin/phút, mỗi IP 120 tin/phút; ảnh và tin thoại: mỗi khách 20 tệp/phút, mỗi IP 60 tệp/phút. Sửa trong `backend/src/svc/inbox/widget-routes.ts`.

---

### Giao diện, màu, theme

<!-- trước đây: docs/README.md -->

*Cập nhật 19/12/2026. File này để lưu: theme đang dùng, file nào nằm ở đâu, và mẫu câu nhờ Claude tạo theme mới.*

#### 1. File nằm ở đâu

| Cần tìm | File |
|---|---|
| Màu và giao diện hộp thư (chính) | `frontend/chatos/css/` (biến `--co-*` ở `01-ds-mau-va-khung.css`; mỗi file một phần giao diện) |
| Màu nền trang, thanh đầu trang, font | `frontend/index.html` (khối `:root`, thẻ `theme-color`) |
| Màu khung chat của khách (widget) | `frontend/widget/widget.ts` (biến `colors`) |
| Widget đã build, **không sửa tay** | `frontend/public/widget.js` |
| Logo, icon tab | `frontend/public/brand/chatos-your-hearths.png`, `frontend/public/brand/chatos-icon.png` |
| Mẫu bill Giáng Sinh (864×1152) | `frontend/public/brand/bill-christmas.png` |
| Toạ độ chữ và QR trên bill | `frontend/src/features/customer-panel/order/drawBill.ts` |
| Quy tắc cho Claude khi làm dự án | `CLAUDE.md` |
| Prompt theme Claude chuyển động trong Orca | `tools/orca-theme/claude/PROMPT-THEME-CLAUDE.md` |
| Prompt panel trời sáng cho Codex, trời đêm cho Claude | `tools/orca-theme/codex/PROMPT-THEME-CODEX.md` |
| Kiến thức cho AI trả lời khách | `docs/AI-HOC.md` |
| Việc cần làm / nhật ký | `docs/README.md` / `docs/README.md` |

Ảnh mới của theme (logo, bill, nền) để trong `frontend/public/brand/`, đặt tên dạng `loai-tentheme.png`, ví dụ `bill-tet.png`.

#### 2. Theme đang dùng: "Trời xanh – lá xanh"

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

#### 3. Khi đổi theme

1. Đổi màu ở **cả 3 file**: `frontend/chatos/css/01-ds-mau-va-khung.css`, `frontend/index.html`, `frontend/widget/widget.ts`.
2. Tìm thêm màu ghi thẳng, không qua biến: `#2f8f2f` (nút khi rê chuột), `#3d93db` và `#16408f` (dải màu), `#d6eeff` và `#b3defd` (dải màu bong bóng nhân viên), thẻ `theme-color`.
3. Build lại widget: `npm run build:widget`.
4. Kiểm tra: `npx tsc --noEmit -p .` và `npm test`.
5. Chạy `npm run dev`, mở http://localhost:3000, chụp màn hình máy tính và điện thoại.
6. Ghi theme vào mục 5.

#### 4. Mẫu câu nhờ Claude

Chép, điền chỗ trong ngoặc rồi gửi:

```
Đọc docs/README.md rồi tạo theme "[tên theme]" cho ChatOS.
- Cảm hứng: [vd. Tết, đỏ – vàng, ấm áp / ảnh đính kèm]
- Màu chính: [mã màu, hoặc "Claude chọn"]
- Phạm vi: [hộp thư / widget / bill / tất cả]
Chỉ đổi màu và ảnh, giữ nguyên bố cục và chức năng. Chữ phải dễ đọc trên nền.
Cho tôi xem bảng màu trước, tôi đồng ý rồi mới giao Codex sửa.
Làm đủ các bước ở mục 3, xong thì ghi vào mục 5.
```

#### 5. Danh sách theme

| Theme | Màu chính | Nút | Nền | Ảnh | Trạng thái |
|---|---|---|---|---|---|
| Trời xanh – lá xanh | `#1a4fae` | `#3ba33a` | `#eaf5fd` | `chatos-your-hearths.png`, `bill-christmas.png` | Đang dùng |

---

### AI đã học gì

<!-- trước đây: docs/README.md -->

*Cập nhật 19/12/2026, số liệu lấy từ code và DB đang chạy. File này chỉ để **xem**. Muốn **dạy** AI thì sửa [`AI-HOC.md`](AI-HOC.md) (xem mục 8).*

> ✅ **Đã có khoá Gemini** (19/12, mô hình `gemini-3.5-flash-lite`): AI chính đọc `AI-HOC.md` và dùng các mục 2–6. Khi Gemini lỗi hoặc báo bận, web tự chuyển sang **AI dự phòng** (mục 7).
>
> AI ở đây **không được huấn luyện lại (fine-tune)**. Mỗi lần trả lời, AI chính nhận kèm "lời dặn" gồm quy tắc, thông tin quán và câu chủ quán dạy, và được phép tra thực đơn, bàn trống, phí ship bằng công cụ. Đổi dữ liệu là AI biết ngay.

---

#### 1. Tóm tắt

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

#### 2. Vai trò

Trợ lý **đặt món online và đặt bàn** của **ChatOS Bistro**. Làm 3 việc:
1. Nhận đơn **mang về**, khách tự đến lấy.
2. Nhận đơn **giao tận nơi** do shipper của quán giao. AI chỉ hỏi đủ thông tin rồi báo nhân viên; nhân viên tự tìm địa chỉ và lên đơn.
3. **Đặt bàn.**

Xưng **"em"**, gọi khách **"anh/chị"**, trả lời bằng **ngôn ngữ của khách**.

---

#### 3. Quy tắc đã học (từ `AI-HOC.md`)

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

#### 4. Công cụ AI được dùng (7)

| Công cụ | Làm gì |
|---|---|
| `get_menu` | Lấy thực đơn: nhóm, tên món, mô tả, giá |
| `check_tables` | Kiểm tra bàn trống theo ngày, giờ, số người |
| `book_table` | Giữ bàn trống nhỏ nhất đủ chỗ, chỉ sau khi khách xác nhận |
| `quote_delivery` | Tính km từ quán (OpenStreetMap) và phí ship theo địa chỉ khách |
| `create_order` | Lên đơn mang về, server tự tính giá. Đơn giao tận nơi thì chỉ báo nhân viên. Chỉ sau khi khách xác nhận |
| `update_guest_profile` | Ghi lại tên, SĐT, quốc gia, địa chỉ khách nói. Panel hiện ngay |
| `handoff_to_human` | Chuyển cho nhân viên, gắn cờ 🔔 "Cần nhân viên" |

---

#### 5. Dữ liệu quán AI đang biết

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

#### 6. Câu chủ quán đã dạy

Khi AI gặp câu không có dữ liệu, câu đó vào mục **"❓ Câu cần chủ nhà trả lời"** trên inbox. Chủ quán trả lời 1 lần thì câu trả lời được lưu lại. Lần sau khách hỏi cùng chủ đề, AI dùng đúng câu trả lời đó.

- **Đã dạy: 0 câu.**
- **Đang chờ trả lời: 1 câu.** Đây là câu mình gửi thử ("Phở bò bao nhiêu vậy?"), sẽ mất khi F5.

---

#### 7. AI dự phòng (khi Gemini lỗi / báo bận)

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

#### 7b. Thử với Gemini thật (19/12)

| Khách | AI trả lời |
|---|---|
| Phở bò bao nhiêu vậy? | Dạ phở bò tái có giá 65.000đ ạ. |
| Quán mở mấy giờ? | Dạ quán mở 07:00–22:00 mỗi ngày ạ. |
| Có giảm giá không shop? | Dạ hiện quán không có chương trình giảm giá ạ. |
| Quán ở đâu vậy? | Dạ quán ở 212B/2B Nguyễn Trãi, Cầu Ông Lãnh, Hồ Chí Minh ạ. |
| Cho mình 2 phở bò tái với 1 sinh tố bơ | Dạ 2 phở bò tái và 1 sinh tố bơ, anh/chị lấy mang về hay giao tận nơi ạ? |

---

#### 8. Muốn dạy AI thêm thì sửa ở đâu

| Muốn dạy | Sửa ở đâu |
|---|---|
| Quy tắc, cách nói chuyện, thông tin thêm (wifi, gửi xe…), câu hỏi thường gặp | **`docs/AI-HOC.md`**, sửa là có hiệu lực ngay |
| Món, giá, mô tả | DB `menu_items` |
| Tên, địa chỉ, giờ mở cửa, tài khoản ngân hàng | DB `properties` |
| Cách tính phí ship | `SHIP_PRICE` trong `backend/src/svc/shipping/maps.ts` |
| Câu trả lời riêng cho câu khách hỏi | Trả lời trong mục **"Câu cần chủ nhà trả lời"** trên inbox |
| Câu trả lời của AI dự phòng | `mockAgent` trong `backend/src/svc/ai/agent.ts` (code) |

---

## Phần 3: Kế hoạch, nhật ký, báo cáo

### Việc cần làm

<!-- trước đây: docs/README.md -->

#### 🐞 Lỗi & rủi ro đang mở (20/12/2026)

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

#### ✅ Đã xong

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

#### ⚠️ Ghi chú lịch sử về sự cố GitHub (chưa xác minh hiện trạng)

> **Lưu ý rà soát 24/12/2026:** phần dưới là ghi chú cũ và mâu thuẫn với mục 1.1 ở phía trên. Mã nguồn trong ZIP không thể xác nhận quyền hiển thị repository hay trạng thái cache của GitHub. Không làm theo bước chuyển Private hoặc kết luận repository đang Public chỉ dựa trên ghi chú này; hãy kiểm tra trực tiếp mục Settings → General → Danger Zone và mở các commit bằng cửa sổ ẩn danh trước khi thao tác.

Tại thời điểm ghi chú cũ, repo `github.com/lethaidang/Orchestrated-Service-Tech` được ghi nhận là **đang công khai**, và người ghi chú cho rằng GitHub vẫn mở được 2 commit cũ có dữ liệu khách hàng:
`2ef6f8242cf9b60a58254119f45d2cb26afe169c` và `10d0c7cf4e1071272877288e75e42600b49b536e` (commit "refactor: modernize stack…").

##### Các bước xử lý lịch sử (chỉ thực hiện sau khi đã xác minh)
1. Kiểm tra visibility thực tế tại https://github.com/lethaidang/Orchestrated-Service-Tech/settings.
2. Chỉ đổi visibility khi repository vẫn đang Public và chủ sở hữu quyết định cần chuyển Private.

##### Yêu cầu GitHub xử lý cache (nếu xác minh vẫn còn dữ liệu nhạy cảm truy cập được)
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

##### Nếu dữ liệu cá nhân thật đã từng bị truy cập công khai
Coi như ảnh đã có thể bị người khác tải trong thời gian repo công khai. Cân nhắc báo cho khách liên quan.

---

#### So sánh 2 hướng code trên GitHub

| | `main` (commit 12/12 "modernize stack") | `fnb-local` (bản trên máy này) |
|---|---|---|
| Hướng sản phẩm | Vẫn dựa trên schema khách sạn (phòng, reservations), thêm cột F&B (`dining_time`) | F&B thật: thực đơn, đơn món, giao hàng + shipper, đặt bàn |
| Tính năng mới hôm nay | Không có | API chuyển AI ↔ nhân viên, đặt bàn tự ghim, "Khách đã đến" + ghi chú nội bộ, panel Đơn hàng 3 bước |
| Bảo mật | **Có nhiều sửa tốt**: kiểm chữ ký webhook PayOS, chặn tải file từ IP nội bộ (SSRF), kiểm đường dẫn file, kiểm UUID đầu vào (`backend/src/shared/security.ts`) | Chưa có các sửa này |
| Migration DB | Viết lại từ đầu (0001–0005) → **không dùng được với DB đang có** | 0001–0023, khớp DB đã cứu |
| Thư viện | Mới hơn (PGlite 0.6, TypeScript 7), dùng `bun.lock` | PGlite 0.3, `package-lock.json` |
| Test | 13 file test, chưa chạy kiểm | 14 file, **54/54 qua** |
| File rác | Còn `.backup-*`, `reports/`, ảnh `aistudio`, file `.tmp` | Đã dọn |

##### Đề xuất
1. Lấy **`fnb-local` làm bản chính**: nó chạy được với DB thật, có đủ tính năng F&B và test đều qua.
2. **Chuyển các sửa bảo mật** từ `main` sang (`backend/src/shared/security.ts` và chỗ gọi nó) theo từng phần nhỏ, mỗi phần có test.
3. Sau đó đưa `fnb-local` thành `main` trên GitHub (cần bạn đồng ý vì sẽ thay `main`).
4. Chưa nâng PGlite lên 0.6: phải thử trên bản sao DB trước, vì đổi phiên bản có thể làm DB không mở được.

---

#### Ghi chú khác
- Web chạy: `npm run dev` → http://localhost:3000 (mặc định đăng nhập bằng username + password; demo bypass local chỉ bật bằng `CHATOS_DEV_BYPASS=1`).
- Khi đưa lên server thật: điền `PUBLIC_BASE_URL`, `ALLOWED_ORIGIN`, đổi `STAFF_TOKEN`.
- Bản sao lưu lịch sử git trước khi xoá `.data` (giữ tới khi xong việc 1, rồi xoá):
  `C:\Users\PC\AppData\Local\Temp\claude\s\279428850027\scratchpad\repo-backup-before-purge.bundle`
  `C:\Users\PC\AppData\Local\Temp\claude\s\279428850027\scratchpad\github-main-before-purge.bundle`

---

### Kế hoạch SaaS + microservices

<!-- trước đây: docs/README.md -->

**Phiên bản:** 1.0  
**Ngày:** 24/12/2026  
**Phạm vi:** Kế hoạch sản phẩm, kiến trúc backend, bảo mật, vận hành và thương mại hóa. Chưa thay đổi mã nguồn ứng dụng.

---

#### 1. Tầm nhìn và mục tiêu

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

#### 2. Hiện trạng đã xác minh từ mã nguồn

Dự án đang có một nền móng tốt:

- Node.js 22+, TypeScript, Fastify 5.
- PostgreSQL/Supabase trong môi trường triển khai; PGlite cho local/test.
- 10 domain module: auth, shop, order, payment, shipping, booking, inbox, customer, channel, ai.
- Có schema `svc_*`, cổng `index.ts` và test ranh giới module.
- Có tích hợp AI provider, Messenger/Instagram/Zalo/web widget, VietQR, menu, order, booking.
- Có OpenAPI, migrations, GitHub Actions và tài liệu vận hành.

Tuy nhiên, cần gọi đúng tên kiến trúc: đây hiện là **modular monolith có ranh giới domain**, chưa phải 10 microservice độc lập. Các module vẫn được đăng ký vào cùng Fastify process và dùng một PostgreSQL.

##### Các khoảng trống phải giải quyết trước khi bán nhiều khách hàng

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

#### 3. Kiến trúc mục tiêu

##### 3.1. Kiến trúc đích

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

##### 3.2. Triển khai theo hai nấc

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

##### 3.3. Các service đích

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

#### 4. Multi-tenancy — ưu tiên số 1

##### 4.1. Domain model đề xuất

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

##### 4.2. Quy tắc cách ly bắt buộc

- `tenant_id` phải được lấy từ session/membership đã xác thực, không tin tenant ID do browser gửi lên.
- Không có query business-data nào chạy nếu thiếu tenant context.
- Mọi query đọc/ghi phải lọc tenant; mọi unique constraint nghiệp vụ phải tính cả tenant/location thích hợp.
- Dùng composite foreign key khi hai bản ghi cùng tenant để ngăn liên kết chéo tenant.
- Dùng PostgreSQL Row-Level Security làm lớp bảo vệ thứ hai; app DB role không được bypass RLS trong hoạt động thông thường.
- Nếu dùng connection pool, tenant context phải được đặt trong transaction (`SET LOCAL`) và không rò sang request tiếp theo.
- Job, webhook, SSE, media token và background worker cũng phải mang tenant context.
- Có bộ test âm: tenant A không đọc, sửa, xóa, tải file, subscribe event hay gọi webhook của tenant B được.

##### 4.3. Roles ban đầu

| Role | Phạm vi |
|---|---|
| Platform Super Admin | Toàn nền tảng, hỗ trợ và quản lý tenant |
| Organization Owner | Toàn bộ tenant, billing và mời nhân viên |
| Organization Admin | Cấu hình, nhân viên, kênh và dữ liệu tenant |
| Branch Manager | Quản lý các chi nhánh được cấp quyền |
| Agent / Staff | Hộp thư và tác vụ được phân công |
| Analyst / Read-only | Chỉ xem báo cáo được cấp |

Mọi endpoint phải kiểm tra permission ở backend. Ẩn nút trên frontend không được xem là phân quyền.

#### 5. Identity, login và quản lý tài khoản

- Giữ trang login username + password; không có public sign-up.
- Tài khoản đầu tiên của doanh nghiệp được tạo bởi platform admin hoặc sales/onboarding; chủ doanh nghiệp mời nhân viên sau khi đăng nhập.
- Session nên chuyển sang cookie `HttpOnly`, `Secure`, `SameSite` phù hợp; có CSRF protection cho thao tác thay đổi dữ liệu. Tránh giữ bearer token dài hạn ở vùng JavaScript đọc được.
- Có revoke session theo thiết bị, logout mọi thiết bị, rotate session và chính sách hết hạn.
- Thêm MFA (TOTP/passkey) cho owner và platform admin.
- Password hashing dùng cấu hình đạt khuyến nghị OWASP; bảo vệ reset password bằng token một lần, hết hạn ngắn và không tiết lộ tài khoản có tồn tại hay không.
- Audit các hành động login fail/success, đổi mật khẩu, mời nhân viên, đổi role, đổi cấu hình kênh.
- `STAFF_TOKEN` chỉ tồn tại như credential nội bộ giữa hệ thống trong giai đoạn chuyển đổi; không dùng làm định danh/role của nhân viên và không gửi xuống browser.

#### 6. Backend reliability và giao tiếp service

##### 6.1. Event-driven workflows

Ví dụ inbound message:

1. Webhook nhận request, kiểm chữ ký và xác định channel account → tenant/location.
2. Ghi sự kiện inbound và idempotency key.
3. Trả ACK sớm cho Meta/Zalo.
4. Worker xử lý message, lưu hội thoại, gọi AI khi được phép.
5. Nếu cần nhân viên, phát sự kiện handoff.
6. Outbound worker gửi câu trả lời; cập nhật delivery status.
7. Retry có exponential backoff + jitter; lỗi cuối chuyển DLQ và có màn hình replay.

##### 6.2. Bắt buộc có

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

#### 7. Data platform và file storage

- PostgreSQL managed ở region phù hợp với khách hàng và yêu cầu pháp lý; schema/service ownership rõ ràng.
- Migrations có version, lock, backup trước migration rủi ro, kiểm tra backward compatibility và quy trình rollback.
- Dùng expand → backfill → switch reads/writes → contract; không đổi lớn schema và code trong cùng một bước khó rollback.
- Index theo tenant/location và pattern truy vấn thực tế; có query plan review cho inbox và reporting.
- Ảnh, audio, PDF và tài liệu chuyển sang private object storage (S3-compatible/R2/Supabase Storage); DB chỉ lưu metadata + object key.
- File được kiểm MIME/extension/size, chống path traversal, có signed URL thời hạn ngắn, retention và deletion lifecycle.
- Backup database tự động, PITR khi gói hỗ trợ; backup object storage và kiểm thử restore định kỳ.
- Đặt mục tiêu RPO/RTO bằng văn bản trước khi chọn gói hạ tầng; không quảng cáo SLA khi chưa có monitoring và năng lực hỗ trợ tương ứng.

#### 8. AI platform — chất lượng và kiểm soát chi phí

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

#### 9. Kết nối kênh và tích hợp bên ngoài

##### Channel lifecycle

- Mỗi channel account thuộc một tenant và location.
- Lưu token/secret đã mã hóa; có trạng thái kết nối, thời điểm hết hạn, reconnect flow và health indicator.
- Quản lý webhook verify/signature, subscription, provider API version và quyền truy cập.
- Có sandbox/test mode; webhook fixtures; kiểm tra chữ ký và replay attack.
- Không giả định tất cả kênh có cùng khả năng sửa/thu hồi tin nhắn; capability matrix theo provider.
- Có idempotency theo provider event/message ID; bảo toàn thứ tự cần thiết.
- Lưu consent, nguồn dữ liệu và sự kiện khách yêu cầu xóa/ẩn theo chính sách.

Điều kiện thương mại: hoàn tất yêu cầu app review, quyền và chính sách của Meta/Zalo cùng hướng dẫn kết nối cho khách hàng; không coi API key developer của đội dự án là tích hợp đã sẵn sàng bán đại trà.

#### 10. SaaS Billing và monetization

Tách thành service/bounded context riêng; không dùng bảng `orders` hoặc `payment` cho thu phí thuê bao.

##### Data model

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

##### Gói sản phẩm đề xuất để thử nghiệm

| Gói | Khách hàng | Giới hạn để xác định khi pilot |
|---|---|---|
| Starter | Quán nhỏ | 1 chi nhánh, số nhân viên/kênh/hội thoại/AI credits giới hạn |
| Growth | Nhà hàng đang phát triển | Nhiều nhân viên, nhiều kênh, AI và báo cáo nâng cao |
| Business | Chuỗi F&B | Nhiều chi nhánh, phân quyền nâng cao, export, API và hỗ trợ ưu tiên |
| Enterprise | Khách hàng lớn | SLA theo hợp đồng, cấu hình riêng, SSO/retention/integration riêng |

Chưa chốt giá cho đến khi phỏng vấn khách hàng và tính cost-to-serve. Các đơn vị đo nên thử nghiệm: số chi nhánh, số nhân viên, channel accounts, số cuộc hội thoại, AI credits/tokens và storage.

##### Quy tắc billing

- Có trial, active, past_due, grace_period, suspended, canceled.
- Webhook thanh toán có verify signature, event deduplication và reconciliation.
- Không khóa/xóa dữ liệu khách ngay khi thanh toán trễ; có grace period, cảnh báo và chế độ read-only theo hợp đồng.
- Có trang hóa đơn, lịch sử thanh toán, thay đổi gói, hủy/gia hạn và tải dữ liệu.
- Thanh toán đơn ăn/uống của nhà hàng với khách cuối và thanh toán phí SaaS với ChatOS phải khác bảng, khác webhook secret, khác báo cáo và khác quyền truy cập.

#### 11. Platform Admin và trải nghiệm người dùng

##### Các giao diện

1. **Marketing website:** giới thiệu sản phẩm, bảng giá, tính năng, tài liệu, chính sách, liên hệ/demo.
2. **Staff application:** login username/password, inbox, AI, menu/order/booking và analytics.
3. **Tenant settings:** doanh nghiệp, chi nhánh, nhân viên, phân quyền, kết nối kênh, knowledge base, AI budgets, subscription.
4. **Platform admin:** tenant list, trạng thái thanh toán, usage, health, impersonation có kiểm soát/audit, support tickets, feature flags và incidents.

##### Sitemap/SEO

- Sitemap chỉ dành cho website marketing và tài liệu công khai.
- Dashboard, login, API, tenant data và các trang riêng tư phải `noindex`/được bảo vệ; không dùng sitemap để liệt kê màn hình nội bộ.
- Có sitemap index nếu nội dung marketing/help lớn; canonical URL, robots và structured data phù hợp.

#### 12. Security, privacy và compliance

##### Kỹ thuật

- Lập threat model cho tenant isolation, account takeover, webhook spoofing, SSRF, file upload, prompt injection, secret leakage và abuse.
- Dùng OWASP ASVS 5.0 làm checklist verification; lấy Level 2 làm baseline mục tiêu cho ứng dụng xử lý dữ liệu doanh nghiệp, điều chỉnh theo risk assessment.
- Kiểm tra dependency, secret scanning, SAST, container scanning và SBOM trong CI.
- TLS, secrets manager, encryption at rest, mã hóa channel tokens/API keys và log redaction.
- Audit log append-only cho hành động nhạy cảm.
- Penetration test độc lập trước khi đưa khách hàng có dữ liệu thật lên diện rộng.

##### Việt Nam

Cần tư vấn pháp lý trước launch để xác định vai trò của ChatOS và từng khách hàng (bên kiểm soát/xử lý dữ liệu), mục đích xử lý, thông báo/đồng ý, lưu trữ, xóa, quyền của chủ thể dữ liệu, chia sẻ với Meta/Zalo/LLM provider, chuyển dữ liệu xuyên biên giới và hợp đồng xử lý dữ liệu.

Các văn bản cần đưa vào legal checklist:

- Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15, hiệu lực 01/01/2026.
- Nghị định 356/2025/NĐ-CP hướng dẫn Luật Bảo vệ dữ liệu cá nhân, hiệu lực 01/01/2026.
- Luật Trí tuệ nhân tạo số 134/2025/QH15, hiệu lực 01/03/2026.
- Luật Thương mại điện tử số 122/2025/QH15, hiệu lực 01/07/2026; cần đánh giá phạm vi áp dụng dựa trên cách ChatOS cung cấp widget/đặt hàng/kết nối người mua và nhà bán.

Không kết luận chỉ dựa trên tên gọi SaaS. Phạm vi nghĩa vụ cụ thể phải được luật sư/đơn vị compliance rà theo cách xử lý dữ liệu và mô hình kinh doanh thực tế.

#### 13. CI/CD, infrastructure và observability

##### Environments

- `local`: PGlite/test fixtures và mock provider.
- `staging`: gần giống production, dùng test tenant/channel credentials.
- `production`: database, object storage, queue và secrets riêng; không dùng demo seed hoặc dev reset.

##### Pipeline

1. Format/lint/typecheck.
2. Unit + integration tests.
3. Tenant isolation and authorization tests.
4. OpenAPI contract validation + generated client drift check.
5. Dependency/security scanning + secret scan.
6. Build frontend/widget/backend Docker image.
7. Migration compatibility check.
8. Deploy staging → smoke tests → manual/automated approval → production.
9. Post-deploy health checks; rollback strategy and migration compatibility.

##### Observability

- Structured logs với `request_id`, `trace_id`, `tenant_id` (không ghi PII nhạy cảm), `service`, `version`.
- OpenTelemetry traces qua gateway → service → queue → LLM/provider.
- Metrics: request rate/error/latency, queue depth/age, webhook lag, AI token/cost, DB pool, storage, billing errors.
- Alert theo symptom: login failures, webhook backlog, provider outage, DB saturation, error budget.
- Status page và incident runbook; không chỉ có một endpoint `/health`.

##### Hạ tầng tối thiểu trước pilot

- Managed PostgreSQL có backup/PITR phù hợp.
- App runtime trả phí hoặc container platform ổn định; không dùng Render Free làm production.
- Redis/queue khi bắt đầu xử lý job phân tán.
- Private object storage.
- Domain, TLS, DNS, CDN/WAF.
- Error monitoring, logs, metrics và alerts.
- Secrets manager và tách credentials theo environment.

#### 14. Roadmap triển khai

Thời lượng dưới đây là timebox kế hoạch để ước lượng phạm vi, không phải cam kết tiến độ. Chỉ chuyển phase khi tiêu chí nghiệm thu đạt.

##### Phase 0 — Product discovery & architecture (1–2 tuần)

**Deliverables:**
- Product Requirement Document (PRD) cho nhóm khách hàng đầu tiên.
- User flows: platform admin, owner, manager, staff, customer.
- Domain model và ERD multi-tenant.
- Architecture Decision Records (ADR) cho database, queue, storage, auth, deployment.
- Threat model và data inventory.
- Kế hoạch chuyển dữ liệu từ 1 property hiện tại sang 1 tenant + 1 location.

**Gate:** xác định ICP, MVP scope, channel integrations và cách thu tiền.

##### Phase 1 — SaaS foundation & tenant isolation (2–4 tuần)

**Deliverables:**
- Tenant, location, user, memberships, roles, sessions, invitations.
- Username/password login giữ nguyên UI; account provisioning không có public sign-up.
- Tenant context middleware và permission policy.
- Tenant-scoped DB queries, RLS và audit log.
- Migration/backfill dữ liệu hiện tại.
- Tests chứng minh tenant A không truy cập tenant B.

**Gate:** 0 test cross-tenant leak; không route nghiệp vụ nào dùng `property` global mặc định để xác định tenant người dùng.

##### Phase 2 — Backend reliability (2–3 tuần)

**Deliverables:**
- Outbox + worker + idempotency + retry/DLQ.
- Webhook ACK nhanh và xử lý nền.
- Distributed rate limits.
- Cross-instance realtime (Redis/NATS), không dùng riêng EventEmitter trong process.
- Object storage và signed media URLs.
- Timeout/circuit breaker cho AI/channel providers.

**Gate:** test webhook trùng, worker restart, queue retry và multi-instance realtime.

##### Phase 3 — SaaS control plane & billing (2–3 tuần)

**Deliverables:**
- Platform admin tạo tenant và mời owner.
- Tenant settings, staff management, role management.
- Plans, entitlements, subscriptions, invoices, usage metering.
- Billing webhook verify/dedup/reconcile.
- Usage enforcement và grace period.

**Gate:** có thể onboarding tenant, thay gói, thu tiền thử nghiệm và xem được usage/cost.

##### Phase 4 — Pilot F&B (2–4 tuần)

**Deliverables:**
- Onboarding 3–5 doanh nghiệp thiết kế pilot.
- Kết nối kênh theo quy trình chính thức.
- AI knowledge base theo tenant, human handoff và safe actions.
- Runbooks cho support, reconnect kênh, webhook replay và dữ liệu.
- E2E test và load test cơ bản.

**Gate:** khách hàng hoàn thành onboarding không cần sửa DB thủ công; không lẫn dữ liệu; support xử lý được sự cố thường gặp.

##### Phase 5 — Extract true microservices & scale (sau pilot)

Thứ tự xem xét:

1. Channel webhooks/connectors — traffic và retry độc lập.
2. AI workers — giới hạn concurrency, model cost, timeout và scaling độc lập.
3. Notifications/background jobs — lịch chạy và retry riêng.
4. Identity/Tenant — ranh giới bảo mật quan trọng, có thể tách khi auth/session ổn định.
5. Inbox/Commerce — chỉ tách khi tải, ownership team hoặc release cadence cần thiết.
6. SaaS Billing — tách riêng khi cần payment workflows/reporting/compliance độc lập.

Mỗi lần tách phải có benchmark, ADR, contract test, migration plan, rollback và dashboard trước khi chuyển traffic.

#### 15. Tiêu chí nghiệm thu sản phẩm thương mại

##### Bảo mật và dữ liệu

- Tenant A không thể đọc/sửa/xóa dữ liệu tenant B ở API, SQL, media, SSE, queue, logs và AI retrieval.
- Owner không thể tự cấp quyền platform admin.
- Mọi thao tác nhạy cảm đều có audit trail.
- Có quy trình export/delete tenant và retention policy.
- Secrets không xuất hiện trong response/log/source control.

##### Độ tin cậy

- Webhook/event xử lý idempotent.
- Provider outage không làm mất webhook; có retry + DLQ + replay.
- Có backup và đã diễn tập restore.
- Có health/readiness, metrics, alert và incident runbook.
- Có staging/prod isolation và rollback được.

##### Thương mại

- Platform admin có thể tạo tenant và gán plan.
- Tenant owner có thể mời nhân viên và kết nối kênh.
- Usage hiển thị rõ và enforcement theo plan.
- Có billing lifecycle, invoice/payment history và xử lý quá hạn.
- Có terms of service, privacy notice, DPA, SLA/support policy và quy trình hoàn/hủy theo chính sách.

##### Trải nghiệm

- Login không có đăng ký công khai.
- Onboarding rõ ràng, có checklist trạng thái kết nối kênh.
- Responsive, accessibility cơ bản, empty/loading/error states đầy đủ.
- Tài liệu hướng dẫn cho owner và agent.

#### 16. Chỉ số cần đo

- Time-to-first-value: từ tạo tenant đến nhận tin nhắn đầu tiên.
- Channel connection success rate.
- Webhook processing latency và retry rate.
- AI containment / handoff rate, AI response latency, thumbs up/down.
- Conversations per tenant, monthly active locations/users.
- AI cost per tenant và gross margin per plan.
- Trial-to-paid conversion, churn, expansion revenue.
- Support ticket volume và time-to-resolution.

Chưa đặt cam kết uptime, giá bán hay SLA trước khi có dữ liệu pilot và chi phí vận hành thật.

#### 17. Những thứ cần chuẩn bị

##### Quyết định từ chủ dự án

- Chọn ICP đầu tiên: quán đơn lẻ, nhà hàng nhiều chi nhánh hay chuỗi.
- Chọn kênh bắt buộc có ở MVP: Messenger, Instagram, Zalo, website.
- Chọn phạm vi MVP: inbox + AI + order hay phải có booking/shipping ngay.
- Quyết định có cho khách tự đăng ký không: kế hoạch này mặc định **không có public sign-up**, onboarding do platform admin/sales thực hiện.
- Chọn gói/metric thử nghiệm và chính sách dùng AI.
- Xác nhận dữ liệu demo hiện tại được chuyển thành tenant pilot hay phải làm sạch hoàn toàn.

##### Tài khoản/hạ tầng

- GitHub organization/repository và branch protection.
- Domain chính, ví dụ `chatos.vn` (chỉ là gợi ý, cần kiểm tra khả dụng trước khi mua).
- Domain app/admin tách khỏi marketing site nếu cần.
- Managed Postgres, object storage, queue/cache, hosting trả phí.
- Secrets manager, monitoring/error tracking.
- Meta Developer App, quyền Instagram/Messenger, Zalo OA developer access và tài khoản thanh toán doanh nghiệp.
- Tài khoản email gửi lời mời, hóa đơn và cảnh báo.

##### Nhân sự tối thiểu

- Product owner/domain expert F&B.
- Backend engineer chịu trách nhiệm tenant/auth/data/events.
- Frontend engineer cho console/onboarding/admin.
- QA automation cho tenant isolation, integration và E2E.
- DevOps/Security (có thể part-time ở giai đoạn đầu).
- Tư vấn pháp lý/kế toán để rà hợp đồng, dữ liệu cá nhân, thuế và hóa đơn.

#### 18. Quyết định kiến trúc đề xuất

1. **Không viết lại toàn bộ dự án.** Giữ Fastify/TypeScript và 10 domain module hiện có; refactor bằng adapter, interface và migration có kiểm soát.
2. **Không tách 10 service ngay.** Hoàn thiện modular boundaries và tenant isolation; sau đó tách Channel, AI workers và Notifications trước vì có lý do tải/retry rõ.
3. **Không dùng một `STAFF_TOKEN` chung làm authorization.** Mọi request phải gắn user + tenant + permission; service-to-service có machine identity riêng.
4. **Tách SaaS Billing khỏi F&B Order Payment.** Khác mục đích, quyền, webhook và báo cáo.
5. **Không dùng hosting/database free cho dữ liệu khách hàng thật.** Chỉ dùng staging/preview; production cần backup, monitoring và plan hỗ trợ phù hợp.
6. **Không launch rộng khi chưa có tenant-isolation tests và quy trình restore.** Đây là hai điều kiện go/no-go.

---

#### Nguồn kỹ thuật và pháp lý để tham chiếu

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

### Nhật ký thay đổi

<!-- trước đây: docs/README.md -->

Mỗi ngày một mục, ngày mới nhất ở trên. Ghi: đã làm gì, kết quả, việc còn dở.

---

#### 22/12/2026

##### Bản đồ thế giới ở tab Giao hàng
- Tìm địa chỉ được mọi nước (vẫn ưu tiên quanh quán); dán toạ độ / link Google Maps ở nước nào cũng được.
- Hình bản đồ (Leaflet 1.9.4 + OpenStreetMap, miễn phí) kéo, phóng to được: chưa chọn thì thấy cả thế giới với ghim quán; chọn rồi thì ghim quán + khách.
- Xa hơn 50 km (sửa ở `SHIP_PRICE.maxKm`) hoặc nước khác: ghi "Ngoài vùng giao — cần kiểm tra lại với chủ quán", không tính tiền, không lên đơn giao được; AI cũng không báo phí.
- Codex làm phần giao diện bản đồ, Claude làm máy chủ, test và gộp.

##### Thả cảm xúc 2 chiều: quán ↔ khách trên mọi kênh
- Khung chat web: khách có nút ☺ cạnh mỗi tin để thả cảm xúc; thấy cảm xúc quán thả sau tối đa 2,5 giây.
- Messenger / Instagram / Zalo: quán thả thì tự gửi sang kênh của khách; khách thả thì webhook lưu lại và nhân viên thấy ngay.
- Bên nhân viên: góc bong bóng hiện cả cảm xúc của khách và của quán; danh sách chat hiện "Khách đã thả ❤️ vào một tin nhắn".
- Migration `0038_guest_reactions.sql` (cột `guest_reaction`, `reaction_at`). API mới `POST /api/v1/chat/messages/:id/reaction`.
- **Chủ quán cần bật:** trong ứng dụng Meta, mục Webhooks, tích `message_reactions` (cả Page và Instagram). Trong ứng dụng Zalo, mục Webhook, bật sự kiện "người dùng thả cảm xúc" (`user_reacted_message`). Chưa bật thì khách thả trên Messenger / Zalo nhân viên không thấy, nhưng chiều quán → khách vẫn chạy.
- Đã thử 2 trình duyệt (khách và nhân viên). 118/118 test qua (thêm 9 test).

##### Thả cảm xúc cho tin nhắn (như Messenger)
- Rê chuột vào tin, bấm ☺ để mở thanh 6 cảm xúc: ❤️ 😆 😮 😢 😠 👍. Cảm xúc hiện ở góc dưới bong bóng. Bấm lại đúng cảm xúc đó, hoặc bấm vào nó ở góc bong bóng, để bỏ.
- Mỗi tin một cảm xúc của quán. Lưu trên máy chủ (migration `0037_message_reactions.sql`, cột `svc_inbox.messages.reaction`), nên mọi máy nhân viên thấy ngay.
- API `PUT /api/v1/inbox/messages/:id/reaction`.
- Đã thử trên trình duyệt. 109/109 test qua (thêm 2 test).

##### Tab Giao hàng chạy riêng, không phụ thuộc đơn
- Tìm địa chỉ → hiện bảng địa chỉ · km · phí ship. Có đơn hay chưa đều dùng được, và không sửa vào đơn, nên hết lỗi "Không tìm thấy đơn" khi đơn trên panel đã cũ.
- Bỏ phần shipper (tên / SĐT shipper, Đặt shipper, chỉnh tiền ship, shipper thu của khách, chép cho shipper) theo ý chủ dự án.
- Lên đơn hay huỷ đơn không xoá địa chỉ đã chọn. Lên đơn vẫn dùng địa chỉ này nếu có (đơn giao tận nơi).
- Đã thử trên trình duyệt: tìm địa chỉ trước khi lên đơn, sau khi lên đơn, và đổi địa chỉ đều đúng. 107/107 test qua.

##### Mẫu trả lời nhanh về lại nút ⋯
- Bỏ khối "⚡ Mẫu trả lời nhanh" trong tab Khách. Mẫu trả lời chỉ còn ở nút ⋯ trên đầu panel, như trước 21/12.
- File CSS đổi tên thành `04-ds-mau-chi-tiet-ghi-chu-mon.css` (chỉ còn phần ghi chú).
- Đã chụp màn hình kiểm tra. 107/107 test qua.

##### Xoá code của bản khách sạn cũ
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

##### Sắp xếp lại dự án cho nhóm 5 người (backend / frontend)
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

##### Chia ChatOS thành micro-service, mỗi service một database riêng
- 10 service trong `src/svc/`: auth, shop, order, payment, shipping, booking, inbox, customer, channel, ai. Mỗi service tự giữ logic, API (`routes.ts`) và cổng `index.ts`; service khác chỉ được gọi qua cổng này.
- Database: mỗi service một schema riêng (`svc_order`, `svc_booking`…), migration 0036 chuyển bảng về đúng service. Bản khách sạn cũ giữ ở `public` (`src/legacy/`).
- Bỏ hết truy vấn chéo: ví dụ payment hỏi order và customer thay vì join bảng; danh sách chat lấy hội thoại ở inbox rồi hỏi theo lô đơn / đặt bàn / hồ sơ khách.
- Gateway (`src/server.ts` + `src/gateway/`) không đọc database, chỉ định tuyến và gộp dữ liệu.
- Test `tests/boundaries.test.ts` khoá ranh giới (service đọc bảng của service khác → test báo lỗi). Tài liệu: `docs/README.md`.
- Giai đoạn 2 (tách hẳn ra server / database riêng) đã có lộ trình trong tài liệu; chưa làm vì tốn thêm tiền máy chủ.

---

#### 21/12/2026

##### Tab Giao hàng chỉ còn ô tìm địa chỉ
- Theo chủ dự án: nhân viên tự tìm địa chỉ và đặt shipper. Đơn chưa có địa chỉ thì tab Giao hàng không nhắc "Đơn … chưa có địa chỉ giao" nữa.

##### AI tự học chữ viết tắt mới + tự tra đơn / bàn của khách
- Công cụ `learn_shorthand`: gặp chữ viết tắt / viết sai mới mà hiểu chắc (vd. "kb" = không biết, "zìa" = về), AI lưu vào bảng `ai_shorthand` (migration 0033); từ đó cả AI lẫn bộ trả lời dự phòng hiểu ngay. Chỉ lưu chữ có thật trong tin khách vừa gửi, 1 chữ, nghĩa ngắn.
- Công cụ `my_orders`: khách hỏi đơn / bàn của mình → tra trạng thái thật. Code tra sẵn và đưa cho AI; AI nói "đang làm / đang giao / đã nhận tiền" trái hệ thống thì `fixStatusClaims` thay bằng câu đúng.
- Thêm chữ lóng có sẵn: thui, nka, lém, mih, mag, kb, bik, hum, dzui….
- `/version` báo thêm AI đang dùng (gemini / none) và mã lỗi AI gần nhất, để tìm lỗi trên web thật.

##### Tập AI trả lời khách (thử thật ~60 tình huống với Gemini) + xưng anh/chị theo tên
- Xưng hô theo tên (ý chủ quán): tên rõ nam → "anh" (Tuấn, Hùng, có "Văn"), rõ nữ → "chị" (Lan, Hương, có "Thị"), tên dùng cho cả hai (Minh, Anh, Linh, Hà, Khánh…) → "anh/chị". Khách tự xưng ("a muốn…", "c lấy…") thì theo khách. Tên lấy từ hồ sơ / tin "tên + SĐT" / "tên X" / tên Zalo (`titleFor`, `selfTitle`, `nameNextToPhone`).
- Chỉ lên đơn / giữ bàn khi tin cuối của khách là lời đồng ý thật (`guestSaysYes`): trước đây khách chỉ gửi thêm tên sau khi AI đọc lại đơn là AI lên đơn luôn.
- Chặn SĐT sai (`validPhone`: 10 số bắt đầu 0, hoặc +84), chặn báo phí ship cho cả quận (`vagueAddress`).
- Giờ mơ hồ ("mai 7h") → AI hỏi sáng hay tối (`ambiguousHour`). Sửa lỗi đọc "7h còn" thành "7 giocon".
- Gemini quá tải (503) → hỏi lại sau 1,5 giây rồi hỏi mẫu dự phòng gemini-3.1-flash-lite (`geminiGenerate`, đổi bằng LLM_BACKUP_MODEL) trước khi dùng câu soạn sẵn (câu soạn sẵn không hiểu ngữ cảnh).
- Bài học thêm trong `docs/AI-HOC.md`: không khen vị / không gian quán, không bịa cách thanh toán / thời gian làm món, dị ứng nói rõ theo tên + mô tả món, hỏi đường thì gửi địa chỉ + link Google Maps, câu "hỏi lại quán" nhắc đúng điều khách hỏi.

##### AI học cách trả lời khách + đọc chữ viết tắt
- `docs/AI-HOC.md` thêm mục "Đọc tin khách viết tắt, không dấu, gõ sai" (bảng ko/dc/j/z/bn/mik/sđt/7h30/20k…, tên món không dấu, ví dụ) và "Mẫu trả lời khách" (gợi ý món, khách giục, khiếu nại, huỷ/đổi, xin giảm giá, chào tạm biệt). AI luôn trả lời có dấu, không bắt chước viết tắt.
- Bộ trả lời theo luật (khi chưa có khoá AI) và bộ dò khiếu nại cũng hiểu chữ viết tắt (`expandShort` trong `src/services/extract.ts`).
- Tin khách viết tắt / không dấu: AI thật nhận kèm bản đã giải nghĩa và danh sách món trong thực đơn khớp với tin (`menuMatches`), để không bảo "quán không có" món đang bán (thử thật: "cf sua da" trước đây bị trả lời là không có).

##### Trình duyệt luôn lấy bản giao diện mới
- Trang, `chatos.js`, `chatos.css`, `widget.js` gửi `cache-control: no-cache`: trước đây trình duyệt có thể giữ file cũ nên sửa xong trên web mà máy nhân viên vẫn chạy bản cũ.

##### Bản đồ chặn máy chủ Render → trình duyệt lấy giúp
- Photon và Nominatim chặn máy chủ Render nên trên web thật vẫn báo "Bản đồ đang bận". Giờ máy chủ báo lại link chưa lấy được, trình duyệt của nhân viên (mạng quán không bị chặn) lấy giúp rồi gửi lại (`withBrowserHelp`, POST `/maps/suggest` và `/maps/quote`).

##### Tìm vị trí giao hàng chính xác mà vẫn miễn phí
- Dán link Google Maps (kể cả link rút gọn maps.app.goo.gl khách gửi) hoặc toạ độ vào ô tìm → lấy đúng điểm ghim, km tính từ đó. Không cần khoá, không tốn tiền.
- Gõ số nhà mà bản đồ chưa có → ước lượng vị trí giữa 2 số đã biết gần nhất cùng dãy chẵn/lẻ (vd. 375 và 391 → 383).

##### Sửa lỗi "Bản đồ đang bận" trên web thật
- Photon (dịch vụ tìm địa chỉ miễn phí) hay chặn máy chủ dùng chung như Render. Giờ lỗi thì thử lại 1 lần rồi tìm bằng Nominatim (cũng OpenStreetMap); nhật ký Render ghi rõ dịch vụ nào lỗi, mã gì.

##### Bản đồ Google cho phần giao hàng
- Có `GOOGLE_MAPS_API_KEY` (bật Places API (New) + Routes API) thì ô tìm địa chỉ dùng Google: đúng số nhà như app Grab, km tính theo đường xe máy. Không có khoá hoặc khoá lỗi thì tự quay về OpenStreetMap.

##### Tìm địa chỉ giao hàng đúng hơn
- OpenStreetMap thiếu phần lớn số nhà ở VN và chưa biết tên quận cũ (gõ "142 Lê Lợi" ra "125 Lê Lợi", "25 Lê Thánh Tôn" ra "25 Lê Duẩn"). Giờ gõ số nhà + tên đường thì gợi ý đầu là đúng chữ đã gõ, km tính gần đúng theo con đường đó; gợi ý sai tên đường bị bỏ (`suggestPlaces` trong `src/services/maps.ts`).

##### Nút "🤖 AI trả lời tiếp"
- Nhân viên nhắn khách thì AI tạm dừng 10 phút, chat chuyển hẳn cho nhân viên thì AI dừng tới khi được gọi lại. Nút ở đầu khung chat (chỉ hiện lúc AI đang dừng) cho AI trả lời tiếp ngay; khách đang chờ thì AI trả lời luôn tin cuối (`replyAsAi`, cột `ai_resumed_at`).

##### Web không ngủ trên Render miễn phí
- Web tự gọi địa chỉ công khai của mình 10 phút một lần (`src/server.ts`), nên khách không phải chờ web thức dậy. Tắt bằng `KEEP_AWAKE=0`.

##### AI làm nhân viên booking F&B
- Thi thử bằng Gemini thật, sửa các lỗi lộ ra: tạo đơn trùng khi khách nói "chốt" (so món theo thực đơn), đặt bàn kèm món mà món không được lưu (`book_table` nhận `items`, tạo đơn ăn tại quán), giữ bàn / lên đơn khi khách chưa xác nhận (`guestConfirmed`), đoán giới tính theo tên.
- Hết bàn, ngoài giờ, món không có: AI nhận được lý do để mời khách chọn lại. Đơn AI lên xong thì gắn cờ nhắc nhân viên gửi QR.

##### AI vui vẻ, luôn trả lời khách
- Theo chủ dự án (thay cho quy tắc "không biết → im lặng"): AI đáp mọi tin nhắn bằng giọng vui vẻ. Chuyện ngoài lề thì tự đáp ngắn; câu về quán mà chưa có dữ liệu thì nói sẽ hỏi lại quán và gắn cờ "Cần nhân viên". Khách khiếu nại, dị ứng thì nhẹ nhàng, không đùa. Vẫn không bịa, không giảm giá.

##### ✦ Tích hợp chọn sẵn món vào giỏ
- Theo chủ dự án (thay cho quy tắc "lên món làm tay"): bấm ✦ Tích hợp, AI đọc chat và điền giỏ ở tab Món. Không ghi đè món nhân viên đã chọn, không chọn lại món đã lên đơn. Lên đơn, gửi QR, địa chỉ giao và shipper vẫn do nhân viên làm.

##### Bill QR chỉ tính tiền món, tiền ship riêng (đã đổi ngày 01/01/2027: tổng bill = tiền món + phí ship, `0053_total_with_ship.sql`)
- Theo chủ dự án: QR và tổng thanh toán chỉ gồm tiền món, không địa chỉ, không phí ship. Tiền ship shipper thu riêng (đơn đã trả tiền món thì shipper chỉ thu ship).
- Đơn đã thanh toán vẫn tìm / đổi được địa chỉ giao để đặt shipper. Bỏ hẳn nút "✓ Khách đã nhận món". Đơn cũ chưa gửi QR được tính lại (`0031_total_food_only.sql`).

##### AI không tự lên đơn giao tận nơi
- Theo chủ dự án: khách chốt đơn giao thì AI gắn cờ "Cần nhân viên" kèm món, địa chỉ, tên, SĐT và báo khách chờ xác nhận. Nhân viên tự lên đơn. Đơn mang về AI vẫn lên được; khách hỏi phí ship AI vẫn trả lời.

##### Chạy miễn phí trên Render + Supabase
- Thêm `render.yaml`. Khi dùng Postgres, ảnh / tệp / tin thoại nằm trong DB (migration `0030_files_in_db.sql`), nên web ngủ không mất. Chạy trên máy vẫn lưu trong `.data`.
- Sửa các chỗ không chạy được với Supabase: quyền `auth.*`, số thứ tự tin trả về dạng chữ, mã hoá đường truyền, web sập khi DB ngắt kết nối. Bật RLS cho mọi bảng.
- Đã thử qua giao thức Postgres với quyền giới hạn như Supabase. Chưa thử trên Supabase và Render thật.

##### Chuẩn bị đưa web lên mạng
- Thêm `npm start`: luôn chạy bản chính thức, từ chối mã `demo-staff`. Hướng dẫn: `docs/README.md`.
- Sửa lỗi thực đơn trống ngay sau lần đăng nhập đầu tiên.
- Giới hạn gửi tin của khách: 30 tin/phút mỗi khách, 120 tin/phút mỗi IP.
- Cập nhật thư viện có lỗ hổng (`@fastify/static` 11, `cross-spawn`). Icon tab dùng biểu tượng mới.

##### Sửa câu trả lời mẫu
- Bấm câu mẫu giờ đưa nội dung vào ô soạn tin, con trỏ nằm sẵn để sửa rồi tự gửi. Trước đó bấm không có gì xảy ra vì panel có hàm trùng tên với ô soạn tin.
- Đã thử trên Chrome cỡ máy tính và điện thoại; 85/85 test qua.
- File: `public/chatos.js`.

---

#### 20/12/2026

##### Tóm tắt hôm nay
| Việc | Trạng thái |
|---|---|
| Lưu toàn bộ code web ChatOS (44 file) và theme Claude / Codex (27 file) | ✅ Commit `8025020`, `86a956e` |
| Panel trời sáng cho Codex, trời đêm cho Claude trong Orca | ✅ Đã cài, đã commit |
| Dọn tài liệu: prompt theme vào `tools/orca-theme/claude/` và `tools/orca-theme/codex/`, sửa lại link | ✅ Đã commit |
| Bong bóng tin nhân viên màu xanh trời nhạt | ✅ Commit `ccff35e` |
| Menu ⋯ của tin nhắn: thu hồi, sửa, xoá phía bạn | ✅ Commit `ccff35e` |
| Khách gửi tin liên tục, bỏ giới hạn 4 giây | ✅ Commit `ccff35e` |

Tất cả nằm trên nhánh `chatos-cap-nhat-12-2026`, đã đẩy lên GitHub; chưa gộp vào `main`.

Kiểm tra: tsc qua, **85/85 test qua**, thử thật trên trình duyệt. Việc còn mở: `docs/README.md`.

##### Logo mới trên thanh đầu trang
- Góc trái: logo "ChatOS by Yours Hearth" thay logo cũ in sai chữ "ChatOST". Góc phải: logo Yours Hearth. Cả hai nền trong suốt; màn hình nhỏ chỉ hiện biểu tượng.
- Nhãn "Trợ lý AI · Trực tuyến" có nền xanh đậm cho dễ đọc; dời mây khỏi chữ.
- Còn lại: icon trên tab trình duyệt vẫn là `chatos-logo.png` cũ.
- File: `index.html`, `public/brand/chatos-your-hearths.png`, `public/brand/your-hearths.png`.

##### Voice, đính tệp và nút Tích hợp màu cam
- Icon nét mảnh mới cho đính tệp và voice. Khi ghi âm có thanh riêng: huỷ, đồng hồ, sóng âm theo micro thật, gửi. Tin thoại có trình phát mới, tua được.
- Sửa lỗi: tệp chọn cho khách này không còn gửi nhầm sang khách khác (mỗi hội thoại một khay); Enter hai lần không gửi trùng; gửi voice lỗi thì giữ bản ghi để gửi lại; micro không bị bật mãi khi bấm hai lần; tin mới tới không ngắt tin thoại đang nghe.
- Nút **✦ Tích hợp** và tab ChatOS trên điện thoại chuyển sang màu cam.
- Kiểm tra: 85/85 test, 31 tình huống trên Chrome với micro giả. Chưa thử micro thật, Safari/iPhone, Messenger/Zalo thật. Khung chat của khách trên web vẫn dùng trình phát cũ.
- File: `public/chatos.js`, `public/chatos.css`. Nhánh `voice-dinh-tep-dat-ban`.

##### Làm lại phần Đặt bàn
- Tab Đặt bàn: form màu cam vàng; giữ bàn xong hiện **phiếu "Đặt bàn thành công"** kiểu vé. Khách chat web cũng thấy phiếu khi AI giữ bàn; nhân viên tự giữ bàn thì không tự nhắn cho khách.
- Đầu khung chat không còn dòng đặt bàn; nhãn giờ đặt trong danh sách chat vẫn giữ.
- Nút **Khách đã đến** / **Khách huỷ** (có hỏi lại) ghi chú vào đoạn chat, chỉ nhân viên thấy: xanh khi đến, đỏ khi huỷ.
- File: `public/chatos.js`, `public/chatos.css`, `src/widget.ts`, `public/widget.js`, `src/services/fnb.ts`, `tests/fnb.test.ts`. Nhánh `voice-dinh-tep-dat-ban`.

##### Khách gửi tin liên tục, bỏ giới hạn 4 giây
- Bỏ giới hạn 4 giây ở cả máy chủ (xoá `src/services/send-cooldown.ts`) và khung chat khách. Nút gửi không bị khoá lúc chờ AI; tin hiện ngay, rồi gửi lần lượt theo đúng thứ tự. Một tin lỗi mạng không làm kẹt tin sau.
- Sửa thêm: tin nhân viên gửi sát lúc AI trả lời có thể không hiện bên khách (đã tái hiện được, giờ hiện đủ). Dấu "đang trả lời…" luôn nằm cuối đoạn chat.
- Không đổi: nhân viên vừa nhắn thì AI nghỉ 10 phút, trừ chat đã gửi QR thanh toán.
- Rủi ro: khung chat web không còn lớp chống gửi dồn dập (L11 trong `docs/README.md`).
- File: `src/routes/api.ts`, `src/widget.ts`, `public/widget.js`, `tests/routes.test.ts`. Đã commit `ccff35e`.

##### Bong bóng tin nhân viên màu xanh trời nhạt
- Nền `#cdeaff` (chuyển màu `#d6eeff` → `#b3defd`), viền `#8ecbf5`, chữ `#0b2f57`. Tin gửi lỗi vẫn nền đỏ nhạt để dễ nhận ra.
- File: `public/chatos.css`. Đã commit `ccff35e`.

##### Menu ⋯ cho từng tin nhắn
- Rê chuột vào bong bóng chat → ⋯ → **Thu hồi tin nhắn**, **Chỉnh sửa tin nhắn**, **Xoá phía bạn**. Tin của khách chỉ có "Xoá phía bạn".
- Thu hồi: xoá hẳn nội dung, hai bên thấy "Tin nhắn đã được thu hồi", AI không đọc tin đó nữa. Sửa: hai bên thấy "Đã chỉnh sửa". Xoá phía bạn: chỉ ẩn bên nhân viên, khách vẫn thấy.
- Câu AI đã học từ tin nhắn cũng đổi theo khi sửa và bị xoá khi thu hồi (chỉ với câu học từ hôm nay trở đi).
- Giới hạn: tin đã gửi qua Messenger / Instagram / Zalo / Telegram thật thì không thu hồi hoặc sửa được từ ChatOS; hai mục đó bị khoá và ghi lý do. Không sửa được tin có ảnh hoặc tệp.
- File: `src/services/message-actions.ts`, `supabase/migrations/0029_message_actions.sql`, `src/routes/inbox.ts`, `src/routes/api.ts`, `src/widget.ts`, `public/chatos.js`, `public/chatos.css`. Test: `tests/message-actions.test.ts`. Đã commit `ccff35e`.

##### Panel trời sáng cho Codex, trời đêm cho Claude (plugin Orca, không thuộc code web)
- Plugin "Claude & Codex Sky" có hai panel ở thanh bên phải của Orca, cài ở `C:\Users\PC\.orca\codex-sky`.
- **Codex:** trời sáng, mặt trời, mây bay tách rời, nhân vật đám mây tím `>_`. Làm xong thì tỏa nắng, hoa rơi, dòng "Chúc mừng bạn đã hoàn thành!", không pháo hoa.
- **Claude:** trời đêm; làm xong thì có pháo hoa, trăng, mây và sao giữ nguyên.
- Sửa lỗi panel kẹt ở "đang làm" khi phiên còn lệnh chạy nền (vd. `npm run dev`): giờ theo trạng thái riêng của agent.
- Chuyển plugin từ nạp kiểu dev sang **cài chính thức** để dùng lâu dài; quyền giữ nguyên (chỉ đọc workspace và trạng thái agent). Chưa thử tắt mở lại hoặc cập nhật Orca.
- Đã thử với Codex và Claude thật từ lúc làm tới lúc xong. Chưa thử lúc bấm dừng và lúc agent chờ trả lời.
- Prompt, ảnh, cách cài lại, bảng chỉnh nhanh: `tools/orca-theme/codex/PROMPT-THEME-CODEX.md`. Đã commit `86a956e`.

---

#### 19/12/2026

##### Theme Claude chuyển động trong Orca (mod `sky-garden`, không thuộc code web)
- **Lúc Claude làm:** trời đêm full bề ngang, hiện thẳng, sắc nét giống ảnh mẫu: trăng, mây ô vuông, sao, cây. Làm xong thì tan thành sao (1,2 giây).
- **Làm xong:** cụm gọn ở giữa (64 cột, 8 dòng): nhân vật cam nhún nhảy, pháo bông hai màu, 16 bông hoa, dòng chúc mừng cầu vồng. Gửi tin mới thì tan biến.
- Bản to full bề ngang gây khó chịu nên đã thu gọn. Vẽ bằng Raster + blit cho nhẹ. 12/12 test qua.
- Cài ở `C:\Users\PC\.claude\skills\sky-garden`; bản lưu code trong dự án: `tools/orca-theme/claude/sky-garden/`; các bản cũ ở `C:\Users\PC\.claude\backups\`.
- Prompt, ảnh, bảng chỉnh nhanh: `tools/orca-theme/claude/PROMPT-THEME-CLAUDE.md`. Bảng màu web: `docs/README.md`.
- Web có thử full bề ngang do hiểu nhầm, đã hoàn tác hết.
- **Codex:** plugin Orca "Claude & Codex Sky", hai panel bên phải (trời đêm cho Claude, trời sáng cho Codex), cài ở `C:\Users\PC\.orca\codex-sky`, bản lưu `tools/orca-theme/codex/`.
- Còn lại: chủ quán xem thử trong Orca thật (gõ `/reload-plugins`).

##### Đổi tên dự án HostIA → OSTAI
- Thư mục `C:\Users\PC\Downloads\HostIA` → `C:\Users\PC\Downloads\OSTAI`. Chữ hiển thị đổi trong README, CLAUDE.md, NHAT-KY, chú thích index.html / chatos.js, dòng log server.
- Giữ nguyên tên kỹ thuật (không vỡ DB / widget đã nhúng): header `x-hostia-key`, bảng `hostia_migrations`, slug `hostia-demo-homestay`, khoá localStorage `hostia_*`, chỗ đánh dấu `__HOSTIA_WIDGET_KEY__`, tên global `HostIAWidget`, migration cũ.

##### Đổi sang bảng màu trời xanh – địa cầu – lá xanh
- Thanh trên + đầu panel: xanh coban `#1a4fae` chuyển sang xanh trời `#3d93db` (có vệt sáng); nền xanh trời nhạt `#eaf5fd` + mây trắng; nút chính / Gửi / bộ lọc đang chọn: **lá xanh** `#3ba33a` chữ trắng; liên kết / tên khách / tin AI: xanh coban `#1e6fd0`; tin nhân viên: xanh lá nhạt.
- Kiểm tra: tsc qua, chụp màn hình thật. *Chưa commit.*

##### Đổi tên ChatOST → ChatOS
- Đổi toàn bộ chữ hiển thị, mã nguồn, test, tài liệu (README, CLAUDE.md, docs/). Đổi tên file: `public/chatos.js`, `public/chatos.css`, `public/brand/chatos-logo.png` (đường dẫn `/chatos.js`, `/chatos.css`). Khoá localStorage đổi thành `chatos.*` (mã nhân viên / giỏ đã lưu ở trình duyệt cũ không dùng lại).
- Migration cũ giữ nguyên (lịch sử); thêm `0028_rename_chatos.sql` đổi tên quán mẫu thành "ChatOS Bistro" trong DB.
- Còn lại: **ảnh logo** `chatos-logo.png` vẫn in chữ "ChatOST" trong hình — cần file logo mới.
- Kiểm tra: tsc qua, chụp màn hình thật. *Chưa commit.*

##### AI không biết → im lặng + cờ "Cần nhân viên"; nhân viên trả lời → AI tự học
- AI (Gemini hoặc dự phòng) không trả lời được câu khách: **không nhắn gì cho khách** (bỏ câu "em đã báo nhân viên…"), chỉ gắn cờ 🔔 "AI chưa trả lời được: <câu khách>". Danh sách chat có bộ lọc mới **🔔 Cần nhân viên**.
- Nhân viên **tự gõ** trả lời trong chat đang có cờ đó → lưu cặp (câu khách, câu nhân viên) vào `kb_chunks` (`learnFromStaff` trong `src/channels/pipeline.ts`, gọi ở route gửi tin của nhân viên). Lần sau khách hỏi tương tự, AI trả lời theo đúng thông tin và cách nhân viên đã trả lời. Tin tự động (QR, "đã thanh toán") và chat không có cờ thì không học.
- Giữ nguyên: khách đòi gặp nhân viên / khiếu nại vẫn được AI đáp "đã báo nhân viên" và chuyển người.
- Thử thật (Gemini): "Quán có chỗ cho thú cưng…" → AI im lặng, có cờ; nhân viên trả lời; khách khác hỏi "Cho chó vào quán được không em?" → AI trả lời đúng câu nhân viên.

##### Đổi sang bảng màu trời – biển
- Thanh trên: xanh đại dương `#0b3768` chuyển sang `#1c63a6` có vệt sáng; nền xanh trời nhạt `#eef6fc` + mây trắng; nút chính / Gửi / bộ lọc: xanh trời sáng `#3fa9f5` chữ trắng; liên kết / tin AI: xanh biển `#1f6fb8`; tin nhân viên: xanh cỏ nhạt; avatar xen xanh biển / xanh cỏ.
- Kiểm tra: tsc qua, chụp màn hình thật. *Chưa commit.*

##### Đổi sang bảng màu "rừng nắng sớm" + thêm chi tiết cho đỡ đơn điệu
- Thay bảng kem/rêu bằng màu lấy từ ảnh rừng: xanh rừng sâu `#12352c`, xanh ngọc lục `#2e7d4f`, nắng chanh `#c6e05a`, sương bạc hà `#eef5ec`, chữ `#16302a`.
- Chi tiết: thanh trên cùng và đầu panel có gradient + tia nắng chéo; nền trang có quầng sáng; cột danh sách có quầng nắng góc trái; nút Gửi / nút chính / bộ lọc là gradient chanh có bóng; tin AI có vệt xanh bên trái; dòng chat đang chọn có vạch nắng chanh; avatar logo gradient. Widget khách: đầu khung và nút mở cũng gradient.
- Kiểm tra: tsc qua, chụp màn hình thật. *Chưa commit.*

##### Đổi màu toàn trang theo bảng màu sáng (kem · xanh rêu · xanh chanh · tím lavender)
- Thanh trên cùng + đầu panel: xanh rêu đậm `#34401a`; nền kem `#f6f0e2`, thẻ `#fffdf8`, viền `#e3d9c1`; nút chính / Gửi / bộ lọc đang chọn: xanh chanh `#c3d14b` (chữ `#2b3010`); liên kết / nút phụ: xanh rêu `#5e7a1e`; tin AI: lavender `#f0eafb` chữ tím khói `#3a2d5e`; chữ: than tím `#2b2733`. Màu cảnh báo / lỗi / thành công và màu từng kênh (Messenger, Zalo…) giữ nguyên.
- File: `public/chatos.css`, `index.html`, `src/widget.ts`, `public/widget.js`, màu avatar trong `public/chatos.js`. Kiểm tra: tsc qua, test routes + integration qua, chụp màn hình thật. *Chưa commit.*

##### Dạy AI tách tên + SĐT khách gõ liền một dòng
- `docs/AI-HOC.md` có mục mới **"Đọc tên và số điện thoại khách"** (5 ví dụ: "thái đăng 0932915390", số trước tên, có dấu gạch, có dấu chấm, xuống dòng). Tích hợp (Gemini) đọc mục này mỗi lần chạy (`aiSection` trong `src/services/agent.ts`); chủ quán thêm ví dụ vào đó là AI học theo. Tên AI trả về được viết hoa ("thái đăng" → "Thái Đăng").
- Bộ đọc theo luật (khi Gemini bận / lỗi, `src/services/extract.ts`): sửa 2 lỗi — số đứng trước tên không lấy được tên; "Lê Thái Đăng - 0932…" dính dấu gạch.
- Kiểm tra: tsc qua; test mới trong `tests/extract.test.ts`, `tests/ai-hoc.test.ts`; các file test đều qua khi chạy riêng (chạy chung bị quá giờ vì máy chỉ còn ~2,6 GB RAM trống). Thử thật với Gemini: quán xin tên + SĐT → "0932915390 thái đăng" và "thái đăng 0932915390" đều ra Thái Đăng · +84932915390. *Chưa commit.*

##### Lên món + shipper làm tay, không liên quan AI
- Theo chủ dự án: ✦ Tích hợp **chỉ điền Thông tin khách** (tên, SĐT, quốc gia, địa chỉ khách đưa) + tóm tắt. Bỏ hẳn việc AI đọc món để điền sẵn giỏ (`orderDraftFromChat` trong `src/channels/pipeline.ts`, `draft_order` của `/analyze`, phần điền giỏ trong `public/chatos.js`).
- Kiểm tra: tsc qua, **77/77 test qua** (gộp 2 test giỏ món thành 1 test "không điền giỏ, không tạo đơn"). Thử thật: Hoàng Yến → địa chỉ 25 Lê Thánh Tôn; Đức Anh → Trần Đức Anh, +84903456789; không còn giỏ điền sẵn. *Chưa commit.*

##### Địa chỉ khách đưa → Thông tin khách; shipper làm tay
- Theo chủ dự án: địa chỉ AI hỏi khách là để dán vào **Thông tin khách**, không liên quan đặt shipper. Bấm ✦ Tích hợp: ô Địa chỉ lấy địa chỉ khách đưa (địa chỉ giao khách trả lời, không có thì nơi ở); **không tự điền tab Giao hàng** (không tìm bản đồ, không tính km/phí) — chỉ báo "khách muốn giao tận nơi — đặt shipper ở tab Giao hàng" (`src/channels/pipeline.ts`, `public/chatos.js`).
- Kiểm tra: tsc qua, **78/78 test qua** (sửa 2 test trong `tests/extract.test.ts`). Thử thật với chat Hoàng Yến (Gemini): Địa chỉ = "25 Lê Thánh Tôn, Bến Nghé, Q1", giỏ 2 phở + 1 trà đào, tab Giao hàng để trống. *Chưa commit.*

##### Đã có khoá Gemini
- Điền `GEMINI_API_KEY` vào `.env`, khởi động lại server. Thử 5 câu: báo giá, giờ mở cửa, từ chối giảm giá, địa chỉ, nhận món rồi hỏi mang về hay giao — đều đúng và ngắn (0,6–2,7 giây).

##### Cập nhật `docs/README.md` (AI đã học gì)
- Viết lại theo dữ liệu đang chạy: 9 quy tắc + 5 ví dụ (từ `AI-HOC.md`), 7 công cụ, 10 món, 7 bàn, phí ship theo km, 0 câu chủ quán dạy, AI dự phòng. Ghi rõ `.env` chưa có khoá AI nên đang chạy AI dự phòng.

##### File kiến thức cho AI: `docs/AI-HOC.md`
- Chuyển nguyên phần Dịch vụ + Quy tắc của lời dặn AI từ `src/services/agent.ts` sang `docs/AI-HOC.md`; thêm 3 mục trống cho chủ quán tự ghi: Quy tắc thêm, Thông tin thêm về quán, Câu hỏi thường gặp. AI đọc lại file mỗi lần trả lời (sửa là có hiệu lực ngay); chú thích `<!-- -->` và mục trống không gửi cho AI.
- Tên/địa chỉ/giờ mở cửa/phí ship và thực đơn vẫn ở DB (panel dùng chung), câu chủ nhà trả lời vẫn ở `kb_chunks`.
- Kiểm tra: tsc qua, **78/78 test qua** (thêm `tests/ai-hoc.test.ts`). `.env` chưa có khoá AI nên chưa thử được với AI thật — đang chạy bộ trả lời theo luật (không đọc file này). *Chưa commit.*

##### Dọn project
- Xoá file không dùng: `src/services/availability.ts`, `src/services/reservations.ts` (code khách sạn cũ, không chỗ nào gọi), `public/brand/chatos-logo.svg`, `debug.log`.
- Xoá theo chủ dự án chốt: 4 bản sao lưu DB (gồm dữ liệu thật đã cứu từ 4/12), `.data/media`, `.data/private`, `.data/payment-cards` (~155MB). `.data/` chỉ còn `pglite`.
- Gom `NHAT-KY.md`, `VIEC-CAN-LAM.md`, `KIEN-THUC-AI.md` vào `docs/`.
- Kiểm tra: tsc qua, **77/77 test qua**, web vẫn chạy. *Chưa commit.*

##### F5 = làm lại demo (chỉ bản chạy thử)
- Mỗi lần tải lại / mở lại trang: xoá hết chat (kèm tin nhắn, thông tin khách, tóm tắt…) và đơn / đặt bàn lên từ chat, tạo lại 5 chat mẫu; xoá giỏ món lưu trên máy và cuộc chat của khung "Trợ lý AI" (API `POST /api/v1/inbox/dev/reset` trong `src/server.ts`, gọi từ `public/chatos.js`). Bản production không có.
- Kiểm tra: tsc qua, **77/77 test qua** (`--no-file-parallelism`), thêm test reset trong `tests/channels.test.ts`. Thử thật: 9 chat → F5 → còn 5 chat mẫu, khung trợ lý AI chỉ còn lời chào. *Chưa commit.*

##### Tách địa chỉ khách khỏi giao hàng + thẻ giao hàng mới (tab 🛵 Giao hàng)
- **Địa chỉ trong Thông tin khách không còn liên quan tới giao hàng:** chọn địa chỉ giao không tự điền vào Thông tin khách nữa; tab Giao hàng / tab Món / Lên đơn không lấy địa chỉ khách làm địa chỉ giao; bill QR chỉ in địa chỉ giao của đơn (`src/services/fnb.ts`). Chọn "Giao tận nơi" mà chưa chọn địa chỉ giao → bấm Lên đơn sẽ chuyển sang tab Giao hàng và nhắc chọn.
- **Thẻ giao hàng 3 bước** (thay bảng cũ): 📍 Giao tới → 🛣️ Quãng đường từ quán (km · phút) → 🛵 Phí ship, nối bằng đường chấm; chưa chọn địa chỉ thì thẻ hiện mờ. Vẫn dùng OpenStreetMap (chủ quán chọn giữ, không dùng Google).
- Kiểm tra: tsc qua, **68/68 test qua** (cần `--hookTimeout 120000` vì PGlite khởi tạo chậm khi chạy song song). Chụp thật trên server DB tạm: tìm "Bitexco" → 2,5 km · ~4 phút → 19.000đ, ô địa chỉ khách vẫn trống. *Chưa commit.*
- Sau đó: **thẻ giao hàng chỉ hiện khi đã chọn địa chỉ giao**, chưa chọn thì ẩn (chỉ còn ô tìm).

##### "✦ Tích hợp" đọc đúng thông tin khách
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

#### 16/12/2026

##### Dọn dẹp
- Xoá `.data/pglite-demo-20261215` (DB thử đã hỏng) và `.data/pglite-hong-20261215` (bản hỏng gốc). Còn lại: `pglite` (DB chính) và `pglite-saoluu-20261215` (sao lưu đã kiểm tra mở được: 15 hội thoại, 165 tin nhắn).

##### Luồng lên món mới (khung "🍜 Đặt món ăn")
- **1. Lên món:** hiện cả thực đơn theo nhóm (Món chính, Món nhẹ, Đồ uống…), mỗi món có **＋ / −** để chọn số lượng. ✦ Tích hợp vẫn điền sẵn số lượng từ đoạn chat.
- **Lên đơn & tạo QR:** tạo đơn và **hiện sẵn mã QR** (số tiền, nội dung chuyển khoản, tài khoản quán) ngay trong panel — chưa gửi khách.
- **2. Thanh toán:** nút **📤 Gửi khách** (gửi QR vào chat) và **✓ Đã nhận tiền** (hỏi xác nhận trước).
- Bấm **Đã nhận tiền** → đơn chuyển "đã thanh toán" và **tự nhắn khách**: "Dạ quán đã nhận được thanh toán … cho đơn …. Đơn của anh/chị đã được lên thành công ạ!" + "ghé quán lấy món" (mang về) hoặc "quán sẽ giao tới …" (giao tận nơi). Chỉ nhắn lần đầu, bấm lại không nhắn trùng.

##### Bill QR thanh toán (mẫu Giáng Sinh)
- **Tài khoản nhận tiền** đổi sang **MB Bank · STK 525662611 · LÊ THÁI ĐĂNG** (migration `0024_shop_bank_mb.sql`, đã áp dụng vào DB thật).
- Lên đơn xong, panel hiện **ảnh bill** theo mẫu: thẻ VietQR (MB), người nhận, **người chuyển = tên khách lấy từ Thông tin khách** (AI/nhân viên sửa tên → bill vẽ lại), tổng bill đồ ăn (kèm danh sách món), tiền shipper, địa chỉ giao, tổng thanh toán, nội dung chuyển khoản.
- **Nội dung CK = TÊN KHÁCH + MÃ ĐƠN** (vd. `NGUYEN MINH ANH DONDNMFM8`), tối đa 25 ký tự theo VietQR — tên dài thì cắt bớt tên, luôn giữ đủ mã đơn.
- **Backend tự kiểm tra** trước khi gửi: có tên khách, tổng món khớp, tiền ship > 0 và có địa chỉ (đơn giao), tổng = món + ship. Hiện ✓/⚠ trên panel; còn ⚠ thì hỏi lại trước khi gửi.
- **📤 Gửi khách** → gửi đúng ảnh bill đang xem vào chat, caption: "Dạ em gửi anh/chị mã QR kèm theo bill ở bên dưới, anh/chị xem xét rồi thanh toán giúp em ạ." → đơn chuyển "Đã gửi QR". Route mới `POST /api/v1/inbox/orders/:id/send-bill`.

##### Bill giống hệt mẫu + tin nhắn nhận tiền mới (cập nhật sáng 16/12)
- Bill giờ dùng **nguyên ảnh mẫu Giáng Sinh** chủ quán gửi (`public/brand/bill-christmas.png`, 864×1152: ông già Noel, người tuyết, cây thông, thẻ VietQR·MB…). Panel chỉ thay phần theo từng đơn: **mã QR, tên khách, tổng bill đồ ăn (kèm món), tiền shipper, địa chỉ giao, tổng thanh toán, nội dung CK** — chữ cũ được che bằng nền lấy từ chính ảnh mẫu nên không thấy vết. Toạ độ nằm trong `BILL_BOX` (`public/chatos.js`) nếu sau này đổi mẫu khác cùng bố cục.
- Bấm **Đã nhận tiền** → khách nhận: "Dạ em đã nhận được khoản thanh toán của mình rồi nha." *(xuống dòng)* "Hiện chúng em đã lên món cho mình nha, anh/chị vui lòng đợi để gửi món đến mình ạ."

##### Huỷ đơn & giữ thông tin panel
- **Huỷ đơn** → khung "Đặt món ăn" và "Đặt shipper" trở về như lúc chưa điền (giỏ trống, "Mang về"). Tải lại trang hay huỷ từ máy khác cũng vậy — đơn đã huỷ không hiện lại trên panel (dòng tóm tắt đầu chat vẫn ghi "Đã huỷ" làm lịch sử).
- **Panel luôn giữ thông tin khi thoát / tải lại web:** những gì nhân viên tự gõ (tên, SĐT, địa chỉ, quốc gia, ghi chú) giờ hiện lại cả ở chat chưa bấm Tích hợp (trước đây bị ẩn); phần AI điền vẫn chỉ hiện sau "✦ Tích hợp". Giỏ món đang chọn + hình thức nhận được lưu trên máy theo từng chat.
- Đã kiểm tra bằng giao diện thật: gõ tên + chọn món → tải lại vẫn còn; lên đơn → huỷ → khung trống, tải lại vẫn trống.

##### Bản đồ giao hàng (Google Maps) trong "Đặt shipper giao hàng"
- **Điểm bắt đầu = địa chỉ quán**, đổi thành **212B/2B Nguyễn Trãi, Cầu Ông Lãnh, Hồ Chí Minh 700000, Việt Nam** (migration `0025_shop_address_hcm.sql` + `seed.sql`; AI cũng trả lời khách địa chỉ này).
- **Thanh tìm kiếm điểm đến** → gợi ý địa chỉ (Google Places, chỉ VN, ưu tiên quanh TP.HCM) → chọn → hiện **địa chỉ đến, số km, số phút (xe máy, Google Routes), tiền ship**, cập nhật luôn địa chỉ + tiền ship vào đơn; **bản đồ đường đi** (Maps Embed) hiện trong panel. Đơn đã thanh toán thì khoá, không đổi.
- **Tiền ship kiểu GrabExpress Siêu Tốc**: 16.000đ cho 2 km đầu + 5.000đ/km, làm tròn lên 1.000đ (`SHIP_PRICE` trong `src/services/maps.ts`). Nguồn là các trang tổng hợp, chưa có bảng giá chính thức 2026 → cần kiểm lại trên app Grab.
- ⚠️ **Cần khoá Google:** thêm `GOOGLE_MAPS_API_KEY` vào `.env` (bật Places API (New), Routes API, Maps Embed API). Chưa có khoá thì panel báo rõ, phần còn lại vẫn chạy.
- Test: `tests/maps.test.ts` (giả lập Google, không gọi thật) — **67/67 test qua**. Giao diện chụp thật cả 2 trạng thái (chưa có khoá / có khoá với dữ liệu giả lập).

##### Bản đồ giao hàng — chỉnh theo yêu cầu (bỏ "Từ quán", bảng nhỏ, chạy ngay không cần khoá)
- Ẩn dòng "Từ quán". **Thanh tìm địa chỉ giao hàng luôn hiện**: chưa có `GOOGLE_MAPS_API_KEY` thì dùng bản đồ miễn phí **OpenStreetMap** (Photon tìm địa chỉ, chỉ VN; OSRM tính km theo đường đi, xuất phát từ hẻm 212B Nguyễn Trãi); có khoá thì tự chuyển sang Google (kèm bản đồ đường đi).
- Chọn gợi ý → **bảng nhỏ: Địa chỉ giao · Quãng đường (km, ~phút) · Tiền ship**; cập nhật địa chỉ + tiền ship + km vào đơn. Ô "Chỉnh tiền ship (nếu cần)" vẫn sửa tay được.
- **Số km lưu trong đơn** (migration `0026_order_delivery_km.sql`) → tải lại vẫn còn; đổi địa chỉ tay không kèm km thì km cũ bị xoá cho khỏi sai.
- Đã chạy thật với OpenStreetMap: "142 Lê Lợi Bến Thành" → chọn → 1,9 km · ~3 phút · 16.000 ₫. **68/68 test qua.**

##### Chỉ dùng OpenStreetMap + giao diện lên món mới + khách thử (chiều 16/12)
- **Bỏ Google Maps**, chỉ dùng **OpenStreetMap** (Photon + OSRM, miễn phí, không cần khoá). Đã xoá `GOOGLE_MAPS_API_KEY` khỏi `.env.example`.
- **Giao diện "Lên món" làm lại:** nút lọc nhóm món (Tất cả · Món chính · Món nhẹ · Tráng miệng · Đồ uống) → lưới món 2 cột (＋ / −, món đã chọn tô màu) → **🛒 Giỏ hàng** → chọn hình thức bằng 3 nút **🥡 Mang về · 🛵 Giao tận nơi · 🍽️ Ăn tại quán** → Tiền món / Tiền ship / Tổng cộng → nút lớn **"Lên đơn & tạo QR · tổng tiền"**.
- **Thanh tìm địa chỉ giao hàng chỉ nằm ở khung "Đặt shipper giao hàng"** (theo yêu cầu): chọn "Giao tận nơi" là tìm được ngay, kể cả trước khi lên đơn; địa chỉ + km + tiền ship đã chọn được dùng khi bấm Lên đơn (server nhận tiền ship/km do nhân viên lên đơn; đơn AI tạo vẫn dùng phí mặc định). Sau khi lên đơn vẫn đổi được địa chỉ ở đó.
- Sửa lỗi do mình gây ra hôm 15/12: 2 menu "⋯" bị đổi nhầm class (`co-menu` → `co-dishes`) nên mất kiểu thả xuống — đã khôi phục.
- **12 khách thử** (`demo-test-1` … `demo-test-12`) trên Messenger/Zalo/Instagram/Web, AI đã trả lời thật: đặt món giao tận nơi, mang về, đặt bàn, hỏi giờ/địa chỉ, đổi món, khách nước ngoài, xin giảm giá, huỷ bàn, khiếu nại/gặp nhân viên, đặt bàn + gọi món trước, hỏi phí ship Q7. Inbox: 27 hội thoại.
- Sao lưu DB thật mới: `.data/pglite-saoluu-20261216` (sau lần web bị tắt do thiếu RAM — DB vẫn ổn).
- **67/67 test qua.**

##### Tài liệu "AI biết gì" (`KIEN-THUC-AI.md`)
- Ghi lại: vai trò, quy tắc, quy trình đặt món/đặt bàn, 6 công cụ, thực đơn, bàn, thông tin quán, kiến thức chủ quán dạy (0 câu; 2 câu đang chờ), AI dự phòng, kết quả thử với 12 khách thử, chỗ cần sửa.
- ❗ **Phát hiện:** AI chính (Gemini) **bịa địa chỉ quán "123 Nguyễn Huệ, Q1"** vì lời dặn AI không có địa chỉ/giờ/phí ship; phí ship AI dùng (15.000đ cố định) lệch với panel (theo km); AI dự phòng trả lời lạc đề câu hỏi phí ship. **Chưa sửa — chờ chủ quán đồng ý.**

##### Phí ship thống nhất + AI trả lời ngắn gọn + panel dạng tab (tối 16/12)
- **Phí ship:** AI có công cụ `quote_delivery` (OpenStreetMap, cùng cách tính với panel: 16.000đ 2 km đầu + 5.000đ/km). Khi AI lên đơn giao hàng, **server** tự tính phí theo km — AI gửi kèm phí / "nguồn đơn staff" cũng bị bỏ qua (trước đây AI có thể tự đặt). Phí mặc định 15.000đ → **16.000đ** (migration `0027_default_ship_fee.sql`). AI dự phòng + gợi ý trả lời nhân viên trả lời đúng cách tính phí ship.
- **AI hết bịa địa chỉ:** lời dặn AI có "SHOP FACTS" (tên, địa chỉ, giờ mở cửa, cách tính phí ship).
- **AI trả lời ngắn, đúng câu, không lề mề:** lời dặn mới (câu đầu trả lời thẳng, tối đa 2 câu ~35 từ, không xã giao thừa, không gửi lại cả thực đơn, 1 câu hỏi/lượt) + ví dụ đúng/sai. Thử AI thật: 6/6 câu đúng & ngắn (7–14 từ), địa chỉ đúng, phí ship theo km.
- **Panel Tích hợp ChatOS làm lại dạng tab:** thanh khách luôn hiện (avatar · tên · kênh · SĐT · đủ/thiếu) + 4 tab **👤 Khách · 🍜 Món · 🛵 Giao hàng · 🍽️ Đặt bàn** (mỗi lúc 1 phần, chấm màu báo trạng thái, nhớ tab theo từng chat). Tab Món: nút "📍 Chọn địa chỉ giao →" chuyển sang tab Giao hàng. Nút hình thức nhận: biểu tượng trên, chữ dưới.
- ⚠️ **Phát hiện & chặn nguy cơ hỏng DB:** 4 tiến trình `tsx watch` cũ (các lần `npm run dev` trước) cùng chạy → mỗi lần sửa code cả 4 cùng mở DB thật. Đã tắt cả 4; DB thật vẫn ổn (27 hội thoại, 304 tin). Thêm **khoá DB** (server thứ 2 mở cùng DB sẽ dừng + báo rõ) và **đóng DB an toàn khi Ctrl+C**.
- **68/68 test qua.**

##### Bấm tab nào cũng dùng được, không cần làm theo thứ tự
- 4 tab luôn bấm được (kể cả khi chưa chọn chat — mỗi tab nhắc chọn chat).
- Tab **Giao hàng** dùng ngay khi chưa lên đơn: tìm & chọn địa chỉ (tự chuyển "Giao tận nơi"), **nhập tên/SĐT shipper trước** — tất cả tự gắn vào đơn khi bấm "Lên đơn & tạo QR". Đơn mang về đã lên → chọn địa chỉ ở đây là tự chuyển sang giao tận nơi kèm phí theo km.
- Địa chỉ giao chọn trên bản đồ tự điền vào Thông tin khách nếu đang trống.
- Đã thử: vào tab Giao hàng trước → địa chỉ (3 km, 21.000đ) + shipper "Anh Tuấn" → mới chọn món → lên đơn: đơn đúng giao tận nơi, phí 21.000đ, 3 km, shipper Anh Tuấn. **68/68 test qua.**

##### Đặt bàn
- **Huỷ bàn** ("✖ Khách huỷ đặt bàn") → khung "Đặt bàn" trở về form trống ban đầu (cả ngày/giờ/số người đã gõ), bỏ ghim chat, dòng tóm tắt đầu chat không còn hiện bàn đã huỷ. Tải lại / huỷ ở máy khác cũng vậy.
- **Giao diện form mới:** Ngày chiếm cả hàng · **Giờ** là danh sách 24h (07:00 → 22:00, mỗi 30 phút, theo giờ mở cửa; hôm nay thì ẩn giờ đã qua) — hết cảnh "07:00 CH" khó hiểu và bị tràn · **Số người** dùng nút **− n người ＋**.

##### Kết quả kiểm tra
- `tsc` qua · **64/64 test qua** (thêm test: Đã nhận tiền nhắn khách đúng 1 lần, đúng câu mới; bill lấy tên từ Thông tin khách, số liệu đúng, gửi ảnh kèm caption).
- Chụp ảnh bill thật và luồng Gửi khách trên server phụ dùng DB thử (không gửi cho khách thật).
- ⚠️ Chưa quét thử QR bằng app ngân hàng — nên tự quét 1 lần để chắc chắn ra đúng MB 525662611 / số tiền / nội dung.
- Chụp màn hình thật cả 3 bước (chọn món bằng ＋, QR hiện sẵn, sau khi nhận tiền) trên server phụ dùng DB thử, không đụng DB thật.

##### Còn dở
- Chưa commit: panel 2 khung, gửi tin liên tục, Tích hợp điền đơn, luồng lên món mới.
- Đề xuất: sao lưu DB tự động.

---

#### 15/12/2026

##### Dọn dự án
- Xoá file thừa: thư mục `.backup-multilang`, `.backup-review-drafts`, `docs/`, `reports/`, `scripts/`, file `.tmp`.
- Gom hướng dẫn chạy, cấu trúc thư mục và tài liệu API vào `README.md`.
- Gỡ một API key Gemini thật bị ghi nhầm vào `.env.example` (chưa từng lên git).
- Chạy `claude doctor`: không có lỗi cài đặt.

##### Tính năng mới
- **API chuyển hội thoại AI ↔ nhân viên:** `GET/POST /api/v1/inbox/conversations/:id/handoff` với `{to:'staff'|'ai', reason}`. Chuyển sang nhân viên thì AI im lặng, có lý do thì gắn cờ 🔔. Giữ `/takeover` và `/release` làm lối tắt.
- **Đặt bàn:** giữ bàn xong thì tự ghim chat. Nút **✅ Khách đã đến** và **✖ Khách huỷ đặt bàn** bỏ ghim. "Khách đã đến" thêm ghi chú 🔒 chỉ nhân viên thấy (khách không thấy, AI không đọc). Migration `0023_staff_notes.sql`.
- **Panel Tích hợp ChatOS:** gộp đơn món và shipper thành một khung **"Đơn hàng"** 3 bước: 1. Lên món → 2. Thanh toán (📤 Tạo & gửi QR, ✓ Đã nhận tiền) → 3. Giao hàng (🛵 Đặt shipper, ✓ Đã giao xong). Thêm nút ✖ Huỷ đơn; bỏ ô chọn trạng thái.
- **Panel (cập nhật tối):** tách lại thành 2 khung luôn hiện — **🍜 Đặt món ăn** (1. Lên món → 2. Thanh toán, Huỷ đơn, Đơn mới) và **🛵 Đặt shipper giao hàng** (địa chỉ, tiền ship, shipper thu của khách, tên/SĐT shipper, Đặt shipper, Đã giao xong, Chép cho shipper). Chưa chọn chat thì 2 khung hiện mờ kèm lời nhắc. *Chưa commit.*
- **Gửi tin liên tục:** bỏ giới hạn 4 giây giữa các tin của nhân viên (cả trình duyệt và server); tin xếp hàng gửi lần lượt, giữ đúng thứ tự. Giới hạn 4 giây cho khách gửi qua widget vẫn giữ (chống spam). *Chưa commit.*
- **✦ Tích hợp điền cả đơn:** ngoài thông tin khách, AI đọc món khách gọi (khớp thực đơn, theo ý cuối — vd. đổi 3 ly thành 2) và hình thức nhận, rồi **điền sẵn giỏ** "Đặt món ăn" + chọn sẵn "Giao tận nơi" nếu khách muốn giao. Nhân viên kiểm tra rồi tự bấm "Lên đơn" → khung shipper hiện với địa chỉ khách. Chat đã có đơn đang xử lý thì không điền. Có khoá AI thì dùng Gemini (thử lại khi Gemini báo bận 503), không có thì đọc theo quy tắc. *Chưa commit.*
- **Widget khách:** bỏ thanh tiến trình "Chọn món → Lên đơn → Thanh toán → Hoàn tất".

##### Cứu dữ liệu
- DB chính `.data/pglite` bị hỏng từ 4/12 (file WAL ghi dở khi app tắt đột ngột: *could not locate a valid checkpoint record*). Mọi bản sao trong git cũng hỏng.
- Lỡ xoá `.data/pglite-run` (có lẽ là bản đang chạy được) — dữ liệu sau 4/12 trong đó đã mất.
- Sửa bằng `pg_resetwal` (PostgreSQL 17) trên bản sao → cứu được **15 hội thoại, 122 tin nhắn, 15 hồ sơ khách** (tới 23:52 ngày 4/12), nâng cấp lên migration 0023 và đặt làm DB chính.

##### Bảo mật
- Phát hiện repo GitHub **công khai** và commit cũ chứa `.data/` (ảnh riêng tư của khách, ảnh thẻ thanh toán, DB có tên/SĐT/nội dung chat).
- Viết lại lịch sử git bỏ `.data`, force-push. Chủ dự án đã chuyển repo sang **Private** và **gửi yêu cầu GitHub Support** xoá 2 commit cũ (`2ef6f82…`, `10d0c7c…`).
- Chuyển các sửa bảo mật cần thiết từ bản "modernize stack": so sánh token chống đo thời gian, ngày/giờ phải có thật (chặn 31/2, 25:00), chặn tải file từ localhost/mạng nội bộ, ID sai định dạng trả 400 thay vì 500. File `src/utils/security.ts`, test `tests/security.test.ts`.

##### Git
- Commit: `cc7d344` (dọn file, bỏ theo dõi `.data`), `8745a4d` (tính năng hôm nay), `cc08ccf` (bảo mật).
- `main` trên GitHub = bản F&B (`cc08ccf`). Bản "modernize stack" giữ ở nhánh `modernize-stack`.

##### Kết quả kiểm tra
- `npx tsc --noEmit -p .` qua · `npx vitest run`: **59/59 test qua** · đã chụp màn hình thật panel và chat.

##### Còn dở
- ⚠️ **Rủi ro DB:** PGlite hỏng nếu tiến trình server bị tắt đột ngột (đã xảy ra với DB demo hôm nay, và có lẽ là nguyên nhân hỏng DB ngày 4/12). Tắt web bằng **Ctrl+C**, đừng tắt cửa sổ / kill. Nên thêm sao lưu DB tự động.
- Xoá `.data/pglite-demo-20261215` (giờ đã hỏng, chỉ là dữ liệu thử), `.data/pglite-hong-20261215` khi chắc chắn không cần.
- Khi GitHub Support xác nhận: xoá 2 file `.bundle` backup lịch sử cũ trong thư mục tạm.
- Có thể xoá nhánh `fnb-local` (giống hệt `main`).

---

#### 12/12/2026
- Commit `10d0c7c` "refactor: modernize stack, dependencies, and chatos UI configuration" (làm bằng công cụ khác): nâng PGlite 0.6, TypeScript 7, viết lại migration 0001–0005, thêm `src/utils/security.ts`. Hướng này tách khỏi bản F&B; nay nằm ở nhánh `modernize-stack`.

#### 11/12/2026
- Mốc lưu tự động của một phiên agent (`6fa58bc`), không có thay đổi tính năng.

#### 05/12/2026
- "Clean commit without secret": commit gốc của repo (lúc này `.data/` bị commit nhầm — đã xử lý ngày 15/12; mã mới sau khi viết lại lịch sử: `c4cb2d4`).
- "Harden booking integrations and Gemini configuration" (mã mới: `6392cdf`).

#### 04/12/2026
- DB `.data/pglite` bị hỏng (lần cuối chạy tốt: 16:55 GMT). Được phát hiện và cứu ngày 15/12.

#### 28/11/2026
- Chủ dự án chốt quy tắc cho panel "Tích hợp ChatOS": chỉ điền khi lễ tân bấm "✦ Tích hợp"; QR do lễ tân tự bấm gửi; không giảm giá, không bịa thông tin.

---
*Các mục trước 15/12 được dựng lại từ lịch sử git và ghi chú dự án.*

---

### Báo cáo triển khai SaaS

<!-- trước đây: docs/README.md -->

**Ngày:** 24/12/2026  
**Cơ sở:** `Orchestrated-Service-Tech-audited.zip`  
**Định hướng:** SaaS F&B multi-tenant; quản trị tài khoản theo lời mời; kiến trúc modular monolith + worker, sẵn sàng tách domain khi đạt điều kiện.

> **Reliability follow-up 24/12/2026:** báo cáo này là snapshot triển khai ban đầu. Source hiện đã tiếp tục tới migration `0047_expire_legacy_media.sql`: webhook nhận event vào durable queue trước ACK, outbox consumer hand-off AI và persist SSE idempotent, rate limit dùng PostgreSQL, widget origins theo tenant, media cũ/mới có expiry, và AI pricing không hợp lệ chuyển sang `unknown`. Xem `docs/README.md` và `docs/README.md` để biết trạng thái mới nhất.

#### 1. Những gì đã được xây trong source

##### SaaS identity và tenant

- Organization/workspace, branch/property, membership và grant theo chi nhánh.
- Session được ánh xạ tới organization/branch và role; API F&B lấy property từ request-scoped tenant context.
- Bỏ implicit membership khi login. Có tài khoản hợp lệ nhưng không có membership active thì không truy cập được workspace.
- Không có public signup endpoint; account được tạo qua lời mời một lần hoặc lệnh bootstrap Platform Admin. Tài khoản đã tồn tại phải xác minh username/mật khẩu hiện tại mới được nhận membership.
- Role: `owner`, `admin`, `manager`, `agent`, `viewer`; viewer bị chặn mọi mutation. Agent chỉ được thao tác hội thoại/đơn hàng/đặt bàn theo allowlist trong các branch được cấp quyền, không được quản trị kênh, quick replies hoặc xóa dữ liệu. Chưa có phân công/assignment theo từng hội thoại; các API workspace tiếp tục kiểm tra role tại từng route. Owner mới có thể quản lý owner/admin.
- Chuyển branch chỉ khi membership có quyền. Lời mời mặc định scope vào branch hiện tại; re-invitation thay thế grant cũ nhưng không tự đổi role của membership đang active. Kiểm tra xung đột email/username được tách độc lập khi nhận lời mời; thay đổi vai trò/chủ sở hữu serialize theo organization lock để tránh race condition làm mất owner cuối cùng.
- Migration legacy chỉ ánh xạ tài khoản demo/legacy vào workspace tương ứng, không cấp owner toàn cục cho mọi workspace.

##### Onboarding và quản trị

- `Dockerfile` + `compose.yaml`: chạy PostgreSQL/pgvector, API và worker thành các container độc lập trên local/staging.
- `/platform`: console cho Platform Admin để xem metrics, danh sách doanh nghiệp, tạo organization/branch và tùy chọn tạo owner invitation.
- `/invite`: chấp nhận invitation token dùng một lần; nhân viên tạo username/password trong luồng invitation, không phải đăng ký tự do.
- `/workspace`: workspace console cho branch, members, invitations, kênh, store settings, plan/usage.
- `npm run admin:create`: bootstrap Platform Admin từ môi trường bảo mật, không có public super-admin signup.

##### Kênh và secrets

- Workspace có API để quản lý Messenger, Instagram, Zalo OA channel accounts và bật/tắt kênh.
- Access token, app secret và verify token được mã hóa AES-256-GCM khi ghi nếu `CHANNEL_CREDENTIALS_ENCRYPTION_KEY` đã cấu hình. Có CLI `npm run admin:encrypt-channel-credentials` để chuyển credential plaintext cũ sang ciphertext sau khi backup database.
- Backend không trả credential bí mật trong API danh sách hoặc API kết nối.
- Website widget hiện hữu giữ nguyên public-key flow.

**Giới hạn:** mã nguồn có cấu hình và persistence kênh, nhưng mỗi provider vẫn cần credentials thật, cấu hình ứng dụng/webhook/permission của Meta hoặc Zalo và kiểm thử sandbox. Không tuyên bố đã xác thực kết nối tài khoản provider thật.

##### Subscription, usage và quota

- Plans `trial`, `starter`, `growth`, `scale` là dữ liệu khởi tạo; chưa phải bảng giá thương mại được phê duyệt.
- Subscription, trial 14 ngày, invoices, usage events và audit logs.
- Hạn mức branch, seats, channels, inbound messages và AI replies.
- AI quota được reserve trong transaction và có idempotency key; inbound quota cho phép xử lý tin nhắn chạm đúng ngưỡng, không bị hụt một lượt.
- Entitlement được đánh giá theo từng request: subscription active/trial còn hạn, past_due có grace period 3 ngày, canceled-at-period-end còn kỳ được trả phí; khi hết hiệu lực, mutation bị chặn HTTP 402 nhưng workspace/billing vẫn đọc được. Platform Admin không bị áp quota tenant.
- Platform Admin có API cập nhật plan/status thuê bao; kích hoạt lại mở kỳ billing mới, trial reset 14 ngày và hỗ trợ hủy vào cuối kỳ. Đây là thao tác thủ công, chưa có provider tự thu phí.

**Giới hạn:** chưa có checkout, recurring billing, webhook chữ ký nhà cung cấp, reconciliation, refund hoặc invoice-payment state machine cho tiền thuê bao ChatOS. Entitlement hiện thực thi theo trạng thái subscription đã ghi trong DB; chưa có payment provider để tự động chuyển trạng thái này. Payment/VietQR hiện hữu phục vụ đơn hàng F&B, không phải SaaS billing.

##### Worker và outbox

- Worker chạy độc lập bằng `npm run worker`.
- Durable jobs dùng PostgreSQL, lease, `FOR UPDATE SKIP LOCKED`, retry và dead-letter; lease hết hạn sau lần thử cuối được chuyển sang dead-letter thay vì chạy vượt retry budget.
- Scheduled jobs dọn dữ liệu cũ và hết hạn trial.
- Outbox events có retry budget, `dead_at`, `last_error`; worker không đánh dấu đã publish nếu chưa có consumer.
- Migration `0042_outbox_dead_letters.sql` thêm max attempts và trạng thái dead-letter; `0043_outbox_lease_owner.sql` bảo vệ ownership của outbox lease.

**Giới hạn:** hiện chưa có Kafka/NATS/RabbitMQ và chưa có consumer nghiệp vụ cho `inbox.message.received`; event không có consumer sẽ được giữ lại, retry rồi chuyển dead-letter thay vì bị mất âm thầm. Muốn microservices độc lập phải thêm broker, consumers idempotent, schema versioning và remote service contracts.

##### Nền tảng triển khai

- CI workflow chạy dependency install, TypeScript typecheck, Vitest, frontend syntax, architecture check và widget build.
- Render blueprint định nghĩa web API và worker thành hai dịch vụ riêng, dùng paid always-on plan.
- Deploy hooks chỉ gọi sau khi validation thành công và cần cấu hình GitHub Secrets.
- `/health`, `/robots.txt`, `/sitemap.xml`; OpenAPI được cập nhật cho tenant, invite, billing và Platform Admin API.
- Tài liệu vận hành, ERD, API contract và kiến trúc đã được đồng bộ với 47 migrations.

##### Hardening bổ sung trong bản cập nhật 24/12/2026

- Migration `0044_tenant_rls_ai_delivery.sql` + `0045_fix_recursive_tenant_rls.sql`: runtime role `chatos_app`, `FORCE ROW LEVEL SECURITY` trên operational/control-plane tables, explicit policy cho `staff_users`/`staff_sessions`, AI usage/budget ledger và inbound/outbound idempotency fields.
- PostgreSQL query/transaction đặt `SET LOCAL ROLE chatos_app`, truyền tenant context bằng `set_config(..., true)`; seed sau migration chạy system context để không bypass RLS vô tình.
- Reply, translation, transcription reserve AI credit trước provider call; usage ledger ghi provider/model/token/audio/estimated USD, idempotency key, `reserved/settled/failed/unknown`; workspace có budget control theo tenant.
- Inbound webhook dùng provider message ID làm replay key khi có, ghi message + durable job chung transaction rồi ACK; worker tuần tự theo conversation.
- Outbound message + delivery job được lưu chung transaction; trạng thái `queued/sending/sent/failed/unknown`; retry tự động chỉ với lỗi adapter xác định retryable; kết quả mơ hồ không retry mù. Owner/admin/manager có API và UI để đối soát `unknown` thành sent/failed; thao tác không phát sinh lần gửi mới.
- Hệ thống chủ động gắn cờ nhân viên nếu AI đã chạy nhưng chưa lưu được kết quả, tránh gọi model lần nữa và tính phí/gửi câu trả lời trùng. Cleanup đánh dấu reservation AI bị treo quá 10 phút thành `unknown` để ledger không giữ trạng thái `reserved` vô hạn; provider xác nhận thất bại sẽ giải phóng USD reserve, nhưng credit attempt vẫn được ghi nhận.
- Full-source audit follow-up: migration 0045 removes recursive RLS between properties and organization_properties; bootstrap, public media capability lookup, demo seed/reset and backfill run under explicit system context. Google Maps short-link expansion now enforces exact HTTPS host allowlists, rejects deceptive/user-info hosts and non-Google redirects, and pins the request to validated public DNS addresses. Malformed encoded links no longer throw from coordinate parsing.
- AI reply hard-budget now reserves for up to five provider rounds used by tool execution; the max-round constant is shared with providerAgent loops. Translation and transcription continue to reserve one call. Regression checks were added for deceptive Maps URLs and five-round USD reservations.

**Giới hạn:** không thể bảo đảm exactly-once tuyệt đối với Meta/Zalo khi provider có thể nhận tin nhưng ACK bị mất. Trường hợp mơ hồ phải đối soát trước khi replay; client bên ngoài cũng phải gửi `Idempotency-Key` cố định cho retries. RLS cần PostgreSQL staging/production thật và kiểm tra privilege; PGlite local không chứng minh RLS. Chi phí USD là ước tính theo `AI_MODEL_PRICING_JSON` và reserve `AI_MAX_REQUEST_COST_USD`, không thay thế invoice đối soát.

#### 2. Kiến trúc thực tế

**Hiện tại:** modular monolith + background worker. Domain modules có schema/module boundary trong cùng một tiến trình Fastify; worker là tiến trình deploy riêng dùng chung PostgreSQL. Đây chưa phải hệ microservices độc lập với database ownership riêng, broker và deployment từng domain.

**Lộ trình tách:** Channel ingress → AI worker → Notifications → Billing → Identity/Tenant → Inbox/Commerce; chỉ tách khi có contract, owner dữ liệu, telemetry, retry/idempotency, migration plan và rollback.

#### 3. Kiểm tra đã thực hiện trong môi trường tạo bản

- 45 migration có tên trong migration registry của `backend/src/db.ts`.
- `scripts/check-saas-contract.mjs`: đạt, 22 operations tenant/platform được đối chiếu với route registration.
- `scripts/check-architecture.mjs`: đạt; kiểm tra migration registry, SaaS files, hai CLI vận hành và projection subscription entitlement trong session context.
- `Dockerfile`, `compose.yaml`, `.dockerignore` và `.env.docker.example` đã bổ sung; cấu hình Compose được parse YAML.
- `scripts/check-frontend-syntax.mjs`: đạt, 26 source files và bundle ChatOS ghép thực tế.
- RBAC agent/viewer, quota inbound chạm ngưỡng, entitlement hết hạn, invitation xác thực tài khoản cũ và worker retry/dead-letter đã có test hồi quy; chưa thể thực thi Vitest do thiếu package cục bộ.
- TypeScript `transpileModule`: 92 tệp backend source + test, 0 lỗi cú pháp/transpile. Có regression assertion yêu cầu tài khoản có subscription còn hiệu lực phải nhận `tenant.subscription_active=true`.
- Bộ test hiện có 24 tệp; đã bổ sung test hồi quy cho agent role, quota inbound và lease job hết hạn; runtime test chưa chạy được.
- `backend/openapi.yaml`, `render.yaml`, `compose.yaml`, `.github/workflows/ci-cd.yml`, `.github/dependabot.yml`: parse YAML thành công.
- `package.json`, `tsconfig.json`: parse JSON thành công; tổng cộng 8 JSON và 5 YAML được parse thành công. 31 tệp JavaScript backend/frontend/scripts qua `node --check`.
- YAML workflow đã được đối chiếu cú pháp và xác nhận `actions/checkout@v7`, `actions/setup-node@v7`; Render blueprint dùng `autoDeployTrigger: off` để deploy hook của CI kiểm soát thời điểm triển khai.
- Thêm test hồi quy cho tenant isolation, invitation re-grant và outbox dead-letter; kiểm tra TypeScript syntax cho các test này.

#### 4. Kiểm tra chưa chạy được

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

#### 5. Bắt buộc trước khi bán thương mại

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

### Báo cáo rà soát 24/12

<!-- trước đây: docs/README.md -->

**Ngày:** 24/12/2026  
**Nguồn:** `Orchestrated-Service-Tech-redesigned.zip`  
**Phạm vi:** backend, frontend, migration, CI/CD, cấu hình triển khai, tài liệu và asset tĩnh.

> **Ghi chú lịch sử:** Báo cáo này phản ánh bản `redesigned` trước khi triển khai SaaS trong tháng 12/2026. Một số cấu hình (ví dụ Render Free) và số lượng migration/test không còn là hiện trạng của source tree hiện tại. Dùng `docs/README.md` và `docs/README.md` làm tài liệu vận hành mới nhất.

#### Kết luận

Đã rà soát và gia cố thêm các điểm có thể xác minh trực tiếp từ mã nguồn. Không đổi tên các biến cũ trong các phần đã chỉnh; chỉ bổ sung biến cấu hình mới khi cần. Luồng đăng nhập vẫn là **username + password**, không có API/luồng đăng ký công khai.

Đây là rà soát tĩnh sâu, **không phải chứng nhận bảo mật hoặc xác nhận production-ready**: môi trường hiện tại không cài được dependencies còn thiếu nên chưa chạy được toàn bộ TypeScript typecheck, Vitest, Vite build hoặc kiểm thử trình duyệt.

#### Các điểm đã rà soát và gia cố

1. **TLS tới Postgres/Supabase:** trước đây kết nối mã hóa nhưng đặt `rejectUnauthorized: false`, không xác minh chứng chỉ máy chủ. Hiện mặc định bật xác minh CA/hostname; có thể cung cấp CA bằng `DATABASE_SSL_CA_FILE` hoặc `DATABASE_SSL_CA_BASE64`. Không nên tắt xác minh TLS để xử lý lỗi kết nối.
2. **Production database:** app từ chối khởi động production khi thiếu `DATABASE_URL`, tránh vô tình lưu dữ liệu vào PGlite trên filesystem tạm của hosting.
3. **Đăng nhập:** migration `0039_staff_usernames.sql` chuyển username từ phần trước `@` của email cũ, xử lý tên dài/trùng và giới hạn username sinh ra không vượt 80 ký tự; giữ nguyên password hash. Có kiểm tra đăng nhập bằng username, giới hạn thử sai và không có đăng ký công khai.
4. **Rate limit:** Map giới hạn request có giới hạn số key, tránh tăng bộ nhớ không giới hạn khi nhận quá nhiều ID/IP khác nhau.
5. **Sitemap:** URL chuẩn production không lấy từ Host header tùy ý do client gửi; có test hồi quy cho trường hợp này.
6. **Frontend CI:** kiểm tra cú pháp không chỉ từng file JS riêng lẻ mà còn kiểm tra bundle ChatOS được ghép theo đúng thứ tự chạy thực tế.
7. **Kiểm thử:** sửa test production trong `channels.test.ts` để cung cấp/khôi phục `DATABASE_URL` khi dựng app với `NODE_ENV=production`.
8. **Tài liệu:** đồng bộ số migration, cấu trúc CSS, hành vi deploy qua GitHub Actions/Render, cấu hình TLS; ghi rõ PDF API ở thư mục gốc là bản lịch sử, tài liệu Markdown/OpenAPI là bản hiện hành.

#### Kết quả kiểm tra thực hiện được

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

#### Những kiểm tra chưa thể chạy

- `npm ci --offline` dừng vì npm cache không có tarball `yargs-parser@18.1.3`; kết nối npm registry trong môi trường làm việc không ổn định/không truy cập được.
- `npm run typecheck` chưa chạy được thực chất vì thiếu `@types/node` trong `node_modules`.
- `npm test` chưa chạy được vì thiếu lệnh `vitest`.
- `npm run build:widget` chưa chạy được vì thiếu lệnh `vite`.
- Không thực thi migration trên một database Postgres/Supabase thật.
- Không hoàn thành visual browser test ở các viewport: môi trường chặn điều hướng tới localhost và `file://`. Vì vậy không ghi nhận screenshot/responsive browser test là đạt.

Không đóng gói `.env`, `.data`, `node_modules`, database dump hoặc file log runtime; chỉ có `.env.example`.

Sau khi cài dependencies thành công, CI trên GitHub sẽ chạy lại `npm run typecheck`, `npm test`, `npm run check:frontend` và `npm run build:widget` trước khi cho phép deploy.

#### Lưu ý triển khai

- `render.yaml` đang để `plan: free` cho preview/thử nghiệm. Render nêu rõ Free web services không dành cho ứng dụng production; có spin-down, cold start và filesystem tạm. Dùng compute plan trả phí cho ứng dụng mà nhân viên/khách phụ thuộc.
- Supabase Free có giới hạn database 500 MB và có thể pause project sau một tuần có hoạt động database thấp. Ảnh/tin thoại lưu trong DB sẽ chiếm quota đó; cần kế hoạch backup/restore trước khi lưu dữ liệu thật.
- Deploy tự động cần cấu hình GitHub Actions secret `RENDER_DEPLOY_HOOK_URL`. Nếu thiếu secret, workflow không thể kích hoạt deploy hook.
- `API-CONTRACT.pdf` ở thư mục gốc là bản lịch sử; dùng `docs/README.md` và `backend/openapi.yaml`.

Tài liệu tham khảo vận hành: [Render Free instances](https://render.com/docs/free), [Render deploy hooks](https://render.com/docs/deploy-hooks), [Supabase SSL database connections](https://supabase.com/docs/guides/database/connecting-to-postgres), [Supabase Free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing).

---

### Báo cáo kiểm toán code 24/12

<!-- trước đây: docs/README.md -->

**Ngày:** 24/12/2026  
**Phạm vi:** `Orchestrated-Service-Tech-saas-platform.zip` và các thay đổi sửa lỗi trong lượt kiểm toán này.  
**Kết luận:** Đã rà soát mã nguồn, sửa các lỗi logic có thể xác định an toàn và bổ sung regression test. Chưa đủ bằng chứng để chứng nhận production vì không thể chạy TypeScript typecheck, Vitest, Vite build, Docker build hoặc migration trên PostgreSQL thật trong môi trường hiện tại.

#### 1. Kiểm tra đã chạy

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

##### Kiểm tra chưa thể chạy

- `npm run typecheck`: không chạy được vì `node_modules` thiếu type definition `node` (`TS2688`).
- `npm test`: không chạy được vì không có executable `vitest` (`vitest: not found`).
- `npm run build:widget`: không chạy được vì không có executable `vite` (`vite: not found`).
- Không có Docker/psql khả dụng để build container hoặc chạy migration trên PostgreSQL thật.
- Không có credential sandbox Meta/Zalo/PayOS để xác minh webhook và gửi/nhận thật.

Lỗi trên là giới hạn môi trường kiểm thử; không được hiểu là test runtime đã đạt.

#### 2. Lỗi đã phát hiện và sửa trong lượt kiểm toán

##### Critical — Rò rỉ sự kiện hội thoại giữa tenant qua SSE

Luồng phát SSE trước đó không giới hạn sự kiện theo `propertyId`, có nguy cơ gửi sự kiện hội thoại của doanh nghiệp khác đến phiên nhân viên đã đăng nhập. Đã bổ sung `propertyId` vào event, phát sự kiện có scope và lọc stream theo tenant context. Cleanup stream chuyển sang vòng đời response `close/error`. Có regression test cho sự kiện của property khác.

##### High — Bỏ qua quota khi nhân viên bật AI trả lời tiếp

Endpoint handoff sang AI có thể gọi LLM mà không reserve quota. Đã thêm `consumeAiQuota` với idempotency key dựa trên guest message và cập nhật mode hội thoại theo điều kiện nguyên tử để chặn hai request cùng resume.

##### High — Hai request có thể giữ trùng một bàn

Trước đây kiểm tra chỗ trống và `INSERT` diễn ra tách rời. Hai request đồng thời có thể cùng chọn một bàn. Đã chuyển luồng đặt bàn vào transaction: khóa các bàn đủ điều kiện bằng `FOR UPDATE`, kiểm tra lại availability ở câu lệnh tiếp theo rồi mới insert. Đã thêm regression test concurrent booking; test runtime chưa chạy được do thiếu Vitest.

##### High — Hai lần xác nhận thanh toán đồng thời có thể gửi tin nhắn trùng

Đã thêm `markOrderPaid`: chuyển trạng thái `unpaid/qr_sent -> paid` bằng một câu `UPDATE ... WHERE payment_status <> 'paid' RETURNING`. Chỉ request thắng chuyển trạng thái mới gửi thông báo cho khách. Đã sửa route và test gọi đồng thời hai request.

##### High — AI resume và quota/entitlement không nhất quán

Đã đồng bộ các trạng thái active, trialing, past_due trong grace period và canceled có `cancel_at_period_end` giữa resolver và quota checker. Đã thêm assertion hồi quy ở tenant tests.

##### High — Lời mời có nguy cơ gắn quyền vào tài khoản người khác

Đã yêu cầu tài khoản tồn tại xác minh đúng username và mật khẩu hiện tại; truy vấn hiện lấy `password_hash`; từ chối tài khoản demo. Lời mời tạo workspace và owner invitation nằm trong cùng transaction để tránh workspace mồ côi.

##### High — Phân quyền chi nhánh không đúng kỳ vọng

Đã chuẩn hóa owner/admin là quyền toàn workspace; manager/agent/viewer chịu giới hạn chi nhánh. Danh sách member được lọc theo vùng chi nhánh manager có thể quản lý; agent bị chặn thao tác quản trị không thuộc phạm vi công việc.

##### High — Thiếu consumer outbox làm dead-letter hàng loạt

Inbound pipeline trước đó ghi event `inbox.message.received` dù worker không có consumer tương ứng. Đã bỏ producer chưa có consumer và để lại ghi chú rõ: chỉ bật phát event sau khi có consumer bền vững. Worker vẫn có cơ chế lease/retry/dead-letter cho các event được dùng sau này.

##### High — Thiếu credential kênh trong production giả trạng thái gửi thành công

Meta/Zalo adapter trước đó có nhánh mock trả `sent` khi thiếu access token. Đã thay bằng trạng thái `failed` trong production, chỉ giữ mock ở môi trường không production và thêm regression test.

##### High — DNS rebinding ở tải file âm thanh bên ngoài

Đã dùng safe fetch với resolve/pin IP công khai, chặn IP private/reserved và giới hạn byte/timeout; không theo redirect tùy ý.

#### 3. Rủi ro và phần còn thiếu cần xử lý trước khi bán

Các mục dưới đây là vấn đề còn tồn tại hoặc chưa đủ bằng chứng để xác nhận an toàn. Không nên quảng bá bản hiện tại là production-ready.

##### P1 — Dịch và chuyển giọng nói chưa được tính quota/usage

`translateMessageInBackground`, endpoint dịch thủ công và `transcribePending` có thể gọi nhà cung cấp AI mà không ghi nhận usage tương ứng với gói thuê bao. Endpoint dịch thủ công cũng cần giới hạn kích thước nội dung và rate limit. Điều này tạo khả năng phát sinh chi phí ngoài hạn mức.

**Cần làm:** thêm metric/price unit riêng cho translation và transcription; reserve usage nguyên tử trước khi gọi provider; đặt giới hạn ký tự, dung lượng audio, số tệp mỗi request và rate limit; thể hiện rõ usage trong Billing.

##### P1 — Chưa có allowlist domain widget theo tenant

CORS hiện dựa trên `ALLOWED_ORIGIN` toàn cục. Khách hàng nhúng widget trên domain riêng sẽ cần cấu hình global, không có quản lý `widget_origins` theo tenant.

**Cần làm:** quản lý danh sách origin theo workspace/chi nhánh và tra cứu ở preflight theo `Origin`; chỉ phản hồi credential/header phù hợp cho origin đã xác minh.

##### P1 — Xác minh chữ ký Zalo chưa được kiểm chứng với sự kiện OA thật

`zalo.ts` còn TODO về canonicalization `data` (raw JSON byte so với JSON được chuẩn hóa). Unit test chỉ xác minh cùng một giả định của code, chưa chứng minh tương thích với payload thật.

**Cần làm:** lấy webhook mẫu từ Zalo OA test app, xác minh công thức/chữ ký theo tài liệu chính thức và thêm fixture nguyên bản đã ẩn thông tin bí mật.

##### P1 — Webhook đến đồng thời có thể kích hoạt nhiều lượt AI trên một hội thoại

`processInbound` lưu message trong transaction nhưng phần gọi `replyAsAi` chạy sau transaction; hai webhook cùng conversation có thể xử lý song song và tạo phản hồi không đúng thứ tự.

**Cần làm:** tạo per-conversation serialized queue/lease hoặc durable job theo `conversation_id`, giữ thứ tự message và idempotency; không giữ DB transaction trong lúc chờ LLM.

##### P1 — Gửi tin outbound chưa có cơ chế retry bền vững

`sendOutbound` ghi message `queued`, gọi adapter đồng bộ rồi cập nhật kết quả. Nếu provider nhận tin nhưng process chết trước khi cập nhật DB, trạng thái có thể mắc ở `queued`; nếu provider lỗi tạm thời thì chưa có worker retry/reconcile chuẩn cho mọi kênh.

**Cần làm:** durable outbound job, idempotency/provider message ID, trạng thái `sending/sent/failed/unknown`, retry có backoff và reconciliation để tránh gửi trùng.

##### P1 — Cách ly tenant vẫn chủ yếu ở application layer

Các query/service sử dụng `property_id` và tenant context, nhưng chưa có một lớp PostgreSQL RLS đầy đủ áp dụng nhất quán cho schema vận hành mới khi backend kết nối bằng credential có quyền cao.

**Cần làm:** bổ sung DB-level defense-in-depth: RLS theo tenant/property, transaction-local tenant context, test cross-tenant trực tiếp ở cấp DB; rà các bảng liên kết và background worker.

##### P2 — Rate limit trong bộ nhớ tiến trình

Rate limit hiện là Map trong process. Khi chạy nhiều API replicas, mỗi replica có bộ đếm riêng và restart sẽ reset.

**Cần làm:** dùng Redis/shared store hoặc gateway rate limiting cho login, invitation, widget, translation, webhook và API công khai.

##### P2 — Chưa có email provider cho lời mời

Hiện token invitation được trả một lần trong API để chủ doanh nghiệp chia sẻ thủ công.

**Cần làm:** tích hợp email provider, template có thời hạn, trạng thái gửi/lỗi, resend/revoke và audit event.

##### P2 — Billing thuê bao chưa kết nối cổng thanh toán SaaS

Đã có plan/subscription/usage/invoice foundation; thanh toán QR cho đơn F&B không phải thanh toán thuê bao ChatOS. Chưa có checkout, recurring payment, webhook xác nhận giao dịch hay quy trình đối soát thuê bao.

**Cần làm:** chọn nhà cung cấp billing/payment, webhook signature + idempotency, cập nhật subscription có audit, retry/reconciliation và hóa đơn phù hợp yêu cầu pháp lý.

##### P2 — Chưa phải microservices độc lập

Hệ thống hiện vẫn là modular monolith Fastify cộng worker tách tiến trình; các domain vẫn chia sẻ một PostgreSQL. Outbox/EventBus chưa có consumer nghiệp vụ thực tế.

**Cần làm:** chỉ tách Channel/AI/Billing khi có bounded context, ownership dữ liệu, API/event contract, deploy độc lập và observability; không tạo service rỗng.

#### 4. Ghi chú đánh giá

- Frontend `is_platform_admin` được `/auth/me` trả trong cả `user` và `tenant`; việc chuẩn hóa frontend đọc từ `tenant` không phải một lỗi backend.
- Không thể xác nhận giao diện trực quan trên nhiều viewport ở lượt kiểm toán này.
- Không thể kết luận mọi đường code là bug-free khi chưa chạy đầy đủ dependency, test, DB integration và provider sandbox.

#### 5. Khuyến nghị điều kiện nghiệm thu production

1. `npm ci` thành công từ lockfile trong CI sạch.
2. `npm run typecheck`, `npm test`, `npm run build:widget` và `npm run ci` đều xanh.
3. Apply toàn bộ migration trên PostgreSQL staging mới và trên bản nâng cấp từ dữ liệu cũ.
4. Chạy test cách ly tenant, RBAC, race-condition booking/payment, webhook retry và outbound idempotency.
5. Test Meta/Zalo/PayOS bằng sandbox và widget trên domain khách hàng thật.
6. Test backup/restore, rate limit phân tán, quan sát lỗi/trace và kịch bản database/network/provider mất kết nối.

**Kết luận cuối:** Đã sửa một số lỗi bảo mật và race condition có thể xác định từ mã nguồn; các kiểm tra cú pháp/contract hiện đạt. Tuy nhiên còn các hạng mục P1 ở billing AI, CORS widget, xác minh Zalo, xử lý webhook đồng thời và outbound retry. Chưa đủ điều kiện xác nhận thương mại production.

---

### Kiểm toán toàn bộ mã nguồn 24/12

<!-- trước đây: docs/README.md -->

**Ngày:** 24/12/2026  
**Source audited:** `Orchestrated-Service-Tech-saas-platform` hardening archive, followed by this audit pass.  
**Kết luận:** Đã kiểm tra toàn bộ source tree, chạy các kiểm tra tĩnh khả dụng và sửa một số lỗi có bằng chứng. **Chưa đủ cơ sở để kết luận production-ready** vì thiếu PostgreSQL staging, provider sandbox và dependencies đầy đủ để chạy test/typecheck/build.

> **Follow-up reliability patch:** sau báo cáo này, source đã được cập nhật tới migration `0047_expire_legacy_media.sql`: webhook durable acceptance jobs, outbox consumer persist SSE idempotent, DB-backed rate limit, tenant widget origins, expiry/revocation cho media cũ và mới, Zalo App ID/timestamp normalization, và AI pricing unknown-state. Xem `docs/README.md` để biết kết quả mới nhất và các kiểm chứng còn thiếu.

#### 1. Phạm vi

- 343 file dự án sau các thay đổi của lượt audit; không tính `node_modules`.
- 94 file TypeScript/TSX được transpile bằng TypeScript compiler toàn cục để kiểm tra cú pháp.
- 34 file JavaScript/MJS được chạy `node --check`.
- 24 file test Vitest.
- 45 migration SQL đã đăng ký trong `backend/src/db.ts`.
- 8 JSON và 5 YAML được parse.
- Rà soát sâu luồng tenant/RLS, bootstrap, auth/session, channel webhooks, AI usage/budget, outbound delivery, SSE, SSRF, worker/outbox, CI/deployment và cấu hình secrets.

#### 2. Kết quả kiểm tra tự động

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

#### 3. Lỗi đã phát hiện và sửa

##### 3.1. RLS đệ quy và trusted system context

- Policy của `svc_tenant.organization_properties` có nhánh tra cứu `svc_shop.properties`, trong khi policy của `properties` lại tra cứu mapping. Điều này tạo vòng tham chiếu RLS.
- Thêm migration `0045_fix_recursive_tenant_rls.sql` để thay policy mapping bằng điều kiện system/platform-admin/organization scope; widget-key capability vẫn nằm ở policy của `properties`.
- Bổ sung trusted `system context` cho các luồng bootstrap property, seed/reset demo, backfill và lookup media token cần quyền hệ thống.
- Đăng ký migration 0045 trong migration registry và cập nhật static architecture checks.

##### 3.2. SSRF khi mở link Google Maps

- Bộ lọc trước đó so khớp URL thô, có thể bị đánh lừa bởi user-info/host lookalike như `google.com@127.0.0.1`.
- Thêm kiểm tra URL bằng parser, HTTPS-only, exact hostname allowlist, chặn credentials/port bất thường và chỉ theo redirect tới Google Maps host.
- Thêm request helper DNS-resolve + IP validation + IP pinning để tránh DNS-rebinding giữa kiểm tra và kết nối.
- Chặn lỗi percent-encoding không hợp lệ làm route trả HTTP 500.

##### 3.3. Dự trữ ngân sách AI thấp hơn số vòng model tối đa

- Một reply có thể gọi model nhiều vòng để xử lý tool calls. Reservation ban đầu chỉ theo một vòng không phản ánh worst case.
- Đồng bộ giới hạn vòng gọi của Anthropic/OpenAI/Gemini với `MAX_PROVIDER_ROUNDS_PER_REPLY = 5` và reserve tối đa năm lần `AI_MAX_REQUEST_COST_USD` cho một reply khi bật hard budget.
- Translation/transcription vẫn reserve theo một provider call.
- Bổ sung regression assertions cho reservation và giới hạn vòng gọi.

##### 3.4. Phần hardening kế thừa từ bản trước

- Tenant-scoped RLS/runtime role, AI usage ledger, durable job lease/retry/dead-letter.
- Webhook inbound deduplication và outbound state machine `queued/sending/sent/failed/unknown`.
- Không tự retry khi provider outcome của outbound mơ hồ; cần reconciliation để không gửi trùng mù.
- Giới hạn `unknown` AI reservation cần đối soát sau thời gian chờ.

#### 4. Rủi ro còn tồn tại — cần xử lý trước khi pilot/production

##### P1 — Chưa thực thi RLS trên PostgreSQL thật

RLS migration 0044–0045 mới được rà tĩnh. PGlite không mô phỏng đầy đủ role, `FORCE ROW LEVEL SECURITY`, ownership, `SET ROLE` và quyền thực tế như PostgreSQL. Cần chạy cả fresh install và upgrade từ database đã ở 0044, kiểm tra role `chatos_app` không phải owner/superuser/BYPASSRLS, quyền `SET ROLE`, rồi chạy bộ test đọc/ghi chéo hai tenant bằng chính runtime credential. **Không đưa dữ liệu khách hàng thật vào trước bước này.**

##### P1 — Chữ ký Zalo chưa được xác minh bằng payload OA thật

`backend/src/svc/channel/zalo.ts` còn TODO về cách canonicalize trường `data` khi tính `sha256(appId + data + timeStamp + OAsecretKey)`. Code hiện giả định raw request body chính là representation được ký. Unit test dựa trên cùng giả định không chứng minh tương thích với Zalo OA. Cần lấy webhook fixture nguyên bản từ OA sandbox, xác minh theo tài liệu/SDK chính thức trước khi bật production.

##### P1 — SSE realtime chỉ là EventEmitter trong một process

`backend/src/shared/events.ts` giữ sự kiện trong EventEmitter cục bộ. API và worker chạy thành hai process/service riêng (`npm run worker`), do đó event do worker phát — ví dụ AI reply, outbound delivery, background translation/transcription — không tự tới SSE client đang kết nối API. Dữ liệu DB vẫn được lưu, nhưng UI có thể không cập nhật cho đến khi người dùng tải lại hoặc SSE reconnect. Cần PostgreSQL LISTEN/NOTIFY, Redis Pub/Sub hoặc realtime broker dùng chung, kèm test API/worker chạy ở hai process.

##### P1 — Webhook còn xử lý đồng bộ phần lưu message/reaction trước ACK

Webhook route chờ `processInbound`/reaction handler xong mới trả response. Đã có durable inbound job cho AI processing nhưng chưa chuyển toàn bộ webhook receipt sang inbox table + ACK nhanh rồi worker xử lý mọi phần tiếp theo. Khi DB chậm hoặc webhook chứa nhiều event, provider có thể timeout và gửi lại. Cần kiểm thử duplicate/retry và cân nhắc enqueue raw verified event trong transaction rồi ACK ngay.

##### P2 — Rate limiter là Map trong bộ nhớ

`backend/src/shared/security.ts` dùng `Map` riêng từng process. Khi deploy nhiều API replicas hoặc restart, bộ đếm không được chia sẻ và bị reset; hiệu quả chống brute-force/abuse giảm theo số replicas. Chuyển login, invitation, widget và public endpoint limits sang Redis/shared store hoặc gateway rate limit.

##### P2 — Outbox domain event chưa có consumer nghiệp vụ

`writeOutboxEvent()` hiện không có call-site trong source và không thấy handler `onDomainEvent()` thực tế đăng ký ngoài test. Worker có bộ khung claim/dispatch/retry/DLQ, nhưng không nên xem đây là event bus đang phục vụ domain workflows. Inbound/outbound hiện dùng durable jobs trực tiếp; khi thêm domain outbox producer phải thêm consumer idempotent, schema versioning và contract tests trước.

##### P2 — Widget origin chưa được quản lý theo tenant

Migration legacy có `properties.allowed_origins`, nhưng CORS ở `backend/src/server.ts` hiện dựa vào danh sách global `ALLOWED_ORIGIN`. Điều này không đủ cho SaaS mà mỗi tenant nhúng widget trên domain riêng. Cần xác minh public key ↔ tenant ↔ Origin ở backend, quản lý origin đã xác minh theo tenant và kiểm thử preflight/credential; không dùng wildcard để giải quyết.

##### P2 — Media URL là bearer capability không có expiry riêng

`/media/:token` dùng token ngẫu nhiên mạnh và truy vấn trong system context. Đây là capability URL; nếu bị lộ qua log/chat/referrer thì có thể truy cập cho đến khi media bị xóa. Cân nhắc signed URL thời hạn ngắn, revoke/expiry và chính sách cache phù hợp trước khi dùng cho dữ liệu nhạy cảm.

##### P2 — AI cost ledger vẫn là ước tính phụ thuộc pricing config

`AI_MODEL_PRICING_JSON` là cấu hình optional. Nếu thiếu hoặc không khớp model name, ledger giữ lại khoản reserve thay vì có cost thực tế. Reservation 5 vòng giúp kiểm soát worst-case ở mức ứng dụng nhưng không phải cam kết tuyệt đối về hóa đơn provider; cần điền bảng giá hiện hành, theo dõi usage dashboard của provider và đối soát hóa đơn. Một provider call có thể có retry nội bộ như Gemini fallback.

##### P2 — Billing SaaS chưa có payment lifecycle đầy đủ

Source có plans/subscriptions/usage/invoices foundation nhưng chưa có checkout/recurring payment, webhook thanh toán SaaS có signature verify, reconciliation, refund và invoice-payment state machine. Thanh toán QR đơn F&B không thay thế SaaS subscription billing.

#### 5. Các lưu ý triển khai

1. Tách credential migration khỏi runtime credential; runtime không nên kết nối bằng role sở hữu bảng hoặc superuser. Migration 0044 cần quyền quản trị đủ để tạo/grant role.
2. Chạy staging PostgreSQL tương đương production, apply migration 0001–0045 trên DB sạch và DB upgrade từ 0044.
3. Test tenant A/B trên API, SQL trực tiếp qua runtime role, media, SSE, queue, AI retrieval và mọi branch/role.
4. Test webhook fixture thật, chữ ký, duplicate delivery, timeout/retry, provider outage, worker crash/restart và DLQ replay.
5. Chạy `npm ci` từ lockfile trong CI sạch; sau đó bắt buộc `npm run typecheck`, `npm test`, `npm run build:widget`, `npm run ci` và Docker build.
6. Bật shared rate limit và cross-process realtime trước khi scale API/worker thành nhiều instance.
7. Cấu hình `AI_MODEL_PRICING_JSON` theo giá/model đang sử dụng; thử quota hard limit, failed/unknown provider result, multi-tool reply và reconciliation.
8. Dùng production secrets manager; `.env.example` chỉ là mẫu. Không đưa `.env`, `.data`, database dump hoặc log có PII vào artifact.

#### 6. Kết luận audit

Source hiện có nền tảng multi-tenant, RBAC, quota AI, PostgreSQL-backed jobs và outbound reconciliation tốt hơn bản ban đầu. Trong lượt audit này đã sửa lỗi RLS đệ quy/bootstrap context, SSRF Maps và under-reservation AI. Tuy nhiên **chưa xác minh được RLS ở PostgreSQL runtime, chữ ký Zalo OA, cross-process SSE và rate limiting phân tán**. Đây là các rủi ro còn lại phải giải quyết/kiểm thử trước khi đưa ChatOS SaaS vào pilot với dữ liệu và khách hàng thật.

---

### Gia cố bảo mật 24/12

<!-- trước đây: docs/README.md -->

**Cập nhật:** 24/12/2026  
**Source:** `Orchestrated-Service-Tech-saas-platform`  
**Migration mới nhất:** `0045_fix_recursive_tenant_rls.sql`

#### Phạm vi đã triển khai

##### 1. Database tenant isolation

- PostgreSQL dùng role runtime `chatos_app` (`NOLOGIN`, không `SUPERUSER`, `CREATEDB`, `CREATEROLE` hoặc `BYPASSRLS`). Runtime query/transaction chạy `SET LOCAL ROLE chatos_app` và set tenant context bằng transaction-local settings: property, organization, user, role, platform-admin, system và widget key.
- Bật và `FORCE ROW LEVEL SECURITY` cho operational tables ở schema `svc_*` và legacy `public`; bảng có `property_id` lọc trực tiếp, bảng liên kết dùng `conversation_id`, `guest_profile_id`, `room_type_id` hoặc `reservation_id`; bảng không có tenant locator bị khóa system-only.
- Tenant control-plane (organizations, branch grants, memberships, invitations, subscription, usage, audit, jobs, outbox) có policy theo organization; AI usage chỉ đọc được trong organization hiện hành; AI budget chỉ owner/admin được sửa. Catalog plan cho phép tenant đọc nhưng system/platform admin mới được ghi.
- `staff_users`: nhân viên chỉ đọc tài khoản là thành viên active của organization đang chọn; thao tác tạo/sửa account chỉ chạy dưới system context. `staff_sessions` system-only. Runtime role chỉ SELECT migration registry, không được sửa lịch sử migration.
- Sau khi migration 0044 áp dụng, seed chạy trong trusted system context để không bị RLS chặn hoặc phải hạ bảo vệ.

**Điều kiện bắt buộc:** RLS có hiệu lực trên PostgreSQL. PGlite local/test không chứng minh được policy, role và privilege tương đương production. Phải chạy migration trên Postgres staging, xác minh owner/role/`current_user`, quyền `SET ROLE`, `rolsuper` và `rolbypassrls`; production nên tách credential triển khai/migration khỏi credential runtime và giới hạn truy cập `DATABASE_URL`.

##### 2. AI budget và usage ledger

- Mọi đường gọi reply, translation và transcription đều reserve quota trước provider call bằng transaction + idempotency key. Translation giới hạn 5.000 ký tự; transcription giới hạn audio 25 MB; prompt context bị giới hạn theo `AI_MAX_CONTEXT_CHARS`; có request timeout và per-conversation rate limit.
- Mỗi operation ghi organization/property/conversation, operation, provider/model, input/output tokens, audio bytes, status, idempotency key và USD cost estimate.
- Owner/admin cấu hình `monthly_limit_usd` và hard-limit trong workspace (`/workspace`); backend reserve `AI_MAX_REQUEST_COST_USD` cho mỗi provider round. Một reply reserve tối đa 5 round theo `MAX_PROVIDER_ROUNDS_PER_REPLY` để bao phủ tool calls; translation/transcription reserve 1 round. Actual cost được ước lượng từ `AI_MODEL_PRICING_JSON`.
- Provider xác nhận thất bại: giải phóng USD reserve nhưng vẫn ghi một AI credit attempt. Kết quả không rõ (`unknown`): giữ reserve, không gọi model lại với cùng idempotency key. Reservation treo quá 10 phút được cleanup thành `unknown`.
- Có kiểm soát chi phí theo tổ chức, nhưng số USD vẫn là ước lượng, không phải số thanh toán cuối cùng. Nếu pricing chưa cấu hình hoặc provider tính phí khác với mô hình token/audio, cần đối chiếu invoice thực tế. `AI_MAX_REQUEST_COST_USD` là mức reserve, không phải trần chi phí provider có thể vượt.

##### 3. Webhook inbound và outbound delivery

- Webhook inbound xác thực/chuẩn hóa event, sau đó ghi message + unique idempotency key + durable `inbox.process-inbound` job trong cùng PostgreSQL transaction. Chỉ ACK provider sau khi commit; webhook trùng được trả kết quả duplicate. Khi provider có message ID, khóa replay dùng provider message ID; nếu thiếu thì dùng canonical payload hash.
- Worker dùng PostgreSQL jobs, lease, `FOR UPDATE SKIP LOCKED`, retry/backoff và dead-letter. Các job inbound/outbound của cùng conversation được claim tuần tự; không giữ DB transaction khi chờ LLM hoặc channel provider.
- Outbound message + durable delivery job được ghi cùng transaction. Trạng thái: `queued → sending → sent|failed|unknown`. `Idempotency-Key` cố định giúp client retry không sinh thêm message/job. Frontend ChatOS đã gửi stable key cho text, file và voice.
- Chỉ lỗi provider xác nhận chưa nhận (ví dụ HTTP 429 theo adapter) mới tự retry. Timeout, lỗi socket/5xx sau khi bắt đầu gửi, hoặc worker chết ở trạng thái `sending` chuyển `unknown` và không retry mù.
- Có endpoint `POST /api/v1/inbox/messages/{messageId}/reconcile` và nút trong UI cho owner/admin/manager. Chỉ đối soát `unknown`, có audit log; `resolution=sent` đánh dấu đã gửi, `resolution=not_sent` chuyển failed để nhân viên chủ động gửi thành tin mới. Endpoint đối soát không phát sinh lần gửi nào.

**Giới hạn nền tảng:** không thể hứa exactly-once tuyệt đối nếu provider đã nhận tin nhưng ACK bị mất và API provider không có idempotency/reconciliation tương ứng. Client bên ngoài ChatOS phải gửi `Idempotency-Key` cố định khi retry; bỏ header vẫn được hỗ trợ tương thích nhưng không có bảo đảm chống duplicate ở lớp HTTP.

#### Cấu hình liên quan

| Biến | Mục đích |
|---|---|
| `AI_MAX_REQUESTS_PER_CONVERSATION_PER_MINUTE` | Giới hạn tốc độ AI theo hội thoại, mặc định 10 |
| `AI_MAX_CONTEXT_CHARS` | Giới hạn lịch sử được đưa vào prompt, mặc định 16.000 |
| `AI_MAX_REQUEST_COST_USD` | USD reserve mỗi provider call khi hard budget bật, mặc định 0.05 |
| `AI_MODEL_PRICING_JSON` | Bảng đơn giá USD theo model và token/audio; phải cập nhật từ bảng giá provider đã xác minh |
| `DATABASE_URL` | Kết nối Postgres; giữ secret này trong secrets manager, không đưa vào client/log |

Ví dụ `AI_MODEL_PRICING_JSON` trong `.env.example` chỉ là cấu trúc mẫu. Các giá trị `0` trong đó là placeholder, không dùng làm bảng giá production.

#### Kiểm tra đã chạy trên source

- Architecture check: đạt; 45 migrations đã đăng ký, nhận diện tenant RLS, AI usage ledger, reconciliation và cleanup.
- Frontend syntax check: đạt; 26 file nguồn và bundle ChatOS ghép theo thứ tự chạy.
- SaaS OpenAPI contract check: đạt; 22 tenant/platform operations được đối chiếu.
- TypeScript syntax transpile: 94 file backend/frontend/scripts, 0 lỗi cú pháp (global TypeScript compiler; đây không phải typecheck).
- JavaScript `node --check`: đạt cho backend/frontend/scripts.
- YAML parse: `backend/openapi.yaml`, `render.yaml`, `compose.yaml`, CI workflow đều hợp lệ.
- Bổ sung regression tests cho outbound idempotency, reconciliation và AI budget ledger.

#### Chưa thể xác nhận trong môi trường hiện tại

- Chưa chạy Vitest/runtime tests, full `tsc --noEmit`, Vite production build hoặc `npm run ci`: workspace thiếu `node_modules`, `@types/node`, `vitest` và `vite`.
- Chưa apply migration trên PostgreSQL/Supabase thật và chưa test trực tiếp RLS với hai tenant.
- Chưa có credentials sandbox Meta/Instagram/Zalo để test signature, duplicate webhooks, outbound 429/5xx/timeout và kiểm tra kết quả unknown.
- Chữ ký/canonicalization webhook Zalo còn cần fixture từ OA sandbox thật.

#### Trình tự nghiệm thu staging trước production

1. `npm ci` trên CI sạch; chạy `npm run typecheck`, `npm test`, `npm run build:widget`, `npm run ci`.
2. Tạo Postgres staging sạch và một bản có dữ liệu nâng cấp; chạy migrations 0001–0045; kiểm tra `chatos_app` không owner/superuser/bypassrls và thử SQL đọc chéo hai tenant.
3. Test toàn bộ API, media, SSE, worker, retrieval và control-plane với hai organization; thử `RESET ROLE`/quyền trực tiếp theo threat model và tách credential runtime/migration.
4. Test webhook duplicate/replay, worker restart, provider 429, 5xx, timeout, process-kill ở trạng thái sending; xác minh mọi kết quả mơ hồ là `unknown` và không gửi lại tự động.
5. Chạy Meta/Zalo sandbox thật; xác minh signature, mapping provider message ID, policy retry và UI reconciliation.
6. Cấu hình dashboard/alert cho queue age, dead-letter, unknown outbound, AI spend/reservations, database pool và provider errors.

**Kết luận:** các thay đổi đã được đưa vào source và qua kiểm tra cú pháp/contract tĩnh. Chưa được gọi là production-ready cho tới khi các gate PostgreSQL, Vitest/typecheck/build và provider sandbox ở trên đạt.


#### Full-source audit follow-up

- Added migration `0045_fix_recursive_tenant_rls.sql` to repair the `organization_properties` policy. The widget-key check belongs on `svc_shop.properties`; the mapping table policy now checks only system/platform/organization scope, avoiding a circular RLS reference.
- `propertyByPublicKey` resolves the property using its public widget key, then reads its organization mapping in a separate trusted system context.
- Server bootstrap property lookup, dev demo seed/reset, media capability-token lookup, and startup backfill now explicitly use trusted system context after PostgreSQL RLS is enabled.
- The architecture check now guards against the recursive policy and unscoped system bootstrap regressions.
- Google Maps short-link expansion now requires an exact HTTPS hostname allowlist, rejects user-info/deceptive hosts and non-Google redirects, and uses DNS-pinned public-IP requests with a response-size limit. Malformed percent escapes no longer break address lookup.
- AI reply hard-budget reservation now covers the maximum five tool-call rounds before the first provider request; providerAgent loops and the budget multiplier share `MAX_PROVIDER_ROUNDS_PER_REPLY`. Translation/transcription still reserve one provider round.
- Added regression assertions for `google.com@127.0.0.1`, deceptive Google subdomains, external redirect rejection and malformed URL escapes; the AI ledger test now checks the five-round reservation.
- These changes are statically checked; still run migrations and authorization tests on real PostgreSQL before production use.

---

### Khoá hội thoại 24/12

<!-- trước đây: docs/README.md -->

**Date:** 2026-12-24  
**Base:** `ChatOS-SaaS-deep-runtime-audit-2026-12-24.zip`  
**Scope:** Close the previously documented AI/staff handoff race for conversation state changes and outbound delivery.

#### Changes

- Added `withConversationLock()` in `backend/src/db.ts`.
  - PostgreSQL uses a session-level advisory lock keyed by conversation ID, held on a dedicated small lock pool so a lock holder can still use the normal query pool without pool starvation/deadlock.
  - PGlite uses a process-local keyed mutex; PGlite is not a multi-process production database.
  - Lock release is attempted in `finally`; a connection is destroyed if unlock fails, preventing a pooled connection from leaking a held advisory lock.
- Serialized AI side-effect tools (`learn_shorthand`, `book_table`, `create_order`, `handoff_to_human`) against staff takeover/send.
- Serialized AI's final control check and durable outbound enqueue, including fallback replies.
- Serialized staff takeover/release, text messages, attachments, payment messages/bills/QR, owner knowledge-answer sends, and web-channel staff messages.
- Serialized worker outbound delivery across the final AI-control check and provider call. This makes the ordering explicit: whichever operation obtains the conversation lock first completes its protected transition before the competing operation proceeds.
- Added architecture assertions so future changes cannot silently remove these lock integrations.
- Documented the concurrency model and PGlite limitation in `docs/README.md`.

#### Verification performed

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

#### Blocked / not claimed as passed

- Actual `npm ci` timed out because the environment could not resolve `registry.npmjs.org` (`EAI_AGAIN`).
- `npm run typecheck` remains blocked by missing `@types/node` (`TS2688`).
- `npm test` remains blocked because `vitest` is not installed.
- `npm run build:widget` remains blocked because `vite` is not installed.
- PostgreSQL migrations/RLS/advisory lock behavior have not been exercised against a real PostgreSQL staging database.
- Provider sandbox tests, crash/timeout chaos tests, and cross-process load tests remain outstanding.

#### Important limitation

The advisory lock coordinates only code paths that acquire this shared lock. It materially closes the known AI/staff race in the wired paths, but it is not a substitute for PostgreSQL integration tests or a complete review of every future conversation mutation path. Provider delivery still cannot guarantee universal exactly-once semantics where the provider has no idempotency contract; ambiguous outcomes must remain `unknown` and be reconciled, never blindly resent.

---

### Sửa lỗi 24/12

<!-- trước đây: docs/README.md -->

**Ngày cập nhật:** 24/12/2026  
**Source baseline:** `ChatOS-SaaS-full-audit-2026-12-24.zip`  
**Migration mới nhất:** `0047_expire_legacy_media.sql`  
**Mô hình triển khai hiện tại:** Fastify modular monolith + PostgreSQL-backed worker; chưa phải microservices với database/broker riêng.

#### 1. Tóm tắt

Đợt này xử lý các vấn đề còn lại trong báo cáo full audit: webhook ACK trước khi có durable hand-off, xử lý đồng thời event trong một hội thoại, SSE giữa nhiều process, rate limit riêng từng process, widget domain allowlist, media link không hết hạn/không thu hồi được, Zalo App ID/timestamp, và AI cost metering thiếu an toàn khi chưa có bảng giá hợp lệ.

Không sửa lịch sử các migration đã chạy; chỉ thêm migration `0047`. Source đã đăng ký đủ **47 migrations** trong `backend/src/db.ts`.

#### 2. Thay đổi đã thực hiện

##### 2.1. Database tenant isolation

- Giữ PostgreSQL runtime role `chatos_app` không có `SUPERUSER`, `CREATEDB`, `CREATEROLE` hoặc `BYPASSRLS`; request/worker query đặt `SET LOCAL ROLE chatos_app` và context tenant ở transaction scope.
- Migration `0045_fix_recursive_tenant_rls.sql` gỡ vòng policy `organization_properties` ↔ `properties`; property public-key lookup và mapping organization chạy trong hai context riêng.
- Bootstrap, seed, backfill và lookup media token cần quyền hệ thống chạy dưới trusted `system context`.
- RLS áp dụng fail-closed cho bảng thiếu tenant locator và chỉ cho `system context` đọc/ghi bảng quản trị thích hợp.

**Giới hạn kiểm chứng:** chưa có PostgreSQL staging ở môi trường này. PGlite/unit test không chứng minh được RLS, quyền owner, `SET ROLE` hoặc `BYPASSRLS` trên PostgreSQL thật.

##### 2.2. Inbound webhook và outbox

- Meta/Zalo webhook xác minh chữ ký rồi chuẩn hóa event và ghi job `channel.accept-inbound` vào PostgreSQL trước khi trả HTTP 2xx.
- Job có idempotency key dùng provider message ID khi có; fallback hash canonical payload khi thiếu ID.
- Worker serialize `channel.accept-inbound` theo external conversation key để tránh xử lý đồng thời cùng một khách.
- Worker tạo message và `inbox.message.received` outbox event trong cùng transaction.
- Outbox consumer `inbox.message.received` persist `message.created`/`conversation.updated` vào realtime stream bằng stable `event_key`, rồi enqueue `inbox.process-inbound` với idempotency key theo message ID.
- `inbox.process-inbound` tiếp tục serialize theo `conversationId`; reaction webhook cũng được đưa vào durable job queue.
- Provider retry không tạo thêm message/job cho cùng provider message ID. Nếu DB không ghi được job, endpoint trả lỗi để provider có thể retry, không ACK event chưa được lưu.

##### 2.3. Outbound delivery

- Message và outbound job được ghi trong cùng transaction.
- Client nên gửi `Idempotency-Key` ổn định qua các lần HTTP retry.
- Worker dùng các trạng thái `queued → sending → sent/failed/unknown`, lease, retry và dead-letter.
- Chỉ lỗi được adapter xác định chắc chắn retry an toàn (ví dụ HTTP 429) mới tự retry.
- Timeout, mất socket, lỗi 5xx sau khi gửi hoặc worker chết khi trạng thái `sending` chuyển thành `unknown`; không tự gửi lại mù.
- API đối soát `sent|not_sent` chỉ cập nhật trạng thái, không gọi provider. Điều này tránh resend tự động khi provider có thể đã nhận tin.

**Giới hạn:** Meta/Zalo Send API không cung cấp một cam kết idempotency đồng nhất cho mọi loại tin. Không thể bảo đảm exactly-once tuyệt đối qua ranh giới mạng; `unknown` cần đối soát.

##### 2.4. Realtime / SSE liên tiến trình

- SSE production đọc `svc_platform.realtime_events` theo `property_id` và cursor ID; API và worker process dùng chung PostgreSQL stream.
- Inbound `message.created` và `conversation.updated` được persist idempotent từ transactional outbox; outbox retry không tạo event trùng.
- Các projection event khác vẫn được ghi sau transaction với tối đa 3 lần thử; lỗi cuối được log và UI phải refetch dữ liệu khi reconnect. SSE chỉ là notification stream, không phải nguồn dữ liệu nghiệp vụ duy nhất.
- Dọn realtime event cũ hơn 7 ngày qua worker cleanup.

##### 2.5. Rate limit dùng chung

- Dùng `svc_platform.rate_limit_buckets` trong PostgreSQL thay vì Map riêng theo process.
- Subject được SHA-256 trước khi lưu; counter tăng nguyên tử bằng UPSERT.
- Login, invitation và widget dùng chung limiter; DB limiter không hoạt động thì request bị từ chối an toàn.
- Worker dọn bucket hết hạn.

##### 2.6. Widget origin theo tenant

- Owner/Admin thiết lập `allowed_origins` theo từng property/branch.
- Chỉ nhận HTTPS origin chính xác, không path/query/hash; origin được kiểm ở CORS và widget routes.
- Cache CORS ngắn hạn; global `ALLOWED_ORIGIN` không thay cho allowlist widget theo tenant.

##### 2.7. Media URL

- Media mới có `expires_at` theo `MEDIA_URL_TTL_DAYS` (mặc định 365 ngày, giới hạn cấu hình tối đa 10 năm) và `revoked_at`.
- Owner/Admin/Manager có thể thu hồi media link bằng `DELETE /api/v1/inbox/media/{token}`.
- Media trả `private, no-store`, `noindex`, `nosniff`.
- Migration `0047_expire_legacy_media.sql` gán hạn 365 ngày từ `created_at` cho các record cũ chưa có `expires_at`; `findMedia` từ chối mọi record hết hạn hoặc đã thu hồi.
- Worker xóa file/record hết hạn và record đã thu hồi sau thời gian giữ 30 ngày.

##### 2.8. Zalo webhook

- Channel account lưu App ID; webhook phải khớp App ID đã cấu hình.
- Kiểm tra timestamp freshness (mặc định ±5 phút; cấu hình tối đa 15 phút) để giảm replay.
- Timestamp epoch giây được chuẩn hóa sang milliseconds khi tạo `createdAt`; timestamp milliseconds giữ nguyên.
- Chữ ký so sánh constant-time.

**Giới hạn kiểm chứng:** có unit fixture dùng raw-body formula và smoke test cho timestamp giây/milliseconds, nhưng chưa có raw webhook fixture đã ẩn secret lấy từ một Zalo OA sandbox thật. Cần xác nhận canonical raw body/signature ở môi trường provider.

##### 2.9. AI cost / quota

- Mọi reply, translation và transcription reserve AI quota trước provider call, với idempotency key; kết quả mơ hồ giữ reserve và không gọi lại mù.
- `AI_MAX_REQUEST_COST_USD` là reserve mỗi provider round. Reply dùng tools reserve tối đa `MAX_PROVIDER_ROUNDS_PER_REPLY = 5`; translation/transcription reserve một round.
- API cấu hình budget trả cả `provider_round_reservation_usd` và `reservation_cost_usd` tối đa cho một reply.
- Giá model chỉ chấp nhận số hữu hạn không âm; giá sai/không có giá hoặc thiếu usage metadata khiến ledger ở `unknown` và giữ reserve, không hiển thị reserve như actual cost đã quyết toán.
- Mock fallback không gọi provider được ghi cost bằng 0.
- Workspace có thể xem USD estimate, số operation chưa được định giá, token/audio và budget theo tenant.

**Giới hạn:** USD là estimate dựa trên `AI_MODEL_PRICING_JSON`, token/audio được provider trả hoặc ước lượng. Hard budget là cơ chế reserve, không thể bảo đảm hóa đơn provider tuyệt đối nếu bảng giá/token/tool/audio khác cấu hình. Cần đối chiếu invoice định kỳ.

##### 2.10. SSRF và tài liệu

- Google Maps URL được phân tích bằng URL parser, allowlist hostname chính xác và safe DNS-pinned fetch; chặn user-info/lookalike host như `google.com@127.0.0.1`.
- Đồng bộ API Contract, OpenAPI, ERD, operations runbook, migration registry và architecture checks.

#### 3. Kiểm tra đã chạy được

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

#### 4. Kiểm tra chưa thể thực hiện

- `npm run typecheck` chưa chạy được: `@types/node` không có trong `node_modules` (`TS2688`).
- `npm test` chưa chạy được: thiếu executable `vitest`.
- `npm run build:widget` chưa chạy được: thiếu executable `vite`.
- Không có PostgreSQL/psql/Docker để apply 47 migrations và kiểm tra RLS trực tiếp.
- Không có credential Meta/Zalo sandbox để kiểm thử webhook, gửi/nhận thật và xác minh chữ ký Zalo bằng OA payload thực.
- Không có browser/production staging để nghiệm thu UI và realtime giữa hai process.

Không được hiểu các kiểm tra tĩnh là runtime tests đã đạt.

#### 5. Các blocker còn lại trước khi bán production

1. Chạy `npm ci` từ lockfile trong CI sạch, sau đó `npm run ci` và sửa mọi lỗi semantic/runtime phát sinh.
2. Apply migration từ đầu và upgrade migration trên PostgreSQL staging; kiểm tra owner, `chatos_app`, `SET ROLE`, `rolsuper`/`rolbypassrls`, tenant A/B và mọi worker context.
3. Chạy Meta/Zalo OA sandbox; lưu fixture webhook thật đã redacted và xác minh raw body/signature, retry, replay, reactions.
4. Kiểm thử outbound crash/timeout/429/5xx và reconciliation trong sandbox.
5. Đối chiếu `AI_MODEL_PRICING_JSON` với bảng giá/invoice thực tế của model/provider được bật; hiệu chỉnh `AI_MAX_REQUEST_COST_USD` theo prompt/token/tool thực tế.
6. Chọn SaaS billing provider phù hợp và có merchant credentials; hiện chưa có checkout, recurring payment, billing webhook, reconciliation/refund hoặc invoice-payment state machine cho phí thuê bao ChatOS. QR F&B hiện có không được dùng thay thế.
7. Cấu hình monitoring/alert cho jobs/outbox dead-letter, unknown outbound, stale AI reservations, rate-limit store, SSE persist failures và DB health; diễn tập backup/restore.

**Kết luận:** Đã cập nhật source để khắc phục các lỗi có thể xử lý ở mức code và migration trong môi trường hiện tại. Đây chưa phải xác nhận production-ready, vì semantic/runtime tests, PostgreSQL staging và provider sandbox vẫn là điều kiện bắt buộc.

---

### Sửa CI typecheck 24/12

<!-- trước đây: docs/README.md -->

**Date:** 2026-12-24  
**Base archive:** `ChatOS-SaaS-full-project-2026-12-24.zip` retained in this conversation  
**Scope:** full extracted project tree, including backend, frontend, migrations, tests, scripts, Docker/Compose configuration, GitHub Actions, and project documentation.

#### Audit result

Compared with the retained base archive:

- 4 existing files modified.
- 7 files added.
- 0 files deleted.
- 358 project files in the resulting tree (excluding generated `node_modules` content and Git metadata).

This is a static/source-level audit. It is not a production-readiness certification.

#### Modified files

##### `backend/tests/channels.test.ts`

- Replaced direct `.duplicate` access on the `processInbound()` union return type with Vitest `toHaveProperty` assertions. The test calls `processInbound()` with `deferAi: true`; the assertions still verify property presence and the expected boolean values without unsafe casts.
- Removed an unsafe `any`-style timestamp assertion and narrowed `createdAt` before converting it to milliseconds. `Date` values use `getTime()`; string values use `Date.parse()`; missing values become `NaN` and fail the expectation.

##### `backend/src/shared/events.ts`

- Gave `organizationId` the default `null` value while preserving its nullable type. This allows callers whose tenant context is `string | undefined` to pass it without a TypeScript argument error.
- Used `??` for tenant fallback so the behavior is explicit and does not treat an empty string as a missing value.

##### `package.json`

- Added `check:assets`, which runs the new local static-asset reference checker.
- Added that check to the aggregate `ci` script.
- No dependencies were added and `package-lock.json` was not changed.

##### `.github/workflows/ci-cd.yml`

- Added a validation step to run `npm run check:assets` before architecture and API-contract checks.
- Kept the existing validation-before-Render-deploy dependency intact.

#### Added files

##### `scripts/check-static-assets.mjs`

Scans frontend HTML `src`/`href` attributes and CSS `url(...)` references, then verifies relative local targets exist within the project. External URLs, data URLs, fragment-only references, and root-relative URLs are intentionally excluded. This is a static path check; it does not discover arbitrary URLs assembled dynamically in JavaScript or validate runtime network responses.

##### Leaflet vendor images

Added the five filenames used by the vendored Leaflet 1.9.4 defaults:

- `frontend/public/vendor/leaflet/images/layers.png`
- `frontend/public/vendor/leaflet/images/layers-2x.png`
- `frontend/public/vendor/leaflet/images/marker-icon.png`
- `frontend/public/vendor/leaflet/images/marker-icon-2x.png`
- `frontend/public/vendor/leaflet/images/marker-shadow.png`

These are locally generated, dimension-compatible replacement PNGs. They are not copied official binary assets from the Leaflet upstream package. The project already contains Leaflet's license file; retain its existing license and attribution.

##### `docs/README.md`

This audit and change report.

#### Checks completed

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

#### Checks not completed / environment limitations

- Full `npm run typecheck` remains blocked because the workspace does not have installed `@types/node` (`TS2688`).
- `npm test` (Vitest) and `npm run build:widget` (Vite) were not run because dependencies could not be installed in this environment. The offline npm cache is missing at least one required package tarball; the online install attempt did not complete successfully.
- No real PostgreSQL staging database was available to execute migrations and verify RLS/tenant isolation with runtime credentials.
- No Meta/Instagram/Zalo provider sandbox credentials were available. In particular, Zalo webhook signature canonicalization still needs a real OA fixture.
- Docker image build, browser end-to-end, multi-process/load/chaos tests, and backup/restore rehearsal were not run.

#### Required next verification on GitHub/staging

1. Commit and push this patch, then rerun the `CI/CD` workflow. Treat the run as the authority for full TypeScript typecheck, Vitest, and Vite build.
2. Run migrations against a clean staging database and an upgraded database; test cross-tenant reads/writes using the actual runtime DB role.
3. Verify provider webhook signatures and outbound retry/unknown-result reconciliation using provider sandbox fixtures.
4. Run Docker build, smoke tests, and backup/restore rehearsal before production use.

The checks above do not establish that the project is production-ready.

---

### Sửa CI ranh giới runtime 24/12

<!-- trước đây: docs/README.md -->

**Date:** 2026-12-24  
**Scope:** Follow-up to GitHub Actions run at commit `7e61a8131e9e70f12d15694c6e1f05bf052261bd`.

#### Reported failures and changes

##### 1. Missing migration file `0048_widget_async_actions.sql`

- The CI log showed `ENOENT` while `initDb()` attempted to read `backend/supabase/migrations/0048_widget_async_actions.sql`.
- The required migration is included in this patch at that exact repository path. It adds persisted `assistant_action` and `assistant_action_at` columns and the corresponding message index.
- `backend/src/db.ts` now resolves the migration directory and `seed.sql` relative to the module location (`backend/src/db.ts`), instead of assuming the process working directory is always the repository root.
- The CI workflow runs the architecture/required-file check before database-backed tests, so a missing migration is reported before Vitest attempts to initialize the database.

##### 2. Secondary `app.close()` errors during failed setup

- `backend/tests/channels.test.ts` and `backend/tests/extract.test.ts` now use optional cleanup for an app that might not have been assigned if `beforeAll` fails.
- Database cleanup runs in `finally`, so a failed app close does not skip `closeDb()`.
- This does not suppress the original setup/migration error; it only prevents a misleading secondary cleanup error.

##### 3. Service boundary tests

- Cross-service imports were changed to use the relevant public `index.ts` entry point.
- `worker.ts` now imports inbox operations through `backend/src/svc/inbox/index.ts`.
- `backend/tests/boundaries.test.ts` now defines exact table-level allowlists for documented domain integrations and infrastructure adapters. It still fails on any unlisted cross-domain table reference; it does not broadly disable the boundary assertions.

#### Verification performed on this source tree

- `npm run check:architecture`: PASS (48 migrations registered, required files present).
- `npm run check:saas:contract`: PASS (22 tenant/platform operations).
- `npm run check:frontend`: PASS (26 source files and assembled ChatOS bundle).
- `npm run check:assets`: PASS (19 HTML/CSS files; 3 local references verified).
- TypeScript parser/transpiler check: PASS (95 `.ts`/`.tsx` files; zero syntax/transpile diagnostics).
- JavaScript `node --check`: PASS.
- JSON parse: PASS (8 files).
- YAML parse: PASS (5 files).
- Boundary allowlist mirror check: PASS.

#### Not claimed as verified

- Full `npm test` / Vitest runtime suite was not run in this workspace because Vitest and runtime dependencies are not installed here.
- Full `tsc --noEmit` was not rerun in this workspace for the same dependency limitation. The GitHub run supplied by the user had proceeded to unit/integration tests, so its TypeScript typecheck step had completed before these failures.
- PostgreSQL-backed integration behavior and provider sandbox behavior are not certified by these static checks.

#### Important deployment note

When applying the patch through GitHub's web UI, upload `backend/supabase/migrations/0048_widget_async_actions.sql` as a real tracked file. The CI error indicates that the commit being tested did not contain this file at the path used by `initDb()`.

---

## Phần 4: Bổ sung từ README gốc

Các đoạn dưới đây trước nằm trong `README.md` ngoài cùng và chưa có ở các phần trên; chuyển về đây để README ngoài cùng không trùng tài liệu.

### Đưa lên mạng (Render + Supabase)

#### Bước 2 — Render (nơi chạy web)
1. Vào https://render.com, đăng nhập bằng **GitHub**.
2. **New → Blueprint** → chọn repo `Orchestrated-Service-Tech` (cho phép Render đọc repo nếu được hỏi).
3. Điền hai ô:
   - `DATABASE_URL`: chuỗi ở bước 1.
   - `GEMINI_API_KEY`: khoá AI trong file `.env` trên máy. Chưa có thì để trống, AI trả lời bằng câu soạn sẵn.
   - `GOOGLE_MAPS_API_KEY` (không bắt buộc): khoá Google Maps để tìm đúng số nhà khi đặt shipper. Để trống thì dùng bản đồ miễn phí OpenStreetMap.
4. Bấm **Apply**, chờ vài phút. Xong sẽ có địa chỉ dạng `https://yourshearth.onrender.com`.
5. Mã đăng nhập nhân viên: mở dịch vụ **yourshearth → Environment → `STAFF_TOKEN`** (Render tự tạo).

**Đừng tạo Postgres trên Render:** bản miễn phí ở đó hết hạn sau 30 ngày.

#### Giới hạn của bản miễn phí
- Render cho web ngủ sau 15 phút không có ai vào. Web tự gọi chính mình 10 phút một lần để khỏi ngủ (tắt bằng biến `KEEP_AWAKE=0`). Chỉ giữ **một** dịch vụ web, vì một web chạy suốt tháng dùng khoảng 744 trong 750 giờ miễn phí.
- Supabase: 500 MB, gồm cả ảnh và tin thoại. 1 tuần không hoạt động thì bị tạm dừng, vào trang Supabase bật lại.
- Chỉ chạy **một** máy chủ, không nhân nhiều bản.

Khi có vốn: nâng gói Render để web không ngủ, nâng gói Supabase để thêm dung lượng. Dữ liệu giữ nguyên, không phải sửa code.

#### Cập nhật web
Đẩy code lên nhánh `main` là Render tự cập nhật.

### Kiến trúc micro-service

#### Tổng quan

ChatOS được chia thành **10 service**. Mỗi service có dữ liệu riêng (*service-per-database*) và tự giữ các API của mình. Service này không được đọc dữ liệu của service khác. Cần dữ liệu thì gọi hàm ở cổng `index.ts` của service sở hữu.

**Giai đoạn 1 (đang chạy):**
- Các service vẫn chạy chung một server và một Postgres.
- **Mỗi service có một schema riêng** (`svc_order`, `svc_booking`…), đóng vai trò database riêng của service đó.
- Ranh giới được khoá bằng test `backend/tests/boundaries.test.ts`. Code vi phạm thì test báo lỗi.
- Nhờ vậy, tách một service ra server và database riêng sau này chỉ cần đổi cách gọi hàm, không phải viết lại logic (xem mục 5).

#### Giai đoạn 2: tách hẳn từng service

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


### API

#### `POST /api/v1/inbox/conversations/:id/attachments`
Gửi ảnh / tệp. Body là **dữ liệu tệp thô**, `content-type` là loại tệp (vd. `image/png`). Query: `filename`, `caption`. Tối đa 20 MB. Nhận `201` với tin vừa gửi.


### Nhật ký thay đổi

#### 24/12/2026

- **AI chỉ trả lời chuyện của quán**: câu ngoài lề (thời tiết, tình cảm, bài tập, lập trình, tin tức…) xin phép một câu; câu vừa ngoài lề vừa hỏi quán thì trả lời phần quán.
- **AI trả lời như nhân viên thật, giọng nghiêm túc**: ngắn, đúng ý, không văn máy, emoji chỉ ở câu chào / cảm ơn; không tự nhắc mình là AI, bị hỏi thẳng thì không nói dối. Khách tự nói giới tính ("mình là con gái") thì gọi theo. Thêm mục "Hiểu khách quán ăn" trong `docs/AI-HOC.md`.
- **Giao diện**: biểu tượng nét mảnh thay emoji; màu theo logo (xanh bong bóng cho nút chính, vàng ngọn lửa cho điểm nhấn, xanh lá chỉ cho trạng thái); nhãn thông tin khách đậm, rõ.
- **Điện thoại / iPad**: chạm tin nhắn mới hiện nút; khung chat tràn màn hình; chừa tai thỏ; cài được thành app (manifest + biểu tượng 192/512/180).
- **Cấu trúc**: CSS hết khai báo chồng nhau (gộp 41 chỗ, đã so hiển thị 7 màn hình); bỏ câu hỏi khách sạn cũ; gom 12 file tài liệu vào README.md này.
- Kiểm tra: tsc qua, 126/126 test qua, chụp màn hình máy tính, điện thoại, iPad.
