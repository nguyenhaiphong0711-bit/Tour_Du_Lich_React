# Audit hai pha: kiểm thử sâu quyết toán chuyến

## Pha 1 — phát hiện và ma trận

### Hiện trạng

Nghiệp vụ quyết toán đã được triển khai và production đã sẵn sàng. Audit trước ghi rõ hai lỗ hổng: chưa có fixture cho một đơn có nhiều lịch và giảm giá cấp đơn; chưa kiểm tra hai yêu cầu đồng thời xác nhận cùng một chuyến. Đây là các trường hợp ảnh hưởng trực tiếp tới phân bổ tiền và tính duy nhất của snapshot.

### Ma trận

| ID | Trường hợp | Kết quả mong đợi |
|---|---|---|
| SC01 | Một đơn có hai lịch, coupon giảm 10% và một khoản hoàn đã hoàn tất | Mỗi lịch nhận đúng doanh thu gộp, giảm giá và hoàn tiền theo tỷ trọng giá dòng trên subtotal |
| SC02 | Hai kế toán xác nhận đồng thời cùng chuyến | Một request thành công; request còn lại nhận conflict; chỉ có một snapshot và một audit |
| SC03 | Hai lịch cùng đơn được quyết toán riêng | Tổng doanh thu ròng hai lịch bằng tổng tiền đơn trừ hoàn tiền, không nhân đôi giảm giá hoặc refund |

**Kết quả pha 1:** code đã được rà soát; chưa thay đổi nghiệp vụ.

## Pha 2 — triển khai kiểm thử

Đã thêm test tích hợp dùng MongoDB replica set tạm, coupon và hai lịch khởi hành. Kiểm tra phân bổ định lượng từng chuyến, xác nhận song song, snapshot và audit.

### Kết quả ma trận

| ID | Kết quả | Bằng chứng |
|---|---|---|
| SC01 | PASS | 1.500.000đ và 500.000đ gross nhận giảm giá tương ứng 150.000đ/50.000đ; refund 100.000đ phân bổ 75.000đ/25.000đ; doanh thu ròng hai lịch cộng bằng tổng đơn trừ refund |
| SC02 | PASS | Hai yêu cầu xác nhận chạy song song cho đúng một phản hồi 200 và một 409; chỉ một snapshot và một bản ghi audit được tạo |
| SC03 | PASS | Hai bản xem trước không nhân đôi khoản giảm giá và refund cấp đơn |

**Kiểm tra cục bộ:** `yarn test` qua 135 test backend và 20 test API; `yarn typecheck`, `yarn format:tsx:check` và `git diff --check` đều qua. Production build, CI và deploy sẽ chạy theo quy trình dự án.
