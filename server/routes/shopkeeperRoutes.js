const express = require('express');
const {
  listShopkeepers,
  createShopkeeper,
  updateShopkeeper,
  getShopkeeperById,
  deleteShopkeeper,
} = require('../controllers/shopkeeperController');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { shopkeeperSchema } = require('../validators/schemas');

const router = express.Router();

router.use(protect);
router.get('/', listShopkeepers);
router.post('/', validate(shopkeeperSchema), createShopkeeper);
router.get('/:id', getShopkeeperById);
router.put('/:id', validate(shopkeeperSchema), updateShopkeeper);
router.delete('/:id', deleteShopkeeper);

module.exports = router;
