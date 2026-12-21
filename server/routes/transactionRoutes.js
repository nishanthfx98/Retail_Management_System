const express = require('express');
const {
  listTransactions,
  createTransaction,
  updateTransaction,
  getTransactionById,
  deleteTransaction,
} = require('../controllers/transactionController');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createTransactionSchema, updateTransactionSchema } = require('../validators/schemas');

const router = express.Router();

router.use(protect);
router.get('/', listTransactions);
router.post('/', validate(createTransactionSchema), createTransaction);
router.get('/:id', getTransactionById);
router.put('/:id', validate(updateTransactionSchema), updateTransaction);
router.delete('/:id', deleteTransaction);

module.exports = router;
