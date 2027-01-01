export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  departureId: { type: String, required: true, trim: true, unique: true, index: true },
  hotelAssignmentId: { type: String, default: "" },
  version: { type: Number, min: 1, default: 1 },
  isDemo: { type: Boolean, default: false, index: true },
  rooms: [{
    _id: false,
    code: { type: String, required: true, trim: true, maxlength: 24 },
    roomType: { type: String, enum: ["single", "double", "twin", "triple", "family"], required: true },
    capacity: { type: Number, min: 1, max: 8, required: true },
    notes: { type: String, default: "", maxlength: 500 },
    guests: [{
      _id: false,
      orderId: { type: String, required: true },
      personId: { type: String, required: true }
    }]
  }]
}, { timestamps: true });

module.exports = mongoose.model("DepartureRoomingList", schema);
