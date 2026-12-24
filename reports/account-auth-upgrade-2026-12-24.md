# Báo cáo nâng cấp tài khoản khách hàng — 24/12/2026

## Phần đã hoàn thiện

- Header storefront có lối vào **Đăng nhập** và **Đăng ký**.
- Khi đang mở trang tài khoản, bấm **Đăng ký** hoặc **Đăng nhập** trên header sẽ đổi đúng chế độ theo query string; mã và trạng thái cũ được xóa khi chuyển chế độ.
- Trang tài khoản có hai chế độ riêng. Đăng ký nhận OTP 6 số qua email, mã hết hạn sau 10 phút, giới hạn lần thử và chỉ dùng một lần. OTP được ràng buộc với mục đích đăng ký hoặc đăng nhập; email đã có tài khoản không thể đăng ký trùng.
- Gmail App Password được bỏ dấu cách nhóm trước khi kết nối SMTP. Lỗi gửi thư được ghi log bằng mã SMTP, không ghi địa chỉ email hoặc thông tin xác thực.
- API tạo đơn yêu cầu cookie tài khoản khách hợp lệ. Gọi API trực tiếp khi chưa đăng nhập nhận `401`.
- Checkout lưu giỏ trong local storage. Khi API chặn người chưa đăng nhập, trang chuyển đến `/account?mode=signin&returnTo=%2Fcart`; sau xác thực sẽ trở lại giỏ.
- Trang admin **Khách hàng** liệt kê tài khoản đã xác minh, email, điện thoại, số đơn, tổng tiền đã thanh toán và ngày tạo. Danh sách vẫn dùng quyền `user-view`.
- Thêm lệnh `yarn dev:reset` để xóa cache Next.js local rồi khởi động frontend. Lệnh chỉ xóa `frontend/.next`, không đổi cài đặt hay dữ liệu production. Khi thiếu package trong cài đặt workspace, chạy `yarn install --frozen-lockfile` tại thư mục gốc trước.

## Kiểm thử

| Kiểm tra | Kết quả |
|---|---:|
| Backend unit/integration | 90/90 PASS |
| API integration | 20/20 PASS |
| TypeScript backend và frontend | PASS |
| Next.js production build | PASS |
| Kiểm tra khoảng trắng `git diff --check` | PASS |
| Trình duyệt Playwright | BLOCKED: Chromium chưa có trong executor; tải từ CDN trả HTTP 403 |

Kiểm thử gồm OTP đăng ký/đăng nhập, email trùng, mục đích mã OTP sai, đặt tour khi chưa có cookie, đặt tour có cookie, xác thực giá/tồn và quyền admin.

## Lưu ý môi trường local

`socket.io-client` đã có trong dependencies của frontend và bản build sạch resolve được module. Lỗi trên ảnh phù hợp với cache `.next` cũ hoặc lần cài workspace chưa hoàn tất. Có thể thử lần lượt:

```powershell
yarn install --frozen-lockfile
yarn dev:reset
```

Bản Next.js đã build sạch thành công, không còn lỗi resolve `socket.io-client` ở bước build. Kiểm thử trình duyệt bị chặn vì executor chưa có Chromium và máy chủ tải Playwright trả HTTP 403. Lệnh reset cache chỉ tác động local và không thay cấu hình production.

## Phạm vi quản trị

Trang admin hiện là danh sách hồ sơ khách đã xác minh và số liệu đặt tour, theo quyền xem hiện có. Chưa thêm thao tác sửa hoặc khóa tài khoản khách vì mô hình hiện chưa có trạng thái khóa khách hàng.
