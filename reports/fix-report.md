# Báo cáo sửa và xác minh

## Thay đổi

| Lỗi | File thay đổi | Cách sửa |
|---|---|---|
| A01 — Đổi trạng thái mã giảm giá không tồn tại trả 200, ID sai trả 500 | `backend/controllers/admin/coupon.controller.ts` | Kiểm tra định dạng ID trước truy vấn, trả 400 khi sai và 404 khi không tìm thấy bản ghi. Chỉ trả thành công khi có bản ghi khớp. |
| A03 — Tour và danh mục báo thành công khi thao tác hàng loạt không tìm thấy bản ghi | `backend/controllers/admin/tour.controller.ts`, `backend/controllers/admin/category.controller.ts` | Kiểm tra thao tác, quyền và ID trước khi cập nhật. Kiểm tra số bản ghi khớp hoặc đã xóa, trả 404 nếu không có và trả số lượng khi thành công. |
| Bổ sung bằng chứng và hồi quy | `backend/tests/api.test.ts` | Kiểm tra hai mã HTTP của coupon và đường dẫn ảnh logo sai/không tồn tại. Không nới điều kiện kiểm thử để đạt kết quả. |
| Lưu kết quả audit và xác minh | `reports/audit-report.md`, `reports/fix-report.md` | Ghi nguồn, phạm vi, lỗi và kết quả từng pha. |

## Kết quả trước và sau

| Kiểm thử | Trước | Sau |
|---|---|---|
| Unit/integration backend | 53/53 PASS | 53/53 PASS |
| API | 13/14 PASS, 1 FAIL; ca audit bổ sung A03 FAIL | 15/15 PASS |
| Typecheck backend và frontend | PASS | PASS |
| Trình duyệt Next.js | BLOCKED do thiếu Chromium và kết nối Tiny Cloud | PASS với Chromium và TinyMCE cục bộ |

Lệnh chạy từ thư mục gốc `npm run test --workspace @tour/backend`, `npm run test:api --workspace @tour/backend`, `npm run typecheck --workspace @tour/backend`, `npm run typecheck --workspace @tour/frontend` và `npm run test:frontend --workspace @tour/backend`.

## Cập nhật xác minh trình duyệt

Đã chạy bộ kiểm thử Playwright thành công với Chromium 148. Các luồng đặt tour, CRUD, TinyMCE, quyền, đăng nhập, OTP, hydration và mobile đều PASS. Test sử dụng TinyMCE từ dependency cục bộ, giấy phép GPL trong môi trường kiểm thử và dịch vụ mail giả lập. Hướng dẫn chạy tại `docs/browser-testing.md`.

## Còn tồn đọng

- Chưa có `docs/business-rules.md`. Cần bổ sung tài liệu chuẩn để đối chiếu các quy tắc còn thiếu và xác nhận kỳ vọng nghiệp vụ.
- SMTP, Cloudinary, VNPay và ZaloPay thực tế chưa được kiểm tra bằng tài khoản dịch vụ thật. Các ca hiện có dùng mô phỏng hoặc kiểm tra chữ ký cục bộ.
- Các kết quả chỉ xác nhận các ca đã chạy. Chưa thể kết luận mọi nghiệp vụ và mọi dữ liệu đều đạt chuẩn.
