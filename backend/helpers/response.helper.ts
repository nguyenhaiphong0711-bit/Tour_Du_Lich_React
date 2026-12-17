import type { ApiEnvelope } from "../src/types/api";
const { publicData } = require("../src/helpers/response");

const { contextDto } = require("../src/helpers/dto");

module.exports.page = (
  req: TourRequest,
  res: TourResponse,
  legacyView: string,
  data: Record<string, unknown> = {}
) => {
  if(!res.locals.api) {
    return res.render(legacyView, data);
  }

  if(req.originalUrl.split("?")[0] === "/api/v1/order/payment-vnpay-result") {
    return module.exports.redirect(req, res, "/order/payment-error");
  }
  if(legacyView.endsWith("error-404")) {
    res.status(404);
  }

  const context = contextDto(res.locals);
  const result: ApiEnvelope<unknown> = {
    code: res.statusCode >= 400 ? "error" : "success",
    data: publicData({ ...context, ...data }),
    ...(res.statusCode >= 400 && typeof data.pageTitle === "string" ? { message: data.pageTitle } : {})
  };
  return res.json(result);
};

module.exports.redirect = (req: TourRequest, res: TourResponse, destination: string) => {
  if(!res.locals.api) {
    return res.redirect(destination);
  }
  if(req.originalUrl.split("?")[0] === "/api/v1/order/payment-vnpay-result") {
    const frontend = process.env.FRONTEND_URL || "http://localhost:3000";
    return res.redirect(303, new URL(destination, frontend).href);
  }
  return res.json({
    code: "success",
    redirect: destination
  });
};
