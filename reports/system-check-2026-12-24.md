# Báo cáo kiểm tra hệ thống — 24/12/2026

## Phạm vi

Kiểm tra theo quy tắc trong `docs/business-rules.md`, test nghiệp vụ/API, kiểm thử trình duyệt, kiểm tra kiểu, build production và log triển khai Vercel hiện tại. Test dùng MongoDB tạm, dữ liệu và thanh toán giả lập. Không tạo giao dịch tiền thật hoặc gửi email thật.

## Kết quả

| Hạng mục | Kết quả | Ghi chú |
| --- | --- | --- |
| Unit và nghiệp vụ backend | PASS — 88/88 | Bao gồm đặt tour, tồn chỗ đồng thời, hủy/đổi lịch, OTP, thanh toán, phân quyền, chat, CRM, hợp đồng, công nợ và đánh giá. |
| API integration | PASS — 20/20 | Kiểm tra xác thực, quyền, CRUD, dữ liệu trả về, kiểm tra đầu vào và proxy/rate limit của Vercel. |
| Kiểm thử trình duyệt | PASS — 20/20 | Trang khách và quản trị, đặt tour, giỏ hàng, đăng nhập, chat, CRUD, báo giá, đánh giá, banner, liên hệ, hydration và mobile. Chạy lại với timeout 150 giây, tiến trình tự thoát mã 0. |
| TypeScript backend | PASS | `tsc` cho business, strict và backend. |
| TypeScript frontend | PASS | `next typegen` và `tsc --noEmit`. |
| Build backend | PASS | Biên dịch và chép runtime hoàn tất. |
| Build frontend | PASS | `next build` tạo đủ route. |
| Vercel production | PASS có giới hạn | Deployment `dpl_EDeh3AxduSyvRsHh1weSWAJ2cJ7a` trạng thái READY. Log lỗi của deployment mới không có trong cửa sổ 15 phút được truy vấn. |

## Lỗi tìm thấy và xử lý

| Vấn đề | Kỳ vọng | Thực tế trước sửa | Xử lý và kết quả |
| --- | --- | --- | --- |
| Proxy/rate limit trên Vercel | Express lấy được IP đã được Vercel chuẩn hóa | Vercel runtime log có cảnh báo `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR` và `ERR_ERL_FORWARDED_HEADER` khi `trust proxy` tắt | Đặt `TRUST_PROXY=1` cho production và redeploy. Code tự bật một hop khi chạy Vercel nếu chưa có cấu hình tường minh. Test gửi cả hai header xác nhận không còn cảnh báo. |
| Test luồng báo giá chọn sai ô `Nội dung` | Chọn textarea của form “Yêu cầu và báo giá” | Trên trang tài khoản có hai textarea cùng nhãn, Playwright dừng do strict mode | Giới hạn locator vào section báo giá và chọn textarea tương ứng. Chạy lại, luồng báo giá qua và ghi nhận “Đã gửi yêu cầu.” |
| Playwright không tìm thấy Chromium | Test trình duyệt khởi chạy được browser | Chromium bundled của Playwright không có trong môi trường | Dùng Chromium tương thích cài trong thư mục tạm; test chạy được. Không thay dependency hay cài đặt của project. |
| `yarn` không có trong môi trường thực thi | Có thể chạy script qua Yarn | Lệnh Yarn không tồn tại | Gọi trực tiếp script Node, `tsc` và `next`. Build và typecheck đều hoàn tất. |
| Giỏ hàng trên Vercel bị từ chối origin | Tên miền production được phép gọi API | API trả 403 cho yêu cầu thêm tour | Thêm origin production vào `CORS_ORIGINS`, redeploy production. Đã thử trên website, tour xuất hiện trong giỏ hàng và form đặt tour hoạt động. |

## Đối chiếu log Vercel

Log lịch sử ghi lỗi khởi động `ERR_REQUIRE_ESM` từ deployment cũ `dpl_AhYRTxMSothXRX7s7osW52Kacemp`, kéo theo phản hồi 503. Lượt kiểm tra tiếp theo phát hiện hai cảnh báo proxy/rate limit trên deployment production. Mình đã đặt `TRUST_PROXY=1` và redeploy thành deployment `dpl_EDeh3AxduSyvRsHh1weSWAJ2cJ7a`, trạng thái READY. Log lỗi của deployment mới trong 15 phút gần nhất không có bản ghi; cảnh báo proxy gần nhất chỉ thuộc deployment cũ. Vercel ghi đè `X-Forwarded-For`, vì vậy một hop là cấu hình phù hợp cho Function này.

## Tồn đọng và giới hạn

- SMTP, Cloudinary, ZaloPay và VNPay chỉ được kiểm tra bằng fixture/giả lập trong môi trường test. Chưa thực hiện giao dịch thật.
- Log Vercel được kiểm tra trong một cửa sổ 15 phút sau deployment; lỗi không phát sinh trong thời gian đó chưa loại trừ lỗi hiếm hoặc cấu hình tích hợp bên thứ ba.
- Workspace có nhiều thay đổi chưa commit từ công việc trước. Lượt kiểm tra này giữ nguyên các thay đổi đó, đồng thời chỉnh mặc định proxy trong `backend/src/app.ts`, bổ sung test proxy trong `backend/tests/api.test.ts`, sửa locator báo giá trong `backend/tests/frontend.test.ts` và cập nhật báo cáo này.
