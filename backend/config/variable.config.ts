export {};
module.exports.pathAdmin = "admin";

module.exports.permissionList = [{
    label: "Xem lịch điều hành cá nhân",
    value: "calendar-view"
  }, {
    label: "Quản lý phân công của đội",
    value: "calendar-team-manage"
  }, {
    label: "Hướng dẫn viên và check-in",
    value: "guide-serve"
  }, {
    label: "Quản lý đối tác và tài chính tour",
    value: "business-manage"
  }, {
    label: "Đối soát giao dịch thanh toán",
    value: "finance-reconcile"
  }, {
    label: "Quản lý vận hành và khách hàng",
    value: "operations-manage"
  },
  {
    label: "Quản lý đặt tour qua tổng đài",
    value: "phone-order-manage"
  },
  {
    label: "Tiếp nhận và trả lời chat khách hàng",
    value: "chat-serve"
  },
  {
    label: "Quản lý cài đặt và tài khoản",
    value: "setting-manage"
  },
  {
    label: "Xem đơn hàng",
    value: "order-view"
  },
  {
    label: "Sửa đơn hàng",
    value: "order-edit"
  },
  {
    label: "Xem khách hàng",
    value: "user-view"
  },
  {
    label: "Xem liên hệ",
    value: "contact-view"
  },
  {
    label: "Xóa liên hệ",
    value: "contact-delete"
  },
  {
    label: "Quản lý mã giảm giá",
    value: "coupon-manage"
  },
  {
    label: "Xem trang Tổng quan",
    value: "dashboard-view"
  },
  {
    label: "Xem danh mục",
    value: "category-view"
  },
  {
    label: "Tạo danh mục",
    value: "category-create"
  },
  {
    label: "Sửa danh mục",
    value: "category-edit"
  },
  {
    label: "Xóa danh mục",
    value: "category-delete"
  },
  {
    label: "Thùng rác danh mục",
    value: "category-trash"
  },
  {
    label: "Xem tour",
    value: "tour-view"
  },
  {
    label: "Tạo tour",
    value: "tour-create"
  },
  {
    label: "Sửa tour",
    value: "tour-edit"
  },
  {
    label: "Xóa tour",
    value: "tour-delete"
  },
  {
    label: "Thùng rác tour",
    value: "tour-trash"
  },
];

module.exports.paymentMethodList = [{
    label: "Tiền mặt",
    value: "money"
  },
  {
    label: "Chuyển khoản",
    value: "bank"
  },
  {
    label: "VNPay",
    value: "vnpay"
  },
  {
    label: "ZaloPay",
    value: "zalopay"
  },
]

module.exports.paymentStatusList = [{
    label: "Chưa thanh toán",
    value: "unpaid"
  },
  {
    label: "Đã thanh toán",
    value: "paid"
  },
]

module.exports.statusList = [{
    label: "Khởi tạo",
    value: "initial",
    color: "orange"
  },
  {
    label: "Hoàn thành",
    value: "done",
    color: "green"
  },
  {
    label: "Đã hủy",
    value: "cancel",
    color: "red"
  },
]
