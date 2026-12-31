# Tài khoản khách và quản lý kinh doanh

## Tài khoản và lịch sử

Khách mở trang /account, nhập email và mã 6 số nhận qua email. Mã có hiệu lực
10 phút, dùng một lần và tối đa 5 lần thử. Có thể cập nhật tên, điện thoại và
xem các đơn đã liên kết với email được xác minh. Đơn đặt khi đăng nhập được
gắn với tài khoản trên máy chủ. Khi xác minh, hệ thống liên kết đơn cũ có email
trùng khớp. Đơn không có email không tự liên kết.

Cần cấu hình GMAIL_USER và GMAIL_PASS để gửi mã. Khi gửi lỗi, mã bị xóa và
khách có thể thử lại. Không dùng thông tin đăng nhập quản trị để truy cập
tài khoản khách.

## Điểm và voucher

Mỗi đơn đã thanh toán, chưa hủy được 1 điểm cho mỗi 10.000 đồng, làm tròn
xuống theo đơn. Khách đổi 100 điểm lấy voucher giảm 5%, tối đa 500.000 đồng,
hiệu lực 30 ngày. Voucher chỉ chủ tài khoản sử dụng được một lần. Điểm được
trừ khi cấp voucher. Voucher đã cấp hoặc đã dùng không tự hoàn điểm khi hết
hạn hoặc hủy đơn. Đơn bị hủy không còn đóng góp vào điểm khả dụng.

## Đối tác và dịch vụ

Quản trị cần quyền business-manage hoặc setting-manage. Mục Đối tác và tài
chính quản lý nhà cung cấp, khách sạn, xe và hướng dẫn viên. Phân công ghi
tour, lịch, đối tác, dịch vụ, ngày và trạng thái. Hủy phân công trước khi
xóa đối tác còn được sử dụng. Xóa dữ liệu là xóa mềm.

Bảng giá nhà cung cấp ghi mã riêng theo đối tác, loại dịch vụ, đơn vị tính,
đơn giá, giới hạn số lượng, ngày bắt đầu/kết thúc áp dụng và điều kiện hủy.
Mã dịch vụ không được trùng trong cùng đối tác. Đối tác phải đang hoạt động
và loại dịch vụ phải phù hợp với loại đối tác. Hợp đồng ghi số hợp đồng, ngày
ký, thời hạn, điều khoản thanh toán, điều khoản hủy và trạng thái. Hợp đồng
đang hiệu lực phải có ngày ký. Danh sách quản trị hiển thị hợp đồng sắp hết
hạn trong 30 ngày và hợp đồng đã hết hạn dựa trên thời hạn lưu.

Dữ liệu minh họa gồm 12 nhà cung cấp, 24 bảng giá và 8 hợp đồng. Có thể nạp
vào database cô lập bằng `yarn workspace @tour/backend seed:supplier-demo`
sau khi đặt `SUPPLIER_DEMO_DB_URI`. Script chỉ chấp nhận tên database có
`demo`, `development`, `dev` hoặc `test`, và không thêm dữ liệu minh họa vào
production.

## Chi phí và báo cáo

Mỗi khoản chi gắn tour, tùy chọn lịch và đối tác, gồm dự toán, thực chi và
ngày ghi nhận. Có thể lập dự toán từ bảng giá nhà cung cấp đang hoạt động khi
bảng giá còn hiệu lực đúng ngày khởi hành. Máy chủ lấy đơn giá, nhà cung cấp,
đơn vị và giới hạn số lượng từ bảng giá; không nhận đơn giá do trình duyệt tự
gửi. Dự toán bằng số lượng nhân đơn giá. Bản ghi lưu snapshot bảng giá để việc
sửa hoặc lưu trữ nhà cung cấp không làm thay đổi giá đã chốt. Chi phí thực tế
được nhập riêng khi có chứng từ; khoản chi thủ công hiện có vẫn được hỗ trợ.

Khi chi phí có nhà cung cấp và số thực chi lớn hơn 0, nhân viên có thể tạo
khoản công nợ đối tác ngay từ chi phí đó. Máy chủ lấy nhà cung cấp, tour và
số tiền thực chi từ bản ghi nguồn; mã chứng từ và hạn trả do nhân viên nhập.
Một khoản chi chỉ liên kết với một công nợ. Sau khi liên kết, không thể đổi
nhà cung cấp, tour, lịch, tên khoản chi, ngày ghi nhận, số thực chi hoặc xóa
bản ghi; phần dự toán và ghi chú vẫn có thể cập nhật. Ghi nhận công nợ không
thực hiện chuyển tiền; các lần chi tiếp tục được ghi trong sổ công nợ.

Nhân viên kinh doanh có thể gửi đề nghị chi kèm mã chứng từ và lý do. Đề nghị
được giữ trong hàng chờ, không cộng vào số đã chi, và tổng đề nghị đang chờ
không thể vượt số dư công nợ. Kế toán có quyền `finance-reconcile` hoặc quản
trị viên có `setting-manage` duyệt/từ chối. Duyệt ghi khoản chi vào sổ một lần;
từ chối cần lý do và không đổi số dư đã chi. Hàng chờ ở `/admin/payable-approval/list`.
Luồng này chỉ quản lý đề nghị và sổ đối soát nội bộ, không chuyển tiền.

Báo cáo chọn từ ngày đến trước ngày kết thúc theo giờ Việt Nam.
Doanh thu lấy đơn đã thanh toán, chưa hủy theo ngày thanh toán, dùng ngày tạo
cho đơn cũ thiếu ngày thanh toán. Giảm giá được phân bổ theo tỷ trọng giá
trị từng dòng tour. Lợi nhuận quản trị bằng doanh thu trừ thực chi trong kỳ.
Đây là báo cáo vận hành, chưa bao gồm thuế, chi phí chung hoặc hoàn tiền
một phần theo chứng từ kế toán. Có thể xuất CSV để mở bằng Excel.

## Kiểm thử

Chạy typecheck và các bộ test theo README. Kiểm thử tự động sử dụng MongoDB
replica set tạm và email giả lập. Cần xác minh SMTP, quy trình thanh toán
và dữ liệu kế toán trên môi trường thử nghiệm trước khi vận hành thật.
