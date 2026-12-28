const express = require('express');
const {
  getKonsultasiPosts,
  createKonsultasiPost,
  getKonsultasiDetail,
  createKomentar,
  updateKonsultasiStatus,
} = require('../controllers/konsultasiController');
const { verifyToken } = require('../middleware/auth');
const { uploadKonsultasiImage } = require('../config/upload');

const router = express.Router();

router.get('/', verifyToken, getKonsultasiPosts);
router.post('/', verifyToken, uploadKonsultasiImage.single('foto'), createKonsultasiPost);
router.get('/:id', verifyToken, getKonsultasiDetail);
router.post('/:id/komentar', verifyToken, uploadKonsultasiImage.single('foto'), createKomentar);
router.put('/:id/status', verifyToken, updateKonsultasiStatus);

module.exports = router;
