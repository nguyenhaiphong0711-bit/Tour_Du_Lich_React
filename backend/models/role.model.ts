export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema(
  {
    name: String,
    nameKey: String,
    description: String,
    permissions: Array,
    createdBy: String,
    updatedBy: String,
    deleted: {
      type: Boolean,
      default: false
    },
    deletedBy: String,
    deletedAt: Date
  },
  {
    timestamps: true, // Tự động sinh ra trường createdAt và updatedAt
  }
);

schema.index({ nameKey: 1 }, { unique: true, sparse: true });

const Role = mongoose.model('Role', schema, "roles");

module.exports = Role;
