# Vận hành tour và CRM

## Lịch khởi hành

Vào Quản trị → Lịch khởi hành với quyền `tour-edit`. Mỗi lịch có ngày, giá,
số chỗ còn và trạng thái riêng. Khi tạo lịch đầu tiên, tour chuyển sang quản lý
theo lịch. Hệ thống chặn chuyển nếu còn đơn cũ đang giữ chỗ. Hãy xử lý các đơn
đó trước khi chuyển. Không đổi ngày hoặc tour của lịch đã tạo. Tạm dừng lịch
để ngừng bán. Số chỗ nhập là số còn có thể bán.

Khách chọn lịch ở trang chi tiết tour. Giỏ hàng và đơn tổng đài dùng cùng mã
lịch. Giá và tồn được xác nhận trên máy chủ trong giao dịch MongoDB. Hủy đơn
hoặc hết thời gian giữ chỗ sẽ hoàn đúng lịch.

## Vận hành và CRM

Quyền `operations-manage` hoặc `setting-manage` mở trang Vận hành và CRM.
Các mục gồm hồ sơ và lịch gọi lại, danh sách đoàn, hồ sơ hoàn tiền, báo cáo,
nhật ký, hàng đợi thư và điểm tham quan. Danh sách đoàn có thể xuất CSV hoặc
in thành PDF bằng trình duyệt. Danh sách xuất trong màn hình lấy dữ liệu đơn
gần đây đang được tải.

Hoàn tiền được lập cho đơn đã hủy và đã thanh toán. Nhân viên duyệt rồi ghi mã
đối soát khi xác nhận đã hoàn. Chức năng này lưu hồ sơ đối soát và không tự
chuyển tiền qua ngân hàng hoặc cổng thanh toán.

Báo cáo thống kê đơn đã thanh toán và chưa hủy, doanh thu theo tháng, số khách
theo tour, đơn tổng đài theo người tạo và thời gian phản hồi chat đầu tiên.

## Thông báo và thư

Tài khoản có quyền vận hành nhận thông báo đơn mới và thanh toán khi đang
mở quản trị và kết nối Socket.IO. Có thể cấu hình
`NEXT_PUBLIC_CHAT_SOCKET_URL` và `CORS_ORIGINS` theo địa chỉ triển khai.
Thông báo trực tiếp chỉ dành cho phiên đang kết nối.

Khách nhập email để nhận xác nhận. Nhắc lịch cần khách chọn đồng ý.
Hàng đợi gửi qua Gmail khi có `GMAIL_USER` và `GMAIL_PASS`, thử lại tối đa
năm lần. Máy chủ quét mỗi phút. Thiếu SMTP thì thư tiếp tục chờ. Không đưa
mật khẩu hoặc khóa dịch vụ vào Git.

## Khám phá

Tour yêu thích, so sánh tối đa bốn tour và lịch sử xem được lưu trong trình
duyệt. Gợi ý sử dụng danh mục của tour đã xem hoặc lượt đặt đã thanh toán.
Bản đồ dùng OpenStreetMap khi khách chọn một điểm đã được nhập trong quản trị.
