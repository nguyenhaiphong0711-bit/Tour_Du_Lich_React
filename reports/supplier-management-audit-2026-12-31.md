# Audit quản lý nhà cung cấp dịch vụ — 31/12/2026

## Pha 1 — hiện trạng và phạm vi

Đã rà soát model đối tác, phân công dịch vụ, công nợ đối tác, chi phí tour, route/controller quản lý kinh doanh và giao diện admin. Hệ thống có CRUD hồ sơ đối tác cơ bản cùng phân công và công nợ. Chưa có danh mục bảng giá dịch vụ theo thời hạn, điều khoản hủy và sổ hợp đồng có cảnh báo thời hạn.

Phạm vi lần này là danh mục nhà cung cấp, bảng giá và hồ sơ hợp đồng. Phân công tour tiếp tục dùng nghiệp vụ hiện có. Gắn giá vào dự toán tour sẽ thực hiện trong cụm nghiệp vụ tính giá vốn ở giai đoạn sau.

## Ma trận kiểm thử

| ID | Tình huống | Kết quả mong đợi |
|---|---|---|
| SUP01 | Truy cập khi chưa đăng nhập hoặc thiếu quyền kinh doanh | Từ chối truy cập |
| SUP02 | Thêm bảng giá cho nhà cung cấp đang hoạt động | Lưu đủ mã, loại, đơn vị, giá và thời hạn |
| SUP03 | Mã bảng giá trùng trong cùng nhà cung cấp | Từ chối, không tạo bản ghi thứ hai |
| SUP04 | Thời hạn bắt đầu sau ngày kết thúc | Từ chối dữ liệu |
| SUP05 | Loại bảng giá không phù hợp loại nhà cung cấp | Từ chối dữ liệu |
| SUP06 | Giá hoặc sức chứa âm, không nguyên hoặc vượt giới hạn | Từ chối dữ liệu |
| SUP07 | Thêm hợp đồng đang hiệu lực nhưng thiếu ngày ký | Từ chối dữ liệu |
| SUP08 | Số hợp đồng trùng trên nhà cung cấp khác | Từ chối, không tạo bản ghi thứ hai |
| SUP09 | Sửa hoặc lưu trữ bảng giá/hợp đồng | Cập nhật đúng bản ghi và giữ dữ liệu bằng xóa mềm |
| SUP10 | Lọc bảng giá và hợp đồng theo nhà cung cấp/từ khóa | Kết quả khớp bộ lọc |
| SUP11 | Nạp dữ liệu demo vào database được bảo vệ | Có 12 nhà cung cấp, 24 bảng giá, 8 hợp đồng; cấm database production |
| UI01 | Xem form và danh sách trên màn hình nhỏ | Form một cột, nút thao tác còn dùng được |

## Pha 2 — thay đổi

- Thêm model bảng giá và hợp đồng, ngày hiệu lực, loại dịch vụ, điều khoản thanh toán/hủy và trạng thái.
- Bổ sung controller kiểm tra quyền, đối tác tồn tại/đang hoạt động, loại dịch vụ, khoảng ngày, mã trùng và yêu cầu ngày ký.
- Thêm API tạo, sửa, lưu trữ; route chỉ khai báo URL và gọi controller.
- Thêm giao diện bảng giá/hợp đồng, tìm kiếm, lọc, hiển thị trạng thái hết hạn hoặc sắp hết hạn.
- Thêm fixture và seed 12 nhà cung cấp, 24 bảng giá, 8 hợp đồng. Seed yêu cầu `SUPPLIER_DEMO_DB_URI` có tên database demo/dev/test.

## Kết quả kiểm thử

| Kiểm tra | Kết quả |
|---|---|
| SUP01–SUP10 | PASS — kiểm tra quyền, ngày hiệu lực, loại dịch vụ, mã trùng, hợp đồng thiếu ngày ký, cập nhật và xóa mềm |
| SUP11 | PASS — fixture kiểm tra đủ 12 nhà cung cấp, 24 bảng giá và 8 hợp đồng trong MongoDB tạm |
| Backend full suite | PASS — 155/155 |
| API suite | PASS — 25/25 |
| Typecheck backend và frontend | PASS |
| Production build | PASS |
| Định dạng TSX | PASS — `format:tsx:check` |
| Playwright tại workspace | BLOCKED — Chromium launcher trong môi trường này trỏ tới executable `/usr/lib/chromium/chromium` không tồn tại |
| Playwright trên CI | PASS — Node 22, 24, 26 trên Linux và Node 26 trên Windows |
| Vercel production | PASS — commit 78e5d92 READY; trang chủ và trang quản lý kinh doanh trả HTTP 200 |

Không dùng database production để nạp fixture. Seed thủ công yêu cầu `SUPPLIER_DEMO_DB_URI` và tên database demo/dev/test.
