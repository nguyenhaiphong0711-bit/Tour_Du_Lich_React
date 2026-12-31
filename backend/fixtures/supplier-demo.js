const supplierRows = [
  ["Khách sạn Biển Xanh", "hotel", "Lưu trú"],
  ["Khách sạn Sông Hàn", "hotel", "Lưu trú"],
  ["Nhà xe Minh Phương", "vehicle", "Vận chuyển"],
  ["Nhà xe Đường Việt", "vehicle", "Vận chuyển"],
  ["Nhà hàng Bếp Việt", "supplier", "Nhà hàng"],
  ["Nhà hàng Cơm Niêu Phố Hội", "supplier", "Nhà hàng"],
  ["Hướng dẫn viên Hà Giang", "guide", "Hướng dẫn viên"],
  ["Vé tham quan Núi Thần Tài", "supplier", "Vé tham quan"],
  ["Vé tham quan Bà Nà", "supplier", "Vé tham quan"],
  ["Bảo hiểm An Tâm", "supplier", "Bảo hiểm"],
  ["Cano Cù Lao Chàm", "supplier", "Vận chuyển"],
  ["Dịch vụ cắm trại Mộc Châu", "supplier", "Dịch vụ khác"]
];

const servicePairs = [
  [["hotel", "room-night", 1250000], ["hotel", "room-night", 1650000]],
  [["hotel", "room-night", 980000], ["hotel", "room-night", 1380000]],
  [["vehicle", "vehicle-day", 6500000], ["vehicle", "vehicle-day", 7800000]],
  [["vehicle", "vehicle-day", 5200000], ["vehicle", "vehicle-day", 6400000]],
  [["restaurant", "meal", 180000], ["restaurant", "meal", 240000]],
  [["restaurant", "meal", 150000], ["restaurant", "meal", 210000]],
  [["guide", "person", 1800000], ["guide", "person", 2400000]],
  [["ticket", "ticket", 850000], ["ticket", "ticket", 1050000]],
  [["ticket", "ticket", 900000], ["ticket", "ticket", 1200000]],
  [["insurance", "person", 45000], ["insurance", "person", 65000]],
  [["vehicle", "vehicle-day", 2400000], ["vehicle", "vehicle-day", 3200000]],
  [["other", "package", 480000], ["other", "package", 690000]]
];

const buildSupplierDemo = () => {
  const partners = supplierRows.map(([name, type, serviceScope], index) => ({
    type,
    name,
    contactName: `Đầu mối giả lập ${String(index + 1).padStart(2, "0")}`,
    phone: `000000${String(index + 1).padStart(4, "0")}`,
    email: `supplier${String(index + 1).padStart(2, "0")}@example.test`,
    address: `Địa chỉ mẫu ${index + 1}, dữ liệu giả lập`,
    notes: `Nhà cung cấp ${serviceScope.toLowerCase()} dùng cho môi trường demo.`,
    status: "active",
    deleted: false,
    isDemo: true
  }));
  const services = [];
  partners.forEach((partner, index) => {
    servicePairs[index].forEach(([category, unit, unitPrice], season) => {
      services.push({
        partnerIndex: index,
        code: `DEMO-${String(index + 1).padStart(2, "0")}-${season === 0 ? "LOW" : "HIGH"}`,
        name: season === 0 ? "Giá ngày thường" : "Giá mùa cao điểm",
        category,
        unit,
        unitPrice,
        capacity: season === 0 ? 40 : 30,
        validFrom: season === 0 ? new Date("2027-01-01T00:00:00.000Z") : new Date("2027-06-01T00:00:00.000Z"),
        validUntil: season === 0 ? new Date("2027-05-31T23:59:59.999Z") : new Date("2027-12-31T23:59:59.999Z"),
        cancellationPolicy: season === 0 ? "Hủy trước 7 ngày, hoàn 80%." : "Hủy trước 14 ngày, hoàn 70%.",
        notes: "Dữ liệu giả lập, chưa phải báo giá hoặc cam kết của nhà cung cấp thật.",
        status: "active",
        deleted: false,
        isDemo: true
      });
    });
  });
  const contracts = partners.slice(0, 8).map((partner, index) => ({
    partnerIndex: index,
    contractNo: `DEMO-HD-2027-${String(index + 1).padStart(3, "0")}`,
    title: `Hợp đồng dịch vụ giả lập ${index + 1}`,
    signedAt: new Date("2026-12-15T00:00:00.000Z"),
    validFrom: new Date("2027-01-01T00:00:00.000Z"),
    validUntil: index === 7 ? new Date("2027-02-01T23:59:59.999Z") : new Date("2027-12-31T23:59:59.999Z"),
    paymentTerms: "Đặt cọc giả lập 30%, thanh toán phần còn lại sau nghiệm thu.",
    cancellationTerms: "Điều kiện hủy minh họa, cần thay bằng nội dung hợp đồng đã ký.",
    notes: "Dữ liệu demo, không có giá trị pháp lý.",
    status: "active",
    deleted: false,
    isDemo: true
  }));
  return { partners, services, contracts };
};

module.exports = { buildSupplierDemo };
