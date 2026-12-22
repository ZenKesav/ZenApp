import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supervisorTestService, stageManagementService, stage09Service, jigService } from '../../services/apiServices';
import { SkeletonTable, Pagination, TableFilterBar, TableFilterSelect, TableStatusSelect } from '../../components/CommonComponents';
import { useAuth } from '../../app/store';
import { showSuccessAlert, showErrorAlert, showConfirmAlert } from '../../utils/swal';
import { getUserAssignedStages, isFullAccessUser, formatStageDisplay, isStageActive } from '../../utils/stageUtils';
import QcVerdictModal from '../../components/qc/modals/QcVerdictModal';

export default function SupervisorTest() {
  const { user, hasPermission } = useAuth();
  const canDeleteSupervisorTest = hasPermission('SUPERVISOR_TEST_DELETE');
  const canHoldSupervisorTest = hasPermission('SUPERVISOR_TEST_HOLD');
  const canRejectSupervisorTest = hasPermission('SUPERVISOR_TEST_REJECT');
  const canVerdictSupervisor = canHoldSupervisorTest || canRejectSupervisorTest;
  const [verdictTarget, setVerdictTarget] = useState(null);
  const [verdictSubmitting, setVerdictSubmitting] = useState(false);
  const navigate = useNavigate();

  const isFullAccess = isFullAccessUser(user);
  const assignedStages = getUserAssignedStages(user);
  const [dbStages, setDbStages] = useState(null);

  useEffect(() => {
    stageManagementService.getStages()
      .then(res => {
        const list = Array.isArray(res) ? res : (res?.stages || res?.data || []);
        setDbStages(list);
      })
      .catch(() => setDbStages([]));
  }, []);

  const visibleStages = React.useMemo(() => {
    if (Array.isArray(dbStages) && dbStages.length > 0) {
      const activeStageNumSet = new Set(
        dbStages.filter(isStageActive).map(s => Number(s.stage_number || s.id))
      );
      return assignedStages.filter(stg => activeStageNumSet.has(Number(stg.id)));
    }
    if (Array.isArray(user?.assignedStagesList) && user.assignedStagesList.length > 0) {
      const activeStageNumSet = new Set(
        user.assignedStagesList.filter(isStageActive).map(s => Number(s.stage_number || s.id))
      );
      return assignedStages.filter(stg => activeStageNumSet.has(Number(stg.id)));
    }
    return assignedStages;
  }, [assignedStages, dbStages, user?.assignedStagesList]);

  const assignedStageNumbers = visibleStages.map(s => String(s.id));

  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [initialLoading, setInitialLoading] = useState(true);
  const [search, setSearch] = useState('');
  const stageStorageKey = `zenmeter_stage_filter_supervisor_${user?.id || user?.employee_id || 'default'}`;
  const [statusFilter, setStatusFilter] = useState('');
  const [stageFilter, setStageFilter] = useState(() => {
    try {
      const saved = localStorage.getItem(stageStorageKey);
      if (saved && visibleStages.some(s => String(s.id) === String(saved))) {
        return String(saved);
      }
    } catch (e) { }
    return visibleStages.length > 0 ? String(visibleStages[0].id) : '';
  });

  useEffect(() => {
    if (visibleStages.length === 0) return;
    if (!visibleStages.some(s => String(s.id) === String(stageFilter))) {
      const firstId = String(visibleStages[0].id);
      setStageFilter(firstId);
      try { localStorage.setItem(stageStorageKey, firstId); } catch (e) { }
    }
  }, [visibleStages, stageFilter, stageStorageKey]);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const rawRole = (user?.role || '').toUpperCase().replace(/\s+/g, '_');
  const isSupervisor = rawRole === 'SUPERVISOR' || rawRole.includes('SUPERVISOR');
  const isAdmin = rawRole === 'ADMIN' || rawRole.includes('ADMIN') || rawRole.includes('IT');

  if (!isAdmin && !isSupervisor) {
    return (
      <div className="card shadow-sm border-0 my-4 text-center py-5 bg-white">
        <div className="card-body">
          <i className="ti ti-lock-access fs-1 text-danger d-block mb-3"></i>
          <h4 className="fw-bold text-dark mb-1">Supervisor Access Restricted</h4>
          <p className="text-secondary mb-0">
            The Supervisor Test Portal is accessible exclusively by Production Supervisors and System Administrators.
          </p>
        </div>
      </div>
    );
  }

  const latestSupervisorReqRef = useRef(0);

  const fetchSupervisorTests = async () => {
    const reqId = ++latestSupervisorReqRef.current;
    setLoading(true);
    const assignedStagesStr = assignedStageNumbers.length > 0 ? assignedStageNumbers.join(',') : undefined;

    const shouldFetchStage09 = !stageFilter || String(stageFilter) === '9' || String(stageFilter) === '7';
    const shouldFetchJig = !stageFilter || (String(stageFilter) !== '9' && String(stageFilter) !== '7');

    try {
      const [supRes, stg9Res, jigRes] = await Promise.all([
        supervisorTestService.getTests({
          role_type: 'SUPERVISOR',
          stage_id: stageFilter,
          assigned_stages: !stageFilter ? assignedStagesStr : undefined,
          status: statusFilter,
          search
        }).catch(() => []),
        shouldFetchStage09
          ? stage09Service.getAllRecords({
            role_type: 'SUPERVISOR',
            ...(stageFilter ? { stage_id: stageFilter } : {}),
            ...(statusFilter ? { status: statusFilter } : {}),
            ...(search ? { search } : {})
          }).catch(() => ({ data: [] }))
          : Promise.resolve({ data: [] }),
        shouldFetchJig
          ? jigService.getJigRecords({
            role_type: 'SUPERVISOR',
            ...(stageFilter ? { stage_id: stageFilter } : {}),
            ...(statusFilter ? { status: statusFilter } : {}),
            ...(search ? { search } : {})
          }).catch(() => [])
          : Promise.resolve([])
      ]);

      if (reqId !== latestSupervisorReqRef.current) return;

      const supList = Array.isArray(supRes) ? supRes : (supRes?.tests || supRes?.data || []);
      const stg9List = (Array.isArray(stg9Res) ? stg9Res : (stg9Res?.data || stg9Res?.records || [])).map(r => ({
        ...r,
        _recordType: 'stage09',
        stage_id: r.stage_id || 9,
        supervisor_id: r.operator_id || 'SUPERVISOR',
        supervisor_name: r.operator_name || r.operator_id || 'Supervisor',
        supervisor_display: r.operator_display || (r.operator_name ? `${r.operator_name} (${r.operator_id})` : r.operator_id)
      }));
      const jigList = (Array.isArray(jigRes) ? jigRes : (jigRes?.records || jigRes?.data || [])).map(r => ({
        ...r,
        _recordType: 'jig',
        supervisor_id: r.operator_id || 'SUPERVISOR',
        supervisor_name: r.operator_name || r.operator_id || 'Supervisor',
        supervisor_display: r.operator_display || (r.operator_name ? `${r.operator_name} (${r.operator_id})` : r.operator_id)
      }));

      // Deduplicate any supervisor_tests rows that mirror a stage09_meter_records row
      const stage09Ids = new Set(stg9List.map(r => Number(r.id)));
      const normalizedSup = supList
        .filter(item => {
          let td = item.test_data || item.test_details;
          if (typeof td === 'string') {
            try { td = JSON.parse(td); } catch (e) { td = null; }
          }
          if (td && td.record_id && stage09Ids.has(Number(td.record_id))) {
            return false;
          }
          return true;
        })
        .map(item => {
          let td = item.test_data || item.test_details;
          if (typeof td === 'string') {
            try { td = JSON.parse(td); } catch (e) { td = {}; }
          }
          return {
            ...item,
            test_data: item.test_data || item.test_details,
            _recordType: td?.meter_serial_no ? 'stage09' : 'supervisor_test',
            work_id: item.work_id || td?.work_id || item.batch_no || null,
            meter_serial_no: item.meter_serial_no || td?.meter_serial_no || item.serial_no || item.meter_no || null,
            imei_no: item.imei_no || td?.imei_no || null,
            nic_sr_no: item.nic_sr_no || td?.nic_sr_no || null,
            print: item.print || td?.print || null,
            print_at: item.print_at || td?.print_at || null,
            supervisor_display: item.supervisor_name
              ? `${item.supervisor_name} (${item.supervisor_id})`
              : item.supervisor_id
          };
        });

      const isSupervisorRoleRecord = (rec) => {
        const recRole = String(rec.user_role || rec.operator_role || rec.supervisor_role || '').toUpperCase();
        return !recRole || recRole.includes('SUPERVISOR');
      };

      const combined = [...stg9List, ...jigList, ...normalizedSup]
        .filter(isSupervisorRoleRecord)
        .sort((a, b) => {
          const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
          const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
          return tB - tA;
        });

      setTests(combined);
      setLoading(false);
      setInitialLoading(false);
    } catch (err) {
      if (reqId === latestSupervisorReqRef.current) {
        console.error('Error fetching Supervisor Test records:', err);
        setTests([]);
        setLoading(false);
        setInitialLoading(false);
      }
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchSupervisorTests();
      setCurrentPage(1);
    }, 150);
    return () => clearTimeout(timer);
  }, [search, statusFilter, stageFilter]);

  // Filter local tests list
  const filteredRecords = tests.filter(rec => {
    if (stageFilter && String(rec.stage_id) !== String(stageFilter)) {
      return false;
    }
    if (statusFilter && String(rec.status || 'PASS').toUpperCase() !== String(statusFilter).toUpperCase()) {
      return false;
    }
    if (search) {
      const term = search.toLowerCase();
      const matchWork = rec.work_id && String(rec.work_id).toLowerCase().includes(term);
      const matchMeter = rec.meter_no && String(rec.meter_no).toLowerCase().includes(term);
      const matchSerial = (rec.meter_serial_no || rec.serial_no) && String(rec.meter_serial_no || rec.serial_no).toLowerCase().includes(term);
      const matchImei = rec.imei_no && String(rec.imei_no).toLowerCase().includes(term);
      const matchNic = rec.nic_sr_no && String(rec.nic_sr_no).toLowerCase().includes(term);
      const matchCycle = rec.cycle_uuid && String(rec.cycle_uuid).toLowerCase().includes(term);
      const matchSup = rec.supervisor_name && String(rec.supervisor_name).toLowerCase().includes(term);
      const matchEmp = rec.supervisor_id && String(rec.supervisor_id).toLowerCase().includes(term);
      return matchWork || matchMeter || matchSerial || matchImei || matchNic || matchCycle || matchSup || matchEmp;
    }
    return true;
  });

  const paginatedRecords = filteredRecords.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return String(dateStr);
      return d.toLocaleString('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
      });
    } catch (e) {
      return String(dateStr);
    }
  };

  const handleViewRecord = (r) => {
    let parsedTd = r.test_data || r.test_details;
    if (typeof parsedTd === 'string') {
      try { parsedTd = JSON.parse(parsedTd); } catch { parsedTd = null; }
    }
    const isDirectStage09 = r._recordType === 'stage09' && !r.test_data && !r.test_details;
    const recType = r._recordType === 'jig'
      ? 'jig'
      : isDirectStage09
        ? 'stage09'
        : 'supervisor_test';
    const recId = (recType === 'stage09' && parsedTd?.record_id)
      ? parsedTd.record_id
      : (r.id || r.cycle_id || r.cycle_uuid);
    const recStage = r.stage_id || (recType === 'stage09' ? 9 : 4);

    navigate(`/supervisor-test-view-details/${encodeURIComponent(recId)}?type=${recType}&stage=${recStage}`, {
      state: {
        record: { ...r, _recordType: recType },
        recordType: recType,
        stageId: recStage,
        workId: r.work_id || null,
        workForm: null,
        from: '/supervisor-test',
        fromLabel: 'Back to Supervisor Test'
      }
    });
  };

  return (
    <>
      {/* Header Bar */}
      <div className="row mb-4">
        <div className="col-12">
          <h1 className="fs-3 mb-0 fw-bold text-dark d-flex align-items-center gap-2">
            <i className="ti ti-user-check text-primary"></i>
            Supervisor Stage Test Portal
          </h1>
        </div>
      </div>

      {/* Filter Bar */}
      <TableFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search Work ID / Meter Serial No / IMEI / Supervisor..."
        loading={loading && !initialLoading}
        leftExtras={
          <TableFilterSelect
            value={stageFilter}
            onChange={(val) => {
              setStageFilter(val);
              try { localStorage.setItem(stageStorageKey, String(val || '')); } catch (e) { }
            }}
            icon="ti-subtask"
            iconColorClass="text-primary"
            title="Filter by Stage"
          >
            {visibleStages.map(stg => (
              <option key={stg.id} value={String(stg.id)}>
                Stage {stg.id}: {stg.name}
              </option>
            ))}
          </TableFilterSelect>
        }
        rightExtras={
          <>
            <TableStatusSelect
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: '', label: 'ALL STATUSES' },
                { value: 'PASS', label: 'PASS' },
                { value: 'FAIL', label: 'FAIL' },
                { value: 'HOLD', label: 'HOLD' }
              ]}
            />
            <button
              type="button"
              className="btn btn-sm btn-light border text-nowrap flex-shrink-0 d-inline-flex align-items-center gap-1"
              onClick={fetchSupervisorTests}
              title="Refresh Data"
            >
              <i className="ti ti-refresh text-primary"></i>
              <span>Refresh</span>
            </button>
          </>
        }
      />

      {/* Supervisor Test Records Table */}
      {initialLoading || loading ? (
        <SkeletonTable rows={6} columns={11} />
      ) : (
        <div className="card shadow-xs table-card">
          <div className="table-responsive">
            <div className="table-swipe-hint d-md-none">
              <i className="ti ti-arrows-left-right text-primary me-1"></i>
              <span>Swipe horizontally to view all columns</span>
            </div>
            <table className="table mb-0 align-middle table-hover text-nowrap">
              <thead className="table-light">
                <tr>
                  <th style={{ width: '60px' }}>S.No</th>
                  <th>Work ID / Cycle ID</th>
                  <th>Meter Serial No</th>
                  <th>IMEI No</th>
                  <th>NIC Sr.No</th>
                  <th>Assigned Stage</th>
                  <th>Supervisor Details</th>
                  <th>Print Status</th>
                  <th>Status</th>
                  <th>Saved Timestamp</th>
                  <th className="text-end pe-4">Action</th>
                </tr>
              </thead>
              <tbody>
                {paginatedRecords.length > 0 ? (
                  paginatedRecords.map((r, index) => {
                    const serialNoIndex = (currentPage - 1) * pageSize + index + 1;
                    const isPass = (r.status || 'PASS') === 'PASS';
                    const isFail = r.status === 'FAIL';
                    const isStage09Rec = r._recordType === 'stage09' || Boolean(r.meter_serial_no);
                    const isPrinted = Boolean(r.print && String(r.print).toLowerCase() === 'printed');

                    return (
                      <tr key={`${r._recordType || 'sup'}-${r.id || r.cycle_id || index}`}>
                        <td className="fw-bold text-muted">{serialNoIndex}</td>
                        <td className="fw-bold text-dark">
                          <span className="badge bg-light text-primary border font-mono px-2.5 py-1">
                            <i className={`ti ${isStage09Rec ? 'ti-id-badge' : 'ti-cpu'} me-1`}></i>
                            {r.work_id || r.cycle_uuid || r.meter_no || `SUP-${r.id}`}
                          </span>
                        </td>
                        <td className="font-mono fw-bold text-dark">
                          {r.meter_serial_no || r.serial_no || (r._recordType === 'jig' ? `${r.passed_channels || 0}/${r.total_channels || 8} Ch` : '-')}
                        </td>
                        <td className="font-mono small text-success fw-semibold">
                          {r.imei_no || '-'}
                        </td>
                        <td className="font-mono small text-dark">
                          {r.nic_sr_no || '-'}
                        </td>
                        <td className="fw-semibold text-secondary">
                          {formatStageDisplay(r.stage_id, r.stage_name)}
                        </td>
                        <td>
                          <div className="d-flex align-items-center gap-1.5">
                            <i className="ti ti-user-check text-primary fs-6"></i>
                            <span className="fw-semibold text-dark">{r.supervisor_name || r.operator_name || 'Supervisor'}</span>
                            <small className="text-muted font-mono">({r.supervisor_id || r.operator_id})</small>
                          </div>
                        </td>
                        <td>
                          {isStage09Rec ? (
                            isPrinted ? (
                              <div>
                                <span className="badge bg-success-subtle text-success border border-success-subtle px-2 py-0.5 font-mono">
                                  <i className="ti ti-printer me-1"></i>printed
                                </span>
                                {r.print_at && (
                                  <small className="d-block text-muted font-mono mt-0.5" style={{ fontSize: '11px' }}>
                                    {formatDate(r.print_at)}
                                  </small>
                                )}
                              </div>
                            ) : (
                              <span className="badge bg-light text-muted border px-2 py-0.5 font-mono">null</span>
                            )
                          ) : (
                            <span className="text-muted small">-</span>
                          )}
                        </td>
                        <td>
                          <span className={`badge ${isPass ? 'bg-success-subtle text-success border border-success-subtle' : isFail ? 'bg-danger-subtle text-danger border border-danger-subtle' : 'bg-warning-subtle text-warning-emphasis border border-warning-subtle'} px-2.5 py-1 fw-bold`}>
                            <i className={`ti ${isPass ? 'ti-circle-check' : isFail ? 'ti-alert-circle' : 'ti-clock-pause'} me-1`}></i>
                            {r.status || 'PASS'}
                          </span>
                          {(r.qc_reason || r.remarks) && (
                            <small className="d-block text-muted mt-0.5 text-truncate" style={{ maxWidth: '180px', fontSize: '11px' }} title={r.qc_reason || r.remarks}>
                              {r.qc_reason || r.remarks}
                            </small>
                          )}
                        </td>
                        <td className="small text-muted font-mono">
                          {formatDate(r.created_at)}
                        </td>
                        <td className="text-end pe-4">
                          <div className="d-inline-flex align-items-center gap-1">
                            {canVerdictSupervisor && (
                              <button
                                className="btn btn-sm btn-outline-warning d-inline-flex align-items-center gap-1 fw-semibold px-2"
                                title={isStage09Rec ? (canHoldSupervisorTest && canRejectSupervisorTest ? 'Hold / Reject' : canHoldSupervisorTest ? 'Hold' : 'Reject') : 'Select Channel to Hold / Reject'}
                                onClick={() => {
                                  if (isStage09Rec) {
                                    setVerdictTarget(r);
                                  } else {
                                    handleViewRecord(r);
                                  }
                                }}
                              >
                                <i className="ti ti-alert-triangle fs-6"></i>
                                <span>{canHoldSupervisorTest && canRejectSupervisorTest ? 'Hold / Reject' : canHoldSupervisorTest ? 'Hold' : 'Reject'}</span>
                              </button>
                            )}
                            <button
                              className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1 fw-semibold px-3"
                              onClick={() => handleViewRecord(r)}
                            >
                              <i className="ti ti-eye fs-6"></i>
                              View
                            </button>
                            {canDeleteSupervisorTest && (
                              <button
                                className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1 fw-semibold px-2"
                                title="Delete Supervisor Test"
                                onClick={async () => {
                                  const ok = await showConfirmAlert({ title: 'Delete Supervisor Test?', text: 'This action cannot be undone.', icon: 'warning', confirmButtonText: 'Delete' });
                                  if (!ok) return;
                                  try {
                                    await supervisorTestService.deleteTest(r.id);
                                    showSuccessAlert('Deleted', 'Supervisor test deleted.');
                                    fetchTests();
                                  } catch (err) {
                                    showErrorAlert('Delete Failed', err.message || 'Failed to delete supervisor test.');
                                  }
                                }}
                              >
                                <i className="ti ti-trash fs-6"></i>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="11" className="text-center py-5 text-muted">
                      <i className="ti ti-folder-off fs-2 d-block mb-2 text-secondary opacity-50"></i>
                      <span className="fw-semibold fs-6 text-dark d-block mb-1">Data not found</span>
                      <small className="text-muted">No supervisor test records found matching the selected filters in database.</small>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={currentPage}
            totalItems={filteredRecords.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setCurrentPage(1);
            }}
          />
        </div>
      )}
      <QcVerdictModal
        isOpen={Boolean(verdictTarget)}
        onClose={() => setVerdictTarget(null)}
        title="Supervisor Verdict (Hold / Reject)"
        subtitle={
          verdictTarget
            ? (verdictTarget.meter_serial_no
                ? `Meter: ${verdictTarget.meter_serial_no} | IMEI: ${verdictTarget.imei_no || '-'} | NIC: ${verdictTarget.nic_sr_no || '-'}`
                : `Record: ${verdictTarget.work_id || verdictTarget.cycle_uuid || verdictTarget.id}`)
            : ''
        }
        initialStatus={verdictTarget?.status || 'HOLD'}
        initialReason={verdictTarget?.qc_reason || verdictTarget?.remarks || ''}
        allowHold={canHoldSupervisorTest}
        allowReject={canRejectSupervisorTest}
        submitting={verdictSubmitting}
        onSubmit={async ({ status, reason }) => {
          if (!verdictTarget) return;
          setVerdictSubmitting(true);
          try {
            if (verdictTarget._recordType === 'stage09' || Boolean(verdictTarget.meter_serial_no)) {
              await stage09Service.updateQcStatus(verdictTarget.id, { status, reason });
            } else if (verdictTarget._recordType === 'jig' || verdictTarget.cycle_id || verdictTarget.cycle_uuid) {
              await jigService.updateQcStatus(verdictTarget.cycle_id || verdictTarget.cycle_uuid || verdictTarget.id, { status, reason });
            } else {
              await supervisorTestService.updateQcStatus(verdictTarget.id, { status, reason });
            }
            showSuccessAlert('Status Updated', `Record marked as ${status}.`);
            setVerdictTarget(null);
            fetchTests();
          } catch (err) {
            showErrorAlert('Update Failed', err.message || 'Failed to update status.');
          } finally {
            setVerdictSubmitting(false);
          }
        }}
      />
    </>
  );
}
