const express = require('express');
const {
  getAdminUsers,
  getAdminAccounts,
  updateOwnProfilePhoto,
  createAdminAccount,
  updateAdminAccount,
  createMember,
  updateMember,
  deleteMember,
} = require('../controllers/userController');
const { verifyToken, requireAdmin } = require('../middleware/auth');
const { uploadUserProfileImage } = require('../config/upload');

const router = express.Router();

router.put('/profile/photo', verifyToken, uploadUserProfileImage.single('foto'), updateOwnProfilePhoto);
router.use(verifyToken, requireAdmin);
router.get('/admin/all', getAdminUsers);
router.get('/admins', getAdminAccounts);
router.post('/admins', createAdminAccount);
router.put('/admins/:id', updateAdminAccount);
router.post('/', createMember);
router.put('/:id', updateMember);
router.delete('/:id', deleteMember);

module.exports = router;
