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

## Bổ sung — vận hành, CRM và khám phá tour

Nguồn đối chiếu gồm `docs/business-rules.md`, các route, model, helper và
`docs/operations.md` cho nghiệp vụ mới. Báo cáo pha 1 nằm trong
`reports/audit-report.md`.

| Lỗi hoặc thiếu sót | File thay đổi chính | Cách xử lý |
|---|---|---|
| TypeScript không biên dịch | `backend/src/app.ts` | Khai báo kiểu cho kết quả và hàm sắp xếp. |
| JSX sai cấu trúc | `frontend/src/components/admin-chrome.tsx` | Đặt thông báo ngoài phần header trong fragment hợp lệ. |
| Kiểm tra chuyển lịch có thể khớp sai phần tử | `backend/routes/admin/departure.route.ts` | Dùng `$elemMatch` và kiểm tra đơn đang giữ chỗ. |
| Sửa CRM gửi metadata thừa | `frontend/src/components/operations-panel.tsx` | Chỉ gửi trường được API chấp nhận. |
| Danh sách lưu bị giới hạn 12 tour | `backend/src/app.ts`, `tour-discovery.tsx` | Tải tối đa 100 tour đã lưu, cho phép bỏ khỏi danh sách. |
| Nhãn chọn lịch khó truy cập | `frontend/src/components/departure-manager.tsx` | Thêm nhãn truy cập rõ ràng. |
| Thiếu thông báo thanh toán thủ công | `backend/controllers/admin/order.controller.ts` | Ghi thư và phát thông báo sau khi giao dịch thành công. |

### Kết quả xác minh

- Trước sửa: TypeScript backend và frontend đều FAIL. Bộ gá API mới ban đầu
  trỏ nhầm vào ứng dụng cũ, sau khi chỉnh bộ gá có 7/7 test nghiệp vụ PASS.
- Sau sửa: typecheck backend và frontend PASS.
- `npm run test --workspace @tour/backend` PASS 66/66, bao gồm kiểm tra
  quyền Socket.IO, chuyển lịch, giữ chỗ, hoàn chỗ, CRM và hoàn tiền.
- `npm run test:api --workspace @tour/backend` PASS 19/19.
- `npm run test:frontend --workspace @tour/backend` PASS trên Chromium,
  gồm tạo lịch, sửa CRM, lưu và so sánh tour cùng các luồng hồi quy cũ.
- `npm run format:tsx:check` và `git diff --check` PASS.

### Phạm vi còn tồn đọng

- Chưa gửi thư qua SMTP thật hoặc kiểm thử chuyển tiền qua ngân hàng.
  Hoàn tiền là quy trình duyệt và ghi nhận đối soát thủ công.
- Socket thông báo chỉ phát cho người đang kết nối. Khi triển khai nhiều
  máy chủ cần bổ sung adapter chia sẻ sự kiện.
- Gợi ý và danh sách yêu thích lưu theo trình duyệt. Bản đồ phụ thuộc
  dịch vụ OpenStreetMap khi mở.
- Xuất CSV dùng được với Excel, PDF dùng chức năng in của trình duyệt.
  Dữ liệu xuất trên màn hình vận hành giới hạn ở các đơn gần đây.
