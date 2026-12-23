# Kiểm toán sáu nghiệp vụ du lịch

Phạm vi gồm đổi/hủy, vé QR, báo giá, đặt cọc, hướng dẫn viên và thông báo trong tài khoản. Đối chiếu `docs/business-rules.md` và các route, helper, model hiện có. Các quy tắc mới về thời hạn và tỷ lệ là giả định triển khai cần được chủ dự án xác nhận.

| Nghiệp vụ | Trạng thái | Severity |
| --- | --- | --- |
| Hủy và hoàn tiền | PASS | High |
| Đổi lịch và tồn chỗ | MISSING_TEST | High |
| Vé PDF và quyền sở hữu | PASS | High |
| Báo giá và nhận báo giá | PASS | High |
| Thanh toán từng phần | PASS | High |
| Check-in theo phân công | PASS | High |
| Thông báo riêng tư | PASS | High |
| Nhắc hạn trả phần còn lại | FAIL | Medium |

## Phát hiện

- Nhắc hạn còn lại chưa có. Kỳ vọng có thông báo khi đến hạn, thực tế helper vận hành chỉ nhắc lịch đi và phụ thuộc cấu hình email. Xem `backend/helpers/operations.helper.ts`, hàm processMail. Chưa có test tự động cho hạn cọc.
- Đổi lịch cần kiểm tra hoàn tồn và hủy mã vé cũ. Chưa có test cho nhánh đổi tại `backend/routes/admin/travel.route.ts`.
- Các nhánh đã có test chạy trong `backend/tests/travel.test.js`, 5/5 đạt. Test dùng MongoDB replica set trong bộ nhớ, chưa gọi cổng thanh toán thật.
- Hồi quy thanh toán bị lỗi. Kỳ vọng giao dịch đến sau hủy được đánh dấu đã thu và cần đối soát, thực tế trạng thái còn unpaid. Bằng chứng `backend/tests/integration.test.js:348`, lỗi assertion dòng 361 trong lần chạy toàn bộ. Nguồn `backend/helpers/payment.helper.ts`, nhánh settle.
