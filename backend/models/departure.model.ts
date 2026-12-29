export {};
const mongoose = require("mongoose");
const schema = new mongoose.Schema(
  {
    tourId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    departureDate: { type: Date, required: true },
    priceNewAdult: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isSafeInteger,
    },
    priceNewChildren: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isSafeInteger,
    },
    priceNewBaby: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isSafeInteger,
    },
    stockAdult: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isSafeInteger,
    },
    stockChildren: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isSafeInteger,
    },
    stockBaby: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isSafeInteger,
    },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
    expenseRevision: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);
schema.index({ tourId: 1, departureDate: 1 }, { unique: true });
module.exports = mongoose.model("Departure", schema);
