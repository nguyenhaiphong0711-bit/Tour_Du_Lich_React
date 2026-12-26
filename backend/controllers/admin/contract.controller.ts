export {};

const Joi = require("joi");
const mongoose = require("mongoose");
const Contract = require("../../models/tour-contract.model");
const Order = require("../../models/order.model");
const operations = require("../../helpers/operations.helper");
const fail = (res, message, status = 400) => res.status(status).json({ code: "error", message });

const defineHandler = (handler: (req: TourRequest, res: TourResponse, next: any) => any) => handler;

module.exports.get = defineHandler(async (req, res) => {
  const page = Number(req.query.page || 1);
  if(!Number.isSafeInteger(page) || page < 1 || page > 10000) return fail(res, "Trang không hợp lệ.");
  const [items, total] = await Promise.all([
    Contract.find({}).sort({ createdAt: -1 }).skip((page - 1) * 30).limit(30),
    Contract.countDocuments()
  ]);
  res.json({ code: "success", data: { items, total } });
});

module.exports.post = defineHandler(async (req, res) => {
  const { error, value } = Joi.object({
    orderId: Joi.string().hex().length(24).required(),
    terms: Joi.string().trim().min(10).max(10000).required()
  }).validate(req.body);
  if(error) return fail(res, "Thông tin hợp đồng không hợp lệ.");
  const order = await Order.findOne({ _id: value.orderId, deleted: false, status: { $ne: "cancel" } });
  if(!order) return fail(res, "Không tìm thấy đơn còn hiệu lực.", 404);
  try {
    const contract = await Contract.create({
      orderId: order.id,
      code: "HD-" + order.code,
      customerName: order.fullName,
      phone: order.phone,
      total: order.total,
      items: order.items.map(item => ({
        name: item.name,
        departureDate: item.departureDate,
        guests: item.quantityAdult + item.quantityChildren + item.quantityBaby
      })),
      terms: value.terms,
      createdBy: req.account.id
    });
    await operations.audit("contract.created", req.account.id, contract.id);
    res.status(201).json({ code: "success", data: contract });
  } catch(error) {
    if(error.code === 11000) return fail(res, "Đơn đã có hợp đồng.", 409);
    throw error;
  }
});

module.exports.patchById = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "ID không hợp lệ.");
  const { error, value } = Joi.object({
    terms: Joi.string().trim().min(10).max(10000).required(),
    finalize: Joi.boolean().default(false)
  }).validate(req.body);
  if(error) return fail(res, "Điều khoản không hợp lệ.");
  const contract = await Contract.findOneAndUpdate({ _id: req.params.id, status: "draft" }, {
    $set: {
      terms: value.terms,
      status: value.finalize ? "final" : "draft",
      ...(value.finalize ? { finalizedAt: new Date() } : {})
    }
  }, { new: true });
  if(!contract) return fail(res, "Hợp đồng không tồn tại hoặc đã chốt.", 409);
  await operations.audit(value.finalize ? "contract.finalized" : "contract.updated", req.account.id, contract.id);
  res.json({ code: "success", data: contract });
});

module.exports.getByIdPdf = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "ID không hợp lệ.");
  const contract = await Contract.findById(req.params.id);
  if(!contract) return fail(res, "Không tìm thấy hợp đồng.", 404);
  const PDFDocument = await require("../../helpers/pdfkit-loader.cjs")();
  const path = require("path");
  const fs = require("fs");
  const font = [
    path.join(__dirname, "../../assets/DejaVuSans.ttf"),
    path.join(__dirname, "assets/DejaVuSans.ttf"),
    path.join(__dirname, "../../../assets/DejaVuSans.ttf")
  ].find(file => fs.existsSync(file));
  if(!font) return fail(res, "Thiếu phông chữ PDF.", 503);
  const doc = new PDFDocument({ size: "A4", margin: 48 });
  doc.font(font);
  res.type("application/pdf");
  res.set("Content-Disposition", 'attachment; filename="contract-' + contract.id + '.pdf"');
  doc.pipe(res);
  doc.fontSize(17).text(contract.status === "draft" ? "DỰ THẢO HỢP ĐỒNG TOUR" : "HỢP ĐỒNG TOUR");
  doc.moveDown().fontSize(11).text("Mã: " + contract.code);
  doc.text("Khách hàng: " + contract.customerName);
  doc.text("Điện thoại: " + contract.phone);
  doc.moveDown().text("Nội dung chuyến đi");
  for(const item of contract.items) {
    const date = item.departureDate
      ? new Date(item.departureDate).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
      : "Chưa xác định";
    doc.text(item.name + " · " + date + " · " + item.guests + " khách");
  }
  doc.moveDown().text("Tổng tiền: " + contract.total.toLocaleString("vi-VN") + " đồng");
  doc.moveDown().text("Điều khoản");
  doc.text(contract.terms);
  doc.moveDown().text("Đại diện đơn vị                              Khách hàng");
  doc.end();
});

