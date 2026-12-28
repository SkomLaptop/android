const express = require('express');
const {
  createOrder,
  getOrders,
  getOrderById,
  uploadBuktiTransferHandler,
} = require('../controllers/orderController');
const { verifyToken } = require('../middleware/auth');
const { uploadBuktiTransfer } = require('../config/upload');

const router = express.Router();

router.use(verifyToken);

router.post('/', createOrder);
router.get('/', getOrders);
router.get('/:id', getOrderById);
router.post(
  '/:id/upload-bukti',
  uploadBuktiTransfer.single('bukti_transfer'),
  uploadBuktiTransferHandler
);

module.exports = router;
