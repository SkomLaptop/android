const express = require('express');
const {
  getKonsultasiPosts,
  createKonsultasiPost,
  getKonsultasiDetail,
  createKomentar,
  updateKonsultasiStatus,
} = require('../controllers/konsultasiController');
const { verifyToken, optionalAuth } = require('../middleware/auth');
const { uploadKonsultasiImage } = require('../config/upload');

const router = express.Router();

router.get('/', optionalAuth, getKonsultasiPosts);
router.post('/', verifyToken, uploadKonsultasiImage.single('foto'), createKonsultasiPost);
router.get('/:id', optionalAuth, getKonsultasiDetail);
router.post('/:id/komentar', verifyToken, createKomentar);
router.put('/:id/status', verifyToken, updateKonsultasiStatus);

module.exports = router;
