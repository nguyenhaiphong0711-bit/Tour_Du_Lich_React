export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  customerId: { type: String, required: true, index: true },
  orderId: { type: String, required: true, index: true },
  subject: { type: String, required: true, maxlength: 120 },
  content: { type: String, required: true, maxlength: 3000 },
  status: {
    type: String,
    enum: ["pending", "processing", "resolved", "rejected"],
    default: "pending",
    index: true
  },
  assignedTo: { type: String, default: "" },
  response: { type: String, default: "", maxlength: 3000 },
  history: [{
    _id: false,
    status: String,
    actor: String,
    response: String,
    at: Date
  }],
  version: { type: Number, default: 0 }
}, { timestamps: true });

schema.index({ customerId: 1, createdAt: -1 });
module.exports = mongoose.model("Complaint", schema);
