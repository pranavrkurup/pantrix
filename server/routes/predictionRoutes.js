const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const {
  getMLHealth,
  getPantryPredictions,
  simulatePrediction,
} = require('../controllers/predictionController');

const protect =
  typeof authMiddleware === 'function'
    ? authMiddleware
    : authMiddleware.protect || authMiddleware.auth || authMiddleware.verifyToken;

router.get('/health', getMLHealth);
router.get('/', protect, getPantryPredictions);
router.post('/simulate', protect, simulatePrediction);

module.exports = router;
