# Đánh giá và bình luận

Khách có thể gửi nhận xét tại trang chi tiết tour và bài viết. Tour dùng thang 1–5 sao. Bài viết cho phép chọn sao hoặc chỉ bình luận.

Tên hiển thị do khách nhập. Hệ thống chưa xác minh người gửi đã đặt tour. Trình duyệt nhận cookie HttpOnly để sửa và xóa phản hồi của mình. Nếu xóa cookie hoặc đổi trình duyệt, khách mất quyền chỉnh sửa phản hồi cũ. Nội dung được hiển thị dưới dạng văn bản.

Trang `/admin/review/list` dành cho nhóm có quyền `setting-manage`. Quản trị viên xem và lọc theo loại, danh mục, tour hoặc bài viết. Trang và API quản trị chỉ hỗ trợ đọc.

API công khai nằm tại `/api/v1/reviews/:type/:slug`, với type là `tour` hoặc `article`. Gửi bằng POST. PATCH và DELETE tại `/api/v1/reviews/item/:id` yêu cầu cookie của người gửi. Danh sách chỉ cho phép phản hồi của tour và bài viết đang hiển thị.
