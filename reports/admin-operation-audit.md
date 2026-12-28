# Kiểm tra hai pha — nhật ký thao tác quản trị

## Pha 1 — rà soát hiện trạng và ma trận nghiệm thu

### Hiện trạng

- `OperationAudit` hiện lưu `action`, `actor`, `entityId`, `detail` và thời gian tạo. Chưa có loại đối tượng chuẩn, trường thay đổi hoặc giá trị trước/sau.
- Một số nghiệp vụ đã gọi `operations.audit`, gồm đơn hàng, hoàn tiền, khiếu nại, hợp đồng, lịch điều hành, đối tác, chi phí và công nợ; nhiều thao tác CRUD quản trị khác chưa ghi nhật ký.
- API `/admin/operations/list` chỉ trả tối đa 200 bản ghi nhật ký gần nhất. Tab “Nhật ký” chỉ hiển thị thời gian, action, actor và entityId; chưa có lọc, phân trang hoặc nội dung thay đổi.
- Dữ liệu audit cũ không có metadata trước/sau; khi nâng cấp phải tiếp tục đọc được.
- Snapshot có thể chứa dữ liệu cá nhân, nội dung bài viết, thông tin thanh toán hoặc bí mật xác thực. Chỉ ghi trường nghiệp vụ cần thiết theo allowlist; không lưu mật khẩu, token, nội dung bài viết đầy đủ, số điện thoại, email hoặc chi tiết thanh toán nhạy cảm.

### Ma trận pha 2

| ID | Tình huống | Kết quả mong đợi | Nhóm |
|---|---|---|---|
| OA01 | Quản trị tạo đối tượng nghiệp vụ | Ghi actor, action, entity, thời gian và giá trị sau trong phạm vi cho phép | Luồng chính |
| OA02 | Quản trị sửa trường được theo dõi | Ghi đúng giá trị trước/sau và danh sách trường đổi | Luồng chính |
| OA03 | Quản trị xóa mềm, khôi phục hoặc đổi trạng thái | Ghi chuyển trạng thái; không ghi sự kiện nếu thao tác thất bại | Trạng thái/biên |
| OA04 | Request bị từ chối do validation, quyền hoặc không tìm thấy đối tượng | Không tạo audit giả | Lỗi/phân quyền |
| OA05 | Thay đổi dữ liệu nhạy cảm hoặc nội dung dài | Không lưu mật khẩu, token, email, điện thoại, nội dung đầy đủ hoặc dữ liệu thanh toán nhạy cảm | Riêng tư |
| OA06 | Đọc lịch sử có bộ lọc và phân trang | Trả kết quả mới nhất trước, tổng số/trang chính xác và giới hạn truy vấn | API/danh sách |
| OA07 | Tài khoản không có quyền gọi API lịch sử | Trả 403, không lộ bản ghi | Phân quyền |
| OA08 | Bản ghi cũ không có snapshot | Vẫn hiển thị action, actor, entity và thời gian; phần thay đổi ghi rõ không có dữ liệu cũ | Tương thích |
| OA09 | Giao dịch MongoDB thất bại hoặc rollback | Không lưu audit của thay đổi chưa commit | Tính nhất quán |
| OA10 | Người dùng mở tab Nhật ký | Xem actor dễ đọc, đối tượng, thay đổi trước/sau; lọc và chuyển trang được | Giao diện |

**Kết quả pha 1:** phạm vi P2 là chuẩn hóa log nghiệp vụ hiện có, bổ sung ghi log cho nhóm CRUD quản trị chính và nâng cấp tab Nhật ký có phân trang/lọc. Không ghi snapshot toàn bộ document; từng controller chỉ gửi trường an toàn cần theo dõi.

## Pha 2 — chờ triển khai

Chưa bắt đầu sửa logic trước khi hoàn thành rà soát và khóa ma trận pha 1.
