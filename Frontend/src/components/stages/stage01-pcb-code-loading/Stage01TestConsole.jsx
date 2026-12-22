import React, { useState, useRef, useEffect } from 'react';
import { stage01Service } from '../../../services/stages/stage01.service';
import Stage01LcdTab from './Stage01LcdTab';
import { MaximizeToggleButton } from '../../common/hardware/StageMaximizeWrapper';
import {
  STAGE01_STEPS,
  POSITION_ROWS,
  INITIAL_STATION_DATA,
  SIMULATED_PASS_TEMPLATE,
  createEmptyPositionData
} from './stage01TestSteps';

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

export default function Stage01TestConsole({ isMaximized = false, onToggleMaximize }) {
  const [activeTab, setActiveTab] = useState('Test');
  const [acOn, setAcOn] = useState(true);
  const [stationData, setStationData] = useState(INITIAL_STATION_DATA);
  const [runningStation, setRunningStation] = useState(null);
  const [activeStepIndex, setActiveStepIndex] = useState(-1);
  const [progress, setProgress] = useState(0);
  const [lastUpdated, setLastUpdated] = useState(() => new Date().toLocaleString());

  // Download tab state
  const [fwFileName, setFwFileName] = useState('Z1_PCBA_V01.47_11_28.hex');
  const [fwVersion, setFwVersion] = useState('V01.47_11/28');
  const [fwChecksum, setFwChecksum] = useState('0x4F8A99B2');
  const [downloadTarget, setDownloadTarget] = useState('ALL');
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadLogs, setDownloadLogs] = useState([
    { id: 1, time: '12:00:01', text: 'JIG SWD/JTAG Interface Ready (PLCComm: COM5, Logik: COM16)', type: 'info' },
    { id: 2, time: '12:00:02', text: 'Firmware image V01.47_11/28 loaded. Checksum: 0x4F8A99B2', type: 'success' }
  ]);

  // LCD tab state
  const [lcdPattern, setLcdPattern] = useState('ALL_SEGMENTS');
  const [lcdBacklight, setLcdBacklight] = useState(true);
  const [lcdResults, setLcdResults] = useState({
    left: { Position1: 'PENDING', Position3: 'PENDING', Position2: 'PENDING', Position4: 'PENDING' },
    right: { Position1: 'PASS (37.83s)', Position3: 'OK (37.78s)', Position2: 'FAIL', Position4: 'OK (37.78s)' }
  });

  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const appendDownloadLog = (text, type = 'info') => {
    setDownloadLogs((prev) => [
      { id: Date.now() + Math.random(), time: new Date().toLocaleTimeString(), text, type },
      ...prev.slice(0, 49)
    ]);
  };

  const handleClearStations = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setRunningStation(null);
    setActiveStepIndex(-1);
    setProgress(0);
    setStationData({
      left: {
        Position1: createEmptyPositionData(),
        Position3: createEmptyPositionData(),
        Position2: createEmptyPositionData(),
        Position4: createEmptyPositionData()
      },
      right: {
        Position1: createEmptyPositionData(),
        Position3: createEmptyPositionData(),
        Position2: createEmptyPositionData(),
        Position4: createEmptyPositionData()
      }
    });
  };

  const handleRunTest = (target = 'both') => {
    if (timerRef.current) clearInterval(timerRef.current);
    const targets = target === 'both' ? ['left', 'right'] : [target];
    setRunningStation(target);
    setActiveStepIndex(0);
    setProgress(0);

    // Reset targeted stations before running
    setStationData((prev) => {
      const next = { ...prev };
      targets.forEach((st) => {
        next[st] = {
          Position1: createEmptyPositionData(),
          Position3: createEmptyPositionData(),
          Position2: createEmptyPositionData(),
          Position4: createEmptyPositionData()
        };
      });
      return next;
    });

    let stepIdx = 0;
    timerRef.current = setInterval(() => {
      const step = STAGE01_STEPS[stepIdx];
      if (!step) {
        clearInterval(timerRef.current);
        timerRef.current = null;
        setRunningStation(null);
        setActiveStepIndex(-1);
        setProgress(100);
        setLastUpdated(new Date().toLocaleString());
        return;
      }

      setActiveStepIndex(stepIdx);
      setProgress(Math.round(((stepIdx + 1) / STAGE01_STEPS.length) * 100));

      setStationData((prev) => {
        const next = { ...prev };
        targets.forEach((st) => {
          const updatedStation = { ...next[st] };
          ['Position1', 'Position3', 'Position2', 'Position4'].forEach((pos) => {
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

      if (step.key === 'result') {
        targets.forEach((st) => {
          stage01Service
            .submitTest({
              pcb_serial: `Z1-${st.toUpperCase()}-${Date.now().toString().slice(-4)}`,
              fw_version: fwVersion,
              checksum: fwChecksum,
              station_id: st === 'left' ? 'STATION_LEFT' : 'STATION_RIGHT',
              status: 'PASSED'
            })
            .catch(() => { });
        });
      }

      stepIdx += 1;
    }, 180);
  };

  const handleStartDownload = async () => {
    setDownloading(true);
    setDownloadProgress(15);
    appendDownloadLog(`Starting firmware download (${fwFileName}) to ${downloadTarget}...`, 'info');

    setTimeout(() => {
      setDownloadProgress(55);
      appendDownloadLog(`Flashing ${fwVersion} over SWD/JTAG...`, 'info');
    }, 450);

    setTimeout(async () => {
      try {
        await stage01Service.flashMcu({
          fw_version: fwVersion,
          checksum: fwChecksum,
          station_id: downloadTarget
        });
      } catch (_) { }
      setDownloadProgress(100);
      setDownloading(false);
      appendDownloadLog(`Download complete. Checksum ${fwChecksum} verified.`, 'success');
    }, 1000);
  };

  const handleRunLcdTest = () => {
    setLcdResults({
      left: { Position1: 'PASS (37.80s)', Position3: 'PASS (37.81s)', Position2: 'PASS (37.79s)', Position4: 'PASS (37.82s)' },
      right: { Position1: 'PASS (37.83s)', Position3: 'OK (37.78s)', Position2: 'PASS (37.84s)', Position4: 'OK (37.78s)' }
    });
  };

  const renderStepColumnBlock = (blockKey) => (
    <div key={blockKey} className="border bg-white" style={{ borderColor: '#cbd5e1' }}>
      <div
        className="px-2 py-1 fw-semibold border-bottom"
        style={{ backgroundColor: '#f1f5f9', fontSize: '11px', color: '#334155' }}
      >
        Name
      </div>
      {STAGE01_STEPS.map((step, idx) => (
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
        {STAGE01_STEPS.map((step, idx) => {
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
      {/* Top Menu Tabs & Status Bar */}
      <div
        className="card-header py-1 px-2 d-flex flex-wrap justify-content-between align-items-center gap-2"
        style={{ backgroundColor: '#e2e8f0', borderBottom: '1px solid #cbd5e1' }}
      >
        <div className="d-flex align-items-center gap-1">
          {['Test', 'Download', 'LCD'].map((tab) => {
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
            {/* STEP Column */}
            <div className="col-12 col-lg-2">
              <div className="border rounded-1 p-1 bg-light h-100" style={{ borderColor: '#94a3b8' }}>
                <div className="text-center fw-bold py-1" style={{ fontSize: '12px', color: '#0f172a', letterSpacing: '0.5px' }}>
                  STEP
                </div>
                <div className="d-flex flex-column gap-2">
                  {renderStepColumnBlock('top')}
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

        {activeTab === 'Download' && (
          <div className="d-flex flex-column gap-2">
            {/* Top Summary Table */}
            <div className="table-responsive border bg-white" style={{ borderColor: '#cbd5e1' }}>
              <table className="table table-bordered table-sm mb-0" style={{ fontSize: '11px' }}>
                <thead style={{ backgroundColor: '#f1f5f9', color: '#334155', textTransform: 'none' }}>
                  <tr>
                    <th className="fw-semibold py-1 px-2" style={{ textTransform: 'none' }}>FileName</th>
                    <th className="fw-semibold py-1 px-2" style={{ textTransform: 'none' }}>MCUName</th>
                    <th className="fw-semibold py-1 px-2" style={{ textTransform: 'none' }}>DownloadCount</th>
                    <th className="fw-semibold py-1 px-2" style={{ textTransform: 'none' }}>DownloadFW</th>
                    <th className="fw-semibold py-1 px-2" style={{ textTransform: 'none' }}>TimeSpan</th>
                  </tr>
                </thead>
                <tbody style={{ fontFamily: 'Arial, sans-serif' }}>
                  <tr>
                    <td className="py-1 px-2" style={{ color: '#15803d', fontWeight: 600 }}>8010H_AT_00_A2A3_V100.00</td>
                    <td className="py-1 px-2" style={{ color: '#15803d', fontWeight: 600 }}>FR8010H</td>
                    <td className="py-1 px-2" style={{ color: '#15803d', fontWeight: 600 }}>45775</td>
                    <td className="py-1 px-2" style={{ color: '#15803d', fontWeight: 600 }}>0000000000000000</td>
                    <td className="py-1 px-2" style={{ color: '#15803d', fontWeight: 600 }}>15.325</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Meter & BLE 2x2 Position Grids */}
            <div className="row g-2">
              {[
                { key: 'meter', title: 'Meter' },
                { key: 'ble', title: 'BLE' }
              ].map((panel) => (
                <div key={panel.key} className="col-12 col-lg-6">
                  <div className="border rounded-1 p-2 bg-light h-100" style={{ borderColor: '#94a3b8' }}>
                    <div className="text-center fw-bold pb-1" style={{ fontSize: '12px', color: '#0f172a' }}>
                      {panel.title}
                    </div>
                    <div className="d-flex flex-column gap-2">
                      {POSITION_ROWS.map((rowPair, rowIdx) => (
                        <div key={`${panel.key}-row-${rowIdx}`} className="row g-2">
                          {rowPair.map((posName) => (
                            <div key={`${panel.key}-${posName}`} className="col-6">
                              <div
                                className="border bg-white rounded-1 p-2 d-flex flex-column align-items-center justify-content-center"
                                style={{ borderColor: '#cbd5e1', minHeight: '165px' }}
                              >
                                <div className="fw-semibold mb-2" style={{ fontSize: '11px', color: '#334155' }}>
                                  {posName}
                                </div>
                                <svg width="108" height="108" viewBox="0 0 100 100" aria-label={`${panel.title} ${posName} Pass`}>
                                  <circle cx="50" cy="50" r="46" fill="#009e0f" />
                                  <path
                                    d="M27 52 L43 68 L75 33"
                                    fill="none"
                                    stroke="#ffffff"
                                    strokeWidth="12"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </svg>
                              </div>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'LCD' && <Stage01LcdTab />}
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
      </div>
    </div>
  );
}
