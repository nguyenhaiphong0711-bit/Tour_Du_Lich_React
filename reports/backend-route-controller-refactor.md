# Rà soát và refactor tầng route/controller backend

Ngày: 27/12/2026

## Pha 1 — Rà soát hiện trạng

Đã kiểm tra toàn bộ 40 file trong `backend/routes/admin` và `backend/routes/client`. Có 19 file chứa callback xử lý request hoặc middleware inline ngay trong khai báo route; tổng cộng 100 callback. Các nhóm tập trung nhiều nhất là kinh doanh, vận hành, lịch đội, đặt tour, tài khoản khách hàng, chat, khiếu nại và thanh toán đối tác.

Cách viết này làm route vừa khai báo URL, vừa kiểm tra dữ liệu, truy vấn model và thực hiện nghiệp vụ. Điều đó không theo cách chị đã tổ chức dự án: route chỉ nối URL/middleware với controller, còn controller xử lý request/response.

## Pha 2 — Refactor

- Chuyển callback xử lý request và middleware inline sang các file controller tương ứng.
- Rút gọn route thành khai báo method, URL, middleware và controller handler.
- Giữ nguyên thứ tự middleware và các bước xác thực/phân quyền/rate limit.
- Không đổi HTTP method hoặc URL của API. Đối chiếu tĩnh trên 19 file cho thấy danh sách method/URL trước và sau refactor trùng nhau.
- Không thay đổi schema dữ liệu hay quy tắc nghiệp vụ trong đợt này.
- Giữ cách dùng `module.exports` và middleware/helper hiện có để khớp cấu trúc backend hiện tại.

Các file route đã refactor: `backend/routes/admin/business.route.ts`, `backend/routes/admin/chat.route.ts`, `backend/routes/admin/complaint.route.ts`, `backend/routes/admin/contract.route.ts`, `backend/routes/admin/departure.route.ts`, `backend/routes/admin/guide.route.ts`, `backend/routes/admin/index.route.ts`, `backend/routes/admin/operations.route.ts`, `backend/routes/admin/payable.route.ts`, `backend/routes/admin/phone-order.route.ts`, `backend/routes/admin/schedule.route.ts`, `backend/routes/admin/setting.route.ts`, `backend/routes/admin/travel.route.ts`, `backend/routes/admin/upload.route.ts`, `backend/routes/client/article.route.ts`, `backend/routes/client/chat.route.ts`, `backend/routes/client/complaint.route.ts`, `backend/routes/client/customer.route.ts`, `backend/routes/client/travel.route.ts`.

## Kiểm thử

Kiểm thử CI sẽ chạy trên PR gồm format, typecheck, API test, build và mô phỏng frontend. Kết quả CI sẽ được bổ sung vào báo cáo trước khi merge.
