const express = require('express');
const {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
} = require('../controllers/productController');
const { verifyToken, requireAdmin } = require('../middleware/auth');
const { uploadProductImage, MAX_PRODUCT_IMAGES } = require('../config/upload');

const router = express.Router();

const uploadProductPhotos = uploadProductImage.fields([
  { name: 'fotos', maxCount: MAX_PRODUCT_IMAGES },
  { name: 'foto', maxCount: MAX_PRODUCT_IMAGES },
]);

router.get('/', getProducts);
router.get('/:id', getProductById);

// Khusus admin (mendukung multipart/form-data multi-foto "fotos" atau single "foto", maupun JSON "foto_url"/"foto_urls")
router.post('/', verifyToken, requireAdmin, uploadProductPhotos, createProduct);
router.put('/:id', verifyToken, requireAdmin, uploadProductPhotos, updateProduct);
router.delete('/:id', verifyToken, requireAdmin, deleteProduct);

module.exports = router;
