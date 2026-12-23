export {};
const jwt = require("jsonwebtoken");
const Customer = require("../models/customer-account.model");

module.exports.fromRequest = async (req, session?) => {
  try {
    const token = req.cookies?.customer_token;
    if(!token) {
      return null;
    }
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if(payload.purpose !== "customer") {
      return null;
    }
    let query = Customer.findById(payload.id);
    if(session) {
      query = query.session(session);
    }
    const customer = await query;
    return customer && customer.tokenVersion === payload.version ? customer : null;
  } catch {
    return null;
  }
};

module.exports.sign = customer => jwt.sign({
  id: customer.id,
  version: customer.tokenVersion,
  purpose: "customer"
}, process.env.JWT_SECRET, { expiresIn: "7d" });

module.exports.cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000
});
