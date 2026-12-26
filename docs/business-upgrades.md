# Nâng cấp nghiệp vụ

## Khiếu nại

Khách đăng nhập gửi khiếu nại tại Tài khoản → Hỗ trợ cho đơn của mình, sau đó theo dõi trạng thái, timeline và phản hồi. Quản trị mở Vận hành và CRM → Khiếu nại để tiếp nhận, giải quyết hoặc từ chối. Trạng thái cuối cần có phản hồi; cập nhật dùng version để chống ghi đè và tạo thông báo cho khách. API chỉ trả dữ liệu an toàn theo vai trò. Chi tiết nằm trong docs/business-rules.md và reports/customer-complaint-audit.md.

## Khách hàng và công nợ

CRM hiển thị tối đa 50 đơn gần nhất theo số điện thoại chính xác.
Số điện thoại là tiêu chí tra cứu nội bộ, không xác nhận danh tính khách.
Quản lý kinh doanh → Công nợ khách hàng hiển thị phần còn thu của đơn
chưa hủy và lọc theo hạn thanh toán. Đơn không có hạn vẫn nằm trong danh
sách chung.

Công nợ đối tác được lập theo chứng từ và tour. Mỗi lần chi lưu mã chứng từ,
số tiền và thời điểm; hệ thống chặn khoản chi vượt và mã trùng trong cùng
khoản công nợ. Danh sách có tổng hợp, tìm kiếm/lọc theo trạng thái, xem lịch
sử chi và xuất CSV. Thao tác chỉ ghi sổ, không chuyển tiền ngân hàng.
Quy tắc chi tiết và giới hạn tệp xuất nằm trong docs/business-rules.md.

## Điều hành và hợp đồng

Lịch điều hành nhóm phân công theo tháng và ngày, cảnh báo đối tác có
nhiều phân công cùng ngày để nhân viên kiểm tra.

Hợp đồng lấy thông tin đơn tại thời điểm tạo. Nhân viên nhập điều khoản,
lưu dự thảo, chốt và tải PDF. Bản chốt không chỉnh sửa qua giao diện.
Việc ký và xác nhận điều khoản với khách được thực hiện theo quy trình
của đơn vị. Khi đơn thay đổi, hợp đồng đã tạo không tự cập nhật.

## Chăm sóc sau chuyến đi

Khách bật tùy chọn nhận email mời đánh giá trong tài khoản. Khi đơn đã
hoàn thành và thanh toán đủ, tiến trình bảo trì đưa một lời mời vào hàng
đợi thư. Hệ thống kiểm tra lại đồng ý trước khi gửi. Cần cấu hình SMTP
và chạy tiến trình bảo trì hoặc lịch gọi bảo trì trên môi trường triển khai.
