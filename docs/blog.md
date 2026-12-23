# Tin tức du lịch

Quản trị tại `/admin/blog/list` bằng tài khoản có quyền cài đặt hệ thống. Có thể thêm, sửa, lưu nháp, xuất bản và xóa bài viết. Biểu mẫu dùng TinyMCE và hỗ trợ tải ảnh đại diện qua Cloudinary.

Trang chủ lấy 5 bài mới đã xuất bản. Liên kết Tin tức mới mở `/blog`, mỗi bài mở `/blog/<slug>`. Slug được giữ nguyên khi sửa tiêu đề để các liên kết cũ tiếp tục hoạt động. Nội dung HTML được lọc ở backend.

Khi danh sách quản trị còn trống, có thể tạo bộ bài mẫu. Bộ này cũng được lưu trong `backend/content/travel-articles.ts`.
