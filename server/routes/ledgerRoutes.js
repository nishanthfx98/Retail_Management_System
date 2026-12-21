const express = require('express');
const { getShopkeeperLedger } = require('../controllers/ledgerController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);
router.get('/:shopkeeperId', getShopkeeperLedger);

module.exports = router;
