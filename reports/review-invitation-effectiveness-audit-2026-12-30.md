# Audit hai pha: báo cáo hiệu quả mời đánh giá sau tour

## Pha 1 — hiện trạng và tiêu chí nghiệm thu

### Hiện trạng

- Job thư mời nằm trong `NotificationJob` với key `review-followup:<orderId>:<tourId>`, trạng thái và `sentAt` khi dịch vụ gửi thư chấp nhận.
- Review xác thực lưu `verifiedOrderId`, `targetId` và `createdAt`, có unique index cho một review trên mỗi cặp đơn/tour.
- Màn `/admin/review/invitations` đã theo dõi trạng thái queue và cho phép xếp lại một số job thất bại, nhưng chưa có báo cáo hiệu quả theo thời gian hoặc tour.
- Có thể ghép thư với review qua order/tour trong key; chỉ tính review được tạo sau thời điểm `sentAt` để không quy review cũ cho một thư gửi sau đó.

### Quy tắc cho Pha 2

- Cho lọc ngày bắt đầu, ngày kết thúc và tour; mặc định tháng hiện tại đến hôm nay theo múi giờ `Asia/Ho_Chi_Minh`.
- Kỳ tối đa 366 ngày. API chỉ nhận ngày `YYYY-MM-DD` hợp lệ và tour ID hợp lệ.
- Mốc tính `Đã gửi` là `sentAt`. Mốc tính các trạng thái `Đang chờ`, `Đang gửi`, `Thất bại` là `updatedAt` của job hiện ở trạng thái đó.
- `Review xác thực` chỉ đếm cặp đơn/tour có thư ở trạng thái `sent`, review được tạo sau hoặc đúng thời điểm gửi và không muộn hơn cuối kỳ lọc.
- `Tỷ lệ review trên thư đã gửi = review xác thực / thư đã gửi × 100`; nếu không có thư đã gửi thì bằng 0%.
- Trang phải ghi rõ `sent` là dịch vụ email chấp nhận gửi; báo cáo không khẳng định khách đã nhận/mở thư.
- Dùng quyền `setting-manage`; query có giới hạn kỳ để tránh quét dữ liệu không giới hạn.

### Ma trận kiểm thử

| ID | Trường hợp | Kết quả mong đợi |
|---|---|---|
| RIR01 | Ngày sai, ngày bắt đầu sau ngày kết thúc, kỳ quá 366 ngày hoặc tour ID sai | API trả 400 |
| RIR02 | Lọc ngày theo Asia/Ho_Chi_Minh | Bao gồm đúng đầu/cuối ngày theo múi giờ Việt Nam |
| RIR03 | Job sent, pending, sending, failed | Mỗi job được tính theo mốc thời gian quy định cho trạng thái hiện tại |
| RIR04 | Review ghép đúng order/tour và tạo sau khi thư gửi | Được tính một lần |
| RIR05 | Review trước lúc gửi hoặc ngoài kỳ | Không tính vào tỷ lệ kỳ đó |
| RIR06 | Lọc tour | Chỉ báo cáo số liệu của tour được chọn; danh sách tour vẫn đầy đủ trong kỳ |
| RIR07 | Không có thư sent | Tỷ lệ là 0%, không chia cho 0 |
| RIR08 | Chưa đăng nhập hoặc không có quyền `setting-manage` | Trả 401/403 |

**Kết quả Pha 1:** chỉ bổ sung API tổng hợp và khối báo cáo trong trang thư mời. Không gửi thêm email, không đổi worker, không thay đổi thanh toán/ngân hàng.

## Pha 2 — triển khai và xác minh

### Đã triển khai

- API `GET /api/v1/admin/review/invitations/report` tổng hợp theo ngày và tour; được bảo vệ bằng quyền `setting-manage`.
- Trang `/admin/review/invitations` có bộ lọc ngày/tour, thẻ tổng quan, tỷ lệ review trên thư đã gửi và bảng chi tiết theo tour.
- Báo cáo giữ đúng ngữ nghĩa ở Pha 1; không phát sinh email hoặc thao tác thanh toán.

### Kết quả kiểm thử

| ID | Kết quả |
|---|---|
| RIR01 | Đạt — API trả 400 cho ngày ngược, kỳ quá 366 ngày và tour ID sai. |
| RIR02 | Đạt — test biên đầu ngày và cuối ngày theo `Asia/Ho_Chi_Minh`. |
| RIR03 | Đạt — đếm đúng pending, sending, sent và failed theo mốc thời gian đã quy định. |
| RIR04 | Đạt — chỉ ghép review xác thực của đúng cặp đơn/tour tạo sau khi gửi. |
| RIR05 | Đạt — review được tạo trước lúc gửi không được tính. |
| RIR06 | Đạt — kiểm tra báo cáo tất cả tour và lọc riêng từng tour. |
| RIR07 | Đạt — kỳ không có thư đã gửi trả tỷ lệ 0%. |
| RIR08 | Đạt — chưa đăng nhập trả 401; tài khoản thiếu quyền trả 403. |

### Pha 2 — kết quả cuối

- `corepack yarn test`: đạt 136 backend test và 24 API test, không có test thất bại.
- `corepack yarn typecheck`: đạt backend và frontend.
- `corepack yarn format:tsx:check`: đạt; `git diff --check`: đạt.
- `corepack yarn build`: đạt, Next.js tạo production build thành công.
- API report nằm trong controller; route chỉ khai báo đường dẫn và permission middleware.

**Kết luận:** đạt tiêu chí nghiệm thu Pha 1. Bản triển khai sẵn sàng commit và đưa lên production.
