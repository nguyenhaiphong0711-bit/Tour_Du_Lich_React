# Pha 1 — Rà soát lịch điều hành theo tháng

**Ngày rà soát:** 26/12/2026  
**Phạm vi:** Lịch phân công dịch vụ, API, quyền nhân viên, tải dữ liệu, giao diện và kiểm thử.

## Hiện trạng đã xác minh

- Lịch đang được gắn tại trang quản trị **Đối tác và tài chính** `/admin/business/list`, tab **Lịch điều hành**. Thành phần `OperationCalendar` lọc danh sách phân công theo tháng ở phía trình duyệt.
- API `GET /api/v1/admin/business/list` lấy danh sách phân công chưa xóa; các API tạo/sửa/xóa phân công ở `/api/v1/admin/business/assignments`.
- Toàn bộ nhóm API `business` hiện yêu cầu quyền `business-manage` hoặc `setting-manage`. Nhân viên hướng dẫn viên đã có khu vực riêng theo quyền trong cùng ứng dụng tại `/admin/guide/list`; đây là khu vực cùng website, không phải website độc lập.
- Lịch hiện chỉ hiển thị tour, đối tác, dịch vụ, ngày và trạng thái; chưa lọc theo trạng thái/đối tác/tour, chưa tìm kiếm, chưa có tổng hợp theo ngày hoặc phân trang.
- Thành phần phát hiện “trùng” khi cùng đối tác có từ hai phân công trong một ngày; chưa phân biệt hai dịch vụ hợp lệ với xung đột thực sự.
- Chưa có test chuyên biệt cho lịch tháng, ranh giới múi giờ/ngày, lọc, quyền nhân viên, trùng phân công hoặc trường hợp lịch trống.

## Ma trận phát hiện

| ID | Mức | Phát hiện | Ảnh hưởng | Hướng xử lý Pha 2 |
| --- | --- | --- | --- | --- |
| OCM-01 | Cao | Danh sách phân công được tải toàn bộ rồi lọc tháng ở trình duyệt. | Dữ liệu tăng sẽ làm tải nặng và API không giới hạn theo tháng. | Thêm truy vấn theo khoảng thời gian, giới hạn dữ liệu và kiểm tra đầu vào ở API. |
| OCM-02 | Cao | API kinh doanh chỉ dành cho `business-manage`/`setting-manage`; chưa có truy vấn phân công theo nhân viên. | Nhân viên không thể xem lịch việc của mình qua quyền hẹp; nếu cấp quyền kinh doanh sẽ thấy phạm vi dữ liệu rộng. | Xác định vai trò nhân viên, chỉ trả phân công gắn với tài khoản đó và quyền cập nhật phù hợp. |
| OCM-03 | Trung bình | Bộ lọc trạng thái, đối tác, tour và trạng thái rỗng/lỗi chưa đầy đủ. | Khó tìm ca cần xử lý trong tháng nhiều phân công. | Bổ sung bộ lọc có thể kết hợp, tổng số, trạng thái tải/rỗng/lỗi rõ ràng. |
| OCM-04 | Trung bình | Cảnh báo cùng đối tác trong một ngày có thể báo trùng dù không có xung đột giờ hoặc dịch vụ. | Cảnh báo nhiễu, nhân viên khó phân biệt lịch cần xử lý. | Định nghĩa xung đột dựa trên dữ liệu lịch hiện có; nếu chưa có giờ bắt đầu/kết thúc, hiển thị cảnh báo kiểm tra thay vì kết luận xung đột. |
| OCM-05 | Cao | Chưa có test API/Playwright cho tháng, quyền, lọc, phân công trùng và dữ liệu biên. | Regression quyền hoặc bỏ sót ngày có thể không bị phát hiện. | Bổ sung API tests và simulation UI, gồm tháng rỗng, cuối tháng/năm và nhiều múi giờ. |

## Mục tiêu Pha 2

1. Lịch tháng đọc theo khoảng ngày cụ thể, xử lý ngày theo múi giờ Việt Nam, dữ liệu không bị trùng/mất ở ranh giới tháng.
2. Quản lý xem lịch trong phạm vi được cấp quyền; nhân viên chỉ xem phân công gắn với tài khoản mình nếu vai trò được xác nhận.
3. Lọc theo trạng thái/tour/đối tác; thể hiện tải, lỗi, không có kết quả và số lượng rõ ràng.
4. Không coi hai phân công cùng ngày tự động là xung đột nếu dữ liệu không có thời gian để chứng minh.
5. Có API tests, Playwright simulation, cập nhật docs và báo cáo kết quả; chỉ merge sau khi CI của commit cuối xanh.


## Pha 2 — Triển khai theo phân cấp đội

### Thay đổi

- Thêm quyền `calendar-view` cho nhân viên và `calendar-team-manage` cho đội trưởng. Quản lý hiện hữu dùng `business-manage`/`setting-manage`.
- Quản trị tạo đội, chọn một đội trưởng và thành viên từ tài khoản đang hoạt động; không cho một tài khoản tham gia hai đội đang hoạt động.
- Thêm trang dùng chung `/admin/schedule/list`: lịch theo tháng, lọc trạng thái/từ khóa, xem chi tiết theo ngày, tạo/sửa/xóa phân công và quản lý đội theo đúng quyền.
- Nhân viên chỉ nhận lịch gắn với tài khoản; đội trưởng chỉ nhận lịch của thành viên đội; quản lý nhận toàn bộ lịch. Phân công cũ gắn với đối tác tiếp tục được nhận diện qua liên kết accountId.
- Ngày đầu/cuối tháng lọc theo ngày UTC 00:00 do ô ngày lưu date-only; kết quả có thứ tự ổn định. Nhân viên không nhận ghi chú điều phối.
- Cập nhật quy tắc nghiệp vụ và hướng dẫn vận hành tại `docs/business-rules.md` và `docs/operations.md`.

### Kiểm thử đã bổ sung

- API test mô phỏng quản lý, đội trưởng, nhân viên, một nhân viên ngoài đội, dữ liệu đội trùng, quyền 401/403, phạm vi lịch, giới hạn ghi chú và phân công.
- Playwright simulation tạo đội từ trang quản trị, phân công một việc, đăng nhập tài khoản nhân viên và đội trưởng riêng; kiểm tra nhân viên chỉ thấy lịch cá nhân, không thấy mục tài chính và không có nút tạo phân công.
- CI run #203 đã đạt: Ubuntu Node 22/24/26 chạy format, typecheck, API tests, build và Playwright simulation; Windows Node 26 chạy format, typecheck và build.
- Playwright xác nhận quản lý tạo đội và phân công, đội trưởng chỉ quản lý phạm vi đội, nhân viên chỉ xem lịch cá nhân và không thể tạo phân công.
- Các lỗi được phát hiện trong Pha 2 (router chưa export, kiểu TypeScript, field UI thừa trong payload và assertion chọn phần tử ẩn) đã được sửa rồi chạy lại ma trận đến khi đạt.


## Kết luận Pha 2

Lịch điều hành theo tháng và phân cấp đội đã qua kiểm thử tự động trên các runner nêu trên. Phần này được triển khai trong cùng website tại `/admin/schedule/list`. Trạng thái merge và production được xác nhận riêng sau khi PR được merge và Vercel hoàn tất deployment.
