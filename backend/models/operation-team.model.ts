export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  leaderAccountId: { type: String, required: true, index: true },
  memberAccountIds: { type: [String], default: [] },
  status: { type: String, enum: ["active", "inactive"], default: "active", index: true },
  createdBy: { type: String, required: true },
  updatedBy: { type: String, default: "" }
}, { timestamps: true });

schema.index({ memberAccountIds: 1, status: 1 });

module.exports = mongoose.model("OperationTeam", schema);
