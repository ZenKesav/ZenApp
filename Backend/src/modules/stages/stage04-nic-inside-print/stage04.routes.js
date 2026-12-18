const express = require('express');
const router = express.Router();
const Stage04Controller = require('./stage04.controller');
const { validateJigSave } = require('./stage04.validation');
const { authMiddleware, optionalAuth, requirePermission } = require('../../../core/middlewares/auth.middleware');

// Optical Port Scanning & Connection (supports /ports and /usb-ports)
router.get('/ports', Stage04Controller.getPorts);
router.post('/ports', Stage04Controller.getPorts);
router.get('/usb-ports', Stage04Controller.getUsbPorts);
router.post('/usb-ports', Stage04Controller.getUsbPorts);

router.post('/connect', Stage04Controller.jigConnect);
router.post('/disconnect', Stage04Controller.disconnect);
router.get('/status', Stage04Controller.getStatus);

// Hardware Protocol Execution (supports /start and /run-test)
router.post('/start', optionalAuth, Stage04Controller.start);
router.post('/run-test', optionalAuth, Stage04Controller.jigRunTest);

// Database Transaction Save & Record Retrieval (supports /save and /save-db)
router.post('/save', optionalAuth, validateJigSave, Stage04Controller.save);
router.post('/save-db', optionalAuth, Stage04Controller.jigSaveDb);
router.get('/records', optionalAuth, Stage04Controller.getRecords);
router.put('/records/:id/qc-status', authMiddleware, requirePermission('PRODUCTION_HOLD', 'PRODUCTION_REJECT', 'QC_TEST_HOLD', 'QC_TEST_REJECT', 'SUPERVISOR_TEST_HOLD', 'SUPERVISOR_TEST_REJECT'), Stage04Controller.updateQcStatus);
router.delete('/records/:id', authMiddleware, requirePermission('PRODUCTION_DELETE'), Stage04Controller.deleteRecord);

// Duplicate IMEI Check & Dynamic Demo Sequence
router.post('/check-duplicates', Stage04Controller.checkDuplicates);
router.get('/next-sequence', Stage04Controller.getNextDemoSequence);

// Laser / Thermal Printer Payload Dispatch & Status Marking
router.post('/print', optionalAuth, Stage04Controller.printPayload);
router.post('/mark-printed', optionalAuth, Stage04Controller.markPrinted);

// QR Code Validation Status Recording
router.post('/validate-qr', optionalAuth, Stage04Controller.updateQrValidation);
router.post('/validate-qr-batch', optionalAuth, Stage04Controller.updateBatchQrValidation);

// Reset State
router.post('/reset', Stage04Controller.reset);

// Stage Pipeline Runner & Generic Test Submission
router.post('/run', optionalAuth, Stage04Controller.run);
router.post('/test', optionalAuth, Stage04Controller.submitTest);
router.get('/:meterNo', optionalAuth, Stage04Controller.getStatusByMeter);

module.exports = router;
