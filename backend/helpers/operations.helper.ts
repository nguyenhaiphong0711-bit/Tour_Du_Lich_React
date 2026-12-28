export {};
const { Audit, Mail } = require("../models/operations.model");
const mail = require("./mail.helper");
const Order = require("../models/order.model");
const escape = value => String(value || "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

module.exports.audit = async (action, actor, entityId, detail = "", session?) => {
  const entityType = String(action).split(".")[0] || "system";
  const actorValue = String(actor || "system");
  await Audit.create([{
    action,
    actor: actorValue,
    actorType: /^[a-f0-9]{24}$/i.test(actorValue) ? "admin" : "system",
    entityType,
    entityId: String(entityId),
    // Legacy callers may pass notes, payment references, or other private text.
    // Keep the field for schema compatibility but never persist caller supplied detail.
    detail: ""
  }], { session });
};

const privateAuditField = /password|token|secret|authorization|cookie|email|phone|content|response|^note$|reference|bank|accountnumber/i;
const safeAuditValue = value => {
  if(value === null || value === undefined || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if(value && typeof value.toHexString === "function") return value.toHexString();
  if(value instanceof Date) return value;
  if(typeof value === "string") return value.slice(0, 240);
  if(Array.isArray(value)) {
    return value.slice(0, 30).map(item => {
      if(typeof item === "string") return item.slice(0, 120);
      if(typeof item === "number" || typeof item === "boolean" || item === null) return item;
      return undefined;
    }).filter(item => item !== undefined);
  }
  return undefined;
};

const safeAuditSnapshot = (source: Record<string, unknown> | null | undefined): Record<string, unknown> | null => {
  if(!source || typeof source !== "object") return null;
  const result: Record<string, unknown> = {};
  for(const [key, value] of Object.entries(source)) {
    if(privateAuditField.test(key)) continue;
    const safeValue = safeAuditValue(value);
    if(safeValue !== undefined) result[key] = safeValue;
  }
  return result;
};

module.exports.auditChange = async ({
  action,
  actor,
  entityType,
  entityId,
  before,
  after,
  session
}) => {
  const safeBefore = safeAuditSnapshot(before);
  const safeAfter = safeAuditSnapshot(after);
  const fieldNames = new Set([
    ...Object.keys(safeBefore || {}),
    ...Object.keys(safeAfter || {})
  ]);
  const changedFields = [...fieldNames].filter(field =>
    JSON.stringify(safeBefore?.[field]) !== JSON.stringify(safeAfter?.[field])
  );
  const actorValue = String(actor || "system");
  const rows = await Audit.create([{
    action,
    actor: actorValue,
    actorType: /^[a-f0-9]{24}$/i.test(actorValue) ? "admin" : "system",
    entityType: String(entityType || String(action).split(".")[0] || "system"),
    entityId: String(entityId),
    before: safeBefore,
    after: safeAfter,
    changedFields
  }], { session });
  return rows[0];
};

module.exports.notify = async (order, kind, session?) => {
  const titles = {
    created: "Xác nhận đặt tour", paid: "Xác nhận thanh toán",
    cancelled: "Thông báo hủy đơn", reminder: "Nhắc lịch khởi hành"
  };
  if(titles[kind]) {
    await require("./travel-notice.helper").create(
      order.customerId, order.id + ":" + kind, titles[kind], "Đơn " + order.code, session
    );
  }
  if(!order.email || (kind === "reminder" && !order.reminderOptIn)) return;
  const title = titles[kind];
  if(!title) return;
  const content = `<p>Xin chào ${escape(order.fullName)},</p><p>${title} cho đơn ${escape(order.code)}.</p>` +
    `<p>Tổng tiền ${Number(order.total).toLocaleString("vi-VN")} đồng.</p>`;
  await Mail.updateOne({ key: order.id + ":" + kind }, {
    $setOnInsert: { email: order.email, subject: title + " · " + order.code, content }
  }, { upsert: true, session });
};

module.exports.processMail = async () => {
  const now = new Date();
  const due = await Order.find({
    paymentPlan: "deposit", paidAmount: { $gt: 0 }, paymentStatus: "unpaid",
    status: "initial", balanceDueAt: { $lte: now }
  }).limit(100);
  for(const order of due) {
    await require("./travel-notice.helper").create(order.customerId, order.id + ":balance-due",
      "Đến hạn thanh toán", "Vui lòng thanh toán phần còn lại của đơn " + order.code + ".");
  }
  if(!process.env.GMAIL_USER || !process.env.GMAIL_PASS) return;
  const reminders = await Order.find({
    paymentStatus: "paid", status: { $ne: "cancel" }, reminderOptIn: true,
    email: { $type: "string", $ne: "" },
    "items.departureDate": { $gt: now, $lte: new Date(+now + 86400000) }
  }).limit(100);
  for(const order of reminders) await module.exports.notify(order, "reminder");
  // Chỉ mời đánh giá khi khách đã đồng ý và đơn đã hoàn thành.
  const Customer = require("../models/customer-account.model");
  const customers = await Customer.find({ reviewOptIn: true }).select("email");
  const byId = new Map<string, any>(customers.map(customer => [customer.id, customer]));
  const completed = await Order.aggregate([
    { $match: {
      deleted: false, status: "done", paymentStatus: "paid",
      customerId: { $in: Array.from(byId.keys()) }
    } },
    { $addFields: { followupKey: { $concat: ["review-followup:", { $toString: "$_id" }] } } },
    { $lookup: {
      from: Mail.collection.name, localField: "followupKey", foreignField: "key", as: "existing"
    } },
    { $match: { existing: { $size: 0 } } },
    { $sort: { updatedAt: -1 } },
    { $limit: 200 }
  ]);
  for(const order of completed) {
    const customer = byId.get(order.customerId);
    if(!customer) continue;
    await Mail.updateOne({ key: "review-followup:" + String(order._id) }, {
      $setOnInsert: {
        email: customer.email,
        subject: "Mời đánh giá chuyến đi · " + order.code,
        content: "<p>Cảm ơn bạn đã đồng hành. Bạn có thể đánh giá tour trên trang chi tiết tour đã đặt.</p>"
      }
    }, { upsert: true });
  }
  for(let count = 0; count < 20; count++) {
    const job = await Mail.findOneAndUpdate({
      $or: [
        { status: "pending", nextAt: { $lte: now } },
        { status: "sending", leaseUntil: { $lte: now } }
      ],
      attempts: { $lt: 5 }
    }, { $set: { status: "sending", leaseUntil: new Date(Date.now() + 120000) }, $inc: { attempts: 1 } }, { new: true });
    if(!job) break;
    try {
      if(job.key.startsWith("review-followup:")) {
        const allowed = await Customer.exists({ email: job.email, reviewOptIn: true });
        if(!allowed) {
          await Mail.updateOne({ _id: job.id }, {
            $set: { status: "failed" }, $unset: { leaseUntil: 1 }
          });
          continue;
        }
      }
      await mail.sendMail(job.email, job.subject, job.content);
      await Mail.updateOne({ _id: job.id }, { $set: { status: "sent", sentAt: new Date() }, $unset: { leaseUntil: 1 } });
    } catch {
      await Mail.updateOne({ _id: job.id }, {
        $set: { status: job.attempts >= 5 ? "failed" : "pending", nextAt: new Date(Date.now() + 60000 * 2 ** job.attempts) },
        $unset: { leaseUntil: 1 }
      });
    }
  }
};

module.exports.publish = (app, kind, order) => {
  const AdminNotification = require("../models/admin-notification.model");
  const Account = require("../models/account-admin.model");
  const Role = require("../models/role.model");
  const io = app?.get("chatIo");
  if(!order || !["created", "paid"].includes(kind)) return Promise.resolve();

  const orderId = String(order.id || order._id);
  const eventKey = orderId + ":" + kind;
  const message = { kind, id: orderId, code: order.code };

  return (async () => {
    try {
      const roles = await Role.find({
        deleted: { $ne: true },
        permissions: { $in: ["operations-manage", "setting-manage"] }
      }).select("_id").lean();
      const roleIds = roles.map(role => String(role._id));
      const accounts = roleIds.length ? await Account.find({
        status: "active",
        deleted: { $ne: true },
        role: { $in: roleIds }
      }).select("_id").lean() : [];
      const operations = accounts.map(account => ({
        updateOne: {
          filter: { recipientAccountId: String(account._id), eventKey },
          update: { $setOnInsert: {
            recipientAccountId: String(account._id),
            eventKey,
            kind,
            orderId,
            orderCode: String(order.code || "")
          } },
          upsert: true
        }
      }));
      if(operations.length) await AdminNotification.bulkWrite(operations, { ordered: false });
    } catch(error) {
      console.error("Không lưu được lịch sử thông báo vận hành:", error.message);
    }
    if(io) io.to("operations:staff").emit("operations:notification", message);
  })();
};
