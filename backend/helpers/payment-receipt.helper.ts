export {};
const fs = require("fs");
const path = require("path");

const findFont = () => [
  path.join(__dirname, "../assets/Times-Compatible-Regular.ttf"),
  path.join(__dirname, "../../assets/Times-Compatible-Regular.ttf"),
  path.join(__dirname, "../../../assets/Times-Compatible-Regular.ttf"),
  path.join(__dirname, "../../assets/DejaVuSans.ttf"),
  path.join(__dirname, "../assets/DejaVuSans.ttf"),
  path.join(__dirname, "../../../assets/DejaVuSans.ttf")
].find(file => fs.existsSync(file));

const findBoldFont = () => [
  path.join(__dirname, "../assets/Times-Compatible-Bold.ttf"),
  path.join(__dirname, "../../assets/Times-Compatible-Bold.ttf"),
  path.join(__dirname, "../../../assets/Times-Compatible-Bold.ttf")
].find(file => fs.existsSync(file)) || findFont();

const amountInWords = amount => {
  const digits = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
  const convertGroup = value => {
    const hundred = Math.floor(value / 100);
    const ten = Math.floor(value % 100 / 10);
    const unit = value % 10;
    let words = hundred ? digits[hundred] + " trăm" : "";
    if(ten > 1) words += (words ? " " : "") + digits[ten] + " mươi";
    else if(ten === 1) words += (words ? " " : "") + "mười";
    else if(unit && hundred) words += " lẻ";
    if(unit) {
      const word = ten > 1 && unit === 1 ? "mốt" : ten > 0 && unit === 5 ? "lăm" : digits[unit];
      words += (words ? " " : "") + (ten > 1 && unit === 4 ? "tư" : word);
    }
    return words;
  };
  let value = Math.max(0, Math.floor(Number(amount) || 0));
  if(!value) return "Không đồng";
  const units = ["", " nghìn", " triệu", " tỷ", " nghìn tỷ"];
  const groups = [];
  while(value > 0) {
    groups.unshift(value % 1000);
    value = Math.floor(value / 1000);
  }
  const words = groups.map((group, index) => group ? convertGroup(group) + units[groups.length - index - 1] : "").filter(Boolean).join(" ");
  return words.charAt(0).toLocaleUpperCase("vi-VN") + words.slice(1) + " đồng";
};

const money = value => Number(value || 0).toLocaleString("vi-VN") + " ₫";
const date = value => value ? new Date(value).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "—";
const text = value => String(value || "—");

module.exports.amountInWords = amountInWords;
module.exports.findFont = findFont;
module.exports.findBoldFont = findBoldFont;
module.exports.render = (doc, data) => {
  const { order, payment, business = {}, logoBuffer = null } = data;
  doc.registerFont("ReceiptSerif", findFont());
  doc.registerFont("ReceiptSerifBold", findBoldFont());

  const green = "#08A64A";
  const darkGreen = "#08743B";
  const ink = "#1C2430";
  const muted = "#52606D";
  const border = "#AEB8B0";
  const left = 52;
  const right = 543;
  const width = right - left;
  const col = width / 2;
  const rows = Array.isArray(order.items) ? order.items : [];
  const tourNames = rows.map(item => item.name).filter(Boolean);
  const tourTitle = tourNames.length ? tourNames.join(" · ") : "Dịch vụ tour theo đơn " + order.code;
  const customerRows = [
    ["Khách hàng", text(order.fullName)],
    ["Mã đơn hàng", text(order.code)],
    ["Điện thoại", text(order.phone)],
    ["Email", text(order.email)],
    ["Địa chỉ", "—"]
  ];
  const companyRows = [
    ["Đơn vị", text(business.websiteName || "Tour Du Lịch")],
    ["Điện thoại", text(business.supportPhone || business.phone)],
    ["Email", text(business.email)],
    ["Địa chỉ", text(business.address)],
    ["Website", "—"]
  ];

  doc.font("ReceiptSerif").fillColor(ink);
  doc.rect(0, 0, 595, 8).fill(green);
  if(logoBuffer) {
    try {
      doc.image(logoBuffer, left, 29, { fit: [62, 62], align: "center", valign: "center" });
    } catch(error) {
      // Tiếp tục xuất biên nhận nếu ảnh logo không đọc được.
    }
  }
  const brandX = logoBuffer ? left + 75 : left;
  doc.font("ReceiptSerifBold").fontSize(17).fillColor(darkGreen)
    .text(text(business.websiteName || "TOUR DU LỊCH").toLocaleUpperCase("vi-VN"), brandX, 35, { width: 305 });
  doc.font("ReceiptSerif").fontSize(9).fillColor(muted)
    .text("BIÊN NHẬN THANH TOÁN · " + text(payment.reference), brandX, 59, { width: 320 });
  doc.font("ReceiptSerifBold").fontSize(19).fillColor("#3052A0")
    .text("BIÊN NHẬN THANH TOÁN DỊCH VỤ", left, 105, { width, align: "center" });
  doc.font("ReceiptSerif").fontSize(10).fillColor(ink)
    .text("Xin chân thành cảm ơn Quý khách đã tin tưởng sử dụng dịch vụ. Chúng tôi xác nhận khoản thanh toán như sau:", left, 137, { width, align: "left" });

  const infoY = 166;
  const infoHeight = 122;
  doc.rect(left, infoY, width, infoHeight).lineWidth(0.8).strokeColor(border).stroke();
  doc.rect(left, infoY, col, 25).fill(green);
  doc.rect(left + col, infoY, col, 25).fill(green);
  doc.font("ReceiptSerifBold").fontSize(11).fillColor("#FFFFFF")
    .text("THÔNG TIN KHÁCH HÀNG", left + 5, infoY + 7, { width: col - 10, align: "center" })
    .text("THÔNG TIN ĐƠN VỊ", left + col + 5, infoY + 7, { width: col - 10, align: "center" });
  doc.moveTo(left + col, infoY).lineTo(left + col, infoY + infoHeight).lineWidth(0.8).strokeColor(border).stroke();
  const drawInfoRows = (items, x) => {
    items.forEach((item, index) => {
      const y = infoY + 34 + index * 17;
      doc.font("ReceiptSerif").fontSize(9).fillColor(ink).text(item[0], x + 7, y, { width: 76 });
      doc.font("ReceiptSerifBold").fontSize(9).fillColor(ink).text(item[1], x + 88, y, { width: col - 96, lineBreak: false, ellipsis: true });
    });
  };
  drawInfoRows(customerRows, left);
  drawInfoRows(companyRows, left + col);

  const tableY = 306;
  const headers = ["Ngày", "Nội dung dịch vụ", "Số lượng", "Giá trị"];
  const widths = [75, 236, 80, 100];
  const starts = [left, left + 75, left + 311, left + 391];
  doc.rect(left, tableY, width, 25).lineWidth(0.8).strokeColor(border).stroke();
  let x = left;
  headers.forEach((header, index) => {
    doc.font("ReceiptSerifBold").fontSize(9).fillColor(ink).text(header, x + 4, tableY + 7, { width: widths[index] - 8, align: "center" });
    if(index) doc.moveTo(x, tableY).lineTo(x, tableY + 25).lineWidth(0.8).strokeColor(border).stroke();
    x += widths[index];
  });
  doc.rect(left, tableY + 25, width, 27).fill(green);
  doc.font("ReceiptSerifBold").fontSize(11).fillColor("#FFFFFF")
    .text(tourTitle.toLocaleUpperCase("vi-VN"), left + 8, tableY + 33, { width: width - 16, align: "center", lineBreak: false, ellipsis: true });

  let itemY = tableY + 52;
  rows.forEach(item => {
    const counts = [Number(item.quantityAdult || 0), Number(item.quantityChildren || 0), Number(item.quantityBaby || 0)];
    const prices = [Number(item.priceNewAdult || 0), Number(item.priceNewChildren || 0), Number(item.priceNewBaby || 0)];
    const labels = ["Người lớn", "Trẻ em", "Em bé"];
    counts.forEach((quantity, index) => {
      if(quantity < 1) return;
      const amount = quantity * prices[index];
      doc.rect(left, itemY, width, 25).lineWidth(0.6).strokeColor(border).stroke();
      starts.slice(1).forEach(lineX => doc.moveTo(lineX, itemY).lineTo(lineX, itemY + 25).lineWidth(0.6).strokeColor(border).stroke());
      doc.font("ReceiptSerif").fontSize(9).fillColor(ink).text(date(item.departureDate), left + 4, itemY + 8, { width: widths[0] - 8, align: "center" });
      doc.text(labels[index], starts[1] + 8, itemY + 8, { width: widths[1] - 16 });
      doc.text(String(quantity), starts[2] + 4, itemY + 8, { width: widths[2] - 8, align: "center" });
      doc.text(money(amount), starts[3] + 4, itemY + 8, { width: widths[3] - 8, align: "right" });
      itemY += 25;
    });
  });
  if(!rows.length) {
    doc.rect(left, itemY, width, 27).lineWidth(0.6).strokeColor(border).stroke();
    doc.font("ReceiptSerif").fontSize(9).fillColor(ink).text("Thanh toán dịch vụ theo đơn đặt tour", left + 8, itemY + 9, { width: width - 16 });
    itemY += 27;
  }

  const detailY = itemY + 13;
  doc.rect(left, detailY, width, 47).lineWidth(0.8).strokeColor(border).stroke();
  doc.font("ReceiptSerifBold").fontSize(9).fillColor(ink).text("Thông tin thanh toán", left + 10, detailY + 8);
  doc.font("ReceiptSerif").fontSize(9).text("Phương thức: " + text(payment.provider).toLocaleUpperCase("vi-VN") + "     Mã tham chiếu: " + text(payment.providerTransaction || payment.reference), left + 10, detailY + 25, { width: width - 20, lineBreak: false, ellipsis: true });

  const totalY = detailY + 60;
  const totals = [
    ["Thành tiền đơn hàng", money(order.total)],
    ["Đã thanh toán lũy kế", money(order.paidAmount)],
    ["Khoản thanh toán lần này", money(payment.amount)],
    ["Còn phải thanh toán", money(Math.max(0, Number(order.total || 0) - Number(order.paidAmount || 0)))]
  ];
  totals.forEach((item, index) => {
    const y = totalY + index * 25;
    doc.rect(left, y, width, 25).lineWidth(0.7).strokeColor(border).stroke();
    doc.font(index === 2 ? "ReceiptSerifBold" : "ReceiptSerif").fontSize(10).fillColor(ink).text(item[0], left + 9, y + 7);
    doc.font("ReceiptSerifBold").fontSize(10).text(item[1], right - 155, y + 7, { width: 145, align: "right" });
  });
  doc.font("ReceiptSerifBold").fontSize(9).fillColor(ink)
    .text("Bằng chữ (khoản thanh toán lần này): " + amountInWords(payment.amount), left + 9, totalY + 103, { width: width - 18 });
  doc.font("ReceiptSerif").fontSize(10).fillColor(ink)
    .text("Ngày " + date(payment.paidAt || payment.createdAt), right - 220, totalY + 130, { width: 220, align: "center" });
  doc.font("ReceiptSerifBold").fontSize(10)
    .text("ĐẠI DIỆN ĐƠN VỊ", right - 220, totalY + 148, { width: 220, align: "center" });
  doc.font("ReceiptSerif").fontSize(9)
    .text("(Chứng từ xác nhận thanh toán của hệ thống)", right - 220, totalY + 164, { width: 220, align: "center" });

  const footerY = 780;
  doc.moveTo(left, footerY).lineTo(right, footerY).lineWidth(1).strokeColor(green).stroke();
  doc.font("ReceiptSerifBold").fontSize(11).fillColor(darkGreen)
    .text(text(business.websiteName || "TOUR DU LỊCH").toLocaleUpperCase("vi-VN"), left + 8, footerY + 9);
  doc.font("ReceiptSerif").fontSize(8).fillColor(muted)
    .text([business.address, business.supportPhone || business.phone, business.email].filter(Boolean).join("  ·  "), left + 8, footerY + 27, { width: width - 16, lineBreak: false, ellipsis: true });
};
