# Audit hai pha: theo dõi thư mời đánh giá trong admin

## Pha 1 — hiện trạng và tiêu chí nghiệm thu

### Hiện trạng

- Thư mời đánh giá được lưu trong model `NotificationJob` với `key`, `email`, `subject`, `content`, `status`, `attempts`, `nextAt`, `leaseUntil` và `sentAt`.
- Key của thư mời mới có dạng `review-followup:<orderId>:<tourId>`. Job được xử lý bất đồng bộ; worker tự retry lỗi tạm thời tối đa 5 lần và kiểm tra lại `reviewOptIn` ngay trước khi gửi.
- Trang `/admin/review/list` hiện chỉ xem và lọc đánh giá/bình luận. Chưa có màn hình theo dõi trạng thái thư mời hoặc thao tác retry.
- Order lưu trạng thái, customerId và snapshot item; review xác thực liên kết bằng `verifiedOrderId` và `targetId`. Có thể kiểm tra lại đủ điều kiện ngay trong controller trước khi xếp lại một thư thất bại.
- API quản trị xác thực token trước khi vào route. Trang đánh giá đang dùng quyền `setting-manage`; trang mới có thể dùng cùng quyền để phù hợp với khu vực quản trị hiện hành.

### Quy tắc triển khai

- Chỉ đưa job có key theo cặp order/tour vào danh sách, không trộn các mail công việc khác hoặc key mời cũ cấp đơn.
- Danh sách hỗ trợ lọc trạng thái, tìm theo email/tên tour/mã đơn, phân trang và hiển thị trạng thái, số lần thử, thời điểm gửi/cập nhật.
- Chỉ cho retry job đang `failed`. Trước khi xếp lại phải xác nhận đơn vẫn tồn tại, chưa xóa, đã hoàn thành và thanh toán đủ; tài khoản vẫn bật consent; tour còn hiển thị; khách chưa gửi review xác thực cho cặp order/tour.
- Retry chỉ cập nhật job về `pending` để worker hiện tại gửi thư. Không gửi email trực tiếp từ request HTTP. Worker vẫn kiểm tra consent lần cuối.
- Thao tác retry phải là cập nhật có điều kiện theo `_id` và `status: failed`, để hai quản trị viên không thể đồng thời tạo hai lần retry.
- Logic nghiệp vụ ở `controllers/admin/review.controller.ts`; route chỉ gắn middleware quyền và handler.

### Ma trận kiểm thử

| ID | Trường hợp | Kết quả mong đợi |
|---|---|---|
| RI-A01 | Chưa đăng nhập hoặc thiếu quyền `setting-manage` | API trả 401/403 |
| RI-A02 | Job thuộc mail khác hoặc key legacy cấp đơn | Không xuất hiện trong danh sách |
| RI-A03 | Lọc trạng thái, keyword, trang | Chỉ trả đúng kết quả và metadata phân trang |
| RI-A04 | Retry job không còn ở trạng thái `failed` | Từ chối, không sửa job |
| RI-A05 | Retry `failed` khi đơn còn hoàn thành, paid, consent bật, tour hiển thị, chưa có review | Chuyển sang `pending`, đặt `nextAt` hiện tại, cập nhật email hiện tại và retry metadata |
| RI-A06 | Tắt consent, đổi trạng thái đơn, ẩn/xóa tour hoặc đã có review trước retry | Từ chối, job giữ nguyên `failed` |
| RI-A07 | Hai request retry đồng thời | Chỉ một request cập nhật thành công |

**Kết quả Pha 1:** thay đổi giới hạn ở API và giao diện admin cho queue thư mời. Không thay luồng thanh toán, ngân hàng hoặc chính sách consent.

## Pha 2 — triển khai và kết quả

### Đã triển khai

- Thêm `/admin/review/invitations` dưới nhóm quyền `setting-manage`, không thay trang admin chỉ đọc đánh giá hiện có.
- Trang có số lượng đang chờ/đang gửi/đã gửi/thất bại, lọc theo trạng thái, tìm email/mã đơn/tên tour, phân trang và hiển thị số lần thử cùng thời điểm gửi/cập nhật.
- Chỉ các job có key đúng cặp order/tour được hiển thị. Email thông báo thường và key mời cũ cấp đơn không lọt vào danh sách.
- Chỉ thư thất bại mới có thể xếp lại. Controller xác nhận đơn còn tồn tại, không bị xóa, đã hoàn thành và thanh toán đủ; khách còn bật consent và có email; tour còn hiển thị; khách chưa gửi review xác thực.
- Khi xếp lại, hệ thống làm mới email/nội dung/liên kết theo dữ liệu hiện tại, reset số lần thử của chu kỳ mới, ghi số lần/thời điểm/người thao tác rồi đưa job về `pending`. Worker vẫn là thành phần gửi thư và kiểm tra consent lần cuối.
- Cập nhật theo điều kiện `status: failed` nên hai admin retry cùng lúc chỉ có một thao tác thành công.
- Logic nằm ở `backend/controllers/admin/review.controller.ts`; route chỉ gắn middleware và handler.

### Kết quả kiểm tra

| Kiểm tra | Kết quả |
|---|---|
| Backend regression suite | 136/136 qua |
| API suite | 23/23 qua, gồm quyền 401/403, lọc/tìm kiếm, key legacy, retry đồng thời, consent tắt, tour ẩn, đơn chưa hoàn thành, review đã tồn tại và HTML escaping |
| Typecheck backend + frontend | Qua |
| Prettier check toàn bộ TSX | Qua |
| Production build | Qua |
| `git diff --check` | Qua |

Test sử dụng MongoDB Memory Server và không gửi email thật. Không thay đổi thanh toán hay tích hợp ngân hàng.
