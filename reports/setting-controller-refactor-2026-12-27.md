# So sánh refactor bộ điều khiển cài đặt — 27/12/2026

## Code cũ

Toàn bộ 17 handler cho trang cài đặt website, tài khoản quản trị và nhóm quyền nằm chung trong backend/controllers/admin/setting.controller.ts dài 720 dòng. Route gọi các handler thông qua setting-route.controller.ts.

## Code mới

Đã tách theo đúng ba nhóm trách nhiệm:

| Handler cũ | File mới |
| --- | --- |
| list, websiteInfo, websiteInfoPatch, branding, brandingPatch | backend/controllers/admin/setting.controller.ts |
| accountAdminList, accountAdminCreate, accountAdminCreatePost, accountAdminEdit, accountAdminEditPatch, accountAdminDeletePatch | backend/controllers/admin/setting-account-admin.controller.ts |
| roleList, roleCreate, roleCreatePost, roleEdit, roleEditPatch, roleDeletePatch | backend/controllers/admin/setting-role.controller.ts |

setting-route.controller.ts ghép ba module lại thành cùng một đối tượng controller mà setting.route.ts đang dùng. Vì vậy các URL, middleware, upload và tên handler ở route không đổi. Nội dung xử lý từng handler được chuyển nguyên vẹn; refactor này không đổi nghiệp vụ hay cấu trúc response.

## Kiểm thử hai pha

### Pha 1 — Kiểm thử ánh xạ handler

Thêm test xác nhận đủ 17 handler sau khi tách và ghép module.

### Pha 2 — Kiểm thử tích hợp, giả lập và build

Chạy toàn bộ GitHub Actions trên Node 22/24/26 Linux và Node 26 Windows. Test tích hợp hiện có xác minh các trang cài đặt website, tài khoản và nhóm quyền render; API test hiện có xác minh cập nhật/gỡ logo. Ghi kết quả CI sau khi workflow hoàn tất.
