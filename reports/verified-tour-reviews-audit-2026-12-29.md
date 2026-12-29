# Audit hai pha: đánh giá tour đã xác thực khách mua

## Pha 1 — hiện trạng và ma trận nghiệm thu

### Hiện trạng

- Review tour và bình luận bài viết dùng API công khai. Người viết được nhận diện bằng cookie `review_owner`; hiện API chưa kiểm tra quan hệ giữa người viết và đơn hàng.
- Tài khoản khách có danh tính đã đăng nhập. Đơn hàng lưu `customerId`, trạng thái chuyến, trạng thái thanh toán và danh sách tour.
- Tiến trình chỉ xếp thư mời đánh giá sau khi đơn hoàn thành, đã thanh toán đủ và khách bật đồng ý nhận email. Cơ chế mời này chưa gắn review được tạo với đơn.
- Admin hiện chỉ đọc và lọc phản hồi theo loại, danh mục, tour hoặc bài viết.

### Quy tắc đề xuất cho Pha 2

- Review đã xác thực chỉ áp dụng cho tour. Khách phải đăng nhập và sở hữu đơn chưa xóa, đã hoàn thành, thanh toán đủ; đơn phải có tour đang được đánh giá.
- Mỗi đơn chỉ có một review đã xác thực cho mỗi tour. Index duy nhất là lớp bảo vệ trước yêu cầu đồng thời.
- Review cộng đồng hiện có và bình luận bài viết tiếp tục dùng luồng cookie hiện tại. Public DTO chỉ công bố nhãn xác thực, không trả mã đơn hay ID khách.
- Khách đã đăng nhập có thể sửa/xóa review đã xác thực của chính mình; review cộng đồng tiếp tục xác minh bằng cookie hiện tại.
- Admin tiếp tục ở chế độ chỉ đọc, bổ sung lọc review đã xác thực/chưa xác thực. Tổng sao và phân trang hiện hành được giữ nguyên.

### Ma trận kiểm thử

| ID | Trường hợp | Kết quả mong đợi |
|---|---|---|
| VR01 | Khách chưa đăng nhập gọi danh sách đủ điều kiện hoặc tạo review đã xác thực | 401; API review cộng đồng vẫn hoạt động |
| VR02 | Khách review tour từ đơn của mình đã hoàn thành và thanh toán đủ | Tạo review gắn đúng khách, đơn và tour; public chỉ hiện nhãn đã xác thực |
| VR03 | Đơn unpaid, chưa hoàn thành, bị hủy, đã xóa, thuộc khách khác hoặc không chứa tour | Từ chối; không tạo review |
| VR04 | Gửi trùng review cho một cặp đơn/tour, gồm hai request đồng thời | Chỉ một review được lưu; yêu cầu còn lại nhận conflict |
| VR05 | Sửa/xóa review đã xác thực | Chủ tài khoản thành công; tài khoản khác bị từ chối |
| VR06 | Review cộng đồng tour và bình luận bài viết hiện hữu | Luồng cookie, sửa/xóa và schema tiếp tục hoạt động |
| VR07 | Admin lọc đã xác thực/chưa xác thực | Tổng số, trang và kết quả khớp bộ lọc; không có dữ liệu nhận diện đơn/khách nhạy cảm |
| VR08 | Public review list và trang tour | Có badge xác thực nhưng không lộ `orderId`, `customerId` hoặc email |

**Kết quả Pha 1:** nguồn xác thực là tài khoản khách và đơn hoàn thành/đã thanh toán; giữ nguyên review cộng đồng/bình luận bài viết.

## Pha 2 — triển khai và kiểm thử

### Đã triển khai

- Bổ sung API khách hàng đã đăng nhập để xem đơn đủ điều kiện, tạo, sửa và xóa review xác thực. Controller kiểm tra chính chủ, đơn chưa xóa, trạng thái `done`, thanh toán `paid` và tour nằm trong đơn.
- Lưu `verifiedOrderId` và `verifiedCustomerId`; unique partial index chặn hai review cho cùng một đơn/tour kể cả khi request đồng thời.
- Public DTO chỉ trả `verifiedPurchase`; không trả ID đơn/khách hoặc email. Review cộng đồng và bình luận bài viết vẫn dùng luồng cookie hiện tại.
- Trang tour có khối đánh giá theo đơn đủ điều kiện; khách có thể chọn đơn, gửi/sửa/xóa. Danh sách review cập nhật ngay sau thao tác. Trang admin có badge và bộ lọc đã xác thực/cộng đồng.
- Cập nhật `docs/customer-reviews.md`.

### Kết quả kiểm tra

| Kiểm tra | Kết quả |
|---|---|
| API suite | 22/22 qua |
| Backend suite đầy đủ | 136/136 qua |
| Typecheck backend + frontend | Qua |
| Production build `yarn build` | Qua |
| Browser suite `test:frontend` | Chưa chạy được: môi trường thiếu Chromium; tải từ CDN Playwright bị HTTP 403 |

### Phạm vi

Thay đổi không bật hoặc cấu hình ngân hàng/VNPay/ZaloPay. Các nhánh này giữ nguyên trạng thái hiện tại.
