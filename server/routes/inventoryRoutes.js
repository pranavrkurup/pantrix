const express = require('express');
const InventoryItem = require('../models/InventoryItem');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// @route   GET /api/inventory
// @desc    Get all inventory items for logged-in user (sorted by nearest expiry)
router.get('/', protect, async (req, res) => {
  try {
    const filter = { user: req.user._id };
    if (req.query.category) filter.category = req.query.category;
    if (req.query.status) filter.status = req.query.status;

    const items = await InventoryItem.find(filter).sort({ expiryDate: 1 });
    res.json(items);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching inventory', error: error.message });
  }
});

// @route   GET /api/inventory/alerts
// @desc    Get expiring soon & expired items + dashboard summary stats
router.get('/alerts', protect, async (req, res) => {
  try {
    const items = await InventoryItem.find({
      user: req.user._id,
      status: { $ne: 'consumed' },
    }).sort({ expiryDate: 1 });

    const now = new Date();
    const expiringSoon = [];
    const expired = [];

    items.forEach((item) => {
      const diffDays = Math.ceil((new Date(item.expiryDate) - now) / (1000 * 60 * 60 * 24));
      if (diffDays < 0) {
        expired.push(item);
      } else if (diffDays <= 3) {
        expiringSoon.push(item);
      }
    });

    res.json({
      totalActive: items.length,
      expiringSoonCount: expiringSoon.length,
      expiredCount: expired.length,
      expiringSoon,
      expired,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching expiry alerts', error: error.message });
  }
});

// @route   POST /api/inventory
// @desc    Add a new grocery item to pantry inventory
router.post('/', protect, async (req, res) => {
  try {
    const { name, category, quantity, unit, purchaseDate, expiryDate, price, storageLocation, notes } = req.body;

    if (!name || quantity === undefined || !expiryDate) {
      return res.status(400).json({ message: 'Name, quantity, and expiryDate are required' });
    }

    if (
      (purchaseDate && Number.isNaN(new Date(purchaseDate).getTime())) ||
      Number.isNaN(new Date(expiryDate).getTime())
    ) {
      return res.status(400).json({ message: 'purchaseDate and expiryDate must be valid dates' });
    }

    const item = await InventoryItem.create({
      user: req.user._id,
      name,
      category,
      quantity,
      unit,
      purchaseDate,
      expiryDate,
      price,
      storageLocation,
      notes,
    });

    res.status(201).json(item);
  } catch (error) {
    console.error('Error adding inventory item:', error);
    const status = error.name === 'ValidationError' || error.name === 'CastError' ? 400 : 500;
    res.status(status).json({
      message: error.message || 'Error adding inventory item',
      error: error.message,
    });
  }
});

// @route   PUT /api/inventory/:id
// @desc    Update an inventory item (quantity, expiryDate, status, etc.)
router.put('/:id', protect, async (req, res) => {
  try {
    const item = await InventoryItem.findById(req.params.id);

    if (!item) {
      return res.status(404).json({ message: 'Item not found' });
    }

    if (item.user.toString() !== req.user._id.toString()) {
      return res.status(401).json({ message: 'Not authorized to update this item' });
    }

    item.name = req.body.name ?? item.name;
    item.category = req.body.category ?? item.category;
    item.quantity = req.body.quantity ?? item.quantity;
    item.unit = req.body.unit ?? item.unit;
    item.purchaseDate = req.body.purchaseDate ?? item.purchaseDate;
    item.expiryDate = req.body.expiryDate ?? item.expiryDate;
    item.price = req.body.price ?? item.price;
    item.storageLocation = req.body.storageLocation ?? item.storageLocation;
    item.status = req.body.status ?? item.status;
    item.notes = req.body.notes ?? item.notes;

    const updatedItem = await item.save();
    res.json(updatedItem);
  } catch (error) {
    res.status(500).json({ message: 'Error updating inventory item', error: error.message });
  }
});

// @route   DELETE /api/inventory/:id
// @desc    Delete an inventory item
router.delete('/:id', protect, async (req, res) => {
  try {
    const item = await InventoryItem.findById(req.params.id);

    if (!item) {
      return res.status(404).json({ message: 'Item not found' });
    }

    if (item.user.toString() !== req.user._id.toString()) {
      return res.status(401).json({ message: 'Not authorized to delete this item' });
    }

    await item.deleteOne();
    res.json({ message: 'Item removed from inventory', id: req.params.id });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting inventory item', error: error.message });
  }
});

module.exports = router;