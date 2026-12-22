import React, { useState, useRef, useEffect } from 'react';
import { stage02Service } from '../../../services/stages/stage02.service';
import Stage02LedTab from './Stage02LedTab';
import { MaximizeToggleButton } from '../../common/hardware/StageMaximizeWrapper';
import {
  STAGE02_STEPS,
  POSITION_ROWS,
  POSITION_KEYS,
  INITIAL_STATION_DATA,
  SIMULATED_PASS_TEMPLATE,
  createEmptyStationPositions
} from './stage02TestSteps';

const getCellStyle = (value) => {
  if (!value) return { color: '#334155' };
  const lower = String(value).toLowerCase();
  if (lower.startsWith('fail') || lower.startsWith('nopass')) {
    return { color: '#dc2626', fontWeight: 600 };
  }
  if (lower.startsWith('skip')) {
    return { color: '#64748b' };
  }
  if (lower.startsWith('pass(') || lower === 'pass') {
    return { color: '#15803d', fontWeight: 700 };
  }
  return { color: '#15803d', fontWeight: 600 };
};

export default function Stage02TestConsole({ isMaximized = false, onToggleMaximize }) {
  const [activeTab, setActiveTab] = useState('Test');
  const [stationData, setStationData] = useState(INITIAL_STATION_DATA);
  const [runningStation, setRunningStation] = useState(null);
  const [activeStepIndex, setActiveStepIndex] = useState(-1);
  const [progress, setProgress] = useState(0);
  const [lastUpdated, setLastUpdated] = useState(() => new Date().toLocaleString());
  const [logs, setLogs] = useState([
    { id: 1, time: new Date().toLocaleTimeString(), station: 'SYSTEM', text: 'FTS Z1_G3 Modem DownloadFW & Testing SW Ready (EigenComm)', type: 'info' }
  ]);

  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const appendLog = (station, text, type = 'info') => {
    setLogs((prev) => [
      { id: Date.now() + Math.random(), time: new Date().toLocaleTimeString(), station, text, type },
      ...prev.slice(0, 99)
    ]);
  };

  const handleClearStations = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    setRunningStation(null);
    setActiveStepIndex(-1);
    setProgress(0);
    setStationData({
      left: createEmptyStationPositions(),
      right: createEmptyStationPositions()
    });
    appendLog('SYSTEM', 'Cleared all station test grids.', 'info');
  };

  const handleRunTest = (target = 'both') => {
    if (timerRef.current) clearInterval(timerRef.current);
    const targets = target === 'both' ? ['left', 'right'] : [target];
    setRunningStation(target);
    setActiveStepIndex(0);
    setProgress(0);

    setStationData((prev) => {
      const next = { ...prev };
      targets.forEach((st) => {
        next[st] = createEmptyStationPositions();
      });
      return next;
    });

    appendLog(
      target === 'both' ? 'ALL' : `STATION_${target.toUpperCase()}`,
      `Started Z1_G3 Modem test sequence (${targets.map((s) => s.toUpperCase()).join(' & ')}).`,
      'info'
    );

    let stepIdx = 0;
    timerRef.current = setInterval(() => {
      const step = STAGE02_STEPS[stepIdx];
      if (!step) {
        clearInterval(timerRef.current);
        timerRef.current = null;
        setRunningStation(null);
        setActiveStepIndex(-1);
        setProgress(100);
        setLastUpdated(new Date().toLocaleString());
        appendLog('SYSTEM', 'Test sequence completed.', 'success');
        return;
      }

      setActiveStepIndex(stepIdx);
      setProgress(Math.round(((stepIdx + 1) / STAGE02_STEPS.length) * 100));

      setStationData((prev) => {
        const next = { ...prev };
        targets.forEach((st) => {
          const updatedStation = { ...next[st] };
          POSITION_KEYS.forEach((pos) => {
            const generator = SIMULATED_PASS_TEMPLATE[step.key];
            updatedStation[pos] = {
              ...updatedStation[pos],
              [step.key]: generator ? generator() : 'success'
            };
          });
          next[st] = updatedStation;
        });
        return next;
      });

      appendLog(
        target === 'both' ? 'ALL' : `STATION_${target.toUpperCase()}`,
        `Step ${step.label} completed.`,
        step.key === 'result' ? 'success' : 'info'
      );

      if (step.key === 'result') {
        targets.forEach((st) => {
          stage02Service
            .submitTest({
              nic_serial: `Z1G3-${st.toUpperCase()}-${Date.now().toString().slice(-4)}`,
              station_id: st === 'left' ? 'STATION_LEFT' : 'STATION_RIGHT',
              status: 'PASSED'
            })
            .catch(() => { });
        });
      }

      stepIdx += 1;
    }, 180);
  };

  const renderStepColumnBlock = (blockKey) => (
    <div key={blockKey} className="border bg-white" style={{ borderColor: '#cbd5e1' }}>
      <div
        className="px-2 py-1 fw-semibold border-bottom"
        style={{ backgroundColor: '#f1f5f9', fontSize: '11px', color: '#334155' }}
      >
        Name
      </div>
      {STAGE02_STEPS.map((step, idx) => (
        <div
          key={`${blockKey}-${step.key}`}
          className="px-2 border-bottom text-truncate"
          style={{
            height: '22px',
            lineHeight: '22px',
            fontSize: '11px',
            backgroundColor: activeStepIndex === idx ? '#e0f2fe' : '#f8fafc',
            color: '#1e293b',
            borderColor: '#e2e8f0'
          }}
          title={step.label}
        >
          {step.label}
        </div>
      ))}
    </div>
  );

  const renderPositionTable = (stationKey, positionName) => {
    const posData = stationData[stationKey]?.[positionName] || {};
    return (
      <div key={`${stationKey}-${positionName}`} className="border bg-white h-100" style={{ borderColor: '#cbd5e1' }}>
        <div
          className="px-2 py-1 fw-semibold border-bottom"
          style={{ backgroundColor: '#f1f5f9', fontSize: '11px', color: '#334155' }}
        >
          {positionName}
        </div>
        {STAGE02_STEPS.map((step, idx) => {
          const val = posData[step.key] || '';
          return (
            <div
              key={`${stationKey}-${positionName}-${step.key}`}
              className="px-2 border-bottom text-truncate"
              style={{
                height: '22px',
                lineHeight: '22px',
                fontSize: '11px',
                fontFamily: 'Arial, sans-serif',
                backgroundColor: activeStepIndex === idx ? '#f0f9ff' : '#ffffff',
                borderColor: '#e2e8f0',
                ...getCellStyle(val)
              }}
              title={val}
            >
              {val}
            </div>
          );
        })}
      </div>
    );
  };

  const renderStationPanel = (stationKey, title) => (
    <div className="border rounded-1 p-1 bg-light h-100" style={{ borderColor: '#94a3b8' }}>
      <div className="text-center fw-bold py-1" style={{ fontSize: '12px', color: '#0f172a', letterSpacing: '0.5px' }}>
        {title}
      </div>
      <div className="d-flex flex-column gap-2">
        {POSITION_ROWS.map((rowPair, rowIdx) => (
          <div key={`${stationKey}-row-${rowIdx}`} className="row g-1">
            {rowPair.map((posName) => (
              <div key={posName} className="col-6">
                {renderPositionTable(stationKey, posName)}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="card shadow-sm border mt-3" style={{ borderColor: '#cbd5e1', backgroundColor: '#f8fafc' }}>
      {/* Top Menu Tabs & Action Bar */}
      <div
        className="card-header py-1 px-2 d-flex flex-wrap justify-content-between align-items-center gap-2"
        style={{ backgroundColor: '#e2e8f0', borderBottom: '1px solid #cbd5e1' }}
      >
        <div className="d-flex align-items-center gap-1">
          {['Test', 'LED', 'Log'].map((tab) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`btn btn-sm px-3 py-1 fw-semibold ${isActive ? 'shadow-sm text-white' : 'btn-outline-secondary border-0 text-dark'
                  }`}
                style={{
                  fontSize: '12px',
                  ...(isActive
                    ? { backgroundColor: '#f26522', borderColor: '#f26522', color: '#ffffff' }
                    : {})
                }}
              >
                {tab}
              </button>
            );
          })}
        </div>

        <div className="d-flex align-items-center gap-1">
          {onToggleMaximize && (
            <MaximizeToggleButton isMaximized={isMaximized} onToggle={onToggleMaximize} />
          )}
          <button
            type="button"
            className="btn btn-sm btn-outline-primary py-0 px-2"
            style={{ fontSize: '11px' }}
            disabled={Boolean(runningStation)}
            onClick={() => handleRunTest('left')}
          >
            Run Left
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline-primary py-0 px-2"
            style={{ fontSize: '11px' }}
            disabled={Boolean(runningStation)}
            onClick={() => handleRunTest('right')}
          >
            Run Right
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary py-0 px-2"
            style={{ fontSize: '11px' }}
            onClick={handleClearStations}
          >
            Clear
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="card-body p-2">
        {activeTab === 'Test' && (
          <div className="row g-2 align-items-stretch">
            {/* STEP Column (3 stacked blocks for 3 position rows) */}
            <div className="col-12 col-lg-2">
              <div className="border rounded-1 p-1 bg-light h-100" style={{ borderColor: '#94a3b8' }}>
                <div className="text-center fw-bold py-1" style={{ fontSize: '12px', color: '#0f172a', letterSpacing: '0.5px' }}>
                  STEP
                </div>
                <div className="d-flex flex-column gap-2">
                  {renderStepColumnBlock('top')}
                  {renderStepColumnBlock('middle')}
                  {renderStepColumnBlock('bottom')}
                </div>
              </div>
            </div>

            {/* STATION LEFT */}
            <div className="col-12 col-lg-5">
              {renderStationPanel('left', 'STATION LEFT')}
            </div>

            {/* STATION RIGHT */}
            <div className="col-12 col-lg-5">
              {renderStationPanel('right', 'STATION RIGHT')}
            </div>
          </div>
        )}

        {activeTab === 'LED' && <Stage02LedTab stationData={stationData} />}

        {activeTab === 'Log' && (
          <div className="border rounded-1 bg-white" style={{ borderColor: '#cbd5e1' }}>
            <div
              className="px-2 py-1 border-bottom d-flex justify-content-between align-items-center"
              style={{ backgroundColor: '#f1f5f9', fontSize: '11px', color: '#334155' }}
            >
              <span className="fw-semibold">Execution & Modem Communication Logs</span>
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
                    <th className="py-1 px-2" style={{ width: '130px' }}>Station</th>
                    <th className="py-1 px-2">Message</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="text-center text-muted py-3">
                        No logs recorded.
                      </td>
                    </tr>
                  ) : (
                    logs.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-1 px-2 text-muted">{entry.time}</td>
                        <td className="py-1 px-2 fw-semibold">{entry.station}</td>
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
          <div className="progress" style={{ width: '90px', height: '10px', backgroundColor: '#cbd5e1' }}>
            <div className="progress-bar bg-success" style={{ width: `${progress}%` }} />
          </div>
        </div>
        <span className="text-muted">FTS Z1_G3 Modem DownloadFW & Testing SW (EigenComm)</span>
      </div>
    </div>
  );
}
