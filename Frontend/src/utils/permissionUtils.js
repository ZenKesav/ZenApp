export function checkPermission(userPermissions = [], requiredPermission) {
  if (!requiredPermission) return true;
  return userPermissions.includes(requiredPermission);
}

/**
 * Returns true when stage production metrics (Target / Completed / Remaining)
 * should be hidden for the current user (Supervisor and QC roles).
 */
export function shouldHideStageProductionMetrics(user) {
  const rawRole = (user?.role || '').toUpperCase().replace(/\s+/g, '_');
  const isSupervisor = rawRole === 'SUPERVISOR' || rawRole.includes('SUPERVISOR');
  const isQC = rawRole === 'QC' || rawRole.includes('QC') || rawRole.includes('QUALITY');
  return isSupervisor || isQC;
}
