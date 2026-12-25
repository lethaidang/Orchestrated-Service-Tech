# Hướng dẫn nhóm ChatOS

Một file cho cả nhóm (2 frontend, 2 backend, 1 design): ai phụ trách gì, file nào làm gì, cách làm việc và kiểm tra.
Mỗi file code cũng có 1–3 dòng chú thích ở đầu nói nó làm gì. Tài liệu kỹ thuật: [KY-THUAT.md](KY-THUAT.md); kế hoạch, nhật ký, báo cáo: [LICH-SU.md](LICH-SU.md).

## 1. Phân công

Mỗi thư mục có **một người phụ trách**, người đó review mọi thay đổi trong thư mục (GitHub tự gán qua [`.github/CODEOWNERS`](../.github/CODEOWNERS)). Ai cũng được sửa chỗ khác, nhưng phải để người phụ trách duyệt.

| Vai trò | Phụ trách | Thư mục / file |
|---|---|---|
| **FE-1** | Hộp thư nhân viên, panel "Tích hợp ChatOS", đăng nhập | `frontend/chatos/js/` (cả `14-panel/`), `frontend/index.html` |
| **FE-2** | Widget chat của khách, các trang SaaS | `frontend/widget/`, `frontend/public/widget.js`, phần `.js` / `.html` của `frontend/platform/`, `workspace/`, `invite/` |
| **DS** | Màu, chữ, khoảng cách, chuyển động, logo, bill | `frontend/chatos/css/`, các file `.css` trong `platform/`, `workspace/`, `invite/`, `frontend/public/brand/`, [THEME](KY-THUAT.md#giao-diện-màu-theme) |
| **BE-1** | AI và hội thoại | `backend/src/svc/ai/`, `inbox/`, `customer/`, [AI-HOC.md](AI-HOC.md) |
| **BE-2** | Đăng nhập, doanh nghiệp, kênh, đơn, đặt bàn, thanh toán, DB, triển khai | `backend/src/svc/` còn lại, `backend/src/shared/`, `db.ts`, `server.ts`, `worker.ts`, `gateway/`, `cli/`, `backend/supabase/`, `Dockerfile`, `render.yaml`, `.github/` |

Test trong `backend/tests/` thuộc người phụ trách phần code mà test đó kiểm tra.

**Chỗ hai người cùng đụng:**

| Chỗ | Quy ước |
|---|---|
| CSS khung chat | DS sửa hình thức. FE-1 thêm class mới thì báo DS. Biến màu `--co-*` chỉ khai báo ở `01-base.css`. |
| Màu widget | Nằm trong chuỗi CSS đầu `frontend/widget/widget.ts`: DS đổi màu, FE-2 build lại `widget.js`. |
| API | BE cập nhật [API-CONTRACT.md](KY-THUAT.md#api) và [openapi.yaml](openapi.yaml) **trong cùng nhánh**, FE review. |
| Database | Chỉ BE-2 thêm migration. BE-1 cần bảng / cột mới thì nhờ BE-2. |
| `AI-HOC.md` | Chủ quán cũng được sửa; BE-1 review để không phá các mục code đọc theo tên. |

## 2. Bản đồ dự án

```
backend/                     MÁY CHỦ (TypeScript, Fastify, Postgres / PGlite)
├── src/server.ts            Khởi động web, đăng ký API, phục vụ giao diện
├── src/worker.ts            Tiến trình nền: gửi tin ra kênh, webhook, việc định kỳ
├── src/db.ts                Kết nối DB + danh sách migration
├── src/gateway/             API gộp nhiều service; ghép giao diện thành /chatos.js, /chatos.css
├── src/shared/              Dùng chung: lỗi, bảo mật, hàng đợi việc, sự kiện, lưu file
├── src/svc/<service>/       Mỗi domain một thư mục (bảng dưới)
├── src/cli/                 Lệnh quản trị (npm run admin:create)
├── supabase/migrations/     Cấu trúc DB, 0001 → 0049, chạy theo số
├── supabase/seed.sql        Dữ liệu mẫu
└── tests/                   Test Vitest
frontend/                    GIAO DIỆN (JS, CSS thuần, không framework, không bước build)
├── index.html               Trang hộp thư nhân viên
├── chatos/js/, chatos/css/  Hộp thư nhân viên, ghép theo thứ tự tên
├── widget/widget.ts         Khung chat cho KHÁCH (nguồn) → public/widget.js (bản build, không sửa tay)
├── platform/                /platform: quản trị nền tảng (tạo doanh nghiệp, gói)
├── workspace/               /workspace: chủ quán quản lý nhân viên, chi nhánh, kênh
├── invite/                  /invite: nhận lời mời, đặt tên đăng nhập
└── public/                  Phục vụ thẳng: brand/ (logo, bill), flags/, vendor/, widget.js
docs/                        Tài liệu (mục lục: docs/README.md)
```

**Không đưa lên GitHub:** `.env` (khoá thật), `.data/` (database và ảnh trên máy), `node_modules/`.

### Frontend: `frontend/chatos/`

Server (`backend/src/gateway/frontend-assets.ts`) **ghép file theo thứ tự tên** thành `/chatos.js` và `/chatos.css`:
- Biến / hàm ở file trước dùng được ở file sau, không cần `import`.
- **Không đổi số đầu tên file.** File mới đặt số đúng chỗ, vd. `14-panel/13-ten-moi.js`.
- CSS file sau đè file trước: đổi màu chung thì sửa biến ở `01-base.css`, đừng thêm luật đè ở cuối.
- `npm run dev` ghép lại mỗi lần tải trang: sửa rồi F5 là thấy.

| JS `chatos/js/` | Phần giao diện |
|---|---|
| `01-config.js` | Hằng số, trạng thái chung `state` |
| `02-helpers.js` | `el()`, `icon()`, định dạng giờ, `api()` gọi máy chủ, avatar, tên khách |
| `03-layout.js` | Khung: cột trái (tìm, lọc, danh sách, tài khoản) + khung giữa |
| `04-voice-record.js` | Ghi âm tin thoại |
| `05-layout-mount.js` | Gắn khung, tạo panel phải, hộp "Câu cần chủ nhà trả lời" |
| `06-conversation-list.js` | Cột trái: danh sách chat, lọc, tìm, ghim / xoá |
| `07-conversation-view.js` | Khung giữa: mở chat, đầu chat, vẽ tin nhắn |
| `08-messages.js` | Bong bóng tin, sửa / thu hồi / xoá, cảm xúc, tệp, gửi tin |
| `09-live-updates.js` | Cập nhật trực tiếp (SSE) |
| `10-dev-simulator.js` | Bản chạy thử: giả lập khách nhắn |
| `11-login.js` | Màn đăng nhập |
| `12-events.js` | Bấm / gõ ở cột trái và khung giữa |
| `13-attachments.js` | Gửi ảnh / tệp, cuộn xem tin cũ |
| `14-panel/` | Panel phải "Tích hợp ChatOS" (thân hàm `buildInfoPanel()`) |
| `15-start.js` | Khởi động trang |

| `14-panel/` | Phần |
|---|---|
| `01-countries-phone.js` | Quốc gia, mã điện thoại, dữ liệu từng chat |
| `02-header-quick-replies.js` | Đầu panel (✦ Tích hợp, ⋯), mẫu trả lời nhanh |
| `03-guest-form.js` | Thẻ tóm tắt AI, ô thông tin khách |
| `04-tabs.js` | 4 tab Khách · Món · Giao hàng · Đặt bàn, ghi chú, giỏ |
| `05-server-sync.js` | Tải / tự lưu hồ sơ khách, đơn, đặt bàn |
| `06-render.js` | Vẽ lại panel theo tab |
| `07-order-bill.js` | Đơn đã lên, bill QR, gửi bill, đã nhận tiền |
| `08-menu-cart.js` | Tìm món, giỏ, "Lên đơn & tạo QR" |
| `09-delivery.js` | Tìm địa chỉ, quãng đường, phí ship |
| `10-booking.js` | Tab Đặt bàn |
| `11-events.js` | Bấm / gõ trong panel |
| `12-summary-ai.js` | Tóm tắt AI, cập nhật trực tiếp, `panelApi` |

| CSS `chatos/css/` | Phần |
|---|---|
| `01-base.css` | **Biến màu `--co-*`**, phông chữ, khung 3 cột |
| `02-conversation-list.css` | Cột trái |
| `03-conversation-view.css` | Cột giữa: tin nhắn, ô soạn, ghi âm |
| `04-panel.css` | Cột phải: thông tin khách, QR, mẫu trả lời |
| `05-small-screens.css` | Máy tính bảng, điện thoại |
| `06-panel-fnb.css` | Đơn món, giao hàng, đặt bàn, bill, 4 tab |
| `07-theme-details.css` | Màu theo logo |
| `08-notes.css` | Ghi chú |
| `09-menu-tab.css` | Tab Món |
| `10-login.css` | Màn đăng nhập |
| `11-motion.css` | Chuyển động: rê chuột nổi lên, bấm nhún xuống |

### Backend: `backend/src/svc/`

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

Chi tiết: [MICROSERVICES.md](KY-THUAT.md#kiến-trúc-service), [DATABASE.md](KY-THUAT.md#cơ-sở-dữ-liệu), [API-CONTRACT.md](KY-THUAT.md#api).

### Muốn sửa X thì mở file nào

| Muốn sửa | Mở file |
|---|---|
| Màu chung | `frontend/chatos/css/01-base.css` + `frontend/index.html` + `frontend/widget/widget.ts` (xem [THEME.md](KY-THUAT.md#giao-diện-màu-theme)) |
| Danh sách chat | `chatos/js/06-conversation-list.js`, CSS `02-conversation-list.css` |
| Bong bóng tin nhắn | `chatos/js/08-messages.js`, CSS `03-conversation-view.css` |
| Tab Món / giỏ | `14-panel/08-menu-cart.js`, CSS `09-menu-tab.css` |
| Bill QR | `14-panel/07-order-bill.js` (`BILL_BOX`), ảnh `frontend/public/brand/bill-christmas.png` |
| Giao hàng / Đặt bàn | `14-panel/09-delivery.js` / `10-booking.js` |
| Màn đăng nhập | `chatos/js/11-login.js`, CSS `10-login.css` |
| Khung chat của khách | `frontend/widget/widget.ts`, rồi `npm run build:widget` |
| Lời dặn / kiến thức AI | [AI-HOC.md](AI-HOC.md) (có hiệu lực ngay, không cần sửa code) |
| Công cụ AI / AI dự phòng | `toolDefs`, `executeTool`, `mockAgent` trong `backend/src/svc/ai/agent.ts` |
| Lên đơn, tính tiền | `backend/src/svc/order/order.ts` |
| Tin "đã nhận tiền", bill | `backend/src/svc/payment/routes.ts` |
| Giá ship | `SHIP_PRICE` trong `backend/src/svc/shipping/maps.ts` |
| Thực đơn mẫu, tên quán | migration mới; dữ liệu mẫu `backend/supabase/seed.sql` |
| Messenger / Zalo | `backend/src/svc/channel/meta.ts`, `zalo.ts` |

## 3. Cách làm một việc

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

## 4. Luật code

- **Service khác chỉ import qua `index.ts`** của service đó; mỗi service chỉ đọc / ghi bảng trong schema `svc_<tên>` của mình (`backend/tests/boundaries.test.ts` kiểm tra).
- **Database:** luôn tạo migration mới `backend/supabase/migrations/00NN_ten.sql` và thêm tên vào `backend/src/db.ts`. **Không sửa migration cũ** (web thật đã chạy). Hai người cùng tạo thì thống nhất số trước. Cập nhật [DATABASE.md](KY-THUAT.md#cơ-sở-dữ-liệu).
- **File mới có 1–3 dòng chú thích đầu file**: làm gì, thuộc service / màn hình nào.
- **Đặt tên theo việc file / hàm làm** (`createOrder`, `09-delivery.js`), tránh `utils`, `helper2`, `new`.
- **Frontend:** hiện chữ của khách bằng `textContent` / `el()`, không dùng `innerHTML`.
- **Không commit `.env`, `.data/`, khoá API, mật khẩu.** Khoá thật chỉ nhập trên Render (mục Environment).

## 5. Quy tắc của chủ quán cho AI và panel "Tích hợp ChatOS"

- Panel chỉ được điền khi nhân viên bấm "✦ Tích hợp". Không bao giờ tự điền.
- QR thanh toán chỉ gửi khi nhân viên tự bấm.
- AI không giảm giá, không bịa thông tin. Thiếu dữ liệu thì nói sẽ kiểm tra lại với quán.
- AI trả lời đúng câu khách hỏi trước. Chỉ hỏi tên / SĐT khi khách đã đặt.

Test tự động kiểm tra các quy tắc này. Test báo lỗi là đã làm sai quy tắc: sửa code, đừng sửa test.

## 6. Lệnh hay dùng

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
