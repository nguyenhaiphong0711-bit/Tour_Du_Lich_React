export {};
const mongoose = require("mongoose");

const serviceSnapshotSchema = new mongoose.Schema({
  partnerName: { type: String, default: "", trim: true },
  code: { type: String, default: "", trim: true, uppercase: true },
  name: { type: String, default: "", trim: true },
  unit: { type: String, default: "", trim: true },
  unitPrice: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  capacity: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  validFrom: { type: Date, default: null },
  validUntil: { type: Date, default: null }
}, { _id: false });

const schema = new mongoose.Schema({
  tourId: { type: String, required: true, index: true },
  departureId: { type: String, default: "", index: true },
  partnerId: { type: String, default: "" },
  sourceServiceId: { type: String, default: "", index: true },
  sourceServiceSnapshot: { type: serviceSnapshotSchema, default: null },
  quantity: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  payableId: { type: String, default: "", index: true },
  title: { type: String, required: true, trim: true },
  planned: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  actual: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  incurredAt: { type: Date, required: true },
  notes: { type: String, default: "" },
  deleted: { type: Boolean, default: false },
  isDemo: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model("TourExpense", schema);
