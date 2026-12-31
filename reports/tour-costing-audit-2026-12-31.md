# Audit dự toán giá vốn theo bảng giá nhà cung cấp — 31/12/2026

## Pha 1 — hiện trạng và phạm vi

Đã rà soát danh mục bảng giá nhà cung cấp, model chi phí tour, controller quản lý kinh doanh, trang admin, báo cáo doanh thu/chi phí và luồng quyết toán. Hệ thống đã lưu khoản chi dự toán/thực tế theo tour nhưng chưa gắn khoản dự toán với một bảng giá có hiệu lực, chưa tính theo số lượng và chưa lưu snapshot đơn giá.

Phạm vi lần này là lập khoản dự toán từ bảng giá nhà cung cấp theo lịch khởi hành. Giá được lấy và tính ở controller, lưu thành snapshot trên khoản chi; báo cáo hiện có tiếp tục lấy tổng dự toán và thực chi từ các khoản chi. Nghiệp vụ thanh toán nhà cung cấp và quyết toán chuyến giữ nguyên.

## Ma trận kiểm thử

| ID | Tình huống | Kết quả mong đợi |
|---|---|---|
| CST01 | Chưa đăng nhập hoặc thiếu quyền kinh doanh | Từ chối truy cập |
| CST02 | Chọn bảng giá active, lịch khởi hành trong thời hạn | Tự gắn đúng nhà cung cấp và tính số lượng × đơn giá |
| CST03 | Trình duyệt gửi đơn giá hoặc snapshot giả | Máy chủ bỏ qua, dùng dữ liệu bảng giá thật |
| CST04 | Thiếu lịch hoặc lịch nằm ngoài hiệu lực | Từ chối tạo khoản dự toán |
| CST05 | Số lượng bằng 0, không nguyên hoặc vượt sức chứa bảng giá | Từ chối dữ liệu |
| CST06 | Nhà cung cấp gửi kèm không trùng bảng giá | Từ chối dữ liệu |
| CST07 | Bảng giá thay đổi/tạm dừng sau khi đã chốt | Khoản cũ giữ đơn giá snapshot khi cập nhật thực chi |
| CST08 | Khoản chi nhập thủ công | Tiếp tục lưu dự toán/thực chi như trước |
| CST09 | Chuyến đã quyết toán | Không cho sửa hoặc thêm khoản chi |
| CST10 | Báo cáo tài chính theo tour và tháng | Tổng dự toán mới được tính vào báo cáo hiện có |
| UI01 | Tạo dự toán trên desktop/mobile | Chọn bảng giá đúng lịch; form không tràn mobile |

## Pha 2 — kết quả triển khai

Đã bổ sung liên kết khoản dự toán với bảng giá nhà cung cấp. Controller xác thực quyền, lịch khởi hành, thời hạn hiệu lực, trạng thái bảng giá, nhà cung cấp, số lượng và sức chứa; máy chủ tự lấy đơn giá và tính tổng. Snapshot lưu trên khoản chi để giữ nguyên giá lịch sử khi bảng giá thay đổi. Khoản chi nhập thủ công vẫn được hỗ trợ.

Đã thêm kiểm thử nghiệp vụ về dữ liệu giá giả, giới hạn số lượng, lịch ngoài thời hạn và snapshot khi bảng giá thay đổi. Form admin có thể chọn bảng giá theo lịch khởi hành và xem tổng dự toán được tính tự động.

Kiểm thử local:
- Backend: 156/156 pass.
- API: 25/25 pass.
- Typecheck: pass.
- Kiểm tra định dạng TSX: pass.
- Production build: pass.
- Playwright local chưa chạy do workspace thiếu Chromium binary. GitHub Actions run 325 đã chạy Playwright frontend trên Node 22/24/26 Linux và PASS; toàn bộ CI matrix 4/4 job PASS.

## CI và production

- PR #33 được squash-merge vào `main`, commit `490ee340a1f33723f15f98aa022f81c6fee7c2ca`.
- Vercel production deployment `dpl_CN8qkqUj6g4mxgwSxe5Q7fPpp4dk` ở trạng thái READY, gắn với đúng merge commit.
- Alias `tourdulichreact-zeta.vercel.app` trỏ về deployment mới.
- Smoke check qua Vercel: `/admin/business/list` và trang chủ đều trả HTTP 200.
