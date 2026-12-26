# Pha 1 — Rà soát vòng đời tài khoản và đội điều hành

**Ngày rà soát:** 26/12/2026  
**Phạm vi:** Tài khoản quản trị/nhân viên, nhóm quyền, đội trưởng, thành viên đội và lịch phân công.

## Luồng hiện tại đã xác minh

- Quản lý tạo, sửa, tạm dừng và xóa mềm tài khoản tại `/admin/setting/account-admin/list`.
- Nhóm quyền được chỉnh ở `/admin/setting/role/list`; quyền lịch gồm `calendar-team-manage` và `calendar-view`.
- Đội, đội trưởng và thành viên được quản lý tại `/admin/schedule/list`.
- API xác thực lại tài khoản hoạt động và nạp quyền mới từ role trên mỗi yêu cầu. Tài khoản tạm dừng/xóa mềm không thể tiếp tục dùng phiên đăng nhập.
- Lịch phân công được lưu riêng theo accountId/partnerId, nên trạng thái tài khoản không xóa lịch sử lịch.

## Phát hiện Pha 1

| ID | Mức | Tình huống | Hệ quả hiện tại | Hướng xử lý |
| --- | --- | --- | --- | --- |
| ATL-01 | Cao | Tạm dừng hoặc xóa mềm tài khoản đang là đội trưởng/thành viên của đội hoạt động. | Membership vẫn nằm trong đội; lịch đã giao còn đó nhưng nhân viên không đăng nhập được, quản lý khó biết cần điều chuyển trước hay sau. | Chặn thay đổi trạng thái/xóa mềm khi còn membership trong đội hoạt động; trả HTTP 409 và hướng dẫn chuyển người khỏi đội hoặc đổi đội trưởng trước. |
| ATL-02 | Cao | Sửa role đang được tài khoản đội trưởng dùng, bỏ `calendar-team-manage`. | Role mất quyền quản lý nhưng đội vẫn lưu tài khoản đó làm đội trưởng. | Chặn cập nhật role nếu đội trưởng của đội hoạt động sẽ mất quyền cần thiết. |
| ATL-03 | Cao | Sửa role đang được thành viên đội dùng, bỏ `calendar-view`. | Nhân viên vẫn nằm trong đội nhưng không xem được lịch; việc thu hồi quyền không có hướng dẫn xử lý membership. | Chặn cập nhật role khi thành viên trong đội hoạt động sẽ mất quyền xem lịch; trước hết điều chuyển/xóa thành viên khỏi đội. |
| ATL-04 | Trung bình | Xóa mềm tài khoản có phân công lịch cũ. | Bản ghi lịch không bị xóa, nhưng cần bảo đảm lịch sử vẫn xem được và không tạo phân công mới cho tài khoản không hoạt động. | Giữ assignment lịch sử; kiểm thử quyền đọc theo phạm vi còn lại, không cho tạo/sửa giao việc mới vào tài khoản không hoạt động. |

## Pha 2 cần chứng minh

- API trả 409 rõ nguyên nhân khi vô hiệu hóa/xóa thành viên hoặc đội trưởng đang thuộc đội hoạt động.
- API trả 409 nếu role được dùng trong đội hoạt động bị gỡ quyền tương ứng.
- Khi quản lý gỡ tài khoản khỏi đội trước, đổi role hoặc tạm dừng/xóa mềm được phép.
- Đội trưởng/nhân viên bị chặn khỏi API sau khi tài khoản bị vô hiệu hóa; quản lý vẫn đọc được lịch sử phân công.
- Thêm API test và Playwright simulation cho các luồng trên, cập nhật docs và chỉ merge sau CI xanh.
