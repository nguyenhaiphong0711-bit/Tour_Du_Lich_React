# Audit đánh giá chất lượng nhà cung cấp — 31/12/2026

## Pha 1 — hiện trạng và phạm vi

Đã rà soát nhánh `main`, model đối tác và phân công, route/controller kinh doanh, quyền quản trị, phản hồi khách hàng về hướng dẫn viên và giao diện quản lý kinh doanh. Phân công dịch vụ đã có trạng thái hoàn thành nhưng chưa có hồ sơ đánh giá nội bộ cho khách sạn, xe và nhà cung cấp. Phản hồi hướng dẫn viên hiện là luồng khách hàng riêng, không dùng chung dữ liệu hoặc điểm đánh giá nhà cung cấp.

Phạm vi cụm này: đánh giá một lần trên mỗi phân công dịch vụ hoàn tất; bốn điểm nguyên 1–5 (chất lượng, đúng thời gian, phối hợp, giá trị so với chi phí); ghi chú nội bộ; bảng điểm tổng hợp theo nhà cung cấp; sửa đánh giá có kiểm soát phiên bản. Chỉ hồ sơ loại `supplier`, `hotel`, `vehicle` được chấm. Loại `guide` tiếp tục dùng nghiệp vụ đánh giá hướng dẫn viên.

## Ma trận kiểm thử

| ID | Tình huống | Kết quả mong đợi |
|---|---|---|
| PE01 | Chưa đăng nhập hoặc không có quyền kinh doanh/quản trị | API từ chối; nhân viên điều hành không thể xem/sửa |
| PE02 | Tạo đánh giá từ phân công chưa hoàn thành | Từ chối, không tạo hồ sơ |
| PE03 | Chấm điểm hướng dẫn viên qua luồng nhà cung cấp | Từ chối |
| PE04 | Điểm ngoài 1–5, không nguyên, thiếu ghi chú hoặc gửi partnerId giả | Từ chối; nhà cung cấp luôn lấy từ phân công phía server |
| PE05 | Tạo đánh giá hợp lệ | Lưu ảnh chụp phân công/nhà cung cấp, không lưu dữ liệu khách |
| PE06 | Tạo lặp hoặc hai request đồng thời trên một phân công | Chỉ một hồ sơ tồn tại; request sau nhận xung đột |
| PE07 | Sửa bằng version hiện tại và version cũ | Cập nhật một lần; version cũ nhận xung đột |
| PE08 | Tổng hợp điểm và lọc lịch sử | Tính đúng bốn chiều, điểm chung và bộ lọc nhà cung cấp/từ khóa/ngày |
| PE09 | Dữ liệu demo ở production | Không hiển thị; không cho tạo hoặc sửa đánh giá demo |
| PE10 | Trang quản trị ở màn hình nhỏ | Form xếp một cột, thao tác lọc/lưu còn dùng được |
| PE11 | Chạy seed dữ liệu mẫu | Chỉ chấp nhận URI riêng có tên database demo/dev/test; không truy cập DB production |

## Kết quả triển khai

Đã bổ sung model đánh giá một phân công một lần, API tạo/sửa và tổng hợp điểm, giao diện quản trị, fixture tám đánh giá mẫu và seed chỉ chạy với URI riêng có tên database demo/dev/test. Ghi chú và điểm là dữ liệu nội bộ; API không nhận nhà cung cấp từ client mà lấy từ phân công.

| Kiểm tra | Kết quả |
|---|---|
| PE01–PE09 | PASS — 6 test API/fixture, gồm quyền, trạng thái hoàn tất, loại đối tác, xác thực điểm, chống trùng đồng thời, version sửa và ẩn demo trên production |
| Backend full suite | PASS — 167/167 |
| API suite | PASS — 25/25 |
| Typecheck backend và frontend | PASS |
| Production build | PASS |
| Định dạng TSX | PASS |
| Playwright tại workspace | BLOCKED — thiếu Chromium headless shell trong cache của môi trường |
| Desktop/mobile Playwright trên CI | PASS — GitHub Actions PR run `52974706143`, 4/4 job; Playwright desktop/mobile PASS |
| Production | PASS — commit `fd866cce0096b6b218668212dcf161ee776b98e7`, deployment READY và alias `tourdulichreact-zeta.vercel.app`; `/health` HTTP 200, API đánh giá HTTP 401 khi chưa đăng nhập, trang quản trị HTTP 200 |

Không seed hoặc dùng dữ liệu production để kiểm thử. Bộ dữ liệu mẫu gồm bốn nhà cung cấp và tám phân công/đánh giá giả lập.


## Xác minh production sau merge

- PR #36 đã merge vào `main`; commit triển khai: `fd866cce0096b6b218668212dcf161ee776b98e7`.
- Vercel deployment `dpl_2xoFKwuzjm16KSVe2dhW9qGdX6NL` ở trạng thái READY và gắn alias `tourdulichreact-zeta.vercel.app`.
- `GET /health`: HTTP 200; API đánh giá không có phiên đăng nhập: HTTP 401, xác nhận middleware bảo vệ; `/admin/business/list`: HTTP 200.
- CI của PR: 4/4 job PASS; backend 167/167, API 25/25, typecheck, build, format và Playwright desktop/mobile đều PASS.
- Không chạy seed vào production. Seed yêu cầu URI riêng trỏ đến database demo/dev/test.
