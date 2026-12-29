# Audit hai pha: quyết toán tài chính theo chuyến

## Pha 1 — rà soát và ma trận

### Hiện trạng

- Điều hành chuyến có thể chuyển đến `closed`, nhưng chỉ lưu biên bản vận hành; chưa có snapshot tài chính gắn với `departureId`.
- Báo cáo tài chính hiện nhóm theo tour và kỳ ngày thu/chi. Chi phí tour không gắn lịch khởi hành không thể quy về một đoàn cụ thể.
- Đơn có thể chứa nhiều dòng/tour/lịch và có giảm giá cấp đơn. Doanh thu phải phân bổ giảm giá theo tỷ trọng giá dòng, chỉ lấy đơn đã thanh toán đủ, chưa hủy và đúng lịch khởi hành.
- Hoàn tiền có trạng thái. Chỉ khoản hoàn đã `completed` mới trừ vào doanh thu thực thu của chuyến.
- Chi phí có `planned` và `actual`; chỉ chi phí còn hiệu lực gắn trực tiếp `departureId` được đưa vào quyết toán chuyến. Không tự phân bổ chi phí chung của tour.
- Sau khi kế toán xác nhận, snapshot cần bất biến; không được âm thầm sửa chi phí gắn chuyến làm lệch số đã xác nhận.

### Ma trận kiểm thử

| ID   | Tình huống                                                        | Kết quả mong đợi                                                                 |
| ---- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| DS01 | Người chỉ có quyền xem đơn/trang không có quyền tài chính gọi API | Trả 403, không đọc snapshot hoặc dữ liệu nguồn                                   |
| DS02 | Xem/chốt khi chuyến chưa `closed`                                 | Từ chối, không tạo snapshot                                                      |
| DS03 | Đơn đã thu đủ có một dòng đúng departure                          | Doanh thu được ghi nhận cho đúng chuyến                                          |
| DS04 | Đơn có nhiều lịch/tour và giảm giá cấp đơn                        | Phân bổ theo gross từng dòng; tổng phân bổ khớp total đơn                        |
| DS05 | Đơn chưa thu đủ hoặc đã hủy                                       | Không tính vào doanh thu chuyến                                                  |
| DS06 | Có refund requested/approved/completed                            | Chỉ refund completed được phân bổ và trừ                                         |
| DS07 | Chi phí gắn departure và chi phí chung tour                       | Chỉ chi phí gắn departure nằm trong snapshot; giữ riêng dự toán và thực tế       |
| DS08 | Xác nhận quyết toán lần đầu và gửi lại                            | Lưu một snapshot; lần hai trả conflict hoặc snapshot đã tồn tại, không ghi trùng |
| DS09 | Chi phí đã gắn chuyến được sửa/xóa sau quyết toán                 | API chặn; dữ liệu và snapshot giữ nguyên                                         |
| DS10 | Xuất Excel sau xác nhận                                           | Số tổng quan, chi tiết đơn/hoàn tiền/chi phí khớp snapshot; file `.xlsx` hợp lệ  |
| DS11 | Lỗi giao dịch khi xác nhận                                        | Không để snapshot hoặc audit một phần                                            |

### Phạm vi pha 2

Thêm API xem trước, xác nhận và xuất Excel trong controller; chỉ vai trò kế toán/finance, quản lý tài chính tour và admin tổng truy cập. Bản xem trước tính từ dữ liệu nguồn, bản xác nhận lưu snapshot gắn với chuyến đã đóng. Sau xác nhận, API quản lý chi phí chặn sửa/xóa/tạo chi phí gắn chuyến đó. Giao diện chỉ hiển thị phần quyết toán cho người có quyền tài chính.

**Kết quả pha 1:** phát hiện đã được ghi nhận; hoàn tất trước khi triển khai.

## Pha 2 — triển khai và kiểm chứng

### Kết quả triển khai

- Thêm API riêng cho kế toán để liệt kê chuyến đã chốt, xem trước số liệu, xác nhận snapshot một lần và xuất Excel từ snapshot.
- Tách quyền đọc quyết toán khỏi quyền vận hành chuyến. Người có `finance-reconcile` xem được quyết toán nhưng không gọi được API điều hành; người chỉ có `order-view` bị từ chối.
- Tính doanh thu từ đơn đã thanh toán, chưa hủy và dòng gắn đúng lịch; phân bổ giảm giá và hoàn tiền theo tỷ trọng dòng hàng. Chỉ hoàn tiền đã hoàn tất và chi phí gắn trực tiếp lịch được tính.
- Xác nhận snapshot và tăng phiên bản chi phí trong transaction. Transaction tạo/sửa/xóa chi phí cũng tăng phiên bản lịch và kiểm tra snapshot; chi phí được khóa sau xác nhận để tránh thay đổi số liệu đã chốt.
- Thêm màn hình riêng trong menu kế toán và liên kết từ trang đối soát thanh toán. Trang vận hành hiện phần quyết toán chỉ cho người có quyền tài chính.
- Excel có trang tổng quyết toán, chi tiết đơn/giảm giá/hoàn tiền và chi phí, dùng chung mẫu báo cáo có tiêu đề, định dạng số tiền và tổng cộng.

### Kết quả kiểm tra

- `node --import tsx --test tests/operations.test.js`: 11/11 qua; gồm phân quyền, tổng hợp doanh thu/hoàn/chi phí, xác nhận lần hai, khóa chi phí và file XLSX.
- `yarn typecheck`: qua cả backend và frontend.
- `yarn test`: 134 bài backend và 20 bài API qua.
- `yarn format:tsx:check`: qua.
- `git diff --check`: qua.
- `yarn test:frontend`: chưa chạy được trên máy này vì thiếu Chromium; cài Chromium thử lại nhưng CDN trả HTTP 403 và reset kết nối. Production build hoàn tất thành công.

**Giới hạn ma trận:** kiểm thử tự động hiện xác nhận một dòng đơn gắn một chuyến và một khoản hoàn đã hoàn tất; chưa có fixture riêng cho một đơn có nhiều lịch cùng giảm giá cấp đơn hoặc giao dịch lỗi giữa transaction. Quy tắc phân bổ theo tỷ trọng đã được triển khai nhưng hai trường hợp đó cần bổ sung khi hoàn thiện bộ kiểm thử quyết toán.
