# Vận hành tour và CRM

## Lịch khởi hành

Vào Quản trị → Lịch khởi hành với quyền `tour-edit`. Mỗi lịch có ngày, giá,
số chỗ còn và trạng thái riêng. Khi tạo lịch đầu tiên, tour chuyển sang quản lý
theo lịch. Hệ thống chặn chuyển nếu còn đơn cũ đang giữ chỗ. Hãy xử lý các đơn
đó trước khi chuyển. Không đổi ngày hoặc tour của lịch đã tạo. Tạm dừng lịch
để ngừng bán. Số chỗ nhập là số còn có thể bán.

Khách chọn lịch ở trang chi tiết tour. Giỏ hàng và đơn tổng đài dùng cùng mã
lịch. Giá và tồn được xác nhận trên máy chủ trong giao dịch MongoDB. Hủy đơn
hoặc hết thời gian giữ chỗ sẽ hoàn đúng lịch.

## Vận hành và CRM

Quyền `operations-manage` hoặc `setting-manage` mở trang Vận hành và CRM.
Các mục gồm hồ sơ và lịch gọi lại, danh sách đoàn, hồ sơ hoàn tiền, báo cáo,
nhật ký, hàng đợi thư và điểm tham quan. Danh sách đoàn có thể xuất CSV hoặc
in thành PDF bằng trình duyệt. Danh sách xuất trong màn hình lấy dữ liệu đơn
gần đây đang được tải.

### Phân khách theo tour và lịch khởi hành

Trong tab **Danh sách đoàn**, mỗi hành khách được gắn với tour và lịch khởi
hành cụ thể từ các dòng tour trong đơn. Màn hình hiển thị số người lớn, trẻ em
và em bé đã khai báo so với số đã đặt ở từng lịch. Khi một đơn có nhiều tour
hoặc nhiều lịch, chọn lịch riêng cho từng khách; API xác thực tổ hợp tour/lịch
và giới hạn từng loại hành khách theo đúng dòng đặt tour trước khi lưu.

Đơn chỉ có một tour/lịch tiếp tục sử dụng được với dữ liệu cũ: máy chủ tự gắn
lịch duy nhất khi đọc và lưu danh sách. Đơn có nhiều lịch yêu cầu chọn đủ lịch
cho từng hành khách. Lượt lưu không ghi một phần nếu có lịch không thuộc đơn
hoặc vượt số đã đặt. CSV và bản in gồm tour, ngày khởi hành và điểm đón.

Có thể dựng bốn hành khách hư cấu trên hai lịch trong database demo riêng bằng
lệnh `yarn workspace @tour/backend seed:departure-manifest-demo`. Script yêu
cầu `PASSENGER_MANIFEST_DEMO_DB_URI`, `ALLOW_ISOLATED_DEMO_SEED=1` và database
có tên chứa `demo`, `development`, `dev` hoặc `test`; từ chối `NODE_ENV=production`
và URI có dấu hiệu production. Không chạy script với URI production.

Hoàn tiền được lập cho đơn đã hủy và đã thanh toán. Nhân viên duyệt rồi ghi mã
đối soát khi xác nhận đã hoàn. Chức năng này lưu hồ sơ đối soát và không tự
chuyển tiền qua ngân hàng hoặc cổng thanh toán.

Báo cáo thống kê đơn đã thanh toán và chưa hủy, doanh thu theo tháng, số khách
theo tour, đơn tổng đài theo người tạo và thời gian phản hồi chat đầu tiên.

## Thông báo và thư

Tài khoản có quyền vận hành nhận thông báo đơn mới và thanh toán khi đang
mở quản trị và kết nối Socket.IO. Có thể cấu hình
`NEXT_PUBLIC_CHAT_SOCKET_URL` và `CORS_ORIGINS` theo địa chỉ triển khai.
Thông báo trực tiếp chỉ dành cho phiên đang kết nối.

Khách nhập email để nhận xác nhận. Nhắc lịch cần khách chọn đồng ý.
Hàng đợi gửi qua Gmail khi có `GMAIL_USER` và `GMAIL_PASS`, thử lại tối đa
năm lần. Máy chủ quét mỗi phút. Thiếu SMTP thì thư tiếp tục chờ. Không đưa
mật khẩu hoặc khóa dịch vụ vào Git.

## Khám phá

Tour yêu thích, so sánh tối đa bốn tour và lịch sử xem được lưu trong trình
duyệt. Gợi ý sử dụng danh mục của tour đã xem hoặc lượt đặt đã thanh toán.
Bản đồ dùng OpenStreetMap khi khách chọn một điểm đã được nhập trong quản trị.


## Lịch điều hành và phân cấp đội

Mở **Quản trị → Lịch điều hành theo tháng** tại `/admin/schedule/list`.
Quản lý có quyền `business-manage` hoặc `setting-manage` tạo đội, chọn
đội trưởng, xếp nhân viên và xem toàn bộ lịch. Đội trưởng có quyền
`calendar-team-manage` xem lịch đội và tạo/sửa/xóa phân công cho thành viên
trong đội. Nhân viên có quyền `calendar-view` chỉ xem phân công gắn với tài
khoản của mình. Các quyền không mở trang đối tác, chi phí hoặc báo cáo tài
chính cho nhân viên.

Một nhân viên chỉ thuộc một đội đang hoạt động. Đội trưởng và thành viên phải
là tài khoản quản trị đang hoạt động. Nhân viên tạm ngừng tài khoản không
được thêm vào đội hoạt động. Nhóm quyền do quản trị viên cấu hình trong phần
Phân quyền; không cần triển khai website khác.

Lịch lọc theo tháng ở máy chủ, hiển thị theo ngày, tìm theo tour/người/dịch
vụ và lọc trạng thái. Ngày của lịch khởi hành từ ô ngày được lưu theo ngày
UTC; ranh giới tháng dùng đúng ngày lịch trong dữ liệu. Phân công gắn trực
tiếp với tài khoản nhân viên; các phân công đối tác cũ vẫn đọc được qua hồ sơ
đối tác có liên kết tài khoản. Nhân viên không nhận ghi chú điều phối nội bộ.

## Điều chuyển nhân viên trước khi tạm dừng tài khoản

Trước khi tạm dừng hoặc xóa mềm tài khoản đang là đội trưởng/thành viên, mở **Lịch điều hành theo tháng** và sửa đội: chọn đội trưởng thay thế hoặc gỡ thành viên khỏi đội. Sau đó mới đổi trạng thái tài khoản trong **Cài đặt → Tài khoản quản trị**. Nếu còn trong đội hoạt động, hệ thống từ chối và nêu rõ lý do.

Khi đổi nhóm quyền, giữ quyền quản lý lịch cho đội trưởng và quyền xem lịch cho thành viên đang ở đội hoạt động. Muốn thu hồi quyền, điều chuyển tài khoản khỏi đội trước. Phân công cũ vẫn được lưu và quản lý tiếp tục xem được trong lịch sử; phân công mới không thể giao cho tài khoản đã tạm dừng.


## Luồng nhân viên và đội trưởng

- Nhân viên được giao việc có thể xác nhận, từ chối, bắt đầu và hoàn thành theo chuỗi trạng thái; API kiểm tra chủ thể và trạng thái chuyển tiếp ở controller.
- Mỗi nhân viên chỉ nhận một phân công đang hoạt động trong một ngày. Phân công đã hủy, từ chối hoặc hoàn thành không chặn việc mới.
- Khi tạo, sửa hoặc hủy phân công, hệ thống tạo thông báo trong ứng dụng cho nhân viên liên quan; đội trưởng được báo khi đội có phân công hoặc nhân viên phản hồi.
- Nhân viên xem thông báo cá nhân; có thể đánh dấu đã đọc. Danh sách thông báo được tải lại định kỳ trong màn lịch.
- Báo cáo theo tháng tổng hợp phạm vi toàn hệ thống cho quản trị viên và phạm vi đội cho đội trưởng. Nhân viên không có quyền xem báo cáo.
- Danh sách tài khoản quản trị hiển thị đội đang hoạt động và vai trò trong đội để hỗ trợ kiểm tra phân công.

API mới nằm trong `backend/controllers/admin/schedule.controller.ts`; route chỉ ánh xạ endpoint sang controller.

## Chia phòng theo lịch khởi hành

Trong **Vận hành → Chia phòng**, chọn lịch khởi hành để tải toàn bộ hành khách có trong đoàn, liên kết một phân công khách sạn/nhà cung cấp lưu trú còn hiệu lực và lập các phòng. Dữ liệu lấy từ đơn hàng chưa hủy và danh sách đoàn đã lưu; lịch không có khách sẽ không xuất hiện.

- Mỗi phòng có mã riêng trong lịch, loại phòng, sức chứa từ 1 đến 8 khách và ghi chú nội bộ. Có thể để hành khách chưa xếp phòng trong lúc điều phối.
- Một khách chỉ được xếp một lần. API kiểm tra khách còn thuộc đơn đang hoạt động và đúng lịch khởi hành, mã phòng không trùng và số khách không vượt sức chứa.
- Mỗi hành khách trong danh sách đoàn có mã ổn định. Nếu khách đang được xếp phòng, API không cho xóa khách khỏi đoàn cho đến khi gỡ khách khỏi phòng.
- Mỗi lịch chỉ có một danh sách chia phòng. Lần lưu dùng phiên bản hiện tại; nếu người khác đã cập nhật, hệ thống trả HTTP 409 và yêu cầu tải lại để tránh ghi đè.
- Khách sạn được chọn từ phân công đối tác thuộc đúng lịch, còn hiệu lực, liên kết với đối tác loại khách sạn/nhà cung cấp đang hoạt động.
- Tạo dữ liệu giả lập trong database demo cô lập bằng `ROOMING_DEMO_DB_URI`, `ALLOW_ISOLATED_DEMO_SEED=1` và lệnh `yarn workspace @tour/backend seed:rooming-demo`. Seed từ chối khi `NODE_ENV=production`, URI có dấu hiệu production hoặc tên database không phải demo/development/dev/test.
