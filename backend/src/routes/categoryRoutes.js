const express = require('express');
const {
  getCategories,
  getAdminCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} = require('../controllers/categoryController');
const { verifyToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/', getCategories);
router.get('/admin/all', verifyToken, requireAdmin, getAdminCategories);
router.post('/', verifyToken, requireAdmin, createCategory);
router.put('/:id', verifyToken, requireAdmin, updateCategory);
router.delete('/:id', verifyToken, requireAdmin, deleteCategory);

module.exports = router;
