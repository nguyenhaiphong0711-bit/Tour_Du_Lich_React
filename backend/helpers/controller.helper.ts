const defineHandler = (handler: (req: any, res: any, next: any) => any) => handler;

const fail = (res, message, status = 400) =>
  res.status(status).json({ code: "error", message });

const ok = (res, data = {}) =>
  res.json({ code: "success", data });

module.exports = {
  defineHandler,
  fail,
  ok
};
