import React, { useState, useRef, useEffect } from 'react';
import { stage06Service } from '../../../services/stages/stage06.service';
import { MaximizeToggleButton } from '../../common/hardware/StageMaximizeWrapper';
import {
  STAGE06_PARAMETERS,
  createInitialStage06Rows,
  SIMULATED_STAGE06_GENERATOR
} from './stage06Parameters';

const getCellStyle = (value, isNumeric, isSelected) => {
  if (isSelected) {
    return { color: '#ffffff', fontWeight: 500 };
  }
  if (value === '' || value === null || value === undefined) {
    return { color: '#64748b' };
  }
  const str = String(value).trim();
  const lower = str.toLowerCase();

  if (lower.startsWith('wait')) {
    return { color: '#b45309', backgroundColor: '#fef3c7', fontWeight: 600 };
  }
  if (lower.startsWith('fail') || lower === 'error') {
    return { color: '#dc2626', fontWeight: 700 };
  }
  if (lower === 'pass' || lower.startsWith('pass(')) {
    return { color: '#15803d', fontWeight: 700 };
  }
  if (lower.startsWith('success')) {
    return { color: '#15803d', fontWeight: 600 };
  }
  if (isNumeric) {
    const num = Number(str);
    if (!Number.isNaN(num)) {
      return { color: Math.abs(num) > 0.5 ? '#dc2626' : '#0f172a', fontWeight: 500 };
    }
  }
  return { color: '#1e293b' };
};

export default function Stage06CalibrationConsole({ isMaximized = false, onToggleMaximize }) {
  const [activeTab, setActiveTab] = useState('Test');
  const [rows, setRows] = useState(() => createInitialStage06Rows());
  const [selectedRowId, setSelectedRowId] = useState(null);
  const [running, setRunning] = useState(false);
  const [savingDb, setSavingDb] = useState(false);
  const [activeParamIdx, setActiveParamIdx] = useState(-1);
  const [progress, setProgress] = useState(0);
  const [lastUpdated, setLastUpdated] = useState(() => new Date().toLocaleString());
  const [records, setRecords] = useState([]);
  const [logs, setLogs] = useState([
    { id: 1, time: new Date().toLocaleTimeString(), text: 'Stage 06 Multi-Channel Calibration Bench Ready (50 Positions: COM1 - COM50).', type: 'info' }
  ]);

  const timerRef = useRef(null);
  const tableContainerRef = useRef(null);

  const scrollTableHorizontal = (delta) => {
    if (tableContainerRef.current) {
      tableContainerRef.current.scrollBy({ left: delta, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const appendLog = (text, type = 'info') => {
    setLogs((prev) => [
      { id: Date.now() + Math.random(), time: new Date().toLocaleTimeString(), text, type },
      ...prev.slice(0, 99)
    ]);
  };

  const fetchRecords = async () => {
    try {
      const res = await stage06Service.getRecords({ limit: 50 });
      const list = Array.isArray(res) ? res : (res?.records || res?.data || []);
      setRecords(list);
    } catch (_) { }
  };

  useEffect(() => {
    if (activeTab === 'Records') {
      fetchRecords();
    }
  }, [activeTab]);

  const handleClear = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    setRunning(false);
    setActiveParamIdx(-1);
    setProgress(0);
    setRows(createInitialStage06Rows());
    appendLog('Cleared all 50 calibration bench positions.', 'info');
  };

  const handleStop = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    setRunning(false);
    setActiveParamIdx(-1);
    stage06Service.stopCalibration().catch(() => { });
    appendLog('Calibration sequence stopped by operator.', 'error');
  };

  const handleStartCalibration = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setRunning(true);
    setActiveParamIdx(0);
    setProgress(0);
    setRows(createInitialStage06Rows());
    appendLog('Started Stage 06 Calibration & Accuracy sequence across 50 COM ports (COM1 - COM50)...', 'info');

    let stepIdx = 0;
    timerRef.current = setInterval(() => {
      const param = STAGE06_PARAMETERS[stepIdx];
      if (!param) {
        clearInterval(timerRef.current);
        timerRef.current = null;
        setRunning(false);
        setActiveParamIdx(-1);
        setProgress(100);
        setLastUpdated(new Date().toLocaleString());
        appendLog('All 39 calibration parameters completed across 50 positions.', 'success');
        return;
      }

      setActiveParamIdx(stepIdx);
      setProgress(Math.round(((stepIdx + 1) / STAGE06_PARAMETERS.length) * 100));

      const generator = SIMULATED_STAGE06_GENERATOR[param.key];
      setRows((prev) =>
        prev.map((row, rIdx) => ({
          ...row,
          [param.key]: generator ? generator(rIdx) : 'success'
        }))
      );

      if (param.key === 'result') {
        appendLog('Calibration test sequence finished. Ready to save to DB.', 'success');
      }

      stepIdx += 1;
    }, 110);
  };

  const handleSaveToDb = async () => {
    const populatedRows = rows.filter((r) => r.uid);
    if (populatedRows.length === 0) {
      appendLog('No calibrated meter data to save. Run calibration first.', 'error');
      return;
    }

    setSavingDb(true);
    let savedCount = 0;
    try {
      for (const row of populatedRows) {
        await stage06Service.submitTest({
          meter_no: row.uid,
          station_id: row.comPort,
          status: row.result === 'FAIL' ? 'FAIL' : 'PASS',
          parameters: row
        });
        savedCount += 1;
      }
      appendLog(`Saved ${savedCount} meter calibration records to database.`, 'success');
      setLastUpdated(new Date().toLocaleString());
    } catch (err) {
      appendLog(`DB save completed for ${savedCount}/${populatedRows.length} rows (${err?.message || 'partial'}).`, 'error');
    } finally {
      setSavingDb(false);
    }
  };

  return (
    <div className="card shadow-sm border mt-2 mb-0" style={{ borderColor: '#cbd5e1', backgroundColor: '#f8fafc' }}>
      {/* Top Menu Tabs & Action Bar */}
      <div
        className="card-header py-1 px-2 d-flex flex-wrap justify-content-between align-items-center gap-2"
        style={{ backgroundColor: '#e2e8f0', borderBottom: '1px solid #cbd5e1' }}
      >
        <div className="d-flex align-items-center gap-1">
          {['Test', 'Records', 'Log'].map((tab) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`btn btn-sm px-3 py-1 fw-semibold ${isActive ? 'shadow-sm text-white' : 'btn-outline-secondary border-0 text-dark'}`}
                style={{
                  fontSize: '12px',
                  ...(isActive ? { backgroundColor: '#f26522', borderColor: '#f26522', color: '#ffffff' } : {})
                }}
              >
                {tab}
              </button>
            );
          })}
        </div>

        <div className="d-flex align-items-center gap-1">
          <button
            type="button"
            className="btn btn-sm btn-primary py-0 px-2"
            style={{ fontSize: '11px' }}
            disabled={running}
            onClick={handleStartCalibration}
          >
            {running ? 'Calibrating...' : 'Start Calibration'}
          </button>
          {running && (
            <button
              type="button"
              className="btn btn-sm btn-danger py-0 px-2"
              style={{ fontSize: '11px' }}
              onClick={handleStop}
            >
              Stop
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm btn-success py-0 px-2"
            style={{ fontSize: '11px' }}
            disabled={running || savingDb}
            onClick={handleSaveToDb}
          >
            {savingDb ? 'Saving...' : 'Save DB'}
          </button>
          {onToggleMaximize && (
            <MaximizeToggleButton isMaximized={isMaximized} onToggle={onToggleMaximize} />
          )}
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary py-0 px-2"
            style={{ fontSize: '11px' }}
            onClick={handleClear}
          >
            Clear
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="card-body p-2">
        {activeTab === 'Test' && (
          <div
            ref={tableContainerRef}
            className="table-responsive border bg-white"
            style={{
              borderColor: '#94a3b8',
              height: 'calc(100vh - 265px)',
              minHeight: '280px',
              overflow: 'auto'
            }}
          >
            <table
              className="table table-bordered table-sm mb-0"
              style={{ fontSize: '11px', borderCollapse: 'separate', borderSpacing: 0, width: 'max-content', minWidth: '100%' }}
            >
              <thead style={{ position: 'sticky', top: 0, zIndex: 3, backgroundColor: '#e2e8f0' }}>
                <tr>
                  <th
                    className="px-2 py-1 fw-semibold text-nowrap"
                    style={{
                      position: 'sticky',
                      left: 0,
                      zIndex: 4,
                      backgroundColor: '#e2e8f0',
                      minWidth: '88px',
                      borderRight: '2px solid #94a3b8',
                      color: '#334155',
                      textTransform: 'none'
                    }}
                  >
                    Port
                  </th>
                  {STAGE06_PARAMETERS.map((param, globalIdx) => {
                    const isRunningCol = running && activeParamIdx === globalIdx;
                    return (
                      <th
                        key={param.key}
                        className="px-2 py-1 fw-semibold"
                        style={{
                          minWidth: param.width || '110px',
                          backgroundColor: isRunningCol ? '#bae6fd' : '#e2e8f0',
                          color: '#334155',
                          verticalAlign: 'middle',
                          lineHeight: '1.2',
                          textTransform: 'none'
                        }}
                        title={param.label}
                      >
                        {param.label}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const isSelected = selectedRowId === row.id;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedRowId(row.id === selectedRowId ? null : row.id)}
                      style={{
                        cursor: 'pointer',
                        backgroundColor: isSelected ? '#0284c7' : '#ffffff'
                      }}
                    >
                      <td
                        className="px-2 text-nowrap"
                        style={{
                          paddingTop: '2px',
                          paddingBottom: '2px',
                          position: 'sticky',
                          left: 0,
                          zIndex: 2,
                          backgroundColor: isSelected ? '#0284c7' : '#f8fafc',
                          color: isSelected ? '#ffffff' : '#1e293b',
                          fontWeight: 400,
                          borderRight: '2px solid #94a3b8'
                        }}
                      >
                        {row.positionLabel}
                      </td>
                      {STAGE06_PARAMETERS.map((param) => {
                        const val = row[param.key];
                        const cellStyle = getCellStyle(val, param.isNumeric, isSelected);
                        return (
                          <td
                            key={`${row.id}-${param.key}`}
                            className="px-2 text-nowrap text-truncate"
                            style={{
                              paddingTop: '2px',
                              paddingBottom: '2px',
                              maxWidth: param.width || '120px',
                              ...cellStyle,
                              ...(isSelected ? { backgroundColor: '#0284c7' } : {})
                            }}
                            title={val ? String(val) : ''}
                          >
                            {val}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'Records' && (
          <div className="border rounded-1 bg-white" style={{ borderColor: '#cbd5e1', maxHeight: '460px', overflowY: 'auto' }}>
            <table className="table table-sm table-bordered mb-0" style={{ fontSize: '11px' }}>
              <thead style={{ backgroundColor: '#f1f5f9', color: '#334155' }}>
                <tr>
                  <th className="py-1 px-2">Meter No / UID</th>
                  <th className="py-1 px-2">Status</th>
                  <th className="py-1 px-2">PhaseErr 1.0Ib 0.5L</th>
                  <th className="py-1 px-2">NetralErr 1.0Ib 0.5L</th>
                  <th className="py-1 px-2">Operator</th>
                  <th className="py-1 px-2">Time</th>
                </tr>
              </thead>
              <tbody>
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center text-muted py-3">
                      No Stage 06 calibration records found.
                    </td>
                  </tr>
                ) : (
                  records.map((rec, idx) => (
                    <tr key={rec.id || idx}>
                      <td className="py-1 px-2 fw-semibold">{rec.meter_no || rec.meterNo || '-'}</td>
                      <td className="py-1 px-2 fw-semibold" style={{ color: rec.status === 'FAILED' || rec.status === 'FAIL' ? '#dc2626' : '#15803d' }}>
                        {rec.status}
                      </td>
                      <td className="py-1 px-2">{rec.phaseErr1_0Ib_0_5L ?? rec.accuracy_error_pct ?? '-'}</td>
                      <td className="py-1 px-2">{rec.netralErr1_0Ib_0_5L ?? '-'}</td>
                      <td className="py-1 px-2">{rec.operator_id || '-'}</td>
                      <td className="py-1 px-2 text-muted">{rec.time || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'Log' && (
          <div className="border rounded-1 bg-white" style={{ borderColor: '#cbd5e1' }}>
            <div
              className="px-2 py-1 border-bottom d-flex justify-content-between align-items-center"
              style={{ backgroundColor: '#f1f5f9', fontSize: '11px', color: '#334155' }}
            >
              <span className="fw-semibold">Calibration Bench Execution Logs</span>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary py-0 px-2"
                style={{ fontSize: '10px' }}
                onClick={() => setLogs([])}
              >
                Clear Logs
              </button>
            </div>
            <div style={{ maxHeight: '420px', overflowY: 'auto' }}>
              <table className="table table-sm table-bordered mb-0" style={{ fontSize: '11px' }}>
                <thead style={{ backgroundColor: '#f8fafc', color: '#334155' }}>
                  <tr>
                    <th className="py-1 px-2" style={{ width: '95px' }}>Time</th>
                    <th className="py-1 px-2">Message</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={2} className="text-center text-muted py-3">
                        No logs recorded.
                      </td>
                    </tr>
                  ) : (
                    logs.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-1 px-2 text-muted">{entry.time}</td>
                        <td
                          className="py-1 px-2"
                          style={{
                            color:
                              entry.type === 'success'
                                ? '#15803d'
                                : entry.type === 'error'
                                  ? '#dc2626'
                                  : '#1e293b'
                          }}
                        >
                          {entry.text}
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

      {/* Bottom Status Footer */}
      <div
        className="card-footer py-1 px-2 d-flex flex-wrap justify-content-between align-items-center gap-2"
        style={{ backgroundColor: '#e2e8f0', fontSize: '11px', color: '#334155', borderTop: '1px solid #cbd5e1' }}
      >
        <div className="d-flex align-items-center gap-2">
          <span className="text-muted">{lastUpdated}</span>
          <div className="progress" style={{ width: '110px', height: '10px', backgroundColor: '#cbd5e1' }}>
            <div className="progress-bar bg-success" style={{ width: `${progress}%` }} />
          </div>
          <span className="text-muted fw-semibold">{progress}%</span>
        </div>
        <div className="d-flex align-items-center gap-2">
          {activeTab === 'Test' && (
            <div className="btn-group btn-group-sm" role="group" aria-label="Horizontal table scroll">
              <button
                type="button"
                className="btn btn-outline-secondary py-0 px-2"
                style={{ fontSize: '11px' }}
                onClick={() => scrollTableHorizontal(-350)}
                title="Scroll Left"
              >
                &#9664; Left
              </button>
              <button
                type="button"
                className="btn btn-outline-secondary py-0 px-2"
                style={{ fontSize: '11px' }}
                onClick={() => scrollTableHorizontal(350)}
                title="Scroll Right"
              >
                Right &#9654;
              </button>
            </div>
          )}
          <span className="text-muted">Stage 06 Multi-Channel Calibration &amp; Accuracy Bench (COM1 - COM50)</span>
        </div>
      </div>
    </div>
  );
}
