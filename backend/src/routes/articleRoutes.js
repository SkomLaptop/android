const express = require('express');
const {
  getPublishedArticles,
  getPublishedArticleById,
  getAdminArticles,
  uploadInlineArticleImage,
  createArticle,
  updateArticle,
  deleteArticle,
} = require('../controllers/contentController');
const { verifyToken, requireAdmin } = require('../middleware/auth');
const { uploadArticleImage } = require('../config/upload');

const router = express.Router();

router.get('/admin/all', verifyToken, requireAdmin, getAdminArticles);
router.get('/', getPublishedArticles);
router.get('/:id', getPublishedArticleById);
router.post('/inline-image', verifyToken, requireAdmin, uploadArticleImage.single('image'), uploadInlineArticleImage);
router.post('/', verifyToken, requireAdmin, uploadArticleImage.fields([
  { name: 'fotos', maxCount: 10 },
  { name: 'foto', maxCount: 10 },
]), createArticle);
router.put('/:id', verifyToken, requireAdmin, uploadArticleImage.fields([
  { name: 'fotos', maxCount: 10 },
  { name: 'foto', maxCount: 10 },
]), updateArticle);
router.delete('/:id', verifyToken, requireAdmin, deleteArticle);

module.exports = router;
