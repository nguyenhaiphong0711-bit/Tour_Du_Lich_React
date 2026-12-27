# So sánh refactor bộ điều khiển cài đặt — 27/12/2026

## Code cũ

Toàn bộ 17 handler cho trang cài đặt website, tài khoản quản trị và nhóm quyền nằm chung trong backend/controllers/admin/setting.controller.ts dài 720 dòng. Route gọi các handler thông qua setting-route.controller.ts.

## Code mới

Đã tách theo ba nhóm trách nhiệm:

| Handler cũ | File mới |
| --- | --- |
| list, websiteInfo, websiteInfoPatch, branding, brandingPatch | backend/controllers/admin/setting.controller.ts |
| accountAdminList, accountAdminCreate, accountAdminCreatePost, accountAdminEdit, accountAdminEditPatch, accountAdminDeletePatch | backend/controllers/admin/setting-account-admin.controller.ts |
| roleList, roleCreate, roleCreatePost, roleEdit, roleEditPatch, roleDeletePatch | backend/controllers/admin/setting-role.controller.ts |

setting-route.controller.ts ghép ba module thành cùng đối tượng controller mà setting.route.ts dùng. URL, middleware, upload và tên handler ở route được giữ nguyên. Nội dung xử lý từng handler được chuyển nguyên vẹn; refactor không đổi nghiệp vụ hay cấu trúc response.

## Kiểm thử hai pha

### Pha 1 — Kiểm thử ánh xạ handler

- Thêm test xác nhận đủ 17 handler được ghép cho route cũ.
- Test mới đạt trong full test suite.

### Pha 2 — Kiểm thử tích hợp, giả lập và build

GitHub Actions workflow [Check FE and API #231](https://github.com/nguyenhaiphong0711-bit/Tour_Du_Lich_React/actions/runs/52051023285) thành công trên Ubuntu Node 22/24/26 và Windows Node 26. Format, typecheck, backend tests, build và frontend Playwright đều đạt.

Test tích hợp hiện có xác minh trang cài đặt website, tài khoản và nhóm quyền render. API test hiện có xác minh cập nhật và gỡ logo trang chủ.

## Git

PR [#20](https://github.com/nguyenhaiphong0711-bit/Tour_Du_Lich_React/pull/20) đã merge vào main bằng commit dbd63c240a5b0c1ade629b762d05350a08d3cdfb.
