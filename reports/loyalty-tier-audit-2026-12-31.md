# Audit phân hạng khách hàng thân thiết — 31/12/2026

## Pha 1 — hiện trạng và yêu cầu

- Điểm thưởng và voucher đã có trong `backend/helpers/loyalty.helper.ts`; điểm được tính từ đơn đã thanh toán đủ, hoàn thành và trừ khoản hoàn đã ghi nhận.
- Trước thay đổi này, chính sách chưa có cấu hình hạng, hệ số tích điểm, lịch sử lên/xuống hạng hoặc tiến độ hiển thị cho khách.
- Đơn hàng có thể đi đến trạng thái hoàn tất từ cập nhật quản trị hoặc quyết toán callback thanh toán. Vì vậy snapshot điểm phải dùng chung và lặp lại an toàn ở cả hai luồng.
- Chi tiêu xét hạng lấy tiền thực thu của đơn thanh toán đủ, hoàn thành, trừ hoàn tiền trạng thái `completed`. Đơn hủy không được tính.
- Admin cấu hình đủ năm hạng và ngưỡng phải tăng dần; quyền xem/sửa chính sách tiếp tục dùng quyền quản lý nghiệp vụ hiện có.
- Quyền lợi tài chính lưu mặc định ở trạng thái tắt. Hệ thống không thay đổi giá đơn chỉ vì khách lên hạng.

## Ma trận kiểm thử

| ID | Tình huống | Kết quả mong đợi | Loại |
|---|---|---|---|
| LT01 | Chi tiêu ở ngay dưới và đúng từng ngưỡng | Chọn đúng Member, Silver, Gold, Platinum, Diamond | Biên |
| LT02 | Admin gửi thiếu/trùng hạng hoặc ngưỡng không tăng | API từ chối; cấu hình cũ giữ nguyên | Dữ liệu lỗi |
| LT03 | Hạng có quyền lợi tài chính mới | Quyền lợi lưu mặc định tắt | Quyền lợi |
| LT04 | Đơn thanh toán đủ và hoàn thành | Chốt hệ số theo hạng và rate tại thời điểm hoàn tất | Luồng chính |
| LT05 | Gọi snapshot hoàn tất cùng đơn nhiều lần | Một snapshot; điểm không cộng lặp | Chống trùng |
| LT06 | Hủy đơn đã thanh toán hoặc chưa hoàn thành | Không cộng vào chi tiêu xét hạng | Nghiệp vụ |
| LT07 | Hoàn một phần đã hoàn tất | Giảm chi tiêu và điểm theo số tiền hoàn | Nghiệp vụ |
| LT08 | Nhiều lần đồng bộ cùng tài khoản đồng thời | Chỉ ghi một lần chuyển hạng | Đồng thời |
| LT09 | Khách xem hồ sơ và trang điểm thưởng | API/UI trả hạng, hệ số, tiến độ, quyền lợi và lịch sử | Giao diện |
| LT10 | Quyền quản trị thiếu | Không đọc hoặc sửa chính sách | Phân quyền |

## Pha 2 — triển khai và kết quả

- Thêm chính sách mặc định Member 0 đồng x1, Silver 10 triệu x1,2, Gold 30 triệu x1,5, Platinum 70 triệu x2, Diamond 150 triệu x2,5. Admin có thể thay ngưỡng/hệ số nếu vẫn giữ thứ tự tăng dần.
- Gắn snapshot điểm và hệ số vào đơn khi thanh toán đủ và hoàn tất. Cả controller đơn hàng và callback thanh toán gọi cùng helper; gọi lặp không tạo ledger hay snapshot điểm thứ hai.
- Đồng bộ hạng sau khi hoàn tất đơn, hủy đơn và ghi nhận hoàn tiền. Thay đổi hạng dùng `loyaltyTierVersion` để ngăn hai yêu cầu đồng thời ghi lịch sử trùng.
- Thêm lịch sử hạng, số tiền hợp lệ, tiến độ lên hạng, quyền lợi cấu hình và hệ số trên hồ sơ tài khoản khách.
- Bổ sung phần cấu hình năm hạng trong trang quản trị. Quyền lợi tài chính mới bắt đầu ở trạng thái tắt; trang khách chỉ thể hiện trạng thái đã công bố/chưa kích hoạt.
- Cập nhật `docs/business-rules.md` và thêm kiểm thử cho ranh giới ngưỡng, hoàn tiền, đơn hủy, snapshot lặp, đồng bộ song song, quyền cấu hình và hạng trong API hồ sơ.

### Kết quả đã chạy tại workspace

| Kiểm tra | Kết quả |
|---|---|
| Backend | PASS — 147/147 test |
| API | PASS — 25/25 test |
| Kiểm thử trực tiếp hai ca phân hạng sau bổ sung ca đồng thời | PASS — 2/2 test |
| Typecheck backend và frontend | PASS |
| Production build backend và Next.js | PASS |
| `format:tsx:check` | PASS |
| Playwright giao diện cục bộ | BLOCKED — launcher Chromium gọi `/usr/lib/chromium/chromium` nhưng executable không tồn tại |

Playwright test có thêm bước kiểm tra hạng Member và progress bar ở trang tài khoản. Cần CI chạy trên PR để xác nhận bước giao diện này với Chromium của runner. Chưa tạo dữ liệu mô phỏng trên production. Hạng mục chưa được merge/deploy cho đến khi PR CI xanh.
