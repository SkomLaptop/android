const express = require('express');
const {
  getRegulations,
  getRegulationByType,
  getAdminRegulations,
  createRegulation,
  updateRegulation,
  deleteRegulation,
} = require('../controllers/regulationController');
const { verifyToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/admin/all', verifyToken, requireAdmin, getAdminRegulations);
router.get('/', getRegulations);
router.get('/:jenis', getRegulationByType);
router.post('/', verifyToken, requireAdmin, createRegulation);
router.put('/:jenis', verifyToken, requireAdmin, updateRegulation);
router.delete('/:jenis', verifyToken, requireAdmin, deleteRegulation);

module.exports = router;
