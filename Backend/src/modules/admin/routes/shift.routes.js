const express = require('express');
const router = express.Router();
const ShiftManagementController = require('../controllers/shiftManagement.controller');
const { authenticate, requirePermission } = require('../../../core/middlewares/auth.middleware');

router.use(authenticate);

router.get('/', ShiftManagementController.getShifts);
router.post('/', requirePermission('SHIFT_CREATE'), ShiftManagementController.createShift);
router.get('/:id', ShiftManagementController.getShiftById);
router.put('/:id', requirePermission('SHIFT_EDIT'), ShiftManagementController.updateShift);
router.put('/:id/status', requirePermission('SHIFT_EDIT'), ShiftManagementController.updateStatus);
router.patch('/:id/status', requirePermission('SHIFT_EDIT'), ShiftManagementController.updateStatus);
router.delete('/:id', requirePermission('SHIFT_DELETE'), ShiftManagementController.deleteShift);

module.exports = router;
