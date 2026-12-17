const express = require('express');
const router = express.Router();
const UserManagementController = require('../controllers/userManagement.controller');
const { authMiddleware, requirePermission } = require('../../../core/middlewares/auth.middleware');

router.use(authMiddleware);

router.get('/', requirePermission('USER_VIEW', 'STAGE_VIEW', 'STAGE_ASSIGN'), UserManagementController.getUsers);
router.put('/profile', UserManagementController.updateOwnProfile);
router.get('/:id', requirePermission('USER_VIEW'), UserManagementController.getUserById);
router.post('/', requirePermission('USER_CREATE'), UserManagementController.createUser);
router.put('/:id', requirePermission('USER_EDIT', 'STAGE_ASSIGN', 'USER_PASSWORD_EDIT'), UserManagementController.updateUser);
router.delete('/:id', requirePermission('USER_DELETE'), UserManagementController.deleteUser);

module.exports = router;
