# Audit hai pha: thư mời đánh giá sau chuyến đi

## Pha 1 — hiện trạng và ma trận nghiệm thu

### Hiện trạng

- `operations.processMail` chỉ tạo thư mời khi khách bật `reviewOptIn`, tài khoản được gắn với đơn chưa xóa, đơn ở trạng thái `done` và thanh toán `paid`.
- Hiện mỗi đơn chỉ có một `Mail` key `review-followup:<orderId>`. Nội dung thư chung chung, không nêu tour nào và không có liên kết.
- Mỗi dòng đơn đặt tour đã lưu `tourId`, tên và slug tại thời điểm đặt. Một đơn có thể có nhiều tour; review xác thực được giới hạn một review cho mỗi cặp đơn/tour.
- Worker đã có unique key, trạng thái gửi, retry và lease; trước khi gửi tiếp tục kiểm tra `reviewOptIn`. Các thư mời cũ cấp đơn cần được nhận diện để không gửi thư mới trùng sau khi nâng cấp.

### Quy tắc cho Pha 2

- Tạo một thư mời cho mỗi tour duy nhất trong một đơn đủ điều kiện; link tới trang chi tiết đúng tour và mục đánh giá xác thực.
- Chỉ dùng tour hiện còn hiển thị để link không dẫn tới trang tour ngừng hoạt động. Dùng slug tour hiện tại; nếu không tìm được tour, bỏ qua dòng đó.
- Dùng key `review-followup:<orderId>:<tourId>` để scheduler chạy lại hoặc nhiều instance không tạo thư trùng.
- Key legacy `review-followup:<orderId>` được xem là thư đã gửi; không phát thêm thư mới cho đơn đó.
- Nội dung HTML escape dữ liệu tên khách, tên tour và mã đơn. Giữ nguyên queue, lease, retry và kiểm tra đồng ý nhận email.

### Ma trận kiểm thử

| ID | Trường hợp | Kết quả mong đợi |
|---|---|---|
| RI01 | Khách chưa bật nhận thư hoặc đơn chưa hoàn thành/đã thanh toán đủ | Không tạo thư mời |
| RI02 | Đơn hợp lệ có một tour | Tạo một thư đúng tên tour, link đúng trang tour và mục đánh giá |
| RI03 | Đơn có nhiều tour và dòng tour bị lặp | Một thư cho mỗi tour duy nhất, link đúng từng tour |
| RI04 | Scheduler chạy lại hoặc hai lần tạo cùng key | Không tạo hoặc gửi thư trùng |
| RI05 | Đơn đã có key mời cấp đơn từ phiên bản cũ | Không gửi lại thư dạng mới |
| RI06 | Tour không còn hoạt động hoặc không resolve được slug | Không tạo link hỏng |
| RI07 | Dữ liệu tên có ký tự HTML | Nội dung thư được escape; markup không bị chèn |
| RI08 | Khách tắt đồng ý sau khi thư nằm trong queue | Worker không gửi thư đó |

**Kết quả Pha 1:** xác định phần cần thay đổi là tạo job thư mời trong worker; API đặt đơn, trạng thái thanh toán và luồng ngân hàng không nằm trong phạm vi.

## Pha 2 — triển khai và kết quả

### Đã triển khai

- Worker lấy các tour hiện còn hiển thị có trong đơn đã hoàn thành, thanh toán đủ và thuộc tài khoản khách đã bật nhận thư.
- Mỗi tour duy nhất trong đơn có một job riêng; nội dung nêu tên tour, mã đơn và link tới `/tour/:slug#verified-reviews-title`.
- Job dùng key theo cặp đơn/tour. Khi nhiều worker chèn cùng lúc, duplicate-key được xem là lần chèn đã có; queue/lease/retry vẫn dùng cơ chế hiện tại.
- Giữ nguyên key cấp đơn của phiên bản cũ như dấu hiệu thư đã được xếp/gửi, tránh gửi thêm thư mới cho khách cũ. Tùy chọn nhận thư vẫn được kiểm tra lần nữa ngay trước khi gửi.
- Escape tên khách/tour/mã đơn trong HTML. Link dùng slug hiện tại; tour bị ẩn hoặc không còn hoạt động không tạo link.
- Khi khách chưa đăng nhập từ email, liên kết đăng nhập giữ lại anchor tới phần đánh giá sau khi quay lại trang tour.
- Cập nhật quy tắc tại `docs/business-rules.md` và `docs/customer-reviews.md`.

### Kết quả kiểm tra

| Kiểm tra | Kết quả |
|---|---|
| Test riêng `travel.test.js` | 17/17 qua |
| Backend suite đầy đủ | 136/136 qua |
| API suite | 22/22 qua |
| Typecheck backend + frontend | Qua |
| Prettier check toàn bộ TSX | Qua |
| Production build `yarn build` | Qua |

Email được giả lập trong test, không gửi thư thật. Browser suite không chạy trong môi trường local hiện tại vì thiếu Chromium; luồng worker, queue, consent, link, tour nhiều dòng, legacy key và concurrent processing đã được kiểm thử bằng MongoDB test.

### Phạm vi

Không thay đổi thanh toán/ngân hàng. Các thư đã tạo bằng key cũ không bị gửi lại; thư mời mới theo từng tour áp dụng cho đơn đủ điều kiện chưa có key legacy.
