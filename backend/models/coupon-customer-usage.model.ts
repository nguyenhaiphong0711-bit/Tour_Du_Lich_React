export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  couponId: {
    type: String,
    required: true
  },
  customerId: {
    type: String,
    required: true
  },
  usedCount: {
    type: Number,
    min: 0,
    default: 0
  },
  reservedCount: {
    type: Number,
    min: 0,
    default: 0
  },
  claimedAt: Date
}, {
  timestamps: true
});

schema.index({
  couponId: 1,
  customerId: 1
}, {
  unique: true
});

module.exports = mongoose.model("CouponCustomerUsage", schema, "couponcustomerusages");
