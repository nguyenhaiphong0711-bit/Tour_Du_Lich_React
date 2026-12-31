# Audit đề nghị và duyệt chi công nợ nhà cung cấp — 31/12/2026

## Pha 1 — rà soát trước khi sửa

Sổ công nợ hiện cho người có quyền quản lý kinh doanh ghi khoản chi trực tiếp. API kiểm tra mã trùng và không cho số tiền vượt công nợ, nhưng khoản chi được cộng vào số đã chi ngay khi gửi yêu cầu. Chưa có bước đề nghị, người duyệt, lý do từ chối hoặc màn hình riêng cho kế toán.

Nhóm quyền Kế toán hiện chỉ có `finance-reconcile` và bị từ chối ở API quản lý công nợ nhà cung cấp. Quyết toán giao dịch qua ngân hàng không thuộc phạm vi; nhóm mới chỉ phê duyệt và ghi sổ khoản chi thủ công.

## Ma trận kiểm thử trước khi sửa

| ID | Trường hợp | Kết quả mong đợi |
|---|---|---|
| PA01 | Chưa đăng nhập hoặc người không có quyền tài chính mở hàng chờ duyệt | Trả 401/403; không lộ công nợ |
| PA02 | Nhân viên kinh doanh gửi đề nghị hợp lệ | Tạo trạng thái chờ duyệt; `paid` và số dư chưa đổi |
| PA03 | Đề nghị có số tiền sai, mã chứng từ thiếu/trùng hoặc khoản nợ không tồn tại | Từ chối; không tạo một phần |
| PA04 | Gửi lại cùng đề nghị do timeout | Trả lại cùng yêu cầu; không nhân đôi số tiền chờ duyệt |
| PA05 | Tổng các đề nghị đang chờ vượt số dư | Từ chối đề nghị vượt; giữ nguyên sổ |
| PA06 | Kế toán duyệt một đề nghị | Chuyển trạng thái đã duyệt, ghi một dòng thanh toán và cập nhật `paid` đúng một lần |
| PA07 | Kế toán từ chối | Lý do bắt buộc; không ghi thanh toán và không đổi `paid` |
| PA08 | Duyệt/từ chối trùng hoặc hai thao tác đồng thời | Không tạo khoản chi hai lần; phản hồi trạng thái rõ ràng |
| PA09 | Nhân viên kinh doanh gọi API ghi khoản chi trực tiếp | Trả 403; chỉ người có quyền tài chính mới được dùng luồng ghi sổ trực tiếp |
| PA10 | Dữ liệu minh họa | Có đề nghị chờ và bị từ chối trong fixture; seed chỉ chạy ở database demo/dev/test |
| UI01 | Màn hình kinh doanh và hàng chờ kế toán desktop/mobile | Gửi yêu cầu, xem trạng thái, duyệt/từ chối có lý do; bố cục không tràn |

## Quyết định phạm vi

- Người có `business-manage` lập đề nghị với mã chứng từ, số tiền và lý do.
- Người có `finance-reconcile` hoặc `setting-manage` xem hàng chờ và quyết định.
- Chỉ khi duyệt, hệ thống mới ghi khoản chi vào sổ công nợ; từ chối không tác động số dư.
- Giữ quyền tài chính có thể ghi sổ trực tiếp để xử lý nghiệp vụ kế toán; không gọi ngân hàng hay cổng thanh toán.
- Request lặp cùng mã chứng từ trên cùng khoản nợ là idempotent. Những request khác nhau được giới hạn nguyên tử trong số dư còn lại.

## Pha 2 — kết quả triển khai

Đã triển khai API, phân quyền và giao diện riêng cho người gửi đề nghị và kế toán duyệt. Sổ thanh toán chỉ được cập nhật khi duyệt. Kết quả xác minh tại máy:

- Toàn bộ backend test suite: 161/161 PASS.
- API suite: 25/25 PASS.
- Typecheck backend/frontend, Prettier cho TSX đã đổi và production build: PASS.
- Playwright không khởi chạy được tại workspace vì thiếu Chromium; CDN tải browser trả HTTP 403. GitHub Actions run `52966508488` đã PASS 4/4 job và xác nhận luồng desktop/mobile.

Không dùng dữ liệu production để seed hoặc giả lập. Chưa thực hiện chuyển tiền; thao tác duyệt chỉ ghi sổ nội bộ.
