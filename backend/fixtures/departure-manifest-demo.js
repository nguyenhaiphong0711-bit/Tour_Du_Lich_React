const buildDepartureManifestDemo = () => ({
  order: {
    code: "DEMO-DOAN-TOUR-2027",
    fullName: "Nguyễn Minh Anh",
    phone: "0900000000",
    note: "Dữ liệu minh họa quản lý đoàn theo từng lịch khởi hành.",
    source: "phone",
    paymentMethod: "money",
    paymentStatus: "paid",
    status: "done",
    subTotal: 6400000,
    total: 6400000,
    paidAmount: 6400000,
    items: [
      {
        tourId: "demo-tour-ha-long",
        departureId: "demo-departure-ha-long-2027-01-12",
        locationFrom: "demo-city-ha-noi",
        name: "Khám phá Hạ Long · Demo",
        departureDate: "2027-01-12T00:00:00.000Z",
        quantityAdult: 2,
        quantityChildren: 1,
        quantityBaby: 0
      },
      {
        tourId: "demo-tour-sa-pa",
        departureId: "demo-departure-sa-pa-2027-02-02",
        locationFrom: "demo-city-ha-noi",
        name: "Sắc xuân Sa Pa · Demo",
        departureDate: "2027-02-02T00:00:00.000Z",
        quantityAdult: 1,
        quantityChildren: 0,
        quantityBaby: 0
      }
    ]
  },
  passengers: [
    { name: "Nguyễn Minh Anh", type: "adult", pickup: "Nhà hát Lớn", tourId: "demo-tour-ha-long", departureId: "demo-departure-ha-long-2027-01-12" },
    { name: "Trần Quốc Bảo", type: "adult", pickup: "Nhà hát Lớn", tourId: "demo-tour-ha-long", departureId: "demo-departure-ha-long-2027-01-12" },
    { name: "Nguyễn Gia Hân", type: "children", pickup: "Nhà hát Lớn", tourId: "demo-tour-ha-long", departureId: "demo-departure-ha-long-2027-01-12" },
    { name: "Lê Thu Hà", type: "adult", pickup: "Công viên Cầu Giấy", tourId: "demo-tour-sa-pa", departureId: "demo-departure-sa-pa-2027-02-02" }
  ]
});

module.exports = { buildDepartureManifestDemo };
