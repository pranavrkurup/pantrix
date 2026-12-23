const InventoryItem = require('../models/InventoryItem');
const User = require('../models/User');

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://127.0.0.1:5001';

const toISODate = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

async function callMLService(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(`${ML_SERVICE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err = new Error(data.error || `ML service responded with ${response.status}`);
      err.status = response.status;
      throw err;
    }
    return data;
  } catch (err) {
    if (err.name === 'AbortError' || err.cause?.code === 'ECONNREFUSED' || !err.status) {
      const serviceErr = new Error(
        'ML prediction service is unreachable. Make sure Flask (ml-service/app.py) is running on port 5001.'
      );
      serviceErr.status = 503;
      throw serviceErr;
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

// GET /api/predictions/health
exports.getMLHealth = async (req, res) => {
  try {
    const data = await callMLService('/health', { method: 'GET' });
    return res.status(200).json(data);
  } catch (err) {
    return res.status(err.status || 503).json({
      status: 'offline',
      message: err.message,
    });
  }
};

// GET /api/predictions
exports.getPantryPredictions = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id || req.userId;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized user.' });
    }

    let householdSize = Number(req.user?.householdSize);
    if (!householdSize) {
      const userDoc = await User.findById(userId).select('householdSize').lean();
      householdSize = Number(userDoc?.householdSize) || 2;
    }

    const items = await InventoryItem.find({
      $or: [{ user: userId }, { userId }],
    }).lean();

    if (items.length === 0) {
      return res.status(200).json({
        household_size: householdSize,
        summary: {
          total_items: 0,
          critical_count: 0,
          high_count: 0,
          medium_count: 0,
          low_count: 0,
          waste_risk_count: 0,
          restock_needed_count: 0,
        },
        predictions: [],
        skipped: [],
      });
    }

    const payload = {
      household_size: householdSize,
      items: items.map((item) => ({
        _id: String(item._id),
        name: item.name,
        category: item.category || 'Other',
        quantity: Number(item.quantity),
        unit: item.unit || 'pcs',
        purchaseDate: toISODate(item.purchaseDate || item.createdAt),
        expiryDate: toISODate(item.expiryDate),
      })),
    };

    const mlResult = await callMLService('/predict/batch', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    return res.status(200).json(mlResult);
  } catch (err) {
    return res.status(err.status || 500).json({
      message: err.message || 'Failed to generate pantry predictions.',
    });
  }
};

// POST /api/predictions/simulate
exports.simulatePrediction = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id || req.userId;
    let defaultHousehold = Number(req.user?.householdSize);

    if (!defaultHousehold && userId) {
      const userDoc = await User.findById(userId).select('householdSize').lean();
      defaultHousehold = Number(userDoc?.householdSize) || 2;
    }

    const body = {
      ...req.body,
      household_size: Number(
        req.body?.household_size ?? req.body?.householdSize ?? defaultHousehold ?? 2
      ),
    };

    const mlResult = await callMLService('/predict', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    return res.status(200).json(mlResult);
  } catch (err) {
    return res.status(err.status || 500).json({
      message: err.message || 'Failed to run prediction simulation.',
    });
  }
};
