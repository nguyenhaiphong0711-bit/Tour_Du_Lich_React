# Kiểm thử luồng nhân viên và đội trưởng

## Pha 1 — Kiểm thử yêu cầu và rủi ro

- Xác nhận nhân viên chỉ thao tác được phân công gắn trực tiếp hoặc qua tài khoản đối tác của chính mình.
- Xác nhận chuyển trạng thái hợp lệ: chờ/đã xác nhận → đã nhận hoặc từ chối → đang thực hiện → hoàn thành; thử chuyển ngược và trạng thái không hợp lệ.
- Kiểm tra xung đột hai phân công đang hoạt động cùng nhân viên trong cùng ngày; ngoại lệ cho việc đã hủy, từ chối hoặc hoàn thành.
- Kiểm tra thông báo giới hạn theo người nhận, đánh dấu đã đọc, thông báo cho đội trưởng.
- Kiểm tra báo cáo theo tháng, giới hạn phạm vi đội trưởng và từ chối nhân viên thường.
- Mô phỏng giao diện nhân viên nhận việc và đội trưởng tải báo cáo.
- Rủi ro rà soát: liên kết đối tác–tài khoản; timezone của ngày dịch vụ; trạng thái cũ phải tiếp tục hoạt động.

## Pha 2 — Xác minh

Các trường hợp API và mô phỏng giao diện đã được bổ sung vào bộ kiểm thử dự án. Kết quả thực thi sẽ được ghi sau khi GitHub Actions hoàn tất trên pull request; không đánh dấu đạt trước khi có log CI.
