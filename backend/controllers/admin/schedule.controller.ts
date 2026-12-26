export {};

const Joi = require("joi");
const mongoose = require("mongoose");
const Assignment = require("../../models/partner-assignment.model");
const Partner = require("../../models/partner.model");
const Tour = require("../../models/tour.model");
const Departure = require("../../models/departure.model");
const Account = require("../../models/account-admin.model");
const Team = require("../../models/operation-team.model");
const Notification = require("../../models/operation-notification.model");
const { contextDto } = require("../../src/helpers/dto");
const operations = require("../../helpers/operations.helper");

const manager = req => req.permissions.includes("business-manage") ||
  req.permissions.includes("setting-manage");
const leader = req => req.permissions.includes("calendar-team-manage");
const member = req => req.permissions.includes("calendar-view");
const validId = value => typeof value === "string" && mongoose.isValidObjectId(value);
const fail = (res, message, status = 400) => res.status(status).json({ code: "error", message });
const ok = (res, data = {}) => res.json({ code: "success", data });



const teamForAccount = accountId => Team.findOne({
  status: "active",
  $or: [{ leaderAccountId: accountId }, { memberAccountIds: accountId }]
});
const teamForLeader = accountId => Team.findOne({ status: "active", leaderAccountId: accountId });
const partnerIdsForAccounts = async accountIds => {
  if(!accountIds.length) return [];
  return (await Partner.find({ accountId: { $in: accountIds }, status: "active", deleted: false }).select("_id"))
    .map(item => String(item.id));
};
const accountSummary = account => ({
  id: String(account.id),
  fullName: account.fullName || "",
  email: account.email || "",
  positionCompany: account.positionCompany || ""
});
const teamDto = async team => {
  const ids = [...new Set([team.leaderAccountId, ...(team.memberAccountIds || [])])];
  const accounts = await Account.find({ _id: { $in: ids }, deleted: false })
    .select("fullName email positionCompany status").lean();
  const byId = new Map(accounts.map(account => [String(account._id), {
    id: String(account._id),
    fullName: account.fullName || "",
    email: account.email || "",
    positionCompany: account.positionCompany || "",
    status: account.status || ""
  }]));
  return {
    id: String(team.id),
    name: team.name,
    status: team.status,
    leader: byId.get(String(team.leaderAccountId)) || null,
    members: (team.memberAccountIds || []).map(id => byId.get(String(id))).filter(Boolean)
  };
};







const teamSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  leaderAccountId: Joi.string().hex().length(24).required(),
  memberAccountIds: Joi.array().items(Joi.string().hex().length(24)).unique().max(100).required(),
  status: Joi.string().valid("active", "inactive").required()
});
const validateTeam = async (body, currentId = "") => {
  const { error, value } = teamSchema.validate(body);
  if(error) throw new Error("Thông tin đội hoặc thành viên không hợp lệ.");
  if(value.memberAccountIds.includes(value.leaderAccountId)) {
    throw new Error("Thông tin đội hoặc thành viên không hợp lệ.");
  }
  const ids = [value.leaderAccountId, ...value.memberAccountIds];
  const accounts = await Account.find({ _id: { $in: ids }, status: "active", deleted: false }).select("_id");
  if(accounts.length !== ids.length) throw new Error("Đội trưởng và thành viên phải là tài khoản nhân viên đang hoạt động.");
  const conflict = await Team.exists({
    _id: { $ne: currentId || new mongoose.Types.ObjectId("000000000000000000000000") },
    status: "active",
    $or: [{ leaderAccountId: { $in: ids } }, { memberAccountIds: { $in: ids } }]
  });
  if(conflict && value.status === "active") throw new Error("Một nhân viên chỉ được thuộc một đội đang hoạt động.");
  return value;
};





const assignmentSchema = Joi.object({
  tourId: Joi.string().hex().length(24).required(),
  departureId: Joi.string().hex().length(24).allow("").default(""),
  accountId: Joi.string().hex().length(24).allow("").default(""),
  partnerId: Joi.string().hex().length(24).allow("").default(""),
  service: Joi.string().trim().min(2).max(150).required(),
  serviceDate: Joi.date().iso().required(),
  status: Joi.string().valid("pending", "confirmed", "accepted", "in_progress", "completed", "declined", "cancelled").required(),
  notes: Joi.string().max(2000).allow("").default("")
});
const validateAssignment = async (req, currentId = "") => {
  const { error, value } = assignmentSchema.validate(req.body);
  if(error) throw new Error("Chọn đúng một nhân viên hoặc đối tác cho phân công.");
  if(Boolean(value.accountId) === Boolean(value.partnerId)) {
    throw new Error("Chọn đúng một nhân viên hoặc đối tác cho phân công.");
  }
  if(!await Tour.exists({ _id: value.tourId, deleted: false })) {
    throw new Error("Tour không còn hoạt động.");
  }
  if(value.departureId && !await Departure.exists({ _id: value.departureId, tourId: value.tourId })) {
    throw new Error("Lịch khởi hành không thuộc tour.");
  }
  let assigneeAccountId = value.accountId;
  if(value.accountId) {
    if(!await Account.exists({ _id: value.accountId, status: "active", deleted: false })) {
      throw new Error("Tài khoản nhân viên không còn hoạt động.");
    }
  } else {
    const partner = await Partner.findOne({ _id: value.partnerId, status: "active", deleted: false });
    if(!partner) throw new Error("Đối tác không còn hoạt động.");
    assigneeAccountId = partner.accountId || "";
  }
  if(!manager(req)) {
    const team = await teamForLeader(req.account.id);
    if(!team) {
      const error = Object.assign(new Error("Tài khoản chưa được gán làm đội trưởng."), { status: 403 });
      throw error;
    }
    const allowedAccountIds = [team.leaderAccountId, ...(team.memberAccountIds || [])];
    if(!assigneeAccountId || !allowedAccountIds.includes(assigneeAccountId)) {
      const error = Object.assign(new Error("Đội trưởng chỉ được phân công nhân viên thuộc đội mình."), { status: 403 });
      throw error;
    }
    if(currentId) {
      const existing = await Assignment.findOne({ _id: currentId, deleted: false });
      let existingAccountId = existing?.accountId || "";
      if(existing && !existingAccountId) {
        const existingPartner = await Partner.findById(existing.partnerId).select("accountId");
        existingAccountId = existingPartner?.accountId || "";
      }
      if(!existing || !existingAccountId || !allowedAccountIds.includes(existingAccountId)) {
        const error = Object.assign(new Error("Phân công không thuộc đội của bạn."), { status: 403 });
        throw error;
      }
    }
  }
  if(
    assigneeAccountId &&
    !["cancelled", "declined", "completed"].includes(value.status)
  ) {
    const date = new Date(value.serviceDate);
    const from = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
    );
    const to = new Date(from.getTime() + 24 * 60 * 60 * 1000);
    const linkedPartnerIds = await Partner.find({
      accountId: assigneeAccountId,
      status: "active",
      deleted: false
    }).distinct("_id");
    const conflict = await Assignment.findOne({
      _id: { $ne: currentId || null },
      deleted: false,
      serviceDate: { $gte: from, $lt: to },
      status: { $nin: ["cancelled", "declined", "completed"] },
      $or: [
        { accountId: assigneeAccountId },
        { partnerId: { $in: linkedPartnerIds } }
      ]
    }).select("_id");
    if(conflict) {
      const error = Object.assign(
        new Error("Nhân viên đã có phân công khác trong ngày này."),
        { status: 409 }
      );
      throw error;
    }
  }
  return value;
};

const notifyAccounts = async (accountIds, assignment, type, title, message) => {
  const uniqueIds = [...new Set(accountIds.filter(Boolean).map(String))];
  if(!uniqueIds.length) return;
  await Notification.insertMany(uniqueIds.map(recipientAccountId => ({
    recipientAccountId, assignmentId: String(assignment.id), type, title, message
  })));
};
const assignmentAccountId = async assignment => {
  if(assignment.accountId) return String(assignment.accountId);
  if(!assignment.partnerId) return "";
  const partner = await Partner.findById(assignment.partnerId).select("accountId").lean();
  return String(partner?.accountId || "");
};

const defineHandler = (handler: (req: any, res: any, next: any) => any) => handler;

module.exports.middleware1 = defineHandler((req, res, next) => {
  if(!manager(req) && !leader(req) && !member(req)) {
    return fail(res, "Bạn không có quyền xem lịch điều hành.", 403);
  }
  next();
});

module.exports.getList = defineHandler(async (req, res) => {
  ok(res, { ...contextDto(res.locals), pageTitle: "Lịch điều hành theo tháng" });
});

module.exports.getAccounts = defineHandler(async (req, res) => {
  if(!manager(req)) return fail(res, "Chỉ quản lý được chọn tài khoản vào đội.", 403);
  const accounts = await Account.find({ status: "active", deleted: false })
    .select("fullName email positionCompany").sort({ fullName: 1 }).limit(500).lean();
  ok(res, { accounts: accounts.map(account => ({
    id: String(account._id),
    fullName: account.fullName,
    email: account.email,
    positionCompany: account.positionCompany || ""
  })) });
});

module.exports.getTeams = defineHandler(async (req, res) => {
  let teams;
  if(manager(req)) {
    teams = await Team.find({}).sort({ name: 1 });
  } else if(leader(req)) {
    teams = await Team.find({ leaderAccountId: req.account.id, status: "active" });
  } else {
    teams = await Team.find({ memberAccountIds: req.account.id, status: "active" });
  }
  ok(res, { teams: await Promise.all(teams.map(teamDto)) });
});

module.exports.postTeams = defineHandler(async (req, res) => {
  if(!manager(req)) return fail(res, "Chỉ quản lý được tạo đội.", 403);
  try {
    const value = await validateTeam(req.body);
    const team = await Team.create({ ...value, createdBy: req.account.id, updatedBy: req.account.id });
    await operations.audit("operation-team.created", req.account.id, team.id);
    return ok(res, await teamDto(team));
  } catch(error) {
    return fail(res, error.message);
  }
});

module.exports.patchTeamsById = defineHandler(async (req, res) => {
  if(!manager(req)) return fail(res, "Chỉ quản lý được sửa đội.", 403);
  if(!validId(req.params.id)) return fail(res, "ID đội không hợp lệ.");
  try {
    const value = await validateTeam(req.body, req.params.id);
    const team = await Team.findOneAndUpdate(
      { _id: req.params.id }, { $set: { ...value, updatedBy: req.account.id } }, { new: true }
    );
    if(!team) return fail(res, "Không tìm thấy đội.", 404);
    await operations.audit("operation-team.updated", req.account.id, team.id);
    return ok(res, await teamDto(team));
  } catch(error) {
    return fail(res, error.message);
  }
});

module.exports.postAssignments = defineHandler(async (req, res) => {
  if(!manager(req) && !leader(req)) return fail(res, "Nhân viên chỉ được xem lịch.", 403);
  try {
    const value = await validateAssignment(req);
    const assignment = await Assignment.create(value);
    const targetId = await assignmentAccountId(assignment);
    const team = targetId ? await teamForAccount(targetId) : null;
    await notifyAccounts([targetId], assignment, "assigned", "Bạn có phân công mới", value.service + " · " + new Date(value.serviceDate).toLocaleDateString("vi-VN"));
    if(team?.leaderAccountId && team.leaderAccountId !== targetId) {
      await notifyAccounts([team.leaderAccountId], assignment, "assigned", "Đội có phân công mới", value.service);
    }
    await operations.audit("assignment.created", req.account.id, assignment.id);
    return ok(res, { id: String(assignment.id) });
  } catch(error) {
    return fail(res, error.message, error.status || 400);
  }
});

module.exports.patchAssignmentsById = defineHandler(async (req, res) => {
  if(!manager(req) && !leader(req)) return fail(res, "Nhân viên chỉ được xem lịch.", 403);
  if(!validId(req.params.id)) return fail(res, "ID phân công không hợp lệ.");
  try {
    const value = await validateAssignment(req, req.params.id);
    const assignment = await Assignment.findOneAndUpdate(
      { _id: req.params.id, deleted: false }, value, { new: true }
    );
    if(!assignment) return fail(res, "Không tìm thấy phân công.", 404);
    const targetId = await assignmentAccountId(assignment);
    await notifyAccounts([targetId], assignment, "updated", "Phân công đã được cập nhật", assignment.service);
    await operations.audit("assignment.updated", req.account.id, assignment.id);
    return ok(res, { id: String(assignment.id) });
  } catch(error) {
    return fail(res, error.message, error.status || 400);
  }
});

module.exports.deleteAssignmentsById = defineHandler(async (req, res) => {
  if(!manager(req) && !leader(req)) return fail(res, "Nhân viên chỉ được xem lịch.", 403);
  if(!validId(req.params.id)) return fail(res, "ID phân công không hợp lệ.");
  const assignment = await Assignment.findOne({ _id: req.params.id, deleted: false });
  if(!assignment) return fail(res, "Không tìm thấy phân công.", 404);
  if(!manager(req)) {
    const team = await teamForLeader(req.account.id);
    if(!team) return fail(res, "Tài khoản chưa được gán làm đội trưởng.", 403);
    const accountIds = [team.leaderAccountId, ...(team.memberAccountIds || [])];
    let assignedAccountId = assignment.accountId || "";
    if(!assignedAccountId) {
      const partner = await Partner.findById(assignment.partnerId).select("accountId");
      assignedAccountId = partner?.accountId || "";
    }
    if(!assignedAccountId || !accountIds.includes(assignedAccountId)) {
      return fail(res, "Phân công không thuộc đội của bạn.", 403);
    }
  }
  assignment.deleted = true;
  await assignment.save();
  const targetId = await assignmentAccountId(assignment);
  await notifyAccounts([targetId], assignment, "cancelled", "Phân công đã bị hủy", assignment.service);
  await operations.audit("assignment.deleted", req.account.id, assignment.id);
  return ok(res);
});

module.exports.getNotifications = defineHandler(async (req, res) => {
  if(!req.account?.id) return fail(res, "Không xác định được tài khoản.", 401);
  const rows = await Notification.find({ recipientAccountId: String(req.account.id) })
    .sort({ createdAt: -1 }).limit(50).lean();
  ok(res, { notifications: rows.map(row => ({
    id: String(row._id), type: row.type, title: row.title, message: row.message,
    assignmentId: row.assignmentId, readAt: row.readAt || null, createdAt: row.createdAt
  })) });
});

module.exports.patchNotificationRead = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) return fail(res, "ID thông báo không hợp lệ.");
  const row = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipientAccountId: String(req.account.id) },
    { $set: { readAt: new Date() } }, { new: true }
  );
  if(!row) return fail(res, "Không tìm thấy thông báo.", 404);
  return ok(res, { id: String(row.id), readAt: row.readAt });
});

module.exports.patchAssignmentResponse = defineHandler(async (req, res) => {
  if(!member(req) || manager(req) || leader(req)) return fail(res, "Chỉ nhân viên được giao việc mới cập nhật trạng thái tại đây.", 403);
  if(!validId(req.params.id)) return fail(res, "ID phân công không hợp lệ.");
  const nextStatus = String(req.body?.status || "");
  const transitions = { accepted: "in_progress", in_progress: "completed" };
  const allowedInitial = ["accepted", "declined"];
  if(!allowedInitial.includes(nextStatus) && !Object.values(transitions).includes(nextStatus)) return fail(res, "Trạng thái cập nhật không hợp lệ.");
  const assignment = await Assignment.findOne({ _id: req.params.id, deleted: false });
  if(!assignment) return fail(res, "Không tìm thấy phân công.", 404);
  const assignedId = await assignmentAccountId(assignment);
  if(assignedId !== String(req.account.id)) return fail(res, "Phân công không thuộc tài khoản của bạn.", 403);
  const allowed = (assignment.status === "pending" || assignment.status === "confirmed")
    ? ["accepted", "declined"]
    : assignment.status === "accepted" ? ["in_progress"]
    : assignment.status === "in_progress" ? ["completed"] : [];
  if(!allowed.includes(nextStatus)) return fail(res, "Không thể chuyển phân công sang trạng thái này.", 409);
  assignment.status = nextStatus;
  await assignment.save();
  const team = await teamForAccount(assignedId);
  if(team?.leaderAccountId) await notifyAccounts([team.leaderAccountId], assignment, "response", "Nhân viên cập nhật phân công", assignment.service + " · " + nextStatus);
  await operations.audit("assignment." + nextStatus, req.account.id, assignment.id);
  return ok(res, { id: String(assignment.id), status: assignment.status });
});

module.exports.getReports = defineHandler(async (req, res) => {
  if(!manager(req) && !leader(req)) return fail(res, "Bạn không có quyền xem báo cáo đội.", 403);
  const month = String(req.query.month || "");
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return fail(res, "Tháng báo cáo không hợp lệ.");
  const [year, monthNumber] = month.split("-").map(Number);
  const from = new Date(Date.UTC(year, monthNumber - 1, 1));
  const to = new Date(Date.UTC(year, monthNumber, 1));
  let team = null;
  if(!manager(req)) {
    team = await teamForLeader(req.account.id);
    if(!team) return fail(res, "Tài khoản chưa được gán làm đội trưởng.", 403);
  }
  let scopeIds = team ? [team.leaderAccountId, ...(team.memberAccountIds || [])] : null;
  const [assignments, accounts] = await Promise.all([
    Assignment.find({ deleted: false, serviceDate: { $gte: from, $lt: to } }).lean(),
    scopeIds ? Account.find({ _id: { $in: scopeIds }, deleted: false }).select("fullName").lean()
      : Account.find({ status: "active", deleted: false }).select("fullName").lean()
  ]);
  const scoped = [];
  for(const assignment of assignments) {
    const accountId = await assignmentAccountId(assignment);
    if(!accountId || (scopeIds && !scopeIds.includes(accountId))) continue;
    scoped.push({ assignment, accountId });
  }
  const nameById = new Map(accounts.map(account => [String(account._id), account.fullName]));
  const byId = new Map();
  for(const { assignment, accountId } of scoped) {
    const item = byId.get(accountId) || { accountId, fullName: nameById.get(accountId) || "Nhân viên", total: 0, pending: 0, confirmed: 0, accepted: 0, inProgress: 0, completed: 0, declined: 0, cancelled: 0 };
    item.total++;
    const key = ({ in_progress: "inProgress" })[assignment.status] || assignment.status;
    if(Object.prototype.hasOwnProperty.call(item, key)) item[key]++;
    byId.set(accountId, item);
  }
  const rows = [...byId.values()].sort((a, b) => a.fullName.localeCompare(b.fullName, "vi"));
  ok(res, { month, teamName: team?.name || "Toàn bộ nhân viên", summary: {
    total: scoped.length,
    completed: scoped.filter(row => row.assignment.status === "completed").length,
    pending: scoped.filter(row => ["pending", "confirmed"].includes(row.assignment.status)).length
  }, employees: rows });
});

module.exports.getCatalogs = defineHandler(async (req, res) => {
  const [tours, departures, activePartners] = await Promise.all([
    Tour.find({ deleted: false }).select("name").sort({ name: 1 }).lean(),
    Departure.find({}).select("tourId departureDate").sort({ departureDate: 1 }).limit(2000).lean(),
    Partner.find({ deleted: false, status: "active" }).select("name accountId").sort({ name: 1 }).lean()
  ]);
  let accounts;
  let allowedPartners = activePartners;
  if(manager(req)) {
    accounts = await Account.find({ status: "active", deleted: false })
      .select("fullName email positionCompany").sort({ fullName: 1 }).limit(500).lean();
  } else {
    const team = await teamForLeader(req.account.id);
    if(!team) return fail(res, "Tài khoản chưa được gán làm đội trưởng.", 403);
    const ids = [team.leaderAccountId, ...(team.memberAccountIds || [])];
    allowedPartners = activePartners.filter(item => ids.includes(item.accountId));
    accounts = await Account.find({ _id: { $in: ids }, status: "active", deleted: false })
      .select("fullName email positionCompany").sort({ fullName: 1 }).lean();
  }
  ok(res, {
    tours: tours.map(item => ({ id: String(item._id), name: item.name })),
    accounts: accounts.map(item => ({
      id: String(item._id),
      fullName: item.fullName,
      email: item.email,
      positionCompany: item.positionCompany || ""
    })),
    partners: allowedPartners.map(item => ({ id: String(item._id), name: item.name })),
    departures: departures.map(item => ({
      id: String(item._id), tourId: item.tourId, departureDate: item.departureDate
    }))
  });
});

module.exports.getCalendar = defineHandler(async (req, res) => {
  const month = String(req.query.month || "");
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return fail(res, "Tháng cần xem không hợp lệ.");
  const [year, monthNumber] = month.split("-").map(Number);
  // Assignment serviceDate is stored from an HTML date input as UTC midnight.
  const from = new Date(Date.UTC(year, monthNumber - 1, 1));
  const to = new Date(Date.UTC(year, monthNumber, 1));
  let accountIds = [];
  let partnerIds = [];
  let scope = "all";
  if(!manager(req)) {
    if(leader(req)) {
      const team = await teamForLeader(req.account.id);
      if(!team) return fail(res, "Tài khoản chưa được gán làm đội trưởng.", 403);
      accountIds = [team.leaderAccountId, ...(team.memberAccountIds || [])];
      scope = "team";
    } else {
      const team = await teamForAccount(req.account.id);
      if(!team || !(team.memberAccountIds || []).includes(req.account.id)) {
        return fail(res, "Tài khoản chưa được xếp vào đội.", 403);
      }
      accountIds = [req.account.id];
      scope = "self";
    }
    partnerIds = await partnerIdsForAccounts(accountIds);
  }
  const query: any = { deleted: false, serviceDate: { $gte: from, $lt: to } };
  if(!manager(req)) {
    query.$or = [
      { accountId: { $in: accountIds } },
      ...(partnerIds.length ? [{ partnerId: { $in: partnerIds } }] : [])
    ];
  }
  const rows = await Assignment.find(query).sort({ serviceDate: 1, _id: 1 }).limit(1000).lean();
  const tourIds = [...new Set(rows.map(item => item.tourId))];
  const rowPartnerIds = [...new Set(rows.map(item => item.partnerId).filter(Boolean))];
  const rowAccountIds = [...new Set(rows.map(item => item.accountId).filter(Boolean))];
  const [tours, partners, accounts] = await Promise.all([
    Tour.find({ _id: { $in: tourIds } }).select("name").lean(),
    Partner.find({ _id: { $in: rowPartnerIds } }).select("name accountId").lean(),
    Account.find({ _id: { $in: rowAccountIds } }).select("fullName").lean()
  ]);
  const tourById = new Map<string, string>(tours.map(item => [String(item._id), item.name]));
  const partnerById = new Map<string, any>(partners.map(item => [String(item._id), item]));
  const accountById = new Map<string, string>(accounts.map(item => [String(item._id), item.fullName]));
  const assignments = rows.map(item => {
    const partner = partnerById.get(String(item.partnerId || ""));
    const assigneeName = item.accountId
      ? accountById.get(String(item.accountId)) || "Nhân viên đã xóa"
      : partner?.name || "Đối tác đã xóa";
    return {
      id: String(item._id),
      tourId: item.tourId,
      tourName: tourById.get(String(item.tourId)) || "Tour đã xóa",
      departureId: item.departureId || "",
      accountId: item.accountId || "",
      assigneeAccountId: item.accountId || partner?.accountId || "",
      partnerId: item.partnerId || "",
      assigneeName,
      service: item.service,
      serviceDate: item.serviceDate,
      status: item.status,
      ...(manager(req) || leader(req) ? { notes: item.notes || "" } : {})
    };
  });
  ok(res, { month, scope, assignments, count: assignments.length });
});

