# Rà soát nghiệp vụ trước nâng cấp

| Nghiệp vụ | Trạng thái | Severity |
| --- | --- | --- |
| Cổng khiếu nại khách hàng và CRM | IMPLEMENTED_AND_TESTED | Cao |
| Tra cứu lịch sử khách theo số điện thoại | IMPLEMENTED_AND_TESTED | Trung bình |
| Công nợ khách và đối tác | IMPLEMENTED_AND_TESTED | Cao |
| Lịch điều hành theo tháng | IMPLEMENTED_AND_TESTED | Trung bình |
| Vòng đời tài khoản và đội điều hành | IMPLEMENTED_AND_TESTED | Cao |
| Hợp đồng có bản chốt và PDF | MISSING_TEST | Trung bình |
| Mời đánh giá theo đồng ý | MISSING_TEST | Cao |

Đối chiếu docs/business-rules.md, docs/operations.md,
docs/business-management.md và các route, model hiện có. Trạng thái bên trên
là kết quả cập nhật sau Pha 2; các nghiệp vụ còn ở trạng thái MISSING_TEST
vẫn cần triển khai và kiểm thử riêng.

Trước nâng cấp, hoàn tiền mới ghi nhận đối soát thủ công. Báo cáo chi phí
chưa có sổ theo dõi khoản phải trả và từng lần chi. CRM có hồ sơ và lịch
gọi lại nhưng chưa có màn hình lịch sử theo số điện thoại.


Công nợ khách hàng và đối tác đã hoàn tất Pha 1/Pha 2; chi tiết triển khai và kết quả CI nằm trong `reports/receivables-payables-audit.md`. API tests 108/108, frontend simulation 20/20; CI matrix Node 22/24/26 Ubuntu và Node 26 Windows đều đạt.


Cổng khiếu nại khách hàng đã hoàn tất Pha 1/Pha 2; hiện có tại `/account/support` và CRM `/admin/operations/complaints`. Chi tiết ma trận, phạm vi kiểm thử API/Playwright và CI: `reports/customer-complaint-audit.md`. CI run 51919082505 đạt trên Ubuntu Node 22/24/26 (đủ API tests, build, Playwright) và Windows Node 26 (format, typecheck, build).


Tra cứu lịch sử khách theo số điện thoại đã hoàn tất Pha 1/Pha 2; chi tiết nghiệp vụ, ma trận và kiểm thử nằm trong `reports/customer-history-phone-audit.md`. Bổ sung phân trang, đơn liên kết qua customerId, DTO giới hạn và trạng thái UI; CI run 51922175381 đang chờ job Playwright Node 22 kết thúc trước khi merge.


Lịch điều hành theo tháng đã hoàn tất Pha 1/Pha 2, gồm phân quyền quản lý/đội trưởng/nhân viên và mô phỏng trình duyệt. CI run #203 đạt trên Ubuntu Node 22/24/26 và Windows Node 26; chi tiết tại `reports/operations-calendar-audit.md`.


Vòng đời tài khoản trong đội điều hành đã hoàn tất Pha 1/Pha 2; tài khoản/role không thể tạo membership đội hoạt động mất quyền hoặc tài khoản truy cập được. Assignment lịch sử được giữ sau khi điều chuyển/xóa mềm. Ma trận và kết quả CI run #210 (112 API tests, build, Playwright, Node 22/24/26 Linux và Node 26 Windows) tại `reports/account-team-lifecycle-audit.md`. PR #15 đang mở; production chờ merge.
