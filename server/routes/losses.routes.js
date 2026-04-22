const express = require('express');
const router = express.Router();
const lossesController = require('../controllers/losses.controller');

router.get('/', lossesController.getAllLosses);
router.get('/stats', lossesController.getLossStats);
router.post('/', lossesController.reportLoss);

module.exports = router;