export {};
const responseHelper = require("../../helpers/response.helper");
const { pagination, escapeRegex, pick } = require("../../helpers/data.helper");
const Joi = require("joi");
const { permissionList } = require("../../config/variable.config");
const Role = require("../../models/role.model");
const AccountAdmin = require("../../models/account-admin.model");
const OperationTeam = require("../../models/operation-team.model");
const operations = require("../../helpers/operations.helper");

const validId = (id: string) => /^[a-f0-9]{24}$/i.test(id || "");
const roleSchema = Joi.object({
  name: Joi.string().trim().min(2).max(80).required(),
  description: Joi.string().trim().max(250).allow("").default(""),
  permissions: Joi.array()
    .items(Joi.string().valid(...permissionList.map(item => item.value)))
    .unique()
    .max(permissionList.length)
    .required()
});

const validateRole = (body: Record<string, unknown>) => roleSchema.validate(
  pick(body, ["name", "description", "permissions"]),
  { abortEarly: false }
);
const roleNameKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
const roleAuditSnapshot = (role: Record<string, any>, descriptionChanged = false) => ({
  name: role.name,
  permissions: role.permissions || [],
  hasDescription: Boolean(role.description),
  ...(descriptionChanged ? { descriptionUpdated: true } : {})
});

const roleNameInUse = async (name: string, exceptId = "") => {
  const nameKey = roleNameKey(name);
  const namePattern = "^" + nameKey.split(" ").map(escapeRegex).join("\\s+") + "$";
  const filter: Record<string, unknown> = {
    deleted: false,
    $or: [
      { nameKey },
      { name: new RegExp(namePattern, "i") }
    ]
  };
  if(exceptId) filter._id = { $ne: exceptId };
  return Boolean(await Role.exists(filter));
};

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

  const assignedCounts = await AccountAdmin.aggregate([
    {
      $match: {
        deleted: false,
        role: { $in: roleList.map(item => String(item.id)) }
      }
    },
    { $group: { _id: "$role", count: { $sum: 1 } } }
  ]);
  const countByRole = new Map(assignedCounts.map(item => [String(item._id), item.count]));
  for(const role of roleList) {
    role.assignedAccountCount = countByRole.get(String(role.id)) || 0;
  }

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
    const validation = validateRole(req.body);
    if(validation.error) {
      return res.status(400).json({
        code: "error",
        message: "Tên, mô tả hoặc danh sách quyền không hợp lệ."
      });
    }
    const value = validation.value;
    value.name = value.name.trim().replace(/\s+/g, " ");
    if(await roleNameInUse(value.name)) {
      return res.status(409).json({ code: "error", message: "Tên nhóm quyền đã được sử dụng." });
    }

    const newRecord = new Role({
      ...value,
      nameKey: roleNameKey(value.name),
      createdBy: req.account.id,
      updatedBy: req.account.id
    });
    await newRecord.save();
    await operations.auditChange({
      action: "role.created",
      actor: req.account.id,
      entityType: "role",
      entityId: newRecord.id,
      after: roleAuditSnapshot(newRecord)
    });

    res.json({
      code: "success",
      message: "Tạo nhóm quyền thành công!"
    })
  } catch (error) {
    res.status(error?.code === 11000 ? 409 : 400).json({
      code: "error",
      message: error?.code === 11000 ? "Tên nhóm quyền đã được sử dụng." : "Dữ liệu không hợp lệ!"
    })
  }
}

module.exports.roleEdit = async (req: TourRequest, res: TourResponse) => {
  try {
    const id = req.params.id;
    if(!validId(id)) {
      return res.status(400).json({ code: "error", message: "Mã nhóm quyền không hợp lệ." });
    }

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
    const id = req.params.id;
    if(!validId(id)) {
      return res.status(400).json({ code: "error", message: "Mã nhóm quyền không hợp lệ." });
    }
    const validation = validateRole(req.body);
    if(validation.error) {
      return res.status(400).json({
        code: "error",
        message: "Tên, mô tả hoặc danh sách quyền không hợp lệ."
      });
    }
    const value = validation.value;
    value.name = value.name.trim().replace(/\s+/g, " ");
    if(await roleNameInUse(value.name, id)) {
      return res.status(409).json({ code: "error", message: "Tên nhóm quyền đã được sử dụng." });
    }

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

    if(req.account.role === id && !value.permissions.includes("setting-manage")) {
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
      if(leaderTeam && !value.permissions.includes("calendar-team-manage")) {
        return res.status(409).json({
          code: "error",
          message: "Nhóm quyền đang được đội trưởng của một đội hoạt động sử dụng. Hãy chuyển đội trưởng hoặc giữ quyền quản lý đội trước."
        });
      }
      const memberTeam = await OperationTeam.findOne({
        status: "active",
        memberAccountIds: { $in: assignedIds }
      }).select("name");
      if(memberTeam && !value.permissions.includes("calendar-view")) {
        return res.status(409).json({
          code: "error",
          message: "Nhóm quyền đang được thành viên của một đội hoạt động sử dụng. Hãy gỡ hoặc chuyển nhân viên khỏi đội trước."
        });
      }
    }
    const updated = await Role.findOneAndUpdate({
      _id: id,
      deleted: false
    }, {
      ...value,
      nameKey: roleNameKey(value.name),
      updatedBy: req.account.id
    }, { new: true, runValidators: true });
    if(!updated) {
      return res.status(404).json({ code: "error", message: "Bản ghi không tồn tại!" });
    }
    await operations.auditChange({
      action: "role.updated",
      actor: req.account.id,
      entityType: "role",
      entityId: id,
      before: roleAuditSnapshot(roleDetail),
      after: roleAuditSnapshot(
        updated,
        String(roleDetail.description || "") !== String(updated.description || "")
      )
    });

    res.json({
      code: "success",
      message: "Cập nhật nhóm quyền thành công!"
    })
  } catch (error) {
    res.status(error?.code === 11000 ? 409 : 400).json({
      code: "error",
      message: error?.code === 11000 ? "Tên nhóm quyền đã được sử dụng." : "Dữ liệu không hợp lệ!"
    })
  }
}

module.exports.roleDeletePatch = async (req: TourRequest, res: TourResponse) => {
  if(!validId(req.params.id)) {
    return res.status(400).json({ code: "error", message: "Mã nhóm quyền không hợp lệ." });
  }
  const before = await Role.findOne({ _id: req.params.id, deleted: false })
    .select("name description permissions");
  if(!before) {
    return res.status(404).json({ code: "error", message: "Nhóm quyền không tồn tại hoặc đã xóa." });
  }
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
  await operations.auditChange({
    action: "role.deleted",
    actor: req.account.id,
    entityType: "role",
    entityId: req.params.id,
    before: roleAuditSnapshot(before),
    after: { deleted: true }
  });
  res.json({
    code: "success",
    message: "Đã xóa nhóm quyền."
  });
};

module.exports.createAccountantRole = async (req: TourRequest, res: TourResponse) => {
  const name = "Kế toán";
  const nameKey = roleNameKey(name);
  const existing = await Role.findOne({ nameKey });
  if(existing && !existing.deleted) {
    return res.status(409).json({ code: "error", message: "Nhóm quyền Kế toán đã tồn tại. Hãy kiểm tra và gán nhóm hiện có." });
  }
  try {
    const role = existing || new Role({ name, nameKey });
    role.name = name;
    role.nameKey = nameKey;
    role.description = "Được xem và xử lý đối soát giao dịch thanh toán.";
    role.permissions = ["finance-reconcile"];
    role.deleted = false;
    role.deletedBy = undefined;
    role.deletedAt = undefined;
    role.createdBy = existing?.createdBy || req.account.id;
    role.updatedBy = req.account.id;
    await role.save();
    await operations.auditChange({
      action: existing ? "role.restored" : "role.created",
      actor: req.account.id,
      entityType: "role",
      entityId: role.id,
      after: roleAuditSnapshot(role)
    });
    res.status(existing ? 200 : 201).json({
      code: "success",
      message: existing ? "Đã khôi phục nhóm quyền Kế toán." : "Đã tạo nhóm quyền Kế toán."
    });
  } catch(error) {
    res.status(error?.code === 11000 ? 409 : 400).json({
      code: "error",
      message: error?.code === 11000 ? "Tên nhóm quyền Kế toán đã được sử dụng." : "Chưa tạo được nhóm quyền Kế toán."
    });
  }
};

// Logo trang chủ
