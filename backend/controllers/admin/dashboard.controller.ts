export {};
const responseHelper = require("../../helpers/response.helper");
const Order = require("../../models/order.model");

const workflowSummary = async (permissions: string[] = []) => {
  const now = new Date();
  const canViewOperations = permissions.includes("operations-manage") ||
    permissions.includes("setting-manage");
  const canViewBusiness = permissions.includes("business-manage") ||
    permissions.includes("setting-manage");
  const Complaint = require("../../models/complaint.model");
  const ReviewCareCase = require("../../models/review-care-case.model");
  const TourWaitlist = require("../../models/tour-waitlist.model");
  const GuideFeedback = require("../../models/guide-feedback.model");
  const Customer = require("../../models/operations.model").Customer;
  const [complaints, reviewCare, waitlist, crmStages, guideFeedback] = await Promise.all([
    canViewOperations
      ? Complaint.aggregate([
          { $match: { isDemo: { $ne: true } } },
          {
            $group: {
              _id: null,
              open: {
                $sum: {
                  $cond: [{ $in: ["$status", ["pending", "processing"]] }, 1, 0]
                }
              },
              overdue: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $in: ["$status", ["pending", "processing"]] },
                        { $lt: ["$dueAt", now] }
                      ]
                    },
                    1,
                    0
                  ]
                }
              },
              urgent: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $in: ["$status", ["pending", "processing"]] },
                        { $eq: ["$priority", "urgent"] }
                      ]
                    },
                    1,
                    0
                  ]
                }
              }
            }
          }
        ])
      : Promise.resolve([]),
    canViewOperations
      ? ReviewCareCase.aggregate([
          { $match: { isDemo: { $ne: true } } },
          {
            $group: {
              _id: null,
              open: {
                $sum: {
                  $cond: [{ $in: ["$status", ["new", "in_progress"]] }, 1, 0]
                }
              },
              overdue: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $in: ["$status", ["new", "in_progress"]] },
                        { $lt: ["$dueAt", now] }
                      ]
                    },
                    1,
                    0
                  ]
                }
              }
            }
          }
        ])
      : Promise.resolve([]),
    canViewBusiness
      ? TourWaitlist.aggregate([
          { $match: { isDemo: { $ne: true } } },
          { $group: { _id: "$status", count: { $sum: 1 } } }
        ])
      : Promise.resolve([]),
    canViewOperations
      ? Customer.aggregate([
          { $match: { isDemo: { $ne: true } } },
          {
            $group: {
              _id: { $ifNull: ["$pipelineStage", "lead"] },
              count: { $sum: 1 },
              followUpsDue: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$followUpStatus", "pending"] },
                        { $lte: ["$followUpAt", now] }
                      ]
                    },
                    1,
                    0
                  ]
                }
              }
            }
          }
        ])
      : Promise.resolve([]),
    canViewOperations
      ? GuideFeedback.aggregate([
          { $match: { isDemo: { $ne: true }, status: "published" } },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              averageRating: { $avg: "$rating" },
              lowRating: {
                $sum: { $cond: [{ $lte: ["$rating", 2] }, 1, 0] }
              }
            }
          }
        ])
      : Promise.resolve([])
  ]);
  const pipeline: Record<string, number> = {};
  let followUpsDue = 0;
  for(const item of crmStages) {
    pipeline[String(item._id || "lead")] = item.count || 0;
    followUpsDue += item.followUpsDue || 0;
  }
  const waitlistCounts = Object.fromEntries(waitlist.map(item => [item._id, item.count]));
  const complaintSummary = complaints[0] || {};
  const reviewCareSummary = reviewCare[0] || {};
  const guideFeedbackSummary = guideFeedback[0] || {};
  return {
    complaints: {
      open: complaintSummary.open || 0,
      overdue: complaintSummary.overdue || 0,
      urgent: complaintSummary.urgent || 0
    },
    reviewCare: {
      open: reviewCareSummary.open || 0,
      overdue: reviewCareSummary.overdue || 0
    },
    crm: { followUpsDue, pipeline },
    waitlist: {
      waiting: waitlistCounts.waiting || 0,
      offered: waitlistCounts.offered || 0,
      contacted: waitlistCounts.contacted || 0
    },
    guideFeedback: {
      total: guideFeedbackSummary.total || 0,
      averageRating: guideFeedbackSummary.averageRating || 0,
      lowRating: guideFeedbackSummary.lowRating || 0
    }
  };
};

const executiveSummary = async (permissions: string[] = [], visibleCategories: string[] = []) => {
  const now = new Date();
  const dayStart = require("moment")(now).startOf("day").toDate();
  const thirtyDaysAgo = new Date(+now - 30 * 86400000);
  const canViewOperations = permissions.includes("operations-manage") || permissions.includes("setting-manage");
  const canViewBusiness = permissions.includes("business-manage") || permissions.includes("setting-manage");
  const canViewFinance = canViewBusiness || permissions.includes("finance-reconcile");
  const Tour = require("../../models/tour.model");
  const Departure = require("../../models/departure.model");
  const DepartureOperations = require("../../models/departure-operations.model");
  const SalesQuote = require("../../models/sales-quote.model");
  const Account = require("../../models/account-admin.model");
  const Complaint = require("../../models/complaint.model");
  const ReviewCareCase = require("../../models/review-care-case.model");
  const Customer = require("../../models/operations.model").Customer;
  const activeOrderMatch = {
    deleted: false,
    status: { $ne: "cancel" },
    $or: [
      { paymentStatus: "paid" },
      { paymentStatus: "unpaid", reservationExpiresAt: { $gt: now } }
    ]
  };

  const [topTours, customerGroups, salesRows, profitRows, futureSales, tourInventory, departures] = await Promise.all([
    canViewBusiness ? Order.aggregate([
      { $match: { deleted: false, paymentStatus: "paid", status: { $ne: "cancel" } } },
      { $unwind: "$items" },
      { $group: {
        _id: { tourId: "$items.tourId", orderId: "$_id" },
        name: { $first: "$items.name" },
        passengers: { $sum: { $add: ["$items.quantityAdult", "$items.quantityChildren", "$items.quantityBaby"] } }
      } },
      { $group: {
        _id: "$_id.tourId",
        name: { $first: "$name" },
        passengers: { $sum: "$passengers" },
        orderCount: { $sum: 1 }
      } },
      { $sort: { passengers: -1, orderCount: -1, _id: 1 } },
      { $limit: 5 }
    ]) : Promise.resolve([]),
    canViewBusiness ? Order.aggregate([
      { $match: { deleted: false, paymentStatus: "paid", status: { $ne: "cancel" } } },
      { $addFields: {
        paidAtEffective: { $ifNull: ["$paidAt", "$createdAt"] },
        customerKey: { $cond: [{ $and: [{ $ne: ["$customerId", null] }, { $ne: ["$customerId", ""] }] }, "$customerId", "$phone"] }
      } },
      { $group: {
        _id: "$customerKey",
        orders: { $sum: 1 },
        firstPaidAt: { $min: "$paidAtEffective" },
        lastPaidAt: { $max: "$paidAtEffective" }
      } }
    ]) : Promise.resolve([]),
    canViewBusiness ? SalesQuote.aggregate([
      { $match: { createdBy: { $nin: ["", null] } } },
      { $group: {
        _id: "$createdBy",
        quotes: { $sum: 1 },
        converted: { $sum: { $cond: [{ $eq: ["$status", "converted"] }, 1, 0] } },
        convertedValue: { $sum: { $cond: [{ $eq: ["$status", "converted"] }, "$total", 0] } }
      } },
      { $sort: { converted: -1, quotes: -1, _id: 1 } },
      { $limit: 10 }
    ]) : Promise.resolve([]),
    canViewFinance ? DepartureOperations.aggregate([
      { $match: { status: "closed", "settlement.status": "confirmed" } },
      { $group: {
        _id: null,
        settledDepartures: { $sum: 1 },
        revenue: { $sum: { $ifNull: ["$settlement.revenue", 0] } },
        actualExpenses: { $sum: { $ifNull: ["$settlement.actualExpenses", 0] } },
        profit: { $sum: { $ifNull: ["$settlement.profit", 0] } }
      } }
    ]) : Promise.resolve([]),
    canViewBusiness ? Order.aggregate([
      { $match: { ...activeOrderMatch, "items.departureDate": { $gte: dayStart } } },
      { $unwind: "$items" },
      { $match: { "items.departureDate": { $gte: dayStart } } },
      { $group: {
        _id: {
          tourId: "$items.tourId",
          departureId: { $ifNull: ["$items.departureId", ""] }
        },
        passengers: { $sum: { $add: ["$items.quantityAdult", "$items.quantityChildren", "$items.quantityBaby"] } }
      } }
    ]) : Promise.resolve([]),
    canViewBusiness ? Tour.find({
      deleted: false,
      status: "active",
      category: { $in: visibleCategories },
      managedDepartures: { $ne: true },
      departureDate: { $gte: dayStart }
    }).select("name stockAdult stockChildren stockBaby departureDate").lean() : Promise.resolve([]),
    canViewBusiness ? Departure.find({ status: "active", departureDate: { $gte: dayStart } })
      .select("tourId departureDate stockAdult stockChildren stockBaby").lean() : Promise.resolve([])
  ]);

  const customerMix = { newCustomers30Days: 0, returningCustomers30Days: 0 };
  for(const customer of customerGroups) {
    const first = new Date(customer.firstPaidAt);
    const last = new Date(customer.lastPaidAt);
    if(first >= thirtyDaysAgo && last <= now) customerMix.newCustomers30Days += 1;
    else if(customer.orders > 1 && first < thirtyDaysAgo && last >= thirtyDaysAgo && last <= now) {
      customerMix.returningCustomers30Days += 1;
    }
  }

  const salesByInventory = new Map<string, number>(futureSales.map(item => [
    String(item._id.tourId) + ":" + String(item._id.departureId || ""),
    Number(item.passengers) || 0
  ] as [string, number]));
  const departureById = new Map<string, any>(departures.map(item => [String(item._id), item] as [string, any]));
  const managedTours = await Tour.find({
    _id: { $in: departures.map(item => item.tourId) },
    deleted: false,
    status: "active",
    category: { $in: visibleCategories }
  })
    .select("_id category").lean();
  const allowedTourIds = new Set(managedTours
    .filter(item => visibleCategories.includes(String(item.category)))
    .map(item => String(item._id)));
  const inventory = [];
  for(const tour of tourInventory) {
    inventory.push({
      key: String(tour._id) + ":",
      remaining: (Number(tour.stockAdult) || 0) + (Number(tour.stockChildren) || 0) + (Number(tour.stockBaby) || 0)
    });
  }
  for(const departure of departureById.values()) {
    if(!allowedTourIds.has(String(departure.tourId))) continue;
    inventory.push({
      key: String(departure.tourId) + ":" + String(departure._id),
      remaining: (Number(departure.stockAdult) || 0) + (Number(departure.stockChildren) || 0) + (Number(departure.stockBaby) || 0)
    });
  }
  let soldPassengers = 0;
  let calculatedCapacity = 0;
  for(const item of inventory) {
    const sold = salesByInventory.get(item.key) || 0;
    soldPassengers += sold;
    calculatedCapacity += item.remaining + sold;
  }

  let salesStaff: any[] = [];
  if(salesRows.length) {
    const accounts = await Account.find({ _id: { $in: salesRows.map(item => item._id) }, deleted: false })
      .select("fullName").lean();
    const names = new Map(accounts.map(item => [String(item._id), item.fullName]));
    salesStaff = salesRows.map(item => ({
      accountId: String(item._id),
      name: names.get(String(item._id)) || "Nhân viên đã xóa",
      quotes: item.quotes || 0,
      converted: item.converted || 0,
      conversionRate: item.quotes ? Math.round(item.converted * 10000 / item.quotes) / 100 : 0,
      convertedValue: item.convertedValue || 0
    }));
  }

  const actions: any[] = [];
  const [complaintActions, reviewActions, followUps, waitlistOffers] = await Promise.all([
    canViewOperations ? Complaint.find({ isDemo: { $ne: true }, status: { $in: ["pending", "processing"] } })
      .select("subject dueAt priority").sort({ dueAt: 1 }).limit(5).lean() : Promise.resolve([]),
    canViewOperations ? ReviewCareCase.find({ isDemo: { $ne: true }, status: { $in: ["new", "in_progress"] } })
      .select("targetTitle dueAt priority").sort({ dueAt: 1 }).limit(5).lean() : Promise.resolve([]),
    canViewOperations ? Customer.find({ isDemo: { $ne: true }, followUpStatus: "pending", followUpAt: { $lte: now } })
      .select("followUpAt").sort({ followUpAt: 1 }).limit(5).lean() : Promise.resolve([]),
    canViewBusiness ? require("../../models/tour-waitlist.model").find({ isDemo: { $ne: true }, status: "offered" })
      .select("tourNameSnapshot offerExpiresAt").sort({ offerExpiresAt: 1 }).limit(5).lean() : Promise.resolve([])
  ]);
  for(const item of complaintActions) actions.push({
    type: "complaint", title: item.subject || "Xử lý khiếu nại", dueAt: item.dueAt || null,
    priority: item.dueAt && new Date(item.dueAt) <= now ? "urgent" : item.priority || "normal",
    href: "/admin/operations/list"
  });
  for(const item of reviewActions) actions.push({
    type: "review-care", title: "Chăm sóc đánh giá: " + (item.targetTitle || "Tour"), dueAt: item.dueAt || null,
    priority: item.dueAt && new Date(item.dueAt) <= now ? "urgent" : item.priority || "normal",
    href: "/admin/review/care"
  });
  for(const item of followUps) actions.push({
    type: "crm", title: "Gọi lại khách hàng tiềm năng", dueAt: item.followUpAt || null,
    priority: "high", href: "/admin/operations/list"
  });
  for(const item of waitlistOffers) actions.push({
    type: "waitlist", title: "Xác nhận giữ chỗ: " + (item.tourNameSnapshot || "Tour"), dueAt: item.offerExpiresAt || null,
    priority: "high", href: "/admin/business/waitlist"
  });
  actions.sort((a, b) => new Date(a.dueAt || 8640000000000000).getTime() - new Date(b.dueAt || 8640000000000000).getTime());

  const upcomingDepartures: any[] = [];
  if(canViewBusiness) {
    const tourIds = [...new Set([...tourInventory.map(item => String(item._id)), ...departures.map(item => String(item.tourId))])];
    const tours = await Tour.find({ _id: { $in: tourIds }, category: { $in: visibleCategories } })
      .select("name status").lean();
    const names = new Map(tours.map(item => [String(item._id), item.name]));
    for(const departure of departures) {
      if(!allowedTourIds.has(String(departure.tourId))) continue;
      upcomingDepartures.push({
        tourName: names.get(String(departure.tourId)) || "Tour đã xóa",
        departureDate: departure.departureDate,
        remainingSeats: (Number(departure.stockAdult) || 0) + (Number(departure.stockChildren) || 0) + (Number(departure.stockBaby) || 0)
      });
    }
    for(const tour of tourInventory) {
      upcomingDepartures.push({
        tourName: tour.name,
        departureDate: tour.departureDate,
        remainingSeats: (Number(tour.stockAdult) || 0) + (Number(tour.stockChildren) || 0) + (Number(tour.stockBaby) || 0)
      });
    }
    upcomingDepartures.sort((a, b) => +new Date(a.departureDate) - +new Date(b.departureDate));
  }

  return {
    settledFinance: canViewFinance ? profitRows[0] || { settledDepartures: 0, revenue: 0, actualExpenses: 0, profit: 0 } : null,
    tourFill: canViewBusiness ? {
      soldPassengers,
      capacity: calculatedCapacity,
      rate: calculatedCapacity ? Math.round(soldPassengers * 10000 / calculatedCapacity) / 100 : 0
    } : null,
    topTours: canViewBusiness ? topTours.map(item => ({
      tourId: String(item._id), name: item.name || "Tour đã xóa", passengers: item.passengers || 0, orderCount: item.orderCount || 0
    })) : [],
    customers: canViewBusiness ? customerMix : null,
    salesStaff: canViewBusiness ? salesStaff : [],
    upcomingDepartures: canViewBusiness ? upcomingDepartures.slice(0, 8) : [],
    actions: actions.slice(0, 12)
  };
};

module.exports.dashboard = async (req: TourRequest, res: TourResponse) => {
  const visibleCategories = await require("../../helpers/category.helper")
    .visibleIds();
  const [totals] = await Order.aggregate([{
      $match: {
        deleted: false
      }
    },
    {
      $group: {
        _id: null,
        totalOrder: {
          $sum: 1
        },
        totalRevenue: {
          $sum: {
            $cond: [{
              $and: [{
                $eq: ["$paymentStatus", "paid"]
              }, {
                $ne: ["$status", "cancel"]
              }]
            }, "$total", 0]
          }
        },
        pendingOrders: {
          $sum: {
            $cond: [{
              $eq: ["$status", "initial"]
            }, 1, 0]
          }
        },
        doneOrders: {
          $sum: {
            $cond: [{
              $eq: ["$status", "done"]
            }, 1, 0]
          }
        },
        cancelledOrders: {
          $sum: {
            $cond: [{
              $eq: ["$status", "cancel"]
            }, 1, 0]
          }
        }
      }
    }
  ]);
  const overview: Record<string, any> = {
    totalOrder: 0,
    totalRevenue: 0,
    pendingOrders: 0,
    doneOrders: 0,
    cancelledOrders: 0,
    ...totals
  };
  overview.activeTours = await require("../../models/tour.model")
    .countDocuments({
      deleted: false,
      status: "active",
      category: {
        $in: visibleCategories
      },
      departureDate: {
        $gte: require("moment")()
          .startOf("day")
          .toDate()
      },
      $or: [{
        stockAdult: {
          $gt: 0
        }
      }, {
        stockChildren: {
          $gt: 0
        }
      }, {
        stockBaby: {
          $gt: 0
        }
      }]
    });

  const summary = await workflowSummary(req.permissions || []);
  const executive = await executiveSummary(req.permissions || [], visibleCategories);

  responseHelper.page(req, res, "admin/pages/dashboard", {
    pageTitle: "Tổng quan",
    overview: overview,
    workflowSummary: summary,
    executiveSummary: executive,
    recentOrders: req.permissions.includes("order-view") ? await Order.find({
        deleted: false
      })
      .sort({
        createdAt: -1
      })
      .limit(5) : [],
    statusList: require("../../config/variable.config")
      .statusList,
    moment: require("moment")
  });
}

module.exports.exportDashboard = async (req: TourRequest, res: TourResponse) => {
  const permissions = req.permissions || [];
  const visibleCategories = await require("../../helpers/category.helper").visibleIds();
  const executive = await executiveSummary(permissions, visibleCategories);
  const [totals] = await Order.aggregate([
    { $match: { deleted: false } },
    { $group: {
      _id: null,
      orders: { $sum: 1 },
      revenue: { $sum: { $cond: [{ $and: [{ $eq: ["$paymentStatus", "paid"] }, { $ne: ["$status", "cancel"] }] }, "$total", 0] } }
    } }
  ]);
  const exportedAt = new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  const finance = executive.settledFinance;
  const fill = executive.tourFill;
  const sheets: any[] = [{
    name: "Tổng quan",
    title: "DASHBOARD QUẢN TRỊ TOUR DU LỊCH",
    subtitle: "Tổng hợp tại thời điểm " + exportedAt + " · Tệp hồ sơ mẫu không tính vào KPI nghiệp vụ",
    columns: [
      { key: "metric", header: "Chỉ tiêu", type: "text", width: 42 },
      { key: "value", header: "Giá trị", type: "text", width: 28 }
    ],
    rows: [
      { metric: "Tổng đơn chưa xóa", value: Number(totals?.orders || 0) },
      { metric: "Doanh thu đã thanh toán (VND)", value: Number(totals?.revenue || 0) },
      ...(finance ? [
        { metric: "Doanh thu quyết toán (VND)", value: Number(finance.revenue || 0) },
        { metric: "Chi phí thực tế đã quyết toán (VND)", value: Number(finance.actualExpenses || 0) },
        { metric: "Lợi nhuận quyết toán (VND)", value: Number(finance.profit || 0) },
        { metric: "Số chuyến đã quyết toán", value: Number(finance.settledDepartures || 0) }
      ] : []),
      ...(fill ? [
        { metric: "Tỷ lệ lấp đầy lịch đang mở (%)", value: Number(fill.rate || 0) },
        { metric: "Khách đã đặt trên lịch sắp khởi hành", value: Number(fill.soldPassengers || 0) },
        { metric: "Sức chứa tính từ tồn hiện tại và đơn đang giữ", value: Number(fill.capacity || 0) }
      ] : []),
      ...(executive.customers ? [
        { metric: "Khách mới trong 30 ngày", value: executive.customers.newCustomers30Days },
        { metric: "Khách quay lại trong 30 ngày", value: executive.customers.returningCustomers30Days }
      ] : [])
    ]
  }];
  if(executive.topTours.length) sheets.push({
    name: "Tour bán chạy",
    title: "TOP TOUR THEO SỐ HÀNH KHÁCH",
    subtitle: "Đơn đã thanh toán, chưa hủy · Xuất lúc " + exportedAt,
    columns: [
      { key: "name", header: "Tour", type: "text", width: 42 },
      { key: "passengers", header: "Hành khách", type: "integer", width: 18 },
      { key: "orderCount", header: "Số đơn", type: "integer", width: 16 }
    ],
    rows: executive.topTours
  });
  if(executive.salesStaff.length) sheets.push({
    name: "Hiệu quả kinh doanh",
    title: "BÁO GIÁ VÀ TỶ LỆ CHUYỂN ĐỔI THEO NHÂN VIÊN",
    subtitle: "Đếm báo giá theo nhân viên lập; chuyển đổi khi tạo đơn thành công · Xuất lúc " + exportedAt,
    columns: [
      { key: "name", header: "Nhân viên", type: "text", width: 32 },
      { key: "quotes", header: "Báo giá", type: "integer", width: 16 },
      { key: "converted", header: "Đã chuyển thành đơn", type: "integer", width: 22 },
      { key: "conversionRate", header: "Tỷ lệ chuyển đổi (%)", type: "number", width: 23 },
      { key: "convertedValue", header: "Giá trị báo giá đã chuyển (VND)", type: "money", width: 31 }
    ],
    rows: executive.salesStaff
  });
  if(executive.actions.length) sheets.push({
    name: "Việc cần xử lý",
    title: "DANH SÁCH VIỆC CẦN XỬ LÝ",
    subtitle: "Tối đa 12 mục đến hạn sớm nhất · Xuất lúc " + exportedAt,
    columns: [
      { key: "type", header: "Nghiệp vụ", type: "text", width: 20 },
      { key: "title", header: "Nội dung", type: "text", width: 48 },
      { key: "dueAt", header: "Thời hạn", type: "date", width: 24 },
      { key: "priority", header: "Ưu tiên", type: "text", width: 16 }
    ],
    rows: executive.actions.map(item => ({
      ...item,
      type: ({ complaint: "Khiếu nại", "review-care": "Chăm sóc đánh giá", crm: "Khách tiềm năng", waitlist: "Danh sách chờ" } as Record<string, string>)[item.type] || item.type
    }))
  });
  if(executive.upcomingDepartures.length) sheets.push({
    name: "Khởi hành sắp tới",
    title: "LỊCH KHỞI HÀNH SẮP TỚI",
    subtitle: "Lịch active thuộc danh mục đang hiển thị · Xuất lúc " + exportedAt,
    columns: [
      { key: "tourName", header: "Tour", type: "text", width: 42 },
      { key: "departureDate", header: "Ngày khởi hành", type: "date", width: 24 },
      { key: "remainingSeats", header: "Chỗ còn", type: "integer", width: 18 }
    ],
    rows: executive.upcomingDepartures
  });
  const excel = await require("../../helpers/excel-report.helper").createWorkbook({ sheets });
  res.type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.set("Content-Disposition", 'attachment; filename="dashboard-quan-tri.xlsx"');
  res.send(excel);
};

module.exports.revenueChartPost = async (req: TourRequest, res: TourResponse) => {
  const {
    currentMonth,
    currentYear,
    prevMonth,
    prevYear,
    arrayDay
  } = req.body;
  if(![currentMonth, prevMonth].every(month => Number.isInteger(month) && month >= 1 && month <=
      12) || ![currentYear, prevYear].every(year => Number.isInteger(year) && year >= 2000 &&
      year <= 2100) || !Array.isArray(arrayDay) || arrayDay.length > 31 || arrayDay.some(day =>
      !Number.isInteger(day) || day < 1 || day > 31)) {
    return res.status(400)
      .json({
        code: "error",
        message: "Khoảng thời gian không hợp lệ."
      });
  }

  // Truy vấn tất cả đơn hàng trong tháng hiện tại
  const orderListCurrentMonth = await Order
    .find({
      deleted: false,
      paymentStatus: "paid",
      status: {
        $ne: "cancel"
      },
      $or: [{
          paidAt: {
            $gte: new Date(currentYear, currentMonth - 1, 1),
            $lt: new Date(currentYear, currentMonth, 1)
          }
        },
        {
          paidAt: null,
          createdAt: {
            $gte: new Date(currentYear, currentMonth - 1, 1),
            $lt: new Date(currentYear, currentMonth, 1)
          }
        }
      ]
    })

  // Truy vấn tất cả đơn hàng trong tháng trước
  const orderListPrevMonth = await Order
    .find({
      deleted: false,
      paymentStatus: "paid",
      status: {
        $ne: "cancel"
      },
      $or: [{
          paidAt: {
            $gte: new Date(prevYear, prevMonth - 1, 1),
            $lt: new Date(prevYear, prevMonth, 1)
          }
        },
        {
          paidAt: null,
          createdAt: {
            $gte: new Date(prevYear, prevMonth - 1, 1),
            $lt: new Date(prevYear, prevMonth, 1)
          }
        }
      ]
    })

  // Tạo mảng doanh thu theo từng ngày
  const dataCurrentMonth: any[] = [];
  const dataPrevMonth: any[] = [];

  for(const day of arrayDay) {
    // Tính doanh thu từng ngày của tháng hiện tại
    let revenueCurrent = 0;
    for(const order of orderListCurrentMonth) {
      const orderDay = new Date(order.paidAt || order.createdAt)
        .getDate();
      if(day == orderDay) {
        revenueCurrent += order.total;
      }
    }
    dataCurrentMonth.push(revenueCurrent);

    // Tính doanh thu từng ngày của tháng trước
    let revenuePrev = 0;
    for(const order of orderListPrevMonth) {
      const orderDay = new Date(order.paidAt || order.createdAt)
        .getDate();
      if(day == orderDay) {
        revenuePrev += order.total;
      }
    }
    dataPrevMonth.push(revenuePrev);
  }

  res.json({
    code: "success",
    message: "Thành công!",
    dataCurrentMonth: dataCurrentMonth,
    dataPrevMonth: dataPrevMonth
  })
}
