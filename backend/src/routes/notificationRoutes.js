const express = require('express');
const {
  registerPushToken,
  unregisterPushToken,
} = require('../controllers/notificationController');
const { verifyToken } = require('../middleware/auth');

const router = express.Router();

router.post('/push-token', verifyToken, registerPushToken);
router.delete('/push-token', verifyToken, unregisterPushToken);

module.exports = router;
