# Chat tư vấn

## Sử dụng

Chạy `yarn install --frozen-lockfile`, sau đó `yarn dev` tại thư mục gốc.
Khách mở nút chat ở góc phải các trang website và gửi tin nhắn. Nhân viên
đăng nhập tại `/admin/chat/list`, chọn hội thoại để trả lời. Trang chat dùng quyền `chat-serve`. Quản trị có quyền `setting-manage`
cũng được xem và hỗ trợ mọi hội thoại.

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

## Nhân viên và phân công

Nhân viên có quyền `chat-serve` được phân công khi đang mở trang quản trị.
Hội thoại mới được chia luân phiên cho các nhân viên đang kết nối. Khi
nhân viên ngắt hết các tab, hội thoại đang mở được trả về hàng chờ và
phân cho người còn online. Nếu chưa ai online, hội thoại chờ đến khi có
người kết nối. Quản trị xem được toàn bộ hội thoại. Nhân viên có thể kết
thúc hội thoại đã xử lý, và tin mới của khách sẽ mở lại để phân công.

Tạo nhóm quyền và tài khoản demo trong môi trường phát triển bằng lệnh sau
tại thư mục gốc.

```bash
yarn workspace @tour/backend seed:chat
```

Với MongoDB từ xa, chỉ chạy khi đã xác định đúng cơ sở dữ liệu thử nghiệm.

```bash
yarn workspace @tour/backend seed:chat --allow-remote
```

Tài khoản `staff.demo@tour.example.com` được tạo với mật khẩu ngẫu nhiên in một
lần ra terminal. Có thể đặt biến `CHAT_DEMO_PASSWORD` ít nhất 12 ký tự.
Lệnh giữ nguyên mật khẩu nếu tài khoản đã tồn tại, bổ sung quyền chat cho
các nhóm quản trị và từ chối chạy khi `NODE_ENV=production`. Không dùng
tài khoản demo trên hệ thống thật.

Phân công hiện dành cho một tiến trình backend. Khi chạy nhiều instance
cần Socket.IO adapter dùng chung và khóa phân phối dùng chung.
