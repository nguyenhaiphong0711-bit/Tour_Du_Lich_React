# Audit — quy trình khiếu nại khách hàng

## Hiện trạng đã rà soát

- Khách đăng nhập chỉ tạo/xem khiếu nại gắn với đơn của mình; nhân viên chỉ truy cập API quản lý khi có quyền `operations-manage` hoặc `setting-manage`.
- Đã có trạng thái chờ tiếp nhận, đang xử lý, đã giải quyết, đã từ chối; API dùng `version` để chặn cập nhật cũ. Nhân viên có thể mở lại hồ sơ đã kết thúc.
- Đã có phân công, mức ưu tiên, hạn xử lý, phản hồi khách và thông báo trong tài khoản khách khi trạng thái/phản hồi thay đổi.
- Còn thiếu mã khiếu nại nghiệp vụ, nhóm lỗi, nhãn mức độ trung bình, SLA theo mức độ, ghi chú nội bộ tách khỏi phản hồi khách, chuyển cấp lên quản lý, nút khách yêu cầu mở lại và báo cáo thời gian/tỷ lệ quá hạn.
- Review care chuyển khiếu nại sẽ dùng liên kết nguồn riêng; khiếu nại tạo từ luồng khách và dữ liệu cũ không được bị ảnh hưởng bởi khóa liên kết đó.

## Phạm vi Pha 2

- Mã mới theo dạng `KN-YYYY-00001`, cấp nguyên tử theo năm và không tạo trùng khi nhiều khách gửi đồng thời.
- Bổ sung phân loại khách sạn, xe, dịch vụ, hướng dẫn viên, lịch trình và khác; mức độ thấp, trung bình, cao, khẩn cấp. Dữ liệu mức `normal` cũ được đọc như mức trung bình.
- Hạn mặc định theo mức độ: khẩn cấp 4 giờ, cao 24 giờ, trung bình 48 giờ, thấp 72 giờ; nhân viên có thể điều chỉnh hạn xử lý.
- Tách lịch sử phản hồi khách khỏi ghi chú nội bộ. DTO khách không trả ghi chú nội bộ, người xử lý hoặc thông tin phân công.
- Nhân viên có quyền quản lý chuyển cấp tới tài khoản có quyền cài đặt/quản trị, lưu lý do, người nhận và lịch sử; phát thông báo cho nhóm quản lý.
- Khách có thể đề nghị mở lại khiếu nại đã giải quyết/từ chối; thao tác gắn với chủ khiếu nại và kiểm tra version.
- Báo cáo gồm hồ sơ đang mở, hồ sơ quá hạn, tỷ lệ quá hạn trong nhóm đang mở và thời gian xử lý trung bình của hồ sơ đã kết thúc; loại trừ dữ liệu mẫu.

## Ma trận kiểm thử

| ID | Tình huống | Kết quả mong đợi |
|---|---|---|
| KN01 | Hai khách gửi khiếu nại đồng thời | Mã khác nhau, tăng số tuần tự, không trùng |
| KN02 | Tạo khiếu nại thiếu phân loại/mức độ từ client cũ | Lưu theo mặc định an toàn và có mã |
| KN03 | Các mức độ tạo mới | Hạn lần lượt 4/24/48/72 giờ |
| KN04 | Nhân viên thay nhóm lỗi, mức độ, phân công hoặc hạn | Chỉ người có quyền; version và audit tăng |
| KN05 | Nhân viên thêm ghi chú nội bộ | Quản trị xem được, khách không nhận được trong mọi DTO |
| KN06 | Nhân viên gửi phản hồi khách | Khách thấy phản hồi và thông báo tài khoản |
| KN07 | Chuyển cấp tới người không có quyền quản lý | Từ chối; không đổi người phụ trách |
| KN08 | Chuyển cấp thành công hoặc cập nhật cũ | Ghi người nhận/lý do và phát thông báo; version cũ trả 409 |
| KN09 | Khách mở lại hồ sơ của mình | Chuyển sang đang xử lý và lưu lịch sử; hồ sơ đang mở trả 409 |
| KN10 | Khách mở lại hồ sơ của người khác | Không tìm thấy; không rò dữ liệu |
| KN11 | Báo cáo có hồ sơ demo, mở, quá hạn, đã đóng | Loại demo; tính thời gian và tỷ lệ trên mẫu số được mô tả |
| KN12 | Màn hình desktop/mobile | Phân loại, mức độ, deadline, ghi chú, chuyển cấp và mở lại dùng được |

**Kết quả Pha 1:** đã rà model, route, controller, UI và test hiện có. Tại thời điểm ghi audit này, chưa sửa nghiệp vụ khiếu nại.

## Kết quả triển khai Pha 2

- Đã bổ sung cấp mã tuần tự, phân loại/mức độ/SLA, ghi chú nội bộ, chuyển cấp, mở lại từ tài khoản khách và dashboard thời gian xử lý/quá hạn.
- Đã thêm kiểm thử API cho quyền, version cũ, quyền riêng tư, chuyển cấp, mở lại, mã cấp đồng thời và loại trừ dữ liệu demo khỏi KPI.
- TypeScript/TSX đã qua kiểm tra cú pháp; toàn bộ TSX qua kiểm tra Prettier.
- GitHub Actions run `296`: bốn job (Ubuntu Node 22/24/26, Windows Node 26) đều đạt format, typecheck, backend/API tests, build và frontend tests.
