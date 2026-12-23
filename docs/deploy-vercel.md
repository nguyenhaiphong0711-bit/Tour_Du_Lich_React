# Triển khai trên Vercel

Dùng hai Vercel Projects cùng một repository GitHub. Kết nối nhánh production `main` cho cả hai để tự triển khai sau mỗi lần push.

## Backend

Import repository, chọn Root Directory `backend`, Framework Preset Express, Node.js 24.x. Giữ build và output mặc định của Express. Nếu Vercel yêu cầu cài dependency, dùng Yarn 1 từ workspace root và giữ file `yarn.lock` ở root. Không đặt lệnh `yarn start` làm build command.

Đặt Environment Variables trong project backend (Production).

```env
NODE_ENV=production
DATABASE=mongodb+srv://USER:PASSWORD@CLUSTER/DB
JWT_SECRET=CHUOI_NGAU_NHIEN_IT_NHAT_32_KY_TU
CRON_SECRET=CHUOI_NGAU_NHIEN_RIENG_IT_NHAT_32_KY_TU
WEBSITE_DOMAIN=https://TEN-FE.vercel.app
FRONTEND_URL=https://TEN-FE.vercel.app
BACKEND_URL=https://TEN-BE.vercel.app
CORS_ORIGINS=https://TEN-FE.vercel.app
TZ=Asia/Ho_Chi_Minh
```

Thêm các biến Gmail, Cloudinary, ZaloPay và VNPay theo `backend/.env.example` nếu dùng. Thay toàn bộ khóa từng bị chia sẻ. Atlas cần cho phép kết nối từ hạ tầng Vercel và dùng replica set để hỗ trợ transaction. Không commit file chứa bí mật.

## Frontend

Import lại repository thành project thứ hai, chọn Root Directory `frontend`, Next.js, Node.js 24.x. Đặt biến Production.

```env
NEXT_PUBLIC_APP_URL=https://TEN-FE.vercel.app
NEXT_PUBLIC_API_URL=/api/v1
API_INTERNAL_URL=https://TEN-BE.vercel.app/api/v1
NEXT_PUBLIC_CHAT_POLLING=true
```

Thay bằng domain thực tế của hai project rồi redeploy cả hai. Frontend chuyển API qua cùng origin để giữ cookie đăng nhập. Không đặt URL localhost trên Vercel.

## Chat và tác vụ nền

Trên Vercel, chat dùng HTTP polling 5 giây và heartbeat 15 giây khi nhân viên mở trang chat. Trạng thái hiện diện lưu ở MongoDB và hết hạn sau 45 giây. Chạy local vẫn dùng Socket.IO như trước. Thông báo vận hành được kiểm tra mỗi 10 giây trên Vercel.

Cron bảo trì chạy mỗi ngày theo cấu hình Hobby. Khi có yêu cầu API, backend cũng kiểm tra công việc đến hạn với khóa MongoDB dùng chung giữa các instance. Khi không có lưu lượng, email và việc giải phóng đơn có thể chậm đến lần cron tiếp theo. Muốn lịch chạy đều mỗi phút, dùng Vercel Pro và đổi lịch trong `backend/vercel.json` thành `* * * * *`, hoặc dùng dịch vụ lập lịch bên ngoài gọi endpoint có Bearer CRON_SECRET.

## Kiểm tra

Mở `https://TEN-BE.vercel.app/health` và `https://TEN-FE.vercel.app`. Kiểm tra đăng nhập admin, đặt tour thử, thanh toán sandbox, chat giữa hai trình duyệt và upload ảnh. Vercel Functions có giới hạn kích thước request/response. Ảnh lớn có thể cần tải trực tiếp lên Cloudinary bằng chữ ký.

Nếu build lỗi, xem Build Logs và xác nhận Root Directory đúng. Nếu API trả 503, kiểm tra DATABASE và JWT_SECRET trong Runtime Logs. Sau khi đổi biến môi trường, tạo deployment mới.
