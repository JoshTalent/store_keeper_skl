// routes/stock.routes.js
const express = require('express');
const router = express.Router();
const stockController = require('../controllers/stock.controller');

// ============================================
// Main transaction routes
// ============================================
router.post('/in', stockController.stockIn);
router.post('/out', stockController.stockOut);

// ============================================
// Daily limit management
// ============================================
router.get('/check-limit/:itemId', stockController.checkDailyLimit);

// ============================================
// Summary and analytics
// ============================================
router.get('/summary', stockController.getStockSummary);
router.get('/daily-summary', stockController.getDailySummary);
router.get('/monthly-trends', stockController.getMonthlyTrends);

// ============================================
// Transaction listing and details
// ============================================
router.get('/transactions', stockController.getStockTransactions);
router.get('/:id', stockController.getTransactionById);

// ============================================
// Item-specific reports
// ============================================
router.get('/item/:itemId/movement', stockController.getItemMovementReport);

// ============================================
// Admin routes
// ============================================
router.delete('/:id', stockController.deleteTransaction);
router.post('/bulk', stockController.bulkCreateTransactions);

// ============================================
// Legacy support
// ============================================
router.get('/', stockController.getStockTransactions);

module.exports = router;