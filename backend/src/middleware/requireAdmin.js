const ApiError = require('../utils/ApiError');

function requireAdmin(req, res, next) {
  if (!req.agent || !['super_admin', 'admin', 'supervisor'].includes(req.agent.role)) {
    return next(ApiError.forbidden('Admin access required'));
  }
  next();
}

function requireSuperAdmin(req, res, next) {
  if (!req.agent || req.agent.role !== 'super_admin') {
    return next(ApiError.forbidden('Super admin access required'));
  }
  next();
}

function requireSupervisor(req, res, next) {
  if (!req.agent || req.agent.role !== 'supervisor') {
    return next(ApiError.forbidden('Supervisor access required'));
  }
  next();
}

module.exports = { requireAdmin, requireSuperAdmin, requireSupervisor };
