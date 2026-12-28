export {};
const responseHelper = require("../../helpers/response.helper");

module.exports.get = (req: TourRequest, res: TourResponse) => {
  const pages: any[] = [
    ["dashboard-view", "dashboard"],
    ["finance-reconcile", "reconciliation/list"],
    ["tour-view", "tour/list"],
    ["category-view", "category/list"],
    ["phone-order-manage", "phone-order/list"],
    ["order-view", "order/list"],
    ["chat-serve", "chat/list"],
    ["guide-serve", "guide/list"],
    ["calendar-team-manage", "schedule/list"],
    ["calendar-view", "schedule/list"],
    ["operations-manage", "travel/list"],
    ["setting-manage", "setting/list"]
  ];
  const page = pages.find(item => req.permissions.includes(item[0]));
  responseHelper.redirect(req, res, `/${pathAdmin}/${page ? page[1] : "profile/edit"}`);
};

module.exports.notFound = (req: TourRequest, res: TourResponse) => {
  responseHelper.page(req, res, "admin/pages/error-404", {
    pageTitle: "404 Not Found"
  });
};
