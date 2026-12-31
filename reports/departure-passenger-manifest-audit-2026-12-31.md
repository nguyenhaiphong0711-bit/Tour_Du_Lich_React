# Audit danh sách hành khách theo tour và lịch khởi hành

Ngày: 31/12/2026

## Pha 1 — Rà soát trước khi code

- Điểm vào hiện có: tab **Danh sách đoàn** trên trang Vận hành và CRM; GET/PUT `/admin/operations/manifest/:id`.
- Mô hình cũ lưu một danh sách hành khách theo `orderId`, chỉ có họ tên, loại khách và điểm đón. Dù đơn hỗ trợ nhiều dòng tour/lịch, hành khách không được gắn với dòng đặt cụ thể.
- Controller cũ chỉ cộng số lượng toàn đơn. Vì vậy một đơn có nhiều lịch có thể bị phân sai đoàn mà API vẫn chấp nhận.
- Quyền route: `operations-manage` hoặc `setting-manage`, kiểm tra bằng middleware hiện có.
- Phạm vi: gắn khách với đúng tour/lịch trong đơn, kiểm tra số lượng riêng từng nhóm, hiển thị/xuất/in danh sách theo nhóm; không thay đổi tồn chỗ hoặc quy trình check-in.

### Ma trận kiểm thử

| Trường hợp | Kết quả mong đợi |
| --- | --- |
| Đơn chỉ có một tour/lịch, client cũ không gửi ID | Tự gắn nhóm duy nhất và lưu |
| Đơn có nhiều nhóm, hành khách thiếu lịch | HTTP 400, không ghi dữ liệu |
| Hành khách gắn tour/lịch không thuộc đơn | HTTP 400, không ghi dữ liệu |
| Một nhóm vượt số đã đặt theo loại khách | HTTP 400, không ghi dữ liệu |
| Nhiều nhóm, số lượng từng nhóm hợp lệ | Lưu đúng cặp tour/lịch và trả hạn mức từng nhóm |
| Tài khoản không có quyền vận hành/cài đặt | Middleware hiện có từ chối |

## Pha 2 — Triển khai

- Mở rộng subdocument hành khách với `tourId` và `departureId`; trường cũ vẫn đọc được.
- Controller nhóm các dòng đặt theo cặp tour/lịch, trả hạn mức theo loại khách và xác thực toàn bộ danh sách trước khi ghi.
- Giao diện thêm bộ chọn tour/lịch khi một đơn có nhiều nhóm, số đã phân so với hạn mức, và bổ sung tour/ngày vào CSV cùng bản in.
- Tạo fixture bốn khách hư cấu thuộc hai tour/lịch và script seed có cờ xác nhận, chặn môi trường production và database có tên/URI mang dấu hiệu production.
- Cập nhật hướng dẫn vận hành và quy tắc nghiệp vụ.

## Kết quả kiểm tra

- Test backend: 168/168 đạt; test API: 25/25 đạt.
- Kiểm thử trọng tâm sau chỉnh sửa tương thích dữ liệu cũ: 2/2 đạt.
- Typecheck backend/frontend: đạt.
- Kiểm tra định dạng toàn bộ TSX: đạt.
- Production build backend/frontend: đạt.
- Seed guard: từ chối URI database có tên `tourdulich_prod` trước khi kết nối.
- Playwright local không chạy được do Chromium không khả dụng trong môi trường; GitHub Actions PR #37 chạy Playwright và đạt 4/4 job trên ma trận Node 22/24/26.
- PR #37 đã merge thành commit `512d4af`. Vercel production deployment `dpl_2Q6rfuHKhQmpE8Vwknuq9gWPUrJP` ở trạng thái READY; alias `tourdulichreact-zeta.vercel.app` được gắn vào deployment. `/health` trả HTTP 200, trang chủ trả HTTP 200; API quản trị không đăng nhập trả HTTP 401 như yêu cầu.
