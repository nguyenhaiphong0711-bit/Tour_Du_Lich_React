# Audit nghiệp vụ chia phòng lưu trú theo lịch khởi hành

Ngày: 01/01/2027

## Phạm vi rà soát

- Danh sách đoàn lưu trong `OrderManifest` và lịch khởi hành trên các dòng đơn.
- Phân công nhà cung cấp trong `PartnerAssignment`; đối tác lưu trú trong `Partner`.
- Quyền `operations-manage` và `setting-manage` của API quản lý vận hành.
- Màn hình quản trị trong `OperationsPanel`.

## Kết quả thiết kế

- Chưa có thực thể chia phòng trước cụm này. Bổ sung một `DepartureRoomingList` cho mỗi `departureId`, gồm phân công khách sạn, các phòng, sức chứa, ghi chú và tham chiếu hành khách.
- Mỗi khách trong manifest có `personId` ổn định. Xóa khách đang nằm trong phòng bị từ chối cho đến khi gỡ khách khỏi phòng.
- API chỉ cho xếp khách từ đơn chưa hủy, đúng lịch khởi hành, một lần duy nhất; mã phòng trong lịch không trùng và số khách không vượt sức chứa.
- Lưu theo phiên bản để hai thao tác đồng thời không ghi đè lẫn nhau. Phân công khách sạn phải thuộc đúng lịch và còn hiệu lực.
- Dữ liệu demo đi qua script riêng, yêu cầu URI database demo cô lập và từ chối `NODE_ENV=production` hoặc URI có dấu hiệu production.

## Ma trận kiểm thử

| Tình huống | Kết quả mong đợi |
| --- | --- |
| Lấy danh sách lịch có khách và danh sách khách theo lịch | Trả đúng lịch, đúng đoàn |
| Phân công khách sạn thuộc lịch | Chấp nhận |
| Sức chứa thấp hơn số khách | HTTP 400, không lưu |
| Khách thuộc lịch khác | HTTP 400, không lưu |
| Xếp một khách vào nhiều phòng | HTTP 400, không lưu |
| Lưu lần đầu và tải lại | Phiên bản tăng, phòng và khách được giữ |
| Ghi bằng phiên bản cũ | HTTP 409 |
| Xóa khách đang được xếp phòng | HTTP 409 |
| Gỡ khách khỏi phòng rồi xóa khỏi đoàn | Chấp nhận |
| Route quản trị không có quyền | Bị middleware vận hành từ chối |

## Xác minh

Kết quả chạy CI, kiểm tra production và đường dẫn màn hình sẽ được điền sau khi PR hoàn tất. Seed demo chỉ chạy trên database cô lập; không dùng dữ liệu production để giả lập.
