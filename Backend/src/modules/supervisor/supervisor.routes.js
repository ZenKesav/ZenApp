const express = require('express');
const router = express.Router();
const SupervisorController = require('./supervisor.controller');
const { validateCreateSupervisorTest } = require('./supervisor.validation');
const { authMiddleware, optionalAuth, requirePermission } = require('../../core/middlewares/auth.middleware');

router.get('/', optionalAuth, SupervisorController.getTests);
router.post('/', optionalAuth, validateCreateSupervisorTest, SupervisorController.createTest);
router.put('/:id/qc-status', authMiddleware, requirePermission('SUPERVISOR_TEST_HOLD', 'SUPERVISOR_TEST_REJECT', 'PRODUCTION_HOLD', 'PRODUCTION_REJECT'), SupervisorController.updateQcStatus);
router.delete('/:id', authMiddleware, requirePermission('SUPERVISOR_TEST_DELETE'), SupervisorController.deleteTest);

module.exports = router;
