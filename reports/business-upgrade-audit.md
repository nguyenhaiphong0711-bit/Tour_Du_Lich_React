# Rà soát nghiệp vụ trước nâng cấp

| Nghiệp vụ | Trạng thái | Severity |
| --- | --- | --- |
| Khiếu nại có phân công và phản hồi | MISSING_TEST | Cao |
| Tra cứu lịch sử khách theo số điện thoại | MISSING_TEST | Trung bình |
| Công nợ khách và đối tác | IMPLEMENTED_AND_TESTED | Cao |
| Lịch điều hành theo tháng | MISSING_TEST | Trung bình |
| Hợp đồng có bản chốt và PDF | MISSING_TEST | Trung bình |
| Mời đánh giá theo đồng ý | MISSING_TEST | Cao |

Đối chiếu docs/business-rules.md, docs/operations.md,
docs/business-management.md và các route, model hiện có. Các luồng trên
còn thiếu một phần hoặc chưa có test riêng. Đây là rà soát mã và tài liệu,
chưa có kết quả chạy baseline cho các chức năng mới.

Trước nâng cấp, hoàn tiền mới ghi nhận đối soát thủ công. Báo cáo chi phí
chưa có sổ theo dõi khoản phải trả và từng lần chi. CRM có hồ sơ và lịch
gọi lại nhưng chưa có màn hình lịch sử theo số điện thoại.


Công nợ khách hàng và đối tác đã hoàn tất Pha 1/Pha 2; chi tiết triển khai và kết quả CI nằm trong `reports/receivables-payables-audit.md`. API tests 108/108, frontend simulation 20/20; CI matrix Node 22/24/26 Ubuntu và Node 26 Windows đều đạt.
