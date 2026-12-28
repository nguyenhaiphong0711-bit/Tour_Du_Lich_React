export interface Field {
  name: string;
  label: string;
  type?:
    | "text"
    | "email"
    | "password"
    | "number"
    | "date"
    | "textarea"
    | "file"
    | "select"
    | "checks";
  required?: boolean;
  options?: { value: string; label: string }[];
  source?: string;
  multiple?: boolean;
  readOnly?: boolean;
}
const status: Field = {
  name: "status",
  label: "Trạng thái",
  type: "select",
  options: [
    { value: "active", label: "Hoạt động" },
    { value: "inactive", label: "Tạm dừng" },
  ],
};
const avatar: Field = { name: "avatar", label: "Ảnh đại diện", type: "file" };
const name: Field = { name: "name", label: "Tên", required: true };
export const menu = [
  { path: "dashboard", label: "Tổng quan", permission: "dashboard-view" },
  { path: "tour/list", label: "Tour", permission: "tour-view" },
  { path: "category/list", label: "Danh mục", permission: "category-view" },
  { path: "order/list", label: "Đơn hàng", permission: "order-view" },
  { path: "user/list", label: "Khách hàng", permission: "user-view" },
  { path: "contact/list", label: "Liên hệ", permission: "contact-view" },
  { path: "coupon/list", label: "Mã giảm giá", permission: "coupon-manage" },
  {
    path: "setting/website-info",
    label: "Thông tin website",
    permission: "setting-manage",
  },
  {
    path: "setting/branding",
    label: "Logo trang chủ",
    permission: "setting-manage",
  },
  {
    path: "setting/account-admin/list",
    label: "Tài khoản quản trị",
    permission: "setting-manage",
  },
  {
    path: "setting/role/list",
    label: "Phân quyền",
    permission: "setting-manage",
  },
  { path: "profile/edit", label: "Thông tin cá nhân", permission: "" },
  { path: "profile/change-password", label: "Đổi mật khẩu", permission: "" },
];
export const fieldsFor = (path: string): Field[] => {
  if (path.startsWith("tour/")) {
    const fields: Field[] = [
      name,
      {
        name: "category",
        label: "Danh mục",
        type: "select",
        source: "categoryList",
        required: true,
      },
      status,
      { name: "position", label: "Thứ tự", type: "number" },
      {
        name: "departureDate",
        label: "Ngày khởi hành",
        type: "date",
        required: true,
      },
      { name: "time", label: "Thời gian" },
      { name: "vehicle", label: "Phương tiện" },
      {
        name: "locations",
        label: "Điểm khởi hành",
        type: "checks",
        source: "cityList",
      },
    ];
    for (const [key, label] of [
      ["Adult", "Người lớn"],
      ["Children", "Trẻ em"],
      ["Baby", "Em bé"],
    ]) {
      fields.push(
        { name: `price${key}`, label: `Giá gốc · ${label}`, type: "number" },
        { name: `priceNew${key}`, label: `Giá bán · ${label}`, type: "number" },
        { name: `stock${key}`, label: `Số chỗ · ${label}`, type: "number" },
      );
    }
    fields.push(
      avatar,
      {
        name: "images",
        label: "Thêm ảnh (tối đa 10)",
        type: "file",
        multiple: true,
      },
      {
        name: "information",
        label: "Giới thiệu tour (hỗ trợ HTML)",
        type: "textarea",
      },
    );
    return fields;
  }
  if (path.startsWith("category/")) {
    return [
      name,
      {
        name: "parent",
        label: "Danh mục cha",
        type: "select",
        source: "categoryList",
      },
      status,
      { name: "position", label: "Thứ tự", type: "number" },
      avatar,
      { name: "description", label: "Mô tả", type: "textarea" },
    ];
  }
  if (path.startsWith("order/") || path.startsWith("phone-order/")) {
    return [
      { name: "fullName", label: "Họ tên", required: true },
      { name: "phone", label: "Điện thoại", required: true },
      { name: "note", label: "Ghi chú", type: "textarea" },
      {
        name: "paymentMethod",
        label: "Phương thức thanh toán",
        type: "select",
        source: "paymentMethodList",
      },
      {
        name: "paymentStatus",
        label: "Thanh toán",
        type: "select",
        source: "paymentStatusList",
      },
      {
        name: "status",
        label: "Trạng thái đơn",
        type: "select",
        source: "statusList",
      },
    ];
  }
  if (path.includes("role/")) {
    return [
      name,
      { name: "description", label: "Mô tả", type: "textarea" },
      {
        name: "permissions",
        label: "Quyền truy cập",
        type: "checks",
        source: "permissionList",
      },
    ];
  }
  if (path === "setting/branding") {
    return [{ name: "logo", label: "Logo trang chủ", type: "file" }];
  }
  if (path === "setting/website-info") {
    return [
      { name: "websiteName", label: "Tên website", required: true },
      { name: "phone", label: "Điện thoại" },
      { name: "email", label: "Email", type: "email" },
      { name: "address", label: "Địa chỉ" },
      {
        name: "categoryIdSection4",
        label: "Danh mục ưu tiên",
        type: "select",
        source: "categoryList",
      },
      { name: "bankName", label: "Ngân hàng" },
      { name: "bankAccountName", label: "Chủ tài khoản" },
      { name: "bankAccountNumber", label: "Số tài khoản" },
      { name: "logo", label: "Logo", type: "file" },
      { name: "favicon", label: "Favicon", type: "file" },
    ];
  }
  if (path === "profile/change-password") {
    return [
      {
        name: "password",
        label: "Mật khẩu mới",
        type: "password",
        required: true,
      },
      {
        name: "confirmPassword",
        label: "Nhập lại mật khẩu mới",
        type: "password",
        required: true,
      },
    ];
  }
  return [
    {
      name: "fullName",
      label: path === "profile/edit" ? "Họ tên" : "Họ và tên",
      required: true,
    },
    { name: "email", label: "Email", type: "email", required: true },
    {
      name: "phone",
      label: path === "profile/edit" ? "Số điện thoại" : "Điện thoại",
    },
    {
      name: "positionCompany",
      label: path === "profile/edit" ? "Chức vụ" : "Chức danh",
      readOnly: path === "profile/edit",
    },
    ...(path === "profile/edit"
      ? [{ name: "roleName", label: "Nhóm quyền", readOnly: true } as Field]
      : []),
    avatar,
    ...(path.startsWith("setting/account-admin")
      ? [
          {
            name: "role",
            label: "Nhóm quyền",
            type: "select",
            source: "roleList",
          } as Field,
          {
            ...status,
            options: [
              { value: "initial", label: "Khởi tạo" },
              ...status.options!,
            ],
          },
          {
            name: "password",
            label: "Mật khẩu (để trống khi giữ nguyên)",
            type: "password",
            required: path.endsWith("create"),
          } as Field,
        ]
      : []),
  ];
};
export const listConfig: Record<
  string,
  {
    key: string;
    columns: [string, string][];
    edit?: string;
    createPermission?: string;
    editPermission?: string;
  }
> = {
  tour: {
    key: "tourList",
    columns: [
      ["name", "Thông tin tour"],
      ["priceNewAdult", "Giá người lớn"],
      ["stock", "Số chỗ còn"],
      ["status", "Trạng thái"],
      ["audit", "Cập nhật"],
    ],
    edit: "tour",
    createPermission: "tour-create",
    editPermission: "tour-edit",
  },
  category: {
    key: "categoryList",
    columns: [
      ["name", "Danh mục"],
      ["position", "Thứ tự"],
      ["status", "Trạng thái"],
      ["createdByFullName", "Người tạo"],
      ["updatedByFullName", "Cập nhật gần nhất"],
    ],
    edit: "category",
    createPermission: "category-create",
    editPermission: "category-edit",
  },
  "phone-order": {
    key: "orderList",
    columns: [
      ["orderIdentity", "Mã đơn / khách hàng"],
      ["orderTours", "Hành trình"],
      ["orderPayment", "Thanh toán"],
      ["status", "Trạng thái"],
      ["orderDate", "Ngày đặt"],
    ],
    edit: "phone-order",
    editPermission: "phone-order-manage",
  },
  order: {
    key: "orderList",
    columns: [
      ["orderIdentity", "Mã đơn / khách hàng"],
      ["orderTours", "Hành trình"],
      ["orderPayment", "Thanh toán"],
      ["status", "Trạng thái"],
      ["orderDate", "Ngày đặt"],
    ],
    edit: "order",
    editPermission: "order-view",
  },
  user: {
    key: "customerList",
    columns: [
      ["fullName", "Khách hàng"],
      ["email", "Email"],
      ["_id", "Điện thoại"],
      ["orderCount", "Số đơn đặt"],
      ["paidTotal", "Giá trị đã thanh toán"],
      ["createdAtFormat", "Ngày đăng ký"],
    ],
  },
  contact: {
    key: "contactList",
    columns: [
      ["email", "Email"],
      ["createdAtFormat", "Ngày tạo"],
    ],
  },
  coupon: {
    key: "couponList",
    columns: [
      ["code", "Mã"],
      ["percent", "Giảm"],
      ["minTotal", "Đơn tối thiểu"],
      ["maxDiscount", "Tối đa"],
      ["usageLimit", "Lượt tổng"],
      ["perCustomerLimit", "Lượt/tài khoản"],
      ["usedCount", "Đã dùng"],
      ["reservedCount", "Đang giữ"],
      ["expiresAt", "Hết hạn"],
      ["status", "Trạng thái"],
    ],
  },
  "setting/account-admin": {
    key: "accountAdminList",
    columns: [
      ["fullName", "Họ tên"],
      ["avatar", "Ảnh đại diện"],
      ["email", "Email"],
      ["phone", "Số điện thoại"],
      ["roleName", "Nhóm quyền"],
      ["positionCompany", "Chức vụ"],
      ["teamName", "Đội"],
      ["teamPosition", "Vai trò trong đội"],
      ["status", "Trạng thái"],
    ],
    edit: "setting/account-admin",
    createPermission: "setting-manage",
    editPermission: "setting-manage",
  },
  "setting/role": {
    key: "roleList",
    columns: [
      ["name", "Tên nhóm quyền"],
      ["description", "Mô tả ngắn"],
      ["assignedAccountCount", "Tài khoản đang gán"],
    ],
    edit: "setting/role",
    createPermission: "setting-manage",
    editPermission: "setting-manage",
  },
};
