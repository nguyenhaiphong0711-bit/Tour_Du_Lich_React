
## Chat tư vấn

- Khách gửi tin qua phiên riêng của trình duyệt. Khóa phiên được sinh ngẫu nhiên
  và chỉ lưu mã băm trên máy chủ.
- Khách chỉ đọc và gửi trong phiên của mình. Nhân viên có quyền
  `setting-manage` được xem và trả lời các hội thoại trong hộp thư chung.
- Tin nhắn văn bản dài tối đa 2.000 ký tự. Mã tin phía khách ngăn gửi trùng
  khi thử lại cùng yêu cầu.
- Lưu tin vào MongoDB trước khi phát qua Socket.IO. Khi kết nối lại, tải
  lịch sử qua API. Chi tiết cấu hình nằm trong `docs/chat.md`.
