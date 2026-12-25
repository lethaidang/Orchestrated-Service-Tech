# Nhóm ChatOS: ai phụ trách thư mục nào

Nhóm có 5 người: 2 frontend (FE-1, FE-2), 2 backend (BE-1, BE-2), 1 design (DS).
Mỗi thư mục có **một người chịu trách nhiệm chính**: người đó review mọi thay đổi trong thư mục (GitHub tự gán qua [`.github/CODEOWNERS`](../.github/CODEOWNERS)).
Ai cũng được sửa chỗ khác, nhưng phải để người phụ trách duyệt. Cách lấy code, tạo nhánh, kiểm tra trước khi đưa lên: xem [LAM-VIEC-NHOM.md](LAM-VIEC-NHOM.md).

## Phân công

| Vai trò | Phụ trách | Thư mục / file |
|---|---|---|
| **FE-1** | Hộp thư nhân viên: danh sách chat, khung chat, panel "Tích hợp ChatOS", đăng nhập | `frontend/chatos/js/` (cả `14-panel/`), `frontend/index.html` |
| **FE-2** | Widget chat cho khách và các trang SaaS | `frontend/widget/`, `frontend/public/widget.js` (file build), `frontend/platform/`, `frontend/workspace/`, `frontend/invite/` (phần `.js`, `.html`) |
| **DS** | Màu, chữ, khoảng cách, chuyển động, logo, bill | `frontend/chatos/css/`, các file `.css` trong `platform/`, `workspace/`, `invite/`, `frontend/public/brand/`, [docs/design/](design/) |
| **BE-1** | AI và hội thoại: AI trả lời khách, Tích hợp, tin nhắn, hồ sơ khách | `backend/src/svc/ai/`, `backend/src/svc/inbox/`, `backend/src/svc/customer/`, [docs/backend/AI-HOC.md](backend/AI-HOC.md) |
| **BE-2** | Nền tảng và nghiệp vụ: đăng nhập, doanh nghiệp, kênh, đơn, đặt bàn, thanh toán, giao hàng, DB, triển khai | `backend/src/svc/` còn lại (`auth`, `tenant`, `channel`, `order`, `booking`, `payment`, `shipping`, `shop`), `backend/src/shared/`, `backend/src/db.ts`, `server.ts`, `worker.ts`, `gateway/`, `cli/`, `backend/supabase/`, `Dockerfile`, `compose.yaml`, `render.yaml`, `.github/` |

Test trong `backend/tests/` thuộc người phụ trách phần code mà test đó kiểm tra (vd. `ai-*.test.ts` → BE-1, `tenant.test.ts` → BE-2).

## Chỗ hai người cùng đụng

| Chỗ | Quy ước |
|---|---|
| **CSS của khung chat** | DS sửa màu / hình thức trong `frontend/chatos/css/`. FE-1 thêm class mới trong JS thì báo DS, DS viết CSS. Biến màu `--co-*` chỉ khai báo ở `01-base.css`. |
| **Màu của widget** | Màu widget nằm trong chuỗi CSS ở đầu `frontend/widget/widget.ts`: DS đổi màu, FE-2 build lại `widget.js`. |
| **API giữa frontend và backend** | Đổi hoặc thêm API thì BE cập nhật [docs/backend/API-CONTRACT.md](backend/API-CONTRACT.md) và [openapi.yaml](backend/openapi.yaml) **trong cùng nhánh**, FE review. |
| **Database** | Chỉ BE-2 thêm migration (`backend/supabase/migrations/00NN_ten.sql`, đánh số tiếp theo, thêm tên vào `backend/src/db.ts`). BE-1 cần bảng / cột mới thì nhờ BE-2. Không sửa migration đã chạy. |
| **Lời dặn AI** (`AI-HOC.md`) | Chủ quán cũng được sửa; BE-1 review để không phá các mục mà code đọc theo tên. |

## Thứ tự file trong `frontend/chatos/`

Server ghép các file trong `frontend/chatos/css/` và `frontend/chatos/js/` **theo thứ tự tên** thành một file. Vì vậy:

- Không đổi số đầu tên file (`01-…`, `02-…`) nếu không chắc thứ tự chạy.
- Thêm file mới thì đặt số theo chỗ nó cần chạy, vd. thêm phần cho panel thì vào `14-panel/13-ten-moi.js`.

## Tài liệu theo vai trò

| Vai trò | Đọc trước |
|---|---|
| Mọi người | [CAU-TRUC-DU-AN.md](CAU-TRUC-DU-AN.md), [LAM-VIEC-NHOM.md](LAM-VIEC-NHOM.md), [ke-hoach/VIEC-CAN-LAM.md](ke-hoach/VIEC-CAN-LAM.md) |
| Frontend | [frontend/README.md](../frontend/README.md), [backend/API-CONTRACT.md](backend/API-CONTRACT.md) |
| Design | [design/THEME.md](design/THEME.md) |
| Backend | [backend/README.md](../backend/README.md), [backend/DATABASE.md](backend/DATABASE.md), [backend/MICROSERVICES.md](backend/MICROSERVICES.md), [van-hanh/](van-hanh/) |
