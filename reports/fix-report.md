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

## Mục 4–8 — kết quả sửa và xác minh

| Thay đổi | File chính | Kết quả |
|---|---|---|
| Tài khoản email, lịch sử phân trang | `customer.route.ts`, `customer-auth.helper.ts`, `customer-account.tsx` | Xác minh mã một lần, giới hạn thử, chỉ đọc đơn của chủ tài khoản. |
| Voucher và điểm | `loyalty.helper.ts`, `booking.helper.ts`, `cart.controller.ts` | Kiểm tra chủ sở hữu và dùng một lần trong giao dịch. |
| Đối tác và phân công | `business.route.ts`, các model đối tác, phân công | Kiểm tra tour, lịch, trạng thái và chặn xóa đối tác còn phân công. |
| Chi phí, lợi nhuận | `tour-expense.model.ts`, `finance.helper.ts` | Tổng hợp dự toán, thực chi và doanh thu đã thanh toán. |
| Dashboard | `business-management.tsx` | Báo cáo theo kỳ, biểu đồ tháng, xuất CSV. |
| Lỗi kiểu Date và metadata | `business.route.ts`, `business-management.tsx` | Ép kiểu thời gian khi tính và gửi đúng trường khi sửa. |
| Thiếu quyền trong dữ liệu trang | `business.route.ts` | Bổ sung contextDto cho menu quản trị. |
| Tiền tố voucher công khai | `coupon.controller.ts` | Chặn tiền tố LOY- dành riêng cho voucher cá nhân. |

### Trước và sau

- Trước sửa: typecheck backend FAIL; frontend PASS. Test nghiệp vụ mở rộng
  5/7 PASS, 2 FAIL gồm một kỳ vọng HTTP sai và một lỗi tiền tố voucher.
- Sau sửa: backend 74/74 PASS, API 19/19 PASS.
- Typecheck và build production FE/BE PASS. Định dạng TSX theo cấu hình dự án PASS.
- Chromium development PASS gồm đăng nhập khách, sửa đối tác, nhập chi phí,
  mở báo cáo và toàn bộ luồng hồi quy trình duyệt đã có.

### Giới hạn

- SMTP và cổng thanh toán thật chưa được kiểm tra trong lần này.
- Báo cáo lợi nhuận là báo cáo vận hành, chưa tính thuế, chi phí chung hoặc
  hoàn tiền một phần theo chứng từ. Xem `docs/business-management.md`.
- Chưa kiểm thử tải và kiểm toán bảo mật độc lập.

### Xác minh production bổ sung

Bản build đầu chạy kiểm thử Chromium production gặp TinyMCE ở chế độ chỉ đọc
khi script TinyMCE được thay bằng bản cục bộ mà khóa GPL chưa được cấu hình
lúc build. Build lại với `NEXT_PUBLIC_TINYMCE_LICENSE_KEY=gpl` dành cho bộ
gá cục bộ, sau đó toàn bộ kiểm thử Chromium production PASS. Khi triển khai
thật, cấu hình giấy phép TinyMCE phù hợp với cách sử dụng.
