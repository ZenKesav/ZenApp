import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../app/store';
import { roleService, permissionService } from '../../services/apiServices';
import { showSuccessAlert, showErrorAlert } from '../../utils/swal';

const USER_MGMT_CODES = [
  { code: 'USER_VIEW', label: 'View Users', desc: 'View user list and user details' },
  { code: 'USER_CREATE', label: 'Create Users', desc: 'Create new user accounts' },
  { code: 'USER_EDIT', label: 'Edit Users', desc: 'Edit user profile, role, and status' },
  { code: 'USER_DELETE', label: 'Delete Users', desc: 'Delete user accounts' },
  { code: 'USER_PASSWORD_EDIT', label: 'Edit User Password', desc: 'Change or reset user passwords' }
];

const STAGE_MGMT_CODES = [
  { code: 'STAGE_VIEW', label: 'View Stages', desc: 'View stage list and stage details' },
  { code: 'STAGE_CREATE', label: 'Create Stages', desc: 'Create new manufacturing stages' },
  { code: 'STAGE_EDIT', label: 'Edit Stages', desc: 'Edit stage configuration and status' },
  { code: 'STAGE_DELETE', label: 'Delete Stages', desc: 'Delete stages' },
  { code: 'STAGE_ASSIGN', label: 'Stage Assign Permission', desc: 'Assign or re-assign stages and work orders to operators' }
];

const CORE_CODE_SET = new Set([
  ...USER_MGMT_CODES.map(p => p.code),
  ...STAGE_MGMT_CODES.map(p => p.code)
]);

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

      const fetchedRoles = Array.isArray(rolesRes)
        ? rolesRes
        : (rolesRes?.roles || rolesRes?.data || []);
      const fetchedPerms = Array.isArray(permsRes)
        ? permsRes
        : (permsRes?.data || permsRes?.permissions || []);

      setRoles(fetchedRoles);
      setAllPermissions(fetchedPerms);

      if (fetchedRoles.length > 0) {
        const targetId = preserveRoleId || selectedRoleId;
        const matched = fetchedRoles.find(r => String(r.id) === String(targetId))
          || fetchedRoles.find(r => String(r.role_name || '').toUpperCase() !== 'ADMIN')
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
        `Permissions for Role #${selectedRole.id} (${selectedRole.role_name}) have been saved.`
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
        className={`d-flex align-items-start justify-content-between p-3 rounded border mb-2 cursor-pointer ${
          checked ? 'border-primary bg-primary-subtle bg-opacity-10' : 'border-light-subtle bg-white'
        }`}
        style={{ cursor: 'pointer', transition: 'all 0.15s ease' }}
      >
        <div className="me-3">
          <div className="fw-semibold text-dark d-flex align-items-center gap-2">
            <span>{label}</span>
            <code className="small text-muted bg-light px-2 py-0 rounded">{code}</code>
          </div>
          {desc && <div className="small text-muted mt-1">{desc}</div>}
        </div>
        <div className="form-check form-switch m-0 pt-1">
          <input
            className="form-check-input"
            type="checkbox"
            role="switch"
            checked={checked}
            onChange={() => toggleCode(code)}
            style={{ width: '2.5em', height: '1.3em', cursor: 'pointer' }}
          />
        </div>
      </label>
    );
  };

  return (
    <div className="container-fluid px-0">
      <div className="row mb-4">
        <div className="col-12 d-flex flex-wrap justify-content-between align-items-center gap-3">
          <div>
            <h1 className="fs-3 mb-1 fw-bold text-dark d-flex align-items-center gap-2">
              <i className="ti ti-lock-access text-primary"></i>
              <span>Role Permissions</span>
            </h1>
            <p className="text-muted small mb-0">
              Select a Role ID to configure what users in that role can view, create, edit, delete, or assign.
            </p>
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
      <div className="card border-0 shadow-sm mb-4">
        <div className="card-body p-4">
          <div className="row align-items-center g-3">
            <div className="col-md-5">
              <label className="form-label fw-semibold text-dark mb-1">
                Select Role (Role ID)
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
                    Role ID #{r.id} — {r.role_name}
                  </option>
                ))}
              </select>
            </div>
            {selectedRole && (
              <div className="col-md-7 d-flex flex-wrap align-items-center gap-3 pt-md-4">
                <span className="badge bg-light text-dark border px-3 py-2">
                  Role ID: <strong>#{selectedRole.id}</strong>
                </span>
                <span
                  className={`badge px-3 py-2 ${
                    selectedRole.status === 'ACTIVE' || selectedRole.status === true
                      ? 'bg-success-subtle text-success border border-success-subtle'
                      : 'bg-secondary-subtle text-secondary border'
                  }`}
                >
                  {selectedRole.status === 'ACTIVE' || selectedRole.status === true ? 'ACTIVE' : 'INACTIVE'}
                </span>
                <span className="badge bg-primary-subtle text-primary border border-primary-subtle px-3 py-2">
                  {selectedCodes.length} Permission(s) Selected
                </span>
                {selectedRole.role_description && (
                  <span className="text-muted small">{selectedRole.role_description}</span>
                )}
              </div>
            )}
          </div>

          {isSelectedAdminRole && (
            <div className="alert alert-info d-flex align-items-center gap-2 mt-3 mb-0 py-2 small">
              <i className="ti ti-info-circle fs-5"></i>
              <span>
                <strong>ADMIN</strong> always has full system access by default. Select another role (e.g., SUPERVISOR, OPERATOR, QC) to restrict or grant specific permissions.
              </span>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="card border-0 shadow-sm p-5 text-center text-muted">
          <div className="spinner-border text-primary mb-2" role="status"></div>
          <div>Loading roles and permissions...</div>
        </div>
      ) : (
        <div className="row g-4">
          {/* User Management Permissions */}
          <div className="col-lg-6">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-header bg-white border-bottom py-3 d-flex justify-content-between align-items-center">
                <h5 className="mb-0 fw-bold text-dark d-flex align-items-center gap-2">
                  <i className="ti ti-users text-primary"></i>
                  <span>User Management</span>
                </h5>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  onClick={() => toggleGroup(USER_MGMT_CODES.map(p => p.code))}
                >
                  {USER_MGMT_CODES.every(p => selectedCodes.includes(p.code)) ? 'Clear All' : 'Select All'}
                </button>
              </div>
              <div className="card-body p-3">
                {USER_MGMT_CODES.map(p => renderPermissionRow(p.code, p.label, p.desc))}
              </div>
            </div>
          </div>

          {/* Stage Management Permissions */}
          <div className="col-lg-6">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-header bg-white border-bottom py-3 d-flex justify-content-between align-items-center">
                <h5 className="mb-0 fw-bold text-dark d-flex align-items-center gap-2">
                  <i className="ti ti-subtask text-primary"></i>
                  <span>Stage Management</span>
                </h5>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  onClick={() => toggleGroup(STAGE_MGMT_CODES.map(p => p.code))}
                >
                  {STAGE_MGMT_CODES.every(p => selectedCodes.includes(p.code)) ? 'Clear All' : 'Select All'}
                </button>
              </div>
              <div className="card-body p-3">
                {STAGE_MGMT_CODES.map(p => renderPermissionRow(p.code, p.label, p.desc))}
              </div>
            </div>
          </div>

          {/* Other System Permissions (Future-proof dynamic categories from DB) */}
          {otherPermissionGroups.map(([category, perms]) => (
            <div className="col-lg-6" key={category}>
              <div className="card border-0 shadow-sm h-100">
                <div className="card-header bg-white border-bottom py-3 d-flex justify-content-between align-items-center">
                  <h5 className="mb-0 fw-bold text-dark d-flex align-items-center gap-2">
                    <i className="ti ti-shield-check text-secondary"></i>
                    <span>{category}</span>
                  </h5>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => toggleGroup(perms.map(p => p.code))}
                  >
                    {perms.every(p => selectedCodes.includes(p.code)) ? 'Clear All' : 'Select All'}
                  </button>
                </div>
                <div className="card-body p-3">
                  {perms.map(p => renderPermissionRow(p.code, p.name, null))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
