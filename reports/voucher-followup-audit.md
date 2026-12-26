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

### Kết quả từng nhóm ca
| Ca | Kết quả | Bằng chứng |
|---|---|---|
| VH01–VH03 | PASS | Integration test: yêu cầu đăng nhập, ghi nhận lượt nhận, và đối chiếu trạng thái giữ/hoàn lượt/đã dùng theo đơn. |
| VH04–VH06 | PASS | Integration test: báo cáo người nhận, bảo vệ dữ liệu cá nhân theo quyền, CSV UTF-8 và chống spreadsheet formula injection. Playwright xác nhận admin xem báo cáo và tải được CSV. |
| VH07–VH10 | PASS | Integration test: từ chối hạ giới hạn và sửa điều kiện voucher đã phát hành; đóng nhận mới không làm mất quyền dùng voucher của khách đã nhận. |
| VH11 | PASS | Integration test: phân trang, ID sai/không tồn tại, tài khoản chưa đăng nhập và tài khoản thiếu quyền. |
| VH12 | PASS | Playwright giả lập đăng ký khách, lưu voucher, xem lịch sử, admin đóng nhận mới, khách tiếp tục dùng voucher, admin mở báo cáo và tải CSV. |

### Ma trận CI và giả lập
- Commit được kiểm tra: `906ea10b2179da18d7e5725ee1721ad9e366daf9`.
- GitHub Actions run #156, attempt 2: Node 22 Ubuntu, Node 24 Ubuntu, Node 26 Ubuntu và Node 26 Windows đều PASS.
- Các bước đã qua: Prettier, typecheck, test API/backend, build Next.js và Playwright frontend trên Ubuntu.
- Run #156 attempt 1 bị hủy khi job Node 24 treo; đã chạy lại riêng job Node 24 và job hoàn tất PASS ở attempt 2.

### Kết luận
Pha 2 PASS trên commit nêu trên. Không ghi nhận lỗi còn mở trong phạm vi ma trận VH01–VH12.
