# Refactor bộ điều khiển và helper — 27/12/2026

## Phạm vi kiểm kê

Đã rà 42 controller và 24 helper TypeScript dưới `backend/controllers` và `backend/helpers` trên commit `e9e318d`.

## Thay đổi

- Gom ba hàm lặp `defineHandler`, `fail` và `ok` vào `backend/helpers/controller.helper.ts`; 18 controller dùng chung helper này.
- Xóa các định nghĩa lặp tại controller, giữ nguyên chữ ký phản hồi và mã trạng thái mặc định.
- Dọn khoảng trắng thừa ở các file bị ảnh hưởng; không thay đổi nghiệp vụ CRUD hay truy vấn dữ liệu.
- Thêm kiểm thử riêng cho handler wrapper, payload lỗi, mã trạng thái tùy chỉnh và payload thành công.

## Kiểm thử

- `node --test backend/tests/controller-helper.test.js`: 4/4 kiểm thử đạt trên Node 24.
- Kiểm thử backend, typecheck và build toàn dự án sẽ được xác nhận qua GitHub Actions của pull request.
