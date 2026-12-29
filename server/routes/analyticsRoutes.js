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
      category: item.category || 'Other',
      quantity: item.quantity,
      unit: item.unit,
      outcome,
      status: outcome,
      reason: reason || (outcome === 'consumed' ? 'Used in meal' : 'Expired'),
      estimatedValueINR:
        estimatedValueINR === undefined ? Number(item.price) || 0 : Number(estimatedValueINR),
      price:
        estimatedValueINR === undefined ? Number(item.price) || 0 : Number(estimatedValueINR),
      value:
        estimatedValueINR === undefined ? Number(item.price) || 0 : Number(estimatedValueINR),
    });

    await item.deleteOne();

    res.status(201).json({ message: `Item logged as ${outcome}`, log });
  } catch (error) {
    console.error(`Error logging inventory item as ${req.body?.outcome || 'unknown'}:`, error);
    const status = error.name === 'ValidationError' || error.name === 'CastError' ? 400 : 500;
    res.status(status).json({
      message: error.message || 'Error logging consumption/waste',
      error: error.message,
    });
  }
});

// @route   GET /api/analytics/summary
// @desc    Get household waste reduction score, INR savings, and category breakdown
router.get('/summary', protect, async (req, res) => {
  try {
    const logs = await WasteLog.find({ user: req.user._id }).sort({ loggedAt: -1 });

    let consumedCount = 0;
    let wastedCount = 0;
    let savedINR = 0;
    let wastedINR = 0;
    const categoryBreakdown = {};

    logs.forEach((entry) => {
      const category = entry.category || 'Other';
      const price = Number(entry.price ?? entry.value ?? entry.estimatedValueINR) || 0;
      const status = entry.status || entry.outcome;

      if (!categoryBreakdown[category]) {
        categoryBreakdown[category] = {
          category,
          consumed: 0,
          wasted: 0,
          consumedValue: 0,
          wastedValue: 0,
        };
      }

      if (status === 'consumed') {
        consumedCount += 1;
        savedINR += price;
        categoryBreakdown[category].consumed += 1;
        categoryBreakdown[category].consumedValue += price;
      } else if (status === 'wasted') {
        wastedCount += 1;
        wastedINR += price;
        categoryBreakdown[category].wasted += 1;
        categoryBreakdown[category].wastedValue += price;
      }
    });

    const totalLogged = consumedCount + wastedCount;
    const efficiencyScore = totalLogged === 0 ? 100 : Math.round((consumedCount / totalLogged) * 100);

    const normalizedLogs = logs.map((entry) => ({
      ...entry.toObject(),
      category: entry.category || 'Other',
      itemName: entry.itemName || 'Unnamed item',
      quantity: entry.quantity ?? 0,
      status: entry.status || entry.outcome,
      estimatedValue:
        Number(entry.price ?? entry.value ?? entry.estimatedValueINR) || 0,
      price: Number(entry.price ?? entry.value ?? entry.estimatedValueINR) || 0,
    }));

    res.json({
      totalLogged,
      consumedCount,
      wastedCount,
      efficiencyScore,
      savedINR,
      wastedINR,
      consumedValue: savedINR,
      wastedValue: wastedINR,
      efficiencyRate: efficiencyScore,
      categoryBreakdown: Object.values(categoryBreakdown),
      logs: normalizedLogs,
    });
  } catch (error) {
    console.error('Error fetching analytics summary:', error);
    res.status(500).json({
      message: error.message || 'Error fetching analytics summary',
      error: error.message,
    });
  }
});

// @route   GET /api/analytics
// @desc    Get analytics summary and individual usage logs
router.get('/', protect, async (req, res) => {
  try {
    const logs = await WasteLog.find({ user: req.user._id }).sort({ loggedAt: -1 });
    const normalizedLogs = logs.map((entry) => ({
      ...entry.toObject(),
      category: entry.category || 'Other',
      itemName: entry.itemName || 'Unnamed item',
      quantity: entry.quantity ?? 0,
      status: entry.status || entry.outcome,
      estimatedValue:
        Number(entry.price ?? entry.value ?? entry.estimatedValueINR) || 0,
      price: Number(entry.price ?? entry.value ?? entry.estimatedValueINR) || 0,
    }));

    res.json({ logs: normalizedLogs });
  } catch (error) {
    console.error('Error fetching analytics logs:', error);
    res.status(500).json({
      message: error.message || 'Error fetching analytics logs',
      error: error.message,
    });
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