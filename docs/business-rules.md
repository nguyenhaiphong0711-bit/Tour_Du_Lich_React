
## Chat tư vấn

- Khách gửi tin qua phiên riêng của trình duyệt. Khóa phiên được sinh ngẫu nhiên
  và chỉ lưu mã băm trên máy chủ.
- Khách chỉ đọc và gửi trong phiên của mình. Nhân viên có quyền
  `chat-serve` chỉ xem và trả lời hội thoại được giao. Quản trị có
  `setting-manage` xem được toàn bộ hội thoại.
- Tin nhắn văn bản dài tối đa 2.000 ký tự. Mã tin phía khách ngăn gửi trùng
  khi thử lại cùng yêu cầu.
- Lưu tin vào MongoDB trước khi phát qua Socket.IO. Khi kết nối lại, tải
  lịch sử qua API. Chi tiết cấu hình nằm trong `docs/chat.md`.

- Phân hội thoại đang mở cho nhân viên có quyền chat đang kết nối trang
  quản trị. Khi nhân viên ngắt hết kết nối, chuyển hội thoại mở về hàng
  chờ. Hội thoại đã kết thúc chỉ mở lại khi khách gửi tin mới.
