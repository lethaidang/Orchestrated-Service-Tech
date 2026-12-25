# backend/ — máy chủ ChatOS (Fastify + PostgreSQL / PGlite, TypeScript)

Phân công: [docs/NHOM.md](../docs/NHOM.md). Sơ đồ service và quy tắc import: [docs/backend/MICROSERVICES.md](../docs/backend/MICROSERVICES.md).

| Thư mục / file | Là gì | Phụ trách |
|---|---|---|
| `src/server.ts` | Khởi động web: đăng ký route, đăng nhập, CORS, phục vụ giao diện | BE-2 |
| `src/worker.ts` | Tiến trình chạy nền: gửi tin ra kênh, xử lý webhook, việc định kỳ | BE-2 |
| `src/db.ts` | Kết nối DB, danh sách migration chạy khi khởi động | BE-2 |
| `src/svc/ai/` | AI trả lời khách, đọc chat để điền panel "Tích hợp", học từ nhân viên | BE-1 |
| `src/svc/inbox/` | Hội thoại, tin nhắn, widget khách, tóm tắt, dịch, chép lời tin thoại | BE-1 |
| `src/svc/customer/` | Hồ sơ khách, ghi chú, lưu ý món | BE-1 |
| `src/svc/auth/` | Tài khoản nhân viên, đăng nhập, phiên | BE-2 |
| `src/svc/tenant/` | Doanh nghiệp, chi nhánh, thành viên, lời mời, gói dịch vụ, hạn mức AI | BE-2 |
| `src/svc/channel/` | Messenger, Instagram, Zalo: nhận webhook, gửi tin | BE-2 |
| `src/svc/order/`, `booking/`, `payment/`, `shipping/`, `shop/` | Đơn món, đặt bàn, QR thanh toán, phí ship, thông tin quán / thực đơn | BE-2 |
| `src/shared/` | Dùng chung: lỗi, bảo mật, hàng đợi việc, sự kiện, lưu file | BE-2 |
| `src/gateway/` | API gộp nhiều service; ghép file giao diện thành `/chatos.js`, `/chatos.css` | BE-2 |
| `src/cli/` | Lệnh quản trị: `npm run admin:create`, mã hoá khoá kênh | BE-2 |
| `supabase/migrations/` | Thay đổi cấu trúc DB, đánh số `00NN_ten.sql`; **không sửa file đã chạy** | BE-2 |
| `supabase/seed.sql` | Dữ liệu mẫu (quán, thực đơn) | BE-2 |
| `tests/` | Test vitest; mỗi test thuộc người phụ trách phần code nó kiểm tra | BE-1 / BE-2 |

Service khác chỉ được import qua `src/svc/<tên>/index.ts` của service đó (`npm run check:architecture` kiểm tra).

## Kiểm tra trước khi đưa lên

```bash
npx tsc --noEmit -p .          # kiểu TypeScript
npx vitest run                 # test (DB trong bộ nhớ, không đụng .data)
npm run check:architecture     # ranh giới service, migration đã đăng ký
npm run check:saas:contract    # API tenant / platform có trong docs/backend/openapi.yaml
```

Đổi API thì cập nhật [docs/backend/API-CONTRACT.md](../docs/backend/API-CONTRACT.md) và [openapi.yaml](../docs/backend/openapi.yaml) trong cùng nhánh.
