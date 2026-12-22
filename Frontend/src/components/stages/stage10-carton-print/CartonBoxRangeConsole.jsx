import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { showErrorAlert, showSuccessAlert, showConfirmAlert } from '../../../utils/swal';
import { stage10Service } from '../../../services/stages/stage10.service';
import { MaximizeToggleButton } from '../../common/hardware/StageMaximizeWrapper';

/**
 * Parses a carton/meter code like "ZEN001" into { prefix: "ZEN", numStr: "001", num: 1, padLen: 3 }
 */
function parseCartonCode(code) {
  if (!code || typeof code !== 'string') return null;
  const trimmed = code.trim().toUpperCase();
  const match = trimmed.match(/^([A-Za-z0-9_\-\s]*?)(\d+)$/);
  if (!match) return null;
  const prefix = match[1];
  const numStr = match[2];
  return {
    raw: trimmed,
    prefix,
    numStr,
    num: parseInt(numStr, 10),
    padLen: numStr.length
  };
}

function formatCartonCode(prefix, num, padLen) {
  return `${prefix}${String(num).padStart(padLen, '0')}`;
}

export default function CartonBoxRangeConsole({
  activeWorkForm,
  operatorDisplay = 'OPERATOR-10',
  printPortConnected = false,
  onCompletedCountUpdate,
  isMaximized = false,
  onToggleMaximize
}) {
  const savedStateRef = useRef(null);
  if (savedStateRef.current === null) {
    try {
      const raw = localStorage.getItem('zenmeter_stage10_table_state');
      if (raw) {
        savedStateRef.current = JSON.parse(raw);
      }
    } catch (_) { }
  }
  const saved = savedStateRef.current;

  // 1. Range Inputs State
  const [fromCartonBox, setFromCartonBox] = useState(() => {
    if (saved?.fromCartonBox !== undefined) return saved.fromCartonBox;
    try {
      return localStorage.getItem('zenmeter_stage10_from_carton') || '';
    } catch (_) {
      return '';
    }
  });
  const [toCartonBox, setToCartonBox] = useState(() => {
    if (saved?.toCartonBox !== undefined) return saved.toCartonBox;
    try {
      return localStorage.getItem('zenmeter_stage10_to_carton') || '';
    } catch (_) {
      return '';
    }
  });
  const [meterBoxNoInput, setMeterBoxNoInput] = useState(() => {
    if (saved?.meterBoxNoInput !== undefined) return saved.meterBoxNoInput;
    try {
      return localStorage.getItem('zenmeter_stage10_meter_box_no') || '';
    } catch (_) {
      return '';
    }
  });

  // 2. Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'PRINTED'

  // 3. Generated Rows & Creation Gate
  const [generatedRows, setGeneratedRows] = useState(() => (
    Array.isArray(saved?.generatedRows) ? saved.generatedRows : []
  ));
  const [isTableCreated, setIsTableCreated] = useState(() => Boolean(
    saved?.isTableCreated && saved?.generatedRows?.length > 0
  ));

  // Validation: Create button enabled only when all 3 inputs have data
  const isFormValid = useMemo(() => {
    return Boolean(
      fromCartonBox.trim().length > 0 &&
      toCartonBox.trim().length > 0 &&
      meterBoxNoInput.trim().length > 0
    );
  }, [fromCartonBox, toCartonBox, meterBoxNoInput]);

  // Persist inputs and created table across reloads
  useEffect(() => {
    try {
      localStorage.setItem('zenmeter_stage10_from_carton', fromCartonBox);
      localStorage.setItem('zenmeter_stage10_to_carton', toCartonBox);
      localStorage.setItem('zenmeter_stage10_meter_box_no', meterBoxNoInput);
      localStorage.setItem('zenmeter_stage10_table_state', JSON.stringify({
        fromCartonBox,
        toCartonBox,
        meterBoxNoInput,
        isTableCreated,
        generatedRows
      }));
    } catch (_) { }
  }, [fromCartonBox, toCartonBox, meterBoxNoInput, isTableCreated, generatedRows]);

  const calculateRows = useCallback(() => {
    const fromTrimmed = fromCartonBox.trim().toUpperCase();
    const toTrimmed = toCartonBox.trim().toUpperCase();
    const boxTrimmed = meterBoxNoInput.trim().toUpperCase();
    if (!fromTrimmed && !toTrimmed) {
      setGeneratedRows([]);
      return;
    }

    const getMeterBoxNoForSeq = (offset, fallbackMeter) => {
      if (!boxTrimmed) {
        return `CTN-ZM-${fallbackMeter}`;
      }
      const parsedBox = parseCartonCode(boxTrimmed);
      if (parsedBox) {
        return formatCartonCode(parsedBox.prefix, parsedBox.num + offset, parsedBox.padLen);
      }
      return offset === 0 ? boxTrimmed : `${boxTrimmed}-${offset + 1}`;
    };

    const effectiveFrom = fromTrimmed || toTrimmed;
    const effectiveTo = toTrimmed || fromTrimmed;

    const fromParsed = parseCartonCode(effectiveFrom);
    const toParsed = parseCartonCode(effectiveTo);

    if (fromParsed && toParsed && fromParsed.prefix === toParsed.prefix) {
      const startNum = Math.min(fromParsed.num, toParsed.num);
      const endNum = Math.max(fromParsed.num, toParsed.num);
      const padLen = Math.max(fromParsed.padLen, toParsed.padLen);
      const effectiveEnd = Math.min(endNum, startNum + 4999);

      const rows = [];
      let offset = 0;
      for (let num = startNum; num <= effectiveEnd; num++) {
        const meterNo = formatCartonCode(fromParsed.prefix, num, padLen);
        rows.push({
          id: `ctn-${meterNo}-${num}`,
          meterNo,
          meterBoxNo: getMeterBoxNoForSeq(offset, meterNo),
          operator: operatorDisplay,
          status: 'PENDING'
        });
        offset++;
      }
      setGeneratedRows(rows);
      return;
    }

    // Manual / Custom non-numeric inputs
    const rows = [
      {
        id: `ctn-${effectiveFrom}-1`,
        meterNo: effectiveFrom,
        meterBoxNo: getMeterBoxNoForSeq(0, effectiveFrom),
        operator: operatorDisplay,
        status: 'PENDING'
      }
    ];
    if (effectiveTo !== effectiveFrom) {
      rows.push({
        id: `ctn-${effectiveTo}-2`,
        meterNo: effectiveTo,
        meterBoxNo: getMeterBoxNoForSeq(1, effectiveTo),
        operator: operatorDisplay,
        status: 'PENDING'
      });
    }
    setGeneratedRows(rows);
  }, [fromCartonBox, toCartonBox, meterBoxNoInput, operatorDisplay]);

  const handleCreateTable = () => {
    if (!isFormValid) {
      showErrorAlert('Missing Details', 'Please enter From Meter, To Meter, and Meter Box No.');
      return;
    }
    calculateRows();
    setIsTableCreated(true);
  };

  // Statistics
  const pendingCount = useMemo(() => generatedRows.filter(r => r.status === 'PENDING').length, [generatedRows]);
  const printedCount = useMemo(() => generatedRows.filter(r => r.status === 'PRINTED').length, [generatedRows]);

  // Filtered rows
  const filteredRows = useMemo(() => {
    return generatedRows.filter(row => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return (
          row.meterNo.toLowerCase().includes(q) ||
          row.meterBoxNo.toLowerCase().includes(q) ||
          (row.operator || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [generatedRows, statusFilter, searchQuery]);

  // Batch Print All Pending
  const handlePrintAll = async () => {
    if (!printPortConnected) {
      showErrorAlert(
        'Print Port Disconnected',
        'Hardware Print Port is disconnected. Please connect the Print Port in the top bar before printing.'
      );
      return;
    }

    const printable = generatedRows.filter(r => r.status === 'PENDING');
    if (printable.length === 0) {
      showErrorAlert('No Pending Cartons', 'There are no pending cartons available for printing.');
      return;
    }

    const confirmed = await showConfirmAlert(
      'Batch Print Carton Labels',
      `Are you sure you want to print all ${printable.length} pending Carton Boxes?`
    );
    if (!confirmed) return;

    for (const row of printable) {
      try {
        await stage10Service.submitCarton({
          meter_no: row.meterNo,
          carton_no: row.meterBoxNo,
          gross_weight: 485,
          operator_id: operatorDisplay
        });
        await stage10Service.printLabel({
          carton_no: row.meterBoxNo,
          meter_serial: row.meterNo
        });
      } catch (_) { }

      setGeneratedRows(prev =>
        prev.map(r => (r.id === row.id ? { ...r, status: 'PRINTED' } : r))
      );

      if (onCompletedCountUpdate) {
        onCompletedCountUpdate(prev => prev + 1);
      }
    }

    showSuccessAlert('Batch Print Completed', `All ${printable.length} carton boxes marked as printed.`);
  };

  return (
    <div>
      {/* 1. Carton Box Range Input Card */}
      <div className="card shadow-2xs border-0 mb-4 bg-white">
        <div className="card-header bg-white py-3 px-3.5 border-bottom border-secondary-subtle d-flex align-items-center justify-content-between flex-wrap gap-2">
          <div className="d-flex align-items-center gap-2">
            <i className="ti ti-box text-primary fs-4"></i>
            <h6 className="mb-0 fw-bold text-dark">
              Carton Box Print Configuration
            </h6>
          </div>
          {onToggleMaximize && (
            <MaximizeToggleButton isMaximized={isMaximized} onToggle={onToggleMaximize} />
          )}
        </div>

        <div className="card-body p-3.5">
          <div className="row g-3 align-items-end">
            {/* From Meter */}
            <div className="col-12 col-sm-6 col-md-4 col-lg-3">
              <label className="form-label fw-semibold text-dark small mb-1">
                <i className="ti ti-box me-1 text-primary"></i> From Meter
              </label>
              <div className="input-group" style={{ maxWidth: '230px' }}>
                <span className="input-group-text bg-light text-muted border-secondary-subtle">
                  <i className="ti ti-barcode"></i>
                </span>
                <input
                  type="text"
                  className="form-control font-mono fw-bold text-uppercase border-secondary-subtle"
                  placeholder="e.g. ZEN001"
                  value={fromCartonBox}
                  onChange={(e) => setFromCartonBox(e.target.value.toUpperCase())}
                />
              </div>
            </div>

            {/* To Meter */}
            <div className="col-12 col-sm-6 col-md-4 col-lg-3">
              <label className="form-label fw-semibold text-dark small mb-1">
                <i className="ti ti-box me-1 text-primary"></i> To Meter
              </label>
              <div className="input-group" style={{ maxWidth: '230px' }}>
                <span className="input-group-text bg-light text-muted border-secondary-subtle">
                  <i className="ti ti-barcode"></i>
                </span>
                <input
                  type="text"
                  className="form-control font-mono fw-bold text-uppercase border-secondary-subtle"
                  placeholder="e.g. ZEN100"
                  value={toCartonBox}
                  onChange={(e) => setToCartonBox(e.target.value.toUpperCase())}
                />
              </div>
            </div>

            {/* Meter Box No */}
            <div className="col-12 col-sm-6 col-md-4 col-lg-3">
              <label className="form-label fw-semibold text-dark small mb-1">
                <i className="ti ti-packages me-1 text-primary"></i> Meter Box No
              </label>
              <div className="input-group" style={{ maxWidth: '230px' }}>
                <span className="input-group-text bg-light text-muted border-secondary-subtle">
                  <i className="ti ti-hash"></i>
                </span>
                <input
                  type="text"
                  className="form-control font-mono fw-bold text-uppercase border-secondary-subtle"
                  placeholder="e.g. CTN-BOX001"
                  value={meterBoxNoInput}
                  onChange={(e) => setMeterBoxNoInput(e.target.value.toUpperCase())}
                />
              </div>
            </div>

            {/* Create Button next to Meter Box No */}
            <div className="col-12 col-sm-6 col-md-4 col-lg-3">
              <button
                type="button"
                className={`btn ${isFormValid ? 'btn-primary' : 'btn-secondary'} rounded-pill px-4 fw-semibold d-inline-flex align-items-center justify-content-center gap-1.5`}
                style={{
                  height: '38px',
                  minWidth: '124px',
                  borderRadius: '9999px',
                  boxShadow: isFormValid ? '0 4px 12px rgba(242, 101, 34, 0.35)' : '0 2px 6px rgba(0, 0, 0, 0.12)',
                  opacity: isFormValid ? 1 : 0.6,
                  cursor: isFormValid ? 'pointer' : 'not-allowed'
                }}
                onClick={handleCreateTable}
                disabled={!isFormValid}
                title={
                  !isFormValid
                    ? 'Enter From Meter, To Meter, and Meter Box No to enable Create'
                    : 'Create or update Meter Carton Box Table'
                }
              >
                <span>Create</span>
              </button>
            </div>
          </div>

          {/* Row 2: Stats */}
          {isTableCreated && generatedRows.length > 0 && (
            <div className="d-flex align-items-center gap-2 flex-wrap mt-3 pt-2">
              {/* Total Cartons */}
              <span
                className="d-inline-flex align-items-center font-mono fw-semibold"
                style={{
                  fontSize: '11.5px',
                  padding: '3px 10px',
                  borderRadius: '9999px',
                  color: '#a32814',
                  background: 'linear-gradient(180deg, #fff5f2 0%, #ffe3dc 100%)',
                  border: '1px solid #f6a694',
                  boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.9), 0 2px 5px rgba(242,101,34,0.16)'
                }}
              >
                <span>Total Cartons: <strong>{generatedRows.length}</strong></span>
              </span>

              {/* Pending */}
              <span
                className="d-inline-flex align-items-center font-mono fw-semibold"
                style={{
                  fontSize: '11.5px',
                  padding: '3px 10px',
                  borderRadius: '9999px',
                  color: '#7a5200',
                  background: 'linear-gradient(180deg, #fffbe8 0%, #ffefc2 100%)',
                  border: '1px solid #f2c96b',
                  boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.9), 0 2px 5px rgba(234,179,8,0.18)'
                }}
              >
                <span>Pending: <strong>{pendingCount}</strong></span>
              </span>

              {/* Printed */}
              <span
                className="d-inline-flex align-items-center font-mono fw-semibold"
                style={{
                  fontSize: '11.5px',
                  padding: '3px 10px',
                  borderRadius: '9999px',
                  color: '#0e5a2f',
                  background: 'linear-gradient(180deg, #f0fdf5 0%, #ccf4dd 100%)',
                  border: '1px solid #76d79f',
                  boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.9), 0 2px 5px rgba(34,197,94,0.16)'
                }}
              >
                <span>Printed: <strong>{printedCount}</strong></span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 2. Meter Carton Box Table - Shown only after Create is clicked */}
      {isTableCreated && (
        <div className="card shadow-2xs border-0 mb-4 bg-white">
          <div className="card-header bg-white py-3 px-3.5 border-bottom border-secondary-subtle d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div>
              <h6 className="mb-0 fw-bold text-dark d-flex align-items-center gap-2">
                <i className="ti ti-table text-primary fs-5"></i>
                <span>Meter Carton Box Packing Table</span>
              </h6>
              <small className="text-secondary">
                Showing {filteredRows.length} of {generatedRows.length} carton boxes generated
              </small>
            </div>

            <div className="d-flex align-items-center gap-2 flex-wrap">
              {/* Search Filter */}
              <div className="input-group input-group-sm" style={{ width: '180px' }}>
                <span className="input-group-text bg-light border-secondary-subtle">
                  <i className="ti ti-search text-muted"></i>
                </span>
                <input
                  type="text"
                  className="form-control form-control-sm border-secondary-subtle"
                  placeholder="Search meter or box..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              {/* Status Filter */}
              <select
                className="form-select form-select-sm border-secondary-subtle"
                style={{ width: '120px' }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Status</option>
                <option value="PENDING">Pending</option>
                <option value="PRINTED">Printed</option>
              </select>

              {/* Print All */}
              <button
                type="button"
                className={`btn btn-sm ${!printPortConnected ? 'btn-secondary opacity-50' : 'btn-primary'
                  } d-inline-flex align-items-center gap-1.5 fw-semibold shadow-xs`}
                onClick={handlePrintAll}
                disabled={pendingCount === 0 || !printPortConnected}
                title={
                  !printPortConnected
                    ? 'Print Port Disconnected - Please connect Print Port to print'
                    : 'Batch print all pending carton labels'
                }
              >
                <i className="ti ti-printer"></i>
                <span>Print All ({pendingCount})</span>
              </button>
            </div>
          </div>

          <div className="table-responsive">
            <table className="table table-hover table-striped align-middle mb-0 text-nowrap" style={{ width: '100%', tableLayout: 'auto' }}>
              <thead className="table-light border-bottom">
                <tr>
                  <th scope="col" style={{ width: '10%' }} className="text-center py-2.5">S.NO</th>
                  <th scope="col" style={{ width: '22%' }} className="text-center py-2.5">METER NO</th>
                  <th scope="col" style={{ width: '24%' }} className="text-center py-2.5">METER BOX NO</th>
                  <th scope="col" style={{ width: '26%' }} className="text-center py-2.5">USER/OPERATOR</th>
                  <th scope="col" style={{ width: '18%' }} className="text-center py-2.5">STATUS</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-5 text-muted">
                      <i className="ti ti-box-model-2 fs-1 text-secondary opacity-50 d-block mb-2"></i>
                      <div className="fw-semibold text-dark">No Carton Boxes Generated</div>
                      <small className="text-secondary">
                        Enter From and To Meter numbers and click Create.
                      </small>
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, idx) => (
                    <tr key={row.id}>
                      {/* S.NO */}
                      <td className="text-center font-mono text-muted py-2.5">{idx + 1}</td>

                      {/* METER NO */}
                      <td className="text-center py-2.5">
                        <span className="fw-bold text-dark font-mono">{row.meterNo}</span>
                      </td>

                      {/* METER BOX NO */}
                      <td className="text-center py-2.5">
                        <span className="font-mono fw-bold text-primary">{row.meterBoxNo}</span>
                      </td>

                      {/* USER/OPERATOR */}
                      <td className="text-center py-2.5">
                        <div className="d-flex align-items-center justify-content-center gap-1.5">
                          <i className="ti ti-user text-secondary fs-6"></i>
                          <span className="fw-medium text-dark">{row.operator || operatorDisplay}</span>
                        </div>
                      </td>

                      {/* STATUS */}
                      <td className="text-center py-2.5">
                        {row.status === 'PRINTED' ? (
                          <span className="badge bg-success-subtle text-success border border-success-subtle px-2.5 py-1 font-mono">
                            <i className="ti ti-check me-1"></i>PRINTED
                          </span>
                        ) : (
                          <span className="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle px-2.5 py-1 font-mono">
                            <i className="ti ti-clock me-1"></i>PENDING
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
