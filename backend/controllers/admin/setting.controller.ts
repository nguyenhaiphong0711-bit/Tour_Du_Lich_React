export {};
const responseHelper = require("../../helpers/response.helper");
const {
  pagination,
  escapeRegex,
  pick
} = require("../../helpers/data.helper");
const Joi = require("joi");
const SettingWebsiteInfo = require("../../models/setting-website-info.model");
const {
  permissionList
} = require("../../config/variable.config");
const Role = require("../../models/role.model");
const bcrypt = require("bcryptjs");
const AccountAdmin = require("../../models/account-admin.model");
const OperationTeam = require("../../models/operation-team.model");
const Category = require("../../models/category.model");
const categoryHelper = require("../../helpers/category.helper");
const { saveBrandingImage } = require("../../helpers/branding-image.helper");

module.exports.list = async (req: TourRequest, res: TourResponse) => {
  responseHelper.page(req, res, "admin/pages/setting-list", {
    pageTitle: "Cài đặt chung"
  });
}

module.exports.websiteInfo = async (req: TourRequest, res: TourResponse) => {
  const record = await SettingWebsiteInfo.findOne({}) || {};

  // Danh sách danh mục
  const categoryList = await Category.find({});
  const categoryTree = categoryHelper.buildCategoryTree(categoryList, "");
  // Hết Danh sách danh mục

  responseHelper.page(req, res, "admin/pages/setting-website-info", {
    pageTitle: "Thông tin website",
    record: record,
    categoryList: categoryTree
  });
}

module.exports.websiteInfoPatch = async (req: TourRequest, res: TourResponse) => {
  const clearLogo = req.body.clearLogo === "true",
    clearFavicon = req.body.clearFavicon === "true";
  req.body = pick(req.body, ["websiteName", "phone", "email", "address", "categoryIdSection4",
    "bankName", "bankAccountName", "bankAccountNumber"
  ]);
  const validation = Joi.object({
      websiteName: Joi.string()
        .trim()
        .min(2)
        .max(150)
        .required(),
      phone: Joi.string()
        .max(30)
        .allow(""),
      email: Joi.string()
        .email()
        .allow(""),
      address: Joi.string()
        .max(500)
        .allow(""),
      categoryIdSection4: Joi.string()
        .hex()
        .length(24)
        .allow(""),
      bankName: Joi.string()
        .max(100)
        .allow(""),
      bankAccountName: Joi.string()
        .max(100)
        .allow(""),
      bankAccountNumber: Joi.string()
        .pattern(/^[0-9 ]*$/)
        .max(40)
        .allow("")
    })
    .validate(req.body);
  if(validation.error) {
    return res.status(400)
      .json({
        code: "error",
        message: "Thông tin website hoặc tài khoản ngân hàng không hợp lệ."
      });
  }
  if(req.body.categoryIdSection4 && !await Category.exists({
      _id: req.body.categoryIdSection4,
      status: "active",
      deleted: false
    })) {
    return res.json({
      code: "error",
      message: "Danh mục trang chủ không hợp lệ."
    });
  }
  if(req.files && req.files.logo) {
    req.body.logo = req.files.logo[0].path;
  } else if(clearLogo) {
    req.body.logo = "";
  }

  if(req.files && req.files.favicon) {
    req.body.favicon = req.files.favicon[0].path;
  } else if(clearFavicon) {
    req.body.favicon = "";
  }

  const countRecord = await SettingWebsiteInfo.countDocuments({});
  if(countRecord > 0) {
    await SettingWebsiteInfo.updateOne({}, req.body);
  } else {
    const newRecord = new SettingWebsiteInfo(req.body);
    await newRecord.save();
  }

  res.json({
    code: "success",
    message: "Cập nhật thành công!"
  })
}

module.exports.accountAdminList = async (req: TourRequest, res: TourResponse) => {
  const find: Record<string, any> = {
    deleted: false
  };
  if(["initial", "active", "inactive"].includes(req.query.status)) {
    find.status = req.query.status;
  }
  if(req.query.keyword) {
    find.$or = ["fullName", "email"].map(field => ({
      [field]: new RegExp(escapeRegex(String(req.query.keyword)
        .slice(0, 100)), "i")
    }));
  }
  const pageInfo = await pagination(AccountAdmin, find, req.query);
  const accountAdminList = await AccountAdmin.find(find)
    .sort({
      createdAt: -1
    })
    .skip(pageInfo.skip)
    .limit(pageInfo.limit);

  const roles = new Map((await Role.find({
        deleted: false
      })
      .select("name"))
    .map(item => [item.id, item.name]));
  const teamList = await OperationTeam.find({ status: "active" }).select("name leaderAccountId memberAccountIds").lean();
  const teamByAccount = new Map<string, { name: string; position: string }>();
  for(const team of teamList) {
    teamByAccount.set(String(team.leaderAccountId), { name: team.name, position: "Đội trưởng" });
    for(const memberId of team.memberAccountIds || []) {
      teamByAccount.set(String(memberId), { name: team.name, position: "Nhân viên" });
    }
  }
  for(const item of accountAdminList) {
    item.roleName = roles.get(item.role) || "Chưa gán nhóm quyền";
    const team = teamByAccount.get(String(item.id));
    item.teamName = team?.name || "Chưa xếp đội";
    item.teamPosition = team?.position || "—";
  }

  responseHelper.page(req, res, "admin/pages/setting-account-admin-list", {
    pageTitle: "Tài khoản quản trị",
    pagination: pageInfo,
    listCount: accountAdminList.length,
    accountAdminList: accountAdminList
  });
}

module.exports.accountAdminCreate = async (req: TourRequest, res: TourResponse) => {
  const roleList = await Role
    .find({
      deleted: false
    })
    .sort({
      createdAt: "desc"
    })

  responseHelper.page(req, res, "admin/pages/setting-account-admin-create", {
    pageTitle: "Tạo tài khoản quản trị",
    roleList: roleList
  });
}

module.exports.accountAdminCreatePost = async (req: TourRequest, res: TourResponse) => {
  try {
    req.body = pick(req.body, ["fullName", "email", "phone", "role", "positionCompany",
      "status", "password"
    ]);
    await validateAccount(req.body, true);
    const existAccount = await AccountAdmin.findOne({
      email: req.body.email
    })

    if(existAccount) {
      res.json({
        code: "error",
        message: "Email đã tồn tại trong hệ thống!"
      })
      return;
    }

    // Mã hóa mật khẩu
    const salt = await bcrypt.genSalt(10);
    req.body.password = await bcrypt.hash(req.body.password, salt);

    req.body.createdBy = req.account.id;
    req.body.updatedBy = req.account.id;
    if(req.file) {
      req.body.avatar = req.file.path;
    }

    const newRecord = new AccountAdmin(req.body);
    await newRecord.save();

    res.json({
      code: "success",
      message: "Tạo tài khoản thành công!"
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}

module.exports.accountAdminEdit = async (req: TourRequest, res: TourResponse) => {
  try {
    const id = req.params.id;

    const accountDetail = await AccountAdmin.findOne({
      _id: id,
      deleted: false
    })

    if(!accountDetail) {
      responseHelper.redirect(req, res, `/${pathAdmin}/setting/account-admin/list`);
      return;
    }

    const roleList = await Role
      .find({
        deleted: false
      })
      .sort({
        createdAt: "desc"
      })

    responseHelper.page(req, res, "admin/pages/setting-account-admin-edit", {
      pageTitle: "Chỉnh sửa tài khoản quản trị",
      roleList: roleList,
      accountDetail: accountDetail
    });
  } catch (error) {
    responseHelper.redirect(req, res, `/${pathAdmin}/setting/account-admin/list`);
  }
}

module.exports.accountAdminEditPatch = async (req: TourRequest, res: TourResponse) => {
  try {
    const clearAvatar = req.body.clearAvatar === "true";
    req.body = pick(req.body, ["fullName", "email", "phone", "role", "positionCompany",
      "status", "password"
    ]);
    await validateAccount(req.body, false);
    if(req.params.id === req.account.id) {
      const ownRole = req.body.role ? await Role.findById(req.body.role) : null;
      if(req.body.status !== "active" || !ownRole?.permissions.includes("setting-manage")) {
        return res.status(400)
          .json({
            code: "error",
            message: "Không thể tự khóa tài khoản hoặc gỡ quyền quản lý cài đặt."
          });
      }
    }
    const id = req.params.id;

    const accountDetail = await AccountAdmin.findOne({
      _id: id,
      deleted: false
    })

    if(!accountDetail) {
      res.json({
        code: "error",
        message: "Bản ghi không tồn tại!"
      })
      return;
    }

    const activeTeam = await OperationTeam.findOne({
      status: "active",
      $or: [
        { leaderAccountId: id },
        { memberAccountIds: id }
      ]
    }).select("_id leaderAccountId");
    if(activeTeam && accountDetail.status === "active" && req.body.status !== "active") {
      return res.status(409).json({
        code: "error",
        message: "Tài khoản còn thuộc đội đang hoạt động. Hãy chuyển đội trưởng hoặc gỡ nhân viên khỏi đội trước khi tạm dừng tài khoản."
      });
    }
    if(activeTeam && (req.body.role !== accountDetail.role || req.body.status === "active")) {
      const nextRole = req.body.role
        ? await Role.findOne({ _id: req.body.role, deleted: false }).select("permissions")
        : null;
      const permissions = nextRole?.permissions || [];
      const isLeader = String(activeTeam.leaderAccountId) === String(id);
      if(isLeader && !permissions.includes("calendar-team-manage")) {
        return res.status(409).json({
          code: "error",
          message: "Tài khoản đang là đội trưởng của đội hoạt động. Hãy chuyển đội trưởng hoặc gán nhóm quyền có quyền quản lý đội trước."
        });
      }
      if(!isLeader && !permissions.includes("calendar-view")) {
        return res.status(409).json({
          code: "error",
          message: "Tài khoản đang là thành viên của đội hoạt động. Hãy gỡ nhân viên khỏi đội hoặc giữ nhóm quyền có quyền xem lịch trước."
        });
      }
    }

    const existEmail = await AccountAdmin.findOne({
      _id: {
        $ne: id
      }, // ne: not equal
      email: req.body.email
    })

    if(existEmail) {
      res.json({
        code: "error",
        message: "Email đã tồn tại trong hệ thống!"
      })
      return;
    }

    if(req.body.password) {
      const salt = await bcrypt.genSalt(10);
      req.body.password = await bcrypt.hash(req.body.password, salt);
    } else {
      delete req.body.password;
    }

    req.body.updatedBy = req.account.id;
    if(req.file) {
      req.body.avatar = req.file.path;
    } else if(clearAvatar) {
      req.body.avatar = "";
    }

    await AccountAdmin.updateOne({
      _id: id
    }, {
      $set: req.body,
      $inc: {
        tokenVersion: 1
      }
    }, {
      runValidators: true
    });

    res.json({
      code: "success",
      message: "Cập nhật tài khoản thành công!"
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}

module.exports.roleList = async (req: TourRequest, res: TourResponse) => {
  const find: Record<string, any> = {
    deleted: false
  };
  if(req.query.keyword) {
    find.$or = ["name"].map(field => ({
      [field]: new RegExp(escapeRegex(String(req.query.keyword)
        .slice(0, 100)), "i")
    }));
  }
  const pageInfo = await pagination(Role, find, req.query);
  const roleList = await Role.find(find)
    .sort({
      createdAt: -1
    })
    .skip(pageInfo.skip)
    .limit(pageInfo.limit);

  responseHelper.page(req, res, "admin/pages/setting-role-list", {
    pageTitle: "Phân quyền",
    pagination: pageInfo,
    listCount: roleList.length,
    roleList: roleList
  });
}

module.exports.roleCreate = async (req: TourRequest, res: TourResponse) => {
  responseHelper.page(req, res, "admin/pages/setting-role-create", {
    pageTitle: "Tạo nhóm quyền",
    permissionList: permissionList
  });
}

module.exports.roleCreatePost = async (req: TourRequest, res: TourResponse) => {
  try {
    req.body = pick(req.body, ["name", "description", "permissions"]);
    if(!req.body.name || !Array.isArray(req.body.permissions) || req.body.permissions.some(
        value => !permissionList.some(item => item.value === value))) {
      return res.json({
        code: "error",
        message: "Tên hoặc danh sách quyền không hợp lệ."
      });
    }
    req.body.createdBy = req.account.id;
    req.body.updatedBy = req.account.id;

    const newRecord = new Role(req.body);
    await newRecord.save();

    res.json({
      code: "success",
      message: "Tạo nhóm quyền thành công!"
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}

module.exports.roleEdit = async (req: TourRequest, res: TourResponse) => {
  try {
    const id = req.params.id;

    const roleDetail = await Role.findOne({
      _id: id,
      deleted: false
    })

    if(!roleDetail) {
      responseHelper.redirect(req, res, `/${pathAdmin}/setting/role/list`);
      return;
    }

    responseHelper.page(req, res, "admin/pages/setting-role-edit", {
      pageTitle: "Chỉnh sửa nhóm quyền",
      permissionList: permissionList,
      roleDetail: roleDetail
    });
  } catch (error) {
    responseHelper.redirect(req, res, `/${pathAdmin}/setting/role/list`);
  }
}

module.exports.roleEditPatch = async (req: TourRequest, res: TourResponse) => {
  try {
    req.body = pick(req.body, ["name", "description", "permissions"]);
    if(!req.body.name || !Array.isArray(req.body.permissions) || req.body.permissions.some(
        value => !permissionList.some(item => item.value === value))) {
      return res.json({
        code: "error",
        message: "Tên hoặc danh sách quyền không hợp lệ."
      });
    }
    const id = req.params.id;

    const roleDetail = await Role.findOne({
      _id: id,
      deleted: false
    })

    if(!roleDetail) {
      res.json({
        code: "error",
        message: "Bản ghi không tồn tại!"
      })
      return;
    }

    if(req.account.role === id && !req.body.permissions.includes("setting-manage")) {
      return res.status(400)
        .json({
          code: "error",
          message: "Không thể tự gỡ quyền quản lý cài đặt của nhóm đang sử dụng."
        });
    }
    const assignedAccounts = await AccountAdmin.find({
      role: id,
      deleted: false
    }).select("_id");
    const assignedIds = assignedAccounts.map(item => String(item.id));
    if(assignedIds.length) {
      const leaderTeam = await OperationTeam.findOne({
        status: "active",
        leaderAccountId: { $in: assignedIds }
      }).select("name");
      if(leaderTeam && !req.body.permissions.includes("calendar-team-manage")) {
        return res.status(409).json({
          code: "error",
          message: "Nhóm quyền đang được đội trưởng của một đội hoạt động sử dụng. Hãy chuyển đội trưởng hoặc giữ quyền quản lý đội trước."
        });
      }
      const memberTeam = await OperationTeam.findOne({
        status: "active",
        memberAccountIds: { $in: assignedIds }
      }).select("name");
      if(memberTeam && !req.body.permissions.includes("calendar-view")) {
        return res.status(409).json({
          code: "error",
          message: "Nhóm quyền đang được thành viên của một đội hoạt động sử dụng. Hãy gỡ hoặc chuyển nhân viên khỏi đội trước."
        });
      }
    }
    req.body.updatedBy = req.account.id;

    await Role.updateOne({
      _id: id,
      deleted: false
    }, req.body);

    res.json({
      code: "success",
      message: "Cập nhật nhóm quyền thành công!"
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}
async function validateAccount(data, creating) {
  const schema = Joi.object({
    fullName: Joi.string()
      .trim()
      .min(2)
      .max(80)
      .required(),
    email: Joi.string()
      .email()
      .required(),
    phone: Joi.string()
      .allow(""),
    role: Joi.string()
      .allow(""),
    positionCompany: Joi.string()
      .allow(""),
    status: Joi.string()
      .valid("initial", "active", "inactive")
      .required(),
    password: creating ? Joi.string()
      .min(8)
      .max(128)
      .required() : Joi.string()
      .min(8)
      .max(128)
      .allow("")
  });
  const {
    error
  } = schema.validate(data);
  if(error) {
    throw error;
  }
  if(data.role && !await Role.exists({
      _id: data.role,
      deleted: false
    })) {
    throw new Error("Nhóm quyền không tồn tại");
  }
}

module.exports.accountAdminDeletePatch = async (req: TourRequest, res: TourResponse) => {
  if(req.params.id === req.account.id) {
    return res.status(400)
      .json({
        code: "error",
        message: "Không thể tự xóa tài khoản đang đăng nhập."
      });
  }
  const activeTeam = await OperationTeam.findOne({
    status: "active",
    $or: [
      { leaderAccountId: req.params.id },
      { memberAccountIds: req.params.id }
    ]
  }).select("_id");
  if(activeTeam) {
    return res.status(409).json({
      code: "error",
      message: "Tài khoản còn thuộc đội đang hoạt động. Hãy chuyển đội trưởng hoặc gỡ nhân viên khỏi đội trước khi xóa tài khoản."
    });
  }
  const result = await AccountAdmin.updateOne({
    _id: req.params.id,
    deleted: false
  }, {
    $set: {
      deleted: true,
      status: "inactive",
      deletedBy: req.account.id,
      deletedAt: new Date()
    },
    $inc: {
      tokenVersion: 1
    }
  });
  if(!result.matchedCount) {
    return res.status(404)
      .json({
        code: "error",
        message: "Tài khoản không tồn tại hoặc đã xóa."
      });
  }
  res.json({
    code: "success",
    message: "Đã xóa tài khoản quản trị."
  });
};
module.exports.roleDeletePatch = async (req: TourRequest, res: TourResponse) => {
  if(await AccountAdmin.exists({
      role: req.params.id,
      deleted: false
    })) {
    return res.status(400)
      .json({
        code: "error",
        message: "Nhóm quyền đang được sử dụng. Hãy chuyển tài khoản sang nhóm khác trước."
      });
  }
  const result = await Role.updateOne({
    _id: req.params.id,
    deleted: false
  }, {
    deleted: true,
    deletedBy: req.account.id,
    deletedAt: new Date()
  });
  if(!result.matchedCount) {
    return res.status(404)
      .json({
        code: "error",
        message: "Nhóm quyền không tồn tại hoặc đã xóa."
      });
  }
  res.json({
    code: "success",
    message: "Đã xóa nhóm quyền."
  });
};

// Logo trang chủ
module.exports.branding = async (req: TourRequest, res: TourResponse) => {
  const record = await SettingWebsiteInfo.findOne({}) || {};

  responseHelper.page(req, res, "admin/pages/setting-branding", {
    pageTitle: "Logo trang chủ",
    record: record
  });
};

module.exports.brandingPatch = async (req: TourRequest, res: TourResponse) => {
  const { error } = Joi.object({
    clearLogo: Joi.string().valid("true", "false")
  }).validate(req.body);

  if(error) {
    return res.status(400).json({
      code: "error",
      message: "Thông tin logo không hợp lệ."
    });
  }

  const record = await SettingWebsiteInfo.findOne({});
  let logo = record?.logo || "";

  if(req.file) {
    const file = req.file as unknown as { buffer: Buffer; mimetype: string };
    const saved = await saveBrandingImage(file.buffer, file.mimetype);
    if (!saved) {
      return res.status(400).json({ code: "error", message: "Nội dung ảnh logo không hợp lệ." });
    }
    logo = saved;
  } else if(req.body.clearLogo === "true") {
    logo = "";
  } else {
    return res.status(400).json({
      code: "error",
      message: "Vui lòng chọn ảnh logo hoặc chọn gỡ logo hiện tại."
    });
  }

  await SettingWebsiteInfo.findOneAndUpdate({}, {
    $set: {
      logo: logo
    },
    $setOnInsert: {
      websiteName: "Travel Studio"
    }
  }, {
    upsert: true,
    runValidators: true
  });

  res.json({
    code: "success",
    message: logo ? "Đã cập nhật logo trang chủ!" : "Đã gỡ logo trang chủ!",
    logo: logo
  });
};
// Hết Logo trang chủ
