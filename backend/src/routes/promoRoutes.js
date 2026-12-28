const express = require('express');
const {
  getActivePromos,
  getAdminPromos,
  createPromo,
  updatePromo,
  deletePromo,
} = require('../controllers/contentController');
const { verifyToken, requireAdmin } = require('../middleware/auth');
const { uploadPromoImage } = require('../config/upload');

const router = express.Router();

router.get('/admin/all', verifyToken, requireAdmin, getAdminPromos);
router.get('/', getActivePromos);
router.post('/', verifyToken, requireAdmin, uploadPromoImage.single('gambar'), createPromo);
router.put('/:id', verifyToken, requireAdmin, uploadPromoImage.single('gambar'), updatePromo);
router.delete('/:id', verifyToken, requireAdmin, deletePromo);

module.exports = router;
