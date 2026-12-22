import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '../../../app/store';
import { stageManagementService } from '../../../services/apiServices';
import { stage08Service } from '../../../services/stages/stage08.service';
import { showErrorAlert, showConfirmAlert } from '../../../utils/swal';
import { shouldHideStageProductionMetrics } from '../../../utils/permissionUtils';
import Modal from '../../../components/common/Modal/Modal';
import webSerialService from '../../../services/common/webSerialService';
import hardwarePortLockService, { extractPortIdentifier } from '../../../services/common/hardwarePortLockService';
import unifiedHardwarePortManager from '../../../services/common/unifiedHardwarePortManager';
import HardwarePortModal from '../../../components/common/hardware/HardwarePortModal';
import {
  useStageMaximize,
  StageMaximizeContainer,
  MaximizeToggleButton
} from '../../../components/common/hardware/StageMaximizeWrapper';
import { STAGE_08_FIELDS, METER_READER_FIELDS } from './stage08.constants';

const isDummyPortName = (name) => {
  if (!name || typeof name !== 'string') return true;
  const n = name.trim().toLowerCase();
  return (
    n === '' ||
    n === 'usb port' ||
    n === 'optical port' ||
    n === 'laser port' ||
    n === 'com port' ||
    n === 'serial port' ||
    n === 'none' ||
    /^usb\s*port(\s*\(\d+\))?$/i.test(n) ||
    /^laser\s*port(\s*\(\d+\))?$/i.test(n) ||
    /^optical\s*port(\s*\(\d+\))?$/i.test(n)
  );
};

const extractPortKey = (val) => {
  if (!val) return '';
  const match = String(val).match(/COM\d+/i);
  return match ? match[0].toUpperCase() : String(val).trim().toUpperCase();
};

const BAUD_RATE_OPTIONS = [
  '110', '300', '600', '1200', '2400', '4800', '9600', '14400', '19200',
  '28800', '38400', '56000', '57600', '115200', '230400', 'Custom Rate', 'None'
];

const DATA_BITS_OPTIONS = ['5', '6', '7', '8', 'Custom'];
const PARITY_OPTIONS = ['None', 'Even', 'Odd', 'Mark', 'Space', 'Custom'];
const STOP_BITS_OPTIONS = ['1', '1.5', '2', 'Custom'];
const PARITY_ERROR_CHAR_OPTIONS = [
  '(ignore)',
  "35 ('#')",
  "42 ('*')",
  "63 ('?')",
  "248 ('ø')",
  'Custom'
];

const DEFAULT_SERIAL_CONFIG = {
  baudRate: '9600',
  customBaudRate: '',
  dataBits: '8',
  customDataBits: '',
  parity: 'None',
  customParity: '',
  stopBits: '1',
  customStopBits: '',
  parityErrorChar: '(ignore)',
  customParityErrorChar: '',
  comPortLabel: ''
};

const getEffectiveSerialConfig = (cfg) => {
  const baud = cfg.baudRate === 'Custom Rate' ? Number(cfg.customBaudRate) || 9600 : Number(cfg.baudRate) || 9600;
  const data = cfg.dataBits === 'Custom' ? Number(cfg.customDataBits) || 8 : Number(cfg.dataBits) || 8;
  const parityVal = (cfg.parity === 'Custom' ? cfg.customParity : cfg.parity || 'none').toLowerCase();
  const stop = cfg.stopBits === 'Custom' ? Number(cfg.customStopBits) || 1 : Number(cfg.stopBits) || 1;
  const errChar = cfg.parityErrorChar === 'Custom' ? cfg.customParityErrorChar : cfg.parityErrorChar || '(ignore)';
  return {
    baudRate: baud,
    dataBits: data,
    parity: parityVal,
    stopBits: stop,
    parityErrorChar: errChar
  };
};

const formatSerialSummary = (cfg) => {
  const eff = getEffectiveSerialConfig(cfg);
  const pChar = (eff.parity || 'n').charAt(0).toUpperCase();
  return `${eff.baudRate}-${eff.dataBits}-${pChar}-${eff.stopBits}`;
};

function ComPortSettingsPanel({ title, config, onChange, onClose, commChannelContent, showHeader = false }) {
  return (
    <div className="p-1">
      {showHeader && (
        <div className="d-flex align-items-center justify-content-between mb-2.5 pb-1.5 border-bottom border-secondary-subtle">
          <span className="fw-semibold text-secondary small text-uppercase" style={{ fontSize: '11px', letterSpacing: '0.5px' }}>
            <i className="ti ti-adjustments me-1 text-danger"></i> {title || 'COM Port Settings'}
          </span>
          {onClose && (
            <button
              type="button"
              className="btn btn-xs btn-link text-muted p-0 text-decoration-none"
              onClick={onClose}
              title="Close Settings"
              style={{ fontSize: '14px', lineHeight: 1 }}
            >
              <i className="ti ti-x"></i>
            </button>
          )}
        </div>
      )}

      {/* 1. Send/Receive on Comm. Channel (COM Port Selection & Connect/Disconnect Button) */}
      {commChannelContent && (
        <div className="mb-1 pb-2.5">
          <label className="form-label fw-semibold text-dark d-block" style={{ fontSize: '11.5px' }}>
            Send/Receive on Comm. Channel
          </label>
          {commChannelContent}
        </div>
      )}

      {/* 2. COM Port Settings */}
      <div className="fw-semibold text-dark" style={{ fontSize: '11.5px' }}>
        COM Port Settings
      </div>
      <div className="row g-2">
        {/* Left Column: Baud Rate, Parity, Parity Error Char. */}
        <div className="col-12 col-sm-6">
          <div className="mb-2">
            <label className="form-label fw-medium text-dark mb-1" style={{ fontSize: '11px' }}>
              Baud Rate
            </label>
            <select
              className="form-select form-select-sm bg-white border-secondary-subtle"
              style={{ fontSize: '11.5px', height: '30px' }}
              value={config.baudRate}
              onChange={(e) => onChange('baudRate', e.target.value)}
            >
              {BAUD_RATE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            {config.baudRate === 'Custom Rate' && (
              <input
                type="number"
                className="form-control form-control-sm mt-1 bg-white border-secondary-subtle"
                style={{ fontSize: '11px', height: '28px' }}
                placeholder="Enter custom rate (e.g. 128000)"
                value={config.customBaudRate || ''}
                onChange={(e) => onChange('customBaudRate', e.target.value)}
              />
            )}
          </div>

          <div className="mb-2">
            <label className="form-label fw-medium text-dark mb-1" style={{ fontSize: '11px' }}>
              Parity
            </label>
            <select
              className="form-select form-select-sm bg-white border-secondary-subtle"
              style={{ fontSize: '11.5px', height: '30px' }}
              value={config.parity}
              onChange={(e) => onChange('parity', e.target.value)}
            >
              {PARITY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            {config.parity === 'Custom' && (
              <input
                type="text"
                className="form-control form-control-sm mt-1 bg-white border-secondary-subtle"
                style={{ fontSize: '11px', height: '28px' }}
                placeholder="Enter custom parity"
                value={config.customParity || ''}
                onChange={(e) => onChange('customParity', e.target.value)}
              />
            )}
          </div>

          <div className="mb-1">
            <label className="form-label fw-medium text-dark mb-1" style={{ fontSize: '11px' }}>
              Parity Error Char.
            </label>
            <select
              className="form-select form-select-sm bg-white border-secondary-subtle"
              style={{ fontSize: '11.5px', height: '30px' }}
              value={config.parityErrorChar}
              onChange={(e) => onChange('parityErrorChar', e.target.value)}
            >
              {PARITY_ERROR_CHAR_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            {config.parityErrorChar === 'Custom' && (
              <input
                type="text"
                className="form-control form-control-sm mt-1 bg-white border-secondary-subtle"
                style={{ fontSize: '11px', height: '28px' }}
                placeholder="Enter custom error char/code"
                value={config.customParityErrorChar || ''}
                onChange={(e) => onChange('customParityErrorChar', e.target.value)}
              />
            )}
          </div>
        </div>

        {/* Right Column: Data Bits, Stop Bits */}
        <div className="col-12 col-sm-6">
          <div className="mb-2">
            <label className="form-label fw-medium text-dark mb-1" style={{ fontSize: '11px' }}>
              Data Bits
            </label>
            <select
              className="form-select form-select-sm bg-white border-secondary-subtle"
              style={{ fontSize: '11.5px', height: '30px' }}
              value={config.dataBits}
              onChange={(e) => onChange('dataBits', e.target.value)}
            >
              {DATA_BITS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            {config.dataBits === 'Custom' && (
              <input
                type="number"
                className="form-control form-control-sm mt-1 bg-white border-secondary-subtle"
                style={{ fontSize: '11px', height: '28px' }}
                placeholder="Enter custom data bits"
                value={config.customDataBits || ''}
                onChange={(e) => onChange('customDataBits', e.target.value)}
              />
            )}
          </div>

          <div className="mb-2">
            <label className="form-label fw-medium text-dark mb-1" style={{ fontSize: '11px' }}>
              Stop Bits
            </label>
            <select
              className="form-select form-select-sm bg-white border-secondary-subtle"
              style={{ fontSize: '11.5px', height: '30px' }}
              value={config.stopBits}
              onChange={(e) => onChange('stopBits', e.target.value)}
            >
              {STOP_BITS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            {config.stopBits === 'Custom' && (
              <input
                type="text"
                className="form-control form-control-sm mt-1 bg-white border-secondary-subtle"
                style={{ fontSize: '11px', height: '28px' }}
                placeholder="Enter custom stop bits"
                value={config.customStopBits || ''}
                onChange={(e) => onChange('customStopBits', e.target.value)}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Stage08Page() {
  const auth = useAuth?.() || {};
  const { isMaximized, toggleMaximize } = useStageMaximize(8);
  const currentUser = auth.user;
  const hideProductionMetrics = shouldHideStageProductionMetrics(currentUser);
  const currentOperatorId = currentUser?.employee_id || currentUser?.id || 'OPERATOR-08';

  const [activeWorkForm, setActiveWorkForm] = useState(null);
  const [loadingForm, setLoadingForm] = useState(true);
  const [completedCount, setCompletedCount] = useState(0);

  // Meter identifier & dynamic seal input values
  const [meterSerial, setMeterSerial] = useState('');
  const [fieldValues, setFieldValues] = useState({});
  const [duplicateFields, setDuplicateFields] = useState({});
  const [duplicateReasons, setDuplicateReasons] = useState({});
  const [meterReaderData, setMeterReaderData] = useState({
    uid: '',
    status: '',
    meterSn: '',
    imei: '',
    nicSn: '',
    db: '',
    result: ''
  });
  const [meterReadStatus, setMeterReadStatus] = useState(null); // null | 'success' | 'failed'
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Verified records history
  const [records, setRecords] = useState([]);
  const [loadingRecords, setLoadingRecords] = useState(false);

  const inputRefs = useRef({});
  const meterReaderRefs = useRef({});
  const autoReadTriggeredRef = useRef(false);
  const handleReadMeterOpticalRef = useRef();

  // ==========================================
  // Optical Port State & Serial Configuration
  // ==========================================
  const [opticalStatus, setOpticalStatus] = useState(() => {
    let wasConnected = false;
    let manualDisconnect = false;
    let lastPort = null;
    let lastSource = 'server';
    try {
      wasConnected = localStorage.getItem('zenmeter_optical_was_connected') === 'true';
      manualDisconnect = localStorage.getItem('zenmeter_optical_manual_disconnect') === 'true';
      lastPort = localStorage.getItem('zenmeter_optical_last_port');
      lastSource = localStorage.getItem('zenmeter_optical_source') || 'server';
      if (lastPort && isDummyPortName(lastPort)) lastPort = null;
    } catch (_) { }
    const shouldAutoConnect = wasConnected && !manualDisconnect;
    return {
      connected: false,
      port: lastPort || null,
      baudRate: 9600,
      ports: [],
      friendlyName: lastPort || null,
      source: lastSource,
      tunnelId: null,
      checking: shouldAutoConnect
    };
  });
  const [availableOpticalPorts, setAvailableOpticalPorts] = useState([]);
  const [selectedOpticalPort, setSelectedOpticalPort] = useState(() => {
    try {
      const p = localStorage.getItem('zenmeter_optical_last_port') || '';
      return !isDummyPortName(p) ? p : '';
    } catch (_) {
      return '';
    }
  });
  const [pairedPorts, setPairedPorts] = useState([]);
  const [selectedPortId, setSelectedPortId] = useState(() => {
    try {
      const p = localStorage.getItem('zenmeter_optical_last_port') || '';
      const src = localStorage.getItem('zenmeter_optical_source') || 'server';
      if (p && !isDummyPortName(p)) {
        return src === 'server' ? `server_${p}` : '';
      }
    } catch (_) { }
    return '';
  });
  const [showUsbSettings, setShowUsbSettings] = useState(false);
  const [isReadingOptical, setIsReadingOptical] = useState(false);
  const [isServerMachine, setIsServerMachine] = useState(true);

  const manualDisconnectedRef = useRef(
    (() => {
      try {
        return localStorage.getItem('zenmeter_optical_manual_disconnect') === 'true';
      } catch (_) {
        return false;
      }
    })()
  );
  const opticalStatusRef = useRef(opticalStatus);
  opticalStatusRef.current = opticalStatus;
  const selectedOpticalPortRef = useRef(selectedOpticalPort);
  selectedOpticalPortRef.current = selectedOpticalPort;

  const [usbSerialConfig, setUsbSerialConfig] = useState(() => {
    try {
      const saved = localStorage.getItem('zenmeter_optical_serial_config');
      if (saved) return { ...DEFAULT_SERIAL_CONFIG, ...JSON.parse(saved) };
    } catch (_) { }
    return DEFAULT_SERIAL_CONFIG;
  });

  const updateUsbConfig = (key, value) => {
    setUsbSerialConfig(prev => {
      const updated = { ...prev, [key]: value };
      try { localStorage.setItem('zenmeter_optical_serial_config', JSON.stringify(updated)); } catch (_) { }
      return updated;
    });
  };

  const [activePortLocks, setActivePortLocks] = useState(() => hardwarePortLockService.getStoredLocks());

  useEffect(() => {
    setActivePortLocks(hardwarePortLockService.getStoredLocks());
    return hardwarePortLockService.subscribe((locks) => {
      setActivePortLocks({ ...locks });
    });
  }, []);

  // Unified options for Optical Port using local Device Manager ports
  const [opticalPortOptions, setOpticalPortOptions] = useState([]);

  const refreshHardwarePortOptions = async () => {
    try {
      const list = await unifiedHardwarePortManager.getAvailablePorts('optical', 8, null, opticalStatus.connected ? opticalStatus.port : null);
      setOpticalPortOptions(list);
    } catch (_) { }
  };

  useEffect(() => {
    refreshHardwarePortOptions();
    const unsub = unifiedHardwarePortManager.setupHardwareListeners(() => {
      refreshHardwarePortOptions();
    });
    return () => unsub();
  }, [opticalStatus.connected, opticalStatus.port, activePortLocks]);

  // Keep selectedPortId in sync with available options
  useEffect(() => {
    if (opticalStatus.connected) return;
    const valid = opticalPortOptions.filter(o => !o.isTaken);
    const currentMatches = valid.some(o => o.value === selectedOpticalPort);
    if (!currentMatches && valid.length > 0) {
      setSelectedOpticalPort(valid[0].value);
      setSelectedPortId(valid[0].value);
    } else if (valid.length === 0) {
      setSelectedOpticalPort('');
      setSelectedPortId('');
    }
  }, [opticalPortOptions, selectedPortId, opticalStatus.connected, selectedOpticalPort]);

  // Check Optical Port connection status and scan available hardware ports
  const checkOpticalCable = async (isExplicitCheck = false) => {
    if (manualDisconnectedRef.current) {
      setOpticalStatus(prev => ({ ...prev, connected: false, checking: false }));
      return;
    }

    if (isExplicitCheck) {
      setOpticalStatus(prev => ({ ...prev, checking: true }));
    }
    try {
      const devId = webSerialService.deviceId;
      const res = await stage08Service.getOpticalStatus({
        deviceId: devId,
        tunnelId: opticalStatusRef.current?.tunnelId || ''
      });

      const isServer = res?.isServerMachine ?? isServerMachine;
      if (res?.isServerMachine !== undefined) {
        setIsServerMachine(res.isServerMachine);
      }

      if (isServer) {
        const detectedPorts = (res && Array.isArray(res.ports))
          ? res.ports.filter(p => !isDummyPortName(p.friendlyName || p.path))
          : [];
        setAvailableOpticalPorts(detectedPorts);

        const isBackendConnected = Boolean(res && res.connected && res.port);
        const activePort = isBackendConnected ? res.port : (opticalStatusRef.current?.port || selectedOpticalPortRef.current);
        const stillConnected = isBackendConnected || Boolean(opticalStatusRef.current?.connected && detectedPorts.some(p => p.path === activePort));

        const eff = getEffectiveSerialConfig(usbSerialConfig);
        const summary = formatSerialSummary(usbSerialConfig);

        setOpticalStatus(prev => ({
          ...prev,
          connected: stillConnected,
          port: stillConnected ? activePort : prev.port,
          friendlyName: stillConnected
            ? (res?.friendlyName || `${activePort} (${summary})`)
            : prev.friendlyName,
          source: 'server',
          ports: detectedPorts,
          checking: false
        }));

        if (stillConnected && activePort) {
          setSelectedOpticalPort(activePort);
          setSelectedPortId(`server_${activePort}`);
          try {
            localStorage.setItem('zenmeter_optical_was_connected', 'true');
            localStorage.setItem('zenmeter_optical_last_port', activePort);
            localStorage.setItem('zenmeter_optical_source', 'server');
            localStorage.setItem('zenmeter_optical_manual_disconnect', 'false');
          } catch (_) { }
        } else if (detectedPorts.length > 0 && (!selectedOpticalPort || isDummyPortName(selectedOpticalPort))) {
          let savedPort = null;
          try {
            savedPort = localStorage.getItem('zenmeter_optical_last_port');
          } catch (_) { }
          const matched = savedPort && !isDummyPortName(savedPort) && detectedPorts.find(p => p.path && p.path.toLowerCase() === savedPort.toLowerCase());
          const chosen = (matched || detectedPorts[0]).path;
          setSelectedOpticalPort(chosen);
          setSelectedPortId(`server_${chosen}`);
        }

        if (isExplicitCheck && detectedPorts.length === 0) {
          showErrorAlert('USB Port Not Detected', 'No COM port detected on Server PC. Please connect the USB Cable.');
        }
      } else {
        setAvailableOpticalPorts([]);
        const localPaired = await refreshPairedPorts();
        setOpticalStatus(prev => ({
          ...prev,
          checking: false,
          ports: localPaired
        }));

        if (localPaired.length > 0 && (!selectedPortId || selectedPortId.startsWith('server_'))) {
          setSelectedPortId('paired_0');
          setSelectedOpticalPort(localPaired[0].friendlyName);
        } else if (localPaired.length === 0 && (!selectedPortId || selectedPortId.startsWith('server_'))) {
          setSelectedPortId('');
          setSelectedOpticalPort('');
        }
      }
    } catch (err) {
      console.warn('Error checking USB Port:', err);
      setOpticalStatus(prev => ({ ...prev, connected: false, checking: false, source: null, tunnelId: null }));
      if (isExplicitCheck) {
        showErrorAlert('USB Port Not Detected', 'Unable to detect USB Port: ' + (err.message || 'Check connection'));
      }
    }
  };

  const refreshPairedPorts = async (overrideLabel = null) => {
    if (webSerialService.hasNativeSerial()) {
      try {
        const label = overrideLabel !== null ? overrideLabel : (usbSerialConfig?.comPortLabel || '');
        const list = await webSerialService.getPairedPorts(label);
        const filtered = (list || []).filter(p => !isDummyPortName(p.friendlyName));
        setPairedPorts(filtered);
        return filtered;
      } catch (e) {
        return [];
      }
    }
    return [];
  };

  // Connect to local server COM port
  const handleConnectServerPort = async (portPath, isSilent = false) => {
    manualDisconnectedRef.current = false;
    setOpticalStatus(prev => ({ ...prev, checking: true }));

    try {
      const eff = getEffectiveSerialConfig(usbSerialConfig);
      const res = await stage08Service.connectOpticalPort({
        port: portPath,
        baudRate: eff.baudRate,
        dataBits: eff.dataBits,
        parity: eff.parity,
        stopBits: eff.stopBits,
        parityErrorChar: eff.parityErrorChar
      });
      if (res && res.success && res.connected) {
        try {
          localStorage.setItem('zenmeter_optical_was_connected', 'true');
          localStorage.setItem('zenmeter_optical_last_port', res.port || portPath);
          localStorage.setItem('zenmeter_optical_source', 'server');
          localStorage.setItem('zenmeter_optical_manual_disconnect', 'false');
        } catch (_) { }

        const summary = formatSerialSummary(usbSerialConfig);
        const detected = (availableOpticalPorts && availableOpticalPorts.length > 0)
          ? availableOpticalPorts
          : ((res && Array.isArray(res.ports)) ? res.ports.filter(p => !isDummyPortName(p.friendlyName || p.path)) : []);
        if (detected.length > 0 && availableOpticalPorts.length === 0) {
          setAvailableOpticalPorts(detected);
        }

        setOpticalStatus({
          connected: true,
          port: res.port || portPath,
          baudRate: eff.baudRate,
          ports: detected,
          friendlyName: `${res.friendlyName || res.port || portPath} (${summary})`,
          source: 'server',
          tunnelId: null,
          checking: false
        });
        setSelectedOpticalPort(res.port || portPath);
        setSelectedPortId(`server_${res.port || portPath}`);
        setShowUsbSettings(false);
        return true;
      } else {
        setOpticalStatus(prev => ({ ...prev, connected: false, checking: false }));
        const errMsg = res?.message || 'Optical Port Not Detected. Please check physical cable connection.';
        if (!isSilent) {
          showErrorAlert('Optical Port Not Detected', errMsg);
        }
        return false;
      }
    } catch (err) {
      setOpticalStatus(prev => ({ ...prev, connected: false, checking: false }));
      if (!isSilent) {
        showErrorAlert('Optical Port Connection Error', err.message || 'Error connecting to Optical Port.');
      }
      return false;
    }
  };

  // Connect Optical Port: WebSerial or local server COM port
  const handleConnectCable = async (targetPortInstance = null, forceNewChooser = false, isSilent = false) => {
    manualDisconnectedRef.current = false;
    setOpticalStatus(prev => ({ ...prev, checking: true }));

    if (webSerialService.hasNativeSerial()) {
      try {
        const eff = {
          ...getEffectiveSerialConfig(usbSerialConfig),
          stageId: 8,
          stageName: 'Stage 8',
          portType: 'Optical Port',
          comPortLabel: selectedOpticalPort || usbSerialConfig?.comPortLabel || ''
        };
        let res = null;
        if (forceNewChooser) {
          res = await webSerialService.requestPortAndConnect(currentOperatorId, eff);
        } else if (targetPortInstance) {
          res = await webSerialService.connectPort(targetPortInstance, currentOperatorId, eff);
        } else {
          const list = await webSerialService.getPairedPorts();
          const freePort = list.find(p => !p.port.readable || webSerialService.port === p.port);
          if (freePort) {
            res = await webSerialService.connectPort(freePort.port, currentOperatorId, eff);
          } else {
            if (isSilent) {
              setOpticalStatus(prev => ({ ...prev, checking: false }));
              return false;
            }
            res = await webSerialService.requestPortAndConnect(currentOperatorId, eff);
          }
        }

        if (res && res.success) {
          try {
            localStorage.setItem('zenmeter_optical_was_connected', 'true');
            localStorage.setItem('zenmeter_optical_last_port', res.portName);
            localStorage.setItem('zenmeter_optical_source', 'client_webserial');
            localStorage.setItem('zenmeter_optical_manual_disconnect', 'false');
          } catch (_) { }

          const summary = formatSerialSummary(usbSerialConfig);
          const refreshed = await refreshPairedPorts();
          const newIdx = (refreshed || []).findIndex(p => p.port === webSerialService.port);
          setSelectedPortId(newIdx >= 0 ? `paired_${newIdx}` : 'paired_0');
          setSelectedOpticalPort(res.portName);

          setOpticalStatus({
            connected: true,
            port: res.portName,
            friendlyName: `${res.portName} (${summary})`,
            baudRate: eff.baudRate,
            ports: availableOpticalPorts.length > 0 ? availableOpticalPorts : [{ path: res.tunnelId, friendlyName: `${res.portName}` }],
            source: 'client_webserial',
            tunnelId: res.tunnelId,
            deviceId: webSerialService.deviceId,
            checking: false
          });
          setShowUsbSettings(false);
          return true;
        }
      } catch (err) {
        setOpticalStatus(prev => ({ ...prev, connected: false, checking: false }));
        const isUserCancel = err.message && (err.message.includes('No serial port selected') || err.message.includes('NotFoundError'));
        const errMsg = isUserCancel ? 'No port selected.' : (err.message || 'Optical Port Not Detected.');
        if (!isSilent && !isUserCancel) {
          showErrorAlert('Optical Port Not Detected', errMsg);
        }
        return false;
      }
    }

    const targetServerPort = selectedOpticalPort || (availableOpticalPorts && availableOpticalPorts.length > 0 ? availableOpticalPorts[0].path : null);
    if (!targetServerPort) {
      setOpticalStatus(prev => ({ ...prev, connected: false, checking: false }));
      if (!isSilent) {
        showErrorAlert('Optical Port Not Detected', 'No COM port detected. Please plug the USB Cable into this computer.');
      }
      return false;
    }

    return await handleConnectServerPort(targetServerPort, isSilent);
  };

  // Direct connect handler from Settings modal
  const handleDirectConnectOptical = async () => {
    if (opticalStatus.checking) return;
    const targetPort = selectedOpticalPort || (opticalPortOptions.find(o => !o.isTaken)?.value);
    if (!targetPort) {
      if (!unifiedHardwarePortManager.isServerMachine()) {
        try {
          const paired = await unifiedHardwarePortManager.pairNewPort('optical');
          if (paired) {
            setSelectedOpticalPort(paired.friendlyName);
            setSelectedPortId(paired.friendlyName);
            await refreshHardwarePortOptions();
            return await handleDirectConnectOptical();
          }
        } catch (e) {
          if (e.name !== 'NotFoundError') {
            showErrorAlert('Port Pair Notice', e.message);
          }
        }
        return;
      }
      showErrorAlert('No Port Selected', 'Please select a COM port from the dropdown.');
      return;
    }
    setOpticalStatus(prev => ({ ...prev, checking: true }));
    try {
      const res = await unifiedHardwarePortManager.connectPort({
        role: 'optical',
        portName: targetPort,
        stageId: 8,
        stageName: 'Stage 8',
        portType: 'Optical Port',
        config: usbSerialConfig,
        operatorId: currentOperatorId
      });
      setSelectedOpticalPort(res.portName);
      setSelectedPortId(res.portName);
      setOpticalStatus({
        connected: true,
        port: res.portName,
        friendlyName: res.portName,
        baudRate: usbSerialConfig.baudRate,
        ports: opticalPortOptions,
        source: res.source || (res.tunnelId ? 'client_webserial' : 'server'),
        tunnelId: res.tunnelId || null,
        deviceId: webSerialService.deviceId,
        checking: false
      });
      setShowUsbSettings(false);
    } catch (err) {
      setOpticalStatus(prev => ({ ...prev, connected: false, checking: false }));
      showErrorAlert('Optical Port Connection Failed', err.message);
    }
  };

  // Disconnection handler
  const handleHardwareDisconnection = async (reason = 'Optical Port disconnected.', isUserInitiated = false) => {
    manualDisconnectedRef.current = isUserInitiated;
    setOpticalStatus(prev => ({
      ...prev,
      connected: false,
      checking: false,
      source: null,
      tunnelId: null
    }));
    try {
      await unifiedHardwarePortManager.disconnectPort({ role: 'optical', portName: opticalStatus.port });
    } catch (_) { }
  };

  const handleToggleOpticalConnection = async () => {
    if (opticalStatus.connected) {
      await handleHardwareDisconnection('Disconnected by operator.', true);
    } else {
      await handleConnectCable();
    }
  };

  const handleResetOpticalPorts = async () => {
    const prevPort = opticalStatus.port || selectedOpticalPort;
    if (opticalStatus.connected) {
      await handleHardwareDisconnection('Cleared & resetting Optical Port.', true);
    }
    await unifiedHardwarePortManager.resetAllPorts({
      role: 'optical',
      portName: prevPort,
      stageId: 8
    });
    setSelectedOpticalPort('');
    setSelectedPortId('');
    setOpticalPortOptions([]);
    await refreshHardwarePortOptions();
  };

  // Read Meter via Optical Probe
  const handleReadMeterOptical = async () => {
    if (!isAllScanned) {
      showErrorAlert('Seals Incomplete', 'Please scan all active security seal fields before reading meter.');
      return;
    }

    if (!opticalStatus.connected) {
      showErrorAlert('Optical Port Disconnected', 'Please connect Optical Port before reading meter.');
      setShowUsbSettings(true);
      return;
    }

    setIsReadingOptical(true);
    try {
      const targetPort = selectedOpticalPort || opticalStatus.port || null;
      const effectiveTunnelId = opticalStatus.source === 'client_webserial' ? (opticalStatus.tunnelId || webSerialService.tunnelId) : null;
      const effectiveDeviceId = webSerialService.deviceId;

      const res = await stage08Service.readMeter({
        port: targetPort,
        work_id: activeWorkForm?.form_id || null,
        stage_id: 8,
        operator_id: currentOperatorId,
        operator_name: currentUser?.name || currentUser?.user_name || null,
        user_role: currentUser?.role || null,
        tunnel_id: effectiveTunnelId,
        device_id: effectiveDeviceId,
        scanned_nic: fieldValues.nicSerialNumber?.trim() || '',
        seals: fieldValues
      });

      if (res && res.isDuplicate) {
        const meterData = res?.meterData || {};
        const validSerial = meterData?.serialNo ? String(meterData.serialNo).trim() : (meterSerial || '');
        const validImei = meterData?.imeiNo ? String(meterData.imeiNo).trim() : '';
        const validNic = (meterData?.nicSrNo && meterData?.nicSrNo !== 'Duplicate')
          ? String(meterData.nicSrNo).trim()
          : (fieldValues.nicSerialNumber?.trim() || '');
        const validUid = String(meterData?.uid || validSerial || '').replace(/^UID-/i, '');

        const dupFields = res.duplicateFields || {
          uid: Boolean(validUid),
          meterSn: Boolean(validSerial),
          imei: Boolean(validImei),
          nicSn: Boolean(validNic)
        };
        setDuplicateFields(dupFields);
        setDuplicateReasons(res.duplicateReasons || {});

        setMeterReadStatus('duplicate');
        setMeterReaderData({
          uid: validUid,
          status: 'Duplicate',
          meterSn: validSerial,
          imei: validImei,
          nicSn: validNic,
          db: res.db || 'SAVED',
          result: 'Duplicate Detected'
        });

        if (validSerial) {
          setMeterSerial(validSerial);
        }
        if (String(res?.db || '').trim().toUpperCase() === 'SAVED') {
          fetchRecords();
        }
        return;
      }

      if (res && (res.matched || res.status === 'PASS')) {
        const { meterData, savedRecord } = res;
        const validSerial = meterData?.serialNo ? String(meterData.serialNo).trim() : '';
        const validImei = meterData?.imeiNo ? String(meterData.imeiNo).trim() : '';
        const validNic = meterData?.nicSrNo ? String(meterData.nicSrNo).trim() : (fieldValues.nicSerialNumber?.trim() || '');
        const validUid = String(savedRecord?.uid || meterData?.uid || meterData?.recordId || validSerial || Date.now()).replace(/^UID-/i, '');

        setDuplicateFields({});
        setDuplicateReasons({});
        setMeterReaderData({
          uid: validUid,
          status: res.status || 'PASS',
          meterSn: validSerial,
          imei: validImei,
          nicSn: validNic,
          db: res.db || 'SAVED',
          result: res.result || 'All Step Completed'
        });
        setMeterReadStatus('success');

        if (validSerial) {
          setMeterSerial(validSerial);
        }

        if (typeof res.completed_quantity === 'number') {
          setCompletedCount(res.completed_quantity);
        }

        fetchRecords();
      } else {
        const meterData = res?.meterData || {};
        const validSerial = meterData?.serialNo ? String(meterData.serialNo).trim() : '';
        const validImei = meterData?.imeiNo ? String(meterData.imeiNo).trim() : '';
        const validNic = meterData?.nicSrNo ? String(meterData.nicSrNo).trim() : '';
        const validUid = String(meterData?.uid || validSerial || '').replace(/^UID-/i, '');

        setDuplicateFields({});
        setDuplicateReasons({});
        setMeterReadStatus('failed');
        setMeterReaderData({
          uid: validUid || 'NOT DETECTED',
          status: res?.status || 'FAIL',
          meterSn: validSerial || 'NOT DETECTED',
          imei: validImei || 'NOT DETECTED',
          nicSn: validNic || 'NOT DETECTED',
          db: res?.db || 'NOT SAVED',
          result: res?.result || 'FAILED'
        });

        if (validSerial) {
          setMeterSerial(validSerial);
        }

        if (String(res?.db || '').trim().toUpperCase() === 'SAVED') {
          fetchRecords();
        }
      }
    } catch (err) {
      const errData = err?.data || err?.response?.data || {};
      if (errData?.isDuplicate) {
        const meterData = errData?.meterData || {};
        const validSerial = meterData?.serialNo ? String(meterData.serialNo).trim() : (meterSerial || '');
        const validImei = meterData?.imeiNo ? String(meterData.imeiNo).trim() : '';
        const validNic = (meterData?.nicSrNo && meterData?.nicSrNo !== 'Duplicate')
          ? String(meterData.nicSrNo).trim()
          : (fieldValues.nicSerialNumber?.trim() || '');
        const validUid = String(meterData?.uid || validSerial || '').replace(/^UID-/i, '');

        setDuplicateFields(errData.duplicateFields || { uid: true, meterSn: true, imei: true, nicSn: true });
        setDuplicateReasons(errData.duplicateReasons || {});

        setMeterReadStatus('duplicate');
        setMeterReaderData({
          uid: validUid,
          status: 'Duplicate',
          meterSn: validSerial,
          imei: validImei,
          nicSn: validNic,
          db: 'Not Saved',
          result: 'Duplicate Detected'
        });
        if (validSerial) {
          setMeterSerial(validSerial);
        }
        return;
      }

      const meterData = errData?.meterData || {};
      const validSerial = meterData?.serialNo ? String(meterData.serialNo).trim() : '';
      const validImei = meterData?.imeiNo ? String(meterData.imeiNo).trim() : '';
      const validNic = meterData?.nicSrNo ? String(meterData.nicSrNo).trim() : '';
      const validUid = String(meterData?.uid || validSerial || '').replace(/^UID-/i, '');

      setDuplicateFields({});
      setDuplicateReasons({});
      setMeterReadStatus('failed');
      setMeterReaderData({
        uid: validUid || 'ERROR',
        status: errData?.status || 'FAIL',
        meterSn: validSerial || 'ERROR',
        imei: validImei || 'ERROR',
        nicSn: validNic || 'ERROR',
        db: errData?.db || 'NOT SAVED',
        result: errData?.result || 'FAILED'
      });
    } finally {
      setIsReadingOptical(false);
    }
  };
  handleReadMeterOpticalRef.current = handleReadMeterOptical;

  // Demo Read for testing/simulation without physical probe
  const handleDemoReadMeter = async () => {
    const randomSuffix = Math.floor(100000 + Math.random() * 900000);
    const demoSerial = `ZM24${randomSuffix}`;
    const demoImei = `86492004${randomSuffix}`;
    const scannedNic = fieldValues.nicSerialNumber?.trim();
    const demoNic = scannedNic || `NIC-ZG-${demoSerial}`;
    const demoUid = demoSerial;

    // Check if demo meter or scanned NIC is already in records
    const isExistingRecord = records.some(
      r => (r.meter_serial && r.meter_serial === demoSerial) ||
           (r.meter_serial_no && r.meter_serial_no === demoSerial) ||
           (scannedNic && (r.scanned_nic === scannedNic || r.nic_sr_no === scannedNic))
    );

    if (isExistingRecord) {
      setMeterReaderData({
        uid: demoUid,
        status: 'Duplicate',
        meterSn: demoSerial,
        imei: demoImei,
        nicSn: demoNic,
        db: 'Not Saved',
        result: 'Duplicate Detected'
      });
      setDuplicateFields({ uid: true, meterSn: true, imei: true, nicSn: true });
      setDuplicateReasons({
        uid: `UID '${demoUid}' already saved in DB`,
        meterSn: `Meter SN '${demoSerial}' already saved in DB`,
        imei: `IMEI '${demoImei}' already saved in DB`,
        nicSn: `NIC SN '${demoNic}' already saved in DB`
      });
      setMeterReadStatus('duplicate');
      setMeterSerial(demoSerial);
      return;
    }

    const isMatch = Boolean(scannedNic && demoNic === scannedNic);

    if (isMatch) {
      try {
        const payload = {
          meter_no: demoSerial,
          meter_serial: demoSerial,
          form_id: activeWorkForm?.form_id || activeWorkForm?.id || null,
          work_id: activeWorkForm?.form_id || null,
          status: 'PASS',
          seals: {
            ...fieldValues,
            meter_serial: demoSerial,
            meter_reader: {
              uid: demoUid,
              status: 'PASS',
              meterSn: demoSerial,
              imei: demoImei,
              nicSn: demoNic,
              db: 'SAVED',
              result: 'All Step Completed'
            }
          }
        };
        const saveRes = await stage08Service.submitSeal(payload);
        if (typeof saveRes?.completed_quantity === 'number') {
          setCompletedCount(saveRes.completed_quantity);
        } else {
          setCompletedCount(prev => prev + 1);
        }
        fetchRecords();
      } catch (_) { }

      setMeterReaderData({
        uid: demoUid,
        status: 'PASS',
        meterSn: demoSerial,
        imei: demoImei,
        nicSn: demoNic,
        db: 'SAVED',
        result: 'All Step Completed'
      });
      setMeterReadStatus('success');
      setMeterSerial(demoSerial);
    } else {
      setMeterReaderData({
        uid: demoUid,
        status: 'FAIL',
        meterSn: demoSerial,
        imei: demoImei,
        nicSn: demoNic,
        db: 'NOT SAVED',
        result: 'FAILED'
      });
      setMeterReadStatus('failed');
    }
  };

  // Auto-connect and scan Optical Port on mount / page reload
  const initOpticalPort = async (checkMounted = () => true) => {
    try {
      const optRestore = await unifiedHardwarePortManager.restorePortOnMount({
        role: 'optical',
        stageId: 8,
        stageName: 'Stage 8',
        portType: 'Optical Port',
        config: usbSerialConfig,
        operatorId: currentOperatorId
      });
      if (optRestore && checkMounted()) {
        setSelectedOpticalPort(optRestore.portName);
        setSelectedPortId(optRestore.portName);
        setOpticalStatus({
          connected: true,
          port: optRestore.portName,
          friendlyName: optRestore.portName,
          baudRate: usbSerialConfig.baudRate,
          ports: await unifiedHardwarePortManager.getAvailablePorts('optical', 8, null, optRestore.portName),
          source: optRestore.source || (optRestore.tunnelId ? 'client_webserial' : 'server'),
          tunnelId: optRestore.tunnelId || null,
          deviceId: webSerialService.deviceId,
          checking: false
        });
      } else if (!manualDisconnectedRef.current && checkMounted()) {
        // Fallback: check if backend server optical port is already connected
        const srvRes = await stage08Service.getOpticalStatus({
          deviceId: webSerialService.deviceId,
          tunnelId: opticalStatusRef.current?.tunnelId || ''
        }).catch(() => null);
        if (srvRes?.connected && srvRes?.port && checkMounted()) {
          setSelectedOpticalPort(srvRes.port);
          setSelectedPortId(srvRes.port);
          setOpticalStatus({
            connected: true,
            port: srvRes.port,
            friendlyName: srvRes.friendlyName || srvRes.port,
            baudRate: usbSerialConfig.baudRate,
            ports: await unifiedHardwarePortManager.getAvailablePorts('optical', 8, null, srvRes.port),
            source: 'server',
            tunnelId: null,
            deviceId: webSerialService.deviceId,
            checking: false
          });
        } else if (checkMounted()) {
          setOpticalStatus(prev => ({ ...prev, checking: false }));
        }
      }
    } catch (optErr) {
      console.warn('[Stage08] Optical auto-reconnect note:', optErr.message);
    }

    if (!checkMounted()) return;
    await refreshHardwarePortOptions();
  };

  // Hardware listeners & auto-connect on mount / page reload
  useEffect(() => {
    let isMounted = true;

    // WebSerial hardware plug/unplug listeners
    const removeOpticalListeners = webSerialService.setupDeviceListeners?.(
      async () => {
        if (!isMounted) return;
        await refreshPairedPorts();
      },
      async () => {
        if (!isMounted) return;
        if (opticalStatusRef.current?.connected && opticalStatusRef.current?.source === 'client_webserial') {
          const still = await webSerialService.checkPortStillConnected();
          if (!still) {
            handleHardwareDisconnection('USB cable physically unplugged from laptop.', false);
          }
        }
      }
    );

    // Initial scan and auto-reconnect on mount / page reload
    initOpticalPort(() => isMounted);

    // Periodic check to keep hardware status fresh
    const timer = setInterval(async () => {
      if (!isMounted) return;
      const currentStatus = opticalStatusRef.current;

      // Case A: WebSerial connected -> verify device still present
      if (currentStatus.connected && currentStatus.source === 'client_webserial' && webSerialService.port) {
        const isStill = await webSerialService.checkPortStillConnected();
        if (!isStill) {
          await handleHardwareDisconnection('USB cable physically unplugged.', false);
        }
      }

      // Case B: Server COM port check (Only on server machine)
      if (isServerMachine || currentStatus.source === 'server') {
        try {
          const res = await stage08Service.getOpticalStatus({
            deviceId: webSerialService.deviceId,
            tunnelId: opticalStatusRef.current?.tunnelId || '',
            allow_server_port: 'true'
          });
          if (!isMounted) return;
          const currentPorts = (res && Array.isArray(res.ports))
            ? res.ports.filter(p => !isDummyPortName(p.friendlyName || p.path))
            : [];
          setAvailableOpticalPorts(currentPorts);

          if (currentStatus.connected && currentStatus.source === 'server') {
            const connectedPath = (currentStatus.port || selectedOpticalPortRef.current || '').toLowerCase();
            const cleanKey = extractPortKey(connectedPath).toLowerCase();
            const stillPresent = currentPorts.some(p => {
              const pPath = (p.path || '').toLowerCase();
              const pKey = extractPortKey(pPath).toLowerCase();
              const fKey = extractPortKey(p.friendlyName || '').toLowerCase();
              return pPath === connectedPath || (cleanKey && (pKey === cleanKey || fKey === cleanKey));
            });
            if (!stillPresent && !res?.connected) {
              await handleHardwareDisconnection('Optical COM port physically unplugged from computer.', false);
            }
          }
        } catch (_) { }
      } else {
        setAvailableOpticalPorts([]);
      }
    }, 2500);

    return () => {
      isMounted = false;
      clearInterval(timer);
      removeOpticalListeners?.();
    };
  }, []);

  // 1. Load active assigned work form for Stage 8
  const loadActiveWorkForm = async () => {
    try {
      const res = await stageManagementService.getForms({ stage_number: 8 });
      const forms = Array.isArray(res) ? res : (res?.forms || res?.data || []);

      if (forms && forms.length > 0) {
        const assigned = forms.find(f =>
          Boolean(f.assigned_operator_id) &&
          f.status !== 'DE-ACTIVE' &&
          f.status !== 'COMPLETED'
        ) || forms[0];

        setActiveWorkForm(assigned || null);
        if (assigned) {
          try {
            const recRes = await stage08Service.getRecords({ work_id: assigned.form_id, status: 'PASS', limit: 1000 });
            const recList = Array.isArray(recRes) ? recRes : (recRes?.records || recRes?.data || []);
            setCompletedCount(recList.length);
          } catch (_) {
            setCompletedCount(0);
          }
        }
      } else {
        setActiveWorkForm(null);
      }
    } catch (err) {
      console.warn('[Stage08] Error loading work forms:', err.message);
    } finally {
      setLoadingForm(false);
    }
  };

  // 2. Load verified records for Stage 8
  const fetchRecords = async () => {
    setLoadingRecords(true);
    try {
      const res = await stage08Service.getRecords({ limit: 100 });
      const list = Array.isArray(res) ? res : (res?.records || res?.data || []);
      setRecords(list);
      if (activeWorkForm?.form_id) {
        const workCompleted = list.filter(
          r =>
            String(r.work_id || '') === String(activeWorkForm.form_id) &&
            ['PASS', 'VERIFIED'].includes(String(r.test_status || r.status || '').toUpperCase())
        ).length;
        setCompletedCount(workCompleted);
      }
    } catch (err) {
      console.warn('[Stage08] Error loading records:', err.message);
    } finally {
      setLoadingRecords(false);
    }
  };

  useEffect(() => {
    loadActiveWorkForm();
    fetchRecords();
    const interval = setInterval(loadActiveWorkForm, 10000);
    return () => clearInterval(interval);
  }, []);

  // Filter active fields configured for this work order
  const activeFields = useMemo(() => {
    if (!activeWorkForm) return [];
    const statuses = activeWorkForm.print_config?.stage08FieldStatuses || {};
    return STAGE_08_FIELDS.filter(f => Boolean(statuses[f.key]));
  }, [activeWorkForm]);

  // Handle changing input for a specific field
  const handleFieldValueChange = (key, value) => {
    setFieldValues(prev => ({
      ...prev,
      [key]: value
    }));

    setDuplicateFields(prev => {
      if (!prev || (!prev[key] && !(key === 'nicSerialNumber' && prev.nicSn))) return prev;
      const next = { ...prev };
      delete next[key];
      if (key === 'nicSerialNumber') delete next.nicSn;
      return next;
    });

    setDuplicateReasons(prev => {
      if (!prev || (!prev[key] && !(key === 'nicSerialNumber' && prev.nicSn))) return prev;
      const next = { ...prev };
      delete next[key];
      if (key === 'nicSerialNumber') delete next.nicSn;
      return next;
    });

    if (meterReadStatus === 'duplicate' || meterReadStatus === 'failed') {
      autoReadTriggeredRef.current = false;
      setMeterReadStatus(null);
    }
  };

  const handleMeterReaderChange = (key, value) => {
    setMeterReaderData(prev => ({
      ...prev,
      [key]: value
    }));
  };

  const handleMeterReaderKeyDown = (e, currentKey) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const currentIndex = METER_READER_FIELDS.findIndex(f => f.key === currentKey);
      if (currentIndex >= 0 && currentIndex < METER_READER_FIELDS.length - 1) {
        const nextKey = METER_READER_FIELDS[currentIndex + 1].key;
        if (meterReaderRefs.current[nextKey]) {
          meterReaderRefs.current[nextKey].focus();
        }
      } else {
        e.target?.blur();
      }
    }
  };

  // Move to next field on Enter or Tab key, stop scanning when the last input field is finished
  const handleKeyDown = (e, currentKey) => {
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      const currentIndex = activeFields.findIndex(f => f.key === currentKey);
      if (currentIndex >= 0 && currentIndex < activeFields.length - 1) {
        const nextKey = activeFields[currentIndex + 1].key;
        if (inputRefs.current[nextKey]) {
          inputRefs.current[nextKey].focus();
        }
      } else {
        e.preventDefault();
        e.target?.blur();
        if (inputRefs.current[currentKey]) {
          inputRefs.current[currentKey].blur();
        }
      }
    }
  };

  // Check if all active fields have values
  const isAllScanned = Boolean(
    activeFields.length > 0 &&
    activeFields.every(f => fieldValues[f.key] && String(fieldValues[f.key]).trim().length > 0)
  );

  // DB Saved status: if already saved in DB or duplicate detected, disable submit button
  const isDbSaved = String(meterReaderData?.db || '').trim().toUpperCase() === 'SAVED';
  const isDuplicate = String(meterReaderData?.status || '').trim().toUpperCase().includes('DUPLICATE') ||
    String(meterReaderData?.result || '').trim().toUpperCase().includes('DUPLICATE') ||
    String(meterReaderData?.nicSn || '').trim().toUpperCase().includes('DUPLICATE') ||
    meterReadStatus === 'duplicate' ||
    Object.values(duplicateFields).some(Boolean);
  const isSubmitEnabled = isAllScanned && !isSubmitting && !isDbSaved && !isDuplicate;

  // Focus first input field when fields become available
  useEffect(() => {
    if (activeFields.length > 0 && inputRefs.current[activeFields[0].key]) {
      inputRefs.current[activeFields[0].key].focus();
    }
  }, [activeFields.length]);

  // Automatically read meter when all active security seal fields are scanned
  useEffect(() => {
    if (!isAllScanned) {
      autoReadTriggeredRef.current = false;
      return;
    }

    if (
      isAllScanned &&
      opticalStatus.connected &&
      !autoReadTriggeredRef.current &&
      !isReadingOptical &&
      meterReadStatus !== 'success' &&
      meterReadStatus !== 'duplicate'
    ) {
      autoReadTriggeredRef.current = true;
      const timer = setTimeout(() => {
        handleReadMeterOpticalRef.current?.();
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [isAllScanned, opticalStatus.connected, isReadingOptical, meterReadStatus]);

  // Clear all form inputs
  const handleClear = () => {
    autoReadTriggeredRef.current = false;
    setMeterSerial('');
    setFieldValues({});
    setDuplicateFields({});
    setDuplicateReasons({});
    setMeterReaderData({
      uid: '',
      status: '',
      meterSn: '',
      imei: '',
      nicSn: '',
      db: '',
      result: ''
    });
    setMeterReadStatus(null);
    if (activeFields.length > 0 && inputRefs.current[activeFields[0].key]) {
      inputRefs.current[activeFields[0].key].focus();
    }
  };

  // Submit verified seals record
  const handleSubmit = async () => {
    if (!isSubmitEnabled) return;

    if (!activeWorkForm) {
      showErrorAlert('No Active Work Order', 'Please assign an active Work Order to Stage 8 before verifying seals.');
      return;
    }

    if (meterReadStatus !== 'success' || meterReaderData.status !== 'PASS') {
      showErrorAlert('Verification Required', 'Please read meter and verify that NIC SN matches before submitting.');
      return;
    }

    setIsSubmitting(true);
    try {
      const fallbackMeterNo = meterReaderData.meterSn?.trim() ||
        fieldValues.nicSerialNumber?.trim() ||
        meterReaderData.nicSn?.trim() ||
        fieldValues.meterLeftSeal1?.trim() ||
        fieldValues[activeFields[0]?.key]?.trim() ||
        `MTR-${Date.now()}`;

      const finalMeterSerial = meterSerial.trim() || fallbackMeterNo;

      const payload = {
        meter_no: finalMeterSerial,
        meter_serial: finalMeterSerial,
        form_id: activeWorkForm.form_id || activeWorkForm.id,
        work_id: activeWorkForm.form_id,
        status: 'PASS',
        seals: {
          meter_serial: finalMeterSerial,
          meter_reader: meterReaderData,
          ...fieldValues
        }
      };

      const res = await stage08Service.submitSeal(payload);
      if (res && res.isDuplicate) {
        setMeterReadStatus('duplicate');
        setDuplicateFields(res.duplicateFields || { uid: true, meterSn: true, imei: true, nicSn: true });
        setDuplicateReasons(res.duplicateReasons || {});
        setMeterReaderData(prev => ({
          ...prev,
          status: 'Duplicate',
          nicSn: prev.nicSn || fieldValues.nicSerialNumber?.trim() || '',
          db: 'Not Saved',
          result: 'Duplicate Detected'
        }));
        return;
      }

      if (res && res.success) {
        if (typeof res.completed_quantity === 'number') {
          setCompletedCount(res.completed_quantity);
        } else {
          setCompletedCount(prev => prev + 1);
        }

        // Reset inputs for next meter
        autoReadTriggeredRef.current = false;
        setMeterSerial('');
        setFieldValues({});
        setMeterReaderData({
          uid: '',
          status: '',
          meterSn: '',
          imei: '',
          nicSn: '',
          db: '',
          result: ''
        });
        setMeterReadStatus(null);
        if (activeFields.length > 0 && inputRefs.current[activeFields[0].key]) {
          inputRefs.current[activeFields[0].key].focus();
        }

        fetchRecords();
      } else {
        showErrorAlert('Submission Failed', res?.message || 'Failed to submit seal verification.');
      }
    } catch (err) {
      showErrorAlert('Error', err.message || 'Error submitting seal verification.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
    <StageMaximizeContainer isMaximized={isMaximized}>
      {/* 1. Active Work Order Ribbon Banner with Optical Port (Image 1 Style - ONLY optical port) */}
      <div className="card shadow-2xs border-0 mb-4 bg-white">
        <div className="card-body py-2.5 px-3.5">
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-3">
            {/* Left: Active Work Info */}
            <div>
              {!activeWorkForm || !activeWorkForm.assigned_operator_id ? (
                <div className="text-secondary small fst-italic d-flex align-items-center gap-1.5 py-1">
                  <i className="ti ti-info-circle text-warning fs-5"></i>
                  <span>No Work ID currently assigned to Stage #8. Assign a Work ID in Stage Management to start production.</span>
                </div>
              ) : (
                <div className="small font-mono text-secondary d-flex align-items-center flex-wrap">
                  <span className="d-inline-flex align-items-center gap-1.5">
                    <i className="ti ti-id-badge text-primary fs-5"></i>
                    <strong className="text-dark me-1">ACTIVE WORK ID:</strong>
                    <span className="text-dark fw-bold">{activeWorkForm.form_id}</span>
                  </span>
                  <span className="text-muted mx-2" style={{ margin: '0 10px' }}>|</span>
                  <span>
                    <strong className="me-1">Batch:</strong>
                    <span className="text-dark fw-bold">{activeWorkForm.batch_no}</span>
                  </span>
                  {activeWorkForm.month_year && (
                    <>
                      <span className="text-muted mx-2" style={{ margin: '0 10px' }}>|</span>
                      <span>
                        <strong className="me-1">Date:</strong>
                        <span className="text-dark fw-bold">{activeWorkForm.month_year}</span>
                      </span>
                    </>
                  )}
                  {!hideProductionMetrics && (
                    <>
                      <span className="text-muted mx-2" style={{ margin: '0 10px' }}>|</span>
                      <span>
                        <strong className="me-1">Target:</strong>
                        <span className="text-dark fw-bold" style={{ fontWeight: 800, fontSize: '1.15em' }}>{activeWorkForm.target_quantity || 0}</span>
                      </span>
                      <span className="text-muted mx-2" style={{ margin: '0 10px' }}>|</span>
                      <span>
                        <strong className="me-1">Completed:</strong>
                        <span className="text-success fw-bold" style={{ fontWeight: 800, fontSize: '1.15em' }}>{completedCount}</span>
                      </span>
                      <span className="text-muted mx-2" style={{ margin: '0 10px' }}>|</span>
                      <span>
                        <strong className="me-1">Remaining:</strong>
                        <span className="fw-bold" style={{ color: '#ea580c', fontWeight: 800, fontSize: '1.15em' }}>
                          {Math.max(0, Number(activeWorkForm.target_quantity || 0) - Number(completedCount || 0))}
                        </span>
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Right: Optical Port Widget Card (Image 1 Style - ONLY Optical Port) */}
            <div
              className="p-1.5 px-2.5 rounded-3 bg-white shadow-2xs d-flex align-items-center justify-content-between"
              style={{ gap: '12px', minWidth: '220px' }}
            >
              <div className="d-flex align-items-center" style={{ gap: '10px', minWidth: 0 }}>
                <div
                  className="rounded-2 d-flex align-items-center justify-content-center flex-shrink-0 bg-light text-secondary border border-secondary-subtle"
                  style={{ width: '36px', height: '36px' }}
                >
                  <i
                    className={`ti ${opticalStatus.checking
                      ? 'ti-loader spin text-warning'
                      : opticalStatus.connected
                        ? 'ti-plug-connected text-success'
                        : 'ti-usb'
                      } fs-4`}
                  ></i>
                </div>
                <div className="d-flex flex-column justify-content-center" style={{ gap: '2px', minWidth: 0 }}>
                  <div className="fw-semibold text-dark text-nowrap" style={{ fontSize: '13px', lineHeight: 1.2 }}>
                    Optical Port
                  </div>
                  <div className="d-flex align-items-center small text-nowrap" style={{ gap: '5px', fontSize: '11px' }}>
                    <span
                      className={`rounded-circle d-inline-block flex-shrink-0 ${opticalStatus.connected
                        ? 'bg-success'
                        : opticalStatus.checking
                          ? 'bg-warning'
                          : 'bg-danger'
                        }`}
                      style={{ width: '6px', height: '6px' }}
                    ></span>
                    <span
                      className={`fw-medium text-truncate ${opticalStatus.connected
                        ? 'text-success'
                        : opticalStatus.checking
                          ? 'text-warning-emphasis'
                          : 'text-muted'
                        }`}
                      style={{ maxWidth: '110px' }}
                      title={
                        opticalStatus.connected
                          ? (opticalStatus.friendlyName || selectedOpticalPort || opticalStatus.port || 'Connected')
                          : opticalStatus.checking
                            ? 'Connecting...'
                            : 'Disconnected'
                      }
                    >
                      {opticalStatus.connected
                        ? (opticalStatus.friendlyName || selectedOpticalPort || opticalStatus.port || 'Connected')
                        : opticalStatus.checking
                          ? 'Connecting...'
                          : 'Disconnected'}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-sm btn-outline-secondary px-2.5 py-1 fw-semibold shadow-xs d-inline-flex align-items-center text-nowrap flex-shrink-0"
                style={{ height: '32px', fontSize: '12px', gap: '5px' }}
                onClick={() => {
                  setShowUsbSettings(true);
                  checkOpticalCable(false);
                  refreshPairedPorts();
                }}
                title="Configure Optical Port COM Settings"
              >
                <i className="ti ti-settings" style={{ fontSize: '13px' }}></i>
                <span>Settings</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Active Work Order Security Seal Input Fields */}
      <div className="card shadow-2xs border-0 mb-4 bg-white">
        <div className="card-header bg-white py-3 px-3.5 border-bottom border-secondary-subtle d-flex align-items-center justify-content-between flex-wrap gap-2">
          <div className="d-flex align-items-center gap-2">
            <i className="ti ti-tags text-primary fs-4"></i>
            <h6 className="mb-0 fw-bold text-dark">
              Active Security Seal Fields ({activeFields.length} Configured)
            </h6>
          </div>
          <MaximizeToggleButton isMaximized={isMaximized} onToggle={toggleMaximize} />
        </div>
        <div className="card-body p-3.5">
          {activeFields.length === 0 ? (
            <div className="p-4 text-center text-muted">
              <i className="ti ti-alert-triangle fs-2 text-warning d-block mb-2"></i>
              <p className="mb-1 fw-semibold text-dark">No Active Input Fields Configured</p>
              <small className="text-secondary">
                This work order currently has no security seal fields enabled. Configure active seal fields under Stage Management &gt; Edit Work Order.
              </small>
            </div>
          ) : (
            <div className="row row-cols-2 row-cols-sm-3 row-cols-md-5 g-3">
              {activeFields.map((field) => {
                const val = fieldValues[field.key] || '';
                const trimmedVal = val.trim();
                const isJustSaved = meterReadStatus === 'success';
                const sealCols = [
                  'hologram_seal_1', 'hologram_seal_2', 'hologram_seal_3', 'hologram_seal_4',
                  'hologram_seal_5', 'hologram_seal_6', 'hologram_seal_7', 'hologram_seal_8',
                  'meter_left_seal_1', 'meter_left_seal_2', 'meter_right_seal_1', 'meter_right_seal_2',
                  'modem_seal', 'loose_seal_1', 'loose_seal_2', 'loose_seal_3'
                ];
                const isFieldDup = !isJustSaved && Boolean(
                  duplicateFields[field.key] ||
                  (field.key === 'nicSerialNumber' && duplicateFields.nicSn) ||
                  (trimmedVal && records.some(r => {
                    const rStatus = String(r.test_status || r.status || '').toUpperCase();
                    if (rStatus !== 'PASS' && rStatus !== 'VERIFIED') return false;
                    if (field.key === 'nicSerialNumber') {
                      return (r.nic_sr_no && String(r.nic_sr_no).trim() === trimmedVal) ||
                        (r.scanned_nic && String(r.scanned_nic).trim() === trimmedVal);
                    }
                    return sealCols.some(col => r[col] && String(r[col]).trim() === trimmedVal);
                  }))
                );

                return (
                  <div className="col" key={field.key}>
                    <div className="mb-2 position-relative">
                      <div className="d-flex align-items-center justify-content-between mb-1">
                        <span className="fw-semibold text-dark small d-flex align-items-center gap-1.5">
                          <i className={`ti ${field.icon || 'ti-tag'} text-primary`}></i>
                          {field.label}
                        </span>
                        {/* Duplicate alert badge for PVC Seal & NIC SN fields */}
                        {isFieldDup && (
                          <span
                            className="badge bg-warning text-dark shadow-xs d-inline-flex align-items-center gap-1 fw-bold"
                            style={{
                              fontSize: '9.5px',
                              padding: '2px 5px',
                              borderRadius: '4px',
                              backgroundColor: '#f59e0b',
                              color: '#000000',
                              cursor: 'help'
                            }}
                            title={
                              duplicateReasons[field.key] ||
                              (field.key === 'nicSerialNumber' ? duplicateReasons.nicSn : null) ||
                              `${field.label} already saved in DB`
                            }
                          >
                            <i className="ti ti-alert-triangle-filled text-dark" style={{ fontSize: '10px' }}></i>
                            Duplicate
                          </span>
                        )}
                      </div>
                      <input
                        type="text"
                        ref={(el) => (inputRefs.current[field.key] = el)}
                        className={`form-control form-control-sm py-1 font-mono ${isFieldDup ? 'fw-bold' : 'fw-medium'}`}
                        value={val}
                        onChange={(e) => handleFieldValueChange(field.key, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(e, field.key)}
                        style={
                          isFieldDup
                            ? {
                                color: '#d97706',
                                WebkitTextFillColor: '#d97706'
                              }
                            : undefined
                        }
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Meter Reader Section */}
          <div className="mt-4 pt-3 border-top border-secondary-subtle">
            <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
              <div className="d-flex align-items-center gap-2">
                <i className="ti ti-device-analytics text-primary fs-5"></i>
                <h6 className="mb-0 fw-bold text-dark">Meter Reader</h6>
                <span className="badge bg-secondary-subtle text-secondary small py-0.5 px-2">Read-Only</span>
              </div>
              <div className="d-flex align-items-center gap-2">
                <button
                  type="button"
                  className={`btn btn-sm fw-semibold d-inline-flex align-items-center gap-1.5 ${isAllScanned && opticalStatus.connected
                    ? 'btn-primary text-white shadow-xs'
                    : 'btn-secondary text-white'
                    }`}
                  onClick={handleReadMeterOptical}
                  disabled={!isAllScanned || isReadingOptical}
                  style={{ cursor: !isAllScanned || isReadingOptical ? 'not-allowed' : 'pointer' }}
                  title={
                    !isAllScanned
                      ? 'Scan all active security seal fields first to enable Read Meter'
                      : opticalStatus.connected
                        ? `Read meter via Optical Probe (${opticalStatus.friendlyName || selectedOpticalPort || opticalStatus.port})`
                        : 'Connect Optical Port first to read meter'
                  }
                >
                  <i className={`ti ${isReadingOptical ? 'ti-loader spin' : 'ti-scan'}`}></i>
                  <span>{isReadingOptical ? 'Reading Meter...' : 'Read Meter'}</span>
                </button>

              </div>
            </div>
            <div className="row row-cols-2 row-cols-sm-3 row-cols-md-5 g-3">
              {METER_READER_FIELDS.map((field) => {
                const rawVal = meterReaderData[field.key] || '';
                const valUpper = String(rawVal).trim().toUpperCase();
                const isStatusField = ['status', 'db', 'result'].includes(field.key);
                const isDupBox = Boolean(duplicateFields[field.key]) ||
                  (field.key === 'status' && valUpper.includes('DUPLICATE')) ||
                  (field.key === 'result' && valUpper.includes('DUPLICATE'));
                const dupReason = duplicateReasons[field.key] ||
                  (field.key === 'uid' ? 'UID already saved in DB' :
                   field.key === 'meterSn' ? 'Meter SN already saved in DB' :
                   field.key === 'imei' ? 'IMEI already saved in DB' :
                   field.key === 'nicSn' ? 'NIC SN already saved in DB' : 'Duplicate detected');

                let textColor = undefined;
                if (isStatusField) {
                  if (valUpper.includes('DUPLICATE')) {
                    textColor = '#d97706'; // Yellow/amber for Duplicate / Duplicate Detected
                  } else if (valUpper === 'PASS' || valUpper === 'SUCCESS' || valUpper === 'SAVED' || valUpper.includes('COMPLETED')) {
                    textColor = '#16a34a';
                  } else if (valUpper === 'FAIL' || valUpper === 'FAILED' || valUpper === 'NOT SAVED' || valUpper === 'ERROR') {
                    textColor = '#dc2626';
                  }
                } else {
                  if (isDupBox && ['uid', 'meterSn', 'imei', 'nicSn'].includes(field.key)) {
                    textColor = '#b45309'; // Yellow/amber text for duplicate box showing real data
                  } else if (valUpper === 'ERROR' || valUpper === 'FAIL' || valUpper === 'NOT DETECTED') {
                    textColor = '#dc2626';
                  } else if (meterReadStatus === 'success') {
                    textColor = '#16a34a';
                  } else if (meterReadStatus === 'failed') {
                    if (field.key === 'nicSn') {
                      textColor = '#dc2626';
                    } else if (rawVal) {
                      textColor = '#0f172a';
                    }
                  }
                }

                return (
                  <div className="col" key={field.key}>
                    <div className="mb-2 position-relative">
                      <div className="d-flex align-items-center justify-content-between mb-1">
                        <span className="fw-semibold text-secondary small d-flex align-items-center gap-1.5">
                          <i className={`ti ${field.icon || 'ti-tag'} text-secondary`}></i>
                          {field.label}
                        </span>
                        {/* Small popup alert badge for each duplicate box (Yellow warning style) */}
                        {isDupBox && ['uid', 'meterSn', 'imei', 'nicSn'].includes(field.key) && (
                          <span
                            className="badge bg-warning text-dark shadow-xs d-inline-flex align-items-center gap-1 fw-bold"
                            style={{
                              fontSize: '9.5px',
                              padding: '2px 5px',
                              borderRadius: '4px',
                              backgroundColor: '#f59e0b',
                              color: '#000000',
                              cursor: 'help'
                            }}
                            title={dupReason}
                          >
                            <i className="ti ti-alert-triangle-filled text-dark" style={{ fontSize: '10px' }}></i>
                            Duplicate
                          </span>
                        )}
                      </div>
                      <div className="position-relative">
                        <input
                          type="text"
                          readOnly
                          tabIndex={-1}
                          ref={(el) => (meterReaderRefs.current[field.key] = el)}
                          className={`form-control form-control-sm py-1 font-mono bg-light border-secondary-subtle ${textColor ? 'fw-bold' : 'fw-medium text-secondary'}`}
                          value={rawVal}
                          style={{
                            cursor: 'not-allowed',
                            color: textColor || undefined,
                            WebkitTextFillColor: textColor || undefined
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action Button */}
          {activeFields.length > 0 && (
            <div className="mt-4 pt-3 border-secondary-subtle d-flex align-items-center justify-content-between flex-wrap gap-2">
              <span className="small text-muted font-mono">
                {activeFields.filter(f => fieldValues[f.key] && fieldValues[f.key].trim().length > 0).length} of {activeFields.length} seals scanned
              </span>
              <div className="d-flex align-items-center gap-2">
                <button
                  type="button"
                  className="btn btn-light border btn-sm fw-semibold"
                  onClick={handleClear}
                >
                  <i className="ti ti-trash me-1"></i> Reset Fields
                </button>
                <button
                  type="button"
                  className={`btn btn-sm px-4 fw-bold shadow-xs ${isSubmitEnabled ? 'btn-success text-white' : 'btn-secondary text-white'}`}
                  onClick={handleSubmit}
                  disabled={!isSubmitEnabled}
                  style={{ cursor: !isSubmitEnabled ? 'not-allowed' : 'pointer' }}
                  title={isDuplicate ? 'Duplicate detected - already saved in database' : isDbSaved ? 'Record already saved to database' : (!isAllScanned ? 'Scan all seals first' : 'Submit')}
                >
                  <i className={`ti ${isSubmitting ? 'ti-loader spin' : 'ti-circle-check'} me-1`}></i>
                  {isSubmitting ? 'Verifying & Saving...' : 'Submit'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </StageMaximizeContainer>

      {/* Modal Popup: Optical Port COM Settings (Image 2) */}
      <HardwarePortModal
        isOpen={showUsbSettings}
        onClose={() => setShowUsbSettings(false)}
        title="Optical Port"
        connected={opticalStatus.connected}
        checking={opticalStatus.checking}
        portOptions={opticalPortOptions}
        selectedPort={selectedOpticalPort}
        onSelectPort={(val) => {
          setSelectedOpticalPort(val);
          setSelectedPortId(val);
        }}
        onPairNewPort={async () => {
          try {
            const paired = await unifiedHardwarePortManager.pairNewPort('optical');
            if (paired) {
              setSelectedOpticalPort(paired.friendlyName);
              setSelectedPortId(paired.friendlyName);
              await refreshHardwarePortOptions();
            }
          } catch (e) {
            showErrorAlert('Port Pair Notice', e.message);
          }
        }}
        onConnect={handleDirectConnectOptical}
        onDisconnect={handleToggleOpticalConnection}
        onResetPorts={handleResetOpticalPorts}
        config={usbSerialConfig}
        onChangeConfig={(newCfg) => setUsbSerialConfig(newCfg)}
      />
    </>
  );
}
