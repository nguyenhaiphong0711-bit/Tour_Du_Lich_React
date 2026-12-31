# Audit CRM và vận hành sau tour — 31/12/2026

## Pha 1 — hiện trạng và phạm vi

Đối chiếu code trên `main`, model, controller, route, helper đặt chỗ, phân quyền và giao diện admin/khách. Các nghiệp vụ chăm sóc đánh giá thấp, khiếu nại, CRM 360° và phân hạng khách hàng đã được merge trước đó. Phần audit này xác nhận kết nối các nghiệp vụ còn lại: Sales Pipeline, danh sách chờ, hiệu quả hướng dẫn viên và dashboard tổng hợp.

Không dùng dữ liệu khách hoặc thanh toán production. Các ca tích hợp chạy trên MongoDB replica set tạm; lời mời email và thông báo dùng trong test được giả lập.

## Pha 1 — ma trận kiểm thử

| ID | Nghiệp vụ | Tình huống bắt buộc | Kết quả mong đợi |
|---|---|---|---|
| SP01 | Sales Pipeline | Quyền, trùng số điện thoại, version cũ, lý do mất khách | Chặn sai quyền và dữ liệu trùng; không ghi đè version mới |
| SP02 | Sales Pipeline | Báo giá, kiểm tra giá/tồn, chấp nhận và chuyển thành đơn | Giá lấy từ server; đơn giữ tồn; lặp request không tạo đơn thứ hai |
| SP03 | Sales Pipeline | Hai báo giá cùng chuyển thành đơn | Chỉ một chuyển đổi thành công |
| WL01 | Danh sách chờ | Chỉ nhận tour/lịch còn thiếu chỗ, chống trùng và giới hạn người đăng ký | Gắn đúng tài khoản và lịch khởi hành |
| WL02 | Danh sách chờ | Trả chỗ sau hủy/hết hạn, nhóm đầu cần nhiều chỗ | Giữ thứ tự FIFO, không bỏ qua nhóm đầu |
| WL03 | Danh sách chờ | Khách xác nhận, hủy hoặc quá hạn trong hai request đồng thời | Tồn không bị trừ/trả hai lần; lượt tiếp theo được xét |
| GF01 | Hướng dẫn viên | Đánh giá theo đơn hoàn thành và đúng phân công | Chỉ khách đủ điều kiện gửi được đánh giá riêng cho hướng dẫn viên |
| GF02 | Hướng dẫn viên | Tổng hợp chuyến, khách, điểm, khiếu nại, sự cố và hoàn thành | Chỉ hiển thị dữ liệu thật đã phân quyền; loại demo |
| DB01 | Dashboard | Doanh thu/lợi nhuận, tour, khách mới/quay lại, sales, lấp đầy, lịch và việc đến hạn | Số liệu lấy từ nghiệp vụ nguồn, không tạo fixture production |
| DB02 | Dashboard | Tài khoản không có quyền tài chính và tải Excel | Ẩn số liệu nhạy cảm; file Excel có các sheet đã công bố |
| UI01 | Giao diện | Desktop/mobile cho pipeline, danh sách chờ, đánh giá và dashboard | Các thao tác chính dùng được, bảng co giãn và tải báo cáo thành công |

## Pha 2 — thay đổi

- Hoàn thiện Sales Pipeline: dữ liệu nguồn/nhu cầu/ngân sách/số khách, phân công, lịch nhắc, Kanban/bảng, báo giá và chuyển báo giá được khách chấp nhận thành đơn qua helper đặt chỗ.
- Bổ sung danh sách chờ FIFO theo tour/lịch/điểm đi, khóa chống trùng, giữ tồn 24 giờ, xác nhận/hủy, giải phóng chỗ và tự phát hành lượt kế tiếp. Tồn được giữ nguyên tử trong transaction; nhóm đầu chưa vừa số ghế trống thì dừng, không nhảy hàng.
- Thêm bảng hiệu quả hướng dẫn viên. Điểm lấy từ review riêng đã công khai; khiếu nại ghép theo đơn/chuyến; sự cố lấy từ biên bản điều hành chuyến. Khách còn đủ điều kiện đánh giá sau khi điều phối chuyển phân công sang hoàn thành.
- Mở rộng dashboard với doanh thu/lợi nhuận đã quyết toán, lấp đầy suy ra từ tồn hiện tại cộng số đã bán/đang giữ, tour bán chạy, khách mới/quay lại, hiệu quả Sales, lịch sắp tới, danh sách việc đến hạn và export Excel.
- Dữ liệu lợi nhuận quyết toán được trả theo quyền `finance-reconcile`, `business-manage` hoặc `setting-manage`. Route chỉ gắn middleware và gọi controller.

## Kết quả đã chạy tại workspace

| Kiểm tra | Kết quả |
|---|---|
| Sales Pipeline, FIFO waitlist, guide feedback, dashboard (test mục tiêu) | PASS — 10/10 |
| Backend full suite | PASS — 153/153 |
| API suite | PASS — 25/25 |
| Typecheck backend và frontend | PASS |
| Production build backend và Next.js | PASS |
| Định dạng TSX | PASS — `format:tsx:check` |
| Playwright desktop/mobile tại workspace | BLOCKED trước khi mở trình duyệt: Chromium wrapper yêu cầu `/usr/lib/chromium/chromium`, executable không tồn tại |
| CI giao diện và build | PASS — 4/4 job | GitHub Actions run `52919861817`; Ubuntu Node 22/24/26 và Windows Node 26; Playwright desktop/mobile PASS |

## Xác minh production

- PR #31 đã merge vào `main` ở commit `e1183c7077fb7e1d3fa309fbb76a83640b3d394c`.
- Vercel deployment `dpl_6HmUEaT1ZRaavWA3X1R5nx3vjgBB` ở trạng thái `READY`, gắn alias `https://tourdulichreact-zeta.vercel.app`.
- `/health`, `/`, `/api/v1/customer/reward-policy` và `/admin/operations/pipeline` đều trả HTTP 200.
- Playwright trên CI tạo lead, lập/gửi/chấp nhận báo giá, chuyển thành đơn; kiểm tra hàng chờ và hủy yêu cầu trên mobile; dashboard tải Excel và không tràn ngang.

### Giới hạn số liệu dashboard

Model lịch tour chưa lưu sức chứa gốc tách riêng. Tỷ lệ lấp đầy hiện suy ra sức chứa bằng tồn còn lại cộng hành khách đã bán/đang giữ; nếu tồn được chỉnh thủ công sau đó, mẫu số lịch sử có thể khác sức chứa ban đầu. Tài liệu nghiệp vụ đã ghi rõ giới hạn này.

Không có dữ liệu production nào được sử dụng để giả lập. Các nghiệp vụ P1/P2 trong phạm vi audit này đã merge và xác minh trên production.
