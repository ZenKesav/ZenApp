import React from 'react';
import { POSITION_ROWS } from './stage02TestSteps';

const LED_CHANNELS = [
  { key: 'pwr', label: 'PWR', activeColor: '#16a34a' },
  { key: 'net', label: 'NET', activeColor: '#2563eb' },
  { key: 'txrx', label: 'TX/RX', activeColor: '#f59e0b' }
];

const getStatusBadge = (ledValue) => {
  if (!ledValue) {
    return { text: 'PENDING', bg: '#e2e8f0', color: '#475569', passed: false };
  }
  const lower = String(ledValue).toLowerCase();
  if (lower.startsWith('fail') || lower.startsWith('nopass')) {
    return { text: 'FAIL', bg: '#fee2e2', color: '#dc2626', passed: false };
  }
  return { text: 'PASS', bg: '#dcfce7', color: '#15803d', passed: true };
};

export default function Stage02LedTab({ stationData }) {
  const renderStationLedPanel = (stationKey, title) => (
    <div className="col-12 col-lg-6">
      <div className="border rounded-1 p-2 bg-light h-100" style={{ borderColor: '#94a3b8' }}>
        <div className="text-center fw-bold pb-1" style={{ fontSize: '12px', color: '#0f172a', letterSpacing: '0.5px' }}>
          {title}
        </div>
        <div className="d-flex flex-column gap-2">
          {POSITION_ROWS.map((rowPair, rowIdx) => (
            <div key={`${stationKey}-led-row-${rowIdx}`} className="row g-2">
              {rowPair.map((posName) => {
                const posData = stationData[stationKey]?.[posName] || {};
                const badge = getStatusBadge(posData.led);
                return (
                  <div key={`${stationKey}-${posName}`} className="col-6">
                    <div
                      className="border bg-white rounded-1 p-2 d-flex flex-column justify-content-between"
                      style={{ borderColor: '#cbd5e1', minHeight: '96px' }}
                    >
                      <div className="d-flex justify-content-between align-items-center border-bottom pb-1 mb-2">
                        <span className="fw-semibold" style={{ fontSize: '11px', color: '#334155' }}>
                          {posName}
                        </span>
                        <span
                          className="badge"
                          style={{
                            fontSize: '9px',
                            backgroundColor: badge.bg,
                            color: badge.color
                          }}
                        >
                          {badge.text}
                        </span>
                      </div>

                      <div className="d-flex justify-content-around align-items-center py-1">
                        {LED_CHANNELS.map((ch) => (
                          <div key={ch.key} className="d-flex flex-column align-items-center gap-1">
                            <span
                              style={{
                                width: '16px',
                                height: '16px',
                                borderRadius: '50%',
                                display: 'inline-block',
                                backgroundColor: badge.passed ? ch.activeColor : '#cbd5e1',
                                boxShadow: badge.passed ? `0 0 6px ${ch.activeColor}` : 'none',
                                border: '1px solid #94a3b8'
                              }}
                            />
                            <span style={{ fontSize: '10px', color: '#475569', fontWeight: 600 }}>{ch.label}</span>
                          </div>
                        ))}
                      </div>

                      <div className="text-center text-truncate mt-1" style={{ fontSize: '10px', color: '#64748b' }}>
                        {posData.led || 'Waiting for LED check'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="row g-2">
      {renderStationLedPanel('left', 'STATION LEFT')}
      {renderStationLedPanel('right', 'STATION RIGHT')}
    </div>
  );
}
