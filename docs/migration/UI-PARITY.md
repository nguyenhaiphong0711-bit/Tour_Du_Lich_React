# Đối chiếu giao diện Pug và Next.js

Toàn bộ 39 template trang hiện có (32 quản trị, 7 phía khách) có giao diện tương ứng trong Next.js. Trang quản trị dùng route động và các component dùng chung; không tạo một bộ CRUD riêng cho từng tài nguyên. Giao diện lấy trực tiếp từ repo gốc `Tour_Du_Lich` tại commit `0abb01b`. CSS, hình ảnh và SVG gốc được giữ; CSS chỉ được thêm scope để phần quản trị và phần khách không ghi đè nhau. Không dùng bộ màu/bố cục thiết kế lại.

| Template Pug trong `backend/views` | Đường dẫn Next.js / component |
| --- | --- |
| client/pages/home | `/`: tìm tour, số khách, danh mục ưu tiên và tin tĩnh |
| client/pages/search | `/search`: bộ lọc điểm đi/đến, ngày, giá, số khách |
| client/pages/tour-list | `/category/[slug]`: breadcrumb, tên, ảnh, mô tả và danh sách tour |
| client/pages/tour-detail | `/tour/[slug]`: ảnh lớn/thumbnail, thông tin, lịch trình, đặt chỗ; URL cũ `/tour/detail/:slug` được chuyển tiếp |
| client/pages/cart | `/cart`: số lượng, chọn tour, coupon, thông tin khách và thanh toán |
| client/pages/order-success | `/order/success`: trạng thái, cảnh báo đối soát, tour/giá đã chốt, giảm giá, chuyển khoản và thanh toán trực tuyến |
| client/pages/payment-error | `/order/payment-error`: thông báo và lối về giỏ |
| admin/pages/login, register, register-initial | `/admin/account/login`, `/register`, `/register-initial` qua AuthForm |
| admin/pages/forgot-password, otp-password, reset-password | `/admin/account/forgot-password`, `/otp-password`, `/reset-password` qua AuthForm |
| admin/pages/dashboard | `/admin/dashboard`: thống kê, doanh thu so với tháng trước, tình trạng đơn và đơn gần đây |
| admin/pages/tour-list, tour-create, tour-edit, tour-trash | `/admin/tour/list`, `/create`, `/edit/:id`, `/trash` |
| admin/pages/category-list, category-create, category-edit | `/admin/category/list`, `/create`, `/edit/:id` |
| admin/pages/order-list, order-edit | `/admin/order/list`, `/edit/:id` |
| admin/pages/user-list | `/admin/user/list`: khách hàng, điện thoại, số đơn, tổng chi, đơn gần nhất |
| admin/pages/contact-list | `/admin/contact/list`: tìm email, ngày đăng ký, xóa theo quyền |
| admin/pages/coupon-list | `/admin/coupon/list`: tạo/cập nhật theo mã, điều kiện, hạn dùng, bật/tắt |
| admin/pages/setting-list | `/admin/setting/list` |
| admin/pages/setting-website-info, setting-branding | `/admin/setting/website-info`, `/branding`: logo/favicon, xem trước ảnh, gỡ ảnh, liên hệ/ngân hàng |
| admin/pages/setting-account-admin-list, setting-account-admin-create, setting-account-admin-edit | `/admin/setting/account-admin/list`, `/create`, `/edit/:id`: đủ trạng thái khởi tạo/hoạt động/tạm dừng |
| admin/pages/setting-role-list, setting-role-create, setting-role-edit | `/admin/setting/role/list`, `/create`, `/edit/:id`: chọn nhóm quyền |
| admin/pages/profile-edit, profile-change-password | `/admin/profile/edit`, `/change-password`: chức danh/nhóm quyền chỉ xem, xác nhận mật khẩu, đăng nhập lại sau đổi mật khẩu |
| admin/pages/access-denied, error-404 | PageState theo HTTP 403/404 trong quản trị; Next not-found cho đường dẫn khách không tồn tại |

## Đối chiếu với giao diện gốc

- Nhóm route `(storefront)` có header, footer, menu danh mục riêng; trang `/admin` không nằm trong layout khách.
- AdminChrome dùng đúng cấu trúc header/sider/main và SVG gốc, có menu thu gọn và menu mobile.
- Trang chủ giữ banner nền, form tìm kiếm, thẻ sản phẩm và khối tin tĩnh. Trang danh mục/tìm kiếm giữ bộ lọc bên trái; chi tiết tour giữ gallery/thông tin bên trái và đặt chỗ bên phải; giỏ giữ bố cục hai phần giỏ/khách hàng.
- Hồ sơ, tài khoản, cài đặt, tour và phân quyền dùng lại lớp CSS và cấu trúc biểu mẫu gốc. TinyMCE dùng lại Tiny Cloud của project gốc, tích hợp React cho vòng đời từng editor; bộ quản lý ảnh giữ API lưu dữ liệu hiện có.
- Kiểm thử mở bản Pug và Next với cùng dữ liệu tạm, so sánh vị trí/chiều rộng sidebar, header, nội dung và các ô hồ sơ trong sai số 2 px; có chụp ảnh để kiểm tra trực quan. Đây là kiểm tra hình học của màn hồ sơ, không phải kiểm tra từng pixel của mọi màn.

## Phần dùng chung

- Menu danh mục nhiều cấp, liên hệ điện thoại/email, đăng ký nhận tin, favicon và footer lấy cấu hình từ API.
- TourSearch dùng ở trang chủ và tìm kiếm; TourGallery tách khỏi biểu mẫu đặt chỗ. Biểu mẫu hiển thị đơn giá/số chỗ và tổng dự kiến theo số khách; số tour trong giỏ cập nhật trên menu.
- OrderItems dùng chung trang xác nhận của khách và chi tiết đơn quản trị, không đưa lịch sử giao dịch quản trị ra trang khách.
- AdminForm, AdminFilters, AdminCell, ImageField, PageState dùng chung; dashboard được tách khỏi trang điều phối quản trị.
- Bảng danh sách định dạng tiền, ngày và trạng thái tiếng Việt; gom số chỗ/lịch sử cập nhật và chọn tất cả trên trang. Thanh `section-7` hiển thị số bản ghi và dropdown chọn trang theo dữ liệu phân trang của API.
- Thùng rác chỉ hiện khôi phục/xóa vĩnh viễn; hỗ trợ thao tác hàng loạt với xác nhận trước khi xóa.

Khối tin tức ở bản Pug chỉ có nội dung tĩnh và liên kết `#`, không có model/API bài viết. Next giữ các thẻ nội dung và ảnh cũ dưới dạng bài tĩnh, không tạo liên kết giả. Xây CMS/bài viết là tính năng mới ngoài đợt chuyển giao diện này.

## Ranh giới kiểm thử

Build production và bộ trình duyệt dùng MongoDB tạm. Bộ trình duyệt mở các màn quản trị, thử giỏ/đơn, ảnh/lịch trình, tạo tài khoản chờ kích hoạt, bộ lọc, trang 403/404 và mobile. Không khẳng định mọi tổ hợp CRUD hoặc mọi kích thước màn hình đã được thử. Cloudinary và cổng thanh toán vẫn cần cấu hình/sandbox riêng.

`backend/views`, app tương thích và Pug được giữ làm mốc đối chiếu, chạy hồi quy. Ứng dụng API mới không dùng chúng để trả giao diện. Chưa xóa phần này trong đợt chỉ tập trung chuyển giao diện.

## Thanh công cụ CRUD

Danh mục, tour và đơn hàng giữ panel danh sách, thanh tìm kiếm/lọc, nhóm thao tác hàng loạt và phân trang ở đúng vị trí template gốc. Tài khoản, nhóm quyền, khách hàng, liên hệ, thùng rác và coupon giữ bố cục riêng của từng màn, không dùng một hàng filter chung. Lọc nâng cao tour/đơn nằm trong popover “Bộ lọc”.

Bộ trình duyệt đối chiếu vị trí/kích thước các khối CRUD với Pug trên cùng dữ liệu, font fallback và chế độ reduced motion để không đo giữa lúc CSS đang chuyển trạng thái. Kiểm tra thêm nhiều trang, trang vượt giới hạn, danh sách rỗng, giữ điều kiện lọc khi chọn trang và quay về trang đầu khi đổi bộ lọc. Xem `DEBUGGING.md` để phân biệt cảnh báo hydration do HTML bị tiện ích trình duyệt chèn thuộc tính `bis_*`.

## TinyMCE

Bỏ bộ soạn thảo Tiptap thay thế. TinyMCE dùng cho giới thiệu tour, mô tả danh mục và từng ngày lịch trình; cleanup khi tháo component và chờ upload ảnh khi lưu. Khôi phục nhóm công cụ đầy đủ, thêm font/cỡ chữ và bảng. Nền trang giấy A4 dùng Times New Roman 13pt, giãn dòng 1,5 theo yêu cầu soạn như Word. Repo gốc hiện chỉ còn cấu hình rút gọn, không có CSS trang Word riêng để khẳng định khớp từng pixel.

Backend cho phép có kiểm soát các thuộc tính CSS văn bản/bảng; vẫn loại bỏ script, sự kiện, URL nguy hiểm và CSS ngoài danh sách cho phép. Tiny Cloud vẫn cần mạng và key/domain hợp lệ như project cũ.
