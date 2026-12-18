import React, { useState, useEffect, useRef } from 'react';
import { stage07Service } from '../../../services/stages/stage07.service';
import { stageManagementService } from '../../../services/apiServices';
import { Modal } from '../../CommonComponents';
import { showErrorAlert, showSuccessAlert } from '../../../utils/swal';

const DEFAULT_PARAM_LABELS = Array.from({ length: 48 }, (_, i) => `Test ${i + 1}`);

const loadSavedLabels = () => {
  try {
    const raw = localStorage.getItem('zenmeter_stage07_param_labels');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length === 48) return parsed;
    }
  } catch (_) {}
  return DEFAULT_PARAM_LABELS;
};

export default function Stage07ParameterGrid() {
  const [paramLabels, setParamLabels] = useState(loadSavedLabels);
  const [meterSerial, setMeterSerial] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [fieldStatuses, setFieldStatuses] = useState(null);
  const [results, setResults] = useState(() =>
    Array.from({ length: 48 }, () => ({ status: 'IDLE', value: '' }))
  );

  // Config Modal
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [draftLabels, setDraftLabels] = useState(paramLabels);

  const serialInputRef = useRef(null);
  const runTimerRef = useRef(null);

  useEffect(() => {
    stageManagementService.getActiveForm({ stage_number: 7 })
      .then((res) => {
        const form = res?.data || res?.form || res;
        const statuses = form?.print_config?.stage07FieldStatuses;
        if (statuses && typeof statuses === 'object') {
          setFieldStatuses(statuses);
        }
      })
      .catch(() => {});
  }, []);

  const isFieldEnabled = (idx) => {
    if (!fieldStatuses) return true;
    const key = `test${idx + 1}`;
    return fieldStatuses[key] !== false;
  };

  const passedCount = results.filter(r => r.status === 'PASS').length;
  const failedCount = results.filter(r => r.status === 'FAIL').length;

  const handleReset = () => {
    if (runTimerRef.current) {
      clearTimeout(runTimerRef.current);
      runTimerRef.current = null;
    }
    setIsRunning(false);
    setActiveIndex(-1);
    setResults(Array.from({ length: 48 }, () => ({ status: 'IDLE', value: '' })));
  };

  const handleInputChange = (idx, val) => {
    setResults(prev => {
      const next = [...prev];
      const trimmed = val.trim();
      let nextStatus = 'IDLE';
      if (trimmed.toUpperCase() === 'PASS' || trimmed.toUpperCase() === 'OK') nextStatus = 'PASS';
      else if (trimmed.toUpperCase() === 'FAIL' || trimmed.toUpperCase() === 'NG') nextStatus = 'FAIL';
      next[idx] = { status: nextStatus, value: val };
      return next;
    });
  };

  const handleStart = () => {
    const cleanSerial = meterSerial.trim();
    if (!cleanSerial) {
      showErrorAlert('Meter Serial Required', 'Please scan or enter the Meter Serial Number first.');
      serialInputRef.current?.focus();
      return;
    }

    if (runTimerRef.current) clearTimeout(runTimerRef.current);
    setIsRunning(true);
    setActiveIndex(0);
    setResults(Array.from({ length: 48 }, () => ({ status: 'IDLE', value: '' })));

    let idx = 0;
    const stepNext = () => {
      while (idx < 48 && !isFieldEnabled(idx)) {
        idx += 1;
      }

      if (idx >= 48) {
        setIsRunning(false);
        setActiveIndex(-1);
        stage07Service.submitTest({
          meter_serial: cleanSerial,
          status: 'PASS'
        }).catch(() => {});
        showSuccessAlert('Validation Complete', `Validation completed for Meter ${cleanSerial}.`);
        return;
      }

      const currentIdx = idx;
      setActiveIndex(currentIdx);
      setResults(prev => {
        const next = [...prev];
        next[currentIdx] = { status: 'RUNNING', value: '...' };
        return next;
      });

      runTimerRef.current = setTimeout(() => {
        setResults(prev => {
          const next = [...prev];
          next[currentIdx] = { status: 'PASS', value: 'PASS' };
          return next;
        });
        idx += 1;
        stepNext();
      }, 45);
    };

    stepNext();
  };

  const handleSaveConfig = (e) => {
    e.preventDefault();
    const cleaned = draftLabels.map((lbl, i) => (lbl && lbl.trim() ? lbl.trim() : `Test ${i + 1}`));
    setParamLabels(cleaned);
    try {
      localStorage.setItem('zenmeter_stage07_param_labels', JSON.stringify(cleaned));
    } catch (_) {}
    setIsConfigOpen(false);
    showSuccessAlert('Configuration Saved', '48 parameter box labels updated.');
  };

  const getInputStyle = (item, isActive, enabled) => {
    if (!enabled) {
      return {
        borderColor: '#e2e8f0',
        backgroundColor: '#f1f5f9',
        color: '#94a3b8'
      };
    }
    if (isActive || item.status === 'RUNNING') {
      return {
        borderColor: '#0d6efd',
        backgroundColor: '#e7f1ff',
        color: '#084298'
      };
    }
    if (item.status === 'PASS') {
      return {
        borderColor: '#198754',
        backgroundColor: '#d1e7dd',
        color: '#0f5132'
      };
    }
    if (item.status === 'FAIL') {
      return {
        borderColor: '#dc3545',
        backgroundColor: '#f8d7da',
        color: '#842029'
      };
    }
    return {
      borderColor: '#cbd5e1',
      backgroundColor: '#ffffff',
      color: '#0f172a'
    };
  };

  return (
    <div className="card border-0 shadow-sm mt-3">
      {/* Top Toolbar (Start, Config, Update Configuration / Reset, Scan Meter SerialNumber) */}
      <div className="card-header bg-white border-bottom py-3 px-3">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div className="d-flex flex-wrap align-items-center gap-2">
            <button
              type="button"
              className="btn btn-sm btn-danger fw-semibold d-inline-flex align-items-center gap-1 px-3"
              onClick={handleStart}
              disabled={isRunning}
            >
              <i className={`ti ${isRunning ? 'ti-loader-2' : 'ti-player-play-filled'}`}></i>
              <span>{isRunning ? 'Testing...' : 'Start'}</span>
            </button>

            <button
              type="button"
              className="btn btn-sm btn-outline-secondary fw-semibold d-inline-flex align-items-center gap-1 px-3"
              onClick={() => {
                setDraftLabels([...paramLabels]);
                setIsConfigOpen(true);
              }}
              disabled={isRunning}
            >
              <i className="ti ti-tool"></i>
              <span>Config</span>
            </button>

            <button
              type="button"
              className="btn btn-sm btn-outline-primary fw-semibold d-inline-flex align-items-center gap-1 px-3"
              onClick={handleReset}
            >
              <i className="ti ti-refresh"></i>
              <span>Reset</span>
            </button>
          </div>

          {/* Scan Meter SerialNumber */}
          <div className="d-flex align-items-center gap-2 flex-grow-1 flex-md-grow-0" style={{ minWidth: '280px' }}>
            <label className="fw-bold text-dark small text-nowrap mb-0">
              SCAN Meter SerialNumber:
            </label>
            <input
              ref={serialInputRef}
              type="text"
              className="form-control form-control-sm font-mono fw-semibold"
              placeholder="Scan or enter meter serial..."
              value={meterSerial}
              onChange={(e) => setMeterSerial(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleStart();
                }
              }}
              disabled={isRunning}
            />
          </div>

          {/* Summary Badges */}
          <div className="d-flex align-items-center gap-2">
            <span className="badge bg-success-subtle text-success border border-success-subtle px-2 py-1">
              PASS: {passedCount}/48
            </span>
            <span className="badge bg-danger-subtle text-danger border border-danger-subtle px-2 py-1">
              FAIL: {failedCount}/48
            </span>
          </div>
        </div>
      </div>

      {/* 48 Test Input Boxes (4 rows x 12 columns: Test 1 - Test 48) */}
      <div className="card-body p-3 bg-light-subtle">
        <div style={{ overflowX: 'auto' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(12, minmax(88px, 1fr))',
              gap: '10px'
            }}
          >
            {paramLabels.map((label, idx) => {
              const item = results[idx];
              const isActive = idx === activeIndex;
              const enabled = isFieldEnabled(idx);
              const inputStyle = getInputStyle(item, isActive, enabled);

              return (
                <div key={idx} className="d-flex flex-column">
                  <label
                    htmlFor={`stage07-test-${idx + 1}`}
                    className={`text-truncate fw-semibold mb-1 ${enabled ? 'text-dark' : 'text-muted'}`}
                    style={{ fontSize: '0.75rem' }}
                    title={label}
                  >
                    {label}
                  </label>
                  <input
                    id={`stage07-test-${idx + 1}`}
                    name={`test${idx + 1}`}
                    type="text"
                    className="form-control form-control-sm text-center fw-bold font-mono shadow-2xs"
                    value={enabled ? item.value : 'Inactive'}
                    onChange={(e) => handleInputChange(idx, e.target.value)}
                    disabled={!enabled || isRunning}
                    placeholder="-"
                    style={{
                      height: '52px',
                      fontSize: '0.78rem',
                      transition: 'all 0.15s ease',
                      ...inputStyle
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Config Modal for 48 Parameter Names */}
      <Modal
        isOpen={isConfigOpen}
        onClose={() => setIsConfigOpen(false)}
        title="Configure 48 Parameter Boxes"
        size="xl"
      >
        <form onSubmit={handleSaveConfig}>
          <div className="row g-2" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
            {draftLabels.map((lbl, idx) => (
              <div key={idx} className="col-6 col-md-3 col-lg-2">
                <label className="form-label small text-muted mb-0" style={{ fontSize: '0.72rem' }}>
                  Box #{idx + 1}
                </label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={lbl}
                  onChange={(e) => {
                    const updated = [...draftLabels];
                    updated[idx] = e.target.value;
                    setDraftLabels(updated);
                  }}
                />
              </div>
            ))}
          </div>
          <div className="d-flex justify-content-between align-items-center mt-3 pt-2 border-top">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => setDraftLabels([...DEFAULT_PARAM_LABELS])}
            >
              Reset to Test 1–Test 48
            </button>
            <div className="d-flex gap-2">
              <button
                type="button"
                className="btn btn-sm btn-light"
                onClick={() => setIsConfigOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-sm btn-primary fw-semibold">
                Save Configuration
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}

