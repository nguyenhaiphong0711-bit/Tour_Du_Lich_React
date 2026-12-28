# Kiểm thử nghiệp vụ hợp đồng tour

**Ngày:** 28/12/2026  
**Phạm vi:** API hợp đồng quản trị, dữ liệu chụp theo đơn, chốt hợp đồng, PDF và phân quyền.

## Pha 1 — Ma trận kiểm thử

| Mã | Tình huống | Kết quả mong đợi |
| --- | --- | --- |
| CT-01 | Tạo hợp đồng từ đơn còn hiệu lực | Trả dự thảo với thông tin khách, tổng tiền và khách đi được chụp tại thời điểm tạo |
| CT-02 | Tạo hợp đồng thứ hai cho cùng đơn | Từ chối với 409 |
| CT-03 | Sửa dự thảo sau khi dữ liệu đơn thay đổi | Chỉ đổi điều khoản; bản hợp đồng giữ nguyên snapshot ban đầu |
| CT-04 | Chốt hợp đồng rồi gửi yêu cầu sửa tiếp | Chốt thành công, có finalizedAt; yêu cầu sửa sau chốt bị từ chối và dữ liệu không đổi |
| CT-05 | Tải PDF của hợp đồng đã chốt | Trả tệp application/pdf dạng attachment |
| CT-06 | ID/orderId sai, điều khoản ngắn, đơn đã hủy | Từ chối dữ liệu sai; không tạo hợp đồng cho đơn hủy |
| CT-07 | Chưa đăng nhập hoặc thiếu operations-manage | Trả 401/403 và không thực hiện thao tác |

## Pha 2 — Kết quả

Đã thêm backend/tests/contract.test.js với hai nhóm API test độc lập. Các ca trên chạy qua GitHub Actions run #237 (52228669326):

| Môi trường | Format | Typecheck | API tests | Build | Playwright/frontend |
| --- | --- | --- | --- | --- | --- |
| Ubuntu, Node 22 | Đạt | Đạt | Đạt | Đạt | Đạt |
| Ubuntu, Node 24 | Đạt | Đạt | Đạt | Đạt | Đạt |
| Ubuntu, Node 26 | Đạt | Đạt | Đạt | Đạt | Đạt |
| Windows, Node 26 | Đạt | Đạt | Không chạy trên runner này | Đạt | Không chạy trên runner này |

## So sánh trước và sau

| Trước | Sau |
| --- | --- |
| API tạo/sửa/chốt/xuất PDF đã có, nhưng chưa có bộ kiểm thử chuyên biệt trong backlog. | Có test xác nhận snapshot đơn, chống tạo trùng, trạng thái chốt bất biến, PDF, đầu vào và quyền. |

Không thay đổi API hoặc hành vi runtime trong phần này. CI xanh xác nhận nghiệp vụ hợp đồng hiện có đạt các ca đã nêu. PR #21 chờ merge; production chỉ được xác nhận sau khi merge và kiểm tra deployment.
