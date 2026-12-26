# Audit tiếp theo — lịch sử và báo cáo voucher chiến dịch

## Pha 1 — rà soát trước khi sửa

### Phạm vi
Đối chiếu luồng voucher trên `main` sau PR #9: ví voucher chiến dịch của khách, quản trị mã giảm giá, model lượt dùng, đặt/giữ/hủy đơn và bộ test integration.

### Phát hiện
- Customer API đã trả danh sách voucher và số lượt đã dùng/đang giữ, nhưng chưa có timeline nhận, giữ, dùng và hoàn lượt.
- Admin list đã có bộ đếm tổng, nhưng chưa xem được khách nhận theo từng voucher và chưa có tệp xuất.
- Trường `claimable` đang vừa đánh dấu mã cần claim vừa cho phép nhận. Nếu admin tắt `claimable`, mã có thể bị xử lý thành mã công khai và voucher đã nhận có thể biến mất khỏi ví.
- Lưu lại mã cùng code có thể thay điều kiện hoặc hạ giới hạn xuống thấp hơn số lượt đã nhận/đang giữ.
- Cần giữ giới hạn quyền: khách chỉ xem lịch sử của mình; danh sách email/điện thoại người nhận chỉ hiển thị với quyền `coupon-manage`.

### Ma trận kiểm thử Pha 1

| ID | Ca kiểm thử | Kết quả mong đợi | Phân loại |
|---|---|---|---|
| VH01 | Khách chưa đăng nhập đọc lịch sử voucher | 401, không có dữ liệu tài khoản | Phân quyền |
| VH02 | Khách nhận voucher | Lịch sử có đúng sự kiện nhận | Luồng chính |
| VH03 | Đơn giữ voucher, thanh toán đủ, hủy/hoàn lượt | Lịch sử thể hiện đúng trạng thái đơn | Vòng đời |
| VH04 | Admin mở báo cáo voucher | Tổng khách nhận, email/điện thoại, lượt dùng/giữ đúng | Báo cáo |
| VH05 | Tài khoản không có quyền coupon-manage | Không xem được báo cáo PII | Phân quyền |
| VH06 | Admin tải CSV | CSV đúng cột, UTF-8, dữ liệu an toàn với spreadsheet formula | Xuất dữ liệu |
| VH07 | Hạ claimLimit dưới claimedCount | Từ chối, không thay đổi dữ liệu | Biên dữ liệu |
| VH08 | Hạ usageLimit dưới usedCount + reservedCount | Từ chối, không thay đổi dữ liệu | Biên dữ liệu |
| VH09 | Sửa điều kiện sau khi voucher đã được nhận/dùng/giữ | Từ chối, bảo toàn quyền lợi đã phát hành | Nghiệp vụ |
| VH10 | Đóng nhận mới sau khi có người đã lưu | Người mới không nhận; voucher cũ vẫn hiện và vẫn dùng nếu chiến dịch còn hiệu lực | Hồi quy |
| VH11 | Phân trang báo cáo và ID sai/không tồn tại | Trang hợp lệ; dữ liệu lỗi trả 400/404 | Biên API |
| VH12 | Admin UI và khách UI | Xem báo cáo/lịch sử rõ trạng thái, thao tác xuất hoạt động | Giao diện/giả lập |

### Kết quả Pha 1
Đã hoàn tất rà soát và xác lập ma trận. Chưa đánh dấu các ca PASS trước khi triển khai và chạy Pha 2.

## Pha 2 — triển khai và kết quả
Đang triển khai. Bảng kết quả sẽ được cập nhật sau khi CI chạy xong trên nhánh tính năng.
