export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  customerId: { type: String, required: true, index: true },
  tourId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  departureId: { type: String, default: "" },
  locationFrom: { type: String, default: "" },
  tourNameSnapshot: { type: String, required: true, maxlength: 160 },
  departureDateSnapshot: { type: Date, default: null },
  customerNameSnapshot: { type: String, required: true, maxlength: 80 },
  customerEmailSnapshot: { type: String, required: true, maxlength: 254 },
  customerPhoneSnapshot: { type: String, default: "", maxlength: 30 },
  activeKey: { type: String, default: undefined },
  partySize: { type: Number, required: true, min: 1, max: 99 },
  status: {
    type: String,
    enum: ["waiting", "offered", "confirming", "contacted", "booked", "cancelled", "expired"],
    default: "waiting",
    index: true
  },
  contactedAt: Date,
  bookedAt: Date,
  offeredAt: Date,
  offerExpiresAt: Date,
  offerUnitPrice: { type: Number, min: 0 },
  resultOrderId: { type: String, default: "" },
  version: { type: Number, min: 0, default: 0 },
  history: [{
    _id: false,
    status: { type: String, required: true },
    actor: { type: String, default: "system" },
    at: { type: Date, default: Date.now }
  }],
  isDemo: { type: Boolean, default: false, index: true }
}, { timestamps: true });

schema.index(
  { customerId: 1, tourId: 1, departureId: 1 },
  { unique: true, partialFilterExpression: { status: "waiting" } }
);
schema.index({ status: 1, createdAt: 1 });
schema.index({ activeKey: 1 }, { unique: true, sparse: true });
schema.index({ status: 1, offerExpiresAt: 1, _id: 1 });

module.exports = mongoose.model("TourWaitlist", schema, "tourwaitlists");
