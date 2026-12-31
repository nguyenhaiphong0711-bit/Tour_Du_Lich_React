export {};
const { defineHandler, fail } = require("../../helpers/controller.helper");

const crypto = require("crypto");
const mongoose = require("mongoose");
const Joi = require("joi");
const Customer = require("../../models/customer-account.model");
const LoginCode = require("../../models/customer-login-code.model");
const Order = require("../../models/order.model");
const Payment = require("../../models/payment.model");
const Voucher = require("../../models/customer-voucher.model");
const TourWaitlist = require("../../models/tour-waitlist.model");
const auth = require("../../helpers/customer-auth.helper");
const loyalty = require("../../helpers/loyalty.helper");
const couponWallet = require("../../helpers/coupon-wallet.helper");
const mail = require("../../helpers/mail.helper");
const limits = require("../../middlewares/admin/rate-limit.middleware");

const hashCode = (email, code) => crypto.createHmac("sha256", process.env.JWT_SECRET)
  .update(email + ":" + code).digest("hex");
const profile = customer => ({
  id: customer.id, email: customer.email, fullName: customer.fullName, phone: customer.phone,
  reviewOptIn: customer.reviewOptIn || false
});

// Chính sách chỉ chứa thông tin công khai, giỏ hàng cần đọc được cả khi khách chưa đăng nhập.

module.exports.postCode = defineHandler(async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const purpose = req.body?.purpose === "signup" ? "signup" : "signin";
  const fullName = String(req.body?.fullName || "").trim();
  const phone = String(req.body?.phone || "").trim();
  if(Joi.string().email().max(254).validate(email).error) {
    return fail(res, "Email không hợp lệ.");
  }
  if(purpose === "signup" && (Joi.string().min(2).max(80).validate(fullName).error ||
    (phone && Joi.string().pattern(/^0[0-9]{9}$/).validate(phone).error))) {
    return fail(res, "Họ tên hoặc số điện thoại không hợp lệ.");
  }
  const existingCustomer = await Customer.findOne({ email });
  if(purpose === "signup" && existingCustomer) {
    return fail(res, "Email này đã có tài khoản. Vui lòng đăng nhập.", 409);
  }
  if(purpose === "signin" && !existingCustomer) {
    return fail(res, "Email chưa đăng ký. Vui lòng tạo tài khoản.", 404);
  }
  if(!process.env.GMAIL_USER || !process.env.GMAIL_PASS) {
    return fail(res, "Chưa cấu hình gửi email. Vui lòng liên hệ hỗ trợ.", 503);
  }
  const recent = await LoginCode.exists({ email, expiresAt: { $gt: new Date(Date.now() + 9 * 60000) } });
  if(recent) {
    return fail(res, "Vui lòng chờ một phút trước khi gửi mã mới.", 429);
  }
  const code = String(crypto.randomInt(100000, 1000000));
  const hash = hashCode(email, code);
  await LoginCode.updateOne({ email }, {
    $set: { hash, purpose, fullName, phone, expiresAt: new Date(Date.now() + 10 * 60000), attempts: 0 }
  }, { upsert: true });
  try {
    const action = purpose === "signup" ? "xác nhận đăng ký" : "đăng nhập";
    await mail.sendMail(email, "Mã " + action + " Tour Du Lịch", "<p>Mã " + action + " của bạn là <strong>" + code + "</strong>. Mã hết hạn sau 10 phút.</p>");
  } catch(error) {
    await LoginCode.deleteOne({ email, hash });
    const details = error as { code?: string; responseCode?: number; command?: string };
    console.error("Gửi OTP email thất bại", {
      code: details.code || "SMTP_ERROR",
      responseCode: details.responseCode,
      command: details.command
    });
    return fail(res, "Không gửi được mã. Vui lòng thử lại.", 503);
  }
  res.json({ code: "success" });
});

module.exports.postVerify = defineHandler(async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const code = String(req.body?.code || "");
  const purpose = req.body?.purpose === "signup" ? "signup" : "signin";
  if(Joi.string().email().max(254).validate(email).error || !/^\d{6}$/.test(code)) {
    return fail(res, "Email hoặc mã không hợp lệ.");
  }
  const attempt = await LoginCode.findOneAndUpdate({
    email, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 }
  }, { $inc: { attempts: 1 } }, { new: true });
  if(!attempt || attempt.hash !== hashCode(email, code)) {
    return fail(res, "Mã sai hoặc đã hết hạn.");
  }
  if((attempt.purpose || "signin") !== purpose) {
    return fail(res, "Mã xác nhận không đúng mục đích.");
  }
  const consumed = await LoginCode.deleteOne({ _id: attempt.id, hash: attempt.hash });
  if(consumed.deletedCount !== 1) {
    return fail(res, "Mã đã được sử dụng.");
  }
  let customer;
  if(purpose === "signup") {
    customer = await Customer.findOneAndUpdate({ email }, {
      $setOnInsert: { email, fullName: attempt.fullName, phone: attempt.phone }
    }, { upsert: true, new: true });
  } else {
    customer = await Customer.findOne({ email });
    if(!customer) return fail(res, "Tài khoản không còn tồn tại.", 404);
  }
  // Chỉ liên kết đơn có email đã được xác minh.
  const { escapeRegex } = require("../../helpers/data.helper");
  await Order.updateMany({
    email: new RegExp("^" + escapeRegex(email) + "$", "i"),
    customerId: { $in: [null, ""] }
  }, { $set: { customerId: customer.id } });
  res.cookie("customer_token", auth.sign(customer), auth.cookieOptions());
  res.json({ code: "success", data: profile(customer) });
});

module.exports.postLogout = defineHandler((req, res) => {
  res.clearCookie("customer_token", { path: "/" });
  res.json({ code: "success" });
});

module.exports.getRewardPolicy = defineHandler(async (req, res) => {
  const policy = await loyalty.getPolicy();
  res.json({
    code: "success",
    data: {
      active: policy.active,
      pointsPerVnd: policy.pointsPerVnd,
      redemptionPoints: policy.redemptionPoints,
      voucherPercent: policy.voucherPercent,
      voucherMaxDiscount: policy.voucherMaxDiscount,
      voucherValidityDays: policy.voucherValidityDays,
      tiers: policy.tiers
    }
  });
});

module.exports.middleware1 = defineHandler(async (req, res, next) => {
  const customer = await auth.fromRequest(req);
  if(!customer) {
    return fail(res, "Vui lòng đăng nhập bằng email.", 401);
  }
  res.locals.customer = customer;
  next();
});

module.exports.getMe = defineHandler(async (req, res) => {
  const customer = res.locals.customer;
  const loyaltyTier = await loyalty.syncTier(customer.id, undefined, "customer_profile");
  const filter = { customerId: customer.id, deleted: false };
  const [balance, orders, orderCount, vouchers, campaignCoupons, campaignCouponHistory, rewardHistory, rewardPolicy, waitlists] = await Promise.all([
    loyalty.balance(customer),
    Order.find(filter).sort({ createdAt: -1, _id: -1 }).limit(20)
      .select("code items total status paymentStatus createdAt"),
    Order.countDocuments(filter),
    Voucher.find({ customerId: customer.id }).sort({ createdAt: -1 }).limit(100),
    couponWallet.list(customer.id),
    couponWallet.history(customer.id),
    loyalty.history(customer),
    loyalty.getPolicy(),
    TourWaitlist.find({ customerId: customer.id, isDemo: { $ne: true } })
      .sort({ createdAt: -1, _id: -1 }).limit(100)
      .select("tourNameSnapshot departureDateSnapshot partySize status contactedAt bookedAt offeredAt offerExpiresAt offerUnitPrice resultOrderId version createdAt")
  ]);
  res.json({
    code: "success",
    data: {
      profile: profile(customer),
      balance,
      loyaltyTier,
      orders,
      orderCount,
      vouchers,
      campaignCoupons,
      campaignCouponHistory,
      rewardHistory,
      waitlists: waitlists.map(item => ({
        id: String(item._id),
        tourName: item.tourNameSnapshot,
        departureDate: item.departureDateSnapshot || null,
        partySize: item.partySize,
        status: item.status,
        contactedAt: item.contactedAt || null,
        bookedAt: item.bookedAt || null,
        offeredAt: item.offeredAt || null,
        offerExpiresAt: item.offerExpiresAt || null,
        offerUnitPrice: item.offerUnitPrice || 0,
        resultOrderId: item.resultOrderId || "",
        version: item.version || 0,
        createdAt: item.createdAt
      })),
      rewardPolicy: {
        active: rewardPolicy.active,
        pointsPerVnd: rewardPolicy.pointsPerVnd,
        redemptionPoints: rewardPolicy.redemptionPoints,
        voucherPercent: rewardPolicy.voucherPercent,
        voucherMaxDiscount: rewardPolicy.voucherMaxDiscount,
        voucherValidityDays: rewardPolicy.voucherValidityDays,
        tiers: rewardPolicy.tiers
      }
    }
  });
});

module.exports.getPayments = defineHandler(async (req, res) => {
  const orders = await Order.find({
    customerId: res.locals.customer.id,
    deleted: false
  })
    .select("code total paidAmount balanceDueAt paymentStatus status paymentPlan")
    .sort({ createdAt: -1 })
    .limit(500);
  const orderById = new Map<string, any>(orders.map(order => [String(order.id), order]));
  const payments = await Payment.find({
    orderId: { $in: orders.map(order => order.id) }
  }).sort({ createdAt: -1 }).limit(500);
  const history = payments.map(payment => {
    const order = orderById.get(String(payment.orderId));
    return {
      id: payment.id,
      orderId: String(payment.orderId),
      orderCode: order?.code || "",
      orderTotal: order?.total || 0,
      paidAmount: order?.paidAmount || 0,
      balanceDueAt: order?.balanceDueAt || null,
      orderPaymentStatus: order?.paymentStatus || "unpaid",
      orderStatus: order?.status || "cancel",
      paymentPlan: order?.paymentPlan || "full",
      amount: payment.amount,
      status: payment.status,
      provider: payment.provider,
      reference: payment.reference,
      providerTransaction: payment.providerTransaction || "",
      createdAt: payment.createdAt,
      paidAt: payment.paidAt || null
    };
  });
  res.json({ code: "success", data: history });
});

module.exports.getPaymentReceiptPdf = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "Giao dịch không hợp lệ.", 400);
  const payment = await Payment.findOne({ _id: req.params.id, status: "paid" });
  if(!payment) return fail(res, "Không tìm thấy giao dịch đã thanh toán.", 404);
  const order = await Order.findOne({ _id: payment.orderId, customerId: res.locals.customer.id, deleted: false });
  if(!order) return fail(res, "Không tìm thấy giao dịch của tài khoản này.", 404);
  const PDFDocument = await require("../../helpers/pdfkit-loader.cjs")();
  const SettingWebsiteInfo = require("../../models/setting-website-info.model");
  const business = await SettingWebsiteInfo.findOne({}).select("websiteName phone supportPhone email address logo").lean() || {};
  let logoBuffer = null;
  const logoMatch = String(business.logo || "").match(/^\/api\/v1\/branding\/logo\/([a-f0-9]{24})$/i);
  if(logoMatch) {
    const logoImage = await require("../../helpers/branding-image.helper").readBrandingImage(logoMatch[1]);
    if(logoImage) logoBuffer = logoImage.content;
  }
  const receipt = require("../../helpers/payment-receipt.helper");
  if(!receipt.findFont()) return fail(res, "Thiếu phông chữ tạo biên nhận.", 503);
  const doc = new PDFDocument({ size: "A4", margin: 0, info: { Title: "Biên nhận thanh toán " + payment.reference, Author: "Tour Du Lịch" } });
  res.type("application/pdf");
  res.set("Content-Disposition", 'attachment; filename="bien-nhan-' + payment.reference.replace(/[^a-zA-Z0-9-]/g, "-") + '.pdf"');
  doc.pipe(res);
  receipt.render(doc, { order, payment, business, logoBuffer });
  doc.end();
});

module.exports.getOrders = defineHandler(async (req, res) => {
  const page = Number(req.query.page || 1);
  if(!Number.isSafeInteger(page) || page < 1 || page > 100000) {
    return fail(res, "Trang không hợp lệ.");
  }
  const filter = { customerId: res.locals.customer.id, deleted: false };
  const [orders, orderCount] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20)
      .select("code items total status paymentStatus createdAt"),
    Order.countDocuments(filter)
  ]);
  res.json({ code: "success", data: { orders, orderCount, page } });
});

module.exports.patchReviewPreference = defineHandler(async (req, res) => {
  const customer = await auth.fromRequest(req);
  if(!customer) return fail(res, "Vui lòng đăng nhập.", 401);
  const { error, value } = Joi.object({ enabled: Joi.boolean().required() }).validate(req.body);
  if(error) return fail(res, "Tùy chọn không hợp lệ.");
  customer.reviewOptIn = value.enabled;
  await customer.save();
  res.json({ code: "success", data: { reviewOptIn: customer.reviewOptIn } });
});

module.exports.patchProfile = defineHandler(async (req, res) => {
  const { error, value } = Joi.object({
    fullName: Joi.string().trim().min(2).max(80).required(),
    phone: Joi.string().pattern(/^0[0-9]{9}$/).allow("").required()
  }).validate(req.body);
  if(error) {
    return fail(res, "Thông tin hồ sơ không hợp lệ.");
  }
  const customer = await Customer.findByIdAndUpdate(res.locals.customer.id, value, { new: true });
  res.json({ code: "success", data: profile(customer) });
});

module.exports.postCampaignCouponsByIdClaim = defineHandler(async (req, res) => {
  if(!/^[a-f0-9]{24}$/i.test(req.params.id)) {
    return fail(res, "Mã voucher không hợp lệ.");
  }
  try {
    const voucher = await couponWallet.claim(req.params.id, res.locals.customer.id);
    return res.json({ code: "success", data: voucher });
  } catch(error) {
    return fail(res, error.message);
  }
});

module.exports.postVoucher = defineHandler(async (req, res) => {
  try {
    const voucher = await mongoose.connection.transaction(async session => {
      const policy = await loyalty.getPolicy(session);
      if(!policy.active) throw new Error("Chương trình điểm thưởng đang tạm dừng.");
      const customerBefore = await Customer.findById(res.locals.customer.id).session(session);
      if(!customerBefore) throw new Error("Không tìm thấy tài khoản khách hàng.");
      const balance = await loyalty.balance(customerBefore, session);
      if(balance.available < policy.redemptionPoints) {
        throw new Error("Bạn chưa đủ điểm khả dụng để đổi voucher.");
      }
      const customer = await Customer.findByIdAndUpdate(
        res.locals.customer.id,
        { $inc: { pointsSpent: policy.redemptionPoints } },
        { new: true, session }
      );
      const rows = await Voucher.create([{
        code: "LOY-" + crypto.randomBytes(8).toString("hex").toUpperCase(),
        customerId: customer.id,
        pointsCost: policy.redemptionPoints,
        percent: policy.voucherPercent,
        maxDiscount: policy.voucherMaxDiscount,
        expiresAt: new Date(Date.now() + policy.voucherValidityDays * 86400000)
      }], { session });
      return rows[0];
    });
    res.json({ code: "success", data: voucher });
  } catch(error) {
    return fail(res, error.message);
  }
});
module.exports.limits = limits;
