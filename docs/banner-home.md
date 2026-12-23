# Banner trang chủ

Trang chủ hiển thị banner dưới header. Trên màn hình rộng, thanh dọc nằm bên trái băng ngang. Trên điện thoại, hai phần xếp theo chiều dọc.

## Quản trị

Đăng nhập bằng tài khoản có quyền Cài đặt hệ thống (setting-manage), sau đó mở **Quản lý banner** tại `/admin/banner/list`.

- Chọn **Tạo banner từ tour hiện có** khi danh sách còn trống để tạo các banner ban đầu từ ảnh tour đang hoạt động.
- Tạo hoặc sửa banner, chọn vị trí, thứ tự và trạng thái hoạt động.
- Chọn ảnh đại diện hoặc ảnh thư viện của tour, ảnh danh mục, hoặc tải ảnh quảng cáo JPG, PNG, WebP, GIF tối đa 5 MB lên Cloudinary.
- Chọn tour hoặc danh mục đích. Với quảng cáo ưu đãi, có thể dùng `/search?promotion=1` để mở danh sách tour có giá bán thấp hơn giá gốc. Các đường dẫn nội bộ khác được hỗ trợ gồm `/search`, `/category/<slug>` và `/tour/<slug>`.
- Banner trỏ đến tour hoặc danh mục đã ngừng hoạt động sẽ được ẩn khỏi trang chủ. Xóa banner chỉ đánh dấu xóa, không xóa ảnh hoặc tour liên quan.

Băng ngang chuyển sau 5 giây. Thanh dọc chuyển sau 4 giây khi có hơn hai banner. Có thể thao tác bằng chuột hoặc cảm ứng.

Chạy dự án từ thư mục gốc bằng `yarn install --frozen-lockfile` và `yarn dev`. Cần cấu hình Cloudinary trong backend để tải ảnh mới. Ảnh có sẵn của tour và danh mục không cần tải lên lại.
