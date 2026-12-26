# Pha 1 — Rà soát luồng khiếu nại khách hàng

**Ngày rà soát:** 26/12/2026  
**Phạm vi:** Giao diện khách, API client, màn Vận hành và CRM, quyền, trạng thái và test.

## Hiện trạng đã xác minh

- Khách có màn tại `/account/support`, nằm trong menu tài khoản. Form chọn đơn, nhập tiêu đề/nội dung; danh sách hiện trạng thái và phản hồi gần nhất.
- API khách `GET/POST /api/v1/complaints` xác thực khách và chỉ cho gửi khiếu nại cho đơn thuộc tài khoản đó.
- Admin dùng `/admin/operations/complaints`; quyền `operations-manage` hoặc `setting-manage`; cập nhật có kiểm tra version và ghi lịch sử.
- Chuyển trạng thái cho phép pending → processing/rejected và processing → resolved/rejected. Kết thúc yêu cầu phản hồi; cập nhật tạo thông báo cho khách.

## Ma trận phát hiện

| ID | Mức | Phát hiện | Ảnh hưởng | Hướng xử lý Pha 2 |
| --- | --- | --- | --- | --- |
| CMP-01 | Cao | API client trả raw complaint có `assignedTo` và actor ID trong history; danh sách không có trang, chỉ lấy tối đa 100. | Client thấy metadata nội bộ và khiếu nại cũ hơn 100 bị khuất. | Chuẩn hóa DTO chỉ gồm thông tin khách cần xem; thêm phân trang và tổng số. |
| CMP-02 | Cao | Client chỉ thấy trạng thái hiện tại và phản hồi cuối, không thấy timeline chuyển trạng thái. | Khách khó theo dõi quá trình xử lý. | Hiển thị lịch sử trạng thái/phản hồi theo thời gian, ẩn actor ID. |
| CMP-03 | Trung bình | Admin chỉ thấy orderId, không có mã đơn/tên khách; lịch sử xử lý không hiện trên màn hình. | CRM khó nhận biết ngữ cảnh và rà lại lần xử lý. | Bổ sung mã đơn/tên khách và timeline chỉ đọc. |
| CMP-04 | Trung bình | Client UI ít trạng thái tải/rỗng/lỗi; form chưa vô hiệu hóa khi không có đơn hợp lệ. | Khách có thể không hiểu vì sao danh sách trống hoặc thao tác thất bại. | Thêm empty/loading/error rõ ràng, ràng buộc submit và giữ nội dung khi lỗi. |
| CMP-05 | Cao | Chưa có test nghiệp vụ riêng cho quyền sở hữu đơn, phân quyền CRM, chuyển trạng thái, phản hồi, xung đột version và phân trang. | Các quy tắc quan trọng chưa được bảo vệ trước regression. | Thêm API test và Playwright mô phỏng luồng khách → admin → khách. |

## Pha 2 cần đạt

1. API client chỉ trả DTO an toàn, phân trang ổn định và chỉ hiển thị khiếu nại của chủ tài khoản.
2. Admin nhìn thấy đúng khách/đơn, timeline và trạng thái; quy tắc chuyển trạng thái cùng version concurrency giữ nguyên.
3. Client nhìn thấy timeline và thông báo trạng thái rõ; form chặn thiếu dữ liệu và tải lại danh sách sau gửi.
4. Test hai chiều: khách không xem/gửi thay người khác; role không đúng bị 403; admin xử lý và phản hồi; khách thấy thay đổi; version cũ bị 409.
5. Cập nhật docs, CI đầy đủ, merge và xác minh Vercel production.


## Pha 2 — Hoàn tất và kiểm thử

| Hạng mục | Kết quả |
| --- | --- |
| Client API | DTO an toàn, không trả mã người xử lý/actor nội bộ; chỉ lấy khiếu nại của tài khoản hiện tại; phân trang 20 mục và trả tổng số. |
| CRM admin | Bổ sung mã đơn, tên/số điện thoại khách và timeline; cập nhật trạng thái/phản hồi vẫn dùng kiểm tra version. |
| Giao diện khách | Có timeline trạng thái/phản hồi, trạng thái tải/rỗng/lỗi, phân trang; khóa gửi khi không có đơn hợp lệ và giữ nội dung khi lỗi. |
| API regression | Kiểm tra quyền sở hữu, không lộ metadata, phân trang, phân quyền CRM, cập nhật trạng thái, version cũ trả 409 và phản hồi hiển thị lại cho khách. |
| Playwright simulation | Tạo khiếu nại từ trang khách → admin chuyển đang xử lý/đã giải quyết và phản hồi → tải lại trang khách xác nhận trạng thái, phản hồi. |
| CI | Run 51919082505: Node 22/24/26 trên Ubuntu đạt format, typecheck, API tests, build và Playwright; Node 26 Windows đạt format, typecheck và build (workflow bỏ qua API/Playwright trên Windows). |

**Kết luận:** Pha 1/Pha 2 hoàn tất. Đây là nâng cấp luồng khiếu nại đã có tại `/account/support`, không phải tạo trang mới.