# Chuyển đổi Next.js và Express API

## Cấu trúc đang chạy

- `frontend/`: Next.js App Router, React, TypeScript strict.
- `backend/src/`: ứng dụng API và khởi động Express viết TypeScript strict.
- `backend/controllers`, `models`, `helpers`, `routes`, `validates`, `middlewares`: module nghiệp vụ đã chuyển sang `.ts`, giữ CommonJS và thuật toán gốc. Handler HTTP có kiểu request/response dùng chung. `tsconfig.business.json` chưa bật strict để phù hợp các truy vấn Mongoose động; các object truy vấn còn dùng kiểu rộng. Không dùng `@ts-nocheck`.
- `backend/app.ts`, `index.ts`, `views`, `public`: bản tương thích phục vụ bộ kiểm thử hồi quy gốc. `yarn dev` và `yarn start` của backend mới không dùng view engine Pug.

## Chạy local

Dùng Node theo `.node-version`, Yarn 1.22.22. Tại thư mục gốc:

```bash
yarn install --frozen-lockfile
```

Sao chép `backend/.env.example` thành `backend/.env` và `frontend/.env.example` thành `frontend/.env.local`. Trên Windows CMD:

```bat
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env.local
```

Điền DATABASE (MongoDB replica set/Atlas), JWT_SECRET ít nhất 32 ký tự và các dịch vụ cần dùng. Không lấy dữ liệu thật cho kiểm thử tự động.

```bash
yarn dev
```

- FE: http://localhost:3000
- BE health: http://localhost:5000/health
- API: http://localhost:5000/api/v1

FE gọi `/api/v1` cùng origin; Next chuyển tiếp đến backend qua `API_INTERNAL_URL`. Cookie HttpOnly đi cùng yêu cầu. Dùng `localhost` đồng nhất khi phát triển. Có thể gọi backend trực tiếp nếu cấu hình CORS và cookie phù hợp; mặc định production nên giữ proxy cùng origin.

## Kiểm tra và triển khai

```bash
yarn typecheck
yarn test
yarn build
```

Backend: build `yarn workspace @tour/backend build`; start `yarn workspace @tour/backend start`.
Frontend: build `yarn workspace @tour/frontend build`; start `yarn workspace @tour/frontend start`.

Backend dùng `FRONTEND_URL`, `BACKEND_URL`, `CORS_ORIGINS`; `WEBSITE_DOMAIN` giữ giá trị URL frontend cho tương thích liên kết đơn hàng. Đặt biến riêng ở mỗi dịch vụ. `NEXT_PUBLIC_*` là công khai; tuyệt đối không đặt khóa dịch vụ ở FE. Khi đổi API_INTERNAL_URL dùng cho rewrites phải build lại FE.

Callback production:

- VNPay IPN: `BACKEND_URL/api/v1/order/payment-vnpay-ipn`.
- VNPay return: `BACKEND_URL/api/v1/order/payment-vnpay-result`.
- ZaloPay callback: `BACKEND_URL/api/v1/order/payment-zalopay-result`.
- Trang người dùng: `FRONTEND_URL/order/success`.

Trước khi nhận tiền thực phải thử sandbox với tài khoản merchant. Chỉ cập nhật giao dịch từ kết quả đã kiểm tra chữ ký như backend gốc.

## Hợp đồng API trong bước chuyển đổi

Các endpoint cũ giữ đường dẫn phía sau `/api/v1`, ví dụ `GET /api/v1/tour/detail/:slug`, `POST /api/v1/order/create`, `GET /api/v1/admin/tour/list`. Không đổi đồng thời tên route và thuật toán đặt chỗ.

Controller chủ động gọi response.helper để trả `{code, data}` hoặc `{code, redirect}` cho API. API không thay thế res.render/res.redirect và không trả tên template Pug. Helper chỉ gọi Pug khi chạy app tương thích phục vụ kiểm thử hồi quy. Riêng VNPay browser return dùng redirect HTTP về frontend. Không đổi giao thức phản hồi IPN/callback của cổng thanh toán.

Dữ liệu Mongoose được chuyển sang JSON, giữ thuộc tính đã tính và loại password, otp, token, resetToken, tokenVersion. Xác thực và phân quyền vẫn kiểm tra tại BE; ẩn menu FE không thay thế kiểm tra quyền.

## Công việc tiếp theo để hoàn tất chuyển đổi toàn bộ

1. Tiếp tục siết kiểu dữ liệu các model và truy vấn động; các helper dữ liệu, DTO và phản hồi đã có lượt kiểm tra strict riêng.
2. Kiểm thử bổ sung các màn quản trị ít dùng, các trường hợp dữ liệu cũ và dịch vụ ngoài.
3. Sau khi có kiểm thử parity đầy đủ mới gỡ app/views/public cũ và dependency Pug.

Repo nguồn Tour_Du_Lich không được thay đổi. Đây là giai đoạn triển khai nền tảng và các luồng chính trong repo Tour_Du_Lich_React, chưa phải hoàn tất toàn bộ giao diện Pug sang React.

## Biểu mẫu ảnh và nội dung

- Giới thiệu tour, mô tả danh mục và nội dung từng ngày dùng Tiptap: đậm/nghiêng, tiêu đề, danh sách, liên kết, ảnh theo URL, bảng, hoàn tác và chế độ HTML.
- Bộ sưu tập nhận nhiều tệp, có preview, kéo thả sắp xếp, nút Trước/Sau và bỏ ảnh. Giới hạn 10 ảnh; mỗi ảnh JPG/PNG/WebP/GIF tối đa 5 MB.
- Khi sửa tour, ảnh cũ được gửi bằng URL đã thuộc tour; ảnh mới được gửi dưới dạng multipart và tham chiếu bằng chỉ số theo đúng imageOrder. Không gửi các URL tùy ý thay ảnh cũ.
- Lịch trình có thể kéo bằng tay cầm hoặc đổi thứ tự bằng nút Lên/Xuống; ID giao diện không được gửi vào dữ liệu nghiệp vụ.
- Dữ liệu HTML vẫn được làm sạch ở backend. Backend giữ kiểm tra updatedAt để biểu mẫu cũ không ghi đè số chỗ vừa có khách đặt.
- Thông báo lưu thành công được giữ khi tải lại biểu mẫu; lỗi hết phiên được nhận diện bằng HTTP 401.
