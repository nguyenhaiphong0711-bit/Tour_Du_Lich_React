# Báo cáo audit nghiệp vụ

## Phạm vi và nguồn

Không tìm thấy `docs/business-rules.md` trong cây làm việc, lịch sử Git hiện có hoặc `main` trên GitHub. Vì vậy chưa thể xác nhận tuân thủ toàn bộ chuẩn nghiệp vụ của chủ dự án. Đối chiếu tạm thời với `AGENTS.md` dòng 11, `docs/banner-home.md`, `docs/blog.md`, các ràng buộc trong model, route và controller. PASS chỉ áp dụng cho các ca đã chạy, không chứng minh mọi biến thể.

Không sửa code nghiệp vụ trong pha này. Bổ sung ca API mã giảm giá không tồn tại, ID sai và ảnh logo không tồn tại trong `backend/tests/api.test.ts`.

## Tổng hợp

| Nghiệp vụ | Trạng thái | Severity |
|---|---|---|
| Tài liệu quy tắc chuẩn | MISSING_TEST | High |
| Đăng nhập, JWT, khóa tài khoản, đổi mật khẩu, OTP | PASS | High |
| Phân quyền quản trị, dữ liệu nhạy cảm | PASS | High |
| Danh mục, cây danh mục, trạng thái hiển thị | PASS | Medium |
| Tour, lọc, lịch, số chỗ, chỉnh sửa đồng thời | PASS | High |
| Tìm kiếm, giỏ hàng, chi tiết tour | PASS | Medium |
| Đặt tour, giá phía server, tranh chỗ, rollback | PASS | Critical |
| Hủy đơn, hết hạn, hoàn chỗ một lần | PASS | Critical |
| Mã giảm giá khi tính tiền, giới hạn | PASS | High |
| Quản trị mã giảm giá, ID không tồn tại | FAIL | Medium |
| Thao tác hàng loạt tour và danh mục | FAIL | Medium |
| VNPay và ZaloPay, chữ ký và callback lặp | PASS | Critical |
| Dashboard, doanh thu và đối soát | PASS | High |
| Banner, liên kết và quyền | PASS | Medium |
| Tin tức, nháp, xuất bản, HTML | PASS | Medium |
| Logo, ảnh lỗi, gỡ ảnh | PASS | Medium |
| Hồ sơ, tài khoản, nhóm quyền | PASS | High |
| Đăng ký nhận tin và liên hệ | PASS | Medium |
| SMTP, Cloudinary, cổng thanh toán thật | MISSING_TEST | High |
| Trình duyệt Next.js, tương tác và hydration | MISSING_TEST | Medium |

## Sai lệch có bằng chứng

### A01 — Đổi trạng thái mã không tồn tại

- Expected theo cách xử lý bản ghi không tồn tại của các CRUD khác là HTTP 404 cho ID hợp lệ nhưng không có bản ghi, HTTP 400 cho ID sai định dạng.
- Actual là HTTP 200 khi không có bản ghi và HTTP 500 khi ID sai.
- `backend/controllers/admin/coupon.controller.ts:71-86` không kiểm tra kết quả updateOne hoặc định dạng ID.
- Test `backend/tests/api.test.ts:237-252` thất bại với actual [200, 500], expected [404, 400]. Lệnh `node --import tsx --test --test-name-pattern='Đổi trạng thái mã giảm giá' backend/tests/api.test.ts`.

### A02 — Thiếu nguồn chuẩn và kiểm thử hệ thống ngoài

- Thiếu `docs/business-rules.md` nên chưa xác nhận được các chính sách chưa thể hiện trong mã.
- Test API dùng MongoDB thử nghiệm. Các callback và lỗi SMTP được mô phỏng, chưa kiểm tra tài khoản nhà cung cấp thật.
- Test trình duyệt không chạy được vì thiếu Chromium Playwright. `/usr/bin/chromium` chỉ là launcher thiếu `/usr/lib/chromium/chromium`. Chưa thể kết luận giao diện hoạt động từ kiểm thử API.

### A03 — Thao tác hàng loạt với ID không tồn tại

Audit bổ sung trước khi sửa hai controller phát hiện API đổi trạng thái tour và danh mục trả HTTP 200 dù không có bản ghi nào được cập nhật. Kỳ vọng HTTP 404 theo cách xử lý CRUD đơn lẻ. `backend/controllers/admin/tour.controller.ts:582-597` và `backend/controllers/admin/category.controller.ts:290-303` bỏ qua kết quả updateMany. Test `Thao tác hàng loạt không báo thành công cho ID không tồn tại` trong `backend/tests/api.test.ts` thất bại, actual [200, 200], expected [404, 404].

## Kết quả trước sửa

- Unit/integration `npm run test --workspace @tour/backend` 53/53 PASS.
- API `npm run test:api --workspace @tour/backend` 13/14 PASS, 1 FAIL tại A01.
- Typecheck backend và frontend PASS.
- `npm run test:frontend --workspace @tour/backend` BLOCKED do thiếu trình duyệt.

## Bằng chứng phạm vi PASS

Các dòng dưới đây là vị trí bắt đầu ca kiểm thử trong `backend/tests/integration.test.js`, trừ khi ghi khác.

| Nhóm | Ca kiểm thử |
|---|---|
| Tài khoản, phân quyền | 412, 455, 479, 513, 1132, 1196, 1382, 1461 |
| Danh mục, tour, tìm kiếm | 588, 601, 651, 772, 859, 974, 1000, 1085, 1151, 1479, 1499 |
| Đặt chỗ, hủy, đồng thời | 149, 160, 194, 210, 222, 247, 701, 753 |
| Thanh toán mô phỏng | 282, 297, 326, 348, 365, 1216, 1395 |
| Coupon, dashboard | 682, 840, 942, 1115 |
| Hồ sơ, liên hệ, đăng ký tin | 877, 1164, 1353, 1420 |
| Banner, tin tức, logo | `backend/tests/api.test.ts:151,181,210,254` |
| TinyMCE và lọc HTML | `backend/tests/editor.test.js`, dòng 5 và 17 |
| Kết nối cơ sở dữ liệu | `backend/tests/database.test.js` |

Các ca này kiểm tra API hoặc logic với dữ liệu thử. Kết quả chưa bao phủ toàn bộ tương tác trình duyệt và dịch vụ bên ngoài.

## Audit bổ sung — vận hành, CRM và khám phá tour

Nguồn đối chiếu `docs/business-rules.md`, route, model và helper liên quan. Phần mở rộng được kiểm tra trên MongoDB replica set tạm. Báo cáo này được ghi trước khi sửa nghiệp vụ.

| Nghiệp vụ | Trạng thái | Severity |
|---|---|---|
| Lịch riêng, trừ và hoàn chỗ | PASS | Cao |
| Thiếu lịch, vượt chỗ | PASS | Cao |
| CRM, lịch hẹn | PASS | Trung bình |
| Danh sách đoàn, giới hạn khách | PASS | Cao |
| Hồ sơ hoàn tiền và chuyển trạng thái | PASS | Cao |
| Tọa độ, báo cáo, chặn chưa đăng nhập | PASS | Cao |
| Khám phá tour công khai cơ bản | PASS | Trung bình |
| TypeScript backend | FAIL | Cao |
| Biên dịch giao diện quản trị | FAIL | Cao |
| Socket thông báo và quyền nhận | MISSING_TEST | Cao |
| Chuyển lịch cũ có đơn trộn nhiều tour | MISSING_TEST | Cao |
| Gửi email thật, đối soát ngân hàng | MISSING_TEST | Cao |

### Chi tiết chưa chuẩn

- Backend: `backend/src/app.ts:79,84` có tham số ngầm định any. Mong đợi typecheck thành công. Thực tế lệnh typecheck báo TS7006 tại bốn vị trí.
- Giao diện: `frontend/src/components/admin-chrome.tsx:95–97,272` đặt sai fragment. Mong đợi JSX hợp lệ. Thực tế typecheck báo TS17008, TS17015, TS1382 và TS1005.
- Kiểm tra mã `backend/routes/admin/departure.route.ts:31–33`: điều kiện hai mảng riêng có thể khớp hai phần tử khác nhau trong đơn. Chuyển lịch cần xét cùng một phần tử. Đơn đã hoàn tất cũng đang chặn chuyển lịch dù không còn giữ chỗ. Chưa có test hồi quy lúc audit.
- `frontend/src/components/operations-panel.tsx:126–128` gửi cả metadata của hồ sơ đã đọc, trong khi Joi từ chối trường lạ. Kỳ vọng sửa được hồ sơ đã tồn tại. Test API hiện chỉ gửi trường hợp lệ, chưa kiểm tra payload từ giao diện.
- `backend/src/app.ts:64–82` giới hạn 12 ID nên danh sách đã lưu dài hơn không hiển thị đủ. Chưa có test danh sách dài.

### Bằng chứng

- `npm run typecheck --workspace @tour/backend` thất bại, TS7006.
- `npm run typecheck --workspace @tour/frontend` thất bại, lỗi JSX.
- `node --import tsx --test backend/tests/operations.test.js`: 7/7 PASS sau khi dùng đúng app API và payload đầy đủ.
- Bộ test cũ chạy trước khi điều chỉnh bộ gá API: 56 PASS, 7 FAIL do bộ gá trỏ vào ứng dụng Pug cũ. Cần chạy lại toàn bộ sau sửa.
- Không gửi email thật hoặc chuyển tiền thật trong môi trường kiểm thử.
