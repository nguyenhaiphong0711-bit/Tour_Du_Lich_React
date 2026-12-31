# Báo cáo audit nghiệp vụ

## Cập nhật trạng thái các giai đoạn — 31/12/2026

| Hạng mục | Trạng thái hiện tại | Bằng chứng |
|---|---|---|
| Chăm sóc đánh giá tiêu cực sau tour | Đã triển khai và đang chạy production | Các thay đổi review care trên `main`; health production được xác minh HTTP 200 |
| Quản lý khiếu nại | Đã hợp nhất và deploy production | Commit `73af27b`; bốn job CI của PR đều đạt, `/health` và trang chủ production trả HTTP 200 |
| CRM khách hàng 360° | Đã hợp nhất và xác minh production | Commit `93fa7bf`; bốn job CI đạt, `/health` và trang chủ production trả HTTP 200 |
| Phân hạng khách hàng thân thiết | Đã merge và xác minh production | Commit `58b6221`; CI trên main đạt; `/api/v1/customer/reward-policy` trả HTTP 200 với chính sách mặc định |
| Sales Pipeline | Đã merge và xác minh production | PR #31, merge commit `e1183c7`; CI 4/4 job PASS; route production HTTP 200 |
| Danh sách chờ chỗ tour | Đã merge và xác minh production | PR #31, merge commit `e1183c7`; FIFO, giữ chỗ 24 giờ, giải phóng và chuyển lượt; Playwright CI PASS |
| Hiệu quả hướng dẫn viên | Đã merge và xác minh production | PR #31, merge commit `e1183c7`; điểm riêng, KPI theo chuyến/phân công và review sau chuyến |
| Dashboard quản trị tổng hợp | Đã merge và xác minh production | PR #31, merge commit `e1183c7`; KPI, việc cần xử lý, lịch sắp tới, Excel và giới hạn quyền tài chính |
| Kiểm thử tích hợp toàn hệ thống | PASS — backend 153/153, API 25/25, CI 4/4 | GitHub Actions run `52919861817` có Playwright desktop/mobile; live production checks HTTP 200 |
| Đề nghị và duyệt chi công nợ nhà cung cấp | Đã merge và xác minh production | PR #35, commit `6310a9d`; CI 4/4 (run `52966508488`), alias production và `/health` HTTP 200 |
| Đánh giá chất lượng nhà cung cấp | Đã merge và xác minh production | PR #36, commit `fd866cc`; backend 167/167, API 25/25, CI 4/4, Playwright desktop/mobile PASS, production `/health` HTTP 200 |
| Danh sách hành khách theo tour và lịch khởi hành | Đã merge và xác minh production | PR #37, commit `512d4af`; backend 168/168, API 25/25, CI 4/4 gồm Playwright; alias production `/health` và trang chủ HTTP 200 |

Các mục audit bên dưới ghi lại kết quả ở thời điểm cũ. Bảng trạng thái phía trên là mốc cập nhật mới nhất.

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

## Audit mục 4–8 — tài khoản và kinh doanh

Đối chiếu `docs/business-rules.md`, quy ước `AGENTS.md` và các module mới.
Quy tắc điểm, voucher và ghi nhận tài chính được mô tả trong tài liệu nghiệp vụ bổ sung.

| Nghiệp vụ | Trạng thái | Severity |
|---|---|---|
| Xác minh email, xem đơn riêng | PASS | Cao |
| Điểm, voucher cá nhân một lần | PASS | Cao |
| Đối tác, phân công, chi phí | PASS | Cao |
| Doanh thu và lợi nhuận theo kỳ | PASS | Cao |
| Biên dịch backend | FAIL | Cao |
| Sửa dữ liệu từ giao diện | FAIL | Cao |
| Kiểm tra quyền tài chính bằng tài khoản chỉ xem | MISSING_TEST | Cao |
| SMTP thực và kiểm thử tải | MISSING_TEST | Trung bình |

### Chi tiết

- `backend/routes/admin/business.route.ts:216` dùng phép trừ hai Date.
  Mong đợi biên dịch thành công, thực tế TypeScript TS2362 và TS2363.
- `frontend/src/components/business-management.tsx` dùng đối tượng đọc từ
  MongoDB khi sửa, còn trường metadata như `_id`, `createdAt`. API Joi từ chối
  trường lạ. Kiểm tra mã cho thấy payload sửa chứa metadata, cần chọn trường rõ ràng.
- `backend/routes/admin/business.route.ts` trả danh sách thiếu context quyền,
  khiến menu quản trị có thể mất sau tải trang. Cần trả contextDto.
- `backend/models/partner.model.ts` và voucher cần kiểm tra thêm tình huống
  sửa/xóa, quyền hạn và mã trùng tiền tố cá nhân.

### Bằng chứng

- `npm run typecheck --workspace @tour/backend` FAIL, TS2362/TS2363.
- Typecheck frontend PASS.
- `node --import tsx --test backend/tests/business.test.js` PASS 4/4,
  dùng MongoDB replica set tạm và thay SMTP bằng hàm giả lập.

### Kiểm thử hồi quy mở rộng trước lần sửa cuối

Bộ 7 test có 5 PASS, 2 FAIL. `backend/controllers/admin/coupon.controller.ts:25`
chấp nhận mã `LOY-TEST` dù cần dành riêng tiền tố. Bằng chứng
`backend/tests/business.test.js:247` mong HTTP 400, nhận 200.
Tại dòng 234 cùng file, xóa lại bản ghi đã xóa trả 404 đúng quy ước,
bộ test mong 409. Điều chỉnh kỳ vọng test theo trạng thái không còn bản ghi.


## Audit 2 pha — voucher chiến dịch khách tự lưu

### Pha 1 — rà soát và ma trận kiểm thử

Phạm vi: bổ sung voucher chiến dịch có thể lưu vào tài khoản khách, hiển thị ở mục Điểm và voucher, sau đó chọn dùng ở giỏ hàng. Voucher đổi từ điểm hiện tại và mã công khai nhập tay phải tiếp tục hoạt động. Đã xác nhận trước khi sửa: account API đã có voucher đổi điểm; public coupon hiện chỉ được nhập mã, chưa có danh sách/claim.

| ID | Tình huống | Kết quả mong đợi | Loại |
|---|---|---|---|
| CW01 | Khách chưa đăng nhập đọc danh sách hoặc claim | API trả 401; không lộ danh sách tài khoản | Quyền |
| CW02 | Danh sách campaign | Chỉ voucher được bật và còn hạn có thể nhận; trạng thái claim cá nhân đúng | Nghiệp vụ |
| CW03 | Claim một voucher còn lượt | Tạo claim gắn đúng tài khoản, tăng số đã phát một lần | Nghiệp vụ |
| CW04 | Claim lại cùng voucher | Từ chối rõ ràng; không tăng bộ đếm | Biên |
| CW05 | Hai yêu cầu cùng tranh claim cuối | Chỉ một claim thành công; bộ đếm không vượt giới hạn | Đồng thời |
| CW06 | Voucher tắt, hết hạn, không cho claim hoặc hết kho | Claim bị từ chối; dữ liệu không đổi | Dữ liệu lỗi |
| CW07 | Giới hạn claim bằng 0 | Không giới hạn số tài khoản nhận, mỗi tài khoản vẫn claim tối đa một lần | Biên |
| CW08 | Dùng campaign chưa claim tại checkout/API | Bị từ chối dù biết mã | Quyền/nghiệp vụ |
| CW09 | Dùng campaign đã claim | Preview tính giảm giá phía server; đặt đơn giữ lượt theo giới hạn hiện hữu | Luồng chính |
| CW10 | Thanh toán đủ, hủy, hết hạn giữ chỗ | Lượt dùng được xác nhận hoặc hoàn đúng một lần; claim vẫn gắn chủ tài khoản | Hồi quy |
| CW11 | Voucher loyalty và coupon nhập tay cũ | Luồng hiện tại không đổi | Hồi quy |
| CW12 | UI tài khoản và giỏ hàng | Xem, lưu, xem trạng thái và chọn voucher; không thể áp mã không đủ điều kiện | Giao diện/giả lập |

**Kết quả pha 1:** đã rà route, model, helper và giao diện hiện có; ma trận trên là tiêu chí cho pha 2. Chưa sửa code nghiệp vụ và chưa đánh dấu các ca này PASS.


### Pha 2 — sửa, giả lập và xác minh

Đã triển khai API lưu voucher chiến dịch, hạn mức nhận nguyên tử, kiểm tra chủ sở hữu khi xem trước/đặt đơn, giao diện quản trị và luồng khách lưu voucher rồi mở giỏ hàng. Đã chạy lại toàn bộ ma trận trên commit `94f67bd48a35fbfb0731cd07ed4c232745c17d0a`, GitHub Actions run `#139`.

| ID | Kết quả | Bằng chứng |
|---|---|---|
| CW01 | PASS | API tài khoản yêu cầu đăng nhập; thao tác claim được bảo vệ bởi middleware khách hàng |
| CW02 | PASS | Hồ sơ trả danh sách voucher chiến dịch và trạng thái claim của tài khoản |
| CW03 | PASS | Claim thành công, lưu `claimedAt` cho đúng khách |
| CW04 | PASS | Claim trùng trả 400 và bộ đếm chỉ tăng một lần |
| CW05 | PASS | Hai khách tranh lượt nhận cuối: đúng một yêu cầu thành công, `claimedCount` không vượt 1 |
| CW06 | PASS | Voucher tạm dừng, hết hạn hoặc hết lượt bị từ chối |
| CW07 | PASS | Hạn mức nhận 0 cho phép nhiều tài khoản nhận; mỗi tài khoản vẫn chỉ claim một lần |
| CW08 | PASS | Preview và gọi thẳng API đặt đơn với voucher chưa lưu đều bị từ chối |
| CW09 | PASS | Khách đã lưu được preview giảm giá phía server và đơn đặt giữ đúng lượt voucher |
| CW10 | PASS | Bộ test hồi quy coupon xác nhận giữ, hoàn và quyết toán lượt; claim vẫn gắn với tài khoản |
| CW11 | PASS | Coupon nhập tay và voucher loyalty hiện có tiếp tục qua API/integration suite |
| CW12 | PASS | Playwright kiểm tra khách đăng ký bằng OTP giả lập, lưu voucher, mở giỏ và mã được điền sẵn |

**Lệnh xác minh:** `yarn format:tsx:check`, `yarn typecheck`, `yarn test`, `yarn build`, `yarn test:frontend`. Cả bốn job của workflow đều PASS: Node 22/24/26 trên Ubuntu và Node 26 trên Windows. Playwright chạy trên MongoDB replica set tạm; OTP email được giả lập. Không dùng dữ liệu khách hoặc thanh toán production.

**Kết luận:** Pha 1 và Pha 2 hoàn tất; không còn ca CW01–CW12 ở trạng thái thiếu test trong phạm vi audit này.
