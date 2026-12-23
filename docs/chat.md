# Chat tư vấn

## Sử dụng

Chạy `yarn install --frozen-lockfile`, sau đó `yarn dev` tại thư mục gốc.
Khách mở nút chat ở góc phải các trang website và gửi tin nhắn. Nhân viên
đăng nhập tại `/admin/chat/list`, chọn hội thoại để trả lời. Trang chat
hiện dùng quyền `setting-manage` của hệ thống quản trị.

## Kết nối

Khi chạy ở cổng 3000, trình duyệt kết nối Socket.IO đến cùng hostname ở
cổng 5000. Cấu hình `CORS_ORIGINS` của backend phải chứa origin frontend
thực tế, ví dụ `http://localhost:3000,http://127.0.0.1:3000`.

Khi triển khai, chuyển tiếp cả HTTP và WebSocket `/socket.io/` qua
reverse proxy đến backend, hoặc đặt `NEXT_PUBLIC_CHAT_SOCKET_URL` thành
origin backend HTTPS trước khi build frontend. Với origin riêng, cookie
đăng nhập nhân viên phải được gửi đến backend theo cấu hình cookie và
chính sách trình duyệt. Ưu tiên cùng origin để tránh hạn chế cookie
bên thứ ba. Bật chuyển tiếp Upgrade và Connection cho WebSocket.

Tin nhắn được lưu MongoDB qua API và phát qua Socket.IO. Khi kết nối lại
hoặc định kỳ lúc mở khung chat, giao diện tải lịch sử qua API. Trình duyệt
giữ khóa phiên khách trong localStorage; xóa dữ liệu trình duyệt sẽ mất
khả năng mở lại phiên đó. API trả tối đa 200 tin gần nhất mỗi hội thoại
và 200 hội thoại gần nhất cho nhân viên. Cần bổ sung phân trang khi số
lượng lớn. Khi chạy nhiều backend instance cần thêm Socket.IO adapter
và cơ chế chia sẻ giới hạn tần suất.
