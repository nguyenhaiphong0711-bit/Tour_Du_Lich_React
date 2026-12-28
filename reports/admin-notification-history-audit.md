# Kiểm tra hai pha — lịch sử thông báo quản trị

## Pha 1 — rà soát và ma trận kiểm thử

### Hiện trạng

- `operations.helper.publish` chỉ phát thông báo đơn mới/đã thanh toán qua Socket.IO; không lưu sự kiện.
- Khi dùng polling, `operations.controller.getNotices` truy vấn thời gian gần đây, giới hạn cửa sổ 5 phút và không có trạng thái đã đọc.
- Giao diện `operations-notifications.tsx` chỉ hiện toast tức thời. Nếu nhân viên offline hoặc tải lại trang, không có lịch sử để xem lại.
- Route vận hành đã dùng controller và middleware quyền `operations-manage`/`setting-manage`. Phần mới tiếp tục giữ ranh giới này.

### Ma trận pha 2

| ID | Tình huống | Kết quả mong đợi | Nhóm |
|---|---|---|---|
| NH01 | Nhân viên vận hành tạo đơn hoặc ghi nhận thanh toán | Lưu thông báo gắn với tài khoản có quyền vận hành; vẫn phát realtime | Luồng chính |
| NH02 | Cùng sự kiện được publish lại | Không tạo bản ghi trùng cho cùng tài khoản | Idempotency |
| NH03 | Tài khoản không có quyền vận hành gọi API lịch sử | HTTP 403; không lộ thông báo | Phân quyền |
| NH04 | Nhân viên có quyền đọc lịch sử | Chỉ đọc bản ghi của chính tài khoản, mới nhất trước, có phân trang | Quyền/danh sách |
| NH05 | Đánh dấu đã đọc bản ghi của mình | Cập nhật `readAt`; gọi lại vẫn thành công và không tạo bản ghi mới | Cập nhật |
| NH06 | Đánh dấu bản ghi của người khác hoặc ID sai | Không đọc/ghi chéo; trả lỗi phù hợp | Phân quyền/biên |
| NH07 | Đánh dấu tất cả đã đọc | Chỉ cập nhật thông báo chưa đọc của tài khoản hiện tại | Cập nhật |
| NH08 | Thông báo đơn mới/đã thanh toán trên giao diện | Mở được lịch sử, xem lại đơn và trạng thái đã đọc | Giao diện |
| NH09 | Polling hoặc Socket.IO không khả dụng | Lịch sử vẫn tải qua API và sự kiện realtime không làm hỏng luồng đơn | Hồi quy |

**Kết quả pha 1:** đã xác định ranh giới API, quyền và tiêu chí nghiệm thu. Pha 2 mới bắt đầu sau khi khóa ma trận này.

## Pha 2 — triển khai và xác minh

### Đã triển khai

- Lưu thông báo đơn mới/đã thanh toán theo từng tài khoản đang hoạt động có quyền `operations-manage` hoặc `setting-manage`.
- Khóa duy nhất theo tài khoản và sự kiện để publish lặp không tạo lịch sử trùng; giữ phát Socket.IO như trước.
- Bổ sung API lịch sử có phân trang, lọc trạng thái/loại, đếm chưa đọc, đánh dấu một thông báo hoặc tất cả đã đọc. Mọi truy vấn giới hạn theo tài khoản hiện tại.
- Giao diện quản trị có bảng lịch sử, liên kết mở đơn và thao tác đánh dấu đã đọc.
- Các hàm phát sự kiện từ controller nay được `await` để lưu lịch sử trước khi hoàn tất response.

### Kết quả kiểm tra hiện tại

- `node --check backend/tests/admin-notifications.test.js`: đạt.
- `git diff --check`: đạt.
- Bổ sung test API cho lưu theo quyền, chống trùng, phân quyền 403, cô lập dữ liệu giữa tài khoản, xác thực ID, lọc loại/trạng thái, đánh dấu một bản ghi và đánh dấu tất cả.
- Bổ sung test trình duyệt mở/đóng lịch sử trong trang quản trị chat; kiểm thử chat hiện có tiếp tục chạy sau khi thay đổi vị trí lớp thông báo.
- GitHub Actions run #253: tất cả job đạt trên Node 22, 24, 26 (Ubuntu) và Node 26 (Windows). Các bước format TSX, typecheck, test backend/API, build và test frontend đều thành công.
- Không có deploy production trước khi các kiểm tra này hoàn tất.
