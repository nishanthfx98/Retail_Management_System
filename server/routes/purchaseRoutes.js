const express = require('express');
const {
  listPurchases,
  createPurchase,
  updatePurchase,
  getPurchaseById,
  deletePurchase,
} = require('../controllers/purchaseController');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { clothPurchaseSchema } = require('../validators/schemas');

const router = express.Router();

router.use(protect);
router.get('/', listPurchases);
router.post('/', validate(clothPurchaseSchema), createPurchase);
router.get('/:id', getPurchaseById);
router.put('/:id', validate(clothPurchaseSchema), updatePurchase);
router.delete('/:id', deletePurchase);

module.exports = router;
