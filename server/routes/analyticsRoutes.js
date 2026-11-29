const express = require('express');
const InventoryItem = require('../models/InventoryItem');
const WasteLog = require('../models/WasteLog');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// @route   POST /api/analytics/log/:itemId
// @desc    Log an inventory item as 'consumed' or 'wasted'
router.post('/log/:itemId', protect, async (req, res) => {
  try {
    const { outcome, reason, estimatedValueINR } = req.body;

    if (!['consumed', 'wasted'].includes(outcome)) {
      return res.status(400).json({ message: 'Outcome must be either consumed or wasted' });
    }

    const item = await InventoryItem.findById(req.params.itemId);
    if (!item) {
      return res.status(404).json({ message: 'Inventory item not found' });
    }

    if (item.user.toString() !== req.user._id.toString()) {
      return res.status(401).json({ message: 'Not authorized' });
    }

    const log = await WasteLog.create({
      user: req.user._id,
      itemName: item.name,
      category: item.category,
      quantity: item.quantity,
      unit: item.unit,
      outcome,
      reason: reason || (outcome === 'consumed' ? 'Used in meal' : 'Expired'),
      estimatedValueINR: estimatedValueINR || 0,
    });

    item.status = outcome === 'consumed' ? 'consumed' : 'expired';
    await item.save();

    res.status(201).json({ message: `Item logged as ${outcome}`, log, item });
  } catch (error) {
    res.status(500).json({ message: 'Error logging consumption/waste', error: error.message });
  }
});

// @route   GET /api/analytics/summary
// @desc    Get household waste reduction score, INR savings, and category breakdown
router.get('/summary', protect, async (req, res) => {
  try {
    const logs = await WasteLog.find({ user: req.user._id });

    let consumedCount = 0;
    let wastedCount = 0;
    let savedINR = 0;
    let wastedINR = 0;
    const categoryBreakdown = {};

    logs.forEach((entry) => {
      if (!categoryBreakdown[entry.category]) {
        categoryBreakdown[entry.category] = { consumed: 0, wasted: 0 };
      }

      if (entry.outcome === 'consumed') {
        consumedCount += 1;
        savedINR += entry.estimatedValueINR;
        categoryBreakdown[entry.category].consumed += 1;
      } else {
        wastedCount += 1;
        wastedINR += entry.estimatedValueINR;
        categoryBreakdown[entry.category].wasted += 1;
      }
    });

    const totalLogged = consumedCount + wastedCount;
    const efficiencyScore = totalLogged === 0 ? 100 : Math.round((consumedCount / totalLogged) * 100);

    res.json({
      totalLogged,
      consumedCount,
      wastedCount,
      efficiencyScore,
      savedINR,
      wastedINR,
      categoryBreakdown,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching analytics summary', error: error.message });
  }
});

// @route   GET /api/analytics/history
// @desc    Get recent consumption & waste logs
router.get('/history', protect, async (req, res) => {
  try {
    const logs = await WasteLog.find({ user: req.user._id }).sort({ loggedAt: -1 }).limit(50);
    res.json(logs);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching log history', error: error.message });
  }
});

module.exports = router;