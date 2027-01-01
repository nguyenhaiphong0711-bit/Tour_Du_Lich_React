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
    subTotal: 7600000,
    total: 7600000,
    paidAmount: 7600000,
    items: [{
      tourId: "demo-tour-ha-long",
      departureId: "demo-departure-ha-long-2027-01-12",
      locationFrom: "demo-city-ha-noi",
      name: "Khám phá Hạ Long · Demo",
      departureDate: "2027-01-12T00:00:00.000Z",
      quantityAdult: 2,
      quantityChildren: 1,
      quantityBaby: 0
    }]
  },
  passengers: [
    { name: "Nguyễn Minh Anh", type: "adult", pickup: "Nhà hát Lớn" },
    { name: "Trần Quốc Bảo", type: "adult", pickup: "Nhà hát Lớn" },
    { name: "Nguyễn Gia Hân", type: "children", pickup: "Nhà hát Lớn" }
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
    { code: "202", roomType: "single", capacity: 1, guestIndexes: [2], notes: "Phòng trẻ em cùng gia đình" }
  ]
});

module.exports = { buildRoomingListDemo };
