const mongoose = require('mongoose');

const inventoryItemSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: [true, 'Item name is required'],
      trim: true,
    },
    category: {
      type: String,
      enum: [
        'Dairy',
        'Vegetables',
        'Fruits',
        'Grains & Pulses',
        'Bakery',
        'Beverages',
        'Spices & Oils',
        'Meat & Seafood',
        'Packaged Foods',
        'Other',
      ],
      default: 'Other',
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [0, 'Quantity cannot be negative'],
    },
    unit: {
      type: String,
      enum: ['pcs', 'kg', 'g', 'L', 'ml', 'packs', 'bottles'],
      default: 'pcs',
    },
    price: {
      type: Number,
      min: [0, 'Price cannot be negative'],
      default: 0,
    },
    purchaseDate: {
      type: Date,
      default: Date.now,
    },
    expiryDate: {
      type: Date,
      required: [true, 'Expiry date is required'],
    },
    storageLocation: {
      type: String,
      enum: ['Fridge', 'Freezer', 'Pantry', 'Countertop'],
      default: 'Pantry',
    },
    status: {
      type: String,
      enum: ['fresh', 'expiring_soon', 'expired', 'consumed'],
      default: 'fresh',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

// Automatically compute freshness status before saving (Mongoose v9 synchronous hook)
inventoryItemSchema.pre('save', function () {
  if (this.status === 'consumed') return;

  const now = new Date();
  const expiry = new Date(this.expiryDate);
  const diffDays = Math.ceil((expiry - now) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    this.status = 'expired';
  } else if (diffDays <= 3) {
    this.status = 'expiring_soon';
  } else {
    this.status = 'fresh';
  }
});

module.exports = mongoose.model('InventoryItem', inventoryItemSchema);