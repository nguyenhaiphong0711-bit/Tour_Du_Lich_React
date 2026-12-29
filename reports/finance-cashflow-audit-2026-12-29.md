# Audit hai pha: báo cáo dòng tiền và đối soát tài chính

## Pha 1 — hiện trạng và ma trận

### Hiện trạng

- Báo cáo hiện tại trong `finance.helper` tổng hợp theo đơn `paymentStatus=paid`, tour và chi phí phát sinh; không phản ánh tiền cọc nhận từng phần từ sổ `Payment` và không trừ hoàn tiền đã hoàn tất.
- Công nợ khách hàng và công nợ đối tác đã có màn riêng. Các chỉ số dư nợ là số dư hiện tại, cần tách khỏi dòng tiền phát sinh trong kỳ.
- Công nợ đối tác lưu từng lần chi có thời điểm trong `PartnerPayable.payments`. Chi phí tour lưu `planned/actual/incurredAt`; đây là chi phí ghi nhận, không phải chứng từ thanh toán tiền mặt.
- Quyết toán chuyến lưu snapshot bất biến. Có thể so sánh doanh thu ròng snapshot với tổng giao dịch thu/hoàn đã lưu phân bổ theo giá dòng; báo cáo chỉ cảnh báo chênh lệch, không sửa snapshot.

### Ma trận kiểm thử

| ID | Trường hợp | Kết quả mong đợi |
|---|---|---|
| FC01 | Thu đủ, cọc từng phần, giao dịch pending/failed | Chỉ transaction `paid` trong kỳ được tính; giao dịch chưa thành công bị loại |
| FC02 | Refund requested/approved/completed | Chỉ refund `completed` trong kỳ được tính ra tiền hoàn |
| FC03 | Ngày biên theo múi giờ Việt Nam và khoảng ngày sai | Khoảng từ/ngày đến bao gồm cả ngày đến; ngày sai/đảo thứ tự bị từ chối |
| FC04 | Chi phí ghi nhận và lần chi đối tác | Hiển thị thành hai chỉ tiêu riêng; không cộng gộp gây đếm đôi |
| FC05 | Dư nợ khách và đối tác | Báo riêng số dư hiện tại, không gắn nhầm vào tổng dòng tiền kỳ |
| FC06 | Snapshot chuyến khớp/lệch transaction ledger | Hiển thị số snapshot, ledger và chênh lệch; không sửa snapshot |
| FC07 | Chỉ vai trò tài chính, quản lý kinh doanh hoặc admin tổng | Vai trò thiếu quyền nhận 403 trên list và export |
| FC08 | Xuất Excel | Các sheet tổng quan, thu/hoàn, quyết toán/chênh lệch và công nợ khớp API |

## Pha 2 — triển khai

Thêm API đọc trong controller, trang tài chính có bộ lọc kỳ, tổng quan thu/hoàn, chi phí ghi nhận, chi đối tác, số dư công nợ hiện tại và bảng so sánh snapshot với transaction ledger. Xuất workbook nhiều sheet từ cùng bộ dữ liệu. Không chỉnh số liệu gốc hoặc snapshot.

### Kết quả kiểm thử pha 2

| ID | Kết quả thực tế |
|---|---|
| FC01 | Đạt — chỉ giao dịch `paid` được ghi nhận; tiền cọc từng phần được tính; `pending/failed` bị loại |
| FC02 | Đạt — chỉ refund `completed` được tính; yêu cầu hoàn chưa xử lý bị loại |
| FC03 | Đạt — ngày bắt đầu/kết thúc được tính theo ngày Việt Nam; ngày sai trả 400 |
| FC04 | Đạt — chi phí dự toán/thực tế và lần chi đối tác hiển thị riêng |
| FC05 | Đạt — dư nợ khách và số phải trả đối tác là số dư hiện tại, tách khỏi dòng tiền kỳ |
| FC06 | Đạt — API báo doanh thu snapshot, tiền thu ròng và chênh lệch, không sửa snapshot |
| FC07 | Đạt — kế toán truy cập được; vai trò chỉ xem đơn bị từ chối list và export với 403 |
| FC08 | Đạt — workbook XLSX hợp lệ, có các sheet tổng quan, thu/hoàn, chi phí/chi đối tác và đối soát chuyến |

- Backend suite: 136/136 test qua.
- Typecheck backend và frontend qua; Prettier check qua.
- Build production backend và Next.js: qua.

### Phạm vi và giới hạn vận hành

- Mỗi nhóm dữ liệu giới hạn 10.000 dòng trong một lần xuất; nếu vượt, API trả 413 và yêu cầu chia nhỏ kỳ.
- Đối soát chuyến so snapshot doanh thu với giao dịch thu trừ hoàn tích lũy của các đơn trong snapshot. Chênh lệch cũng có thể phản ánh phần khách còn nợ; màn hình vì vậy hiển thị riêng dư nợ hiện tại.
- Dữ liệu công nợ là số dư hiện tại, còn thu/hoàn/chi đối tác và chi phí là phát sinh trong kỳ đã chọn.
