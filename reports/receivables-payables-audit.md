# Pha 1 — Rà soát công nợ khách hàng và đối tác

**Ngày rà soát:** 26/12/2026  
**Phạm vi:** API quản trị, model, màn hình, quyền truy cập, xuất dữ liệu và kiểm thử hiện có.

## Ma trận phát hiện

| ID | Mức | Phát hiện | Ảnh hưởng | Hướng xử lý Pha 2 |
| --- | --- | --- | --- | --- |
| RCV-01 | Cao | API lấy tối đa 1.000 giao dịch thanh toán cho cả trang mà không ràng buộc theo từng đơn. | Đơn có lịch sử dài có thể thiếu giao dịch trên màn hình. | Lấy giao dịch theo tập đơn và giới hạn rõ/đầy đủ theo từng đơn. |
| RCV-02 | Trung bình | CSV công nợ khách giới hạn 10.000 dòng mà không báo tệp bị cắt. | Đối soát quy mô lớn có thể nhầm là đã xuất đủ. | Làm rõ giới hạn hoặc xuất đủ theo cơ chế streaming; kiểm tra chống CSV formula injection. |
| RCV-03 | Trung bình | Thống kê tổng công nợ là toàn bộ danh sách, còn bộ lọc chỉ áp dụng cho bảng. | Người dùng có thể hiểu nhầm số tổng là số theo bộ lọc. | Ghi rõ phạm vi số tổng và bổ sung tổng theo bộ lọc. |
| PAY-01 | Cao | API đối tác chỉ trả danh sách và tổng số bản ghi; màn hình thiếu tìm kiếm/lọc và số tổng phải trả/đã chi/còn nợ/quá hạn. | Khó kiểm soát khoản đến hạn và đối soát nhanh. | Bổ sung lọc trạng thái, đối tác, tìm kiếm, summary và phân trang nhất quán. |
| PAY-02 | Cao | Màn hình không hiển thị lịch sử các lần chi dù model lưu payments. | Không kiểm được chứng từ, số tiền và thời điểm đã chi. | Hiển thị lịch sử chi, trạng thái số dư và hạn trả. |
| PAY-03 | Trung bình | Chưa có CSV đối tác; chưa có kiểm thử riêng cho tạo khoản phải trả, ghi chi, trùng chứng từ, chi vượt và quyền. | Thiếu đường đối soát và kiểm chứng regression. | Thêm kiểm thử API/authorization/CSV và mô phỏng luồng hoàn chỉnh. |
| PAY-04 | Trung bình | Route đọc danh sách chưa validate bộ lọc và dữ liệu chưa chuẩn hóa id/trường đối soát. | Response khó mở rộng và có thể trả lỗi khi query sai. | Chuẩn hóa response và validate query parameters. |

## Baseline

- Công nợ khách đã có test tính số dư, hạn quá hạn/sắp đến hạn, filter, tìm kiếm, CSV và đăng nhập quản trị.
- Chưa có test cho phân quyền chi tiết theo quyền quản lý tài chính, giới hạn CSV và lịch sử thanh toán dài.
- Công nợ đối tác có logic nguyên tử chặn ghi chi vượt/trùng trong route, nhưng baseline chưa có test nghiệp vụ riêng cho luồng đó.
- Pha 1 là rà soát mã và test hiện có; chưa coi phát hiện nào đã được khắc phục.

## Tiêu chí hoàn tất Pha 2

1. API trả tổng hợp, bộ lọc, tìm kiếm, phân trang và CSV cho hai loại công nợ.
2. Ghi nhận khoản thu/chi giữ tính nguyên tử, chặn trùng và vượt số dư; kiểm tra quyền thao tác.
3. Màn hình đối chiếu được lịch sử giao dịch, trạng thái, số dư và hạn thanh toán; có trạng thái tải/lỗi/rỗng.
4. Kiểm thử API gồm luồng chính, dữ liệu biên, lỗi dữ liệu và quyền; mô phỏng tạo khoản phải trả → ghi nhiều lần chi → xuất báo cáo.
5. Cập nhật docs, chạy CI đầy đủ, merge và xác minh Vercel production.


## Pha 2 — Kết quả triển khai và kiểm thử

**Trạng thái:** Hoàn tất triển khai; CI xanh trên commit `4ceb38ae22881c6143de40131dc118c72dcf3708`.

| Hạng mục | Kết quả |
| --- | --- |
| Công nợ khách | Giữ cách tính số dư và bộ lọc hiện có; lịch sử thanh toán không còn bị cắt theo giới hạn 1.000 giao dịch chung cho cả trang. CSV báo lỗi HTTP 413 khi có hơn 10.000 dòng thay vì âm thầm xuất thiếu. Màn hình nêu rõ tổng trên thẻ là toàn bộ công nợ, bộ lọc chỉ tác động bảng. |
| Công nợ đối tác | API có summary toàn sổ, lọc trạng thái, tìm kiếm theo chứng từ/đối tác/tour, lọc theo đối tác, phân trang 30 dòng và CSV có bảo vệ công thức. Màn hình hiển thị số phải trả/đã chi/còn lại, hạn, tình trạng và từng lần chi. |
| Toàn vẹn ghi sổ | Giữ cập nhật nguyên tử; từ chối mã chứng từ trùng trong cùng khoản và khoản chi làm vượt số phải trả. Trạng thái quá hạn tính lại theo thời điểm request. Quyền vẫn giới hạn cho `business-manage` hoặc `setting-manage`. |
| API business tests | 108/108 đạt, gồm mô phỏng tạo công nợ → chi một phần → chi hết; chặn trùng/vượt; filter, quyền và CSV injection. |
| Frontend simulation suite | 20/20 đạt; gồm desktop/mobile, các luồng admin, partner/finance lân cận và API/UI hiện có. |
| CI matrix | Format, typecheck, backend tests, build và Playwright đều đạt trên Node 22, 24, 26 Ubuntu; Node 26 Windows đạt. |

### Kết luận

Các phát hiện RCV-01 đến RCV-03 và PAY-01 đến PAY-04 đã được xử lý trong phạm vi trên. Bài test giới hạn CSV chưa tạo fixture 10.001 dòng để đo tải ở ngưỡng cực đại; test formula injection và các luồng đối soát đã đạt.
