const express = require('express');
const {
  getAdminOrders,
  updateOrderStatus,
} = require('../controllers/orderController');
const { verifyToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(verifyToken, requireAdmin);

router.get('/', getAdminOrders);
router.put('/:id/status', updateOrderStatus);

module.exports = router;
