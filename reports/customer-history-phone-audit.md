# Pha 1 — Rà soát lịch sử khách theo số điện thoại

**Ngày rà soát:** 26/12/2026  
**Phạm vi:** CRM vận hành, API tra lịch sử theo số điện thoại, quyền, dữ liệu đơn, giao diện và test.

## Hiện trạng đã xác minh

- Luồng hiện có trong CRM tại `/admin/operations/list`, tab “CRM khách hàng”; component `CustomerHistory` gọi `GET /api/v1/admin/operations/customer/:phone`.
- API đã kiểm tra quyền `operations-manage` hoặc `setting-manage` và chỉ nhận số điện thoại dạng 10 chữ số bắt đầu bằng 0.
- API trả hồ sơ CRM, tối đa 50 đơn có trường `phone` trùng tuyệt đối, và tổng số đơn đếm riêng.
- Component hiện không phân trang, không có trạng thái đang tải/rỗng rõ ràng; có thể báo tổng lớn hơn số đơn được hiển thị.
- Chưa có test riêng cho quyền truy cập, phân trang, dữ liệu khách liên kết bằng `customerId`, hoặc bảo đảm DTO chỉ có dữ liệu cần để xem lịch sử.

## Ma trận phát hiện

| ID | Mức | Phát hiện | Ảnh hưởng | Hướng xử lý Pha 2 |
| --- | --- | --- | --- | --- |
| CPH-01 | Cao | API lấy tối đa 50 đơn nhưng trả tổng số không giới hạn, không có trang. | Lịch sử cũ bị thiếu và tổng số không khớp nội dung. | Thêm phân trang 20 đơn, page/pageSize/total/pageCount và kiểm tra đầu vào. |
| CPH-02 | Trung bình | Chỉ tìm đơn bằng phone trùng tuyệt đối; đơn tài khoản có customerId nhưng phone cũ/khác không được nối vào cùng tài khoản. | CRM có thể bỏ sót đơn website của khách đã cập nhật số điện thoại. | Tìm theo số đang tra và customerId của tài khoản khớp số; vẫn giữ điều kiện chưa xóa. |
| CPH-03 | Trung bình | UI không có loading/empty state hay thao tác trang trước/sau. | Người dùng khó biết kết quả đang tải, không có đơn hay đang xem một phần lịch sử. | Bổ sung trạng thái rõ ràng, ngày đặt, tổng số và phân trang có thể truy cập. |
| CPH-04 | Cao | Chưa có test cho quyền, dữ liệu bị xóa, phân trang, dữ liệu liên kết theo customerId và giới hạn DTO. | Regression có thể lộ đơn ngoài phạm vi hoặc trả metadata không cần. | Thêm API test và Playwright mô phỏng CRM tìm, chuyển trang và trạng thái rỗng/lỗi. |

## Mục tiêu Pha 2

1. Chỉ role vận hành/cài đặt được truy vấn; số điện thoại sai trả 400, người chưa xác thực trả 401 và role thiếu quyền trả 403.
2. Kết quả có tối đa 20 đơn/trang; tổng số, số trang và dữ liệu từng trang nhất quán.
3. Gộp đơn theo số điện thoại được tra và customerId của tài khoản hiện khớp số đó; không lấy đơn đã xóa.
4. API trả DTO tối thiểu gồm mã đơn, tên, số điện thoại, tổng tiền, trạng thái, ngày tạo và thông tin tour cần cho lịch sử.
5. Có API test, Playwright simulation, cập nhật docs và báo cáo P2; CI xanh trước khi merge.
