# Rà soát nghiệp vụ trước nâng cấp

| Nghiệp vụ | Trạng thái | Severity |
| --- | --- | --- |
| Cổng khiếu nại khách hàng và CRM | IMPLEMENTED_AND_TESTED | Cao |
| Tra cứu lịch sử khách theo số điện thoại | IMPLEMENTED_AND_TESTED | Trung bình |
| Công nợ khách và đối tác | IMPLEMENTED_AND_TESTED | Cao |
| Lịch điều hành theo tháng | IMPLEMENTED_AND_TESTED | Trung bình |
| Vòng đời tài khoản và đội điều hành | IMPLEMENTED_AND_TESTED | Cao |
| Hợp đồng có bản chốt và PDF | IMPLEMENTED_AND_TESTED | Trung bình |
| Mời đánh giá theo đồng ý | MISSING_TEST | Cao |

Đối chiếu docs/business-rules.md, docs/operations.md,
docs/business-management.md và các route, model hiện có. Các nghiệp vụ
còn ở trạng thái MISSING_TEST cần hoàn thành ma trận kiểm thử riêng.

Các nghiệp vụ đã hoàn tất và báo cáo chi tiết:
- Công nợ khách hàng/đối tác: reports/receivables-payables-audit.md.
- Cổng khiếu nại khách hàng: reports/customer-complaint-audit.md.
- Lịch sử khách theo số điện thoại: reports/customer-history-phone-audit.md.
- Lịch điều hành theo tháng: reports/operations-calendar-audit.md.
- Vòng đời tài khoản/đội điều hành: reports/account-team-lifecycle-audit.md.
- Hợp đồng tour: reports/contract-audit-2026-12-28.md.

Trước khi có sổ công nợ, các lần chi đối tác chưa được theo dõi theo chứng từ;
trước khi có CRM history, hồ sơ và lịch gọi lại chưa có màn hình lịch sử theo
số điện thoại. Các ghi nhận này mô tả hiện trạng trước nâng cấp.
