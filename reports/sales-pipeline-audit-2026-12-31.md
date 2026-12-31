# Audit Sales Pipeline — 31/12/2026

## Pha 1 — rà soát trước khi sửa

Đối chiếu `CustomerProfile`, API vận hành và CRM, luồng đặt tour qua tổng đài, dữ liệu tour/lịch khởi hành, quyền nhân viên và giao diện admin.

Các thành phần nền đã có: hồ sơ CRM theo số điện thoại, giai đoạn pipeline cơ bản, lịch gọi lại, lịch sử đổi giai đoạn, API báo giá/yêu cầu du lịch ở module khác và helper đặt tour có transaction giữ tồn. Chưa có danh sách Sales Pipeline riêng, Kanban, trường nhu cầu/điểm đến và lý do mất khách, đối tượng báo giá của Sales Pipeline, hoặc đường chuyển báo giá thành đơn.

| ID | Tình huống | Kết quả mong đợi | Loại |
|---|---|---|---|
| SP01 | Nhân viên không có quyền vận hành mở pipeline | HTTP 403; không trả danh sách khách | Phân quyền |
| SP02 | Tạo khách mới, phân công nhân viên hợp lệ | Lưu đủ nguồn, nhu cầu, số khách, ngân sách, lịch gọi lại và lịch sử khởi tạo | Luồng chính |
| SP03 | Tạo lại cùng số điện thoại | HTTP 409; không tạo hồ sơ thứ hai | Chống trùng |
| SP04 | Cập nhật hồ sơ với version cũ | HTTP 409; dữ liệu hiện tại không bị ghi đè | Đồng thời |
| SP05 | Đưa khách sang Không thành công nhưng không có lý do | Từ chối cập nhật | Nghiệp vụ |
| SP06 | Lập báo giá cho tour/lịch không tồn tại hoặc thiếu chỗ | Từ chối, không tạo báo giá | Tồn chỗ |
| SP07 | Gửi báo giá và cập nhật trạng thái khách | Báo giá sang đã gửi; khách vào giai đoạn Đã báo giá | Luồng chính |
| SP08 | Khách chưa đồng ý hoặc từ chối rồi yêu cầu tạo đơn | Từ chối, không trừ tồn | Nghiệp vụ |
| SP09 | Khách đồng ý báo giá hợp lệ | Tạo đơn qua helper giữ tồn; hồ sơ chuyển sang Đặt tour | Tích hợp |
| SP10 | Gửi lại yêu cầu chuyển báo giá đã tạo đơn | Trả cùng đơn; tồn chỗ và số đơn không đổi lần hai | Idempotency |
| SP11 | Giá thay đổi sau khi báo giá | Từ chối tạo đơn và transaction hoàn tồn | Giá/transaction |
| SP12 | Hai báo giá khác nhau cùng chuyển cho một khách đồng thời | Chỉ một báo giá được tạo đơn; báo giá còn lại nhận 409 | Đồng thời |
| SP13 | Lọc theo nguồn, giai đoạn, nhân viên, từ khóa | Danh sách và số liệu dùng bộ lọc phía máy chủ | Tìm kiếm |
| SP14 | Giao diện desktop/mobile | Kanban, bảng, biểu mẫu và drawer thao tác được trên hai kích thước | Giao diện |

## Pha 2 — triển khai

- Bổ sung hồ sơ khách tiềm năng với điểm đến, số khách, ngân sách, lý do mất khách, người phụ trách và version.
- Tạo API danh sách, tạo/sửa khách, danh sách tour khả dụng, vòng đời báo giá và chuyển báo giá thành đơn. Route chỉ ánh xạ URL và controller.
- Thêm màn hình Kanban có kéo giai đoạn, bảng lọc, tạo khách, phân công, lịch gọi lại, lập/gửi/ghi nhận báo giá và chuyển thành đơn.
- Giá được lấy lại từ database ở lúc tạo báo giá và kiểm tra lần nữa trong transaction giữ chỗ. Báo giá không giữ tồn.
- Khóa chuyển đổi theo báo giá và hồ sơ khách để chống tạo hai đơn từ yêu cầu lặp hoặc hai báo giá cạnh tranh.
- Không dùng dữ liệu production. Bộ kiểm thử dùng MongoDB replica set tạm.

## Kết quả kiểm thử

| ID | Trạng thái | Bằng chứng |
|---|---|---|
| SP01–SP05 | PASS | API test kiểm tra quyền, trùng số điện thoại, cập nhật stale version và yêu cầu lý do mất khách |
| SP07–SP10 | PASS | API test chạy vòng đời báo giá, tạo đơn, cập nhật giai đoạn và gửi lại cùng request |
| SP11 | PASS | API test đổi giá sau báo giá; API từ chối và tồn chỗ không đổi |
| SP12 | PASS | API test chặn báo giá thứ hai sau khi hồ sơ đã chuyển thành đơn |
| SP06 | PASS | Test từ chối tour, lịch khởi hành và điểm đi không tồn tại, cùng yêu cầu vượt số ghế |
| SP12 | PASS | Hai yêu cầu chuyển hai báo giá chạy bằng `Promise.all`; kết quả đúng một HTTP 200 và một HTTP 409, chỉ một đơn và một ghế bị trừ |
| SP13 | PASS | Test lọc theo nhân viên, nguồn và từ khóa; kiểm tra phân trang khi có 101 hồ sơ |
| SP14 | PENDING CI | Playwright local không khởi động được do Chromium launcher trỏ tới executable không có trong workspace; kiểm tra desktop/mobile sẽ được xác nhận trên CI |

Kiểm thử mục tiêu Sales Pipeline đạt 3/3. Backend full suite 153/153, API suite 25/25, typecheck backend/frontend, production build và `format:tsx:check` đều PASS tại workspace. Playwright UI vẫn chờ CI vì Chromium local không khởi động được; không đánh dấu SP14 PASS trước khi workflow CI hoàn tất.
