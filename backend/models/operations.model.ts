export {};
const mongoose = require("mongoose");
const model = (name, fields, indexes = []) => {
  const schema = new mongoose.Schema(fields, { timestamps: true });
  for(const [keys, options] of indexes) schema.index(keys, options);
  return mongoose.model(name, schema);
};
const Customer = model("CustomerProfile", {
  phone: { type: String, required: true, unique: true },
  name: String, preferences: String, notes: String,
  destinations: { type: String, default: "", maxlength: 200 },
  partySize: { type: Number, min: 1, max: 100, default: 1 },
  lostReason: { type: String, default: "", maxlength: 1000 },
  convertedOrderId: { type: String, default: "" },
  conversionQuoteId: { type: String, default: "" },
  conversionLockAt: Date,
  followUpAt: Date, followUpStatus: { type: String, enum: ["none", "pending", "done"], default: "none" },
  pipelineStage: { type: String, enum: ["lead", "contacted", "qualified", "proposal", "won", "lost"], default: "lead", index: true },
  source: { type: String, enum: ["website", "form", "chat", "phone", "referral", "social", "direct", "other"], default: "other" },
  estimatedValue: { type: Number, min: 0, default: 0 },
  lastContactAt: Date,
  pipelineHistory: [{
    _id: false,
    stage: { type: String, enum: ["lead", "contacted", "qualified", "proposal", "won", "lost"], required: true },
    actor: { type: String, default: "system" },
    at: { type: Date, default: Date.now }
  }],
  version: { type: Number, min: 0, default: 0 },
  isDemo: { type: Boolean, default: false, index: true },
  owner: String
});
const Audit = model("OperationAudit", {
  action: { type: String, required: true }, actor: String, actorType: String,
  entityType: String, entityId: String, detail: String,
  before: mongoose.Schema.Types.Mixed,
  after: mongoose.Schema.Types.Mixed,
  changedFields: { type: [String], default: [] }
}, [[{ createdAt: -1 }, {}]]);
Audit.schema.index({ entityType: 1, createdAt: -1, _id: -1 });
Audit.schema.index({ action: 1, createdAt: -1, _id: -1 });
const Refund = model("OrderRefund", {
  orderId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  amount: { type: Number, required: true, min: 1 },
  reason: { type: String, required: true },
  status: { type: String, enum: ["requested", "approved", "completed", "rejected"], default: "requested" },
  reference: { type: String, trim: true, maxlength: 100 },
  note: { type: String, trim: true, maxlength: 1000, default: "" },
  approvedAt: Date, completedAt: Date, updatedBy: String
});
const Mail = model("NotificationJob", {
  key: { type: String, required: true, unique: true },
  email: { type: String, required: true }, subject: String, content: String,
  status: { type: String, enum: ["pending", "sending", "sent", "failed"], default: "pending" },
  attempts: { type: Number, default: 0 },
  nextAt: { type: Date, default: Date.now }, leaseUntil: Date, sentAt: Date,
  manualRetries: { type: Number, default: 0, min: 0 },
  lastManualRetryAt: Date,
  lastManualRetryBy: String
}, [[{ status: 1, nextAt: 1 }, {}]]);
const Passenger = model("OrderManifest", {
  orderId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  passengers: [{
    _id: false,
    personId: { type: String, default: "" },
    name: String,
    type: { type: String, enum: ["adult", "children", "baby"] },
    pickup: String,
    tourId: { type: String, default: "" },
    departureId: { type: String, default: "" }
  }]
});
module.exports = { Customer, Audit, Refund, Mail, Passenger };
