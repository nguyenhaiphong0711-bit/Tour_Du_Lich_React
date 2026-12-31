# Đánh giá và bình luận

Khách có thể gửi nhận xét tại trang chi tiết tour và bài viết. Tour dùng thang 1–5 sao. Bài viết cho phép chọn sao hoặc chỉ bình luận.

Review cộng đồng dùng tên khách tự nhập và cookie HttpOnly để sửa/xóa. Nếu xóa cookie hoặc đổi trình duyệt, khách mất quyền chỉnh sửa review cộng đồng cũ. Nội dung được hiển thị dưới dạng văn bản.

Review xác thực chỉ áp dụng cho tour. Khách phải đăng nhập và sở hữu đơn không bị xóa, có trạng thái hoàn thành, đã thanh toán đủ và chứa tour đang đánh giá. Mỗi đơn chỉ tạo được một review xác thực cho tour đó. Tên hiển thị lấy từ hồ sơ khách; khách có thể sửa/xóa review của chính mình khi đăng nhập. Review công khai chỉ có cờ `verifiedPurchase`, không trả mã đơn hay ID tài khoản.

Trang `/admin/review/list` dành cho nhóm có quyền `setting-manage`. Quản trị viên xem và lọc theo loại, danh mục, tour/bài viết và nguồn review (tất cả, đã xác thực, cộng đồng). Trang và API quản trị chỉ hỗ trợ đọc.

API cộng đồng nằm tại `/api/v1/reviews/:type/:slug`, với type là `tour` hoặc `article`. Gửi bằng POST. PATCH và DELETE tại `/api/v1/reviews/item/:id` yêu cầu cookie của người gửi. Danh sách chỉ cho phép phản hồi của tour và bài viết đang hiển thị.

API xác thực nằm dưới `/api/v1/customer/reviews`. GET `/:slug/eligibility` liệt kê đơn đủ điều kiện của tài khoản đã đăng nhập; POST `/:slug` tạo review bằng `orderId`; PATCH và DELETE `/:id` chỉ cho chủ review xác thực.

Sau khi đơn được đánh dấu hoàn thành và đã thanh toán đủ, worker gửi email mời đánh giá nếu khách đã đồng ý nhận thư. Mỗi tour trong đơn có một lời mời riêng dẫn tới trang tour tương ứng. Worker kiểm tra lại lựa chọn nhận thư ngay trước khi gửi.

Trang `/admin/review/invitations` dành cho nhóm có quyền `setting-manage`, hiển thị trạng thái, số lần thử và thời điểm gửi. Chỉ thư thất bại còn đủ điều kiện mới được xếp lại; thao tác này đưa job về queue để worker xử lý và kiểm tra consent lần cuối.

Đánh giá xác thực 1–2 sao tự tạo một hồ sơ chăm sóc, lần lượt có hạn xử lý 24 giờ (khẩn cấp) và 48 giờ (ưu tiên cao). Đánh giá 3 sao được đưa vào danh sách theo dõi, không tính là hồ sơ quá hạn. Đánh giá 4–5 sao không tạo hồ sơ chăm sóc. Nếu khách sửa đánh giá 3 sao xuống 1–2 sao, cùng hồ sơ được nâng lên xử lý; nếu sửa lên 4–5 sao thì hồ sơ theo dõi được tự đóng. Việc sửa review cập nhật snapshot và lịch sử của đúng hồ sơ, không tạo hồ sơ trùng. Quản trị viên chỉ đọc nội dung review.

Nhân viên có quyền `operations-manage` hoặc `setting-manage` nhận thông báo khi có hồ sơ 1–2 sao mới hoặc được nâng từ theo dõi. Từ hồ sơ chăm sóc, nhân viên có thể ghi nhận từng lần liên hệ theo kênh và kết quả, để lại ghi chú nội bộ, phân công và chuyển thành khiếu nại. Chuyển lại hồ sơ đã liên kết trả về cùng khiếu nại, không tạo bản ghi thứ hai. Hồ sơ chăm sóc và khiếu nại giữ lịch sử riêng; việc chuyển không làm thay đổi review của khách.

Trang này cũng có báo cáo hiệu quả theo khoảng ngày và tour. Báo cáo tính thư đã gửi theo `sentAt`; trạng thái đang chờ, đang gửi và thất bại theo `updatedAt` của trạng thái hiện tại. Review chỉ được ghép khi là review xác thực của đúng đơn/tour, được tạo sau thời điểm gửi và nằm trong kỳ báo cáo. Tỷ lệ bằng số review ghép được chia cho số thư đã gửi; kỳ không có thư đã gửi có tỷ lệ 0%. Ngày được hiểu theo múi giờ `Asia/Ho_Chi_Minh`, kỳ tối đa 366 ngày. Trạng thái đã gửi xác nhận dịch vụ email chấp nhận gửi, không xác nhận thư đã vào hộp thư hoặc được khách mở.
