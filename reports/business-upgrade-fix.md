# Kết quả nâng cấp và kiểm thử

| Nhóm | Thay đổi | File chính |
| --- | --- | --- |
| Khiếu nại | Khách gửi, quản trị xử lý theo trạng thái và phiên bản | backend/routes/{client,admin}/complaint.route.ts, frontend/src/components/complaint-center.tsx |
| CRM | Xem đơn theo số điện thoại | backend/routes/admin/operations.route.ts, frontend/src/components/customer-history.tsx |
| Công nợ | Danh sách còn thu, ghi chi đối tác có kiểm tra giới hạn | backend/routes/admin/{business,payable}.route.ts, frontend/src/components/{receivables,partner-payables}.tsx |
| Lịch | Nhóm phân công theo ngày, cảnh báo cùng đối tác | frontend/src/components/operation-calendar.tsx |
| Hợp đồng | Dự thảo, chốt, xuất PDF | backend/routes/admin/contract.route.ts, frontend/src/components/contract-manager.tsx |
| Chăm sóc | Mời đánh giá khi có đồng ý, chống gửi trùng | backend/helpers/operations.helper.ts, frontend/src/components/review-preference.tsx |

Trước nâng cấp chưa có test riêng cho các phần mới. Sau nâng cấp
TypeScript đạt, bộ kiểm thử API và nghiệp vụ 107/107 đạt. Backend và
bundle Vercel biên dịch thành công. Test bổ sung nằm trong
backend/tests/travel.test.js.

Chưa kiểm thử trình duyệt trực tiếp cho giao diện mới, SMTP thật,
chữ ký điện tử hoặc chuyển tiền thật. Hợp đồng chốt là bản lưu nội bộ.
Chưa nâng cấp điều kiện khuyến mãi nâng cao, phân phối chat nhiều
máy chủ hoặc thông báo quản trị có lịch sử. Tối ưu hiệu năng và dọn code
tổng thể được để ở giai đoạn sau.
