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
    subTotal: 8800000,
    total: 8800000,
    paidAmount: 8800000,
    items: [{
      tourId: "demo-tour-ha-long",
      departureId: "demo-departure-ha-long-2027-01-12",
      locationFrom: "demo-city-ha-noi",
      name: "Khám phá Hạ Long · Demo",
      departureDate: "2027-01-12T00:00:00.000Z",
      quantityAdult: 3,
      quantityChildren: 1,
      quantityBaby: 0
    }]
  },
  passengers: [
    { name: "Nguyễn Minh Anh", type: "adult", pickup: "Nhà hát Lớn" },
    { name: "Trần Quốc Bảo", type: "adult", pickup: "Nhà hát Lớn" },
    { name: "Lê Thu Hà", type: "adult", pickup: "Nhà hát Lớn" },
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
    { code: "202", roomType: "family", capacity: 4, guestIndexes: [2, 3], notes: "Phòng gia đình" }
  ]
});

module.exports = { buildRoomingListDemo };
