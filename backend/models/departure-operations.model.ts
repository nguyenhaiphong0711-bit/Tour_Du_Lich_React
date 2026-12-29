export {};
const mongoose = require("mongoose");

const checklistItem = new mongoose.Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    done: { type: Boolean, default: false },
    doneBy: String,
    doneAt: Date,
  },
  { _id: false },
);

const incident = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 2000, default: "" },
    priority: {
      type: String,
      enum: ["low", "normal", "high"],
      default: "normal",
    },
    status: { type: String, enum: ["open", "resolved"], default: "open" },
    assignedTo: { type: String, trim: true, maxlength: 120, default: "" },
    resolution: { type: String, trim: true, maxlength: 1000, default: "" },
    createdBy: String,
    resolvedBy: String,
    resolvedAt: Date,
  },
  { timestamps: true },
);

const itineraryChange = new mongoose.Schema(
  {
    summary: { type: String, required: true, trim: true, maxlength: 240 },
    reason: { type: String, trim: true, maxlength: 1000, default: "" },
    createdBy: String,
  },
  { timestamps: true },
);

const settlement = new mongoose.Schema(
  {
    status: { type: String, enum: ["confirmed"], default: "confirmed" },
    confirmedBy: { type: String, required: true },
    confirmedAt: { type: Date, required: true },
    notes: { type: String, trim: true, maxlength: 2000, default: "" },
    orderCount: { type: Number, min: 0, default: 0 },
    grossRevenue: { type: Number, min: 0, default: 0 },
    allocatedDiscount: { type: Number, min: 0, default: 0 },
    refunded: { type: Number, min: 0, default: 0 },
    revenue: { type: Number, min: 0, default: 0 },
    expenseCount: { type: Number, min: 0, default: 0 },
    plannedExpenses: { type: Number, min: 0, default: 0 },
    actualExpenses: { type: Number, min: 0, default: 0 },
    profit: { type: Number, default: 0 },
    orders: [
      {
        _id: false,
        orderId: String,
        code: String,
        gross: Number,
        discount: Number,
        refunded: Number,
        revenue: Number,
      },
    ],
    expenses: [
      {
        _id: false,
        expenseId: String,
        title: String,
        planned: Number,
        actual: Number,
        incurredAt: Date,
      },
    ],
  },
  { _id: false },
);

const schema = new mongoose.Schema(
  {
    departureId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Departure",
      required: true,
      unique: true,
    },
    status: {
      type: String,
      enum: [
        "planned",
        "preparing",
        "ready",
        "in-progress",
        "completed",
        "closed",
      ],
      default: "planned",
    },
    checklist: { type: [checklistItem], default: [] },
    incidents: { type: [incident], default: [] },
    itineraryChanges: { type: [itineraryChange], default: [] },
    settlement: { type: settlement, default: undefined },
    closeSummary: { type: String, trim: true, maxlength: 2000, default: "" },
    closedAt: Date,
    updatedBy: String,
  },
  { timestamps: true },
);

module.exports = mongoose.model("DepartureOperations", schema);
