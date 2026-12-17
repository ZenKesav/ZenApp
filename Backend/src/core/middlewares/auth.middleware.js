const jwt = require('jsonwebtoken');
const authConfig = require('../../config/auth.config');
const { query } = require('../database/connection');
const { verifyToken } = require('../helpers/crypto.helper');

async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Authentication required. No token provided.' });
    }

    const token = authHeader.split(' ')[1];
    let decoded = verifyToken(token);
    if (!decoded) {
      try {
        decoded = jwt.verify(token, authConfig.jwtSecret);
      } catch (e) {
        decoded = null;
      }
    }

    if (!decoded || !decoded.userId) {
      return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
    }

    const user = await query.get(
      `SELECT id, employee_id, user_name, name, email, phone, role_id, role, status, stage_id, assigned_stage, assigned_by, assigned_at, reassigned_by, reassigned_at, avatar FROM users WHERE id = ?`,
      [decoded.userId]
    );

    if (!user || user.status !== 'ACTIVE') {
      return res.status(401).json({ success: false, message: 'User account is inactive or non-existent.' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
}

async function optionalAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      let decoded = verifyToken(token);
      if (!decoded) {
        try {
          decoded = jwt.verify(token, authConfig.jwtSecret);
        } catch (e) {
          decoded = null;
        }
      }
      if (decoded && decoded.userId) {
        const user = await query.get(
          `SELECT id, employee_id, user_name, name, email, phone, role_id, role, status, stage_id, assigned_stage FROM users WHERE id = ?`,
          [decoded.userId]
        );
        if (user && user.status === 'ACTIVE') {
          req.user = user;
        }
      }
    }
  } catch (err) {
    // Silently continue for optional auth
  }
  next();
}

async function userHasPermission(user, ...codes) {
  if (!user) return false;
  const norm = String(user.role || '').toUpperCase().replace(/\s+/g, '_');
  if (norm === 'ADMIN' || norm === 'ADMINISTRATOR' || norm.includes('ADMIN')) return true;
  if (!codes || codes.length === 0) return true;
  const rows = await query.all(
    `SELECT permission_code FROM role_permissions WHERE UPPER(role_name) = UPPER(?)`,
    [user.role]
  );
  const perms = new Set((rows || []).map(r => r.permission_code));
  return codes.some(c => perms.has(c));
}

function requirePermission(...codes) {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'Authentication required.' });
      }
      const allowed = await userHasPermission(req.user, ...codes);
      if (!allowed) {
        return res.status(403).json({
          success: false,
          message: `Permission denied. Required: ${codes.join(' or ')}`
        });
      }
      next();
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Permission check failed.' });
    }
  };
}

module.exports = {
  authMiddleware,
  authenticate: authMiddleware,
  optionalAuth,
  userHasPermission,
  requirePermission
};
