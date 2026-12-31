# Audit Pha 1 — chăm sóc đánh giá tiêu cực sau tour

## Hiện trạng

- Đánh giá xác thực chỉ được tạo cho đơn thuộc khách, đã hoàn thành, thanh toán đủ và có tour tương ứng.
- Đánh giá 1–2 sao tự tạo một `ReviewCareCase`, có khóa duy nhất theo `reviewId`; 1 sao đặt ưu tiên khẩn cấp/hạn 24 giờ, 2 sao đặt ưu tiên cao/hạn 48 giờ.
- Khi khách sửa đánh giá, hồ sơ hiện có được cập nhật theo cùng `reviewId`, không tạo phiếu thứ hai. Nội dung review được lưu snapshot; trang quản trị chỉ đọc review.
- Nhân viên có quyền `operations-manage` hoặc `setting-manage` có thể lọc, phân công, đổi trạng thái, đặt ưu tiên và ghi chú lịch sử. Hệ thống phát hiện hồ sơ quá hạn.
- Chưa có mục theo dõi riêng cho đánh giá 3 sao; chưa có thao tác chuyển hồ sơ chăm sóc thành khiếu nại; chưa có thông báo quản trị khi phát sinh đánh giá 1–2 sao. Ghi nhận liên hệ hiện là ghi chú tự do, chưa có bản ghi liên hệ có loại/kết quả riêng.

## Phạm vi Pha 2

- Giữ nguyên quy tắc xác thực đánh giá và quyền sửa/xóa của khách; không cho quản trị sửa nội dung review.
- Đưa review 3 sao vào trạng thái theo dõi; nếu khách sửa review theo hướng 1–2 sao thì nâng cùng hồ sơ lên chăm sóc, không nhân bản.
- Bổ sung hành động ghi nhận lần liên hệ/kết quả trên lịch sử hồ sơ.
- Cho phép nhân viên chuyển hồ sơ thành khiếu nại; thao tác gửi lại phải trả về cùng khiếu nại, không tạo trùng.
- Thông báo nhân viên vận hành/cài đặt khi tạo hoặc nâng cấp hồ sơ cần chăm sóc; thông báo có trong lịch sử và phù hợp cả chế độ polling.

## Ma trận kiểm thử

| ID | Tình huống | Kết quả mong đợi |
|---|---|---|
| RC01 | Review xác thực 1 sao | Tạo một hồ sơ chăm sóc khẩn cấp, hạn 24 giờ |
| RC02 | Review xác thực 2 sao | Tạo một hồ sơ ưu tiên cao, hạn 48 giờ |
| RC03 | Review xác thực 3 sao | Tạo một hồ sơ ở trạng thái theo dõi, không tính quá hạn chăm sóc |
| RC04 | Review 4–5 sao | Chỉ lưu review, không tạo hồ sơ chăm sóc |
| RC05 | Sửa review 3 sao thành 1–2 sao | Nâng hồ sơ theo dõi thành hồ sơ chăm sóc hiện có; giữ một `reviewId` |
| RC06 | Sửa review theo hướng 4–5 sao sau khi đã có theo dõi | Đóng theo dõi có lý do và lưu lịch sử |
| RC07 | Sửa review đã có hồ sơ chăm sóc | Cập nhật snapshot, không thay nội dung review bằng thao tác admin, không tạo phiếu trùng |
| RC08 | Chưa đăng nhập, sai chủ đơn hoặc đơn chưa đủ điều kiện | Không tạo/sửa review hoặc hồ sơ chăm sóc |
| RC09 | Nhân viên thiếu quyền chăm sóc | API hồ sơ và chuyển khiếu nại trả 403 |
| RC10 | Ghi nhận liên hệ | Lưu người thực hiện, thời điểm, kênh và kết quả trong lịch sử nội bộ |
| RC11 | Chuyển hồ sơ sang khiếu nại hai lần hoặc đồng thời | Chỉ có một khiếu nại; lần sau trả cùng liên kết |
| RC12 | Phát sinh hoặc nâng cấp hồ sơ 1–2 sao | Tạo thông báo cho nhân viên có quyền; không lộ dữ liệu review cho người không có quyền |
| RC13 | Màn hình desktop/mobile | Trạng thái theo dõi, quá hạn, liên hệ, phân công và khiếu nại hiển thị đúng; review vẫn chỉ đọc |

**Kết quả Pha 1:** đã rà model, controller, route, giao diện và test hiện có. Chưa sửa nghiệp vụ trong pha audit.
