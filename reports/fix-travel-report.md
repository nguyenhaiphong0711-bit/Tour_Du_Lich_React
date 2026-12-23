# Báo cáo sửa và xác minh sáu nghiệp vụ du lịch

## Thay đổi

| Nhóm | Thực hiện | Tệp chính |
| --- | --- | --- |
| Đổi/hủy | Kiểm tra chủ đơn, thời hạn, giữ và trả tồn trong giao dịch; tạo khoản hoàn chờ đối soát | backend/routes/client/travel.route.ts, backend/routes/admin/travel.route.ts |
| Vé | PDF tiếng Việt, QR riêng, vô hiệu vé cũ khi đổi lịch | backend/helpers/ticket.helper.ts, backend/models/travel-ticket.model.ts |
| Báo giá | Điều hành báo giá và nhập lịch trình riêng, khách nhận một lần và kiểm tra lại chỗ | backend/helpers/booking.helper.ts, frontend/src/components/travel-admin.tsx |
| Cọc | Cọc 30%, ghi nhận từng khoản, nhắc hạn, chống ghi trùng chứng từ | backend/helpers/payment.helper.ts, backend/controllers/client/order.controller.ts |
| Hướng dẫn viên | Phân quyền, gắn tài khoản đối tác, kiểm tra đoàn và check-in một lần | backend/routes/admin/guide.route.ts, frontend/src/components/guide-portal.tsx |
| Thông báo | Lưu riêng theo khách, đánh dấu đã đọc, nhắc hạn cọc | backend/helpers/travel-notice.helper.ts, frontend/src/components/travel-center.tsx |

Sửa hồi quy thanh toán đến muộn để ghi nhận tiền đã nhận và yêu cầu đối soát. Bổ sung kiểm tra ngày phân công khi hướng dẫn viên được giao theo tour, cập nhật hạn cọc khi đổi lịch.

## Xác minh

- Trước sửa, 5 kiểm thử mới đạt, bộ đầy đủ có 1 lỗi hồi quy thanh toán đến muộn.
- Sau sửa, bộ backend đạt 80/80, API đạt 19/19. Bộ nghiệp vụ mới đạt 6/6.
- Build backend và frontend, kiểm tra kiểu dữ liệu hai bên đạt.
- Kiểm thử trình duyệt bản production đạt các luồng hiện có. Bổ sung kiểm tra gửi yêu cầu báo giá trong tài khoản khách.
- Dùng MongoDB replica set tạm và dữ liệu giả lập. Không gọi cổng thanh toán thật hoặc gửi email thật.

## Giới hạn

- Tỷ lệ cọc và chính sách hoàn là giả định nghiệp vụ cần chủ dự án xác nhận trước khi áp dụng thực tế.
- Hoàn tiền được lập để đối soát thủ công, chưa chuyển tiền tự động.
- Báo giá có thể lưu lịch trình riêng dạng văn bản, nhưng tồn chỗ vẫn dựa trên tour và lịch có sẵn.
- Camera quét QR cần trình duyệt hỗ trợ BarcodeDetector và quyền camera qua HTTPS hoặc localhost. Có thể dùng máy quét nhập mã.
- Chưa xác minh giao dịch với nhà cung cấp thật và chưa kiểm thử tải đồng thời ở quy mô production.
