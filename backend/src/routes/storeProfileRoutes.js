const express = require('express');
const {
  getStoreProfile,
  updateStoreProfile,
} = require('../controllers/storeProfileController');
const { verifyToken, requireAdmin } = require('../middleware/auth');
const { uploadStoreProfileImage } = require('../config/upload');

const router = express.Router();

router.get('/', getStoreProfile);
router.put(
  '/',
  verifyToken,
  requireAdmin,
  uploadStoreProfileImage.array('photos', 10),
  updateStoreProfile
);

module.exports = router;
