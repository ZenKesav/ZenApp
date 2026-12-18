import React, { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../../app/store';
import zenmeterLogo from '../../../assets/images/zenmeter_logo.png';
import zenIcon from '../../../assets/images/favicon_io/zen.jpg';
import { stageManagementService } from '../../../services/apiServices';

import { getUserAssignedStages, isFullAccessUser, getSavedStageForUser, isStageActive } from '../../../utils/stageUtils';

const Sidebar = () => {
  const location = useLocation();
  const { isCollapsed, isMobileOpen, closeMobileSidebar, user, logout, hasPermission, selectedStageId, setSelectedStageId } = useAuth();
  const [dbStages, setDbStages] = useState(null);
  const [isStageMenuOpen, setIsStageMenuOpen] = useState(false);

  useEffect(() => {
    stageManagementService.getStages().then(res => {
      const list = Array.isArray(res) ? res : (res?.stages || res?.data || []);
      setDbStages(list);
    }).catch(err => {
      console.error('Error fetching stages in Sidebar:', err);
    });
  }, []);

  const handleLinkClick = () => {
    if (isMobileOpen) {
      closeMobileSidebar();
    }
  };

  const rawRole = user?.role || 'ADMIN';
  const normRole = rawRole.toUpperCase().replace(/\s+/g, '_');

  const isAdmin = normRole === 'ADMIN' || normRole.includes('ADMIN') || normRole.includes('IT');
  const isSupervisor = normRole === 'SUPERVISOR' || normRole.includes('SUPERVISOR');
  const isOperator = normRole === 'OPERATOR' || normRole.includes('OPERATOR');
  const isQC = normRole === 'QC' || normRole.includes('QC');
  const isReportViewer = normRole === 'REPORT_VIEWER' || normRole.includes('REPORT') || normRole.includes('VIEWER');

  const userAssignedStages = getUserAssignedStages(user);

  // Extract selected stage mode ('all' vs specific stage ID) from store, sessionStorage, or user localStorage
  let selectedMode = selectedStageId;
  if (!selectedMode) {
    try {
      const saved = sessionStorage.getItem('zenmeter_selected_stage_id');
      if (saved === 'all') selectedMode = 'all';
      else if (saved) selectedMode = Number(saved);
      else {
        const localSaved = getSavedStageForUser(user);
        if (localSaved === 'all') selectedMode = 'all';
        else if (localSaved) selectedMode = Number(localSaved);
      }
    } catch (e) { }
  }

  let visibleStageModules = userAssignedStages;

  // Inactive stages must never be shown to users
  if (dbStages && dbStages.length > 0) {
    const activeStageNumSet = new Set(
      dbStages
        .filter(isStageActive)
        .map(s => Number(s.stage_number || s.id))
    );
    visibleStageModules = visibleStageModules.filter(stg => activeStageNumSet.has(Number(stg.id)));
  } else if (Array.isArray(user?.assignedStagesList) && user.assignedStagesList.length > 0) {
    const activeStageNumSet = new Set(
      user.assignedStagesList
        .filter(isStageActive)
        .map(s => Number(s.stage_number || s.id))
    );
    visibleStageModules = visibleStageModules.filter(stg => activeStageNumSet.has(Number(stg.id)));
  }

  if (!isAdmin && !isSupervisor && !isQC && !isFullAccessUser(user) && selectedMode && selectedMode !== 'all') {
    const activeMod = visibleStageModules.find(stg => Number(stg.id) === Number(selectedMode));
    if (activeMod) {
      visibleStageModules = [activeMod];
    }
  }

  return (
    <aside
      id="sidebar"
      className={`sidebar ${isCollapsed ? 'collapsed' : ''} ${isMobileOpen ? 'mobile-show' : ''}`}
    >
      <div className="logo-area border-bottom">
        <NavLink to="/dashboard" className="d-inline-flex align-items-center text-decoration-none" onClick={handleLinkClick}>
          {isCollapsed && !isMobileOpen ? (
            <img
              src={zenIcon}
              alt="Zenmeter Icon"
              style={{ height: '36px', width: '36px', borderRadius: '6px', objectFit: 'cover' }}
            />
          ) : (
            <img
              src={zenmeterLogo}
              alt="Zenmeter Logo"
              style={{ height: '34px', width: 'auto', maxWidth: '170px', objectFit: 'contain' }}
            />
          )}
        </NavLink>
        {/* Mobile Close Drawer Button */}
        <button
          type="button"
          className="btn btn-sm btn-icon btn-light d-lg-none text-secondary"
          onClick={closeMobileSidebar}
          aria-label="Close sidebar navigation"
          title="Close Navigation"
          style={{ width: '32px', height: '32px' }}
        >
          <i className="ti ti-x fs-5"></i>
        </button>
      </div>

      <ul className="nav flex-column mt-2">
        <li className="sidebar-section-header">
          <span className="nav-text">Main Menu</span>
        </li>
        {(isAdmin || hasPermission('DASHBOARD_VIEW')) && (
          <li>
            <NavLink
              to="/dashboard"
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              onClick={handleLinkClick}
              title="Dashboard"
            >
              <i className="ti ti-home"></i>
              <span className="nav-text">Dashboard</span>
            </NavLink>
          </li>
        )}

        {/* MAIN PRODUCTION & DYNAMIC STAGE MODULE NAVIGATION */}
        {(isAdmin || hasPermission('PRODUCTION_VIEW')) && (
          <li>
            <NavLink
              to={isOperator && selectedMode && selectedMode !== 'all' ? `/stage-production?stage=${selectedMode}` : "/stage-production"}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              onClick={handleLinkClick}
              title={isAdmin ? "All Stage Production" : "Stage Production"}
            >
              <i className="ti ti-box-seam"></i>
              <span className="nav-text">{isAdmin ? "All Stage Production" : "Stage Production"}</span>
            </NavLink>
          </li>
        )}

        {(isAdmin || hasPermission('SUPERVISOR_TEST_VIEW')) && (
          <li>
            <NavLink
              to="/supervisor-test"
              className={({ isActive }) => `nav-link ${isActive || location.pathname.startsWith('/supervisor-test') || location.pathname.startsWith('/supervisor/test') ? 'active' : ''}`}
              onClick={handleLinkClick}
              title="Supervisor Test"
            >
              <i className="ti ti-user-check"></i>
              <span className="nav-text">Supervisor Test</span>
            </NavLink>
          </li>
        )}

        {(isAdmin || hasPermission('QC_TEST_VIEW')) && (
          <li>
            <NavLink
              to="/qc-test"
              className={({ isActive }) => `nav-link ${isActive || location.pathname.startsWith('/qc-test') || location.pathname.startsWith('/qc/test') ? 'active' : ''}`}
              onClick={handleLinkClick}
              title="QC Test"
            >
              <i className="ti ti-shield-check"></i>
              <span className="nav-text">QC Test</span>
            </NavLink>
          </li>
        )}

        {(isAdmin || (isReportViewer && !isQC)) && (
          <li>
            <NavLink
              to="/reports"
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              onClick={handleLinkClick}
              title="Reports"
            >
              <i className="ti ti-receipt"></i>
              <span className="nav-text">Reports</span>
            </NavLink>
          </li>
        )}

        {/* SYSTEM & SUPERVISOR SECTION FOR SUPERVISORS */}
        {isSupervisor && !isAdmin && (hasPermission('USER_VIEW') || hasPermission('STAGE_VIEW')) && (
          <>
            <li className="sidebar-section-header">
              <span className="nav-text">System & Supervisor</span>
            </li>
            {hasPermission('USER_VIEW') && (
              <li>
                <NavLink
                  to="/users"
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                  onClick={handleLinkClick}
                  title="User Management"
                >
                  <i className="ti ti-users"></i>
                  <span className="nav-text">User Management</span>
                </NavLink>
              </li>
            )}
            {hasPermission('STAGE_VIEW') && (
              <li>
                <NavLink
                  to="/stage-management"
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                  onClick={handleLinkClick}
                  title="Stage Management"
                >
                  <i className="ti ti-subtask"></i>
                  <span className="nav-text">Stage Management</span>
                </NavLink>
              </li>
            )}
          </>
        )}

        {/* DYNAMIC STAGE CONSOLES ACCORDING TO LOGGED-IN USER ASSIGNED STAGES */}
        {visibleStageModules.length > 0 && !isReportViewer && !isAdmin && (
          <>
            <li className="sidebar-section-header">
              <span className="nav-text">Stage Modules</span>
            </li>
            {visibleStageModules.length === 1 ? (
              <li>
                <NavLink
                  to={`/stages/${visibleStageModules[0].id}`}
                  end
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                  onClick={handleLinkClick}
                  title={`S${visibleStageModules[0].id}: ${visibleStageModules[0].name}`}
                >
                  <i className={`ti ${visibleStageModules[0].icon || 'ti-tools'}`}></i>
                  <span className="nav-text">{`S${visibleStageModules[0].id}: ${visibleStageModules[0].shortName || visibleStageModules[0].name}`}</span>
                </NavLink>
              </li>
            ) : (
              <>
                <li>
                  <button
                    type="button"
                    className={`nav-link border-0 text-start ${location.pathname.startsWith('/stages/') ? 'active' : ''}`}
                    style={{
                      width: !isCollapsed || isMobileOpen ? 'calc(100% - 20px)' : 'calc(100% - 16px)',
                      backgroundColor: location.pathname.startsWith('/stages/') ? 'var(--primary-light)' : 'transparent'
                    }}
                    onClick={() => setIsStageMenuOpen((prev) => !prev)}
                    aria-expanded={isStageMenuOpen}
                    title="Stage Modules"
                  >
                    <i className="ti ti-layers-intersect"></i>
                    <span className="nav-text flex-grow-1">Stages</span>
                    <i
                      className={`ti ${isStageMenuOpen ? 'ti-chevron-up' : 'ti-chevron-down'} nav-text ms-auto me-0`}
                      style={{ fontSize: '0.95rem' }}
                    ></i>
                  </button>
                </li>
                {isStageMenuOpen && visibleStageModules.map((stg) => (
                  <li key={stg.id}>
                    <NavLink
                      to={`/stages/${stg.id}`}
                      end
                      className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                      style={!isCollapsed || isMobileOpen ? {
                        fontSize: '0.78rem',
                        lineHeight: 1.25,
                        whiteSpace: 'normal',
                        padding: '0.45rem 0.65rem 0.45rem 1.35rem'
                      } : undefined}
                      onClick={() => {
                        setIsStageMenuOpen(false);
                        handleLinkClick();
                      }}
                      title={`S${stg.id}: ${stg.name}`}
                    >
                      <i
                        className={`ti ${stg.icon || 'ti-tools'}`}
                        style={!isCollapsed || isMobileOpen ? { fontSize: '1.05rem', marginRight: '0.5rem' } : undefined}
                      ></i>
                      <span className="nav-text">{`S${stg.id}: ${stg.shortName || stg.name}`}</span>
                    </NavLink>
                  </li>
                ))}
              </>
            )}
          </>
        )}

        {(isAdmin || hasPermission('ROLE_MANAGE') || hasPermission('SYSTEM_SETTINGS') || hasPermission('SHIFT_VIEW') || (!isSupervisor && (hasPermission('USER_VIEW') || hasPermission('STAGE_VIEW')))) && (
          <>
            <li className="sidebar-section-header">
              <span className="nav-text">System & Admin</span>
            </li>
            {(isAdmin || (!isSupervisor && hasPermission('USER_VIEW'))) && (
              <>
                <li>
                  <NavLink
                    to="/users"
                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                    onClick={handleLinkClick}
                    title="Users"
                  >
                    <i className="ti ti-users"></i>
                    <span className="nav-text">User Management</span>
                  </NavLink>
                </li>
              </>
            )}
            {(isAdmin || hasPermission('ROLE_MANAGE')) && (
              <li>
                <NavLink
                  to="/roles"
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                  onClick={handleLinkClick}
                  title="Role Management"
                >
                  <i className="ti ti-user-shield"></i>
                  <span className="nav-text">Role Management</span>
                </NavLink>
              </li>
            )}
            {(isAdmin || hasPermission('SHIFT_VIEW')) && (
              <li>
                <NavLink
                  to="/shifts"
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                  onClick={handleLinkClick}
                  title="Shift Management"
                >
                  <i className="ti ti-clock-play"></i>
                  <span className="nav-text">Shift Management</span>
                </NavLink>
              </li>
            )}
            {(isAdmin || (!isSupervisor && hasPermission('STAGE_VIEW'))) && (
              <li>
                <NavLink
                  to="/stage-management"
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                  onClick={handleLinkClick}
                  title="Stage Management"
                >
                  <i className="ti ti-subtask"></i>
                  <span className="nav-text">Stage Management</span>
                </NavLink>
              </li>
            )}
            {(isAdmin || hasPermission('SYSTEM_SETTINGS')) && (
              <li>
                <NavLink
                  to="/settings"
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                  onClick={handleLinkClick}
                  title="Settings"
                >
                  <i className="ti ti-settings"></i>
                  <span className="nav-text">Settings</span>
                </NavLink>
              </li>
            )}
            {(isAdmin || hasPermission('ROLE_MANAGE')) && (
              <li>
                <NavLink
                  to="/permissions"
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                  onClick={handleLinkClick}
                  title="Permissions"
                >
                  <i className="ti ti-lock-access"></i>
                  <span className="nav-text">Permissions</span>
                </NavLink>
              </li>
            )}
          </>
        )}



        <li className="sidebar-section-header">
          <span className="nav-text">Account</span>
        </li>
        {user ? (
          <>
            <li>
              <NavLink
                to="/profile"
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                onClick={handleLinkClick}
                title="User Profile"
              >
                <i className="ti ti-user-circle"></i>
                <span className="nav-text">User Profile</span>
              </NavLink>
            </li>
            <li>
              <button
                type="button"
                className="nav-link border-0 bg-transparent text-danger w-100 text-start"
                onClick={() => {
                  handleLinkClick();
                  logout();
                }}
                title="Log out"
              >
                <i className="ti ti-logout text-danger"></i>
                <span className="nav-text text-danger">Log out</span>
              </button>
            </li>
          </>
        ) : (
          <>
            <li>
              <NavLink
                to="/signin"
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                onClick={handleLinkClick}
                title="Sign In"
              >
                <i className="ti ti-logout"></i>
                <span className="nav-text">Sign In</span>
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/signup"
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                onClick={handleLinkClick}
                title="Sign Up"
              >
                <i className="ti ti-user-plus"></i>
                <span className="nav-text">Sign Up</span>
              </NavLink>
            </li>
          </>
        )}
      </ul>
    </aside>
  );
};

export default Sidebar;
