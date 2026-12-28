const express = require('express');
const {
  register,
  login,
  verifyEmailCode,
  resendVerification,
  changePassword,
  getMe,
} = require('../controllers/authController');
const { verifyToken } = require('../middleware/auth');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/verify-email', verifyEmailCode);
router.post('/resend-verification', resendVerification);
router.post('/change-password', verifyToken, changePassword);
router.get('/me', verifyToken, getMe);

module.exports = router;
