import React, { lazy } from 'react';

const SupervisorTest = lazy(() => import('./SupervisorTest'));
const StageOverridePage = lazy(() => import('./StageOverridePage'));
const AuditTrailPage = lazy(() => import('./AuditTrailPage'));
const StageProductionDetailView = lazy(() => import('../analysis/production/StageProductionDetailView'));

export const supervisorRoutes = [
  { path: 'supervisor', element: <SupervisorTest /> },
  { path: 'supervisor/test', element: <SupervisorTest /> },
  { path: 'supervisor-test', element: <SupervisorTest /> },
  { path: 'supervisor-test-view-details/:id', element: <StageProductionDetailView /> },
  { path: 'supervisor-test/details-view/:id', element: <StageProductionDetailView /> },
  { path: 'supervisor-test/view/:id', element: <StageProductionDetailView /> },
  { path: 'supervisor/override', element: <StageOverridePage /> },
  { path: 'supervisor/audit', element: <AuditTrailPage /> }
];

export default supervisorRoutes;
