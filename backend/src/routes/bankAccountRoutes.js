const express = require('express');
const {
  getBankAccounts,
  getAdminBankAccounts,
  createBankAccount,
  updateBankAccount,
  deleteBankAccount,
} = require('../controllers/bankAccountController');
const { verifyToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/', getBankAccounts);
router.get('/admin/all', verifyToken, requireAdmin, getAdminBankAccounts);
router.post('/', verifyToken, requireAdmin, createBankAccount);
router.put('/:id', verifyToken, requireAdmin, updateBankAccount);
router.delete('/:id', verifyToken, requireAdmin, deleteBankAccount);

module.exports = router;
