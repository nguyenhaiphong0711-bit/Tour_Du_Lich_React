# Audit liên thông chi phí chuyến và công nợ nhà cung cấp — 31/12/2026

## Pha 1 — hiện trạng và phạm vi

Chi phí tour hiện lưu riêng dự toán và thực tế; sổ công nợ đối tác cũng có quy trình ghi nhiều lần chi, chặn trùng và không cho chi vượt. Hai sổ chưa liên kết: kế toán phải nhập lại nhà cung cấp, tour và số tiền khi tạo công nợ từ một khoản chi thực tế.

Phạm vi đề xuất là tạo một khoản phải trả từ chi phí thực tế đã ghi nhận. Máy chủ lấy nhà cung cấp, tour và số tiền từ khoản chi; mã chứng từ và hạn trả do nhân viên nhập. Mỗi chi phí chỉ tạo được một khoản phải trả. Nghiệp vụ ghi nhận lần chi, tiền mặt/chuyển khoản và sổ công nợ thủ công hiện có tiếp tục hoạt động. API không chuyển tiền.

## Ma trận kiểm thử trước khi sửa

| ID | Trường hợp | Kết quả mong đợi |
|---|---|---|
| EPI01 | Chưa đăng nhập hoặc thiếu quyền kinh doanh | API từ chối; không tạo công nợ |
| EPI02 | Chi phí không tồn tại, đã xóa, không có nhà cung cấp hoặc thực tế bằng 0 | Từ chối; không tạo công nợ |
| EPI03 | Trình duyệt gửi sai nhà cung cấp, tour hoặc số tiền | Máy chủ bỏ qua các giá trị đó và lấy từ chi phí nguồn |
| EPI04 | Gửi lại yêu cầu hoặc hai yêu cầu đồng thời cùng chi phí | Chỉ một khoản phải trả; lần gửi lại nhận cùng bản ghi hoặc phản hồi trùng rõ ràng |
| EPI05 | Mã chứng từ trùng hoặc hạn trả sai | Từ chối; không để lại liên kết một phần |
| EPI06 | Sửa/xóa chi phí đã liên kết | Chặn thay đổi tour, lịch, nhà cung cấp, số thực chi và xóa; vẫn cho sửa ghi chú không tài chính |
| EPI07 | Ghi nhiều lần thanh toán cho công nợ đã liên kết | Giữ lịch sử, chặn mã trùng và chi vượt; không thay đổi số thực chi nguồn |
| EPI08 | Công nợ nhập thủ công | Luồng cũ tiếp tục tạo, lọc, ghi chi và xuất báo cáo như trước |
| EPI09 | Dữ liệu minh họa | Fixture/seed chỉ chạy trên database demo, development hoặc test; không ghi vào production |
| UI01 | Tạo công nợ từ khoản chi trên desktop/mobile | Chọn khoản chi đủ điều kiện, xem trước số tiền/đối tác/tour, nhập mã chứng từ và hạn trả, thấy trạng thái đã liên kết |

## Pha 2 — kết quả triển khai

- Thêm liên kết một-một từ khoản chi thực tế sang công nợ đối tác, tạo trong transaction và có unique index chống hai yêu cầu đồng thời.
- API chỉ nhận mã chi phí, mã chứng từ và hạn trả; nhà cung cấp, tour và số phải trả được lấy từ chi phí ở máy chủ. Gửi lại cùng khoản chi trả về công nợ đã có.
- Sau khi liên kết, khóa tên khoản chi, nhà cung cấp, tour, lịch, ngày ghi nhận, số thực chi và thao tác xóa. Dự toán và ghi chú vẫn cập nhật được; ghi nhận lần chi không sửa số chi phí nguồn.
- Giao diện cho phép chuyển thẳng từ khoản chi sang form công nợ, xem nhà cung cấp/tour/số tiền và xác nhận khoản đã liên kết. Luồng tạo thủ công, lọc, ghi nhiều lần chi và Excel được giữ nguyên.
- Seed mở rộng dữ liệu demo thành 12 khoản chi, 8 công nợ có trạng thái chưa chi/chi một phần/đã chi và 4 khoản chưa liên kết. Script chỉ chấp nhận database demo/development/dev/test.

### Kết quả kiểm thử tại workspace

| Kiểm tra | Kết quả |
|---|---|
| Ma trận EPI02–EPI08 và fixture demo | PASS — bộ test mục tiêu 3/3 |
| Backend full suite | PASS — 159/159 |
| API suite | PASS — 25/25 |
| Typecheck backend và frontend | PASS |
| Định dạng TSX | PASS — `format:tsx:check` |
| Production build | PASS |
| Cú pháp seed/fixture | PASS — `node --check` |
| `git diff --check` cho các file trong phạm vi | PASS |
| Playwright local | BLOCKED — Chromium wrapper trỏ tới `/usr/lib/chromium/chromium`, executable không có |

### GitHub Actions và production

- PR #34: GitHub Actions run `52947363042` đạt 4/4 job; Node 22/24/26 trên Ubuntu chạy Playwright desktop/mobile thành công, Windows Node 26 hoàn tất các bước typecheck/build.
- `main` tại merge commit `61a12313759c74e83f4c336a8fccd25fe5c30c3e`: run `52948184035` đạt 4/4 job, gồm Playwright desktop/mobile trên Node 22/24/26.
- Production deployment `dpl_5f4xVNoES2uaNhhTFxpFUyNj3a9f` ở trạng thái READY; alias `tourdulichreact-zeta.vercel.app` trỏ tới deployment này. `/admin/business/list` và `/` đều trả HTTP 200.
- Không dùng dữ liệu production để tạo fixture hoặc chạy seed.
