const express = require('express');
const router = express.Router();
const QcController = require('./qc.controller');
const { validateQcTest, validateInspect } = require('./qc.validation');
const { authMiddleware, optionalAuth, requirePermission } = require('../../core/middlewares/auth.middleware');

router.get('/queue', optionalAuth, QcController.getQueue);
router.post('/inspect', optionalAuth, validateInspect, QcController.inspect);

router.get('/', optionalAuth, QcController.getTests);
router.post('/', optionalAuth, validateQcTest, QcController.createTest);
router.put('/:id/qc-status', authMiddleware, requirePermission('QC_TEST_HOLD', 'QC_TEST_REJECT', 'PRODUCTION_HOLD', 'PRODUCTION_REJECT'), QcController.updateQcStatus);
router.delete('/:id', authMiddleware, requirePermission('QC_TEST_DELETE'), QcController.deleteTest);

module.exports = router;
