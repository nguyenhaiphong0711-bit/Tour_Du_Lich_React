# Rà soát hai pha: thanh toán thủ công và điều hành chuyến

## Pha 1 — rà soát và tiêu chí

Rà soát các luồng order/payment, lịch khởi hành, quyền `operations-manage`, thông báo khách và giao diện admin cho thấy:

- Sửa đơn có thể chuyển `paymentStatus` sang đã thanh toán mà không tạo bản ghi `Payment`; vì vậy sổ đối soát thiếu mã giao dịch, số tiền lần thu và thời điểm thu.
- `Departure` đang chỉ quản lý bán chỗ, giá và trạng thái mở bán. Chưa có vòng đời chuẩn bị, checklist, sự cố, thay đổi lịch trình và tổng kết chuyến.
- Giao dịch cổng thanh toán, đơn đặt cọc, hoàn tiền, quyền xem tài chính và việc bán chỗ theo lịch phải tiếp tục dùng đúng các luồng hiện tại.

| ID | Tình huống | Kết quả mong đợi |
|---|---|---|
| OP01 | Xác nhận thu tiền trên đơn tiền mặt/chuyển khoản | Tạo đúng một giao dịch `manual`, số tiền bằng phần còn thu, đơn và giao dịch cùng chuyển sang đã thanh toán |
| OP02 | Gửi lại cập nhật đơn đã thu đủ | Không tạo giao dịch trùng |
| OP03 | Xác nhận thanh toán cho đơn bị hủy | Giữ cờ cần đối soát, giữ lịch sử thu và tồn chỗ đã trả |
| OP04 | Đơn đặt cọc/cổng trực tuyến | Không vượt qua luồng thu cọc hoặc callback cổng |
| OP05 | Điều hành bỏ qua bước hoặc đánh dấu sẵn sàng khi thiếu mục | API từ chối, trạng thái không đổi |
| OP06 | Chuyến đang chạy | Checklist không còn cho sửa |
| OP07 | Ghi nhận, phân công và đóng sự cố | Có mức độ, người phụ trách, kết quả; không cho đóng sự cố nếu chưa có kết quả |
| OP08 | Cập nhật lịch trình | Ghi lịch sử và tạo thông báo cho đơn chưa hủy gắn đúng departure |
| OP09 | Chốt chuyến khi còn sự cố hoặc thiếu tổng kết | API từ chối; chỉ chốt sau khi xử lý đủ |
| OP10 | Người không có quyền vận hành | API từ chối trước khi đọc/ghi dữ liệu |

## Pha 2 — sửa và xác minh

- Thanh toán thủ công được quyết toán qua cùng helper với callback, trong transaction của cập nhật đơn; giao dịch mang provider `manual`, mã tham chiếu duy nhất và lưu audit.
- Thêm `DepartureOperations` riêng để không trộn dữ liệu tác nghiệp với giá/tồn bán chỗ. Controller xử lý checklist, trạng thái, sự cố, lịch trình, thông báo và chốt chuyến. Route chỉ nối endpoint và kiểm tra quyền vận hành.
- Giao diện mới tại `/admin/departure-operations/list`; quyền `operations-manage` và `setting-manage` được áp dụng ở API.

| Bằng chứng | Kết quả |
|---|---|
| Typecheck backend và frontend | PASS |
| Prettier check toàn bộ TSX và `git diff --check` | PASS |
| Hồi quy backend | PASS 134/134; API PASS 20/20 |
| Kiểm thử `operations.test.js` sau cập nhật thông báo lịch trình | PASS 11/11 |
| Test xác nhận tiền trên đơn đã hủy | PASS trong hồi quy 134 test |
| Build production local | PASS |
| Playwright local | Chưa xác minh: môi trường thiếu Chromium Playwright; `/usr/bin/chromium` trỏ tới binary không tồn tại. |

**Trạng thái:** hai pha kiểm tra local hoàn tất. Chờ GitHub Actions chạy bộ Playwright trong môi trường CI sau commit; sau đó xác nhận Vercel production.
