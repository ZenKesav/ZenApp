import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../app/store';
import { roleService, permissionService } from '../../services/apiServices';
import { showSuccessAlert, showErrorAlert } from '../../utils/swal';

const DASHBOARD_CODES = [
  { code: 'DASHBOARD_VIEW', label: 'Show Dashboard', desc: 'Show or hide the Dashboard menu and page for this role' }
];

const USER_PROFILE_CODES = [
  { code: 'PROFILE_PASSWORD_EDIT', label: 'Edit Profile Password', desc: 'Allow users in this role to change their own password in User Profile' }
];

const USER_MGMT_CODES = [
  { code: 'USER_VIEW', label: 'View Users', desc: 'View user list and user details' },
  { code: 'USER_CREATE', label: 'Create Users', desc: 'Create new user accounts' },
  { code: 'USER_EDIT', label: 'Edit Users', desc: 'Edit user profile, role, and status' },
  { code: 'USER_DELETE', label: 'Delete Users', desc: 'Delete user accounts' },
  { code: 'USER_PASSWORD_EDIT', label: 'Edit User Password', desc: 'Change or reset user passwords' }
];

const STAGE_CODES = [
  { code: 'STAGE_VIEW', label: 'View Stages', desc: 'View stage list and stage details' },
  { code: 'STAGE_CREATE', label: 'Create Stages', desc: 'Create new manufacturing stages' },
  { code: 'STAGE_EDIT', label: 'Edit Stages', desc: 'Edit stage configuration and status' },
  { code: 'STAGE_DELETE', label: 'Delete Stages', desc: 'Delete stages' }
];

const WORK_ID_CODES = [
  { code: 'WORK_ID_CREATE', label: 'Create Work ID', desc: 'Create new Work IDs / work orders in Stage Management' },
  { code: 'WORK_ID_EDIT', label: 'Edit Work ID', desc: 'Edit existing Work IDs in Stage Management' },
  { code: 'WORK_ID_ASSIGN', label: 'Assign Work ID', desc: 'Assign Work IDs to operators' },
  { code: 'WORK_ID_DELETE', label: 'Delete Work ID', desc: 'Delete Work IDs in Stage Management' }
];

const STAGE_MGMT_CODES = [...STAGE_CODES, ...WORK_ID_CODES];

const PERMISSION_MGMT_CODES = [
  { code: 'ROLE_MANAGE', label: 'Manage Roles & Permissions', desc: 'Manage roles and configure role permissions' }
];

const PRODUCTION_CODES = [
  { code: 'PRODUCTION_VIEW', label: 'View Stage Production', desc: 'Show Stage Production menu and view production records' },
  { code: 'PRODUCTION_HOLD', label: 'Hold Stage Production', desc: 'Hold Stage Production records and NIC channels with reason' },
  { code: 'PRODUCTION_REJECT', label: 'Reject Stage Production', desc: 'Reject Stage Production records and NIC channels with reason' },
  { code: 'PRODUCTION_DELETE', label: 'Delete Stage Production', desc: 'Delete Stage Production records' }
];

const SUPERVISOR_TEST_CODES = [
  { code: 'SUPERVISOR_TEST_VIEW', label: 'View Supervisor Test', desc: 'Show Supervisor Test menu and view supervisor test records' },
  { code: 'SUPERVISOR_TEST_HOLD', label: 'Hold Supervisor Test', desc: 'Hold Supervisor Test records and NIC channels with reason' },
  { code: 'SUPERVISOR_TEST_REJECT', label: 'Reject Supervisor Test', desc: 'Reject Supervisor Test records and NIC channels with reason' },
  { code: 'SUPERVISOR_TEST_DELETE', label: 'Delete Supervisor Test', desc: 'Delete Supervisor Test records' }
];

const QC_TEST_CODES = [
  { code: 'QC_TEST_VIEW', label: 'View QC Test', desc: 'Show QC Test menu and view QC test records' },
  { code: 'QC_TEST_HOLD', label: 'Hold QC Test', desc: 'Hold QC Test records and NIC channels with reason' },
  { code: 'QC_TEST_REJECT', label: 'Reject QC Test', desc: 'Reject QC Test records and NIC channels with reason' },
  { code: 'QC_TEST_DELETE', label: 'Delete QC Test', desc: 'Delete QC Test records' }
];

const SHIFT_MGMT_CODES = [
  { code: 'SHIFT_VIEW', label: 'View Shifts', desc: 'Show Shift Management menu and view shifts' },
  { code: 'SHIFT_CREATE', label: 'Create Shifts', desc: 'Create new shifts with active/inactive status' },
  { code: 'SHIFT_EDIT', label: 'Edit Shifts', desc: 'Edit shift timings, schedule, and status' },
  { code: 'SHIFT_DELETE', label: 'Delete Shifts', desc: 'Delete shifts' }
];

const CORE_CODE_SET = new Set([
  ...DASHBOARD_CODES.map(p => p.code),
  ...USER_PROFILE_CODES.map(p => p.code),
  ...USER_MGMT_CODES.map(p => p.code),
  ...STAGE_MGMT_CODES.map(p => p.code),
  'STAGE_ASSIGN',
  'METER_VIEW',
  'STAGE_EXECUTE',
  'TEST_RESULT_CREATE',
  'TRACEABILITY_VIEW',
  'QC_VIEW',
  'QC_INSPECT',
  'QC_APPROVE',
  'QC_REPORT_VIEW',
  ...PERMISSION_MGMT_CODES.map(p => p.code),
  ...PRODUCTION_CODES.map(p => p.code),
  ...SUPERVISOR_TEST_CODES.map(p => p.code),
  ...QC_TEST_CODES.map(p => p.code),
  ...SHIFT_MGMT_CODES.map(p => p.code)
]);

const isAdminRoleEntry = (roleObj) => {
  const name = String(roleObj?.role_name || roleObj?.name || '').toUpperCase().replace(/\s+/g, '_');
  return name === 'ADMIN' || name === 'ADMINISTRATOR';
};

export default function PermissionsPage() {
  const { user } = useAuth();
  const currentUserEmail = user?.email || user?.employee_id || 'admin@zenmeter.com';

  const [roles, setRoles] = useState([]);
  const [allPermissions, setAllPermissions] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [selectedCodes, setSelectedCodes] = useState([]);
  const [initialCodes, setInitialCodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = async (preserveRoleId = null) => {
    setLoading(true);
    try {
      const [rolesRes, permsRes] = await Promise.all([
        roleService.getRoles(),
        permissionService.getPermissions()
      ]);

      const rawFetchedRoles = Array.isArray(rolesRes)
        ? rolesRes
        : (rolesRes?.roles || rolesRes?.data || []);
      const fetchedRoles = rawFetchedRoles.filter(r => !isAdminRoleEntry(r));
      const fetchedPerms = Array.isArray(permsRes)
        ? permsRes
        : (permsRes?.data || permsRes?.permissions || []);

      setRoles(fetchedRoles);
      setAllPermissions(fetchedPerms);

      if (fetchedRoles.length > 0) {
        const targetId = preserveRoleId || selectedRoleId;
        const matched = fetchedRoles.find(r => String(r.id) === String(targetId))
          || fetchedRoles[0];
        setSelectedRoleId(String(matched.id));
        const perms = Array.isArray(matched.permissions) ? [...matched.permissions] : [];
        setSelectedCodes(perms);
        setInitialCodes(perms);
      }
    } catch (err) {
      console.error('Failed to load permissions data:', err);
      showErrorAlert('Load Failed', err.message || 'Unable to load roles and permissions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectedRole = useMemo(
    () => roles.find(r => String(r.id) === String(selectedRoleId)) || null,
    [roles, selectedRoleId]
  );

  const isSelectedAdminRole = useMemo(() => {
    const name = String(selectedRole?.role_name || selectedRole?.name || '').toUpperCase();
    return name === 'ADMIN' || name === 'ADMINISTRATOR';
  }, [selectedRole]);

  const handleRoleChange = (newId) => {
    setSelectedRoleId(newId);
    const matched = roles.find(r => String(r.id) === String(newId));
    const perms = Array.isArray(matched?.permissions) ? [...matched.permissions] : [];
    setSelectedCodes(perms);
    setInitialCodes(perms);
  };

  const toggleCode = (code) => {
    setSelectedCodes(prev =>
      prev.includes(code) ? prev.filter(c => c !== code) : [...prev, code]
    );
  };

  const toggleGroup = (codes) => {
    const allSelected = codes.every(c => selectedCodes.includes(c));
    if (allSelected) {
      setSelectedCodes(prev => prev.filter(c => !codes.includes(c)));
    } else {
      setSelectedCodes(prev => Array.from(new Set([...prev, ...codes])));
    }
  };

  const otherPermissionGroups = useMemo(() => {
    const grouped = {};
    for (const p of allPermissions) {
      if (CORE_CODE_SET.has(p.code)) continue;
      const cat = p.category || 'Other';
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(p);
    }
    return Object.entries(grouped);
  }, [allPermissions]);

  const isDirty = useMemo(() => {
    const a = [...selectedCodes].sort();
    const b = [...initialCodes].sort();
    return JSON.stringify(a) !== JSON.stringify(b);
  }, [selectedCodes, initialCodes]);

  const handleSave = async () => {
    if (!selectedRole) return;
    setSaving(true);
    try {
      const targetId = selectedRole.id || selectedRole.role_name;
      await permissionService.updateRolePermissions(targetId, selectedCodes, currentUserEmail);
      showSuccessAlert(
        'Permissions Updated',
        `Permissions for role ${selectedRole.role_name} have been saved.`
      );
      await loadData(selectedRole.id);
    } catch (err) {
      showErrorAlert('Save Failed', err.message || 'Failed to update role permissions.');
    } finally {
      setSaving(false);
    }
  };

  const renderPermissionRow = (code, label, desc) => {
    const checked = selectedCodes.includes(code);
    return (
      <label
        key={code}
        title={desc ? `${label} (${code}) — ${desc}` : `${label} (${code})`}
        className="d-inline-flex align-items-center gap-2 py-1 user-select-none"
        style={{ cursor: 'pointer' }}
      >
        <div className="form-check form-switch m-0 d-flex align-items-center">
          <input
            className="form-check-input m-0"
            type="checkbox"
            role="switch"
            checked={checked}
            onChange={() => toggleCode(code)}
            style={{ width: '2.35em', height: '1.25em', cursor: 'pointer' }}
          />
        </div>
        <span
          className={`small ${checked ? 'text-dark fw-medium' : 'text-muted'}`}
          style={{ opacity: checked ? 1 : 0.65, transition: 'opacity 0.15s ease' }}
        >
          {label}
        </span>
      </label>
    );
  };

  const renderPermissionSection = (title, iconClass, items, { colClass = 'col-12', itemColClass = 'col-sm-6', useItemName = false, subItems = null } = {}) => {
    const allGroupItems = subItems ? [...items, ...subItems] : items;
    const allChecked = allGroupItems.length > 0 && allGroupItems.every(p => selectedCodes.includes(p.code));
    return (
      <div className={colClass} key={title}>
        <div className="pt-3 pb-2 border-bottom border-light-subtle h-100">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h6 className="mb-0 fw-semibold text-dark d-flex align-items-center gap-2">
              <i className={`${iconClass} text-primary`}></i>
              <span>{title}</span>
            </h6>
            <button
              type="button"
              className="btn btn-link btn-sm text-decoration-none p-0 fw-medium d-inline-flex align-items-center gap-1 text-primary"
              onClick={() => toggleGroup(allGroupItems.map(p => p.code))}
            >
              <i className={`ti ${allChecked ? 'ti-x' : 'ti-check'}`}></i>
              <span>{allChecked ? 'Uncheck all' : 'Check all'}</span>
            </button>
          </div>
          <div className="row gy-2 gx-4">
            {items.map(p => (
              <div className={itemColClass} key={p.code}>
                {renderPermissionRow(p.code, useItemName ? p.name : p.label, useItemName ? null : p.desc)}
              </div>
            ))}
          </div>
          {subItems && subItems.length > 0 && (
            <>
              <hr className="my-3 border-light-subtle" />
              <div className="row gy-2 gx-4">
                {subItems.map(p => (
                  <div className={itemColClass} key={p.code}>
                    {renderPermissionRow(p.code, useItemName ? p.name : p.label, useItemName ? null : p.desc)}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="container-fluid px-0">
      <div className="row mb-3">
        <div className="col-12 d-flex flex-wrap justify-content-between align-items-center gap-3">
          <div>
            <h1 className="fs-3 mb-0 fw-bold text-dark d-flex align-items-center gap-2">
              <i className="ti ti-lock-access text-primary"></i>
              <span>Role Permissions</span>
            </h1>
          </div>
          <button
            type="button"
            className="btn btn-primary fw-semibold shadow-sm px-4"
            disabled={loading || saving || !selectedRole || !isDirty}
            onClick={handleSave}
          >
            {saving ? (
              <>
                <span className="spinner-border spinner-border-sm me-2"></span>
                Saving...
              </>
            ) : (
              <>
                <i className="ti ti-device-floppy me-1"></i>
                Save Permissions
              </>
            )}
          </button>
        </div>
      </div>

      {/* Role Selector Card */}
      <div className="card border-0 shadow-sm mb-3">
        <div className="card-body p-3">
          <div className="row align-items-center">
            <div className="col-sm-6 col-md-4 col-lg-3">
              <label className="form-label fw-semibold text-dark small mb-1">
                Select Role
              </label>
              <select
                className="form-select"
                value={selectedRoleId}
                onChange={(e) => handleRoleChange(e.target.value)}
                disabled={loading}
              >
                {roles.length === 0 && <option value="">No roles found</option>}
                {roles.map(r => (
                  <option key={r.id} value={String(r.id)}>
                    {r.role_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="card border-0 shadow-sm p-5 text-center text-muted">
          <div className="spinner-border text-primary mb-2" role="status"></div>
          <div>Loading roles and permissions...</div>
        </div>
      ) : (
        <div className="card border-0 shadow-sm">
          <div className="card-body p-4 pt-2">
            <div className="row g-4">
              {renderPermissionSection('Dashboard', 'ti ti-layout-dashboard', DASHBOARD_CODES, { colClass: 'col-lg-6', itemColClass: 'col-12' })}
              {renderPermissionSection('User Profile', 'ti ti-user-circle', USER_PROFILE_CODES, { colClass: 'col-lg-6', itemColClass: 'col-12' })}
              {renderPermissionSection('User Management', 'ti ti-users', USER_MGMT_CODES, { colClass: 'col-lg-6', itemColClass: 'col-sm-6' })}
              {renderPermissionSection('Stage Management & Work ID', 'ti ti-subtask', STAGE_CODES, { colClass: 'col-lg-6', itemColClass: 'col-sm-6', subItems: WORK_ID_CODES })}
              {renderPermissionSection('Shift Management', 'ti ti-clock-play', SHIFT_MGMT_CODES, { colClass: 'col-lg-6', itemColClass: 'col-sm-6' })}
              {renderPermissionSection('Stage Production', 'ti ti-box-seam', PRODUCTION_CODES, { colClass: 'col-lg-6', itemColClass: 'col-sm-6' })}
              {renderPermissionSection('Supervisor Test', 'ti ti-user-check', SUPERVISOR_TEST_CODES, { colClass: 'col-lg-6', itemColClass: 'col-sm-6' })}
              {renderPermissionSection('QC Test', 'ti ti-shield-check', QC_TEST_CODES, { colClass: 'col-lg-6', itemColClass: 'col-sm-6' })}
              {renderPermissionSection('Permission Management', 'ti ti-lock-access', PERMISSION_MGMT_CODES, { colClass: 'col-lg-6', itemColClass: 'col-12' })}
              {otherPermissionGroups.map(([category, perms]) =>
                renderPermissionSection(category, 'ti ti-shield-check', perms, { colClass: 'col-lg-6', itemColClass: 'col-sm-6', useItemName: true })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
