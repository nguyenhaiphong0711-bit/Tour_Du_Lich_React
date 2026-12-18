# Kết quả kiểm tra chuyển đổi

Đã kiểm tra trên Node.js 24.24.0, Yarn 1.22.22, Next.js 16.5.3 theo yarn.lock.

| Kiểm tra | Kết quả |
| --- | --- |
| TypeScript backend nghiệp vụ, API và frontend; strict riêng cho helper/DTO | Qua |
| Bộ kiểm thử hồi quy nghiệp vụ gốc | 51/51 qua |
| Kiểm thử API JSON, cookie, quyền, CORS, đặt chỗ và VNPay return | 9/9 qua |
| Build production backend và frontend | Qua |
| Trình duyệt: trang chủ SSR → chi tiết → giỏ → đặt đơn → xác nhận | Qua, database trừ đúng số chỗ của tour đã chọn |
| Trình duyệt: đăng nhập → danh sách admin → sửa tour → đăng xuất | Qua, dùng cookie qua Next proxy |
| Trình duyệt: TinyMCE thật, chữ đậm/căn giữa, kéo thả ảnh cũ, thêm ảnh mới và đổi thứ tự lịch trình | Qua, đối chiếu dữ liệu đã lưu trong MongoDB |
| Trình duyệt: đổi số lượng, chọn tour, coupon về chậm, giữ phần giỏ chưa đặt | Qua |
| Trình duyệt: bộ lọc tour/đơn và lịch sử giao dịch/đối soát | Qua |
| Trình duyệt: người chỉ xem không sửa được đơn qua UI hoặc API | Qua |
| Trình duyệt: xác nhận xóa vĩnh viễn tour trong thùng rác | Qua, chỉ dùng dữ liệu tạm |
| Trình duyệt: trang tìm kiếm ở 390 × 844 | Không tràn ngang, không có pageerror |
| Trình duyệt: mở các màn quản trị còn lại, tạo tài khoản khởi tạo và lọc theo trạng thái | Qua |
| Trình duyệt: gallery tour, logo preview, breadcrumb/danh mục và bộ lọc số khách | Qua |
| Trình duyệt: trạng thái 403/404 và biểu đồ hai tháng | Qua |
| Trình duyệt: đăng ký, OTP dùng mail giả lập, xác nhận mật khẩu và đăng nhập lại sau đổi mật khẩu | Qua |
| Bố cục đăng nhập/hồ sơ Next so với Pug gốc (cùng font fallback): sidebar/header/nội dung và các ô nhập | Khớp vị trí/chiều rộng trong sai số 2 px |
| Proxy Next: giữ redirect thanh toán; backend dừng trả JSON 502 rõ nguyên nhân | Qua |
| CRUD: vị trí thanh lọc/nhóm thao tác/phân trang/sidebar so với Pug | Qua với cùng dữ liệu/font fallback, tắt chuyển động trong kiểm thử |
| Phân trang: nhiều trang, trang rỗng, trang quá giới hạn, giữ/xóa điều kiện lọc | Qua |
| Chế độ dev: log console hydration trong trình duyệt sạch không có tiện ích | Không có cảnh báo hydration |
| git diff --check | Qua |

Kiểm thử dùng MongoDB replica set tạm, không đọc hoặc thay đổi database thật. Bộ kiểm thử trình duyệt chạy trên production build.

Các tích hợp Cloudinary, SMTP, VNPay và ZaloPay cần cấu hình thật và thử sandbox khi triển khai. Các kiểm thử hiện tại không chứng minh giao dịch thực với nhà cung cấp đã thành công.

Phần TypeScript mới của API, DTO, helper phản hồi/dữ liệu và frontend có kiểm tra strict. Các module nghiệp vụ khác vẫn còn cấu hình kiểu nới lỏng cho truy vấn động. Kiểm thử upload trình duyệt thay Cloudinary bằng storage tạm; xác nhận được thứ tự multipart/imageOrder và lưu dữ liệu, không chứng minh dịch vụ Cloudinary thật đã hoạt động.

TinyMCE: kiểm tra font mặc định trong iframe, sử dụng thanh căn giữa/chữ đậm, lưu HTML có style rồi đọc lại từ MongoDB tạm. Kiểm tra helper riêng cho font/cỡ chữ, màu, giãn dòng, colspan và chặn script/CSS không được phép. Kiểm thử dùng Tiny Cloud thật; môi trường có HTTPS proxy chỉ chuyển tiếp request Tiny Cloud qua proxy, giữ nguyên method/body/header.

## Tương thích phiên bản Node

Giới hạn cài đặt cho phép Node 22.x, 24.x và 26.x. Mặc định Render vẫn là Node 24 theo `.node-version`. CI chạy đủ bộ kiểm tra trên Linux cho cả ba phiên bản; Windows Node 26 kiểm tra cài thư viện, format, typecheck và build.

Đã thử cài mới bằng Yarn 1.22.22 trên Node 26.15.1, không bỏ qua engines; typecheck, 53 kiểm thử hồi quy, 9 kiểm thử API và production build đạt. `.gitattributes` giữ LF cho TSX khi Git Windows bật autocrlf. Playwright được nâng từ 1.56.1 lên 1.60.0 để tránh lỗi trình cài trình duyệt treo khi giải nén trên Node 26 (microsoft/playwright#40998).
