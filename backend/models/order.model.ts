export {};
const mongoose = require("mongoose");

const itemSchema = new mongoose.Schema({
  departureId: String,
  tourId: {
    type: String,
    required: true
  },
  locationFrom: {
    type: String,
    required: true
  },
  quantityAdult: {
    type: Number,
    min: 0,
    required: true
  },
  quantityChildren: {
    type: Number,
    min: 0,
    required: true
  },
  quantityBaby: {
    type: Number,
    min: 0,
    required: true
  },
  priceNewAdult: {
    type: Number,
    min: 0
  },
  priceNewChildren: {
    type: Number,
    min: 0
  },
  priceNewBaby: {
    type: Number,
    min: 0
  },
  departureDate: Date,
  avatar: String,
  name: String,
  slug: String,
  cityName: String
}, {
  _id: false
});

const schema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    unique: true
  },
  fullName: {
    type: String,
    required: true,
    trim: true
  },
  phone: {
    type: String,
    required: true
  },
  note: String,
  customItinerary: { type: String, default: "" },
  customerId: { type: String, index: true },
  email: String,
  reminderOptIn: { type: Boolean, default: false },
  source: { type: String, enum: ["website", "phone", "waitlist"], default: "website", index: true },
  createdBy: String,
  bookingRequestKey: { type: String, select: false },
  items: [itemSchema],
  subTotal: {
    type: Number,
    min: 0
  },
  discount: {
    type: Number,
    min: 0,
    default: 0
  },
  total: {
    type: Number,
    min: 0
  },
  couponCode: String,
  publicCouponId: String,
  publicCouponReservationStatus: {
    type: String,
    enum: ["", "reserved", "used", "released"],
    default: ""
  },
  paymentPlan: { type: String, enum: ["full", "deposit"], default: "full" },
  paidAmount: { type: Number, min: 0, default: 0 },
  rewardPointsPerVnd: { type: Number, min: 0 },
  rewardMultiplier: { type: Number, min: 1, max: 10 },
  balanceDueAt: Date,
  paymentMethod: {
    type: String,
    enum: ["money", "bank", "vnpay", "zalopay", "momo"]
  },
  paymentStatus: {
    type: String,
    enum: ["unpaid", "paid"],
    default: "unpaid"
  },
  status: {
    type: String,
    enum: ["initial", "done", "cancel"],
    default: "initial"
  },
  reservationExpiresAt: Date,
  stockReleased: {
    type: Boolean,
    default: false
  },
  paymentReview: {
    type: Boolean,
    default: false
  },
  paymentReviewResolvedAt: Date,
  paymentReviewResolvedBy: String,
  paymentReviewResolution: {
    type: String,
    enum: ["refund-completed", "no-refund-required"]
  },
  paymentReviewNote: {
    type: String,
    maxlength: 1000,
    default: ""
  },
  paidAttempt: String,
  paidAt: Date,
  updatedBy: String,
  deleted: {
    type: Boolean,
    default: false
  },
  deletedBy: String,
  deletedAt: Date
}, {
  timestamps: true
});
schema.index({
  deleted: 1,
  createdAt: -1
});
schema.index({
  phone: 1,
  deleted: 1,
  createdAt: -1,
  _id: -1
});
schema.index({
  paymentStatus: 1,
  status: 1,
  reservationExpiresAt: 1
});
schema.index({ paymentReviewResolvedAt: -1, updatedAt: -1 });
schema.index({ bookingRequestKey: 1 }, { unique: true, sparse: true });
module.exports = mongoose.model("Order", schema, "orders");
