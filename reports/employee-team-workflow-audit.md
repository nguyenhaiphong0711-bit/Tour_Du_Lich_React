# Kiểm thử luồng nhân viên và đội trưởng

## Pha 1 — Phân tích yêu cầu và thiết kế ca kiểm thử

Đã lập các ca kiểm thử cho quyền truy cập, vòng đời phân công, trùng lịch, thông báo và báo cáo:

- Nhân viên chỉ cập nhật phân công gắn với tài khoản của mình, kể cả khi phân công qua tài khoản đối tác.
- Luồng hợp lệ: chờ/đã xác nhận → đã nhận hoặc từ chối → đang thực hiện → hoàn thành. Chuyển trạng thái sai phải nhận 409.
- Một nhân viên không được có hai phân công đang hoạt động cùng ngày. Phân công đã hủy, từ chối hoặc hoàn thành không chặn việc mới.
- Thông báo chỉ được đọc bởi người nhận; người nhận có thể đánh dấu đã đọc; đội trưởng nhận thông báo khi nhân viên phản hồi.
- Báo cáo tháng bị giới hạn theo đội của đội trưởng; nhân viên thường bị từ chối quyền xem.
- Mô phỏng giao diện kiểm tra nhân viên nhận việc, nhìn thấy thông báo và đội trưởng tải báo cáo.

## Pha 2 — Sửa và xác minh

Đã bổ sung logic tại controller và giao diện; các ca API và mô phỏng trình duyệt đã chạy thành công trên GitHub Actions:

| Môi trường | Định dạng | Typecheck | API test | Build | Playwright |
| --- | --- | --- | --- | --- | --- |
| Ubuntu, Node 22 | Đạt | Đạt | Đạt | Đạt | Đạt |
| Ubuntu, Node 24 | Đạt | Đạt | Đạt | Đạt | Đạt |
| Ubuntu, Node 26 | Đạt | Đạt | Đạt | Đạt | Đạt |
| Windows, Node 26 | Đạt | Đạt | Không chạy trên runner này | Đạt | Không chạy trên runner này |

Run: [GitHub Actions #51987832455](https://github.com/nguyenhaiphong0711-bit/Tour_Du_Lich_React/actions/runs/51987832455).

## Phạm vi nghiệp vụ đã hoàn tất

- Controller kiểm tra chuyển trạng thái và quyền sở hữu phân công.
- Controller chặn trùng phân công đang hoạt động theo nhân viên và ngày.
- Thông báo trong ứng dụng được tải lại mỗi 30 giây; có thao tác đánh dấu đã đọc.
- Báo cáo tháng hiển thị tổng, đã nhận, đang làm, hoàn thành và từ chối theo nhân viên.
- Danh sách tài khoản hiển thị đội đang hoạt động và vai trò trong đội.

## Ghi chú triển khai

Preview Vercel và production cần được xác nhận riêng. Kết nối Vercel trả 403 khi truy vấn deployment trong phiên này; trạng thái đó không được tính là deployment đã xác minh.
