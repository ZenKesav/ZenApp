import React, { useState, useEffect, useRef } from 'react';
import { stageManagementService } from '../../../services/apiServices';
import { stage07Service } from '../../../services/stages/stage07.service';
import { useAuth } from '../../../app/store';
import { shouldHideStageProductionMetrics } from '../../../utils/permissionUtils';

const DEFAULT_PARAM_LABELS = Array.from({ length: 48 }, (_, i) => `Test ${i + 1}`);

const TABLE_COLUMNS = [
  'Comm',
  'Uid',
  'Status',
  'IMEI',
  'Meter SN.',
  'FactoryDate',
  'Meter version',
  'Modem version',
  'Self-diagnostic',
  'Read APN',
  'Read Parameters',
  'Read RTC',
  'ICCID',
  'IMSI',
  'MSISDN',
  'Read PushIpAddress',
  'Push button check',
  'Relay test',
  'Set testStatus',
  'Set Flag',
  'DB',
  'Result'
];

const loadSavedLabels = () => {
  try {
    const raw = localStorage.getItem('zenmeter_stage07_param_labels');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length === 48) return parsed;
    }
  } catch (_) { }
  return DEFAULT_PARAM_LABELS;
};

const buildSampleRowData = (idx, meterSn) => {
  const num = idx + 1;
  const comPort = 8 + (idx % 4);
  return {
    comm: `${String(num).padStart(2, '0')}(COM${comPort})`,
    uid: String(571200 + num * 37),
    status: 'success',
    imei: `8645100833${String(20000 + num).slice(-5)}`,
    meterSn,
    factoryDate: '12/2026',
    meterVersion: 'trb1.47_11/20',
    modemVersion: '0Y.16',
    selfDiagnostic: 'success.(3.68V)',
    readApn: 'Success(tpower)',
    readParameters: 'success.',
    readRtc: 'success.(/0)',
    iccid: `89910582602${String(100000000 + num).slice(-9)}`,
    imsi: `40405112704${String(1000 + num).slice(-4)}`,
    msisdn: '',
    readPushIpAddress: 'success.',
    pushButtonCheck: 'success.',
    relayTest: 'success.',
    setTestStatus: 'success.',
    setFlag: 'success.',
    db: 'success.',
    result: 'all steps completed'
  };
};

export default function Stage07ParameterGrid() {
  const [paramLabels] = useState(loadSavedLabels);
  const [fieldStatuses, setFieldStatuses] = useState(null);
  const [activeWorkForm, setActiveWorkForm] = useState(null);
  const [completedCount, setCompletedCount] = useState(0);
  const auth = useAuth?.() || {};
  const hideProductionMetrics = shouldHideStageProductionMetrics(auth.user);
  const [isMaximized, setIsMaximized] = useState(() => {
    try {
      return localStorage.getItem('zenmeter_stage07_is_maximized') === 'true';
    } catch (_) {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('zenmeter_stage07_is_maximized', String(isMaximized));
    } catch (_) {}
  }, [isMaximized]);
  const [isDemoRunning, setIsDemoRunning] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const [results, setResults] = useState(() =>
    Array.from({ length: 48 }, () => ({ status: 'IDLE', value: '', row: null }))
  );

  const demoTimerRef = useRef(null);
  const inputRefs = useRef([]);
  const scanBufferRef = useRef({ chars: '', lastTime: 0 });

  useEffect(() => {
    stageManagementService.getActiveForm({ stage_number: 7 })
      .then((res) => {
        const form = res?.data || res?.form || res;
        if (form && form.form_id) {
          setActiveWorkForm(form);
        }
        const statuses = form?.print_config?.stage07FieldStatuses;
        if (statuses && typeof statuses === 'object') {
          setFieldStatuses(statuses);
        }
      })
      .catch(() => { });

    stage07Service.getRecords()
      .then((res) => {
        const list = Array.isArray(res) ? res : (res?.data || res?.records || []);
        setCompletedCount(Array.isArray(list) ? list.length : 0);
      })
      .catch(() => { });

    return () => {
      if (demoTimerRef.current) clearTimeout(demoTimerRef.current);
    };
  }, []);

  const isFieldEnabled = (idx) => {
    if (!fieldStatuses) return true;
    const key = `test${idx + 1}`;
    return fieldStatuses[key] !== false;
  };

  const getNextEnabledIndex = (fromIdx) => {
    for (let i = fromIdx; i < 48; i += 1) {
      if (isFieldEnabled(i)) return i;
    }
    return -1;
  };

  useEffect(() => {
    if (isDemoRunning) return;
    const timer = setTimeout(() => {
      const targetIdx = results.findIndex((r, idx) => isFieldEnabled(idx) && !r.value);
      const focusIdx = targetIdx !== -1 ? targetIdx : -1;
      if (focusIdx !== -1 && inputRefs.current[focusIdx]) {
        inputRefs.current[focusIdx].focus();
        setFocusedIndex(focusIdx);
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [fieldStatuses, isMaximized, isDemoRunning]);

  // Barcode scanner wedge capture (rapid keystrokes <= 80ms ending in Enter/Tab)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (isDemoRunning) return;

      const activeEl = document.activeElement;
      const isStage07Input = activeEl && activeEl.id && activeEl.id.startsWith('stage07-test-');
      const isOtherInput = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT') && !isStage07Input;
      if (isOtherInput) return;

      if (e.key === 'Escape' && isMaximized) {
        setIsMaximized(false);
        return;
      }

      const now = Date.now();
      const buf = scanBufferRef.current;

      if (e.key === 'Enter' || e.key === 'Tab') {
        if (buf.chars.length >= 3 && now - buf.lastTime <= 120) {
          e.preventDefault();
          const scannedCode = buf.chars.trim();
          buf.chars = '';
          buf.lastTime = 0;

          if (!scannedCode) return;

          setResults(prev => {
            let targetIdx = focusedIndex;
            if (targetIdx < 0 || !isFieldEnabled(targetIdx)) {
              targetIdx = prev.findIndex((r, idx) => isFieldEnabled(idx) && !r.value);
            }
            if (targetIdx < 0) {
              targetIdx = getNextEnabledIndex(0);
            }
            if (targetIdx < 0) return prev;

            const next = [...prev];
            next[targetIdx] = {
              status: 'PASS',
              value: scannedCode,
              row: buildSampleRowData(targetIdx, scannedCode)
            };

            const nextFocus = getNextEnabledIndex(targetIdx + 1);
            if (nextFocus !== -1) {
              setTimeout(() => {
                inputRefs.current[nextFocus]?.focus();
                setFocusedIndex(nextFocus);
              }, 0);
            }
            return next;
          });
        } else {
          buf.chars = '';
          buf.lastTime = 0;
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (buf.lastTime > 0 && now - buf.lastTime > 80) {
          buf.chars = '';
        }
        buf.chars += e.key;
        buf.lastTime = now;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDemoRunning, isMaximized, focusedIndex, fieldStatuses]);

  const handleDemoTest = () => {
    if (demoTimerRef.current) clearTimeout(demoTimerRef.current);
    setIsDemoRunning(true);
    setActiveIndex(-1);
    setResults(Array.from({ length: 48 }, () => ({ status: 'IDLE', value: '', row: null })));

    let idx = 0;
    const stepNext = () => {
      while (idx < 48 && !isFieldEnabled(idx)) {
        idx += 1;
      }

      if (idx >= 48) {
        setIsDemoRunning(false);
        setActiveIndex(-1);
        return;
      }

      const currentIdx = idx;
      setActiveIndex(currentIdx);
      setResults(prev => {
        const next = [...prev];
        next[currentIdx] = { status: 'RUNNING', value: '...', row: null };
        return next;
      });

      demoTimerRef.current = setTimeout(() => {
        const serialValue = `ZM20261218${String(currentIdx + 1).padStart(5, '0')}`;
        setResults(prev => {
          const next = [...prev];
          next[currentIdx] = {
            status: 'PASS',
            value: serialValue,
            row: buildSampleRowData(currentIdx, serialValue)
          };
          return next;
        });
        idx += 1;
        stepNext();
      }, 35);
    };

    stepNext();
  };

  const getInputStyle = (item, isActive) => {
    if (isActive || item.status === 'RUNNING') {
      return {
        borderColor: '#0d6efd',
        backgroundColor: '#e7f1ff',
        color: '#084298'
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
    <div
      className={`card border-0 shadow-sm ${isMaximized ? 'rounded-0' : 'mt-3'}`}
      style={
        isMaximized
          ? {
            position: 'fixed',
            inset: 0,
            zIndex: 1055,
            overflowY: 'auto',
            backgroundColor: '#f8fafc'
          }
          : undefined
      }
    >
      {/* Header: Title on left, Active Work ID (in fullscreen), Demo Test & Maximize on right */}
      <div className="card-header bg-white border-bottom py-2 px-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div className="d-flex flex-wrap align-items-center gap-3">
          <h6 className="mb-0 fw-bold text-dark d-flex align-items-center gap-2">
            <i className="ti ti-scan text-primary"></i>
            <span>SCAN Meter Serial Number</span>
          </h6>

          {isMaximized && activeWorkForm && (() => {
            const targetQty = Number(activeWorkForm.target_quantity) || 0;
            const completed = Number(activeWorkForm.completed_quantity ?? completedCount) || 0;
            const remaining = Math.max(0, targetQty - completed);
            return (
              <div className="d-flex flex-wrap align-items-center gap-2 font-mono small border-start ps-3">
                <span className="fw-bold text-dark d-inline-flex align-items-center gap-1">
                  <i className="ti ti-id-badge text-danger"></i>
                  ACTIVE WORK ID: {activeWorkForm.form_id}
                </span>
                <span className="text-muted">|</span>
                <span className="text-secondary">
                  Batch: <strong className="text-dark">{activeWorkForm.batch_no || '-'}</strong>
                </span>
                {!hideProductionMetrics && (
                  <>
                    <span className="text-muted">|</span>
                    <span className="text-secondary">
                      Target: <strong className="text-dark">{targetQty}</strong>
                    </span>
                    <span className="text-muted">|</span>
                    <span className="text-secondary">
                      Completed: <strong className="text-success">{completed}</strong>
                    </span>
                    <span className="text-muted">|</span>
                    <span className="text-secondary">
                      Remaining: <strong className="text-danger">{remaining}</strong>
                    </span>
                  </>
                )}
              </div>
            );
          })()}
        </div>
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-sm btn-primary fw-semibold d-inline-flex align-items-center gap-1"
            onClick={handleDemoTest}
            disabled={isDemoRunning}
          >
            <i className={`ti ${isDemoRunning ? 'ti-loader-2' : 'ti-player-play-filled'}`}></i>
            <span>{isDemoRunning ? 'Running Demo...' : 'Demo Test'}</span>
          </button>

          <button
            type="button"
            className="btn btn-sm btn-outline-secondary fw-semibold d-inline-flex align-items-center gap-1"
            style={{ padding: '2px 8px', fontSize: '11px', height: '24px' }}
            onClick={() => setIsMaximized(prev => !prev)}
            title={isMaximized ? 'Exit Fullscreen (Esc)' : 'Maximize'}
          >
            <i className={`ti ${isMaximized ? 'ti-arrows-minimize' : 'ti-arrows-maximize'}`} style={{ fontSize: '12px' }}></i>
            <span>{isMaximized ? 'Minimize' : 'Maximize'}</span>
          </button>
        </div>
      </div>

      {/* Active Test Input Boxes (fits 15 chars visibly) */}
      <div className="card-body p-3 bg-light-subtle">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(114px, 1fr))',
            gap: '8px'
          }}
        >
          {paramLabels.map((label, idx) => {
            if (!isFieldEnabled(idx)) return null;

            const item = results[idx];
            const isActive = idx === activeIndex;
            const inputStyle = getInputStyle(item, isActive);

            return (
              <div key={idx} className="d-flex flex-column">
                <label
                  htmlFor={`stage07-test-${idx + 1}`}
                  className="text-truncate fw-semibold mb-1 text-dark"
                  style={{ fontSize: '0.72rem' }}
                  title={label}
                >
                  {label}
                </label>
                <input
                  ref={(el) => { inputRefs.current[idx] = el; }}
                  id={`stage07-test-${idx + 1}`}
                  name={`test${idx + 1}`}
                  type="text"
                  className="form-control form-control-sm text-start fw-bold font-mono shadow-2xs"
                  value={item.value}
                  onFocus={(e) => {
                    if (item.value) {
                      e.target.blur();
                    } else {
                      setFocusedIndex(idx);
                    }
                  }}
                  readOnly
                  disabled={isDemoRunning}
                  style={{
                    height: '34px',
                    padding: '2px 5px',
                    fontSize: '11px',
                    letterSpacing: '0',
                    cursor: 'default',
                    caretColor: item.value ? 'transparent' : 'auto',
                    transition: 'all 0.15s ease',
                    ...inputStyle
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* Stage 7 Verification Data Table (22 Columns) */}
        <div className="mt-3 border rounded bg-white">
          <div className="table-responsive" style={{ maxHeight: '340px' }}>
            <table className="table table-bordered table-sm table-hover mb-0 align-middle text-nowrap" style={{ fontSize: '11.5px' }}>
              <thead className="table-light sticky-top">
                <tr>
                  {TABLE_COLUMNS.map((col) => (
                    <th key={col} className="fw-semibold text-dark px-2 py-1">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paramLabels.map((_, idx) => {
                  if (!isFieldEnabled(idx)) return null;
                  const row = results[idx]?.row;
                  const commNullLabel = `${String(idx + 1).padStart(2, '0')}(NULL)`;
                  const cellStyle = row ? { color: '#15803d' } : undefined;

                  return (
                    <tr key={idx} style={row ? { '--bs-table-color': '#15803d', color: '#15803d' } : undefined}>
                      <td
                        className={`px-2 py-1 font-mono fw-semibold ${row ? '' : 'text-danger'}`}
                        style={cellStyle}
                      >
                        {row ? row.comm : commNullLabel}
                      </td>
                      <td className="px-2 py-1 font-mono" style={cellStyle}>{row?.uid || ''}</td>
                      <td className="px-2 py-1" style={cellStyle}>{row?.status || ''}</td>
                      <td className="px-2 py-1 font-mono" style={cellStyle}>{row?.imei || ''}</td>
                      <td className="px-2 py-1 font-mono fw-semibold" style={cellStyle}>{row?.meterSn || ''}</td>
                      <td className="px-2 py-1 font-mono" style={cellStyle}>{row?.factoryDate || ''}</td>
                      <td className="px-2 py-1 font-mono" style={cellStyle}>{row?.meterVersion || ''}</td>
                      <td className="px-2 py-1 font-mono" style={cellStyle}>{row?.modemVersion || ''}</td>
                      <td className="px-2 py-1" style={cellStyle}>{row?.selfDiagnostic || ''}</td>
                      <td className="px-2 py-1" style={cellStyle}>{row?.readApn || ''}</td>
                      <td className="px-2 py-1" style={cellStyle}>{row?.readParameters || ''}</td>
                      <td className="px-2 py-1" style={cellStyle}>{row?.readRtc || ''}</td>
                      <td className="px-2 py-1 font-mono" style={cellStyle}>{row?.iccid || ''}</td>
                      <td className="px-2 py-1 font-mono" style={cellStyle}>{row?.imsi || ''}</td>
                      <td className="px-2 py-1 font-mono" style={cellStyle}>{row?.msisdn || ''}</td>
                      <td className="px-2 py-1" style={cellStyle}>{row?.readPushIpAddress || ''}</td>
                      <td className="px-2 py-1" style={cellStyle}>{row?.pushButtonCheck || ''}</td>
                      <td className="px-2 py-1" style={cellStyle}>{row?.relayTest || ''}</td>
                      <td className="px-2 py-1" style={cellStyle}>{row?.setTestStatus || ''}</td>
                      <td className="px-2 py-1" style={cellStyle}>{row?.setFlag || ''}</td>
                      <td className="px-2 py-1" style={cellStyle}>{row?.db || ''}</td>
                      <td className="px-2 py-1" style={cellStyle}>{row?.result || ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
