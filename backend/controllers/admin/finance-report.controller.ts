export {};
const Joi = require("joi");
const mongoose = require("mongoose");
const { defineHandler, ok, fail } = require("../../helpers/controller.helper");
const Payment = require("../../models/payment.model");
const Order = require("../../models/order.model");
const Expense = require("../../models/tour-expense.model");
const PartnerPayable = require("../../models/partner-payable.model");
const Partner = require("../../models/partner.model");
const Tour = require("../../models/tour.model");
const Departure = require("../../models/departure.model");
const DepartureOperations = require("../../models/departure-operations.model");
const { Refund } = require("../../models/operations.model");
const { contextDto } = require("../../src/helpers/dto");

const MAX_ROWS = 10000;

const parseDay = (value, offset = 0) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return null;
  const [year, month, day] = value.split("-").map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  )
    return null;
  return new Date(Date.UTC(year, month - 1, day + offset) - 7 * 60 * 60 * 1000);
};

const paymentDateFilter = (field, from, to) => ({
  $or: [
    { [field]: { $gte: from, $lt: to } },
    { [field]: null, updatedAt: { $gte: from, $lt: to } },
  ],
});

const sum = (rows, key) =>
  rows.reduce((total, row) => total + Number(row[key] || 0), 0);
const safeSum = (values) =>
  values.reduce((total, value) => total + Number(value || 0), 0);

const financePermission = defineHandler((req, res, next) => {
  if (
    !["finance-reconcile", "business-manage", "setting-manage"].some(
      (permission) => req.permissions.includes(permission),
    )
  ) {
    return fail(res, "Bạn không có quyền xem báo cáo tài chính.", 403);
  }
  next();
});
module.exports.financePermission = financePermission;

const readParams = (req) => {
  const { error, value } = Joi.object({
    from: Joi.string().required(),
    to: Joi.string().required(),
  }).validate({
    from: String(req.query.from || ""),
    to: String(req.query.to || ""),
  });
  if (error)
    throw Object.assign(new Error("Cần chọn ngày bắt đầu và kết thúc."), {
      statusCode: 400,
    });
  const from = parseDay(value.from);
  const to = parseDay(value.to, 1);
  if (!from || !to || from >= to) {
    throw Object.assign(new Error("Khoảng ngày không hợp lệ."), {
      statusCode: 400,
    });
  }
  if (to.getTime() - from.getTime() > 367 * 86400000) {
    throw Object.assign(new Error("Khoảng báo cáo tối đa là 366 ngày."), {
      statusCode: 400,
    });
  }
  return { from, to, fromText: value.from, toText: value.to };
};

const requireLimit = (rows, label) => {
  if (rows.length > MAX_ROWS) {
    throw Object.assign(
      new Error(
        `Kỳ báo cáo có quá ${MAX_ROWS.toLocaleString("vi-VN")} dòng ${label}. Hãy chia nhỏ khoảng ngày.`,
      ),
      { statusCode: 413 },
    );
  }
  return rows;
};

const buildReport = async (from, to) => {
  const paymentMatch = {
    status: "paid",
    ...paymentDateFilter("paidAt", from, to),
  };
  const refundMatch = {
    status: "completed",
    ...paymentDateFilter("completedAt", from, to),
  };
  const [
    payments,
    refunds,
    expenses,
    payables,
    customerBalances,
    partnerBalances,
    operationRows,
  ] = await Promise.all([
    Payment.find(paymentMatch)
      .select(
        "orderId reference provider amount status paidAt updatedAt createdAt",
      )
      .sort({ paidAt: 1, updatedAt: 1, _id: 1 })
      .limit(MAX_ROWS + 1)
      .lean(),
    Refund.find(refundMatch)
      .select("orderId amount status reference completedAt updatedAt createdAt")
      .sort({ completedAt: 1, updatedAt: 1, _id: 1 })
      .limit(MAX_ROWS + 1)
      .lean(),
    Expense.find({ deleted: false, incurredAt: { $gte: from, $lt: to } })
      .select("tourId title planned actual incurredAt")
      .sort({ incurredAt: 1, _id: 1 })
      .limit(MAX_ROWS + 1)
      .lean(),
    PartnerPayable.find({ "payments.at": { $gte: from, $lt: to } })
      .select("partnerId tourId reference amount paid dueAt payments")
      .lean(),
    Order.aggregate([
      { $match: { deleted: false, status: { $ne: "cancel" } } },
      {
        $addFields: {
          balance: {
            $max: [
              0,
              {
                $subtract: [
                  { $ifNull: ["$total", 0] },
                  { $ifNull: ["$paidAmount", 0] },
                ],
              },
            ],
          },
        },
      },
      { $match: { balance: { $gt: 0 } } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          amount: { $sum: "$balance" },
          overdueCount: {
            $sum: { $cond: [{ $lt: ["$balanceDueAt", new Date()] }, 1, 0] },
          },
          overdueAmount: {
            $sum: {
              $cond: [{ $lt: ["$balanceDueAt", new Date()] }, "$balance", 0],
            },
          },
        },
      },
    ]),
    PartnerPayable.aggregate([
      {
        $addFields: {
          balance: {
            $max: [0, { $subtract: ["$amount", { $ifNull: ["$paid", 0] }] }],
          },
        },
      },
      { $match: { balance: { $gt: 0 } } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          amount: { $sum: "$balance" },
          overdueCount: {
            $sum: { $cond: [{ $lt: ["$dueAt", new Date()] }, 1, 0] },
          },
          overdueAmount: {
            $sum: { $cond: [{ $lt: ["$dueAt", new Date()] }, "$balance", 0] },
          },
        },
      },
    ]),
    DepartureOperations.find({
      "settlement.status": "confirmed",
      "settlement.confirmedAt": { $gte: from, $lt: to },
    })
      .select("departureId settlement")
      .sort({ "settlement.confirmedAt": 1, departureId: 1 })
      .limit(MAX_ROWS + 1)
      .lean(),
  ]);

  requireLimit(payments, "giao dịch thu");
  requireLimit(refunds, "giao dịch hoàn");
  requireLimit(expenses, "chi phí");
  requireLimit(operationRows, "quyết toán chuyến");

  const orderIds = [
    ...new Set([...payments, ...refunds].map((row) => String(row.orderId))),
  ];
  const orders = orderIds.length
    ? await Order.find({ _id: { $in: orderIds } })
        .select("code total paidAmount items subTotal")
        .lean()
    : [];
  const orderById = new Map<string, { code?: string }>(
    orders.map(
      (order) => [String(order._id), order] as [string, { code?: string }],
    ),
  );

  const payableTransactions = payables.flatMap((payable) =>
    (payable.payments || [])
      .filter((payment) => payment.at && payment.at >= from && payment.at < to)
      .map((payment) => ({
        at: payment.at,
        reference: payment.reference || "",
        payableReference: payable.reference,
        partnerId: String(payable.partnerId),
        tourId: String(payable.tourId),
        amount: Number(payment.amount || 0),
      })),
  );
  requireLimit(payableTransactions, "lần chi đối tác");

  const payablePartnerIds = [
    ...new Set(payableTransactions.map((item) => item.partnerId)),
  ];
  const payableTourIds = [
    ...new Set([
      ...expenses.map((item) => String(item.tourId)),
      ...payableTransactions.map((item) => item.tourId),
    ]),
  ];
  const departureIds = operationRows.map((item) => item.departureId);
  const [partners, departures] = await Promise.all([
    payablePartnerIds.length
      ? Partner.find({ _id: { $in: payablePartnerIds } })
          .select("name")
          .lean()
      : [],
    departureIds.length
      ? Departure.find({ _id: { $in: departureIds } })
          .select("tourId departureDate")
          .lean()
      : [],
  ]);
  const settlementTourIds = departures.map((item) => String(item.tourId));
  const allTourIds = [...new Set([...payableTourIds, ...settlementTourIds])];
  const tours = allTourIds.length
    ? await Tour.find({ _id: { $in: allTourIds } })
        .select("name")
        .lean()
    : [];
  const partnerName = new Map<string, string>(
    partners.map(
      (item) => [String(item._id), item.name || "Đối tác"] as [string, string],
    ),
  );
  const tourName = new Map<string, string>(
    tours.map(
      (item) => [String(item._id), item.name || "Tour"] as [string, string],
    ),
  );
  const departureById = new Map<
    string,
    { departureDate?: Date; tourId?: string }
  >(
    departures.map(
      (item) =>
        [String(item._id), item] as [
          string,
          { departureDate?: Date; tourId?: string },
        ],
    ),
  );

  const incomingByProvider = new Map();
  for (const payment of payments) {
    const provider = payment.provider || "khác";
    const row = incomingByProvider.get(provider) || {
      provider,
      count: 0,
      amount: 0,
    };
    row.count += 1;
    row.amount += Number(payment.amount || 0);
    incomingByProvider.set(provider, row);
  }

  const settlementOrders = operationRows.flatMap(
    (row) => row.settlement?.orders || [],
  );
  const settlementOrderIds = [
    ...new Set(
      settlementOrders
        .map((row) => String(row.orderId || ""))
        .filter((id) => mongoose.isValidObjectId(id)),
    ),
  ];
  const [allPayments, allRefunds, settlementOrderDocs] =
    settlementOrderIds.length
      ? await Promise.all([
          Payment.aggregate([
            {
              $match: {
                status: "paid",
                orderId: {
                  $in: settlementOrderIds.map(
                    (id) => new mongoose.Types.ObjectId(id),
                  ),
                },
              },
            },
            { $group: { _id: "$orderId", amount: { $sum: "$amount" } } },
          ]),
          Refund.aggregate([
            {
              $match: {
                status: "completed",
                orderId: {
                  $in: settlementOrderIds.map(
                    (id) => new mongoose.Types.ObjectId(id),
                  ),
                },
              },
            },
            { $group: { _id: "$orderId", amount: { $sum: "$amount" } } },
          ]),
          Order.find({ _id: { $in: settlementOrderIds } })
            .select("subTotal")
            .lean(),
        ])
      : [[], [], []];
  const paymentSumByOrder = new Map<string, number>(
    allPayments.map(
      (row) => [String(row._id), Number(row.amount || 0)] as [string, number],
    ),
  );
  const refundSumByOrder = new Map<string, number>(
    allRefunds.map(
      (row) => [String(row._id), Number(row.amount || 0)] as [string, number],
    ),
  );
  const subtotalByOrder = new Map<string, number>(
    settlementOrderDocs.map(
      (row) => [String(row._id), Number(row.subTotal || 0)] as [string, number],
    ),
  );
  const ledgerByDeparture = new Map<string, number>();
  for (const operation of operationRows) {
    const departureId = String(operation.departureId);
    let collected = 0;
    let refunded = 0;
    for (const item of operation.settlement?.orders || []) {
      const orderId = String(item.orderId || "");
      const subTotal = subtotalByOrder.get(orderId) || 0;
      const gross = Number(item.gross || 0);
      const ratio = subTotal > 0 ? gross / subTotal : 0;
      collected += Number(paymentSumByOrder.get(orderId) || 0) * ratio;
      refunded += Number(refundSumByOrder.get(orderId) || 0) * ratio;
    }
    ledgerByDeparture.set(departureId, Math.round(collected - refunded));
  }

  const settlementRows = operationRows.map((operation) => {
    const departureId = String(operation.departureId);
    const departure = departureById.get(departureId);
    const settledRevenue = Number(operation.settlement?.revenue || 0);
    const ledgerRevenue = Number(ledgerByDeparture.get(departureId) || 0);
    return {
      departureId,
      departureDate: departure?.departureDate || null,
      confirmedAt: operation.settlement?.confirmedAt || null,
      tourName:
        tourName.get(String(departure?.tourId || "")) || "Tour chưa xác định",
      orderCount: Number(operation.settlement?.orderCount || 0),
      settledRevenue,
      ledgerRevenue,
      difference: settledRevenue - ledgerRevenue,
      actualExpenses: Number(operation.settlement?.actualExpenses || 0),
      settledProfit: Number(operation.settlement?.profit || 0),
    };
  });

  const paymentRows = payments.map((payment) => ({
    at: payment.paidAt || payment.updatedAt || payment.createdAt,
    reference: payment.reference,
    provider: payment.provider,
    amount: Number(payment.amount || 0),
    orderCode: orderById.get(String(payment.orderId))?.code || "Đơn cũ",
  }));
  const refundRows = refunds.map((refund) => ({
    at: refund.completedAt || refund.updatedAt || refund.createdAt,
    reference: refund.reference || "",
    amount: Number(refund.amount || 0),
    orderCode: orderById.get(String(refund.orderId))?.code || "Đơn cũ",
  }));
  const expenseRows = expenses.map((expense) => ({
    at: expense.incurredAt,
    tourName: tourName.get(String(expense.tourId)) || "Tour đã xóa",
    title: expense.title || "Chi phí",
    planned: Number(expense.planned || 0),
    actual: Number(expense.actual || 0),
  }));
  const payableRows = payableTransactions.map((item) => ({
    ...item,
    partnerName: partnerName.get(item.partnerId) || "Đối tác đã xóa",
    tourName: tourName.get(item.tourId) || "Tour đã xóa",
  }));

  const received = safeSum(paymentRows.map((row) => row.amount));
  const refunded = safeSum(refundRows.map((row) => row.amount));
  const plannedExpenses = safeSum(expenseRows.map((row) => row.planned));
  const actualExpenses = safeSum(expenseRows.map((row) => row.actual));
  const partnerPaid = safeSum(payableRows.map((row) => row.amount));
  const customerBalance = customerBalances[0] || {};
  const partnerBalance = partnerBalances[0] || {};

  return {
    summary: {
      received,
      refunded,
      netReceived: received - refunded,
      paymentCount: paymentRows.length,
      refundCount: refundRows.length,
      plannedExpenses,
      actualExpenses,
      recordedProfit: received - refunded - actualExpenses,
      partnerPaid,
      partnerPaymentCount: payableRows.length,
      settlementCount: settlementRows.length,
      settledRevenue: safeSum(settlementRows.map((row) => row.settledRevenue)),
      settlementProfit: safeSum(settlementRows.map((row) => row.settledProfit)),
      settlementDifferenceCount: settlementRows.filter(
        (row) => row.difference !== 0,
      ).length,
      customerReceivable: Number(customerBalance.amount || 0),
      customerReceivableCount: Number(customerBalance.count || 0),
      customerOverdue: Number(customerBalance.overdueAmount || 0),
      customerOverdueCount: Number(customerBalance.overdueCount || 0),
      partnerPayable: Number(partnerBalance.amount || 0),
      partnerPayableCount: Number(partnerBalance.count || 0),
      partnerOverdue: Number(partnerBalance.overdueAmount || 0),
      partnerOverdueCount: Number(partnerBalance.overdueCount || 0),
    },
    incomingByProvider: [...incomingByProvider.values()].sort(
      (a, b) => b.amount - a.amount,
    ),
    payments: paymentRows,
    refunds: refundRows,
    expenses: expenseRows,
    partnerPayments: payableRows,
    settlements: settlementRows,
  };
};

const loadReport = async (req) => {
  const period = readParams(req);
  const report = await buildReport(period.from, period.to);
  return { ...period, report };
};

module.exports.getList = defineHandler(async (req, res) => {
  try {
    const { fromText, toText, report } = await loadReport(req);
    ok(res, {
      ...contextDto({ account: req.account, permissions: req.permissions }),
      period: { from: fromText, to: toText },
      ...report,
    });
  } catch (error) {
    fail(
      res,
      error.message || "Không tải được báo cáo dòng tiền.",
      error.statusCode || 400,
    );
  }
});

module.exports.getExport = defineHandler(async (req, res) => {
  try {
    const { fromText, toText, report } = await loadReport(req);
    const subtitle = `Kỳ: ${fromText} – ${toText} · Tiền theo giao dịch thành công/hoàn tất; công nợ là số dư hiện tại`;
    const excel =
      await require("../../helpers/excel-report.helper").createWorkbook({
        sheets: [
          {
            name: "Tổng quan",
            title: "BÁO CÁO DÒNG TIỀN VÀ ĐỐI SOÁT",
            subtitle,
            columns: [
              { key: "metric", header: "Chỉ tiêu", type: "text", width: 48 },
              {
                key: "value",
                header: "Giá trị (VND)",
                type: "money",
                width: 25,
              },
              { key: "count", header: "Số lượng", type: "integer", width: 18 },
            ],
            rows: [
              {
                metric: "Tiền thu thành công trong kỳ",
                value: report.summary.received,
                count: report.summary.paymentCount,
              },
              {
                metric: "Tiền hoàn đã hoàn tất trong kỳ",
                value: report.summary.refunded,
                count: report.summary.refundCount,
              },
              {
                metric: "Thu ròng trong kỳ",
                value: report.summary.netReceived,
              },
              {
                metric: "Chi phí ghi nhận — dự toán",
                value: report.summary.plannedExpenses,
              },
              {
                metric: "Chi phí ghi nhận — thực tế",
                value: report.summary.actualExpenses,
              },
              {
                metric: "Thu ròng trừ chi phí ghi nhận",
                value: report.summary.recordedProfit,
              },
              {
                metric: "Đã chi qua công nợ đối tác trong kỳ",
                value: report.summary.partnerPaid,
                count: report.summary.partnerPaymentCount,
              },
              {
                metric: "Dư nợ khách hàng hiện tại",
                value: report.summary.customerReceivable,
                count: report.summary.customerReceivableCount,
              },
              {
                metric: "Trong đó quá hạn",
                value: report.summary.customerOverdue,
                count: report.summary.customerOverdueCount,
              },
              {
                metric: "Dư phải trả đối tác hiện tại",
                value: report.summary.partnerPayable,
                count: report.summary.partnerPayableCount,
              },
              {
                metric: "Trong đó quá hạn",
                value: report.summary.partnerOverdue,
                count: report.summary.partnerOverdueCount,
              },
              {
                metric: "Doanh thu snapshot chuyến xác nhận trong kỳ",
                value: report.summary.settledRevenue,
                count: report.summary.settlementCount,
              },
              {
                metric: "Lợi nhuận theo snapshot chuyến",
                value: report.summary.settlementProfit,
              },
              {
                metric: "Snapshot lệch transaction ledger",
                value: report.summary.settlementDifferenceCount,
              },
            ],
          },
          {
            name: "Thu và hoàn",
            title: "GIAO DỊCH THU VÀ HOÀN TIỀN",
            subtitle,
            columns: [
              { key: "at", header: "Thời điểm", type: "date", width: 22 },
              { key: "kind", header: "Loại", type: "text", width: 16 },
              {
                key: "reference",
                header: "Mã tham chiếu",
                type: "text",
                width: 32,
              },
              { key: "orderCode", header: "Mã đơn", type: "text", width: 24 },
              { key: "provider", header: "Kênh thu", type: "text", width: 18 },
              {
                key: "amount",
                header: "Số tiền (VND)",
                type: "money",
                width: 24,
              },
            ],
            rows: [
              ...report.payments.map((row) => ({ ...row, kind: "Thu" })),
              ...report.refunds.map((row) => ({
                ...row,
                kind: "Hoàn",
                provider: "",
              })),
            ].sort(
              (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
            ),
          },
          {
            name: "Chi phí và chi đối tác",
            title: "CHI PHÍ GHI NHẬN VÀ CÁC LẦN CHI ĐỐI TÁC",
            subtitle:
              "Hai nhóm tách riêng để không cộng trùng chi phí ghi nhận với khoản đã chi qua công nợ.",
            columns: [
              { key: "at", header: "Ngày", type: "date", width: 20 },
              { key: "kind", header: "Loại", type: "text", width: 26 },
              { key: "tourName", header: "Tour", type: "text", width: 34 },
              {
                key: "title",
                header: "Nội dung/Đối tác",
                type: "text",
                width: 36,
              },
              {
                key: "reference",
                header: "Chứng từ chi",
                type: "text",
                width: 26,
              },
              {
                key: "planned",
                header: "Dự toán (VND)",
                type: "money",
                width: 22,
              },
              {
                key: "actual",
                header: "Thực tế ghi nhận (VND)",
                type: "money",
                width: 26,
              },
              {
                key: "amount",
                header: "Đã chi (VND)",
                type: "money",
                width: 22,
              },
            ],
            rows: [
              ...report.expenses.map((row) => ({
                ...row,
                kind: "Chi phí ghi nhận",
                title: row.title,
                reference: "",
                amount: 0,
              })),
              ...report.partnerPayments.map((row) => ({
                ...row,
                kind: "Thanh toán đối tác",
                title: row.partnerName,
                planned: 0,
                actual: 0,
              })),
            ].sort(
              (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
            ),
          },
          {
            name: "Đối soát chuyến",
            title: "SNAPSHOT QUYẾT TOÁN VÀ GIAO DỊCH NGUỒN",
            subtitle:
              "Chênh lệch chỉ là cảnh báo đối chiếu; snapshot đã xác nhận không bị thay đổi.",
            columns: [
              {
                key: "departureDate",
                header: "Ngày khởi hành",
                type: "date",
                width: 20,
              },
              { key: "tourName", header: "Tour", type: "text", width: 34 },
              {
                key: "confirmedAt",
                header: "Ngày xác nhận",
                type: "date",
                width: 22,
              },
              {
                key: "orderCount",
                header: "Số đơn",
                type: "integer",
                width: 14,
              },
              {
                key: "settledRevenue",
                header: "Doanh thu snapshot",
                type: "money",
                width: 24,
              },
              {
                key: "ledgerRevenue",
                header: "Thu ròng theo giao dịch",
                type: "money",
                width: 26,
              },
              {
                key: "difference",
                header: "Chênh lệch",
                type: "money",
                width: 22,
              },
              {
                key: "actualExpenses",
                header: "Chi phí snapshot",
                type: "money",
                width: 23,
              },
              {
                key: "settledProfit",
                header: "Lợi nhuận snapshot",
                type: "money",
                width: 24,
              },
            ],
            rows: report.settlements,
            totals: {
              tourName: "TỔNG CỘNG",
              settledRevenue: report.summary.settledRevenue,
              difference: sum(report.settlements, "difference"),
              actualExpenses: sum(report.settlements, "actualExpenses"),
              settledProfit: report.summary.settlementProfit,
            },
          },
        ],
      });
    res.type(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.set(
      "Content-Disposition",
      `attachment; filename="bao-cao-dong-tien-${fromText}-den-${toText}.xlsx"`,
    );
    res.send(excel);
  } catch (error) {
    fail(
      res,
      error.message || "Không xuất được báo cáo dòng tiền.",
      error.statusCode || 400,
    );
  }
});
