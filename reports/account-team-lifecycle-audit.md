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

## Pha 2 — Ma trận cần chứng minh

- API trả 409 rõ nguyên nhân khi vô hiệu hóa/xóa thành viên hoặc đội trưởng đang thuộc đội hoạt động.
- API trả 409 nếu role được dùng trong đội hoạt động bị gỡ quyền tương ứng.
- Khi quản lý gỡ tài khoản khỏi đội trước, đổi role hoặc tạm dừng/xóa mềm được phép.
- Đội trưởng/nhân viên bị chặn khỏi API sau khi tài khoản bị vô hiệu hóa; quản lý vẫn đọc được lịch sử phân công.
- Thêm API test và Playwright simulation cho các luồng trên, cập nhật docs và chỉ merge sau CI xanh.

## Pha 2 — Triển khai

- Account update từ active sang inactive bị chặn khi tài khoản còn là đội trưởng/thành viên của đội active; trả 409 với hướng điều chuyển.
- Xóa mềm tài khoản có membership trong đội active bị chặn tương tự.
- Sửa role bị chặn nếu đội trưởng mất quyền quản lý lịch hoặc thành viên mất quyền xem lịch. API account edit cũng kiểm tra role đích cho từng membership.
- Sau khi quản lý gỡ thành viên khỏi đội, có thể sửa role và tạm dừng tài khoản. Đăng nhập/lệnh API của tài khoản inactive bị xác thực từ chối.
- Phân công cũ không bị xóa; kiểm thử kiểm tra quản lý vẫn đọc được lịch sau khi tài khoản bị dừng và xóa mềm. Tạo phân công mới cho tài khoản inactive bị từ chối.
- Playwright mô phỏng thao tác tạm dừng từ màn tài khoản và xác nhận thông báo 409 ngay trên giao diện.

## Kết quả Pha 2

- API test kiểm tra tạm dừng/xóa mềm thành viên, đổi quyền thành viên/đội trưởng, điều chuyển khỏi đội rồi tạm dừng, đăng nhập sau khi dừng, phân công mới cho tài khoản inactive, dữ liệu membership cũ, và bảo toàn lịch phân công. Kết quả: **112/112 API tests đạt**.
- Playwright simulation xác nhận màn Tài khoản quản trị hiển thị thông báo khi người quản lý cố tạm dừng thành viên còn trong đội; các luồng đội trưởng, nhân viên và lịch điều hành tiếp tục đạt.
- CI run #210 (`51977184077`) đạt trên Ubuntu Node 22/24/26: format, typecheck, API tests, build và frontend simulation; Windows Node 26 đạt format, typecheck và build. Workflow của repo không chạy API/Playwright trên Windows.
- Preview Vercel cho commit `ed3569d` báo trạng thái success.

Một lượt CI trước bị hủy ở Node 24 do một request callback thanh toán trong bộ mô phỏng frontend chờ vô hạn; test đó đã được đặt timeout 15 giây. Lượt cuối #210 hoàn tất xanh.

**Trạng thái:** Pha 1/Pha 2 hoàn tất. PR #15 đang mở để chờ merge; production chỉ được xác nhận sau khi merge và Vercel production báo READY.
