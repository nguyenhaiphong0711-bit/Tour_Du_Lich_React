# Kiểm toán ranh giới route và controller — 27/12/2026

## Pha 1 — Kiểm kê route

Đã đọc toàn bộ 40 file dưới `backend/routes/admin` và `backend/routes/client` trên `main` sau commit `53baa6f`.

| Hạng mục | Kết quả |
| --- | ---: |
| File route được kiểm tra | 40 |
| Lệnh đăng ký route/router (bao gồm `use`) | 247 |
| File route import controller | 39 |
| File chỉ ghép router và middleware | 1 |
| Handler `async` hoặc arrow function viết trực tiếp trong route | 0 |
| Gọi response `res.json/render/status/send` trực tiếp trong route | 0 |
| Truy vấn/lệnh ghi MongoDB trực tiếp trong route | 0 |

File duy nhất không import controller là `backend/routes/client/index.route.ts`; file này chỉ gắn các router con và middleware dùng chung. Các route nghiệp vụ gọi controller đã import. Những middleware như kiểm tra quyền, validate dữ liệu, giới hạn tần suất và upload ảnh tiếp tục nằm trước controller trong chuỗi Express.

## Pha 2 — Xác minh

Không có function nghiệp vụ inline còn lại để chuyển từ 21 file được nêu trong kiểm kê trước. Vì vậy không thay đổi source route/controller chỉ để tạo diff hình thức.

Bộ CI trên commit `53baa6f` đã chạy thành công: format, typecheck, API tests và build trên Ubuntu Node 22/24/26; Playwright thành công trên cả ba runner Ubuntu; Windows Node 26 qua format, typecheck và build. Run: [GitHub Actions #51988863928](https://github.com/nguyenhaiphong0711-bit/Tour_Du_Lich_React/actions/runs/51988863928).

## Kết luận

Việc tách xử lý nghiệp vụ khỏi route đã hoàn tất ở ranh giới route: các route nghiệp vụ ánh xạ sang controller, còn file index chỉ lắp ghép router/middleware. Báo cáo này xác nhận phạm vi route; nó không đánh giá độ dài hoặc cách chia nhỏ từng controller method.

Vercel vẫn báo giới hạn build 24 giờ trên commit triển khai; kiểm toán source không tự tạo deployment mới.
