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
      contacted: waitlistCounts.contacted || 0
    },
    guideFeedback: {
      total: guideFeedbackSummary.total || 0,
      averageRating: guideFeedbackSummary.averageRating || 0,
      lowRating: guideFeedbackSummary.lowRating || 0
    }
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

  responseHelper.page(req, res, "admin/pages/dashboard", {
    pageTitle: "Tổng quan",
    overview: overview,
    workflowSummary: summary,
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
