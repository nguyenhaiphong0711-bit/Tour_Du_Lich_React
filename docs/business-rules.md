## Chat tư vấn

- Khách gửi tin qua phiên riêng của trình duyệt. Khóa phiên được sinh ngẫu nhiên
  và chỉ lưu mã băm trên máy chủ.
- Khách chỉ đọc và gửi trong phiên của mình. Nhân viên có quyền
  `chat-serve` chỉ xem và trả lời hội thoại được giao. Quản trị có
  `setting-manage` xem được toàn bộ hội thoại.
- Tin nhắn văn bản dài tối đa 2.000 ký tự. Mã tin phía khách ngăn gửi trùng
  khi thử lại cùng yêu cầu.
- Lưu tin vào MongoDB trước khi phát qua Socket.IO. Khi kết nối lại, tải
  lịch sử qua API. Chi tiết cấu hình nằm trong `docs/chat.md`.

- Phân hội thoại đang mở cho nhân viên có quyền chat đang kết nối trang
  quản trị. Khi nhân viên ngắt hết kết nối, chuyển hội thoại mở về hàng
  chờ. Hội thoại đã kết thúc chỉ mở lại khi khách gửi tin mới.

## Yêu cầu du lịch và vé

- Khách đăng nhập chỉ gửi yêu cầu hủy hoặc đổi lịch của đơn mình. Đơn phải ở
  trạng thái mới và còn ít nhất 24 giờ trước lịch khởi hành sớm nhất.
- Hủy trước ít nhất 48 giờ ghi nhận hoàn 100% số tiền đã thu; từ 24 đến dưới
  48 giờ ghi nhận 50%. Dưới 24 giờ không tự tính khoản hoàn, khách liên hệ điều hành.
- Hồ sơ hoàn tiền hiển thị cho chủ đơn và điều hành theo các bước: chờ duyệt,
  đã duyệt, đã hoàn hoặc từ chối. Điều hành ghi nhận mã chuyển khoản/chứng từ
  sau khi thực hiện hoàn tiền thực tế; hệ thống không tự chuyển tiền. Số hoàn
  không được vượt khoản đã thu. Mọi cập nhật trạng thái được ghi vào nhật ký.
- Đổi lịch chỉ áp dụng cho tour quản lý lịch. Giữ chỗ lịch mới và trả chỗ lịch
  cũ trong cùng giao dịch. Đơn đã thu tiền chỉ đổi lịch cùng tổng giá trị.
- Báo giá áp dụng cho tour hiện có, theo số khách người lớn. Giá theo người
  và lịch trình riêng do điều hành nhập. Khi khách nhận báo giá, hệ thống
  kiểm tra lại chỗ và lưu lịch trình vào đơn.
- Chỉ cấp vé PDF có QR khi đã thanh toán đủ. Hướng dẫn viên chỉ check-in
  đoàn được phân công và mỗi vé chỉ check-in một lần.

## Đặt cọc và thông báo

- Cọc 30% áp dụng khi mọi tour khởi hành sau ít nhất 7 ngày. Phần còn lại
  đến hạn trước lịch đi sớm nhất 3 ngày. Đơn đã thu cọc không tự hết hạn giữ chỗ.
- Khoản thu tiền mặt và chuyển khoản được điều hành ghi theo mã chứng từ duy nhất.
  Thanh toán trực tuyến được xác nhận qua cổng thanh toán.
- Thông báo chỉ hiển thị cho chủ tài khoản. Hệ thống kiểm tra hạn thanh toán
  theo chu kỳ một phút khi backend hoạt động.

## Mời đánh giá sau chuyến đi

- Chỉ gửi thư mời nếu khách bật nhận email, đơn gắn với tài khoản khách, chưa bị xóa, đã hoàn thành và thanh toán đủ.
- Mỗi cặp đơn/tour có tối đa một thư mời. Email nêu tour cụ thể và dẫn thẳng tới trang tour, mục đánh giá xác thực.
- Worker kiểm tra lại tùy chọn nhận email trước khi gửi. Job giữ trạng thái, số lần thử và khóa lease để xử lý gửi lại an toàn.
- Nhân viên có quyền `setting-manage` xem trạng thái thư mời theo đơn/tour. Chỉ job thất bại còn thỏa điều kiện đơn, tour, consent và chưa có review mới được xếp lại; thư vẫn được gửi bởi worker.
- Khi xếp lại, hệ thống dùng email hiện tại của tài khoản, đặt lại số lần thử của chu kỳ gửi và ghi số lần/thời điểm/người xếp lại. Hai thao tác đồng thời chỉ tạo một lần xếp lại.
- Báo cáo tại trang thư mời lọc theo ngày Việt Nam và tour. Thư đã gửi được tính theo `sentAt`; trạng thái đang chờ, đang gửi và thất bại được tính theo `updatedAt`. Chỉ review xác thực của đúng cặp đơn/tour tạo sau khi thư được gửi được tính vào tỷ lệ review trên thư đã gửi. Tối đa 366 ngày mỗi lần xem; trạng thái đã gửi không chứng minh thư đã đến hộp thư hoặc được mở.

## Lịch sử thanh toán và biên nhận

- Khách đã đăng nhập chỉ xem được giao dịch của đơn gắn với tài khoản đó; API không nhận mã đơn do khách truyền để truy vấn lịch sử.
- Mỗi lần xác nhận khoản thu lưu thành một giao dịch thanh toán riêng có mã chứng từ duy nhất. Giao dịch đã xác nhận không được sửa/xóa để giữ dấu vết đối soát.
- Biên nhận chỉ được tạo từ giao dịch có trạng thái đã thanh toán và hiển thị mã đơn, mã giao dịch, hình thức, thời gian, số tiền lần thu và tổng đã thu. Biên nhận hệ thống không thay thế hóa đơn tài chính.
- Nhân viên ghi nhận tiền mặt/chuyển khoản qua cùng hàm quyết toán thanh toán; đơn đặt cọc có thể thu nhiều lần, lần đầu tối thiểu 30%, còn đơn thanh toán đủ phải thu đúng toàn bộ số dư còn lại.

## Đối soát công nợ khách hàng

- Chỉ tính đơn chưa bị xóa, chưa hủy và còn số dư phải thu; số dư bằng tổng đơn trừ tổng tiền đã thu, không thấp hơn 0.
- Đơn quá hạn dựa trên hạn thanh toán đã qua; nhóm sắp đến hạn là hạn trong 7 ngày tiếp theo.
- Lọc theo trạng thái thanh toán và tìm theo mã đơn, tên khách hoặc số điện thoại phải áp dụng nhất quán cho danh sách và tệp CSV.
- Lịch sử giao dịch chỉ đọc từ các bản ghi thanh toán đã ghi nhận; màn hình đối soát không sửa/xóa giao dịch.
- CSV giới hạn 10.000 dòng; nếu kết quả lớn hơn, API từ chối xuất và yêu cầu thu hẹp bộ lọc để tránh tải thiếu dữ liệu.

## Mã giảm giá chương trình

- Mã giảm giá công khai do quản trị viên tạo có thể giới hạn tổng lượt áp dụng và số lượt cho mỗi tài khoản; giá trị 0 ở từng giới hạn nghĩa là không giới hạn.
- Khi khách tạo đơn, hệ thống giữ một lượt tổng và một lượt của tài khoản trong cùng giao dịch với việc giữ chỗ tour. Lượt đang giữ và lượt đã sử dụng đều tính vào cả hai giới hạn để không cấp vượt số lượng khi khách đặt đồng thời.
- Lượt chuyển thành đã dùng khi đơn thanh toán đủ. Đơn bị hủy hoặc hết hạn giữ chỗ trước khi thanh toán thì trả lại lượt tổng và lượt của tài khoản. Thanh toán cọc chưa chuyển lượt thành đã dùng.
- Quản trị viên xem được lượt tổng đã dùng/đang giữ và cấu hình giới hạn theo từng tài khoản. Khi giảm giới hạn xuống thấp hơn số lượt đang dùng/giữ, hệ thống không nhận thêm lượt mới trong phạm vi bị vượt cho đến khi số lượt còn lại phù hợp.

## Điểm thưởng và voucher khách hàng

- Điểm chỉ phát sinh khi đơn đã thanh toán đủ và chuyến đi được điều hành đánh dấu hoàn thành.
- Số điểm của mỗi đơn là phần nguyên của số tiền thực thu sau các khoản hoàn tiền đã hoàn tất, chia cho 10.000 đồng. Đơn chưa thanh toán đủ, chưa hoàn thành hoặc đã hủy không tích điểm.
- Mỗi 100 điểm đổi được một voucher giảm 5%, tối đa 500.000 đồng, có hạn dùng 30 ngày. Mỗi voucher chỉ thuộc một tài khoản và dùng tối đa một lần.
- Voucher được giữ cho đơn trong lúc chờ thanh toán; chỉ chuyển sang đã dùng khi đơn thu đủ tiền. Nếu đơn bị hủy hoặc hết hạn giữ chỗ trước khi thanh toán, voucher được trả lại tài khoản.
- Số dư điểm phải được kiểm tra trong giao dịch khi đổi voucher; không cho phép đổi quá số điểm khả dụng.

## Voucher chiến dịch khách tự lưu

- `claimable` đánh dấu mã là voucher chiến dịch gắn với tài khoản; chỉ khách đã lưu voucher mới được dùng. `claimOpen` chỉ điều khiển việc nhận mới. Tạm đóng nhận mới không biến voucher chiến dịch thành mã công khai và không xóa voucher đã lưu.
- Giới hạn lượt nhận độc lập với giới hạn tổng lượt sử dụng; giá trị 0 nghĩa là không giới hạn. Bộ đếm lượt nhận được cập nhật nguyên tử cùng thao tác lưu để không vượt hạn mức khi nhiều khách nhận đồng thời.
- Mỗi khách chỉ lưu một lần cho mỗi chiến dịch. Voucher hết hạn, bị tạm dừng hoặc đóng nhận mới không cho nhận mới. Voucher đã lưu tiếp tục xuất hiện trong ví với trạng thái hiện tại; voucher còn hiệu lực vẫn dùng được nếu chiến dịch chỉ đóng nhận mới.
- Lịch sử khách hàng ghi nhận thời điểm lưu và trạng thái đơn giữ, sử dụng hoặc hoàn lượt. Admin có thể xem danh sách khách nhận, lượt dùng/đang giữ theo voucher và xuất CSV.
- Sau khi có khách lưu, dùng hoặc giữ mã, mức giảm, điều kiện đơn tối thiểu, giảm tối đa, giới hạn mỗi tài khoản và loại voucher không được sửa. Hạn mức nhận/dùng không được hạ thấp hơn số đã phát hành, đã dùng hoặc đang giữ. Muốn đổi điều kiện, admin tạm dừng chiến dịch cũ và tạo mã mới.
- Việc giữ chỗ và áp dụng giảm giá vẫn tuân theo giới hạn tổng, giới hạn mỗi tài khoản và quy tắc hoàn lượt hiện hành của đơn hàng.

## Công nợ đối tác

- Mỗi khoản phải trả gắn với một đối tác, một tour, một mã chứng từ duy nhất, số tiền và hạn trả.
- Tổng số tiền đã chi không được vượt số phải trả; mỗi lần chi có mã chứng từ riêng, số tiền nguyên dương và được ghi vào lịch sử không sửa/xóa.
- Danh sách phân loại theo trạng thái: chưa chi, chi một phần, đã chi, quá hạn. Số còn phải trả bằng số phải trả trừ tổng số đã chi.
- Tìm kiếm/lọc phải áp dụng thống nhất cho danh sách và CSV; chỉ nhân viên có quyền quản lý tài chính được xem, tạo và ghi khoản chi.
- Đây là sổ đối soát nội bộ, không thực hiện lệnh chuyển tiền ngân hàng.
- Có thể lập một khoản phải trả từ chi phí tour đã ghi nhận thực tế, có nhà cung cấp và số tiền lớn hơn 0. Máy chủ lấy nhà cung cấp, tour và số tiền từ chi phí; mã chứng từ và hạn trả lấy từ yêu cầu hợp lệ của nhân viên.
- Mỗi chi phí chỉ liên kết với một khoản phải trả. Gửi lại cùng chi phí trả về khoản đã có, không tạo bản ghi thứ hai. Tạo công nợ và ghi liên kết chạy trong cùng transaction.
- Sau khi liên kết, không được đổi nhà cung cấp, tour, lịch khởi hành, tên khoản chi, ngày ghi nhận hoặc số thực chi và không được xóa chi phí. Có thể sửa dự toán và ghi chú. Lịch sử thanh toán của công nợ không sửa số thực chi nguồn.
- Nhân viên có `business-manage` gửi đề nghị chi với mã chứng từ, số tiền và lý do. Đề nghị chờ duyệt không làm tăng tổng đã chi; tổng các đề nghị chờ duyệt không được vượt số dư còn lại.
- Người có `finance-reconcile` hoặc `setting-manage` duyệt/từ chối đề nghị. Duyệt sẽ cập nhật số đã chi và thêm đúng một dòng vào lịch sử thanh toán trong cùng transaction; từ chối cần lý do và không thay đổi sổ.
- Gửi lại cùng mã chứng từ, số tiền và lý do trên cùng khoản phải trả trả về đề nghị cũ. Mã chứng từ đã dùng hoặc đã được đề nghị với nội dung khác bị từ chối. Chỉ người có quyền tài chính được dùng API ghi thanh toán trực tiếp.
- Màn hình đề nghị và duyệt chỉ ghi nhận sổ nội bộ, không khởi tạo lệnh chuyển tiền hoặc gọi ngân hàng/cổng thanh toán.

## Danh mục dịch vụ và hợp đồng nhà cung cấp

- Bảng giá gắn với một đối tác đang hoạt động, có mã riêng trong phạm vi đối tác, loại dịch vụ, đơn vị tính, đơn giá VND, sức chứa tùy chọn và thời hạn áp dụng.
- Ngày bắt đầu phải trước hoặc bằng ngày kết thúc. Đơn giá và sức chứa là số nguyên không âm.
- Đối tác loại khách sạn, xe hoặc hướng dẫn viên chỉ nhận bảng giá cùng loại. Đối tác loại nhà cung cấp tổng hợp được nhận mọi loại dịch vụ.
- Nhân viên có quyền `business-manage` hoặc `setting-manage` mới được đọc và sửa bảng giá, hợp đồng.
- Bản ghi bị lưu trữ bằng xóa mềm. Hợp đồng vẫn giữ ngày ký, thời hạn, điều khoản thanh toán và hủy để đối chiếu.
- Hợp đồng đang hiệu lực phải có ngày ký. Số hợp đồng không trùng giữa các nhà cung cấp. Hợp đồng hết hạn được nhận diện từ ngày kết thúc và không được hiển thị là đang hiệu lực.
- Dữ liệu seed chỉ được chạy trên database có tên `demo`, `development`, `dev` hoặc `test` qua biến `SUPPLIER_DEMO_DB_URI`.

## Khiếu nại khách hàng

- Khách phải đăng nhập; chỉ được tạo và xem khiếu nại gắn với đơn thuộc tài khoản của mình. API không nhận quyền từ orderId do client gửi ngoài bước kiểm tra chủ đơn.
- Tiêu đề dài 5–120 ký tự; nội dung 10–3.000 ký tự. Lịch sử lưu lần gửi và từng lần đổi trạng thái/phản hồi.
- Trạng thái đi theo luồng: chờ tiếp nhận → đang xử lý → đã giải quyết hoặc đã từ chối; chờ tiếp nhận cũng có thể từ chối. Trạng thái kết thúc cần có phản hồi.
- Cập nhật admin kiểm tra version nguyên tử; yêu cầu cũ không được ghi đè thay đổi mới. Lịch sử nội bộ ghi actor ID; API khách chỉ trả nội dung lịch sử cần thiết, không trả mã nhân viên.
- Khi CRM cập nhật, khách nhận thông báo trong tài khoản.
- Nhân viên có quyền vận hành/cài đặt có thể chuyển một hồ sơ chăm sóc đánh giá thành khiếu nại. Mỗi hồ sơ chăm sóc chỉ liên kết tối đa một khiếu nại; gửi lại thao tác trả về khiếu nại đã liên kết.
- Mỗi khiếu nại mới có mã `KN-YYYY-00001` theo năm Việt Nam; bộ đếm tăng nguyên tử để tránh trùng khi nhiều khách gửi cùng lúc.
- Nhóm khiếu nại gồm khách sạn, xe, dịch vụ, hướng dẫn viên, lịch trình và khác. Mức ưu tiên gồm thấp, trung bình, cao, khẩn cấp; hạn mặc định lần lượt là 72, 48, 24 và 4 giờ.
- Nội dung phản hồi khách và ghi chú nội bộ là hai trường riêng. API khách không trả nội dung ghi chú, tài khoản phụ trách hay thông tin chuyển cấp.
- Chuyển cấp chỉ dành cho hồ sơ đang mở và tài khoản có quyền `setting-manage`; lý do, người chuyển, người nhận và version được lưu trong hồ sơ/audit.
- Khách có thể yêu cầu mở lại khiếu nại đã giải quyết hoặc từ chối của chính mình. API kiểm tra chủ sở hữu, trạng thái kết thúc và version hiện tại.
- Dashboard khiếu nại tính số hồ sơ đang mở, số/tỷ lệ quá hạn trong hồ sơ mở và thời gian xử lý trung bình; loại trừ dữ liệu demo.

## Lịch sử khách trong CRM theo số điện thoại

- Hồ sơ 360 cho phép nhân viên vận hành/cài đặt xem dữ liệu chăm sóc; nhân viên có `finance-reconcile`, `business-manage` hoặc `setting-manage` mới xem lịch sử thanh toán và tổng chi tiêu.
- Nhân viên không có quyền tài chính không nhận trường số tiền, trạng thái thanh toán hoặc giao dịch trong DTO hồ sơ 360. API thanh toán không trả ghi chú CRM hay nội dung chăm sóc cho tài khoản chỉ có quyền tài chính.
- Số điện thoại phải đúng 10 chữ số, bắt đầu bằng 0.
- Kết quả gồm đơn chưa xóa có số điện thoại trùng với số đang tra và đơn gắn với tài khoản khách hiện có số đó. Tài khoản khách chỉ được dùng để tìm theo customerId, không trả email hay thông tin xác thực.
- Danh sách mới nhất đứng trước; khi thời điểm tạo bằng nhau, sắp xếp theo ID để phân trang ổn định. Mỗi trang có 20 đơn và API trả tổng số/trang.
- DTO lịch sử chỉ có mã đơn, tên/số điện thoại, trạng thái, ngày tạo và tên/ngày/số lượng hành khách của tour; trường số tiền/thanh toán chỉ có khi nhân viên có quyền tài chính. Không trả email, ghi chú đơn, ảnh nội bộ hoặc giá chi tiết từng hành khách.
- Điểm/voucher, đánh giá, khiếu nại, review care, lịch gọi lại và ghi chú nội bộ được tổng hợp từ module hiện có; dữ liệu demo bị loại khỏi số liệu chăm sóc.
- API từ chối số điện thoại hoặc số trang không hợp lệ; không trả đơn đã xóa.

## Lịch điều hành theo đội

- Quản lý có quyền `business-manage` hoặc `setting-manage` xem mọi phân công, tạo/sửa/tạm dừng đội và phân công nhân viên. Đội trưởng có quyền `calendar-team-manage` chỉ xem thành viên trong đội và phân công trong đội. Nhân viên có quyền `calendar-view` chỉ xem nhiệm vụ gắn với tài khoản của mình; API không cho nhân viên tự tạo, sửa hoặc xóa phân công.
- Mỗi tài khoản chỉ thuộc tối đa một đội đang hoạt động. Đội trưởng và thành viên phải là tài khoản quản trị đang hoạt động. Đội trưởng không được đồng thời khai báo là thành viên của chính đội.
- API kiểm tra quyền và phạm vi đội trên từng yêu cầu. Đội trưởng không thể đọc, sửa hoặc xóa phân công của đội khác bằng cách truyền ID. Tài khoản nhân viên không nhận ghi chú điều phối nội bộ.
- Lịch tháng được truy vấn ở máy chủ theo khoảng đầu tháng đến đầu tháng sau. Ngày nhập từ trường ngày được lưu tại UTC 00:00 để giữ nguyên ngày nghiệp vụ Việt Nam; thứ tự ổn định theo ngày và ID. Bộ lọc trạng thái và từ khóa chỉ thay đổi phần hiển thị của kết quả đã phân quyền.
- Phân công mới gắn trực tiếp với tài khoản nhân viên. Phân công cũ gắn với đối tác vẫn được đọc nếu đối tác có liên kết tài khoản. Mỗi phân công chỉ gắn một tài khoản hoặc một đối tác; tour và lịch khởi hành phải tồn tại và thuộc đúng tour.
- Chức năng lịch dùng chung website quản trị tại `/admin/schedule/list`; sidebar và API dữ liệu hiển thị theo quyền. Vai trò hướng dẫn viên hiện có vẫn dùng khu vực `/admin/guide/list`.

## Vòng đời tài khoản trong đội điều hành

- Tài khoản đang là đội trưởng hoặc thành viên của đội hoạt động không được tạm dừng hoặc xóa mềm cho đến khi quản lý chuyển đội trưởng hoặc gỡ tài khoản khỏi đội. API trả HTTP 409 kèm hướng xử lý; lịch sử phân công không bị xóa.
- Không cho đổi nhóm quyền khiến đội trưởng mất quyền quản lý đội hoặc thành viên mất quyền xem lịch khi tài khoản vẫn thuộc đội hoạt động. Quản lý cần điều chuyển tài khoản khỏi đội trước khi thu hồi quyền lịch.
- Khi tài khoản không hoạt động hoặc đã xóa mềm, hệ thống không cho đăng nhập và không cho tạo phân công mới cho tài khoản đó. Lịch phân công cũ được giữ để đối soát; quản lý vẫn tra cứu lịch sử.
- Quyền được đọc từ nhóm quyền ở mỗi yêu cầu. Sau khi tài khoản hoặc nhóm quyền được cập nhật hợp lệ, phạm vi quyền mới có hiệu lực ở yêu cầu tiếp theo.

## Điều hành theo lịch khởi hành

- Bản ghi điều hành gắn một-một với lịch khởi hành; thông tin vận hành không thay đổi giá, tồn chỗ hoặc trạng thái mở bán của lịch.
- Trạng thái chỉ chuyển lần lượt: đã lên lịch → đang chuẩn bị → sẵn sàng → đang thực hiện → hoàn thành → chốt chuyến. API từ chối bỏ qua bước hoặc quay lui.
- Xác nhận sẵn sàng yêu cầu hoàn tất cả sáu mục checklist: nhà cung cấp, xe/điểm đón, hướng dẫn viên, danh sách khách, vé/chứng từ và thông báo lịch trình. Checklist khóa khi chuyến bắt đầu.
- Sự cố lưu mức độ, người phụ trách, trạng thái và kết quả xử lý. Không thể chốt chuyến khi còn sự cố mở; mọi sự cố cần có kết quả xử lý trước khi đóng.
- Mỗi thay đổi lịch trình lưu nội dung, lý do, người cập nhật và thời điểm. Hệ thống tạo thông báo trong tài khoản cho khách có đơn không bị hủy gắn với đúng lịch khởi hành.
- Chốt chuyến yêu cầu trạng thái hoàn thành, không còn sự cố mở và có tổng kết tối thiểu 10 ký tự. Lịch sử thao tác được ghi vào audit vận hành.

## Danh sách hành khách theo tour và lịch khởi hành

- Mỗi dòng tour trong đơn tạo một nhóm phân khách theo cặp `tourId` và `departureId`; nếu đơn có nhiều dòng trùng cặp, số lượng được cộng vào cùng nhóm.
- Mỗi hành khách thuộc đúng một nhóm. Với đơn có một nhóm, máy chủ tự gắn cặp tour/lịch để hỗ trợ biểu mẫu và hồ sơ cũ. Với nhiều nhóm, người quản trị phải chọn nhóm cho từng khách.
- Controller chỉ nhận tổ hợp tour/lịch có trong đơn và đếm riêng người lớn, trẻ em, em bé ở từng nhóm. Vượt số đặt hoặc gửi ID ngoài đơn trả lỗi trước khi ghi dữ liệu.
- API GET trả danh sách nhóm cùng hạn mức đã đặt; API PUT trả danh sách sau khi đã gắn nhóm. CSV và bản in dùng cùng cặp tour/lịch đã được máy chủ lưu.
- Endpoint chỉ mở với quyền `operations-manage` hoặc `setting-manage`. Danh sách không sửa nội dung tour, lịch, giá hoặc tồn chỗ.
- Dữ liệu demo có bốn hành khách hư cấu trên hai tour/lịch. Script chỉ chạy khi được cấp URI database demo riêng và cờ xác nhận cô lập; không đưa dữ liệu demo vào production.

## Ghi nhận thu tiền từ quản trị

- Chỉ đơn thanh toán trực tiếp chưa thanh toán đủ mới được xác nhận thu tiền tại trang quản trị. Đơn đặt cọc tiếp tục ghi nhận từng khoản tại quy trình yêu cầu/báo giá; giao dịch cổng trực tuyến chỉ được cập nhật từ callback đã xác minh.
- Xác nhận thu tiền tạo một giao dịch `manual` có mã tham chiếu duy nhất và số tiền bằng đúng phần còn phải thu. Tạo giao dịch, cập nhật số đã thu, trạng thái đơn, voucher/điểm và audit dùng chung một transaction.
- Gửi lại cập nhật của đơn đã thanh toán không tạo thêm giao dịch. Không cho hạ trạng thái đã thanh toán; hoàn tiền đi qua luồng hoàn tiền và đối soát riêng.

## Quyết toán tài chính chuyến tour

- Chỉ chuyến đã chốt biên bản vận hành mới được xem và xác nhận quyết toán. Vai trò `finance-reconcile`, `business-manage` và admin tổng được dùng API; tài khoản chỉ xem đơn hoặc chỉ điều hành không được truy cập snapshot tài chính.
- Doanh thu gồm đơn đã thanh toán đủ, chưa hủy, có dòng hàng gắn đúng lịch khởi hành. Giảm giá cấp đơn được phân bổ theo tỷ trọng giá gộp từng dòng trên subtotal của đơn. Chỉ hoàn tiền trạng thái `completed` được phân bổ và trừ vào doanh thu; yêu cầu hoàn đang chờ không trừ.
- Chỉ chi phí chưa xóa, gắn trực tiếp với departure được tính. Chi phí chỉ gắn tour không được tự chia cho các chuyến. Snapshot giữ riêng chi phí dự toán, chi phí thực tế và chênh lệch doanh thu ròng trừ chi phí thực tế.
- Kế toán xem trước trước khi xác nhận. Mỗi chuyến chỉ có một snapshot xác nhận, lưu số liệu, chi tiết đơn/hoàn tiền, chi phí, người xác nhận, thời điểm và ghi chú. Xuất Excel đọc từ snapshot đã xác nhận, không tính lại bằng dữ liệu mới.
- Xác nhận và cập nhật phiên bản chi phí chạy trong transaction. Sau khi xác nhận, API không cho tạo/sửa/xóa chi phí gắn chuyến; chi phí chung của tour không bị khóa bởi một quyết toán chuyến.

## Hạng khách hàng thân thiết

- Hạng được xét theo tổng số tiền thực tế đã thu của đơn đã thanh toán đủ và hoàn thành, trừ các khoản hoàn tiền có trạng thái `completed`. Đơn hủy không được tính vào chi tiêu hợp lệ.
- Ngưỡng mặc định: Member từ 0 đồng, Silver từ 10 triệu, Gold từ 30 triệu, Platinum từ 70 triệu và Diamond từ 150 triệu. Admin tổng có thể cấu hình ngưỡng và hệ số; ngưỡng phải tăng dần và hạng Member bắt đầu từ 0.
- Hệ số mặc định lần lượt là x1, x1,2, x1,5, x2 và x2,5. Hệ số được chốt trên đơn khi đơn vừa thanh toán đủ và hoàn thành; cập nhật chính sách không tính lại đơn cũ.
- Điểm vẫn được tính từ số tiền sau hoàn. Mỗi đơn chỉ có một snapshot điểm, nên thao tác hoàn tất hoặc webhook lặp không cộng điểm lần hai. Hoàn tiền hoàn tất làm giảm cả điểm khả dụng và chi tiêu xét hạng theo số tiền tương ứng.
- Hạng hiện tại, chi tiêu hợp lệ, tiến độ lên hạng và các lần chuyển hạng được lưu trên hồ sơ khách hàng. Việc đồng bộ dùng phiên bản tài khoản để tránh ghi đè khi có nhiều cập nhật đồng thời.
- Quyền lợi cấu hình theo hạng không tự thay đổi giá đơn. Quyền lợi tài chính mới mặc định tắt; chỉ chính sách được admin kích hoạt mới được công bố cho khách.

## Sales Pipeline

- Hồ sơ khách tiềm năng dùng số điện thoại làm khóa chống trùng và liên kết với CRM theo số điện thoại. Dữ liệu nhập trực tiếp, website, biểu mẫu, chat, tổng đài, giới thiệu, mạng xã hội và nguồn khác được ghi nhận riêng.
- Giai đoạn gồm khách mới, đang tư vấn, đang cân nhắc, đã báo giá, đặt tour và không thành công. Khách đã đặt chỉ được ghi nhận khi một báo giá được khách chấp nhận và chuyển thành đơn thành công. Khách không thành công phải có lý do.
- Nhân viên phụ trách phải là tài khoản quản trị đang hoạt động có quyền vận hành hoặc cài đặt. Lịch gọi lại phải ở tương lai khi tạo hoặc cập nhật; hồ sơ và giai đoạn dùng version để ngăn ghi đè đồng thời.
- Báo giá lấy giá, lịch khởi hành, điểm đi và tồn chỗ từ máy chủ. Báo giá không giữ chỗ; hiệu lực tối đa 30 ngày. Hệ thống kiểm tra lại giá và tồn khi tạo đơn, từ chối chuyển đơn nếu giá đã đổi hoặc lịch không còn đủ chỗ.
- Chỉ báo giá đã gửi và được ghi nhận khách đồng ý mới tạo đơn. Mỗi báo giá có khóa idempotency cố định; gửi lại yêu cầu không tạo thêm đơn hoặc trừ tồn chỗ lần hai.
- Mỗi khách chỉ có một thao tác chuyển báo giá thành đơn đang chạy. Hai báo giá khác nhau không thể đồng thời tạo hai đơn cho cùng hồ sơ. Khi yêu cầu bị gián đoạn, cùng báo giá có thể được gửi lại để hoàn tất.
- Chuyển báo giá thành đơn dùng luồng đặt chỗ hiện có, trừ tồn trong transaction, ghi nguồn tổng đài và lưu lịch sử giai đoạn khách thành công.
- Pipeline loại trừ dữ liệu demo khỏi danh sách và thống kê. Bộ lọc giai đoạn, nguồn, nhân viên và từ khóa áp dụng tại máy chủ; nhân viên không có quyền `operations-manage` hoặc `setting-manage` không được truy cập API.

## Danh sách chờ chỗ tour

- Khách đăng nhập mới đăng ký được. Hồ sơ gắn tour, lịch khởi hành, điểm đi, số khách và tài khoản khách. Một khách chỉ có một hồ sơ còn hoạt động cho cùng tour/lịch; khóa duy nhất được giữ từ lúc chờ đến khi đã liên hệ hoặc đang giữ chỗ.
- Số khách đăng ký được xem như số ghế người lớn vì biểu mẫu chờ chưa phân loại người lớn/trẻ em/em bé. Hệ thống chỉ nhận chờ nếu tồn người lớn hiện tại nhỏ hơn số khách trong yêu cầu.
- Khi đơn bị hủy hoặc hết hạn và trả tồn, hệ thống duyệt hồ sơ chờ theo thời gian đăng ký rồi ID. Chỉ khách có yêu cầu vừa đủ với số ghế người lớn được giữ chỗ; hồ sơ được chuyển sang Đang giữ chỗ và nhận thông báo trong tài khoản.
- Chỗ được giữ 24 giờ. Tồn được trừ nguyên tử khi phát hành giữ chỗ để tránh bán vượt. Khách xác nhận trong hạn sẽ tạo đơn qua helper đặt tour hiện có và không trừ tồn lần thứ hai.
- Nếu khách không xác nhận đúng hạn, đơn vị điều hành hủy giữ chỗ, trả tồn và tự chuyển lượt cho hồ sơ chờ tiếp theo phù hợp. Khách cũng có thể tự hủy giữ chỗ với version hiện tại.
- Mỗi lượt xác nhận có khóa idempotency riêng. Gửi lại thao tác không tạo thêm đơn; hai luồng đồng thời không thể cùng nhận một phần tồn.
- Tác vụ hết hạn chạy trong maintenance định kỳ và khi khách hoặc nhân viên mở danh sách. Dữ liệu demo không giữ tồn, không gửi thông báo và không tham gia thứ tự chờ.

## Hiệu quả hướng dẫn viên

- Điểm hướng dẫn viên là đánh giá riêng theo hướng dẫn viên từ đơn đã hoàn thành; không lấy điểm tổng thể của tour để gán cho cá nhân.
- Số chuyến được tính theo phân công còn hiệu lực, loại phân công đã hủy hoặc từ chối. Số khách phục vụ lấy từ dòng đơn đã thanh toán, chưa hủy, ghép theo tour và lịch/ngày phân công.
- Điểm trung bình chỉ gồm phản hồi đã xuất bản, loại dữ liệu demo. Khiếu nại được liên kết theo nhóm hướng dẫn viên và các đơn có phân công tương ứng.
- Số sự cố lấy từ biên bản điều hành của các lịch khởi hành được giao. Tỷ lệ hoàn thành tính số phân công đã hoàn thành hoặc chuyến đã ở trạng thái hoàn thành/chốt chia tổng phân công còn hiệu lực.
- Quản trị viên có quyền `operations-manage` hoặc `setting-manage` xem bảng hiệu quả; trang quản lý đánh giá vẫn giữ quyền kiểm duyệt và phản hồi khách hiện có.

## Dashboard quản trị tổng hợp

- Doanh thu hiển thị từ đơn đã thanh toán, chưa hủy. Lợi nhuận tổng hợp chỉ cộng snapshot quyết toán chuyến đã xác nhận; tài khoản cần `finance-reconcile`, `business-manage` hoặc `setting-manage` mới nhận số liệu tài chính quyết toán.
- Tour bán chạy xếp theo số hành khách trên các đơn đã thanh toán, chưa hủy. Hiệu quả nhân viên kinh doanh tính báo giá do nhân viên lập và số báo giá đã chuyển thành đơn.
- Tỷ lệ lấp đầy chỉ tính tour/lịch active sắp khởi hành. Sức chứa được suy ra từ tồn còn lại cộng số hành khách đã bán hoặc đang giữ chỗ; vì model chưa lưu sức chứa gốc riêng, thay đổi tồn thủ công có thể làm tỷ lệ lịch sử suy ra khác thực tế ban đầu.
- Khách mới là khách có giao dịch thanh toán đầu tiên trong 30 ngày gần nhất. Khách quay lại là khách đã có giao dịch trước khoảng 30 ngày và tiếp tục mua trong khoảng này.
- Danh sách cần xử lý gồm khiếu nại đang mở, chăm sóc đánh giá thấp, lịch gọi lại đã đến hạn và lời mời giữ chỗ chưa hết hạn. Lịch sắp khởi hành chỉ lấy lịch active thuộc danh mục đang hiển thị.
- Nút xuất Excel dùng cùng số liệu và quyền với dashboard. Tệp có các trang tổng quan, tour bán chạy, hiệu quả kinh doanh, việc cần xử lý và lịch khởi hành; thông tin thanh toán cá nhân không xuất trong báo cáo này.

## Chia phòng lưu trú theo lịch khởi hành

- Chỉ tài khoản có `operations-manage` hoặc `setting-manage` được xem và cập nhật danh sách chia phòng; route gọi controller sau middleware quyền vận hành.
- Danh sách khách lấy từ các đơn chưa hủy và hành khách đã gắn với đúng lịch khởi hành. Không cho xếp khách của đơn khác, lịch khác hoặc khách đã bị xóa khỏi đoàn.
- Mỗi hành khách có `personId` ổn định trong hồ sơ đoàn. Khi sửa đoàn, API giữ ID hiện có; không cho xóa người đang được tham chiếu trong danh sách phòng.
- Mã phòng không trùng trong cùng lịch, sức chứa nằm trong khoảng 1–8, số khách không vượt sức chứa và một hành khách không thể nằm ở nhiều phòng.
- Một lịch khởi hành chỉ có một danh sách phòng. Mọi lần ghi cần phiên bản hiện tại; cập nhật cạnh tranh trả HTTP 409 để người dùng tải lại.
- Phân công lưu trú phải cùng lịch khởi hành, chưa bị hủy/từ chối và gắn với đối tác khách sạn hoặc nhà cung cấp đang hoạt động. Ghi chú phòng là thông tin nội bộ.
- Seed demo chỉ ghi vào database demo/development/dev/test khi có `ROOMING_DEMO_DB_URI` và `ALLOW_ISOLATED_DEMO_SEED=1`; từ chối chạy trong production.
