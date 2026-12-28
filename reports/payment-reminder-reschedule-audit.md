# Kiểm tra hai pha — nhắc hạn thanh toán và đổi lịch tour

## Pha 1 — hiện trạng và ma trận

### Hiện trạng

- `operations.helper.processMail` tìm đơn đặt cọc còn nợ đã đến `balanceDueAt` và tạo thông báo tài khoản với khóa `orderId:balance-due`.
- Nhánh đổi lịch trong controller giữ lịch mới, xóa vé chưa check-in, trả tồn lịch cũ và cập nhật ngày/giá; các thao tác nằm trong transaction.
- Test đổi lịch hiện có kiểm tra luồng thành công cơ bản. Chưa có test riêng cho thông báo đến hạn, chạy lặp, đơn chưa đến hạn, tranh chỗ lịch mới và rollback khi giá lịch mới không khớp.

| ID | Tình huống | Kết quả mong đợi |
|---|---|---|
| PM01 | Đơn cọc còn nợ đến hạn | Tạo đúng một thông báo đến hạn |
| PM02 | Chạy tiến trình nhắc hạn nhiều lần | Không tạo thông báo trùng |
| PM03 | Đơn chưa đến hạn, đã trả đủ, hủy hoặc không phải cọc | Không tạo thông báo đến hạn |
| RS01 | Đổi lịch thành công | Trừ tồn lịch mới, trả tồn lịch cũ, cập nhật đơn và xóa vé chưa check-in |
| RS02 | Lịch mới hết chỗ hoặc không hoạt động | Từ chối; đơn và tồn cũ/mới giữ nguyên |
| RS03 | Giá mới làm đổi tổng đơn đã thanh toán | Từ chối và rollback lịch/tồn |
| RS04 | Vé đã check-in | Từ chối; giữ vé và lịch cũ |

## Pha 2 — triển khai và xác minh

- Bổ sung test nhắc hạn: đơn cọc còn nợ đã đến hạn tạo thông báo một lần dù tiến trình chạy lặp; đơn chưa đến hạn không được nhắc.
- Bổ sung test đổi lịch: vé đã check-in làm yêu cầu bị từ chối; lịch cũ, tồn hai lịch và vé check-in giữ nguyên.
- Kiểm tra luồng đổi lịch thành công hiện có: lịch mới được trừ tồn, lịch cũ được hoàn tồn, đơn cập nhật lịch và vé cũ bị vô hiệu.
- Không cần sửa business logic sau khi test xác nhận các ca này đạt; route không thay đổi.

### Kết quả

- Toàn bộ backend test: **129/129 đạt**.
- Chưa chạy CI sau thay đổi; chưa commit/push hoặc deploy phần bổ sung này.
