const express = require('express');
const {
  getMemberServiceHistory,
  getAllServiceHistory,
  createServiceRecord,
  updateServiceRecord,
  deleteServiceRecord,
} = require('../controllers/serviceHistoryController');
const { verifyToken, requireAdmin } = require('../middleware/auth');
const { uploadServiceHistoryPdfs } = require('../config/upload');

const router = express.Router();
const uploadPdfs = uploadServiceHistoryPdfs.fields([
  { name: 'tanda_terima', maxCount: 1 },
  { name: 'invoice', maxCount: 1 },
]);

router.get('/', verifyToken, getMemberServiceHistory);
router.get('/admin/all', verifyToken, requireAdmin, getAllServiceHistory);
router.post('/', verifyToken, requireAdmin, uploadPdfs, createServiceRecord);
router.put('/:id', verifyToken, requireAdmin, uploadPdfs, updateServiceRecord);
router.delete('/:id', verifyToken, requireAdmin, deleteServiceRecord);

module.exports = router;
