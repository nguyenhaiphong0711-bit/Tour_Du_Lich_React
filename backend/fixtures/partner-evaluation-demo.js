const buildPartnerEvaluationDemo = () => ({
  partners: [
    { type: "hotel", name: "Khách sạn Mây Trắng · Demo", status: "active", isDemo: true },
    { type: "vehicle", name: "Xe Du lịch An Tâm · Demo", status: "active", isDemo: true },
    { type: "supplier", name: "Nhà hàng Bếp Việt · Demo", status: "active", isDemo: true },
    { type: "hotel", name: "Khách sạn Suối Nguồn · Demo", status: "active", isDemo: true }
  ],
  assignments: [
    { partnerIndex: 0, tourId: "660000000000000000000001", tourName: "Khám phá miền núi phía Bắc · Demo", departureId: "660000000000000000000011", service: "Lưu trú hai đêm", serviceDate: "2026-10-12T00:00:00.000Z" },
    { partnerIndex: 0, tourId: "660000000000000000000002", tourName: "Hành trình biển đảo · Demo", departureId: "660000000000000000000012", service: "Lưu trú một đêm", serviceDate: "2026-10-20T00:00:00.000Z" },
    { partnerIndex: 1, tourId: "660000000000000000000001", tourName: "Khám phá miền núi phía Bắc · Demo", departureId: "660000000000000000000013", service: "Xe 29 chỗ", serviceDate: "2026-10-12T00:00:00.000Z" },
    { partnerIndex: 1, tourId: "660000000000000000000003", tourName: "Cuối tuần vùng cao · Demo", departureId: "660000000000000000000014", service: "Xe 16 chỗ", serviceDate: "2026-11-02T00:00:00.000Z" },
    { partnerIndex: 2, tourId: "660000000000000000000002", tourName: "Hành trình biển đảo · Demo", departureId: "660000000000000000000015", service: "Suất ăn đoàn", serviceDate: "2026-10-20T00:00:00.000Z" },
    { partnerIndex: 2, tourId: "660000000000000000000004", tourName: "Khám phá di sản · Demo", departureId: "660000000000000000000016", service: "Tiệc tối đoàn", serviceDate: "2026-11-08T00:00:00.000Z" },
    { partnerIndex: 3, tourId: "660000000000000000000004", tourName: "Khám phá di sản · Demo", departureId: "660000000000000000000017", service: "Lưu trú hai đêm", serviceDate: "2026-11-08T00:00:00.000Z" },
    { partnerIndex: 3, tourId: "660000000000000000000005", tourName: "Hành trình mùa đông · Demo", departureId: "660000000000000000000018", service: "Phòng nghỉ đoàn", serviceDate: "2026-11-18T00:00:00.000Z" }
  ],
  evaluations: [
    { quality: 5, timeliness: 5, cooperation: 5, value: 4, note: "Phòng sạch, đúng cấu hình đã chốt; nhân viên tiếp nhận thay đổi nhanh." },
    { quality: 4, timeliness: 4, cooperation: 5, value: 4, note: "Dịch vụ ổn định, cần xác nhận danh sách phòng sớm hơn." },
    { quality: 4, timeliness: 5, cooperation: 4, value: 4, note: "Xe đúng giờ, điều hòa hoạt động tốt và lái xe phối hợp rõ ràng." },
    { quality: 3, timeliness: 4, cooperation: 3, value: 4, note: "Xe sạch nhưng cần cải thiện cập nhật điểm đón khi lịch trình thay đổi." },
    { quality: 5, timeliness: 4, cooperation: 5, value: 5, note: "Suất ăn đủ số lượng, giao đúng khung giờ và xử lý tốt suất ăn đặc biệt." },
    { quality: 4, timeliness: 4, cooperation: 4, value: 3, note: "Món ăn đạt yêu cầu; cần thống nhất cách đóng gói trước ngày khởi hành." },
    { quality: 4, timeliness: 5, cooperation: 4, value: 4, note: "Phòng đáp ứng yêu cầu đoàn, bàn giao đúng giờ." },
    { quality: 2, timeliness: 3, cooperation: 3, value: 3, note: "Một số phòng chưa đúng loại đã chốt; đã ghi nhận để làm việc lại với đối tác." }
  ]
});

module.exports = { buildPartnerEvaluationDemo };
