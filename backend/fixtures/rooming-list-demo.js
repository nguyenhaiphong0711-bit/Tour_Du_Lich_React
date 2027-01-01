const buildRoomingListDemo = () => ({
  order: {
    code: "DEMO-CHIA-PHONG-2027",
    fullName: "Nguyễn Minh Anh",
    phone: "0900000000",
    note: "Dữ liệu minh họa chia phòng theo lịch khởi hành.",
    source: "phone",
    paymentMethod: "money",
    paymentStatus: "paid",
    status: "done",
    subTotal: 24800000,
    total: 24800000,
    paidAmount: 24800000,
    items: [{
      tourId: "demo-tour-ha-long",
      departureId: "demo-departure-ha-long-2027-01-12",
      locationFrom: "demo-city-ha-noi",
      name: "Khám phá Hạ Long · Demo",
      departureDate: "2027-01-12T00:00:00.000Z",
      quantityAdult: 10,
      quantityChildren: 2,
      quantityBaby: 0
    }]
  },
  passengers: [
    { name: "Nguyễn Minh Anh", type: "adult", pickup: "Nhà hát Lớn" },
    { name: "Trần Quốc Bảo", type: "adult", pickup: "Nhà hát Lớn" },
    { name: "Lê Thu Hà", type: "adult", pickup: "Nhà hát Lớn" },
    { name: "Phạm Quốc Việt", type: "adult", pickup: "Nhà hát Lớn" },
    { name: "Vũ Hoàng Nam", type: "adult", pickup: "Nhà hát Lớn" },
    { name: "Đỗ Bảo Ngọc", type: "adult", pickup: "Nhà hát Lớn" },
    { name: "Nguyễn Tuấn Anh", type: "adult", pickup: "Nhà hát Lớn" },
    { name: "Hoàng Mai Chi", type: "adult", pickup: "Nhà hát Lớn" },
    { name: "Bùi Đức Long", type: "adult", pickup: "Nhà hát Lớn" },
    { name: "Trần Ngọc Minh", type: "adult", pickup: "Nhà hát Lớn" },
    { name: "Nguyễn Gia Hân", type: "children", pickup: "Nhà hát Lớn" },
    { name: "Lê Khánh Linh", type: "children", pickup: "Nhà hát Lớn" }
  ],
  hotel: {
    type: "hotel",
    name: "Khách sạn Vịnh Xanh · Demo",
    contactName: "Lễ tân demo",
    phone: "0900000001",
    status: "active",
    isDemo: true
  },
  service: "Phòng nghỉ · Demo",
  rooms: [
    { code: "201", roomType: "twin", capacity: 2, guestIndexes: [0, 1], notes: "Hai giường đơn" },
    { code: "202", roomType: "twin", capacity: 2, guestIndexes: [2, 3], notes: "Hai giường đơn" },
    { code: "203", roomType: "double", capacity: 2, guestIndexes: [4, 5], notes: "Giường đôi" },
    { code: "204", roomType: "twin", capacity: 2, guestIndexes: [6, 7], notes: "Hai giường đơn" },
    { code: "205", roomType: "family", capacity: 4, guestIndexes: [8, 10], notes: "Phòng gia đình" },
    { code: "206", roomType: "family", capacity: 4, guestIndexes: [9, 11], notes: "Phòng gia đình" }
  ]
});

module.exports = { buildRoomingListDemo };
