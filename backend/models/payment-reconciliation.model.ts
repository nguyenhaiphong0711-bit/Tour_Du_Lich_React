export {};
const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
  actor: { type: String, required: true },
  resolution: {
    type: String,
    enum: ["refund-completed", "no-refund-required"],
    required: true
  },
  note: { type: String, required: true, maxlength: 1000 }
}, { timestamps: true });
schema.index({ createdAt: -1, _id: -1 });
schema.index({ orderId: 1, createdAt: -1, _id: -1 });
module.exports = mongoose.model("PaymentReconciliation", schema, "payment_reconciliations");
