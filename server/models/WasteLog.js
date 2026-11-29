const mongoose = require('mongoose');

const wasteLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    itemName: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      default: 'Other',
    },
    quantity: {
      type: Number,
      required: true,
    },
    unit: {
      type: String,
      default: 'pcs',
    },
    outcome: {
      type: String,
      enum: ['consumed', 'wasted'],
      required: true,
    },
    reason: {
      type: String,
      enum: ['Used in meal', 'Expired', 'Spoiled early', 'Overbought', 'Other'],
      default: 'Used in meal',
    },
    estimatedValueINR: {
      type: Number,
      default: 0,
      min: 0,
    },
    loggedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('WasteLog', wasteLogSchema);