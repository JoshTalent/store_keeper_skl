// routes/reports.routes.js
const express = require("express");
const router = express.Router();
const reportsController = require("../controllers/reports.controller");

// Test and health endpoints
router.get("/test", reportsController.testReports);
router.get("/health", reportsController.healthCheck);

// Report endpoints
router.get("/stock-level", reportsController.getStockLevelReport);
router.get("/stock-movement", reportsController.getStockMovementReport);
router.get("/loss-analysis", reportsController.getLossAnalysisReport);
router.get("/item-performance", reportsController.getItemPerformanceReport);
router.get("/dashboard", reportsController.getDashboardReport);

// Export endpoints
router.get("/export", reportsController.exportReport);
router.get("/export/detailed", reportsController.exportDetailedReport); // FIXED: Changed from '/export-detailed'
router.get("/export-options", reportsController.getExportOptions);

module.exports = router;
