const express = require('express');
const { getSalesReport, getOutstandingReport } = require('../controllers/reportController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);
router.get('/sales', getSalesReport);
router.get('/outstanding', getOutstandingReport);

module.exports = router;
