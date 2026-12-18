const express = require('express');
const router = express.Router();
const StageManagementController = require('../controllers/stageManagement.controller');
const StageFormController = require('../controllers/stageForm.controller');
const { authMiddleware, optionalAuth, requirePermission } = require('../../../core/middlewares/auth.middleware');

router.use(optionalAuth);

// Stage Work Forms / Work Orders
router.post('/upload-actual-print', StageFormController.uploadActualPrintFile);
router.get('/forms/active', StageFormController.getActiveForm);
router.get('/forms/:id/dlms-secrets', authMiddleware, StageFormController.getDlmsSecrets);
router.get('/forms', StageFormController.getForms);
router.post('/forms', authMiddleware, requirePermission('WORK_ID_CREATE', 'STAGE_CREATE'), StageFormController.createForm);
router.put('/forms/:id/assign', authMiddleware, requirePermission('WORK_ID_ASSIGN', 'STAGE_ASSIGN'), StageFormController.assignForm);
router.put('/forms/:id', authMiddleware, requirePermission('WORK_ID_EDIT', 'STAGE_EDIT'), StageFormController.updateForm);
router.delete('/forms/:id', authMiddleware, requirePermission('WORK_ID_DELETE', 'STAGE_DELETE'), StageFormController.deleteForm);

// Stage Master CRUD
router.get('/', StageManagementController.getStages);
router.post('/', authMiddleware, requirePermission('STAGE_CREATE'), StageManagementController.createStage);
router.put('/:id', authMiddleware, requirePermission('STAGE_EDIT'), StageManagementController.updateStage);
router.delete('/:id', authMiddleware, requirePermission('STAGE_DELETE'), StageManagementController.deleteStage);

module.exports = router;
