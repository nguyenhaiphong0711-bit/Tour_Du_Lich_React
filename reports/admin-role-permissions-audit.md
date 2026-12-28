# Kiểm tra hai pha — vai trò và phân quyền quản trị viên

## Pha 1 — rà soát hiện trạng và ma trận nghiệm thu

### Hiện trạng

- Danh mục quyền nằm trong `backend/config/variable.config.ts`; model `Role` lưu tên, mô tả, danh sách quyền và cờ xóa mềm.
- Các trang và endpoint quản lý vai trò/tài khoản đã được đặt trong `setting.route.ts`, dưới middleware `setting-manage`.
- Controller đã chặn tự gỡ quyền quản lý cài đặt, không xóa nhóm quyền đang gán tài khoản, và bảo vệ quyền lịch của đội đang hoạt động khi đổi vai trò.
- Tài khoản tự khóa/tự gỡ quyền quản lý bị chặn; tài khoản trong đội hoạt động không được dừng/xóa hoặc đổi quyền làm mất khả năng vận hành đội.
- Quyền được nạp từ vai trò trong mỗi request, nên sửa vai trò có hiệu lực từ request kế tiếp. Sửa tài khoản tăng `tokenVersion` để thu hồi token cũ.
- Chưa có nhật ký riêng chuẩn hóa cho tạo/sửa/xóa vai trò và tạo/sửa/xóa tài khoản quản trị. Validation vai trò còn kiểm tra cơ bản, chưa chuẩn hóa tên, giới hạn mô tả, loại trùng quyền và xung đột tên.

### Ma trận pha 2

| ID | Tình huống | Kết quả mong đợi | Nhóm |
|---|---|---|---|
| RP01 | Người không có `setting-manage` gọi trang/API vai trò hoặc tài khoản | 403, không thay đổi dữ liệu | Phân quyền |
| RP02 | Tạo vai trò với tên hợp lệ và quyền hợp lệ | Tạo đúng dữ liệu; ghi actor và snapshot an toàn | Luồng chính |
| RP03 | Tên trống/khoảng trắng/quá dài, mô tả quá dài, quyền không tồn tại/trùng | Từ chối rõ ràng, không tạo record/log | Validation |
| RP04 | Tạo/sửa trùng tên vai trò (không phân biệt hoa thường và khoảng trắng) | Từ chối, dữ liệu hiện hữu được giữ nguyên | Ràng buộc |
| RP05 | Sửa quyền vai trò được nhiều tài khoản sử dụng | Lưu quyền hợp lệ, hiệu lực ở request kế tiếp, ghi before/after | Luồng chính |
| RP06 | Tự sửa nhóm quyền đang đăng nhập để bỏ `setting-manage` | Từ chối, vẫn giữ quyền quản trị | An toàn tài khoản |
| RP07 | Gỡ quyền lịch cần thiết của đội trưởng/nhân viên đang thuộc đội hoạt động | Từ chối, yêu cầu chuyển vai trò hoặc điều chỉnh đội trước | Tính toàn vẹn |
| RP08 | Xóa vai trò chưa gán / đang gán tài khoản (kể cả tài khoản tạm dừng) | Cho xóa mềm vai trò trống; chặn nếu còn tài khoản gán; log kết quả thành công | Vòng đời |
| RP09 | Tạo tài khoản với email trùng, role không tồn tại/đã xóa hoặc mật khẩu không hợp lệ | Từ chối; không lưu mật khẩu thô hoặc log bí mật | Validation/riêng tư |
| RP10 | Sửa tài khoản: tự khóa, tự bỏ quyền quản lý, đổi vai trò làm mất quyền đội hoặc email trùng | Từ chối; không tăng tokenVersion hoặc ghi audit giả | An toàn/tính toàn vẹn |
| RP11 | Sửa tài khoản hợp lệ hoặc xóa mềm tài khoản | Ghi actor, trường an toàn trước/sau; tăng tokenVersion khi sửa/xóa theo chính sách | Luồng chính |
| RP12 | Snapshot và API lịch sử | Không trả/lưu password, token, email, điện thoại; bản ghi cũ vẫn đọc được | Riêng tư/tương thích |

**Kết quả pha 1:** P2 sẽ chuẩn hóa validation và ràng buộc tên/quyền vai trò, giữ các bảo vệ hiện hành về tự khóa và đội vận hành, bổ sung audit cho mutation vai trò/tài khoản bằng allowlist, rồi kiểm thử API, quyền, dữ liệu nhạy cảm và UI.

## Pha 2 — triển khai và kết quả kiểm tra

### Đã triển khai

- Vai trò được validate bằng allowlist quyền; tên được trim, gộp khoảng trắng, giới hạn độ dài và chuẩn hóa không phân biệt hoa thường. Thêm `nameKey` cùng unique sparse index để chặn hai yêu cầu đồng thời tạo tên trùng, đồng thời tương thích với record cũ chưa có khóa.
- API danh sách vai trò trả thêm số tài khoản đang gán. Xóa vai trò chỉ cho phép khi không còn tài khoản gán, kể cả tài khoản tạm dừng; thao tác xóa mềm được audit.
- Tạo/sửa/xóa vai trò và tài khoản đều ghi audit có actor và snapshot allowlist. Snapshot không chứa mật khẩu, token, email, số điện thoại hoặc nội dung mô tả; chỉ ghi cờ chung khi thông tin liên hệ/mô tả thay đổi.
- Validation tài khoản chuẩn hóa email, giới hạn trường nhập và xác nhận role còn tồn tại. Sửa thông tin/mật khẩu tăng `tokenVersion`; token cũ bị từ chối ở request tiếp theo.
- Giữ nguyên các bảo vệ về tự gỡ quyền quản trị, tài khoản đội đang hoạt động và kiểm tra `setting-manage`. UI danh sách vai trò có cột số tài khoản đang gán.
- Toàn bộ nghiệp vụ mới đặt trong controller; route chỉ giữ vai trò kết nối endpoint/middleware.

### Kết quả kiểm tra cục bộ

- Bộ kiểm thử backend: **127/127 đạt**.
- Bộ kiểm thử API: **20/20 đạt**.
- Frontend `typecheck` và production build: **đạt**.
- Prettier check cho TSX: **đạt**.
- `git diff --check`: **đạt**.

### Ma trận nghiệm thu

RP01–RP12 được bao phủ bởi các kiểm thử quyền, validation, trùng tên/email, đội đang hoạt động, token cũ, audit và dữ liệu nhạy cảm trong `backend/tests/admin-role-permissions.test.js` cùng bộ test API hiện có. Kiểm thử browser CI sẽ được xác nhận sau khi đẩy nhánh.
