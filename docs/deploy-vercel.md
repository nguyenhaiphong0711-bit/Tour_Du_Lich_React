# Triển khai bằng một Vercel Project

Import repository `Tour_Du_Lich_React` một lần. Chọn nhánh `main`, giữ Root Directory ở thư mục gốc `./`. Vercel đọc `vercel.json` và build hai service Next.js và Express trong cùng deployment.

## Environment Variables

Thêm trong Settings → Environment Variables cho môi trường Production.

```env
NODE_ENV=production
DATABASE=mongodb+srv://USER:PASSWORD@CLUSTER/DB
JWT_SECRET=CHUOI_NGAU_NHIEN_IT_NHAT_32_KY_TU
CRON_SECRET=CHUOI_NGAU_NHIEN_RIENG_IT_NHAT_32_KY_TU
WEBSITE_DOMAIN=https://TEN-DU-AN.vercel.app
FRONTEND_URL=https://TEN-DU-AN.vercel.app
BACKEND_URL=https://TEN-DU-AN.vercel.app
CORS_ORIGINS=https://TEN-DU-AN.vercel.app
NEXT_PUBLIC_APP_URL=https://TEN-DU-AN.vercel.app
NEXT_PUBLIC_API_URL=/api/v1
NEXT_PUBLIC_CHAT_POLLING=true
TZ=Asia/Ho_Chi_Minh
```

Thay tên miền bằng domain thật trong Settings → Domains rồi Redeploy. `BACKEND_SERVICE_URL` do Vercel tạo qua service binding, không cần nhập. Có thể thêm cấu hình Gmail, Cloudinary, ZaloPay và VNPay theo `backend/.env.example`. Dùng khóa mới và không commit file chứa bí mật.

Atlas cần cho phép kết nối từ Vercel và dùng replica set cho transaction. Đăng ký URL thanh toán HTTPS theo cấu hình của nhà cung cấp.

## Chat và tác vụ nền

Trên Vercel, chat kiểm tra tin nhắn mỗi 5 giây và lưu trạng thái nhân viên trong MongoDB. Khi chạy local vẫn dùng Socket.IO. Cron chạy hằng ngày trên Hobby. Khi có yêu cầu API, backend cũng kiểm tra tác vụ đến hạn với khóa MongoDB. Khi không có lưu lượng, tác vụ có thể chậm đến lần cron tiếp theo.

Nếu cần chạy đều mỗi phút, dùng Vercel Pro và đổi lịch trong `vercel.json` thành `* * * * *`, hoặc dùng dịch vụ lập lịch gọi endpoint với Bearer CRON_SECRET.

## Kiểm tra

Mở `https://TEN-DU-AN.vercel.app/health` và trang chủ. Kiểm tra đăng nhập, đặt tour, thanh toán sandbox, chat giữa hai trình duyệt và tải ảnh. Vercel Functions có giới hạn kích thước request và response, ảnh lớn có thể cần tải trực tiếp lên Cloudinary bằng chữ ký.

Sau khi kết nối GitHub, mỗi lần push `main` Vercel tự build và deploy cả hai service.
