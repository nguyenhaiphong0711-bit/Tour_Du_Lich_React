# Kiểm tra giao diện CRUD và hydration

## Giao diện quản trị

Danh mục, tour, đơn hàng dùng đúng các khối `panel.list-panel`, `table-toolbar`, `toolbar-filters`, `bulk-toolbar`, `inner-change-status`, `table-2` và `section-7` của template gốc. Không dàn các bộ lọc nâng cao ra thành một hàng riêng. Tour/đơn giữ phần lọc nâng cao trong popover “Bộ lọc”.

Phân trang lấy `page`, `skip`, `totalRecord`, `totalPage` từ API, hiển thị “Hiển thị … / … bản ghi” và dropdown chọn trang. Chỉ hiện dropdown khi có nhiều trang. Thay bộ lọc bắt đầu lại trang đầu; chọn trang giữ các điều kiện đang lọc. Không tự tạo các nút trang từ số dòng đang hiển thị.

Sidebar có vùng menu cuộn riêng và giữ nguyên vị trí bên trái khi danh sách dài hoặc cuộn ngang bảng. Ở kích thước mobile, mở sidebar bằng nút menu trên header như bản gốc.

## Cảnh báo có thuộc tính `bis_*`

Các thuộc tính `bis_skin_checked`, `bis_register`, `__processed_*` trong ảnh báo lỗi không được sinh bởi mã nguồn ứng dụng. Đây là dấu hiệu HTML bị một tiện ích hoặc phần mềm kiểm tra web chèn thêm trước khi React hydrate. Next.js cũng liệt kê tiện ích trình duyệt sửa HTML là một nguyên nhân hydration mismatch:

https://nextjs.org/docs/messages/react-hydration-error

Cách phân biệt:

1. Mở cùng URL localhost trong cửa sổ ẩn danh (Ctrl+Shift+N) hoặc hồ sơ trình duyệt sạch không bật tiện ích.
2. Nếu cảnh báo biến mất, kiểm tra tiện ích can thiệp trang và tắt quyền chạy của tiện ích đó trên localhost.
3. Nếu vẫn còn, kiểm tra diff trong cảnh báo: thuộc tính hoặc nội dung cụ thể nào khác nhau, thay vì chỉ nhìn tên component.

Không dùng `suppressHydrationWarning` trên toàn bộ giao diện hoặc xóa các thuộc tính DOM hàng loạt để giấu lỗi. Bộ kiểm thử trình duyệt kiểm tra cả lỗi JavaScript và log console hydration trong môi trường sạch. Có thể chạy riêng ở chế độ dev bằng `FRONTEND_TEST_MODE=development yarn test:frontend` trên Bash (PowerShell: `$env:FRONTEND_TEST_MODE="development"; yarn.cmd test:frontend`). Chỉ dùng database tạm của bộ kiểm thử, không dùng database thật.
