const AdminService = require('../services/admin.service');
const { userHasPermission } = require('../../../core/middlewares/auth.middleware');

function isAdminUser(u) {
  const norm = String(u?.role || '').toUpperCase().replace(/\s+/g, '_');
  return norm === 'ADMIN' || norm === 'ADMINISTRATOR' || norm.includes('ADMIN');
}

function isRestrictedRoleForSupervisor(roleName) {
  const norm = String(roleName || '').toUpperCase().replace(/\s+/g, '_');
  return norm === 'ADMIN' || norm === 'ADMINISTRATOR' || norm.includes('ADMIN') || norm === 'SUPERVISOR' || norm.includes('SUPERVISOR');
}

const UserManagementController = {
  async getUsers(req, res, next) {
    try {
      const users = await AdminService.getUsers(req.query);
      return res.status(200).json({ success: true, count: users.length, users, data: users });
    } catch (err) {
      next(err);
    }
  },

  async getUserById(req, res, next) {
    try {
      const user = await AdminService.getUserById(req.params.id);
      return res.status(200).json({ success: true, user, data: user });
    } catch (err) {
      return res.status(404).json({ success: false, message: err.message });
    }
  },

  async createUser(req, res, next) {
    try {
      const targetRole = req.body?.role;
      if (!isAdminUser(req.user) && isRestrictedRoleForSupervisor(targetRole)) {
        return res.status(403).json({
          success: false,
          message: 'Permission denied. Supervisors cannot create Admin or Supervisor accounts.'
        });
      }
      const newUser = await AdminService.createUser(req.body);
      return res.status(201).json({ success: true, message: 'User created successfully', user: newUser, data: newUser });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  async updateUser(req, res, next) {
    try {
      const body = req.body || {};
      if (body.password && !(await userHasPermission(req.user, 'USER_PASSWORD_EDIT'))) {
        return res.status(403).json({ success: false, message: 'Permission denied. Required: USER_PASSWORD_EDIT' });
      }
      const hasStageAssignFields = body.assigned_stages !== undefined || body.assigned_stage !== undefined || body.stage_id !== undefined;
      const nonStageKeys = Object.keys(body).filter(k => !['assigned_stages', 'assigned_stage', 'stage_id', 'updated_by', 'reassigned_by', 'reassigned_at', 'password'].includes(k));
      if (nonStageKeys.length > 0 && !(await userHasPermission(req.user, 'USER_EDIT'))) {
        return res.status(403).json({ success: false, message: 'Permission denied. Required: USER_EDIT' });
      }
      if (hasStageAssignFields && !(await userHasPermission(req.user, 'STAGE_ASSIGN', 'USER_EDIT'))) {
        return res.status(403).json({ success: false, message: 'Permission denied. Required: STAGE_ASSIGN' });
      }

      if (!isAdminUser(req.user)) {
        const existingTarget = await AdminService.getUserById(req.params.id);
        if (isRestrictedRoleForSupervisor(existingTarget?.role) || (body.role && isRestrictedRoleForSupervisor(body.role))) {
          return res.status(403).json({
            success: false,
            message: 'Permission denied. Supervisors cannot edit or assign Admin or Supervisor roles.'
          });
        }
      }

      const updatedUser = await AdminService.updateUser(req.params.id, body);
      return res.status(200).json({ success: true, message: 'User updated successfully', user: updatedUser, data: updatedUser });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  async updateOwnProfile(req, res, next) {
    try {
      if (!req.user || !req.user.id) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }
      const { name, user_name, avatar, password } = req.body || {};
      const updatePayload = {};
      if (name !== undefined) updatePayload.name = name;
      if (user_name !== undefined) updatePayload.user_name = user_name;
      if (avatar !== undefined) updatePayload.avatar = avatar;
      if (password !== undefined && String(password).trim() !== '') {
        if (!(await userHasPermission(req.user, 'PROFILE_PASSWORD_EDIT'))) {
          return res.status(403).json({ success: false, message: 'Permission denied. Required: PROFILE_PASSWORD_EDIT' });
        }
        updatePayload.password = String(password);
      }

      const updatedUser = await AdminService.updateUser(req.user.id, updatePayload);
      return res.status(200).json({
        success: true,
        message: 'Profile updated successfully',
        user: updatedUser,
        data: updatedUser
      });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  async deleteUser(req, res, next) {
    try {
      await AdminService.deleteUser(req.params.id);
      return res.status(200).json({ success: true, message: 'User deleted successfully' });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }
};

module.exports = UserManagementController;
