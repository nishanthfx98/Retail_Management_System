const express = require('express');
const {
  listPayments,
  createPayment,
  getPaymentById,
  deletePayment,
} = require('../controllers/paymentController');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createPaymentSchema } = require('../validators/schemas');

const router = express.Router();

router.use(protect);
router.get('/', listPayments);
router.post('/', validate(createPaymentSchema), createPayment);
router.get('/:id', getPaymentById);
router.delete('/:id', deletePayment);

module.exports = router;
