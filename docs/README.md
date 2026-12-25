# Mục lục tài liệu ChatOS

## Bắt đầu ở đây

| Tài liệu | Đọc khi |
|---|---|
| [CAU-TRUC-DU-AN.md](CAU-TRUC-DU-AN.md) | **Mới vào dự án.** Bản đồ thư mục, file nào làm gì, muốn sửa X thì mở file nào |
| [LAM-VIEC-NHOM.md](LAM-VIEC-NHOM.md) | **Trước khi sửa code.** Cách lấy code mới, tạo nhánh, kiểm tra, đưa code lên |
| [NHOM.md](NHOM.md) | **Ai phụ trách thư mục nào** (2 frontend, 2 backend, 1 design) và quy ước khi hai người cùng đụng một chỗ |

## Thư mục tài liệu

| Thư mục | Dành cho | Có gì |
|---|---|---|
| [backend/](backend/) | Backend, Frontend (phần API) | API, OpenAPI, database, service, lời dặn AI |
| [design/](design/) | Design | Màu, logo, bill, cách đổi theme |
| [van-hanh/](van-hanh/) | Backend | Đưa lên mạng (Render + Supabase), vận hành SaaS |
| [ke-hoach/](ke-hoach/) | Cả nhóm | Kế hoạch, việc cần làm, nhật ký thay đổi |
| [bao-cao/](bao-cao/) | Cả nhóm | Báo cáo rà soát, kiểm toán, sửa lỗi theo ngày (chỉ để tra cứu) |
| [cong-cu/](cong-cu/) | — | Theme của công cụ lập trình (Claude Code / Codex trong Orca), không thuộc web ChatOS |

Hướng dẫn riêng từng phần code: [frontend/README.md](../frontend/README.md), [backend/README.md](../backend/README.md).

## Kỹ thuật

| Tài liệu | Nội dung |
|---|---|
| [MICROSERVICES.md](backend/MICROSERVICES.md) | Domain modules, modular monolith hiện tại và lộ trình tách microservices thật |
| [SAAS-OPERATIONS.md](van-hanh/SAAS-OPERATIONS.md) | Vận hành SaaS, tenant, Platform Admin, worker, secrets, CI/CD và go-live checklist |
| [SAAS-IMPLEMENTATION-REPORT.md](bao-cao/SAAS-IMPLEMENTATION-REPORT.md) | Phạm vi đã xây, kiểm tra, giới hạn hiện tại và việc bắt buộc trước khi bán |
| [HARDENING-2026-12-24.md](bao-cao/HARDENING-2026-12-24.md) | Chi tiết cách ly tenant ở PostgreSQL, AI budget, durable webhook/outbound và nghiệm thu staging |
| [DATABASE.md](backend/DATABASE.md) | Sơ đồ bảng (ERD), cột, quan hệ |
| [API-CONTRACT.md](backend/API-CONTRACT.md) | Mọi API: gọi ở đâu, gửi gì, nhận gì, lỗi nào |
| [openapi.yaml](backend/openapi.yaml) | Như trên, dạng OpenAPI 3.1 cho công cụ (Swagger, Postman) |
| [DUA-LEN-MANG.md](van-hanh/DUA-LEN-MANG.md) | Chạy web thật trên Render + Supabase |
| [BAO-CAO-RA-SOAT-2026-12-24.md](bao-cao/BAO-CAO-RA-SOAT-2026-12-24.md) | Báo cáo rà soát toàn bộ mã nguồn và giới hạn kiểm thử |
| [THEME.md](design/THEME.md) | Màu, logo, bill, cách làm theme mới |

## AI

| Tài liệu | Nội dung |
|---|---|
| [AI-HOC.md](backend/AI-HOC.md) | **Kiến thức AI đọc mỗi lần trả lời khách.** Sửa file này để dạy AI |
| [KIEN-THUC-AI.md](backend/KIEN-THUC-AI.md) | AI đã được học gì (chỉ để xem) |

## Theo dõi công việc

| Tài liệu | Nội dung |
|---|---|
| [VIEC-CAN-LAM.md](ke-hoach/VIEC-CAN-LAM.md) | Lỗi đang mở, việc cần làm |
| [NHAT-KY.md](ke-hoach/NHAT-KY.md) | Nhật ký thay đổi theo ngày |

`cong-cu/theme-claude/` và `cong-cu/theme-codex/` là theme của công cụ lập trình (Orca), không thuộc web ChatOS.

> **Lưu ý về PDF:** `API-CONTRACT.pdf` (ở thư mục gốc và trong `docs/backend/`) là bản chụp lịch sử ngày 21/12/2026, chưa có endpoint đăng nhập username và các endpoint vận hành mới. Dùng `docs/backend/API-CONTRACT.md` hoặc `docs/backend/openapi.yaml` làm tài liệu hiện hành.
