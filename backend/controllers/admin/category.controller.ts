export {};
const responseHelper = require("../../helpers/response.helper");
const Category = require("../../models/category.model");
const AccountAdmin = require("../../models/account-admin.model");
const categoryHelper = require("../../helpers/category.helper");
const moment = require('moment');
const slugify = require('slugify');
const operations = require("../../helpers/operations.helper");

module.exports.list = async (req: TourRequest, res: TourResponse) => {
  const find: Record<string, any> = {
    deleted: false
  };

  // Lọc theo Trạng thái
  if(["active", "inactive"].includes(req.query.status)) {
    find.status = req.query.status;
  }
  // Hết Lọc theo Trạng thái

  // Lọc theo Người tạo
  if(/^[a-f0-9]{24}$/i.test(req.query.createdBy || "")) {
    find.createdBy = req.query.createdBy;
  }
  // Hết Lọc theo Người tạo

  // Lọc theo Ngày tạo
  const filterDate: Record<string, any> = {};
  if(moment(req.query.startDate, "YYYY-MM-DD", true)
    .isValid()) {
    const startDate = moment(req.query.startDate)
      .toDate();
    filterDate.$gte = startDate;
    find.createdAt = filterDate;
  }
  if(moment(req.query.endDate, "YYYY-MM-DD", true)
    .isValid()) {
    const endDate = moment(req.query.endDate)
      .endOf("day")
      .toDate();
    filterDate.$lte = endDate;
    find.createdAt = filterDate;
  }
  // Hết Lọc theo Ngày tạo

  // Tìm kiếm
  if(req.query.keyword) {
    const keyword = slugify(req.query.keyword);
    const keywordRegex = new RegExp(require("../../helpers/data.helper")
      .escapeRegex(keyword), "i");
    find.slug = keywordRegex;
  }
  // Hết Tìm kiếm

  // Phân trang
  const pagination = await require("../../helpers/data.helper")
    .pagination(Category, find, req.query);
  const {
    limit: limitItems,
    page,
    skip
  } = pagination;
  // Hết Phân trang

  const categoryList = await Category
    .find(find)
    .sort({
      position: "desc"
    })
    .limit(limitItems)
    .skip(skip)

  const authorIds: any[] = [...new Set(categoryList.flatMap(item => [item.createdBy, item.updatedBy,
      item.deletedBy
    ])
    .filter(id => /^[a-f0-9]{24}$/i.test(id || "")))];
  const authors = new Map<string, { fullName: string }>((await AccountAdmin.find({
        _id: {
          $in: authorIds
        }
      })
      .select("fullName"))
    .map(item => [item.id, item]));
  for(const item of categoryList) {
    if(item.createdBy) {
      const infoAccount = authors.get(item.createdBy)
      if(infoAccount) {
        item.createdByFullName = infoAccount.fullName;
      }
    }

    if(item.updatedBy) {
      const infoAccount = authors.get(item.updatedBy)
      if(infoAccount) {
        item.updatedByFullName = infoAccount.fullName;
      }
    }

    item.createdAtFormat = moment(item.createdAt)
      .format("HH:mm - DD/MM/YYYY");
    item.updatedAtFormat = moment(item.updatedAt)
      .format("HH:mm - DD/MM/YYYY");
  }

  // Danh sách tài khoản admin
  const accountAdminList = await AccountAdmin.find({ deleted: false })
    .select("fullName");
  // Hết Danh sách tài khoản admin

  responseHelper.page(req, res, "admin/pages/category-list", {
    pageTitle: "Quản lý danh mục",
    categoryList: categoryList,
    accountAdminList: accountAdminList,
    listCount: categoryList.length,
    pagination: pagination
  });
}

module.exports.create = async (req: TourRequest, res: TourResponse) => {
  const categoryList = await Category.find({
      deleted: false
    })
    .sort({
      position: -1,
      _id: 1
    });

  const categoryTree = categoryHelper.buildCategoryTree(categoryList, "");

  responseHelper.page(req, res, "admin/pages/category-create", {
    pageTitle: "Tạo danh mục",
    categoryList: categoryTree
  });
}

module.exports.createPost = async (req: TourRequest, res: TourResponse) => {
  if(req.body.position) {
    req.body.position = parseInt(req.body.position);
  } else {
    const totalRecord = await Category.countDocuments({});
    req.body.position = totalRecord + 1;
  }

  req.body.createdBy = req.account.id;
  req.body.updatedBy = req.account.id;
  req.body.avatar = req.file ? req.file.path : "";

  const newRecord = new Category(req.body);
  await newRecord.save();
  await operations.auditChange({
    action: "category.created",
    actor: req.account.id,
    entityType: "category",
    entityId: newRecord.id,
    after: { name: newRecord.name, parent: newRecord.parent, status: newRecord.status, position: newRecord.position }
  });

  res.json({
    code: "success",
    message: "Tạo danh mục thành công!"
  })
}

module.exports.edit = async (req: TourRequest, res: TourResponse) => {
  try {
    const id = req.params.id;

    const categoryDetail = await Category.findOne({
      _id: id,
      deleted: false
    })

    if(!categoryDetail) {
      responseHelper.redirect(req, res, `/${pathAdmin}/category/list`);
      return;
    }

    const categoryList = await Category.find({
        deleted: false
      })
      .sort({
        position: -1,
        _id: 1
      });

    const categoryTree = categoryHelper.buildCategoryTree(categoryList, "");

    responseHelper.page(req, res, "admin/pages/category-edit", {
      pageTitle: "Chỉnh sửa danh mục",
      categoryList: categoryTree,
      categoryDetail: categoryDetail
    });
  } catch (error) {
    responseHelper.redirect(req, res, `/${pathAdmin}/category/list`);
  }
}

module.exports.editPatch = async (req: TourRequest, res: TourResponse) => {
  try {
    const id = req.params.id;

    if(req.body.position) {
      req.body.position = parseInt(req.body.position);
    } else {
      delete req.body.position;
    }

    req.body.updatedBy = req.account.id;
    if(req.file) {
      req.body.avatar = req.file.path;
    } else if(req.body.clearAvatar === "true") {
      req.body.avatar = "";
    } else {
      delete req.body.avatar;
    }
    delete req.body.clearAvatar;

    const before = await Category.findOne({ _id: id, deleted: false })
      .select("name parent status position")
      .lean();
    if(!before) {
      return res.status(404).json({ code: "error", message: "Danh mục không tồn tại hoặc đã xóa." });
    }
    const updated = await Category.findOneAndUpdate({
      _id: id,
      deleted: false
    }, req.body, { new: true }).select("name parent status position").lean();
    if(!updated) {
      return res.status(404)
        .json({
          code: "error",
          message: "Danh mục không tồn tại hoặc đã xóa."
        });
    }
    await operations.auditChange({
      action: "category.updated",
      actor: req.account.id,
      entityType: "category",
      entityId: id,
      before,
      after: updated
    });

    res.json({
      code: "success",
      message: "Cập nhật thành công!"
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}

module.exports.deletePatch = async (req: TourRequest, res: TourResponse) => {
  try {
    const id = req.params.id;

    const before = await Category.findOne({ _id: id, deleted: false })
      .select("name status")
      .lean();
    if(!before) {
      return res.status(404).json({ code: "error", message: "Danh mục không tồn tại hoặc đã xóa." });
    }
    await Category.updateOne({
      _id: id,
      deleted: false
    }, {
      deleted: true,
      deletedAt: Date.now(),
      deletedBy: req.account.id
    });

    await operations.auditChange({
      action: "category.deleted",
      actor: req.account.id,
      entityType: "category",
      entityId: id,
      before,
      after: { deleted: true }
    });
    res.json({
      code: "success",
      message: "Xóa danh mục thành công!"
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}

module.exports.changeMultiPatch = async (req: TourRequest, res: TourResponse) => {
  const { value, ids } = req.body;
  const actions: Record<string, string> = { active: "edit", inactive: "edit", delete: "delete" };
  if(typeof value !== "string" || !Object.hasOwn(actions, value)) {
    return res.status(400).json({
      code: "error",
      message: "Thao tác không hợp lệ."
    });
  }
  if(!req.permissions.includes("category-" + actions[value])) {
    return res.status(403).json({
      code: "error",
      message: "Không có quyền!"
    });
  }
  if(!Array.isArray(ids) || !ids.length || ids.length > 100 ||
    ids.some(id => typeof id !== "string" || !/^[a-f0-9]{24}$/i.test(id))) {
    return res.status(400).json({
      code: "error",
      message: "Chọn từ 1 đến 100 bản ghi hợp lệ."
    });
  }
  try {
    const filter = {
      _id: { $in: ids },
      deleted: value === "undo" || value === "destroy" ? true : { $ne: true }
    };
    const beforeRows = await Category.find(filter).select("_id name status deleted").lean();
    let result;
    if(value === "active" || value === "inactive") {
      result = await Category.updateMany(filter, { status: value });
    } else if(value === "delete") {
      result = await Category.updateMany(filter, {
        deleted: true,
        deletedAt: new Date(),
        deletedBy: req.account.id
      });
    }
    const count = result?.matchedCount ?? result?.deletedCount ?? 0;
    if(!count) {
      return res.status(404).json({
        code: "error",
        message: "Không tìm thấy danh mục phù hợp."
      });
    }
    const action = "category." + value;
    const afterRows = value === "destroy"
      ? []
      : await Category.find({ _id: { $in: beforeRows.map(item => item._id) } })
        .select("_id name status deleted")
        .lean();
    const afterById = new Map<string, any>(afterRows.map(item => [String(item._id), item]));
    for(const item of beforeRows) {
      const after = afterById.get(String(item._id));
      await operations.auditChange({
        action,
        actor: req.account.id,
        entityType: "category",
        entityId: item._id,
        before: { name: item.name, status: item.status, deleted: item.deleted },
        after: after
          ? { name: after.name, status: after.status, deleted: after.deleted }
          : { deleted: true, permanent: true }
      });
    }
    return res.json({
      code: "success",
      message: "Đã thực hiện thao tác.",
      count
    });
  } catch (error) {
    return res.status(500).json({
      code: "error",
      message: "Không thể thực hiện thao tác."
    });
  }
};
