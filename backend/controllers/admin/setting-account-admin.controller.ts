export {};
const responseHelper = require("../../helpers/response.helper");
const { pagination, escapeRegex, pick } = require("../../helpers/data.helper");
const Joi = require("joi");
const Role = require("../../models/role.model");
const bcrypt = require("bcryptjs");
const AccountAdmin = require("../../models/account-admin.model");
const OperationTeam = require("../../models/operation-team.model");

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
