import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '../../../app/store';
import { stageManagementService, stage09Service } from '../../../services/apiServices';
import { showSuccessAlert, showErrorAlert, showConfirmAlert } from '../../../utils/swal';
import Swal from 'sweetalert2';
import MeterBodyPreview from '../../../components/stages/stage09-meter-box-print/MeterBodyPrint/MeterBodyPreview';
import MeterInteractiveTextEditor from '../../../components/stages/stage09-meter-box-print/MeterBodyPrint/MeterInteractiveTextEditor';
import { UTILITY_LOGO_OPTIONS } from '../../../components/stages/stage09-meter-box-print/MeterBodyPrint/UtilityLogos';
import Modal from '../../../components/common/Modal/Modal';
import { Pagination } from '../../../components/CommonComponents';
import webSerialService from '../../../services/common/webSerialService';
import laserWebSerialService from '../../../services/common/laserWebSerialService';
import pcbWebSerialService from '../../../services/common/pcbWebSerialService';
import hardwarePortLockService, { extractPortIdentifier } from '../../../services/common/hardwarePortLockService';
import unifiedHardwarePortManager from '../../../services/common/unifiedHardwarePortManager';
import localHardwareAgentService from '../../../services/common/localHardwareAgentService';
import HardwarePortModal from '../../../components/common/hardware/HardwarePortModal';

// Default clean configurations without hardcoded mock data
const DEFAULT_PRINT_SPECS = {
  logoType: 'zenmeter',
  customLogoUrl: null,
  customLogoText: '',
  logoTagline: '',
  brandTitle: '',
  qrValue: '',
  imei: '',
  wanComm: '',
  meterTitle: '',
  voltageCurrent: '',
  accuracyClass: '',
  category: '',
  meterType: '',
  propertyOf: '',
  loaNo: '',
  pulseConstant: '',
  mfgDate: '',
  serialNo: '',
  manufacturer: '',
  bisText: '',
  lcdReading: ''
};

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
  '110',
  '300',
  '600',
  '1200',
  '2400',
  '4800',
  '9600',
  '14400',
  '19200',
  '28800',
  '38400',
  '56000',
  '57600',
  '115200',
  '230400',
  'Custom Rate',
  'None'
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
  parityErrorChar: "63 ('?')",
  customParityErrorChar: '',
  comPortLabel: ''
};

const getEffectiveSerialConfig = (cfg) => {
  if (!cfg) return { baudRate: 9600, dataBits: 8, parity: 'none', stopBits: 1, parityErrorChar: "63 ('?')", comPortLabel: '' };
  const baudRate = cfg.baudRate === 'Custom Rate'
    ? (Number(cfg.customBaudRate) || 9600)
    : (cfg.baudRate === 'None' ? 9600 : (Number(cfg.baudRate) || 9600));
  const dataBits = cfg.dataBits === 'Custom'
    ? (Number(cfg.customDataBits) || 8)
    : (Number(cfg.dataBits) || 8);
  const parity = cfg.parity === 'Custom'
    ? (cfg.customParity || 'None')
    : (cfg.parity || 'None');
  const stopBits = cfg.stopBits === 'Custom'
    ? (Number(cfg.customStopBits) || 1)
    : (Number(cfg.stopBits) || 1);
  const parityErrorChar = cfg.parityErrorChar === 'Custom'
    ? (cfg.customParityErrorChar || "63 ('?')")
    : (cfg.parityErrorChar || "63 ('?')");
  return {
    baudRate,
    dataBits,
    parity: String(parity).toLowerCase(),
    stopBits,
    parityErrorChar,
    comPortLabel: cfg.comPortLabel || ''
  };
};

const formatSerialSummary = (cfg) => {
  const eff = getEffectiveSerialConfig(cfg);
  const pChar = eff.parity ? eff.parity.charAt(0).toUpperCase() : 'N';
  return `${eff.baudRate} ${eff.dataBits}${pChar}${eff.stopBits}`;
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

export default function MeterBodyPrintConsole({
  stageId = 9,
  stageTitle = 'Meter Box Body Print',
  lineType = 'Main Meter Assembly Line',
  stationId = 'Station-07',
  user = null,
  canManageWorkId: propCanManage = undefined,
  initialFormId = null,
  initialWorkForm = null
}) {
  const auth = useAuth?.() || {};
  const currentUser = user || auth.user;
  const rawRole = (currentUser?.role || '').toUpperCase().replace(/\s+/g, '_');
  const isSupervisor = rawRole === 'SUPERVISOR' || rawRole.includes('SUPERVISOR');
  const isQC = rawRole === 'QC' || rawRole.includes('QC') || rawRole.includes('QUALITY');
  const isAdmin = rawRole === 'ADMIN' || rawRole.includes('ADMIN') || rawRole.includes('IT');
  const isOperator = rawRole === 'OPERATOR' || (!isAdmin && !isSupervisor && !isQC);
  const hideProductionMetrics = false; // Production metrics are visible identically for Operator, QC Tester, and Supervisor

  // On /stages/:stageId execution console, Operator, Supervisor, and QC all use the operational console.
  // Work ID configuration is only enabled when explicitly requested via propCanManage={true}.
  const canManageWorkId = Boolean(propCanManage);
  const currentOperatorId = currentUser?.employee_id || currentUser?.user_name || currentUser?.name || '';
  const currentUserName = currentUser?.name
    ? `${currentUser.name} (${currentUser.employee_id || rawRole})`
    : (currentUser?.user_name || '');

  const [workForms, setWorkForms] = useState([]);
  const [activeFormId, setActiveFormId] = useState('');
  const [currentConfig, setCurrentConfig] = useState(DEFAULT_PRINT_SPECS);
  const [activeTab, setActiveTab] = useState('branding'); // 'branding' | 'identity' | 'specs' | 'compliance'
  const [viewMode, setViewMode] = useState('actual_print'); // Always open in Actual Print mode
  const [activeField, setActiveField] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Laser printing state: when user clicks Laser Print, wait for Laser Machine inputs (F1, F2, F3)
  const [isPrinting, setIsPrinting] = useState(false);
  const [isLaserActive, setIsLaserActive] = useState(false);
  const [laserQueryStatus, setLaserQueryStatus] = useState({ f1: false, f2: false, f3: false });
  const laserPollTimerRef = useRef(null);
  const [printProgress, setPrintProgress] = useState(0);
  const [showTerminal, setShowTerminal] = useState(false);
  const [printLogs, setPrintLogs] = useState([
    { id: 1, time: '10:14:02', msg: 'USB Port station calibrated. Ready for Work Orders.', status: 'INFO' },
    { id: 2, time: '10:15:30', msg: 'Laser source 20W Fiber Laser ready. Ready for Work Orders.', status: 'SUCCESS' }
  ]);
  const clearedLogKeysRef = useRef(new Set());
  const getLogKey = (l) => (l?.id ? String(l.id) : `${l?.time || ''}|${l?.msg || ''}`);
  const handleClearLogs = () => {
    printLogs.forEach((l) => {
      clearedLogKeysRef.current.add(getLogKey(l));
    });
    setPrintLogs([{
      id: Date.now(),
      time: new Date().toLocaleTimeString(),
      msg: 'Telemetry stream cleared.',
      status: 'INFO'
    }]);
  };

  // USB Port / Cable Connection & DLMS Reader State
  const [opticalStatus, setOpticalStatus] = useState({
    connected: false,
    port: null,
    baudRate: 9600,
    ports: [],
    friendlyName: null,
    source: 'client_webserial',
    tunnelId: null,
    checking: false
  });
  const [availableOpticalPorts, setAvailableOpticalPorts] = useState([]);
  const [selectedOpticalPort, setSelectedOpticalPort] = useState('');
  const [pairedPorts, setPairedPorts] = useState([]);
  const [selectedPortId, setSelectedPortId] = useState('');
  const manualDisconnectedRef = useRef(false);
  const opticalMissingCountRef = useRef(0);
  const laserMissingCountRef = useRef(0);
  const prevOpticalPortsSigRef = useRef(null);
  const prevLaserPortsSigRef = useRef(null);
  const opticalStatusRef = useRef(opticalStatus);
  opticalStatusRef.current = opticalStatus;
  const selectedOpticalPortRef = useRef(selectedOpticalPort);
  selectedOpticalPortRef.current = selectedOpticalPort;
  const [isReadingOptical, setIsReadingOptical] = useState(false);
  const [readMeterStatusMsg, setReadMeterStatusMsg] = useState(null);
  const [lastReadMeterData, setLastReadMeterData] = useState(null);
  const [showInsecureHelpModal, setShowInsecureHelpModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Laser Port Serial COM Port State
  const [laserStatus, setLaserStatus] = useState({
    connected: false,
    port: null,
    friendlyName: null,
    source: 'client_webserial',
    baudRate: 9600,
    ports: [],
    checking: false
  });
  const laserStatusRef = useRef(laserStatus);
  laserStatusRef.current = laserStatus;
  const [selectedLaserPort, setSelectedLaserPort] = useState(() => {
    try {
      const p = localStorage.getItem('stage9_laser_last_port') || '';
      const clean = extractPortKey(p) || p;
      return !isDummyPortName(clean) ? clean : '';
    } catch (_) {
      return '';
    }
  });
  const [availableLaserPorts, setAvailableLaserPorts] = useState([]);
  const [selectedLaserPortId, setSelectedLaserPortId] = useState(() => {
    try {
      const p = localStorage.getItem('stage9_laser_last_port');
      const clean = extractPortKey(p) || p;
      if (clean && !isDummyPortName(clean)) {
        return `laser_server_${clean}`;
      }
    } catch (_) { }
    return '';
  });

  const [isServerMachine, setIsServerMachine] = useState(() => unifiedHardwarePortManager.isServerMachine());
  const [pairedLaserPorts, setPairedLaserPorts] = useState([]);

  // COM Port Settings (Baud Rate, Data Bits, Parity, Stop Bits, Parity Error Char)
  const [usbSerialConfig, setUsbSerialConfig] = useState(() => {
    try {
      const saved = localStorage.getItem('stage9_optical_serial_config');
      if (saved) {
        const parsed = JSON.parse(saved);
        delete parsed.comPortLabel;
        return { ...DEFAULT_SERIAL_CONFIG, ...parsed, comPortLabel: '' };
      }
    } catch (_) { }
    return { ...DEFAULT_SERIAL_CONFIG, comPortLabel: '' };
  });

  const [laserSerialConfig, setLaserSerialConfig] = useState(() => {
    try {
      const saved = localStorage.getItem('stage9_laser_serial_config');
      if (saved) {
        const parsed = JSON.parse(saved);
        delete parsed.comPortLabel;
        return { ...DEFAULT_SERIAL_CONFIG, ...parsed, comPortLabel: '' };
      }
    } catch (_) { }
    return { ...DEFAULT_SERIAL_CONFIG, comPortLabel: '' };
  });

  const [showUsbSettings, setShowUsbSettings] = useState(false);
  const [showLaserSettings, setShowLaserSettings] = useState(false);
  const [showPcbSettings, setShowPcbSettings] = useState(false);

  // PCB Port Serial COM Port State & Automated Handshake State
  const [pcbStatus, setPcbStatus] = useState({
    connected: false,
    port: null,
    friendlyName: null,
    source: 'disconnected',
    baudRate: 9600,
    checking: false
  });
  const pcbStatusRef = useRef(pcbStatus);
  pcbStatusRef.current = pcbStatus;
  const [selectedPcbPort, setSelectedPcbPort] = useState(() => {
    try {
      const p = localStorage.getItem('stage9_pcb_last_port') || '';
      const clean = extractPortKey(p) || p;
      return !isDummyPortName(clean) ? clean : '';
    } catch (_) {
      return '';
    }
  });
  const [pcbSerialConfig, setPcbSerialConfig] = useState(() => {
    try {
      const saved = localStorage.getItem('stage9_pcb_serial_config');
      if (saved) {
        const parsed = JSON.parse(saved);
        delete parsed.comPortLabel;
        return { ...DEFAULT_SERIAL_CONFIG, ...parsed, comPortLabel: '' };
      }
    } catch (_) { }
    return { ...DEFAULT_SERIAL_CONFIG, comPortLabel: '' };
  });
  const [pcbPortOptions, setPcbPortOptions] = useState([]);
  // PCB Flow States: 'DISCONNECTED' | 'WAITING_PORTS' | 'INIT_STATUS' | 'INIT_PREPARE' | 'WAIT_READY' | 'WAIT_10S' | 'READING_METER' | 'PRINTING'
  const [pcbFlowState, setPcbFlowState] = useState('DISCONNECTED');
  const pcbFlowStateRef = useRef(pcbFlowState);
  pcbFlowStateRef.current = pcbFlowState;
  const [pcbWaitSeconds, setPcbWaitSeconds] = useState(0);
  const [pcbControllerAck, setPcbControllerAck] = useState(false);
  const pcbWaitTimerRef = useRef(null);
  const pcbReadRetryTimerRef = useRef(null);

  const clearPcbReadRetryTimer = () => {
    if (pcbReadRetryTimerRef.current) {
      clearTimeout(pcbReadRetryTimerRef.current);
      pcbReadRetryTimerRef.current = null;
    }
  };

  const updateUsbConfig = (key, value) => {
    setUsbSerialConfig(prev => {
      const updated = { ...prev, [key]: value };
      try { localStorage.setItem('stage9_optical_serial_config', JSON.stringify(updated)); } catch (_) { }
      return updated;
    });
  };

  const updateLaserConfig = (key, value) => {
    setLaserSerialConfig(prev => {
      const updated = { ...prev, [key]: value };
      try { localStorage.setItem('stage9_laser_serial_config', JSON.stringify(updated)); } catch (_) { }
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

  // Unified options for Optical and Laser Ports using local Device Manager ports
  const [opticalPortOptions, setOpticalPortOptions] = useState([]);
  const [laserPortOptions, setLaserPortOptions] = useState([]);

  const refreshHardwarePortOptions = async () => {
    try {
      const optState = opticalStatusRef.current;
      const lasState = laserStatusRef.current;
      const pcbState = pcbStatusRef.current;
      const optList = await unifiedHardwarePortManager.getAvailablePorts(
        'optical',
        9,
        lasState?.connected ? lasState.port : (pcbState?.connected ? pcbState.port : null),
        optState?.connected ? optState.port : null
      );
      setOpticalPortOptions(optList);
      const lasList = await unifiedHardwarePortManager.getAvailablePorts(
        'laser',
        9,
        optState?.connected ? optState.port : (pcbState?.connected ? pcbState.port : null),
        lasState?.connected ? lasState.port : null
      );
      setLaserPortOptions(lasList);
      const pcbList = await unifiedHardwarePortManager.getAvailablePorts(
        'pcb',
        9,
        optState?.connected ? optState.port : (lasState?.connected ? lasState.port : null),
        pcbState?.connected ? pcbState.port : null
      );
      setPcbPortOptions(pcbList);
    } catch (_) { }
  };

  useEffect(() => {
    refreshHardwarePortOptions();
    const unsub = unifiedHardwarePortManager.setupHardwareListeners(() => {
      refreshHardwarePortOptions();
    });
    return () => unsub();
  }, [opticalStatus.connected, opticalStatus.port, laserStatus.connected, laserStatus.port, pcbStatus.connected, pcbStatus.port, activePortLocks]);

  // Watch for Device Manager unplugs across Local Hardware Agent & WebSerial
  useEffect(() => {
    let mounted = true;
    const unsubDisconnect = unifiedHardwarePortManager.setupDisconnectWatcher('all', (role, portName, reason) => {
      if (!mounted) return;
      if (role === 'laser') {
        handleHardwareLaserDisconnection(`${portName || 'Laser Port'} removed from Device Manager.`);
      } else if (role === 'pcb') {
        handleHardwarePcbDisconnection(`${portName || 'PCB Port'} removed from Device Manager.`);
      } else if (role === 'optical') {
        handleHardwareDisconnection(`${portName || 'Optical Port'} removed from Device Manager.`, false);
      }
      refreshHardwarePortOptions();
    });

    return () => {
      mounted = false;
      unsubDisconnect();
    };
  }, []);

  // Keep Optical dropdown selection pointing to a valid detected port when disconnected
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
  }, [opticalPortOptions, selectedOpticalPort, opticalStatus.connected]);

  // Keep Laser dropdown selection pointing to a valid detected port when disconnected
  useEffect(() => {
    if (laserStatus.connected) return;
    const valid = laserPortOptions.filter(o => !o.isTaken);
    const currentMatches = valid.some(o => o.value === selectedLaserPort);
    if (!currentMatches && valid.length > 0) {
      setSelectedLaserPort(valid[0].value);
      setSelectedLaserPortId(valid[0].value);
    } else if (valid.length === 0) {
      setSelectedLaserPort('');
      setSelectedLaserPortId('');
    }
  }, [laserPortOptions, selectedLaserPort, laserStatus.connected]);

  // Direct connect handler for Optical Port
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
        stageId: 9,
        stageName: 'Stage 9',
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
        checking: false
      });
      setShowUsbSettings(false);
    } catch (err) {
      setOpticalStatus(prev => ({ ...prev, connected: false, checking: false }));
      showErrorAlert('Optical Port Connection Failed', err.message);
    }
  };

  // Direct connect handler for Laser Port
  const handleDirectConnectLaser = async () => {
    if (laserStatus.checking) return;
    const targetPort = selectedLaserPort || (laserPortOptions.find(o => !o.isTaken)?.value);
    if (!targetPort) {
      if (!unifiedHardwarePortManager.isServerMachine()) {
        try {
          const paired = await unifiedHardwarePortManager.pairNewPort('laser');
          if (paired) {
            setSelectedLaserPort(paired.friendlyName);
            setSelectedLaserPortId(paired.friendlyName);
            await refreshHardwarePortOptions();
            return await handleDirectConnectLaser();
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
    setLaserStatus(prev => ({ ...prev, checking: true }));
    try {
      const res = await unifiedHardwarePortManager.connectPort({
        role: 'laser',
        portName: targetPort,
        stageId: 9,
        stageName: 'Stage 9',
        portType: 'Laser Port',
        config: laserSerialConfig
      });
      setSelectedLaserPort(res.portName);
      setSelectedLaserPortId(res.portName);
      setLaserStatus({
        connected: true,
        port: res.portName,
        friendlyName: res.portName,
        baudRate: laserSerialConfig.baudRate,
        source: res.source || 'client_webserial',
        checking: false
      });
      setShowLaserSettings(false);
    } catch (err) {
      setLaserStatus(prev => ({ ...prev, connected: false, checking: false }));
      showErrorAlert('Laser Port Connection Failed', err.message);
    }
  };

  const handleToggleLaserConnection = async () => {
    if (laserStatus.connected) {
      await handleDisconnectLaserPort();
    } else {
      await handleDirectConnectLaser();
    }
  };

  // Direct connect / disconnect handlers for PCB Port
  const handleDirectConnectPcb = async () => {
    if (pcbStatus.checking) return;
    const targetPort = selectedPcbPort || (pcbPortOptions.find(o => !o.isTaken)?.value);
    if (!targetPort) {
      if (!unifiedHardwarePortManager.isServerMachine()) {
        try {
          const paired = await unifiedHardwarePortManager.pairNewPort('pcb');
          if (paired) {
            setSelectedPcbPort(paired.friendlyName);
            await refreshHardwarePortOptions();
            return await handleDirectConnectPcb();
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
    setPcbStatus(prev => ({ ...prev, checking: true }));
    try {
      const res = await unifiedHardwarePortManager.connectPort({
        role: 'pcb',
        portName: targetPort,
        stageId: 9,
        stageName: 'Stage 9',
        portType: 'PCB Port',
        config: pcbSerialConfig
      });
      setSelectedPcbPort(res.portName);
      setPcbStatus({
        connected: true,
        port: res.portName,
        friendlyName: res.portName,
        baudRate: pcbSerialConfig.baudRate,
        source: res.source || 'client_webserial',
        checking: false
      });
      setShowPcbSettings(false);
    } catch (err) {
      setPcbStatus(prev => ({ ...prev, connected: false, checking: false }));
      showErrorAlert('PCB Port Connection Failed', err.message);
    }
  };

  const handleDisconnectPcbPort = async () => {
    if (pcbWaitTimerRef.current) {
      clearInterval(pcbWaitTimerRef.current);
      pcbWaitTimerRef.current = null;
    }
    setPcbWaitSeconds(0);
    setPcbControllerAck(false);
    setPcbFlowState('DISCONNECTED');
    try {
      await unifiedHardwarePortManager.disconnectPort({
        role: 'pcb',
        portName: pcbStatusRef.current?.port || selectedPcbPort,
        stageId: 9
      });
    } catch (_) { }
    setPcbStatus({
      connected: false,
      port: null,
      friendlyName: null,
      source: 'disconnected',
      baudRate: pcbSerialConfig.baudRate,
      checking: false
    });
  };

  // Hardware unplug disconnection handler for PCB Port (preserves manual_disconnect=false)
  const handleHardwarePcbDisconnection = async (reason = 'PCB Port disconnected.', isUserInitiated = false) => {
    const prevPcbPort = pcbStatusRef.current?.port || selectedPcbPort;
    if (pcbWaitTimerRef.current) {
      clearInterval(pcbWaitTimerRef.current);
      pcbWaitTimerRef.current = null;
    }
    setPcbWaitSeconds(0);
    setPcbControllerAck(false);
    setPcbFlowState('DISCONNECTED');
    try {
      if (pcbWebSerialService.connected || pcbWebSerialService.port) {
        await pcbWebSerialService.disconnect();
      }
    } catch (_) { }
    if (prevPcbPort) {
      hardwarePortLockService.releaseLock(prevPcbPort, 9);
    }
    try {
      if (isUserInitiated) {
        localStorage.setItem('stage9_pcb_was_connected', 'false');
        localStorage.setItem('stage9_pcb_manual_disconnect', 'true');
      }
    } catch (_) { }
    setPcbStatus({
      connected: false,
      port: null,
      friendlyName: null,
      source: 'disconnected',
      baudRate: pcbSerialConfig.baudRate,
      checking: false
    });
    setPrintLogs(prev => [
      { id: Date.now(), time: new Date().toLocaleTimeString(), msg: `[HARDWARE] ${reason}`, status: 'WARNING' },
      ...prev
    ]);
  };

  const handleTogglePcbConnection = async () => {
    if (pcbStatus.connected) {
      await handleDisconnectPcbPort();
    } else {
      await handleDirectConnectPcb();
    }
  };

  const handleResetPcbPorts = async () => {
    const prevPort = pcbStatusRef.current?.port || selectedPcbPort;
    if (pcbStatusRef.current?.connected) {
      await handleDisconnectPcbPort();
    }
    await unifiedHardwarePortManager.resetAllPorts({
      role: 'pcb',
      portName: prevPort,
      stageId: 9
    });
    setSelectedPcbPort('');
    setPcbPortOptions([]);
    await refreshHardwarePortOptions();
  };

  const isEmptyValue = (val) => {
    if (!val) return true;
    const str = String(val).trim();
    return str.length === 0 || str === '-' || str.toLowerCase() === 'null' || str.toLowerCase() === 'undefined';
  };

  // Missing fields in the currently active/loaded meter
  const missingMeterFields = (() => {
    const missing = [];
    const s = lastReadMeterData?.serialNo ?? currentConfig?.serialNo;
    const i = lastReadMeterData?.imeiNo ?? currentConfig?.imei;
    let n = lastReadMeterData?.nicSrNo ?? currentConfig?.nicsrno;
    if (n && n === `NIC-${s}`) n = '';

    if (isEmptyValue(s)) missing.push('Serial No');
    if (isEmptyValue(i)) missing.push('IMEI No');
    if (isEmptyValue(n)) missing.push('NIC Sr. No');
    return missing;
  })();

  const hasAllThreeNumbers = Boolean(
    lastReadMeterData &&
    !isEmptyValue(lastReadMeterData.serialNo) &&
    !isEmptyValue(lastReadMeterData.imeiNo) &&
    !isEmptyValue(lastReadMeterData.nicSrNo) &&
    lastReadMeterData.nicSrNo !== `NIC-${lastReadMeterData.serialNo}` &&
    missingMeterFields.length === 0
  );

  const isMeterAlreadyPrinted = Boolean(
    lastReadMeterData?.isAlreadyPrinted ||
    lastReadMeterData?.print === 'printed' ||
    lastReadMeterData?.print === 'PRINTED' ||
    lastReadMeterData?.printStatus === 'PRINTED'
  );

  // Meter reading workflow: Laser Print is allowed ONLY IF:
  // 1. A meter reading has been completed or demo meter is loaded
  // 2. Serial No, IMEI No, and NIC Sr. No are ALL 3 present (none missing!)
  // 3. For real meters: successfully persisted in PostgreSQL (savedToDb === true)
  // 4. Print status is NOT printed (print is null / unprinted)
  // 5. Optical cable is connected (or demo mode) and not currently reading
  const hasValidMeterData = Boolean(
    lastReadMeterData &&
    (lastReadMeterData.isDemo || (lastReadMeterData.savedToDb !== false && lastReadMeterData.recordId)) &&
    !lastReadMeterData.isIncomplete &&
    hasAllThreeNumbers &&
    !isMeterAlreadyPrinted &&
    !isReadingOptical
  );

  // Meter read is incomplete if real data was read but is missing required fields or not saved to DB
  const isIncompleteRead = Boolean(
    lastReadMeterData && !lastReadMeterData.isDemo && (
      lastReadMeterData.isIncomplete ||
      lastReadMeterData.savedToDb === false ||
      !lastReadMeterData.recordId ||
      !hasAllThreeNumbers
    )
  );

  // When all 3 data are read & saved to DB (hasValidMeterData === true), DISABLE Read Meter.
  // When read data is incomplete (isIncompleteRead === true), operator must click Reset to re-enable Read Meter.
  // When PCB Port is connected, Read Meter is ONLY enabled after "machine is ready" + 10s wait completes (pcbFlowState === 'READING_METER').
  const isPcbReadLocked = Boolean(
    pcbStatus.connected && pcbFlowState !== 'READING_METER'
  );

  const isReadMeterDisabled = Boolean(
    !opticalStatus.connected ||
    isReadingOptical ||
    !activeFormId ||
    activeFormId === 'UNASSIGNED' ||
    hasValidMeterData ||
    isIncompleteRead ||
    isPcbReadLocked
  );

  // Reset handler: removes old read meter data, resets config, hides Reset button, and re-enables Read Meter
  const handleResetIncompleteRead = () => {
    setLastReadMeterData(null);
    laserWebSerialService.setActiveMeter(null);
    setReadMeterStatusMsg(null);
    setCurrentConfig(prev => ({
      ...prev,
      recordId: null,
      serialNo: '',
      imei: '',
      deviceNo: '',
      nicsrno: ''
    }));
  };

  useEffect(() => {
    if (!readMeterStatusMsg) return undefined;
    const timer = setTimeout(() => {
      setReadMeterStatusMsg(null);
    }, 5000);
    return () => clearTimeout(timer);
  }, [readMeterStatusMsg]);

  // Listen for Laser Session events & clean up polling on unmount
  useEffect(() => {
    const unsub = laserWebSerialService.onSession((sessionData) => {
      if (sessionData) {
        setIsLaserActive(Boolean(sessionData.isLaserActive));
        if (sessionData.sent) {
          setLaserQueryStatus(sessionData.sent);
        }
      }
    });
    return () => {
      unsub();
      if (laserPollTimerRef.current) {
        clearInterval(laserPollTimerRef.current);
      }
    };
  }, []);
  const [savedMeterRecords, setSavedMeterRecords] = useState([]);
  const [operatorCompletedCount, setOperatorCompletedCount] = useState(null);
  const [batchCompletedCount, setBatchCompletedCount] = useState(null);
  const [dbTargetQuantity, setDbTargetQuantity] = useState(null);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [recordsPage, setRecordsPage] = useState(1);
  const [recordsPageSize, setRecordsPageSize] = useState(5);

  // Sort records so the LAST (most recent) data is shown on TOP
  const sortedMeterRecords = React.useMemo(() => {
    if (!Array.isArray(savedMeterRecords)) return [];
    return [...savedMeterRecords].sort((a, b) => {
      // 1. By created_at timestamp descending (latest first)
      const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
      if (timeB !== timeA) return timeB - timeA;
      // 2. By ID descending (newest ID on top)
      const idA = Number(a.id) || 0;
      const idB = Number(b.id) || 0;
      if (idB !== idA) return idB - idA;
      return 0;
    });
  }, [savedMeterRecords]);

  const totalPages = Math.max(1, Math.ceil(sortedMeterRecords.length / recordsPageSize));
  const paginatedRecords = sortedMeterRecords.slice(
    (recordsPage - 1) * recordsPageSize,
    recordsPage * recordsPageSize
  );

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
      const res = await stage09Service.getOpticalStatus({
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
        setOpticalStatus(prev => {
          const prevKey = extractPortKey(prev.port);
          const stillConnected = Boolean(
            prev.connected &&
            detectedPorts.some(p => {
              const pKey = extractPortKey(p.path);
              return p.path === prev.port || (prevKey && pKey && pKey === prevKey);
            })
          );
          return {
            ...prev,
            connected: stillConnected,
            ports: detectedPorts,
            checking: false
          };
        });

        if (detectedPorts.length > 0 && (!selectedOpticalPort || isDummyPortName(selectedOpticalPort))) {
          let savedPort = null;
          try {
            savedPort = localStorage.getItem('stage9_optical_last_port');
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
        // Remote laptop: hide server ports completely!
        setAvailableOpticalPorts([]);
        const localPaired = await refreshPairedPorts();
        setOpticalStatus(prev => {
          const isInvalidServerConn = prev.source === 'server';
          const isLocalAgentConn = prev.source === 'local_agent' && prev.connected;
          const isClientConn = prev.source === 'client_webserial' && prev.connected && webSerialService.port;
          return {
            ...prev,
            connected: isInvalidServerConn ? false : Boolean(isLocalAgentConn || isClientConn),
            source: isInvalidServerConn ? null : prev.source,
            tunnelId: isInvalidServerConn ? null : prev.tunnelId,
            checking: false,
            ports: localPaired
          };
        });

        if (localPaired.length > 0 && (!selectedPortId || selectedPortId.startsWith('server_'))) {
          setSelectedPortId('paired_0');
          setSelectedOpticalPort(localPaired[0].friendlyName);
        } else if (localPaired.length === 0 && (!selectedPortId || selectedPortId.startsWith('server_'))) {
          setSelectedPortId('__pair_new__');
          setSelectedOpticalPort('');
        }

        if (isExplicitCheck && localPaired.length === 0) {
          showErrorAlert('USB Port Not Detected', 'No COM port detected on this computer. Please plug the Optical Cable directly into this laptop/PC.');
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

  const refreshPairedLaserPorts = async (overrideLabel = null) => {
    if (laserWebSerialService.hasNativeSerial()) {
      try {
        const label = overrideLabel !== null ? overrideLabel : (laserSerialConfig?.comPortLabel || '');
        const list = await laserWebSerialService.getPairedPorts(label);
        const filtered = (list || []).filter(p => !isDummyPortName(p.friendlyName));
        setPairedLaserPorts(filtered);
        return filtered;
      } catch (e) {
        return [];
      }
    }
    return [];
  };

  // Connect to local server COM port after testing physical communication
  const handleConnectServerPort = async (portPath, isSilent = false) => {
    manualDisconnectedRef.current = false;
    const targetKey = extractPortKey(portPath);

    // Prevent connecting to the same COM port that Laser Port is currently using
    if (laserStatus.connected && laserStatus.port && extractPortKey(laserStatus.port) === targetKey) {
      if (!isSilent) {
        showErrorAlert(
          'Port Already in Use',
          `COM port ${targetKey} is already connected to Laser Port. Please select a different COM port for USB Port.`
        );
      }
      setOpticalStatus(prev => ({ ...prev, checking: false }));
      return false;
    }

    setOpticalStatus(prev => ({ ...prev, checking: true }));

    try {
      const eff = getEffectiveSerialConfig(usbSerialConfig);
      const res = await stage09Service.connectOpticalPort({
        port: portPath,
        baudRate: eff.baudRate,
        dataBits: eff.dataBits,
        parity: eff.parity,
        stopBits: eff.stopBits,
        parityErrorChar: eff.parityErrorChar
      });
      if (res && res.success && res.connected) {
        try {
          localStorage.setItem('stage9_optical_was_connected', 'true');
          localStorage.setItem('stage9_optical_last_port', res.port || portPath);
          localStorage.setItem('stage9_optical_source', 'server');
          localStorage.setItem('stage9_optical_manual_disconnect', 'false');
        } catch (_) { }

        const summary = formatSerialSummary(usbSerialConfig);
        setOpticalStatus({
          connected: true,
          port: res.port || portPath,
          baudRate: eff.baudRate,
          ports: availableOpticalPorts.length > 0 ? availableOpticalPorts : (res.ports || []),
          friendlyName: `${res.friendlyName || res.port || portPath} (${summary})`,
          source: 'server',
          tunnelId: null,
          checking: false
        });
        setSelectedOpticalPort(res.port || portPath);
        setSelectedPortId(`server_${res.port || portPath}`);
        setShowUsbSettings(false);
        setPrintLogs(prev => [
          {
            id: Date.now(),
            time: new Date().toLocaleTimeString(),
            msg: `Connected to USB Port on ${res.friendlyName || res.port || portPath} @ ${summary}. Ready to scan!`,
            status: 'SUCCESS'
          },
          ...prev
        ]);
        return true;
      } else {
        try {
          localStorage.setItem('stage9_optical_was_connected', 'false');
        } catch (_) { }
        setOpticalStatus(prev => ({ ...prev, connected: false, checking: false }));
        const errMsg = res?.message || 'Optical Port Not Detected. Please check physical cable connection.';
        if (!isSilent) {
          showErrorAlert('Optical Port Not Detected', errMsg);
        }
        setPrintLogs(prev => [
          {
            id: Date.now(),
            time: new Date().toLocaleTimeString(),
            msg: `[ERROR] Optical Port Not Detected: ${errMsg}`,
            status: 'ERROR'
          },
          ...prev
        ]);
        return false;
      }
    } catch (err) {
      try {
        localStorage.setItem('stage9_optical_was_connected', 'false');
      } catch (_) { }
      setOpticalStatus(prev => ({ ...prev, connected: false, checking: false }));
      if (!isSilent) {
        showErrorAlert('Optical Port Connection Error', err.message || 'Error connecting to Optical Port.');
      }
      return false;
    }
  };

  // Check laser machine serial COM status and scan available hardware ports
  const checkLaserStatus = async (isExplicitCheck = false) => {
    try {
      const devId = webSerialService.deviceId;
      const res = await stage09Service.getLaserStatus({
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
        setAvailableLaserPorts(detectedPorts);

        const isConnected = Boolean(res && res.connected);
        const rawPort = res?.port;
        const activePort = rawPort ? (extractPortKey(rawPort) || rawPort) : null;

        setLaserStatus(prev => {
          if ((prev.source === 'client_webserial' || prev.source === 'local_agent') && prev.connected) {
            return { ...prev, ports: detectedPorts, checking: false };
          }
          const summary = formatSerialSummary(laserSerialConfig);
          const friendly = isConnected
            ? (res.friendlyName || (activePort ? `Laser COM (${activePort}) (${summary})` : null))
            : null;
          return {
            ...prev,
            connected: isConnected,
            port: isConnected ? activePort : null,
            friendlyName: friendly,
            ports: detectedPorts,
            checking: false
          };
        });

        const portIsPresent = activePort && detectedPorts.some(p => extractPortKey(p.path) === extractPortKey(activePort));
        if (!isConnected && !portIsPresent) {
          try { localStorage.setItem('stage9_laser_was_connected', 'false'); } catch (_) { }
        }

        if (detectedPorts.length > 0 && (!selectedLaserPort || isDummyPortName(selectedLaserPort))) {
          let savedPort = null;
          try {
            savedPort = localStorage.getItem('stage9_laser_last_port');
          } catch (_) { }
          const matched = savedPort && !isDummyPortName(savedPort) && detectedPorts.find(p => p.path && p.path.toLowerCase() === savedPort.toLowerCase());
          const chosen = (matched || detectedPorts[0]).path;
          setSelectedLaserPort(chosen);
          setSelectedLaserPortId(`laser_server_${chosen}`);
        }

        if (isExplicitCheck && !isConnected && detectedPorts.length === 0) {
          showErrorAlert('No Laser Port Detected', 'No COM ports detected on Server PC for laser machine. Please verify USB/Serial cable connection.');
        }
      } else {
        const localPaired = await refreshPairedLaserPorts();
        setLaserStatus(prev => ({
          ...prev,
          checking: false,
          ports: localPaired
        }));

        const freeLaserPort = localPaired.find(p => !p.isUsedByOptical && (!webSerialService?.port || webSerialService.port !== p.port));
        const freeIdx = freeLaserPort ? localPaired.indexOf(freeLaserPort) : -1;

        if (freeIdx >= 0 && (!selectedLaserPortId || selectedLaserPortId.startsWith('laser_server_'))) {
          setSelectedLaserPortId(`laser_paired_${freeIdx}`);
          setSelectedLaserPort(localPaired[freeIdx].friendlyName);
        } else if (freeIdx < 0 && (!selectedLaserPortId || selectedLaserPortId.startsWith('laser_server_'))) {
          setSelectedLaserPortId('__laser_pair_new__');
          setSelectedLaserPort('');
        }
      }
    } catch (err) {
      console.warn('Error checking laser port status:', err);
      setLaserStatus(prev => ({ ...prev, connected: false, port: null, friendlyName: null, checking: false }));
      try { localStorage.setItem('stage9_laser_was_connected', 'false'); } catch (_) { }
      if (isExplicitCheck) {
        showErrorAlert('Laser Port Error', 'Unable to check laser port: ' + (err.message || 'Error'));
      }
    }
  };

  // Connect to Laser Machine via Web Serial on this laptop
  const handleConnectLaser = async (targetPortInstance = null, forceNewChooser = false) => {
    setLaserStatus(prev => ({ ...prev, checking: true }));
    try {
      const eff = {
        ...getEffectiveSerialConfig(laserSerialConfig),
        stageId: 9,
        stageName: 'Stage 9',
        portType: 'Laser Port',
        comPortLabel: selectedLaserPort || laserSerialConfig?.comPortLabel || ''
      };
      let res = null;
      if (forceNewChooser) {
        res = await laserWebSerialService.requestPortAndConnect(eff);
      } else if (targetPortInstance) {
        if ((webSerialService?.port === targetPortInstance && webSerialService?.connected) || (targetPortInstance.readable !== null && laserWebSerialService.port !== targetPortInstance)) {
          // If port is already used by Optical Port, prompt device picker to choose Laser cable
          res = await laserWebSerialService.requestPortAndConnect(eff);
        } else {
          res = await laserWebSerialService.connectPort(targetPortInstance, eff);
        }
      } else {
        const list = await laserWebSerialService.getPairedPorts();
        const freePort = list.find(p => !p.isUsedByOptical && (!webSerialService?.port || webSerialService.port !== p.port) && (!p.port.readable || laserWebSerialService.port === p.port));
        if (freePort) {
          res = await laserWebSerialService.connectPort(freePort.port, eff);
        } else {
          res = await laserWebSerialService.requestPortAndConnect(eff);
        }
      }

      if (res && res.success) {
        try {
          localStorage.setItem('stage9_laser_was_connected', 'true');
          localStorage.setItem('stage9_laser_last_port', res.portName);
          localStorage.setItem('stage9_laser_source', 'client_webserial');
          localStorage.setItem('stage9_laser_manual_disconnect', 'false');
        } catch (_) { }

        const summary = formatSerialSummary(laserSerialConfig);
        const refreshedList = await laserWebSerialService.getPairedPorts();
        const filtered = (refreshedList || []).filter(p => !isDummyPortName(p.friendlyName));
        setPairedLaserPorts(filtered);
        const newIdx = filtered.findIndex(p => p.port === laserWebSerialService.port);
        setSelectedLaserPortId(newIdx >= 0 ? `laser_paired_${newIdx}` : 'laser_paired_0');
        setSelectedLaserPort(res.portName);

        setLaserStatus({
          connected: true,
          port: res.portName,
          friendlyName: `${res.portName} (${summary})`,
          baudRate: eff.baudRate,
          source: 'client_webserial',
          ports: availableLaserPorts,
          checking: false
        });

        if (lastReadMeterData) {
          laserWebSerialService.setActiveMeter(lastReadMeterData);
        }

        setShowLaserSettings(false);
        return true;
      }
    } catch (err) {
      setLaserStatus(prev => ({ ...prev, connected: false, checking: false }));
      const isUserCancel = err.message && (err.message.includes('No serial port selected') || err.message.includes('NotFoundError'));
      if (!isUserCancel) {
        showErrorAlert('Laser Connection Failed', err.message || 'Unable to connect to Laser port.');
      }
      return false;
    }
  };

  // Connect to Laser Machine on server COM port
  const handleConnectServerLaserPort = async (portPath) => {
    const targetKey = extractPortKey(portPath);

    // Prevent connecting to the same COM port that USB Port is currently using
    if (opticalStatus.connected && opticalStatus.port && extractPortKey(opticalStatus.port) === targetKey) {
      showErrorAlert(
        'Port Already in Use',
        `COM port ${targetKey} is already connected to USB Port. Please select a different COM port for Laser Port.`
      );
      setLaserStatus(prev => ({ ...prev, checking: false }));
      return false;
    }

    setLaserStatus(prev => ({ ...prev, checking: true }));
    try {
      const cleanPath = targetKey || portPath;
      const eff = getEffectiveSerialConfig(laserSerialConfig);
      const res = await stage09Service.connectLaserPort({
        port: cleanPath,
        baudRate: eff.baudRate,
        dataBits: eff.dataBits,
        parity: eff.parity,
        stopBits: eff.stopBits,
        parityErrorChar: eff.parityErrorChar,
        deviceId: webSerialService.deviceId,
        tunnelId: opticalStatus.tunnelId
      });
      if (res && res.success && res.connected) {
        const connectedPort = res.port ? (extractPortKey(res.port) || res.port) : cleanPath;
        try {
          localStorage.setItem('stage9_laser_was_connected', 'true');
          localStorage.setItem('stage9_laser_last_port', connectedPort);
          localStorage.setItem('stage9_laser_source', 'server');
          localStorage.setItem('stage9_laser_manual_disconnect', 'false');
        } catch (_) { }

        const summary = formatSerialSummary(laserSerialConfig);
        setLaserStatus({
          connected: true,
          port: connectedPort,
          friendlyName: `Laser COM (${connectedPort}) (${summary})`,
          baudRate: eff.baudRate,
          source: 'server',
          ports: availableLaserPorts,
          checking: false
        });
        setSelectedLaserPort(connectedPort);
        setSelectedLaserPortId(`laser_server_${connectedPort}`);
        setShowLaserSettings(false);

        setPrintLogs(prev => [
          {
            id: Date.now(),
            time: new Date().toLocaleTimeString(),
            msg: `Laser Machine COM port connected on ${res.friendlyName || res.port || portPath} @ ${summary}. Ready for laser printing!`,
            status: 'SUCCESS'
          },
          ...prev
        ]);
        return true;
      } else {
        setLaserStatus(prev => ({ ...prev, connected: false, checking: false }));
        showErrorAlert('Connection Failed', res?.message || 'Could not connect to Laser Machine serial port.');
        return false;
      }
    } catch (err) {
      setLaserStatus(prev => ({ ...prev, connected: false, checking: false }));
      showErrorAlert('Laser Port Connection Error', err.message || 'Error connecting to Laser Machine.');
      return false;
    }
  };

  // Disconnect Laser Machine Serial Port (Web Serial or server)
  const handleDisconnectLaserPort = async () => {
    setLaserStatus(prev => ({ ...prev, checking: true }));
    try {
      if (laserStatus.source === 'client_webserial' || laserStatus.source === 'local_agent') {
        await laserWebSerialService.disconnect();
      } else {
        await stage09Service.disconnectLaserPort();
      }
      try {
        localStorage.setItem('stage9_laser_was_connected', 'false');
        localStorage.setItem('stage9_laser_manual_disconnect', 'true');
      } catch (_) { }
      setLaserStatus(prev => ({ ...prev, connected: false, port: null, friendlyName: null, checking: false }));
      setPrintLogs(prev => [
        {
          id: Date.now(),
          time: new Date().toLocaleTimeString(),
          msg: `Laser Machine port disconnected.`,
          status: 'INFO'
        },
        ...prev
      ]);
    } catch (err) {
      setLaserStatus(prev => ({ ...prev, connected: false, checking: false }));
    }
  };

  // Hardware unplug disconnection handler for Laser Port
  const handleHardwareLaserDisconnection = async (reason = 'Laser Port disconnected.', isUserInitiated = false) => {
    const prevLaserPort = laserStatusRef.current?.port || selectedLaserPort;
    try {
      if (laserWebSerialService.port || laserWebSerialService.isLocalAgent || laserWebSerialService.connected) {
        await laserWebSerialService.disconnect();
      }
    } catch (_) { }
    try {
      await stage09Service.disconnectLaserPort();
    } catch (_) { }
    if (prevLaserPort) {
      hardwarePortLockService.releaseLock(prevLaserPort);
    }
    try {
      if (isUserInitiated) {
        localStorage.setItem('stage9_laser_was_connected', 'false');
        localStorage.setItem('stage9_laser_manual_disconnect', 'true');
      }
    } catch (_) { }
    setLaserStatus(prev => ({ ...prev, connected: false, port: null, friendlyName: null, source: null, checking: false }));
    setPrintLogs(prev => [
      {
        id: Date.now(),
        time: new Date().toLocaleTimeString(),
        msg: `[HARDWARE] ${reason}`,
        status: 'WARNING'
      },
      ...prev
    ]);
    await refreshHardwarePortOptions();
  };

  // Optional simulation helper to test Laser F1/F2/F3 handshake
  const handleSimulateLaserAsk = async (command = 'ALL') => {
    try {
      const res = await stage09Service.simulateLaserAsk({ command });
      if (res && res.success) {
        setPrintLogs(prev => [
          {
            id: Date.now(),
            time: new Date().toLocaleTimeString(),
            msg: `[TEST SIMULATION] Sent test query ${command} to Laser Serial handler.`,
            status: 'INFO'
          },
          ...prev
        ]);
      }
    } catch (err) {
      console.warn('Simulation error:', err);
    }
  };

  // Connect Optical Port: connects browser Web Serial on this laptop or local server COM port
  const handleConnectCable = async (targetPortInstance = null, forceNewChooser = false, isSilent = false) => {
    manualDisconnectedRef.current = false;
    setOpticalStatus(prev => ({ ...prev, checking: true }));

    // 1. Try local laptop Web Serial if supported natively (e.g. Chrome flag set or HTTPS)
    if (webSerialService.hasNativeSerial()) {
      try {
        const eff = {
          ...getEffectiveSerialConfig(usbSerialConfig),
          stageId: 9,
          stageName: 'Stage 9',
          portType: 'Optical Port',
          comPortLabel: selectedOpticalPort || usbSerialConfig?.comPortLabel || ''
        };
        let res = null;
        if (forceNewChooser) {
          res = await webSerialService.requestPortAndConnect(currentOperatorId, eff);
        } else if (targetPortInstance) {
          if ((laserWebSerialService?.port === targetPortInstance && laserWebSerialService?.connected) || (targetPortInstance.readable !== null && webSerialService.port !== targetPortInstance)) {
            // Port already in use by Laser Port, prompt picker for Optical Cable
            res = await webSerialService.requestPortAndConnect(currentOperatorId, eff);
          } else {
            res = await webSerialService.connectPort(targetPortInstance, currentOperatorId, eff);
          }
        } else {
          const list = await webSerialService.getPairedPorts();
          const freePort = list.find(p => !p.isUsedByLaser && (!laserWebSerialService?.port || laserWebSerialService.port !== p.port) && (!p.port.readable || webSerialService.port === p.port));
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
            localStorage.setItem('stage9_optical_was_connected', 'true');
            localStorage.setItem('stage9_optical_last_port', res.portName);
            localStorage.setItem('stage9_optical_source', 'client_webserial');
            localStorage.setItem('stage9_optical_manual_disconnect', 'false');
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
          setPrintLogs(prev => [
            {
              id: Date.now(),
              time: new Date().toLocaleTimeString(),
              msg: `Optical Port connected directly to this laptop (${res.portName}). Only this laptop has access. Ready to scan!`,
              status: 'SUCCESS'
            },
            ...prev
          ]);
          return true;
        }
      } catch (err) {
        setOpticalStatus(prev => ({ ...prev, connected: false, checking: false }));
        const isUserCancel = err.message && (err.message.includes('No serial port selected') || err.message.includes('NotFoundError'));
        const errMsg = isUserCancel ? 'No port selected.' : (err.message || 'Optical Port Not Detected.');
        if (!isSilent && !isUserCancel) {
          showErrorAlert('Optical Port Not Detected', errMsg);
        }
        setPrintLogs(prev => [
          {
            id: Date.now(),
            time: new Date().toLocaleTimeString(),
            msg: `[ERROR] Optical Port Not Detected: ${errMsg}`,
            status: 'ERROR'
          },
          ...prev
        ]);
        return false;
      }
    } else if (webSerialService.isChromium() && !webSerialService.isSecureContext()) {
      // 1st time on another laptop: Chrome flag is not enabled yet
      setOpticalStatus(prev => ({ ...prev, checking: false }));
      if (!isSilent) {
        setShowInsecureHelpModal(true);
      }
      return false;
    }

    // Local server machine COM port connection:
    const targetServerPort = selectedOpticalPort || (availableOpticalPorts && availableOpticalPorts.length > 0 ? availableOpticalPorts[0].path : null);
    if (!targetServerPort) {
      setOpticalStatus(prev => ({ ...prev, connected: false, checking: false }));
      if (!isSilent) {
        showErrorAlert('Optical Port Not Detected', 'No COM port detected. Please plug the USB Cable into this computer.');
      }
      setPrintLogs(prev => [
        {
          id: Date.now(),
          time: new Date().toLocaleTimeString(),
          msg: '[ERROR] Optical Port Not Detected: No physical port found.',
          status: 'ERROR'
        },
        ...prev
      ]);
      return false;
    }

    return await handleConnectServerPort(targetServerPort, isSilent);
  };

  // Handle disconnection of USB cable (either unplugged physically or disconnected by operator)
  const handleHardwareDisconnection = async (reason = 'Optical Port disconnected.', isUserInitiated = false) => {
    manualDisconnectedRef.current = isUserInitiated;

    try {
      if (isUserInitiated) {
        localStorage.setItem('stage9_optical_was_connected', 'false');
        localStorage.setItem('stage9_optical_manual_disconnect', 'true');
      }
    } catch (_) { }

    const prevPortKey = opticalStatusRef.current?.port || selectedOpticalPortRef.current;
    const prevPort = opticalStatusRef.current?.friendlyName || prevPortKey || 'Optical Port';

    // 1. Immediately reset connection state to Disconnected
    setOpticalStatus(prev => ({
      ...prev,
      connected: false,
      port: null,
      friendlyName: null,
      checking: false,
      source: null,
      tunnelId: null
    }));

    // 2. Disable meter reading by clearing read data and status
    setLastReadMeterData(null);
    setReadMeterStatusMsg(null);
    setIsReadingOptical(false);

    // 3. Release client WebSerial port if any
    try {
      await webSerialService.disconnect();
    } catch (_) { }

    // 4. Release backend COM port and local lock
    try {
      await stage09Service.disconnectOpticalPort({ port: prevPortKey });
    } catch (_) { }
    if (prevPortKey) {
      hardwarePortLockService.releaseLock(prevPortKey);
    }

    // 5. Append disconnection message to terminal logs
    setPrintLogs(prev => [
      {
        id: Date.now(),
        time: new Date().toLocaleTimeString(),
        msg: `[DISCONNECTED] ${prevPort} disconnected: ${reason} Meter reading and laser printing disabled.`,
        status: 'INFO'
      },
      ...prev
    ]);

    // 6. Refresh paired ports, available server ports, and modal dropdown options
    try {
      if (webSerialService.hasNativeSerial()) {
        await refreshPairedPorts();
      }
      if (unifiedHardwarePortManager.isServerMachine()) {
        const res = await stage09Service.getOpticalStatus({ allow_server_port: 'true' });
        if (res && Array.isArray(res.ports)) {
          setAvailableOpticalPorts(res.ports);
          setOpticalStatus(prev => ({ ...prev, ports: res.ports }));
        }
      }
    } catch (_) { }
    await refreshHardwarePortOptions();
  };

  // Handle Disconnect / Connect of Optical Cable (Single unified toggle)
  const handleToggleOpticalConnection = async () => {
    if (opticalStatus.connected) {
      await handleHardwareDisconnection('Disconnected by operator.', true);
    } else {
      await handleConnectCable();
    }
  };

  // Disconnect, clear all local cached ports/permissions, and refresh dropdown
  const handleResetOpticalPorts = async () => {
    const prevPort = opticalStatusRef.current?.port || selectedOpticalPortRef.current;
    if (opticalStatusRef.current?.connected) {
      await handleHardwareDisconnection('Cleared & resetting Optical Port.', true);
    }
    await unifiedHardwarePortManager.resetAllPorts({
      role: 'optical',
      portName: prevPort,
      stageId: 9
    });
    setSelectedOpticalPort('');
    setSelectedPortId('');
    setOpticalPortOptions([]);
    await refreshHardwarePortOptions();
  };

  const handleResetLaserPorts = async () => {
    const prevPort = laserStatusRef.current?.port || selectedLaserPort;
    if (laserStatusRef.current?.connected) {
      await handleHardwareLaserDisconnection('Cleared & resetting Laser Port.', true);
    }
    await unifiedHardwarePortManager.resetAllPorts({
      role: 'laser',
      portName: prevPort,
      stageId: 9
    });
    setSelectedLaserPort('');
    setSelectedLaserPortId('');
    setLaserPortOptions([]);
    await refreshHardwarePortOptions();
  };

  // Sync live progress counters returned by backend Stage 9 API responses
  const syncProgressFromResponse = (res, fallbackCount = null) => {
    if (!res) return;
    if (typeof res.batch_completed_count === 'number') {
      setBatchCompletedCount(res.batch_completed_count);
      setWorkForms(prev => prev.map(f => {
        if (f.form_id === activeFormId || f.id === activeFormId) {
          return { ...f, completed_quantity: res.batch_completed_count };
        }
        return f;
      }));
    }
    if (typeof res.target_quantity === 'number' && res.target_quantity > 0) {
      setDbTargetQuantity(res.target_quantity);
    }
    if (typeof res.operator_completed_count === 'number') {
      setOperatorCompletedCount(res.operator_completed_count);
    } else if (typeof res.batch_completed_count === 'number') {
      setOperatorCompletedCount(res.batch_completed_count);
    } else if (typeof fallbackCount === 'number') {
      setOperatorCompletedCount(fallbackCount);
    }
  };

  // Load saved meter records from DB for active work order & stage (all operators combined total in batchCompletedCount)
  const loadSavedRecords = async (wId, silent = false) => {
    if (!wId || wId === 'UNASSIGNED') {
      setOperatorCompletedCount(0);
      setBatchCompletedCount(0);
      setDbTargetQuantity(null);
      return;
    }
    if ((isOperator || isSupervisor || isQC) && !currentOperatorId) {
      return;
    }
    if (!silent) setLoadingRecords(true);
    try {
      const matchedForm = workForms.find(f => String(f.form_id) === String(wId) || String(f.id) === String(wId));
      const dynamicStageId = matchedForm?.stage_number || stageId || null;
      const queryParams = {};
      if (dynamicStageId) {
        queryParams.stage_id = dynamicStageId;
      }
      if (currentOperatorId) {
        if (isOperator) {
          queryParams.operator_id = currentOperatorId;
          queryParams.role_type = 'OPERATOR';
        } else if (isSupervisor) {
          queryParams.operator_id = currentOperatorId;
          queryParams.role_type = 'SUPERVISOR';
        } else if (isQC) {
          queryParams.operator_id = currentOperatorId;
          queryParams.role_type = 'QC';
        }
      }
      const res = await stage09Service.getRecords(wId, queryParams);
      if (res && res.success && Array.isArray(res.data)) {
        setSavedMeterRecords(res.data);
        const printedCount = res.data.filter(r => r.print === 'printed' || r.print === 'PRINTED').length;
        syncProgressFromResponse(res, printedCount);
      }
    } catch (err) {
      console.warn('Error loading stage 9 records:', err);
    } finally {
      if (!silent) setLoadingRecords(false);
    }
  };

  // Validate combined operators' tests haven't reached Work ID target quantity before starting next test
  const checkOperatorTargetLimitReached = () => {
    const printedCount = (savedMeterRecords || []).filter(r => r.print === 'printed' || r.print === 'PRINTED').length;
    const effectiveBatchCount = typeof batchCompletedCount === 'number'
      ? batchCompletedCount
      : printedCount;
    if (effectiveBatchCount >= targetQuantity) {
      return `Batch Target Reached (${effectiveBatchCount} / ${targetQuantity} Meters completed for Work ID '${activeFormId}'). Cannot test meter #${effectiveBatchCount + 1}.`;
    }
    return null;
  };

  const formatFriendlyOpticalError = (rawMessage) => {
    const msg = String(rawMessage || '').trim();
    const lower = msg.toLowerCase();

    if (lower.includes('duplicate')) {
      return {
        title: 'Duplicate Meter Detected',
        message: 'Duplicate Meter Detected! This meter is already registered.'
      };
    }

    if (lower.includes('target reached') || lower.includes('cannot test meter')) {
      return {
        title: 'Batch Target Completed',
        message: msg
      };
    }
    if (
      lower.includes('not connected') ||
      lower.includes('serial port is not open') ||
      lower.includes('access denied') ||
      lower.includes('file not found') ||
      lower.includes('cannot open') ||
      lower.includes('port is busy')
    ) {
      return {
        title: 'Optical Cable Not Connected',
        message: 'Unable to reach the USB optical cable. Please check that the cable is plugged in properly and not used by another application, then try again.'
      };
    }
    if (
      lower.includes('did not respond') ||
      lower.includes('timeout') ||
      lower.includes('timed out') ||
      lower.includes('application association') ||
      lower.includes('no aare') ||
      lower.includes('hdlc') ||
      lower.includes('dlms') ||
      lower.includes('obis') ||
      lower.includes('cl_aarq') ||
      lower.includes('frame expected')
    ) {
      return {
        title: 'DLMS Error',
        message: msg
      };
    }
    if (
      lower.includes('network error') ||
      lower.includes('failed to fetch') ||
      lower.includes('database pool') ||
      lower.includes('econnrefused') ||
      lower.includes('500')
    ) {
      return {
        title: 'Connection Error',
        message: 'Could not communicate with the server right now. Please check your network connection and try again.'
      };
    }
    if (lower.includes('not installed')) {
      return {
        title: 'Reader Setup Incomplete',
        message: 'Required optical reader software is missing on this computer. Please contact IT support.'
      };
    }
    return {
      title: 'Meter Read Failed',
      message: msg || 'Unable to read the meter right now. Please check the optical cable and meter power, then try again.'
    };
  };

  // Handle Reading Meter via Optical Probe DLMS
  const handleReadMeterOptical = async (options = {}) => {
    const silentAlerts = Boolean(options && !options.nativeEvent && options.silentAlerts);
    if (!opticalStatus.connected) {
      if (!silentAlerts) showErrorAlert('Optical Cable Required', 'Optical cable is disconnected. Please connect the USB Optical Cable before reading meter.');
      return { success: false, reason: 'optical_disconnected' };
    }

    if (!activeFormId || activeFormId === 'UNASSIGNED') {
      if (!silentAlerts) showErrorAlert('Work Order Required', 'Please select an active Work ID first before reading a meter.');
      return { success: false, reason: 'no_work_order' };
    }

    const targetLimitError = checkOperatorTargetLimitReached();
    if (targetLimitError) {
      setReadMeterStatusMsg(null);
      setLastReadMeterData(null);
      setPrintLogs(prev => [
        { id: Date.now(), time: new Date().toLocaleTimeString(), msg: `BLOCKED: ${targetLimitError}`, status: 'ERROR' },
        ...prev
      ]);
      if (!silentAlerts) showErrorAlert('Batch Target Completed', targetLimitError);
      return { success: false, reason: 'target_reached' };
    }

    setReadMeterStatusMsg(null);
    setLastReadMeterData(null);
    setIsReadingOptical(true);
    const startTimeStr = new Date().toLocaleTimeString();

    // Add pending log
    setPrintLogs(prev => [
      { id: Date.now(), time: startTimeStr, msg: `Initiating DLMS optical probe read on ${selectedOpticalPort || opticalStatus.port || 'Optical Port'}...`, status: 'INFO' },
      ...prev
    ]);

    try {
      const targetPort = selectedOpticalPort || opticalStatus.port || null;
      const activeForm = workForms.find(f => String(f.form_id) === String(activeFormId) || String(f.id) === String(activeFormId));
      const dynamicStageId = activeForm?.stage_number || stageId || null;
      const effectiveTunnelId = (opticalStatus.source === 'client_webserial' || opticalStatus.source === 'local_agent') ? (opticalStatus.tunnelId || webSerialService.tunnelId) : null;
      const effectiveDeviceId = webSerialService.deviceId;
      const res = await stage09Service.readMeter({
        port: targetPort,
        work_id: activeFormId,
        stage_id: dynamicStageId,
        operator_id: currentOperatorId || 'OPERATOR',
        operator_name: currentUser?.name || currentUser?.user_name || null,
        user_role: currentUser?.role || null,
        tunnel_id: effectiveTunnelId,
        device_id: effectiveDeviceId
      });

      if (res && res.success && res.meterData) {
        const { meterData, savedRecord, logs } = res;
        const validSerial = meterData.serialNo ? String(meterData.serialNo).trim() : '';
        const validImei = meterData.imeiNo ? String(meterData.imeiNo).trim() : '';
        let validNic = meterData.nicSrNo ? String(meterData.nicSrNo).trim() : '';
        if (validSerial && (validNic === `NIC-${validSerial}` || validNic === `NIC-ZG-${validSerial}`)) {
          validNic = '';
        }

        // Missing fields check: Serial No, IMEI No, and NIC Sr. No
        const currentMissing = Array.isArray(res.missingFields) && res.missingFields.length > 0
          ? res.missingFields
          : [
            isEmptyValue(validSerial) && 'Serial No',
            isEmptyValue(validImei) && 'IMEI No',
            isEmptyValue(validNic) && 'NIC Sr.No'
          ].filter(Boolean);

        const isIncomplete = Boolean(
          res.isIncomplete ||
          res.savedToDb === false ||
          currentMissing.length > 0 ||
          !savedRecord
        );

        // Append detailed DLMS logs to terminal stream first so operator sees what happened
        if (Array.isArray(logs) && logs.length > 0) {
          setPrintLogs(prev => [...logs, ...prev]);
        }

        const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

        // =========================================================================
        // CASE 1: Incomplete meter readout (Missing 1, 2, or 3 numbers)
        // -> DO NOT SAVE TO DB! Show error message explaining why DB was not saved.
        // =========================================================================
        if (isIncomplete) {
          const incompleteRecordData = {
            ...meterData,
            serialNo: validSerial,
            imeiNo: validImei,
            nicSrNo: validNic,
            deviceNo: meterData.deviceNo || '',
            recordId: null,
            savedToDb: false,
            isIncomplete: true,
            missingFields: currentMissing,
            print: null,
            printAt: null,
            isAlreadyPrinted: false
          };
          setLastReadMeterData(incompleteRecordData);

          // Update live config so the UI immediately shows whatever data was read from the physical meter
          setCurrentConfig(prev => ({
            ...prev,
            recordId: null,
            serialNo: validSerial,
            imei: validImei,
            deviceNo: meterData.deviceNo || '',
            nicsrno: validNic
          }));

          // Reload DB records so table reflects true DB state (0 records added)
          await loadSavedRecords(activeFormId);

          const missingText = currentMissing.join(', ');
          const statusText = `❌ Missing ${missingText} from meter — NOT saved to Database`;
          setReadMeterStatusMsg({
            text: statusText,
            time: timeLabel,
            type: 'INCOMPLETE'
          });

          setPrintLogs(prev => [
            {
              id: Date.now(),
              time: timeLabel,
              msg: `[DB SAVE REJECTED] Incomplete meter readout. Missing: ${missingText}. All 3 numbers (Serial No, IMEI No, NIC Sr.No) are required. Data was NOT saved to DB.`,
              status: 'ERROR'
            },
            ...prev
          ]);

          // Show compact small modal popup to operator explaining why DB was not saved
          if (!silentAlerts) {
            await Swal.fire({
            width: '380px',
            padding: '0.75rem',
            showCancelButton: true,
            confirmButtonText: 'Understood',
            cancelButtonText: 'Cancel',
            confirmButtonColor: '#dc3545',
            cancelButtonColor: '#6c757d',
            buttonsStyling: false,
            customClass: {
              popup: 'rounded-3 shadow border p-2.5',
              actions: 'gap-2 mt-2 w-100 justify-content-end',
              confirmButton: 'btn btn-sm btn-danger px-2.5 py-1 fw-semibold',
              cancelButton: 'btn btn-sm btn-secondary px-2.5 py-1 fw-semibold'
            },
            html: `
              <div class="text-start" style="font-size: 10px;">
                <div class="d-flex align-items-center gap-1.5 mb-2 pb-1 border-bottom text-danger fw-bold" style="font-size: 8px; text-transform: uppercase; letter-spacing: 0.5px;">
                  <i class="ti ti-alert-triangle fs-6"></i>
                  <span>Meter Read Incomplete — Not Saved to Database</span>
                </div>
                <div class="mb-2 p-2 bg-light rounded border">
                  <div class="fw-bold text-dark mb-1 pb-1 border-bottom" style="font-size: 9px;">Data Retrieved from Physical Meter:</div>
                  <div class="font-mono" style="font-size: 9px;">
                    <div class="d-flex justify-content-between py-0.5 border-bottom border-light">
                      <span class="text-secondary">Serial No:</span>
                      <strong>${validSerial ? `<span class="text-success">${validSerial}</span>` : '<span class="text-danger fw-bold">MISSING</span>'}</strong>
                    </div>
                    <div class="d-flex justify-content-between py-0.5 border-bottom border-light">
                      <span class="text-secondary">IMEI No:</span>
                      <strong>${validImei ? `<span class="text-success">${validImei}</span>` : '<span class="text-danger fw-bold">MISSING</span>'}</strong>
                    </div>
                    <div class="d-flex justify-content-between py-0.5">
                      <span class="text-secondary">NIC Sr.No:</span>
                      <strong>${validNic ? `<span class="text-success">${validNic}</span>` : '<span class="text-danger fw-bold">MISSING</span>'}</strong>
                    </div>
                  </div>
                </div>
                <div class="alert alert-danger mb-0 p-2 rounded-2" style="font-size: 9px; line-height: 1.4;">
                  <div class="fw-bold mb-1 d-flex align-items-center gap-1">
                    <i class="ti ti-info-circle"></i>
                    <span>Why was this read data NOT saved to DB?</span>
                  </div>
                  <div>
                    The system requires <strong>all 3 numbers (Serial No, IMEI No, and NIC Sr.No)</strong> from the meter before saving to the database.
                    Because <span class="badge bg-danger text-white py-0.5 px-1">${missingText}</span> was missing from the meter readout, 
                    <strong>this read data was NOT saved to the database</strong>.
                  </div>
                  <div class="mt-1 text-muted" style="font-size: 8px;">
                    Please verify optical probe alignment or meter configuration and read meter again.
                  </div>
                </div>
              </div>
            `,
            didOpen: () => {
              const confirmBtn = Swal.getConfirmButton();
              const cancelBtn = Swal.getCancelButton();
              if (confirmBtn) confirmBtn.style.fontSize = '10px';
              if (cancelBtn) cancelBtn.style.fontSize = '10px';
            }
          });
          }
          return { success: false, reason: 'incomplete_read' };
        }

        // =========================================================================
        // CASE 2: All 3 numbers present and successfully saved to PostgreSQL!
        // =========================================================================
        const isAlreadyPrinted = Boolean(
          res.isAlreadyPrinted ||
          savedRecord?.print === 'printed' ||
          savedRecord?.print === 'PRINTED'
        );

        const validRecordData = {
          ...meterData,
          serialNo: validSerial,
          imeiNo: validImei,
          nicSrNo: validNic,
          recordId: savedRecord?.id || null,
          savedToDb: true,
          isIncomplete: false,
          missingFields: [],
          print: savedRecord?.print || (isAlreadyPrinted ? 'printed' : null),
          printAt: savedRecord?.print_at || savedRecord?.printAt || null,
          isAlreadyPrinted
        };
        setLastReadMeterData(validRecordData);
        laserWebSerialService.setActiveMeter(validRecordData);

        // Update live config so the laser marking template and UI immediately reflect the read values
        setCurrentConfig(prev => ({
          ...prev,
          recordId: savedRecord?.id || null,
          serialNo: validSerial,
          imei: validImei,
          deviceNo: meterData.deviceNo || '',
          nicsrno: validNic
        }));

        syncProgressFromResponse(res);

        // Refresh database records and reset to page 1 so latest meter shows at top
        await loadSavedRecords(activeFormId);
        setRecordsPage(1);

        const isDuplicateRecord = Boolean(res.action === 'EXISTING' || res.isDuplicate || savedRecord?.action === 'EXISTING');

        if (isAlreadyPrinted) {
          const printedMsg = `Duplicate Meter: This meter data (${validSerial}) is already registered and already printed. Laser Print disabled.`;
          setReadMeterStatusMsg({
            text: `❌ Duplicate meter: Already registered & already printed — Laser Print disabled`,
            time: timeLabel,
            type: 'ALREADY_PRINTED'
          });
          setPrintLogs(prev => [
            { id: Date.now(), time: timeLabel, msg: `[ALREADY PRINTED] ${printedMsg}`, status: 'ERROR' },
            ...prev
          ]);
        } else if (isDuplicateRecord) {
          // All 3 numbers already in DB, and print is null (not printed yet)
          const dupUnprintedMsg = `This data is duplicate (already registered in database) — Print status: Pending (null).`;
          setReadMeterStatusMsg({
            text: `⚠️ Duplicate record found (${validSerial}) — Not printed yet, Laser Print enabled`,
            time: timeLabel,
            type: 'DUPLICATE_UNPRINTED'
          });
          setPrintLogs(prev => [
            { id: Date.now(), time: timeLabel, msg: `[DUPLICATE UNPRINTED] ${dupUnprintedMsg}`, status: 'WARNING' },
            ...prev
          ]);
        } else if (res.action === 'UPDATED' || res.isUpdated) {
          setReadMeterStatusMsg({
            text: `Meter details updated with new value (${validSerial}) — Ready for Laser Print`,
            time: timeLabel,
            type: 'SUCCESS'
          });
          setPrintLogs(prev => [
            { id: Date.now(), time: timeLabel, msg: `Meter details updated with new value (${validSerial}) — Ready for Laser Print`, status: 'SUCCESS' },
            ...prev
          ]);
        } else {
          setReadMeterStatusMsg({
            text: `Meter read & saved (${validSerial}) — Ready for Laser Print`,
            time: timeLabel,
            type: 'SUCCESS'
          });
          setPrintLogs(prev => [
            { id: Date.now(), time: timeLabel, msg: `Meter read & saved (${validSerial}) — Ready for Laser Print`, status: 'SUCCESS' },
            ...prev
          ]);
        }
        return { success: !isAlreadyPrinted, meterData: validRecordData, reason: isAlreadyPrinted ? 'already_printed' : null };
      } else {
        setLastReadMeterData(null);
        throw new Error(res?.message || 'Incomplete meter data received from optical probe.');
      }
    } catch (err) {
      console.error('Error reading meter via optical probe:', err);
      setLastReadMeterData(null);
      const isAlreadyPrinted = Boolean(err?.response?.data?.isAlreadyPrinted);
      const isDuplicate = err?.response?.data?.duplicate || (err?.message && err.message.includes('Duplicate Meter Detected'));
      const errMsg = err?.response?.data?.message || err?.message || 'Could not communicate with meter over optical probe.';
      const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

      if (isAlreadyPrinted) {
        const dupMsg = errMsg || 'Duplicate Meter: This meter has already been laser printed.';
        setReadMeterStatusMsg({
          text: `❌ Duplicate meter: Already registered & already printed — Laser Print disabled`,
          time: timeLabel,
          type: 'ALREADY_PRINTED'
        });
        setPrintLogs(prev => [
          { id: Date.now(), time: timeLabel, msg: `[ALREADY PRINTED] ${dupMsg}`, status: 'ERROR' },
          ...prev
        ]);
      } else if (isDuplicate) {
        const dupMsg = errMsg || 'Duplicate Meter: This data is duplicate (already registered in database).';
        setReadMeterStatusMsg({
          text: `❌ Duplicate meter: Data already registered in database`,
          time: timeLabel,
          type: 'ERROR'
        });
        setPrintLogs(prev => [
          { id: Date.now(), time: timeLabel, msg: `[DUPLICATE BLOCKED] ${dupMsg}`, status: 'ERROR' },
          ...prev
        ]);
      } else if (err?.response?.data?.validationError || err?.response?.data?.missingFields) {
        const missing = err?.response?.data?.missingFields || [];
        const missingText = missing.join(', ') || 'Serial No, IMEI No, or NIC Sr.No';
        setReadMeterStatusMsg({
          text: `❌ Missing ${missingText} — NOT saved to Database`,
          time: timeLabel,
          type: 'INCOMPLETE'
        });
        setPrintLogs(prev => [
          { id: Date.now(), time: timeLabel, msg: `[DB SAVE REJECTED] Missing: ${missingText}. All 3 numbers are required. Record NOT saved to DB.`, status: 'ERROR' },
          ...prev
        ]);
        if (!silentAlerts) {
          await Swal.fire({
            width: '380px',
            padding: '0.75rem',
            showCancelButton: true,
            confirmButtonText: 'Understood',
            cancelButtonText: 'Cancel',
            confirmButtonColor: '#dc3545',
            cancelButtonColor: '#6c757d',
            buttonsStyling: false,
            customClass: {
              popup: 'rounded-3 shadow border p-2.5',
              actions: 'gap-2 mt-2 w-100 justify-content-end',
              confirmButton: 'btn btn-sm btn-danger px-2.5 py-1 fw-semibold',
              cancelButton: 'btn btn-sm btn-secondary px-2.5 py-1 fw-semibold'
            },
            html: `
              <div class="text-start" style="font-size: 10px;">
                <div class="d-flex align-items-center gap-1.5 mb-2 pb-1 border-bottom text-danger fw-bold" style="font-size: 8px; text-transform: uppercase; letter-spacing: 0.5px;">
                  <i class="ti ti-alert-triangle fs-6"></i>
                  <span>Meter Read Incomplete — Not Saved to Database</span>
                </div>
                <div class="alert alert-danger mb-0 p-2 rounded-2" style="font-size: 9px; line-height: 1.4;">
                  <div>
                    Cannot save to database. All 3 numbers (Serial No, IMEI No, and NIC Sr.No) are required from the meter.
                    Missing: <span class="badge bg-danger text-white py-0.5 px-1">${missingText}</span>.
                  </div>
                </div>
              </div>
            `,
            didOpen: () => {
              const confirmBtn = Swal.getConfirmButton();
              const cancelBtn = Swal.getCancelButton();
              if (confirmBtn) confirmBtn.style.fontSize = '10px';
              if (cancelBtn) cancelBtn.style.fontSize = '10px';
            }
          });
        }
      } else {
        const friendly = formatFriendlyOpticalError(errMsg);
        setReadMeterStatusMsg({
          text: `⚠️ ${friendly.title}: ${friendly.message}`,
          time: timeLabel,
          type: 'ERROR'
        });
        setPrintLogs(prev => [
          { id: Date.now(), time: timeLabel, msg: `${friendly.title}: ${errMsg}`, status: 'ERROR' },
          ...prev
        ]);
        if (errMsg.toLowerCase().includes('target reached')) {
          await loadSavedRecords(activeFormId);
        }
        if (!silentAlerts && (friendly.title.includes('Optical Cable Not Connected') || friendly.title.includes('Batch Target'))) {
          showErrorAlert(friendly.title, friendly.message);
        }
      }
      return { success: false, reason: errMsg || 'read_failed' };
    } finally {
      setIsReadingOptical(false);
    }
  };

  const renderReadMeterStatusLine = (extraClass = '') => {
    if (!readMeterStatusMsg) return null;
    const type = readMeterStatusMsg.type || 'SUCCESS';
    const isError = type === 'ERROR' || type === 'ALREADY_PRINTED' || type === 'INCOMPLETE';
    const isWarning = type === 'WARNING' || type === 'DUPLICATE_UNPRINTED';
    const colorClass = isError ? 'text-danger' : isWarning ? 'text-warning-emphasis' : 'text-success';
    const bgClass = isError ? 'bg-danger-subtle border border-danger-subtle' : isWarning ? 'bg-warning-subtle border border-warning-subtle' : 'bg-success-subtle border border-success-subtle';
    const iconClass = isError ? 'ti-circle-x' : isWarning ? 'ti-alert-triangle' : 'ti-circle-check';
    return (
      <div
        className={`d-flex align-items-start gap-2 ${colorClass} ${bgClass} rounded px-2.5 py-1.5 small fw-semibold ${extraClass}`.trim()}
        title={readMeterStatusMsg.text}
      >
        <i className={`ti ${iconClass} fs-6 flex-shrink-0 mt-0.5`}></i>
        <span className="flex-grow-1 text-break" style={{ whiteSpace: 'normal', lineHeight: 1.35 }}>
          {readMeterStatusMsg.text}
        </span>
        <span className="text-muted fw-normal font-mono flex-shrink-0 ms-auto" style={{ fontSize: '0.75rem' }}>
          ({readMeterStatusMsg.time})
        </span>
      </div>
    );
  };

  // Save updated NIC Sr. No directly to PostgreSQL database
  const saveUpdatedNicToDb = async (targetSerial, newNic) => {
    try {
      const activeForm = workForms.find(f => String(f.form_id) === String(activeFormId) || String(f.id) === String(activeFormId));
      const dynamicStageId = activeForm?.stage_number || stageId || null;

      const res = await stage09Service.saveMeter({
        work_id: activeFormId,
        stage_id: dynamicStageId,
        meter_serial_no: targetSerial,
        device_no: currentConfig.deviceNo || lastReadMeterData?.deviceNo || null,
        imei_no: currentConfig.imei || lastReadMeterData?.imeiNo || null,
        nic_sr_no: newNic,
        operator_id: currentOperatorId || 'OPERATOR',
        operator_name: currentUser?.name || currentUser?.user_name || null,
        user_role: currentUser?.role || null
      });

      if (res && res.success) {
        const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

        setCurrentConfig(prev => ({
          ...prev,
          nicsrno: newNic,
          recordId: res.data?.id || prev.recordId
        }));

        setLastReadMeterData(prev => ({
          ...(prev || {}),
          serialNo: targetSerial,
          imeiNo: currentConfig.imei || prev?.imeiNo,
          deviceNo: currentConfig.deviceNo || prev?.deviceNo,
          nicSrNo: newNic,
          recordId: res.data?.id || prev?.recordId || null,
          print: res.data?.print || prev?.print || null,
          printAt: res.data?.print_at || prev?.printAt || null,
          isAlreadyPrinted: Boolean(res.data?.print === 'printed' || res.data?.print === 'PRINTED')
        }));

        await loadSavedRecords(activeFormId);

        setReadMeterStatusMsg({
          text: `NIC Sr. No updated to ${newNic} for ${targetSerial} — Ready for Laser Print`,
          time: timeLabel,
          type: 'SUCCESS'
        });

        setPrintLogs(prev => [
          {
            id: Date.now(),
            time: timeLabel,
            msg: `[NIC UPDATED] Meter ${targetSerial}: NIC Sr. No updated to ${newNic} in database. Laser Print enabled.`,
            status: 'SUCCESS'
          },
          ...prev
        ]);

        showSuccessAlert(
          'Meter Updated',
          `NIC Sr. No for meter ${targetSerial} updated to ${newNic} in database successfully. Laser Print is now enabled!`
        );
      } else {
        throw new Error(res?.message || 'Failed to update meter in database.');
      }
    } catch (err) {
      console.error('Error updating NIC Sr. No:', err);
      const errMsg = err?.response?.data?.message || err?.message || 'Could not update meter record in database.';
      showErrorAlert('Update Failed', errMsg);
    }
  };

  // Prompt operator to enter or update NIC Sr. No
  const handlePromptUpdateNic = async (presetSerial, presetImei, presetNic) => {
    const targetSerial = presetSerial || currentConfig.serialNo || lastReadMeterData?.serialNo;
    const targetImei = presetImei || currentConfig.imei || lastReadMeterData?.imeiNo || '-';
    const currentNicVal = presetNic || ((currentConfig.nicsrno && currentConfig.nicsrno !== `NIC-${targetSerial}`) ? currentConfig.nicsrno : '');

    if (!targetSerial) {
      showErrorAlert('Meter Required', 'Please read a meter first before updating NIC Sr. No.');
      return;
    }

    const { value: enteredNic, isConfirmed } = await Swal.fire({
      title: 'Update NIC Sr. No',
      html: `
        <div class="text-start small mb-3 p-2.5 bg-light rounded font-mono border">
          <div><strong class="text-muted">Serial No:</strong> <span class="text-dark fw-bold">${targetSerial}</span></div>
          <div><strong class="text-muted">IMEI No:</strong> <span class="text-dark fw-bold">${targetImei}</span></div>
        </div>
        <div class="text-start fw-semibold mb-1 small text-dark">Enter or Scan NIC Sr. No:</div>
      `,
      input: 'text',
      inputPlaceholder: 'e.g. ABI1060001002',
      inputValue: currentNicVal,
      showCancelButton: true,
      confirmButtonText: 'Update & Save to Database',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#E66239',
      customClass: {
        popup: 'rounded-4 shadow-lg border-0 text-dark',
        confirmButton: 'px-4 py-2 fw-semibold rounded-3',
        cancelButton: 'px-4 py-2 fw-semibold rounded-3'
      },
      inputValidator: (val) => {
        if (!val || !val.trim() || val.trim() === '-') {
          return 'Please enter a valid NIC Sr. No';
        }
        return null;
      }
    });

    if (isConfirmed && enteredNic) {
      await saveUpdatedNicToDb(targetSerial, enteredNic.trim().toUpperCase());
    }
  };

  // Handle Demo Read Meter (Manual entry of meter_no, imei_no, nic_sr_no for Laser Print testing)
  const handleDemoReadMeter = async () => {
    if (!activeFormId || activeFormId === 'UNASSIGNED') {
      showErrorAlert('Work Order Required', 'Please select an active Work ID first before entering demo meter data.');
      return;
    }

    const defaultMeter = currentConfig.serialNo || '12345678';
    const defaultImei = currentConfig.imei || '1234567890123456';
    const defaultNic = currentConfig.nicsrno || '87654321';

    const { value: formValues } = await Swal.fire({
      title: '<div class="d-flex align-items-center justify-content-center gap-2"><i class="ti ti-forms text-primary"></i><span>Demo Read Meter</span></div>',
      html: `
        <div class="text-start small p-2">
          <p class="text-muted mb-3" style="font-size: 13px;">
            Manually enter the meter details below for laser testing. These demo values will <strong>NOT</strong> be saved to the database, but will be sent to the Laser Machine COM port when it queries <strong>F1</strong>, <strong>F2</strong>, or <strong>F3</strong>.
          </p>
          <div class="mb-3">
            <label class="form-label fw-bold small text-dark mb-1">
              <span class="badge bg-primary text-white me-1 font-mono">F3</span> Meter Serial No:
            </label>
            <input id="demo_meter_no" class="form-control form-control-sm font-mono" placeholder="e.g. 12345678" value="${defaultMeter}" />
          </div>
          <div class="mb-3">
            <label class="form-label fw-bold small text-dark mb-1">
              <span class="badge bg-info text-white me-1 font-mono">F1</span> IMEI No:
            </label>
            <input id="demo_imei_no" class="form-control form-control-sm font-mono" placeholder="e.g. 1234567890123456" value="${defaultImei}" />
          </div>
          <div class="mb-2">
            <label class="form-label fw-bold small text-dark mb-1">
              <span class="badge bg-warning text-dark me-1 font-mono">F2</span> NIC Sr. No:
            </label>
            <input id="demo_nic_sr_no" class="form-control form-control-sm font-mono" placeholder="e.g. 87654321" value="${defaultNic}" />
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: '<i class="ti ti-check me-1"></i> Load Demo & Enable Laser Print',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#10b981',
      cancelButtonColor: '#6c757d',
      customClass: {
        popup: 'rounded-4 shadow-lg border-0 text-dark',
        confirmButton: 'px-3 py-2 fw-semibold rounded-3',
        cancelButton: 'px-3 py-2 fw-semibold rounded-3'
      },
      preConfirm: () => {
        const meterNo = document.getElementById('demo_meter_no')?.value?.trim();
        const imeiNo = document.getElementById('demo_imei_no')?.value?.trim();
        const nicNo = document.getElementById('demo_nic_sr_no')?.value?.trim();

        if (!meterNo) {
          Swal.showValidationMessage('Please enter Meter Serial No (F3)');
          return false;
        }
        if (!imeiNo) {
          Swal.showValidationMessage('Please enter IMEI No (F1)');
          return false;
        }
        if (!nicNo) {
          Swal.showValidationMessage('Please enter NIC Sr. No (F2)');
          return false;
        }
        return { meterNo: meterNo.toUpperCase(), imeiNo, nicNo: nicNo.toUpperCase() };
      }
    });

    if (!formValues) return;

    const { meterNo, imeiNo, nicNo } = formValues;

    try {
      // Demo Read Meter is for laser testing only: DO NOT SAVE TO DATABASE!
      const validRecordData = {
        serialNo: meterNo,
        imeiNo: imeiNo,
        nicSrNo: nicNo,
        recordId: null,
        isDemo: true,
        savedToDb: false,
        isIncomplete: false,
        missingFields: [],
        print: null,
        printAt: null,
        isAlreadyPrinted: false
      };

      setLastReadMeterData(validRecordData);
      laserWebSerialService.setActiveMeter(validRecordData);

      setCurrentConfig(prev => ({
        ...prev,
        recordId: null,
        serialNo: meterNo,
        imei: imeiNo,
        nicsrno: nicNo
      }));

      const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

      setReadMeterStatusMsg({
        text: `Demo Meter Data Loaded (${meterNo}) — Ready for Laser Print (Not saved to DB)`,
        time: timeLabel,
        type: 'SUCCESS'
      });
      setPrintLogs(prev => [
        {
          id: Date.now(),
          time: timeLabel,
          msg: `[DEMO READ] Demo meter details loaded in memory (S/N: ${meterNo}, IMEI: ${imeiNo}, NIC: ${nicNo}). Laser Machine armed for F1, F2, F3 queries. (Demo mode: NOT saved to database).`,
          status: 'SUCCESS'
        },
        ...prev
      ]);
      showSuccessAlert(
        'Demo Meter Ready',
        `Meter Serial: ${meterNo}\nIMEI No: ${imeiNo}\nNIC Sr. No: ${nicNo}\n\n(Demo Mode: This data is for laser testing and is NOT saved to the database. Click "Laser Print" to proceed.)`
      );
    } catch (err) {
      console.error('Error loading demo meter data:', err);
      showErrorAlert('Demo Meter Error', err.message || 'Could not load demo meter details.');
    }
  };

  // Create Work Order Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newFormId, setNewFormId] = useState('');
  const [newFormTitle, setNewFormTitle] = useState('');
  const [newBatchNo, setNewBatchNo] = useState('BATCH-2026-01');
  const [newMonthYear, setNewMonthYear] = useState('');
  const [newTargetQty, setNewTargetQty] = useState(500);
  const [newDescription, setNewDescription] = useState('Front full print');
  const [newCustomText, setNewCustomText] = useState('ZENMETER SMART METER');

  // Load Work Orders for this stage
  const loadForms = async () => {
    setLoading(true);
    try {
      const res = await stageManagementService.getForms({ stage_number: stageId });
      const forms = Array.isArray(res) ? res : (res?.forms || res?.data || []);

      if (!forms || forms.length === 0) {
        setWorkForms([]);
        setActiveFormId(null);
        setCurrentConfig({ ...DEFAULT_PRINT_SPECS, workId: 'NO-WORK-ORDER' });
      } else {
        setWorkForms(forms);
        // Actively assigned Work ID for Stage 9 console:
        // BOTH Supervisor and Operator console displays ONLY the actively assigned Work ID for this stage!
        const assignedForStage = forms.find(f =>
          Boolean(f.assigned_operator_id) &&
          f.status !== 'DE-ACTIVE' &&
          f.status !== 'COMPLETED'
        );

        const selectedForm = assignedForStage || null;

        if (selectedForm) {
          setActiveFormId(selectedForm.form_id || selectedForm.id);
          const formConfig = selectedForm.print_config || {};
          // Do not pre-populate Serial No, IMEI No, or NIC Sr.No from print_config;
          // they must only appear after reading the meter via Optical Probe (or Demo Read).
          setCurrentConfig({
            ...DEFAULT_PRINT_SPECS,
            ...formConfig,
            serialNo: '',
            imei: '',
            nicsrno: '',
            variableTexts: formConfig.variableTexts || [],
            logos: formConfig.logos || [],
            qrCodes: formConfig.qrCodes || [],
            workId: selectedForm.form_id,
            batchNo: selectedForm.batch_no || formConfig.batchNo || 'BATCH-2026-01',
            targetQty: selectedForm.target_quantity || formConfig.targetQty || 500,
            mfgDate: selectedForm.month_year || formConfig.mfgDate || ''
          });
        } else {
          setActiveFormId(null);
          setCurrentConfig({
            ...DEFAULT_PRINT_SPECS,
            workId: 'UNASSIGNED',
            variableTexts: [],
            logos: [],
            qrCodes: []
          });
        }
      }
    } catch (err) {
      console.error('Error loading work forms:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadForms();
  }, [stageId, initialFormId]);

  useEffect(() => {
    let isMounted = true;
    const isLocalhost = typeof window !== 'undefined' && (
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname === '192.168.20.7'
    );

    // 1. Subscribe to Web Serial status updates on this laptop
    const unregisterWebSerial = webSerialService.subscribe((status) => {
      if (status.connected && isMounted) {
        const summary = formatSerialSummary(usbSerialConfig);
        setOpticalStatus({
          connected: true,
          port: status.portName,
          friendlyName: `${status.portName} (${summary})`,
          baudRate: 9600,
          ports: [{ path: status.tunnelId, friendlyName: `${status.portName} (${summary})` }],
          source: 'client_webserial',
          tunnelId: status.tunnelId,
          deviceId: status.deviceId,
          checking: false
        });
        setSelectedOpticalPort(status.tunnelId);
      } else if (!status.connected && isMounted && opticalStatusRef.current?.source === 'client_webserial' && opticalStatusRef.current?.connected && webSerialService.port) {
        handleHardwareDisconnection('Web Serial connection closed.');
      }
    });

    // 1b. Subscribe to Laser Web Serial status and telemetry logs
    const unregisterLaserLog = laserWebSerialService.onLog((entry) => {
      if (isMounted) setPrintLogs(prev => [entry, ...prev]);
    });
    const unregisterLaserStatus = laserWebSerialService.subscribe((status) => {
      if (status.connected && isMounted) {
        const summary = formatSerialSummary(laserSerialConfig);
        setLaserStatus({
          connected: true,
          port: status.portName,
          friendlyName: `${status.portName} (${summary})`,
          baudRate: 9600,
          source: 'client_webserial',
          ports: availableLaserPorts,
          checking: false
        });
      }
    });

    // 2. Hardware plug / unplug event listeners on this laptop
    const removeListeners = webSerialService.setupDeviceListeners(
      async () => {
        // USB device plugged into this laptop: update port list
        const list = await refreshPairedPorts();
        if (list && list.length > 0 && isMounted) {
          if (!selectedPortId || selectedPortId === '__pair_new__') {
            setSelectedPortId('paired_0');
          }
          setPrintLogs(prev => [
            {
              id: Date.now(),
              time: new Date().toLocaleTimeString(),
              msg: `[HARDWARE] USB Port detected: ${list[0].friendlyName}.`,
              status: 'INFO'
            },
            ...prev
          ]);
          // Auto-reattach Optical if it was connected and not manually disconnected
          if (!opticalStatusRef.current?.connected && localStorage.getItem('stage9_optical_was_connected') === 'true' && localStorage.getItem('stage9_optical_manual_disconnect') !== 'true') {
            const optRe = await unifiedHardwarePortManager.restorePortOnMount({
              role: 'optical',
              stageId: 9,
              stageName: 'Stage 9',
              portType: 'Optical Port',
              config: usbSerialConfig,
              operatorId: currentOperatorId
            }).catch(() => null);
            if (optRe && isMounted) {
              setSelectedOpticalPort(optRe.portName);
              setSelectedPortId(optRe.portName);
              setOpticalStatus(prev => ({
                ...prev,
                connected: true,
                port: optRe.portName,
                friendlyName: optRe.portName,
                source: optRe.source || (optRe.tunnelId ? 'client_webserial' : 'server'),
                tunnelId: optRe.tunnelId || null,
                checking: false
              }));
            }
          }
        }
      },
      async () => {
        // ONLY disconnect Optical Port if optical port itself is physically gone and cannot re-attach!
        if (isMounted && opticalStatusRef.current?.connected && opticalStatusRef.current?.source === 'client_webserial') {
          const still = await webSerialService.checkPortStillConnected();
          if (!still) {
            if (localStorage.getItem('stage9_optical_manual_disconnect') !== 'true') {
              const optRe = await unifiedHardwarePortManager.restorePortOnMount({
                role: 'optical',
                stageId: 9,
                stageName: 'Stage 9',
                portType: 'Optical Port',
                config: usbSerialConfig,
                operatorId: currentOperatorId
              }).catch(() => null);
              if (optRe && isMounted) {
                setSelectedOpticalPort(optRe.portName);
                setSelectedPortId(optRe.portName);
                setOpticalStatus(prev => ({
                  ...prev,
                  connected: true,
                  port: optRe.portName,
                  friendlyName: optRe.portName,
                  source: optRe.source || (optRe.tunnelId ? 'client_webserial' : 'server'),
                  tunnelId: optRe.tunnelId || null,
                  checking: false
                }));
                return;
              }
            }
            handleHardwareDisconnection('USB cable physically unplugged from laptop.', false);
          }
        }
      }
    );

    // 2b. Hardware plug / unplug event listeners for Laser Port on this laptop
    const removeLaserListeners = laserWebSerialService.setupDeviceListeners(
      async () => {
        const list = await refreshPairedLaserPorts();
        if (list && list.length > 0 && isMounted) {
          setPrintLogs(prev => [
            {
              id: Date.now(),
              time: new Date().toLocaleTimeString(),
              msg: `[HARDWARE] Laser device detected: ${list[0].friendlyName}.`,
              status: 'INFO'
            },
            ...prev
          ]);
        }
        if (isMounted && !laserStatusRef.current?.connected && localStorage.getItem('stage9_laser_was_connected') === 'true' && localStorage.getItem('stage9_laser_manual_disconnect') !== 'true') {
          const lasRe = await unifiedHardwarePortManager.restorePortOnMount({
            role: 'laser',
            stageId: 9,
            stageName: 'Stage 9',
            portType: 'Laser Port',
            config: laserSerialConfig
          }).catch(() => null);
          if (lasRe && isMounted) {
            setSelectedLaserPort(lasRe.portName);
            setSelectedLaserPortId(lasRe.portName);
            setLaserStatus(prev => ({
              ...prev,
              connected: true,
              port: lasRe.portName,
              friendlyName: lasRe.portName,
              source: lasRe.source || 'client_webserial',
              checking: false
            }));
          }
        }
      },
      async () => {
        // ONLY disconnect Laser Port if laser port itself is physically gone and cannot re-attach!
        if (isMounted && laserStatusRef.current?.connected && laserStatusRef.current?.source === 'client_webserial') {
          const still = await laserWebSerialService.checkPortStillConnected();
          if (!still) {
            if (localStorage.getItem('stage9_laser_manual_disconnect') !== 'true') {
              const lasRe = await unifiedHardwarePortManager.restorePortOnMount({
                role: 'laser',
                stageId: 9,
                stageName: 'Stage 9',
                portType: 'Laser Port',
                config: laserSerialConfig
              }).catch(() => null);
              if (lasRe && isMounted) {
                setSelectedLaserPort(lasRe.portName);
                setSelectedLaserPortId(lasRe.portName);
                setLaserStatus(prev => ({
                  ...prev,
                  connected: true,
                  port: lasRe.portName,
                  friendlyName: lasRe.portName,
                  source: lasRe.source || 'client_webserial',
                  checking: false
                }));
                return;
              }
            }
            handleHardwareLaserDisconnection('Laser Port USB cable physically unplugged from laptop.');
          }
        }
      }
    );

    // 2c. Hardware plug / unplug event listeners for PCB Port on this laptop
    const removePcbListeners = pcbWebSerialService.setupDeviceListeners(
      async () => {
        await refreshHardwarePortOptions();
        if (isMounted && !pcbStatusRef.current?.connected && localStorage.getItem('stage9_pcb_was_connected') === 'true' && localStorage.getItem('stage9_pcb_manual_disconnect') !== 'true') {
          const pcbRe = await unifiedHardwarePortManager.restorePortOnMount({
            role: 'pcb',
            stageId: 9,
            stageName: 'Stage 9',
            portType: 'PCB Port',
            config: pcbSerialConfig
          }).catch(() => null);
          if (pcbRe && isMounted) {
            setSelectedPcbPort(pcbRe.portName);
            setPcbStatus(prev => ({
              ...prev,
              connected: true,
              port: pcbRe.portName,
              friendlyName: pcbRe.portName,
              source: pcbRe.source || 'client_webserial',
              checking: false
            }));
          }
        }
      },
      async () => {
        if (isMounted && pcbStatusRef.current?.connected && pcbStatusRef.current?.source === 'client_webserial') {
          const still = await pcbWebSerialService.checkPortStillConnected();
          if (!still) {
            if (localStorage.getItem('stage9_pcb_manual_disconnect') !== 'true') {
              const pcbRe = await unifiedHardwarePortManager.restorePortOnMount({
                role: 'pcb',
                stageId: 9,
                stageName: 'Stage 9',
                portType: 'PCB Port',
                config: pcbSerialConfig
              }).catch(() => null);
              if (pcbRe && isMounted) {
                setSelectedPcbPort(pcbRe.portName);
                setPcbStatus(prev => ({
                  ...prev,
                  connected: true,
                  port: pcbRe.portName,
                  friendlyName: pcbRe.portName,
                  source: pcbRe.source || 'client_webserial',
                  checking: false
                }));
                return;
              }
            }
            handleHardwarePcbDisconnection('PCB Port USB cable physically unplugged from laptop.');
          }
        }
      }
    );

    // 3. Scan available ports on mount in parallel (Preserve connections across reload unless manually disconnected)
    const initSerial = async () => {
      const restoreOptical = async () => {
        try {
          const optRestore = await unifiedHardwarePortManager.restorePortOnMount({
            role: 'optical',
            stageId: 9,
            stageName: 'Stage 9',
            portType: 'Optical Port',
            config: usbSerialConfig,
            operatorId: currentOperatorId
          });
          if (optRestore && isMounted) {
            setSelectedOpticalPort(optRestore.portName);
            setSelectedPortId(optRestore.portName);
            setOpticalStatus({
              connected: true,
              port: optRestore.portName,
              friendlyName: optRestore.portName,
              baudRate: usbSerialConfig.baudRate,
              ports: await unifiedHardwarePortManager.getAvailablePorts('optical', 9, null, optRestore.portName),
              source: optRestore.source || (optRestore.tunnelId ? 'client_webserial' : 'server'),
              tunnelId: optRestore.tunnelId || null,
              deviceId: webSerialService.deviceId,
              checking: false
            });
          }
        } catch (optErr) {
          console.warn('[Stage09] Optical auto-reconnect note:', optErr.message);
        }
      };

      const restoreLaser = async () => {
        try {
          const lasRestore = await unifiedHardwarePortManager.restorePortOnMount({
            role: 'laser',
            stageId: 9,
            stageName: 'Stage 9',
            portType: 'Laser Port',
            config: laserSerialConfig
          });
          if (lasRestore && isMounted) {
            setSelectedLaserPort(lasRestore.portName);
            setSelectedLaserPortId(lasRestore.portName);
            setLaserStatus({
              connected: true,
              port: lasRestore.portName,
              friendlyName: lasRestore.portName,
              baudRate: laserSerialConfig.baudRate,
              source: lasRestore.source || (lasRestore.tunnelId ? 'client_webserial' : 'server'),
              checking: false
            });
          }
        } catch (lasErr) {
          console.warn('[Stage09] Laser auto-reconnect note:', lasErr.message);
        }
      };

      const restorePcb = async () => {
        try {
          const pcbRestore = await unifiedHardwarePortManager.restorePortOnMount({
            role: 'pcb',
            stageId: 9,
            stageName: 'Stage 9',
            portType: 'PCB Port',
            config: pcbSerialConfig
          });
          if (pcbRestore && isMounted) {
            setSelectedPcbPort(pcbRestore.portName);
            setPcbStatus({
              connected: true,
              port: pcbRestore.portName,
              friendlyName: pcbRestore.portName,
              baudRate: pcbSerialConfig.baudRate,
              source: pcbRestore.source || (pcbRestore.reused ? pcbWebSerialService.source : 'client_webserial'),
              checking: false
            });
          }
        } catch (pcbErr) {
          console.warn('[Stage09] PCB auto-reconnect note:', pcbErr.message);
        }
      };

      await Promise.all([restoreOptical(), restoreLaser(), restorePcb()]);
      await refreshHardwarePortOptions();
    };

    initSerial();

    // 4. Continuous hardware connection monitoring
    // Checks every 1200ms:
    // a) If connected via WebSerial, verifies whether the physical port is still present in navigator.serial.getPorts().
    // b) If connected via Server COM port, queries stage09Service.getOpticalStatus to ensure the COM port is still physically present in the system. If unplugged, immediately disconnects!
    // c) Keeps dropdown port list fresh without auto-connecting.
    let isPollChecking = false;
    const timer = setInterval(async () => {
      if (!isMounted || isPollChecking) return;
      isPollChecking = true;
      try {
      const currentStatus = opticalStatusRef.current;

      // Case A: WebSerial connected -> verify device is still physically present in browser
      if (currentStatus.connected && currentStatus.source === 'client_webserial' && webSerialService.port) {
        const isStillConnected = await webSerialService.checkPortStillConnected();
        if (!isStillConnected) {
          let recovered = null;
          if (localStorage.getItem('stage9_optical_manual_disconnect') !== 'true') {
            recovered = await unifiedHardwarePortManager.restorePortOnMount({
              role: 'optical',
              stageId: 9,
              stageName: 'Stage 9',
              portType: 'Optical Port',
              config: usbSerialConfig,
              operatorId: currentOperatorId
            }).catch(() => null);
          }
          if (recovered && isMounted) {
            setSelectedOpticalPort(recovered.portName);
            setSelectedPortId(recovered.portName);
            setOpticalStatus(prev => ({
              ...prev,
              connected: true,
              port: recovered.portName,
              friendlyName: recovered.portName,
              source: recovered.source || (recovered.tunnelId ? 'client_webserial' : 'server'),
              tunnelId: recovered.tunnelId || null,
              checking: false
            }));
          } else {
            await handleHardwareDisconnection('Physical USB cable unplugged from laptop.', false);
          }
        }
      }

      // Case B: Server COM port monitoring (reflects Windows Device Manager on Server PC only)
      const serverMode = unifiedHardwarePortManager.isServerMachine();
      if (serverMode || currentStatus.source === 'server') {
        try {
          const res = await stage09Service.getOpticalStatus({
            deviceId: webSerialService.deviceId,
            tunnelId: opticalStatusRef.current?.tunnelId || '',
            allow_server_port: serverMode ? 'true' : 'false'
          });
          if (!isMounted) return;
          if (res?.isServerMachine !== undefined) {
            setIsServerMachine(res.isServerMachine);
          }
          const currentPorts = (res && Array.isArray(res.ports))
            ? res.ports.filter(p => !isDummyPortName(p.friendlyName || p.path))
            : [];
          setAvailableOpticalPorts(currentPorts);

          const optPortsSig = currentPorts.map(p => `${p.path}|${p.friendlyName}`).join(',');
          const optPortsChanged = prevOpticalPortsSigRef.current !== null && prevOpticalPortsSigRef.current !== optPortsSig;
          prevOpticalPortsSigRef.current = optPortsSig;

          // If connected on server PC (or via server source), verify the COM port is still present in Device Manager
          const connectedPath = (currentStatus.port || selectedOpticalPortRef.current || '').toLowerCase();
          const cleanKey = extractPortKey(connectedPath).toLowerCase();
          if (currentStatus.connected && (currentStatus.source === 'server' || (serverMode && cleanKey))) {
            const stillPresent = currentPorts.some(p => {
              const pPath = (p.path || '').toLowerCase();
              const pKey = extractPortKey(pPath).toLowerCase();
              const fKey = extractPortKey(p.friendlyName || '').toLowerCase();
              return pPath === connectedPath || (cleanKey && (pKey === cleanKey || fKey === cleanKey));
            });
            if (!stillPresent) {
              opticalMissingCountRef.current = 0;
              await handleHardwareDisconnection(`Optical Port (${currentStatus.port || 'COM Port'}) removed from Device Manager.`, false);
            } else {
              opticalMissingCountRef.current = 0;
            }
          }

          // Case C: Update available ports list and dropdown options whenever Device Manager changes
          const currentPcb = pcbStatusRef.current;
          if (currentPcb.connected && currentPcb.source === 'server') {
            const connectedPcbPath = (currentPcb.port || '').toLowerCase();
            const cleanPcbKey = extractPortKey(connectedPcbPath).toLowerCase();
            const pcbStillPresent = currentPorts.some(p => {
              const pPath = (p.path || '').toLowerCase();
              const pKey = extractPortKey(pPath).toLowerCase();
              const fKey = extractPortKey(p.friendlyName || '').toLowerCase();
              return pPath === connectedPcbPath || (cleanPcbKey && (pKey === cleanPcbKey || fKey === cleanPcbKey));
            });
            if (!pcbStillPresent) {
              await handleHardwarePcbDisconnection(`PCB Port (${currentPcb.port || 'COM Port'}) removed from Device Manager.`);
            }
          }

          setOpticalStatus(prev => {
            const prevPaths = (prev.ports || []).map(p => p.path).join(',');
            const newPaths = currentPorts.map(p => p.path).join(',');
            if (prevPaths !== newPaths) {
              return { ...prev, ports: currentPorts };
            }
            return prev;
          });

          if (optPortsChanged) {
            await refreshHardwarePortOptions();
          }

          // Case D: Auto-select detected port in dropdown if empty (manual connect only)
          if (!currentStatus.connected && currentPorts.length > 0) {
            setSelectedPortId(prev => {
              if (!prev || (prev.startsWith('server_') && !currentPorts.some(p => `server_${p.path}` === prev))) {
                return `server_${currentPorts[0].path}`;
              }
              return prev;
            });
          }
        } catch (_) { }
      } else {
        // Remote workstation (System 2, 3, 4): Ensure server ports are never exposed to remote clients
        setAvailableOpticalPorts([]);
        if (webSerialService.hasNativeSerial()) {
          try {
            const rawPorts = await navigator.serial.getPorts();
            const activeWebPorts = (rawPorts || []).filter(p => p && p.connected !== false);
            const webSig = activeWebPorts.map((p, idx) => {
              const info = p.getInfo?.() || {};
              return `${info.usbVendorId || 0}:${info.usbProductId || 0}:${idx}`;
            }).join(',');
            if (prevOpticalPortsSigRef.current !== null && prevOpticalPortsSigRef.current !== webSig) {
              await refreshHardwarePortOptions();
            }
            prevOpticalPortsSigRef.current = webSig;
          } catch (_) { }
        }
      }

      // Laser Port hardware monitoring: continuously check if physically unplugged or disconnected
      try {
        const currentLaser = laserStatusRef.current;

        // Case A: Client laptop Web Serial connected
        const currentPcb = pcbStatusRef.current;
        if (currentPcb.connected && currentPcb.source === 'client_webserial' && pcbWebSerialService.port) {
          const isPcbStillConnected = await pcbWebSerialService.checkPortStillConnected();
          if (!isPcbStillConnected) {
            let recoveredPcb = null;
            if (localStorage.getItem('stage9_pcb_manual_disconnect') !== 'true') {
              recoveredPcb = await unifiedHardwarePortManager.restorePortOnMount({
                role: 'pcb',
                stageId: 9,
                stageName: 'Stage 9',
                portType: 'PCB Port',
                config: pcbSerialConfig
              }).catch(() => null);
            }
            if (recoveredPcb && isMounted) {
              setSelectedPcbPort(recoveredPcb.portName);
              setPcbStatus(prev => ({
                ...prev,
                connected: true,
                port: recoveredPcb.portName,
                friendlyName: recoveredPcb.portName,
                source: recoveredPcb.source || 'client_webserial',
                checking: false
              }));
            } else {
              await handleHardwarePcbDisconnection('Physical PCB Port USB cable unplugged from laptop.');
            }
          }
        }

        if (currentLaser.connected && currentLaser.source === 'client_webserial' && laserWebSerialService.port) {
          const isStillConnected = await laserWebSerialService.checkPortStillConnected();
          if (!isStillConnected) {
            let recoveredLaser = null;
            if (localStorage.getItem('stage9_laser_manual_disconnect') !== 'true') {
              recoveredLaser = await unifiedHardwarePortManager.restorePortOnMount({
                role: 'laser',
                stageId: 9,
                stageName: 'Stage 9',
                portType: 'Laser Port',
                config: laserSerialConfig
              }).catch(() => null);
            }
            if (recoveredLaser && isMounted) {
              setSelectedLaserPort(recoveredLaser.portName);
              setSelectedLaserPortId(recoveredLaser.portName);
              setLaserStatus(prev => ({
                ...prev,
                connected: true,
                port: recoveredLaser.portName,
                friendlyName: recoveredLaser.portName,
                source: recoveredLaser.source || 'client_webserial',
                checking: false
              }));
            } else {
              await handleHardwareLaserDisconnection('Physical Laser Port USB cable unplugged from laptop.');
            }
          }
        }

        // Case B: Server COM port hardware monitoring (ONLY when on Server PC or connected via server)
        if (serverMode || currentLaser.source === 'server') {
          const lRes = await stage09Service.getLaserStatus({
            deviceId: webSerialService.deviceId,
            tunnelId: opticalStatusRef.current?.tunnelId || '',
            allow_server_port: serverMode ? 'true' : 'false'
          });
          if (isMounted) {
            const detLaser = (lRes && Array.isArray(lRes.ports))
              ? lRes.ports.filter(p => !isDummyPortName(p.friendlyName || p.path))
              : [];
            setAvailableLaserPorts(detLaser);

            const lasPortsSig = detLaser.map(p => `${p.path}|${p.friendlyName}`).join(',');
            const lasPortsChanged = prevLaserPortsSigRef.current !== null && prevLaserPortsSigRef.current !== lasPortsSig;
            prevLaserPortsSigRef.current = lasPortsSig;

            const connectedLaserPath = (currentLaser.port || '').toLowerCase();
            const cleanLaserKey = extractPortKey(connectedLaserPath).toLowerCase();
            if (currentLaser.connected && (currentLaser.source === 'server' || (serverMode && cleanLaserKey))) {
              const laserStillPresent = detLaser.some(p => {
                const pPath = (p.path || '').toLowerCase();
                const pKey = extractPortKey(pPath).toLowerCase();
                const fKey = extractPortKey(p.friendlyName || '').toLowerCase();
                return pPath === connectedLaserPath || (cleanLaserKey && (pKey === cleanLaserKey || fKey === cleanLaserKey));
              });
              if (!laserStillPresent) {
                laserMissingCountRef.current = 0;
                await handleHardwareLaserDisconnection(`Laser Port (${currentLaser.port || 'COM Port'}) removed from Device Manager.`);
              } else {
                laserMissingCountRef.current = 0;
              }
            } else if (currentLaser.checking) {
              setLaserStatus(prev => ({ ...prev, checking: false }));
            }

            if (lasPortsChanged) {
              await refreshHardwarePortOptions();
            }

            if (!currentLaser.connected && detLaser.length > 0) {
              setSelectedLaserPortId(prev => {
                if (!prev || (prev.startsWith('laser_server_') && !detLaser.some(p => `laser_server_${p.path}` === prev))) {
                  return `laser_server_${detLaser[0].path}`;
                }
                return prev;
              });
            }
          }
        }
      } catch (_) { }
      } finally {
        isPollChecking = false;
      }
    }, 1200);

    return () => {
      isMounted = false;
      unregisterWebSerial();
      unregisterLaserLog();
      unregisterLaserStatus();
      removeListeners();
      removeLaserListeners();
      removePcbListeners();
      clearInterval(timer);
    };
  }, [currentOperatorId]);

  useEffect(() => {
    setRecordsPage(1);
    if (!activeFormId || activeFormId === 'UNASSIGNED') {
      setOperatorCompletedCount(0);
      setBatchCompletedCount(0);
      setDbTargetQuantity(null);
      return;
    }
    loadSavedRecords(activeFormId);
    const refreshSilently = () => loadSavedRecords(activeFormId, true);
    const pollTimer = setInterval(refreshSilently, 8000);
    window.addEventListener('focus', refreshSilently);
    return () => {
      clearInterval(pollTimer);
      window.removeEventListener('focus', refreshSilently);
    };
  }, [activeFormId, currentOperatorId, isOperator, isSupervisor, isQC]);

  // Handle switching active Work ID
  const handleSelectWorkId = (formId) => {
    const selected = workForms.find(f => String(f.form_id) === String(formId) || String(f.id) === String(formId));
    if (!selected) return;

    setActiveFormId(selected.form_id || selected.id);
    setReadMeterStatusMsg(null);
    setLastReadMeterData(null);
    const cfg = selected.print_config || DEFAULT_PRINT_SPECS;
    // Do not pre-populate Serial No, IMEI No, or NIC Sr.No from print_config;
    // they must only appear after reading the meter via Optical Probe (or Demo Read).
    setCurrentConfig({
      ...DEFAULT_PRINT_SPECS,
      ...cfg,
      serialNo: '',
      imei: '',
      nicsrno: '',
      workId: selected.form_id,
      batchNo: selected.batch_no || cfg.batchNo || 'BATCH-2026-01',
      targetQty: selected.target_quantity || cfg.targetQty || 500,
      mfgDate: selected.month_year || cfg.mfgDate || ''
    });
  };

  // Update a single parameter field in current config
  const handleParamChange = (field, value) => {
    if (!canManageWorkId) return; // Read-only for operators
    setCurrentConfig(prev => ({
      ...prev,
      [field]: value
    }));
  };

  // Save changes to current Work ID
  const handleSaveWorkId = async () => {
    const activeForm = workForms.find(f => String(f.form_id) === String(activeFormId) || String(f.id) === String(activeFormId));
    if (!activeForm) return;

    setSaving(true);
    try {
      const targetId = activeForm.id || activeForm.form_id;
      await stageManagementService.updateForm(targetId, {
        batch_no: activeForm.batch_no,
        target_quantity: activeForm.target_quantity,
        completed_quantity: activeForm.completed_quantity,
        description: activeForm.description,
        print_config: currentConfig
      });

      // Update in local state
      setWorkForms(prev => prev.map(f => {
        if (f.id === targetId || f.form_id === targetId) {
          return { ...f, print_config: currentConfig };
        }
        return f;
      }));

      showSuccessAlert(
        'Work ID Updated',
        `Parameters for '${activeForm.form_id}' (Work ID) updated & persisted to PostgreSQL database successfully!`
      );
    } catch (err) {
      console.error('Save error:', err);
      // Fallback local update
      setWorkForms(prev => prev.map(f => {
        if (f.form_id === activeForm.form_id) {
          return { ...f, print_config: currentConfig };
        }
        return f;
      }));
      showSuccessAlert(
        'Work ID Saved',
        `Parameters for '${activeForm.form_id}' updated successfully in local memory!`
      );
    } finally {
      setSaving(false);
    }
  };

  // Start Laser Print Session:
  // When user clicks "Laser Print", do NOT send data immediately.
  // Wait on Laser Machine serial port for F1, F2, F3 queries.
  // The "Laser Print" button hides, and "Stop Laser" button is shown.
  const handleStartLaserPrint = async (options = {}) => {
    const silentAlerts = Boolean(options && !options.nativeEvent && options.silentAlerts);
    const overrideMeter = (options && !options.nativeEvent && options.overrideMeterData) ? options.overrideMeterData : null;
    const effectiveMeter = overrideMeter || lastReadMeterData;

    if (isLaserActive || isPrinting) return false;

    if (!laserStatus.connected) {
      if (!silentAlerts) showErrorAlert('Laser COM Port Required', 'Laser Machine serial COM port is disconnected. Please connect the Laser COM port first.');
      return false;
    }

    if (!opticalStatus.connected && !effectiveMeter?.isDemo && !effectiveMeter?.savedToDb) {
      if (!silentAlerts) showErrorAlert('Optical Cable Required', 'Optical cable is disconnected. Please connect the USB Optical Cable or use Demo Read Meter to execute Laser Print.');
      return false;
    }

    if (!activeWorkForm?.assigned_operator_id && !isSupervisor && !isQC && !isAdmin) {
      if (!silentAlerts) showErrorAlert('Operator Assignment Required', 'Cannot proceed. Please assign an operator to this stage in Stage Management first.');
      return false;
    }

    if (!overrideMeter && isMeterAlreadyPrinted) {
      if (!silentAlerts) showErrorAlert('Meter Already Printed', 'This meter has already been laser printed. Duplicate printing is prohibited.');
      return false;
    }

    if (!overrideMeter && missingMeterFields.length > 0) {
      if (!silentAlerts) showErrorAlert('Missing Meter Details', `Cannot print: ${missingMeterFields.join(', ')} is missing. Please re-update meter details before laser printing.`);
      return false;
    }

    if (!effectiveMeter || !effectiveMeter.serialNo || (!overrideMeter && !hasValidMeterData)) {
      if (!silentAlerts) showErrorAlert('Meter Reading Required', 'Please read a meter using the "Read Meter" button first before executing Laser Print.');
      return false;
    }

    const targetLimitError = checkOperatorTargetLimitReached();
    if (targetLimitError) {
      setPrintLogs(prev => [
        { id: Date.now(), time: new Date().toLocaleTimeString(), msg: `BLOCKED: ${targetLimitError}`, status: 'ERROR' },
        ...prev
      ]);
      if (!silentAlerts) showErrorAlert('Batch Target Reached', targetLimitError);
      return false;
    }

    const targetSerial = String(effectiveMeter.serialNo).trim();
    const targetLaserPort = selectedLaserPort || laserStatus.port || null;
    const nowTime = new Date().toLocaleTimeString();

    setIsLaserActive(true);
    setLaserQueryStatus({ f1: false, f2: false, f3: false });

    setPrintLogs(prev => [
      {
        id: Date.now(),
        time: nowTime,
        msg: `[LASER ARMED] Laser Port (${targetLaserPort || 'COM'}) listening for F1, F2, F3. Waiting for Laser trigger...`,
        status: 'INFO'
      },
      ...prev
    ]);

    try {
      if (laserStatus.source === 'client_webserial' || laserStatus.source === 'local_agent') {
        laserWebSerialService.startLaserSession({
          serialNo: targetSerial,
          imeiNo: effectiveMeter.imeiNo || currentConfig.imei || null,
          nicSrNo: effectiveMeter.nicSrNo || currentConfig.nicsrno || null
        });
      } else {
        await stage09Service.startLaserSession({
          meter_serial_no: targetSerial,
          imei_no: effectiveMeter.imeiNo || currentConfig.imei || null,
          nic_sr_no: effectiveMeter.nicSrNo || currentConfig.nicsrno || null,
          port: targetLaserPort
        });

        // Poll backend session status while laser is active to track F1, F2, F3 queries in real-time
        if (laserPollTimerRef.current) clearInterval(laserPollTimerRef.current);
        laserPollTimerRef.current = setInterval(async () => {
          try {
            const statusRes = await stage09Service.getLaserSessionStatus();
            if (statusRes && statusRes.success) {
              if (statusRes.sent) {
                setLaserQueryStatus(statusRes.sent);
              }
              if (Array.isArray(statusRes.logs) && statusRes.logs.length > 0) {
                setPrintLogs(prev => {
                  const existingKeys = new Set(prev.map(getLogKey));
                  const newLogs = statusRes.logs.filter(l => {
                    const key = getLogKey(l);
                    return !clearedLogKeysRef.current.has(key) && !existingKeys.has(key);
                  });
                  return newLogs.length > 0 ? [...newLogs, ...prev] : prev;
                });
              }
            }
          } catch (_) { }
        }, 500);
      }
      return true;
    } catch (err) {
      console.error('Error starting laser session:', err);
      setIsLaserActive(false);
      if (laserPollTimerRef.current) {
        clearInterval(laserPollTimerRef.current);
        laserPollTimerRef.current = null;
      }
      if (!silentAlerts) showErrorAlert('Laser Start Failed', err.message || 'Could not arm laser communication.');
      return false;
    }
  };

  // Stop Laser Print Session:
  // When operator clicks "Stop Laser", stop serial communication (no more responding to F1/F2/F3).
  // If data was queried and transmitted, persist print in PostgreSQL DB and refresh records.
  const handleStopLaserPrint = async (options = {}) => {
    const silentAlerts = Boolean(options && !options.nativeEvent && options.silentAlerts);
    if (laserPollTimerRef.current) {
      clearInterval(laserPollTimerRef.current);
      laserPollTimerRef.current = null;
    }

    setIsPrinting(true);
    let sessionSent = { ...laserQueryStatus };
    const nowTime = new Date().toLocaleTimeString();

    try {
      if (laserStatus.source === 'client_webserial' || laserStatus.source === 'local_agent') {
        const stopRes = laserWebSerialService.stopLaserSession();
        if (stopRes?.sent) {
          sessionSent = { ...sessionSent, ...stopRes.sent };
        }
      } else {
        const stopRes = await stage09Service.stopLaserSession();
        if (stopRes?.sent) {
          sessionSent = { ...sessionSent, ...stopRes.sent };
        }
        if (Array.isArray(stopRes?.logs) && stopRes.logs.length > 0) {
          setPrintLogs(prev => {
            const existingKeys = new Set(prev.map(getLogKey));
            const newLogs = stopRes.logs.filter(l => {
              const key = getLogKey(l);
              return !clearedLogKeysRef.current.has(key) && !existingKeys.has(key);
            });
            return newLogs.length > 0 ? [...newLogs, ...prev] : prev;
          });
        }
      }

      setIsLaserActive(false);

      const anyDataTransmitted = sessionSent.f1 || sessionSent.f2 || sessionSent.f3;
      const targetSerial = String(lastReadMeterData?.serialNo || currentConfig.serialNo || '').trim();
      const activeForm = workForms.find(f => String(f.form_id) === String(activeFormId) || String(f.id) === String(activeFormId));
      const targetRecordId = lastReadMeterData?.recordId || currentConfig.recordId || null;
      const targetLaserPort = selectedLaserPort || laserStatus.port || null;
      const dynamicStageId = activeForm?.stage_number || stageId || null;
      const effectiveTunnelId = (opticalStatus.source === 'client_webserial' || opticalStatus.source === 'local_agent') ? (opticalStatus.tunnelId || webSerialService.tunnelId) : null;
      const effectiveDeviceId = webSerialService.deviceId;

      setPrintLogs(prev => [
        {
          id: Date.now(),
          time: nowTime,
          msg: `[LASER STOPPED] Serial communication stopped by operator. F3(Serial): ${sessionSent.f3 ? 'SENT' : 'NO'}, F2(NIC): ${sessionSent.f2 ? 'SENT' : 'NO'}, F1(IMEI): ${sessionSent.f1 ? 'SENT' : 'NO'}.`,
          status: 'INFO'
        },
        ...prev
      ]);

      if (targetSerial) {
        if (lastReadMeterData?.isDemo) {
          // DEMO PRINT: DO NOT SAVE TO DATABASE!
          setPrintLogs(prev => [
            {
              id: Date.now(),
              time: nowTime,
              msg: `[DEMO COMPLETE] Demo meter (S/N: ${targetSerial}) laser marking test completed. Demo data was NOT saved to database.`,
              status: 'SUCCESS'
            },
            ...prev
          ]);

          showSuccessAlert(
            'Demo Laser Test Complete',
            'Laser communication stopped.\n\n(Demo Mode: Serial communication stopped. Demo data was NOT saved to the database.)'
          );
        } else {
          // REAL METER: Update print status in PostgreSQL DB and increment completed quantity
          const res = await stage09Service.printMeter({
            id: targetRecordId,
            work_id: activeForm?.form_id || activeFormId,
            stage_id: dynamicStageId,
            meter_serial_no: targetSerial,
            imei_no: lastReadMeterData?.imeiNo || currentConfig.imei || null,
            nic_sr_no: lastReadMeterData?.nicSrNo || currentConfig.nicsrno || null,
            port: targetLaserPort,
            laser_port: targetLaserPort,
            laser_source: laserStatus.source || 'server',
            client_webserial: laserStatus.source === 'client_webserial' || laserStatus.source === 'local_agent',
            already_transmitted: true,
            alreadyTransmitted: true,
            operator_id: currentOperatorId || 'OPERATOR',
            operator_name: currentUser?.name || currentUser?.user_name || null,
            user_role: currentUser?.role || null,
            tunnel_id: effectiveTunnelId,
            device_id: effectiveDeviceId
          });

          if (res && res.success) {
            const updatedRecord = res.record || {};
            const printedTimeStr = updatedRecord.print_at
              ? new Date(updatedRecord.print_at).toLocaleString()
              : new Date().toLocaleString();

            if (Array.isArray(res.logs) && res.logs.length > 0) {
              setPrintLogs(prev => [...res.logs, ...prev]);
            }

            if (activeForm) {
              syncProgressFromResponse(res);
              const newCompleted = res.printedCount !== undefined
                ? Math.max((activeForm.completed_quantity || 0) + 1, res.printedCount)
                : (typeof res.batch_completed_count === 'number' ? res.batch_completed_count : ((activeForm.completed_quantity || 0) + 1));
              activeForm.completed_quantity = newCompleted;
              setWorkForms([...workForms]);
              stageManagementService.updateForm(activeForm.id || activeForm.form_id, {
                completed_quantity: newCompleted
              }).catch(() => { });
            }

            await loadSavedRecords(activeForm?.form_id || activeFormId);

            if (!silentAlerts) {
              showSuccessAlert(
                'Laser Print Completed',
                `Print Status: ${updatedRecord.print || 'printed'}\nPrint At: ${printedTimeStr}`
              );
            }
          } else {
            if (!silentAlerts) showErrorAlert('Laser Print Update Failed', res?.message || 'Could not update print record.');
          }
        }
      } else {
        if (!silentAlerts) {
          showSuccessAlert(
            'Laser Stopped',
            'Laser communication stopped.'
          );
        }
      }
    } catch (err) {
      console.error('Error stopping laser print:', err);
      if (!silentAlerts) showErrorAlert('Stop Laser Error', err.message || 'Error stopping laser communication.');
    } finally {
      setIsPrinting(false);
      setIsLaserActive(false);
      // ALWAYS clear Serial No, IMEI No, and NIC Sr. No when stop laser is clicked or print is finished
      setCurrentConfig(prev => ({
        ...prev,
        recordId: null,
        serialNo: '',
        imei: '',
        deviceNo: '',
        nicsrno: ''
      }));
      setLastReadMeterData(null);
      laserWebSerialService.setActiveMeter(null);
      setReadMeterStatusMsg(null);
      setLaserQueryStatus({ f1: false, f2: false, f3: false });
    }
  };

  // Refs for latest handlers used inside PCB Port automation callbacks
  const handleReadMeterOpticalRef = useRef(handleReadMeterOptical);
  handleReadMeterOpticalRef.current = handleReadMeterOptical;
  const handleStartLaserPrintRef = useRef(handleStartLaserPrint);
  handleStartLaserPrintRef.current = handleStartLaserPrint;
  const handleStopLaserPrintRef = useRef(handleStopLaserPrint);
  handleStopLaserPrintRef.current = handleStopLaserPrint;

  // PCB Port Automation: Wait for Cycle Start when all 3 ports connect; run STATUS_REQUEST only after Cycle Start
  useEffect(() => {
    if (!pcbStatus.connected) {
      clearPcbReadRetryTimer();
      if (pcbWaitTimerRef.current) {
        clearInterval(pcbWaitTimerRef.current);
        pcbWaitTimerRef.current = null;
      }
      setPcbWaitSeconds(0);
      setPcbControllerAck(false);
      setPcbFlowState('DISCONNECTED');
      return;
    }

    if (!opticalStatus.connected || !laserStatus.connected) {
      if (pcbFlowStateRef.current !== 'WAITING_PORTS') {
        setPcbFlowState('WAITING_PORTS');
      }
      return;
    }

    if (pcbFlowStateRef.current === 'DISCONNECTED' || pcbFlowStateRef.current === 'WAITING_PORTS') {
      setPcbFlowState('READY_TO_START');
    }
  }, [pcbStatus.connected, opticalStatus.connected, laserStatus.connected]);

  useEffect(() => {
    if (pcbFlowState !== 'INIT_STATUS' || !pcbStatus.connected || !opticalStatus.connected || !laserStatus.connected) {
      return undefined;
    }

    const sendStatusReq = () => {
      if (!pcbStatusRef.current.connected || pcbFlowStateRef.current !== 'INIT_STATUS') return;
      pcbWebSerialService.sendCommand('STATUS_REQUEST').catch((err) => {
        setPrintLogs(prev => [
          { id: Date.now(), time: new Date().toLocaleTimeString(), msg: `[PCB ERROR] Failed to send STATUS_REQUEST: ${err.message}`, status: 'ERROR' },
          ...prev
        ]);
      });
    };
    const initDelayTimer = setTimeout(sendStatusReq, 300);
    const initRetryTimer = setInterval(sendStatusReq, 2500);
    return () => {
      clearTimeout(initDelayTimer);
      clearInterval(initRetryTimer);
    };
  }, [pcbFlowState, pcbStatus.connected, opticalStatus.connected, laserStatus.connected]);

  // PCB Port Serial RX, Log & Disconnect Listener
  useEffect(() => {
    const unsubLog = pcbWebSerialService.onLog((msg, status) => {
      setPrintLogs(prev => [
        { id: Date.now() + Math.random(), time: new Date().toLocaleTimeString(), msg, status: status || 'INFO' },
        ...prev
      ]);
    });

    const unsubStatus = pcbWebSerialService.onStatus((st) => {
      if (!st.connected && pcbStatusRef.current.connected) {
        clearPcbReadRetryTimer();
        if (pcbWaitTimerRef.current) {
          clearInterval(pcbWaitTimerRef.current);
          pcbWaitTimerRef.current = null;
        }
        setPcbWaitSeconds(0);
        setPcbControllerAck(false);
        setPcbFlowState('DISCONNECTED');
        setPcbStatus(prev => ({ ...prev, connected: false, port: null, friendlyName: null, source: 'disconnected', checking: false }));
      }
    });

    const unsubMsg = pcbWebSerialService.onMessage(async (rawLine) => {
      const clean = String(rawLine || '').trim();
      const upper = clean.toUpperCase();
      const nowStr = new Date().toLocaleTimeString();

      setPrintLogs(prev => [
        { id: Date.now() + Math.random(), time: nowStr, msg: `[PCB RX] ${clean}`, status: 'INFO' },
        ...prev
      ]);

      const state = pcbFlowStateRef.current;

      if (upper === 'CONTROLLER_RESET') {
        clearPcbReadRetryTimer();
        if (pcbWaitTimerRef.current) {
          clearInterval(pcbWaitTimerRef.current);
          pcbWaitTimerRef.current = null;
        }
        setPcbWaitSeconds(0);
        setPcbControllerAck(false);
        const allConnected = Boolean(pcbStatusRef.current.connected && opticalStatusRef.current.connected && laserStatusRef.current.connected);
        setPcbFlowState(allConnected ? 'READY_TO_START' : 'WAITING_PORTS');
        setPrintLogs(prev => [
          { id: Date.now() + Math.random(), time: nowStr, msg: '[PCB CYCLE] Received "CONTROLLER_RESET". Cycle Start enabled.', status: 'SUCCESS' },
          ...prev
        ]);
      } else if (upper === 'STATUS_OK' && state === 'INIT_STATUS') {
        setPcbFlowState('INIT_PREPARE');
        setPrintLogs(prev => [
          { id: Date.now() + Math.random(), time: nowStr, msg: '[PCB INIT] Received "STATUS_OK". Sending "PREPARE_FOR_PRINTING"...', status: 'SUCCESS' },
          ...prev
        ]);
        await pcbWebSerialService.sendCommand('PREPARE_FOR_PRINTING').catch(() => { });
      } else if ((upper === 'PREPARED_OK' || upper === 'PREPARE_OK') && state === 'INIT_PREPARE') {
        setPcbFlowState('WAIT_READY');
        setPrintLogs(prev => [
          { id: Date.now() + Math.random(), time: nowStr, msg: `[PCB LOOP] Received "${clean}". Waiting for "MACHINE_READY"...`, status: 'SUCCESS' },
          ...prev
        ]);
      } else if ((upper === 'MICHANE_READY' || upper === 'MACHINE_READY' || upper === 'METER_READY') && (state === 'WAIT_READY' || state === 'INIT_PREPARE' || state === 'INIT_STATUS' || state === 'ABORTING')) {
        if (pcbWaitTimerRef.current) {
          clearInterval(pcbWaitTimerRef.current);
          pcbWaitTimerRef.current = null;
        }
        setPcbControllerAck(false);
        setPcbFlowState('WAIT_10S');
        setPcbWaitSeconds(10);
        setPrintLogs(prev => [
          { id: Date.now() + Math.random(), time: nowStr, msg: `[PCB LOOP] Received "${clean}". Sending "OK" & waiting 10s before enabling Read Meter...`, status: 'INFO' },
          ...prev
        ]);
        await pcbWebSerialService.sendCommand('OK').catch(() => { });

        let remaining = 10;
        pcbWaitTimerRef.current = setInterval(async () => {
          if (!pcbStatusRef.current.connected) {
            clearInterval(pcbWaitTimerRef.current);
            pcbWaitTimerRef.current = null;
            return;
          }
          remaining -= 1;
          setPcbWaitSeconds(remaining);

          if (remaining <= 0) {
            clearInterval(pcbWaitTimerRef.current);
            pcbWaitTimerRef.current = null;
            setPcbWaitSeconds(0);
            pcbFlowStateRef.current = 'READING_METER';
            setPcbFlowState('READING_METER');

            const scheduleReadRetry = (reasonMsg) => {
              clearPcbReadRetryTimer();
              if (!pcbStatusRef.current.connected || pcbFlowStateRef.current !== 'READING_METER') return;
              setPrintLogs(prev => [
                { id: Date.now() + Math.random(), time: new Date().toLocaleTimeString(), msg: `${reasonMsg} Retrying Read Meter in 2s...`, status: 'WARNING' },
                ...prev
              ]);
              pcbReadRetryTimerRef.current = setTimeout(() => {
                pcbReadRetryTimerRef.current = null;
                if (!pcbStatusRef.current.connected || pcbFlowStateRef.current !== 'READING_METER') return;
                runCycleReadAttempt();
              }, 2000);
            };

            const runCycleReadAttempt = async () => {
              if (!pcbStatusRef.current.connected || pcbFlowStateRef.current !== 'READING_METER') return;

              if (!opticalStatusRef.current.connected) {
                let recoveredOpt = null;
                try {
                  if (localStorage.getItem('stage9_optical_manual_disconnect') !== 'true') {
                    recoveredOpt = await unifiedHardwarePortManager.restorePortOnMount({
                      role: 'optical',
                      stageId: 9,
                      stageName: 'Stage 9',
                      portType: 'Optical Port',
                      config: usbSerialConfig,
                      operatorId: currentOperatorId
                    });
                  }
                } catch (_) { }

                if (recoveredOpt) {
                  setSelectedOpticalPort(recoveredOpt.portName);
                  setSelectedPortId(recoveredOpt.portName);
                  setOpticalStatus(prev => ({
                    ...prev,
                    connected: true,
                    port: recoveredOpt.portName,
                    friendlyName: recoveredOpt.portName,
                    source: recoveredOpt.source || (recoveredOpt.tunnelId ? 'client_webserial' : 'server'),
                    tunnelId: recoveredOpt.tunnelId || null,
                    checking: false
                  }));
                } else {
                  scheduleReadRetry('[PCB READ RETRY] Optical Port is disconnected.');
                  return;
                }
              }

              setPrintLogs(prev => [
                { id: Date.now() + Math.random(), time: new Date().toLocaleTimeString(), msg: '[PCB LOOP] Reading meter via Optical Port...', status: 'INFO' },
                ...prev
              ]);

              const readRes = await handleReadMeterOpticalRef.current({ silentAlerts: true });
              if (!pcbStatusRef.current.connected || pcbFlowStateRef.current !== 'READING_METER') return;

              if (readRes && readRes.success && readRes.meterData) {
                const laserStarted = await handleStartLaserPrintRef.current({
                  silentAlerts: true,
                  overrideMeterData: readRes.meterData
                });
                if (!pcbStatusRef.current.connected || pcbFlowStateRef.current !== 'READING_METER') return;
                if (laserStarted) {
                  clearPcbReadRetryTimer();
                  pcbFlowStateRef.current = 'PRINTING';
                  setPcbFlowState('PRINTING');
                  setPrintLogs(prev => [
                    { id: Date.now() + Math.random(), time: new Date().toLocaleTimeString(), msg: '[PCB PRINT] Meter read success & Laser armed. Sending "START_PRINT"...', status: 'SUCCESS' },
                    ...prev
                  ]);
                  await pcbWebSerialService.sendCommand('START_PRINT').catch(() => { });
                } else {
                  setLastReadMeterData(null);
                  scheduleReadRetry('[PCB READ RETRY] Laser arming failed.');
                }
              } else {
                setLastReadMeterData(null);
                setCurrentConfig(prev => ({
                  ...prev,
                  recordId: null,
                  serialNo: '',
                  imei: '',
                  deviceNo: '',
                  nicsrno: ''
                }));
                scheduleReadRetry('[PCB READ RETRY] Meter not reading / incomplete.');
              }
            };

            await runCycleReadAttempt();
          }
        }, 1000);
      } else if (upper === 'OK' && state === 'PRINTING') {
        setPcbControllerAck(true);
        setPrintLogs(prev => [
          { id: Date.now() + Math.random(), time: nowStr, msg: '[PCB PRINT] Printing.... (Controller replied "OK")', status: 'SUCCESS' },
          ...prev
        ]);
      } else if (upper === 'ABORTED') {
        clearPcbReadRetryTimer();
        if (pcbWaitTimerRef.current) {
          clearInterval(pcbWaitTimerRef.current);
          pcbWaitTimerRef.current = null;
        }
        setPcbWaitSeconds(0);
        setPcbControllerAck(false);
        setPcbFlowState('WAIT_READY');
        setReadMeterStatusMsg({
          text: '⚠️ Cycle Aborted — waiting for next MICHANE_READY',
          time: nowStr,
          type: 'ERROR'
        });
        setPrintLogs(prev => [
          { id: Date.now() + Math.random(), time: nowStr, msg: '[PCB ABORTED] Cycle cancelled by PCB controller. Waiting for next "MICHANE_READY"...', status: 'WARNING' },
          ...prev
        ]);
      } else if ((upper === 'PRINT_COMPLETED' || upper === 'PRINT_COMPLETEED') && state === 'PRINTING') {
        setPrintLogs(prev => [
          { id: Date.now() + Math.random(), time: nowStr, msg: '[PCB PRINT] Received "PRINT_COMPLETED". Sending "ACK", stopping Laser & saving to DB...', status: 'SUCCESS' },
          ...prev
        ]);
        await pcbWebSerialService.sendCommand('ACK').catch(() => { });
        await handleStopLaserPrintRef.current({ silentAlerts: true });
        setPcbControllerAck(false);
        setPcbFlowState('WAIT_READY');
        setPrintLogs(prev => [
          { id: Date.now() + Math.random(), time: new Date().toLocaleTimeString(), msg: '[PCB LOOP] Laser print saved to DB. Waiting for next "MACHINE_READY"...', status: 'SUCCESS' },
          ...prev
        ]);
      }
    });

    return () => {
      unsubLog();
      unsubStatus();
      unsubMsg();
      clearPcbReadRetryTimer();
      if (pcbWaitTimerRef.current) {
        clearInterval(pcbWaitTimerRef.current);
        pcbWaitTimerRef.current = null;
      }
    };
  }, []);

  // Operator Abort: Cancel current PCB cycle, stop laser (without DB save), send ABORT, wait for ABORTED -> MICHANE_READY
  const handleAbortPcbCycle = async () => {
    if (!pcbStatus.connected) return;
    clearPcbReadRetryTimer();
    if (pcbWaitTimerRef.current) {
      clearInterval(pcbWaitTimerRef.current);
      pcbWaitTimerRef.current = null;
    }
    if (laserPollTimerRef.current) {
      clearInterval(laserPollTimerRef.current);
      laserPollTimerRef.current = null;
    }
    if (isLaserActive) {
      try {
        if (laserStatus.source === 'client_webserial' || laserStatus.source === 'local_agent') {
          laserWebSerialService.stopLaserSession();
        } else {
          await stage09Service.stopLaserSession();
        }
      } catch (_) { }
      setIsLaserActive(false);
    }

    setPcbWaitSeconds(0);
    setPcbControllerAck(false);
    setPcbFlowState('ABORTING');
    setCurrentConfig(prev => ({
      ...prev,
      recordId: null,
      serialNo: '',
      imei: '',
      deviceNo: '',
      nicsrno: ''
    }));
    setLastReadMeterData(null);
    laserWebSerialService.setActiveMeter(null);
    setLaserQueryStatus({ f1: false, f2: false, f3: false });
    setReadMeterStatusMsg({
      text: '⚠️ Aborting cycle — waiting for "ABORTED" from PCB...',
      time: new Date().toLocaleTimeString(),
      type: 'ERROR'
    });
    setPrintLogs(prev => [
      { id: Date.now() + Math.random(), time: new Date().toLocaleTimeString(), msg: '[PCB ABORT] Operator clicked Abort. Sending "ABORT"...', status: 'WARNING' },
      ...prev
    ]);
    await pcbWebSerialService.sendCommand('ABORT').catch((err) => {
      setPrintLogs(prev => [
        { id: Date.now() + Math.random(), time: new Date().toLocaleTimeString(), msg: `[PCB ERROR] Failed to send ABORT: ${err.message}`, status: 'ERROR' },
        ...prev
      ]);
      setPcbFlowState('WAIT_READY');
    });
  };

  // Cycle Start: Send CYCLE_START to PCB Port and start STATUS_REQUEST automation
  const handleCycleStart = async () => {
    if (!pcbStatusRef.current.connected || !opticalStatusRef.current.connected || !laserStatusRef.current.connected) {
      return;
    }
    setShowTerminal(true);
    setPcbWaitSeconds(0);
    setPcbControllerAck(false);
    setPrintLogs(prev => [
      { id: Date.now() + Math.random(), time: new Date().toLocaleTimeString(), msg: '[PCB CYCLE] Operator clicked Cycle Start. Sending "CYCLE_START" & starting STATUS_REQUEST...', status: 'INFO' },
      ...prev
    ]);
    try {
      await pcbWebSerialService.sendCommand('CYCLE_START');
    } catch (err) {
      setPrintLogs(prev => [
        { id: Date.now() + Math.random(), time: new Date().toLocaleTimeString(), msg: `[PCB ERROR] Failed to send CYCLE_START: ${err.message}`, status: 'ERROR' },
        ...prev
      ]);
    }
    pcbFlowStateRef.current = 'INIT_STATUS';
    setPcbFlowState('INIT_STATUS');
  };

  // Cycle Stop: Send CYCLE_STOP to PCB Port and wait for CONTROLLER_RESET
  const handleCycleStop = async () => {
    if (!pcbStatusRef.current.connected) return;
    clearPcbReadRetryTimer();
    if (pcbWaitTimerRef.current) {
      clearInterval(pcbWaitTimerRef.current);
      pcbWaitTimerRef.current = null;
    }
    if (laserPollTimerRef.current) {
      clearInterval(laserPollTimerRef.current);
      laserPollTimerRef.current = null;
    }
    if (isLaserActive) {
      try {
        if (laserStatus.source === 'client_webserial' || laserStatus.source === 'local_agent') {
          laserWebSerialService.stopLaserSession();
        } else {
          await stage09Service.stopLaserSession();
        }
      } catch (_) { }
      setIsLaserActive(false);
    }

    setPcbWaitSeconds(0);
    setPcbControllerAck(false);
    pcbFlowStateRef.current = 'STOPPING';
    setPcbFlowState('STOPPING');
    setPrintLogs(prev => [
      { id: Date.now() + Math.random(), time: new Date().toLocaleTimeString(), msg: '[PCB CYCLE] Operator clicked Cycle Stop. Sending "CYCLE_STOP" & waiting for "CONTROLLER_RESET"...', status: 'WARNING' },
      ...prev
    ]);
    await pcbWebSerialService.sendCommand('CYCLE_STOP').catch((err) => {
      setPrintLogs(prev => [
        { id: Date.now() + Math.random(), time: new Date().toLocaleTimeString(), msg: `[PCB ERROR] Failed to send CYCLE_STOP: ${err.message}`, status: 'ERROR' },
        ...prev
      ]);
      setPcbFlowState('READY_TO_START');
    });
  };

  // Open Create Work ID Modal
  const handleOpenCreateModal = () => {
    let maxIdx = 0;
    workForms.forEach((f) => {
      const match = (f.form_id || '').match(/WORK-STG9-(\d+)/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxIdx) maxIdx = num;
      }
    });
    if (maxIdx === 0) maxIdx = workForms.length;
    let nextIdx = maxIdx + 1;
    let candidateId = `WORK-STG9-${String(nextIdx).padStart(3, '0')}`;
    while (workForms.some((f) => (f.form_id || '').trim().toLowerCase() === candidateId.toLowerCase())) {
      nextIdx++;
      candidateId = `WORK-STG9-${String(nextIdx).padStart(3, '0')}`;
    }

    setNewFormId(candidateId);
    setNewFormTitle(`Custom Meter Body Print Work Order ${nextIdx}`);
    setNewBatchNo(`BATCH-2026-${String(nextIdx).padStart(2, '0')}`);
    setNewMonthYear('');
    setNewTargetQty(500);
    setNewDescription('Front full laser print with customized parameter mapping.');
    setNewCustomText('ZENMETER SMART METER');
    setIsCreateModalOpen(true);
  };

  // Create new Work ID
  const handleCreateNewForm = async (e) => {
    e.preventDefault();
    const trimmedId = newFormId.trim();
    if (!trimmedId) {
      showErrorAlert('Validation Error', 'Work ID is required.');
      return;
    }

    // Client-side Duplicate Check
    const isDuplicate = workForms.some(
      (f) => (f.form_id || '').trim().toLowerCase() === trimmedId.toLowerCase()
    );
    if (isDuplicate) {
      showErrorAlert(
        'Duplicate Work ID',
        `Work ID '${trimmedId}' already exists. Please choose a unique Work ID.`
      );
      return;
    }

    try {
      const newConfig = {
        ...DEFAULT_PRINT_SPECS,
        customLogoText: newCustomText || 'ZENMETER SMART METER',
        mfgDate: newMonthYear.trim() || '',
        variableTexts: [
          {
            id: 'vt-1',
            text: newCustomText || 'ZENMETER SMART METER',
            x: 95,
            y: 42,
            leftPercent: 22.6,
            topPercent: 9.3,
            fontSize: 13,
            fontWeight: 'bold',
            color: '#0f172a'
          }
        ],
        serialNo: `${String(workForms.length * 100 + 1).padStart(3, '0')}`,
        imei: `${String(Date.now()).slice(-4)}`
      };

      const res = await stageManagementService.createForm({
        form_id: trimmedId,
        stage_number: stageId,
        stage_name: stageTitle,
        form_title: newFormTitle.trim(),
        batch_no: newBatchNo.trim(),
        month_year: newMonthYear.trim() || '',
        target_quantity: Number(newTargetQty),
        completed_quantity: 0,
        description: newDescription,
        print_config: newConfig,
        created_by: currentUserName,
        updated_by: currentUserName
      });

      const created = res.form || res.data || {
        id: Date.now(),
        form_id: trimmedId,
        stage_number: stageId,
        form_title: newFormTitle.trim(),
        batch_no: newBatchNo.trim(),
        month_year: newMonthYear.trim() || '',
        target_quantity: Number(newTargetQty),
        completed_quantity: 0,
        description: newDescription,
        print_config: newConfig,
        created_by: currentUserName,
        updated_by: currentUserName
      };

      setWorkForms((prev) => [created, ...prev]);
      setActiveFormId(created.form_id);
      setCurrentConfig({ ...newConfig, workId: created.form_id });
      setIsCreateModalOpen(false);

      showSuccessAlert(
        'Work ID Created',
        `New Work Order '${created.form_id}' created successfully for ${stageTitle}!`
      );
    } catch (err) {
      showErrorAlert('Creation Failed', err.message || 'Could not create Work Order');
    }
  };

  // Print High-Res Printable Label Dialog
  const handlePrintLabel = () => {
    window.print();
  };

  // Date formatting helper: dd/mm/yyyy hh:mm AM/PM
  const formatDateTimeDDMMYYYY = (dateStr) => {
    if (!dateStr) return '-';
    try {
      const normalizedStr = typeof dateStr === 'string' ? dateStr.replace(' ', 'T') : dateStr;
      const d = new Date(normalizedStr);
      if (isNaN(d.getTime())) return String(dateStr);

      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();

      let hours = d.getHours();
      const minutes = String(d.getMinutes()).padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12;
      hours = hours ? hours : 12;
      const formattedHours = String(hours).padStart(2, '0');

      return `${day}/${month}/${year} ${formattedHours}:${minutes} ${ampm}`;
    } catch (e) {
      return String(dateStr);
    }
  };

  const printedRecordsCount = useMemo(() => {
    return (savedMeterRecords || []).filter(r => r.print === 'printed' || r.print === 'PRINTED').length;
  }, [savedMeterRecords]);

  // Actively assigned form object for Stage 9
  const activeWorkForm = workForms.find(f => Boolean(f.assigned_operator_id) && f.status !== 'DE-ACTIVE' && f.status !== 'COMPLETED') || null;
  const targetQuantity = dbTargetQuantity || Number(activeWorkForm?.target_quantity) || 500;
  const displayedCompletedCount = typeof batchCompletedCount === 'number'
    ? batchCompletedCount
    : printedRecordsCount;
  const progressPercentage = Math.round((displayedCompletedCount / targetQuantity) * 100);
  const progressBarWidth = Math.min(100, progressPercentage);

  return (
    <div className="container-fluid px-0 pb-4 font-sans">
      {/* Top Header Bar */}
      {/* <div className="row mb-4">
        <div className="col-12">
          <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 bg-white p-3 p-md-3.5 rounded-3 shadow-sm border">
            <div className="d-flex align-items-center gap-2 flex-wrap">
              <h1 className="fs-3 mb-0 fw-bold text-dark d-flex align-items-center gap-2">
                <i className="ti ti-printer text-primary"></i>
                <span>Meter Box Body Laser Print Console</span>
              </h1>
              <span className="badge text-white font-mono px-2.5 py-1 fs-6 shadow-2xs" style={{ backgroundColor: '#ff5c00' }}>
                Stage {stageId}
              </span>
            </div>
          </div>
        </div>
      </div> */}

      {/* Work ID Switcher Ribbon & Port Connectivity Header Bar */}
      <div className="card shadow-2xs border-0 mb-4 bg-white">
        <div className="card-body py-2 px-3">
          <div className="row align-items-center g-2">
            {/* Active Work ID Info */}
            <div className="col-xxl-4 col-12">
              {!activeWorkForm || !activeWorkForm.assigned_operator_id ? (
                <div className="text-secondary small fst-italic d-flex align-items-center gap-1.5 py-1">
                  <i className="ti ti-info-circle text-warning fs-5"></i>
                  <span>No Work ID currently assigned to Stage #{stageId}. Assign a Work ID in Stage Management to start production.</span>
                </div>
              ) : (
                <div className="small font-mono text-secondary d-flex align-items-center gap-2 flex-wrap">
                  <span className="d-inline-flex align-items-center gap-1.5">
                    <i className="ti ti-id-badge text-primary fs-5"></i>
                    <strong className="text-dark">ACTIVE WORK ID:</strong>{' '}
                    <span className="text-dark fw-bold">{activeWorkForm.form_id}</span>
                  </span>
                  <span className="text-muted">|</span>
                  <span>
                    <strong>Batch:</strong> <span className="text-dark fw-bold">{activeWorkForm.batch_no}</span>
                  </span>
                  {activeWorkForm.month_year && (
                    <>
                      <span className="text-muted">|</span>
                      <span>
                        <strong>Date:</strong> <span className="text-dark fw-bold">{activeWorkForm.month_year}</span>
                      </span>
                    </>
                  )}
                  {!hideProductionMetrics && (
                    <>
                      <span className="text-muted">|</span>
                      <span>
                        <strong>Target:</strong> <span className="text-dark fw-bold" style={{ fontWeight: 800, fontSize: '1.15em' }}>{targetQuantity}</span>
                      </span>
                      <span className="text-muted">|</span>
                      <span>
                        <strong>Completed:</strong> <span className="text-success fw-bold" style={{ fontWeight: 800, fontSize: '1.15em' }}>{displayedCompletedCount}</span>
                      </span>
                      <span className="text-muted">|</span>
                      <span>
                        <strong>Remaining:</strong>{' '}
                        <span className="fw-bold" style={{ color: '#ea580c', fontWeight: 800, fontSize: '1.15em' }}>
                          {Math.max(0, Number(targetQuantity || 0) - Number(displayedCompletedCount || 0))}
                        </span>
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Ports Group: Optical Port, Laser Port, PCB Port */}
            <div className="col-xxl-8 col-12">
              <div className="row g-2">
                {/* Optical Port Card */}
                <div className="col-md-4 col-sm-6 col-12">
              <div
                className="p-2 rounded-3 bg-white border border-light-subtle shadow-2xs d-flex align-items-center justify-content-between"
                style={{ gap: '8px' }}
              >
                <div className="d-flex align-items-center overflow-hidden" style={{ gap: '8px', minWidth: 0, flex: '1 1 0' }}>
                  <div
                    className="rounded-2 d-flex align-items-center justify-content-center flex-shrink-0 bg-light text-secondary border border-secondary-subtle"
                    style={{ width: '34px', height: '34px' }}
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
                    refreshPairedPorts();
                    refreshHardwarePortOptions();
                  }}
                  title="Configure Optical Port COM Settings"
                >
                  <i className="ti ti-settings" style={{ fontSize: '13px' }}></i>
                  <span>Settings</span>
                </button>
              </div>
            </div>

                {/* Laser Port Card */}
                <div className="col-md-4 col-sm-6 col-12">
              <div
                className="p-2 rounded-3 bg-white border border-light-subtle shadow-2xs d-flex align-items-center justify-content-between"
                style={{ gap: '8px' }}
              >
                <div className="d-flex align-items-center overflow-hidden" style={{ gap: '8px', minWidth: 0, flex: '1 1 0' }}>
                  <div
                    className="rounded-2 d-flex align-items-center justify-content-center flex-shrink-0 bg-light text-secondary border border-secondary-subtle"
                    style={{ width: '34px', height: '34px' }}
                  >
                    <i
                      className={`ti ${laserStatus.checking
                        ? 'ti-loader spin text-warning'
                        : laserStatus.connected
                          ? 'ti-printer text-success'
                          : 'ti-printer-off'
                        } fs-4`}
                    ></i>
                  </div>
                  <div className="d-flex flex-column justify-content-center" style={{ gap: '2px', minWidth: 0 }}>
                    <div className="fw-semibold text-dark text-nowrap" style={{ fontSize: '13px', lineHeight: 1.2 }}>
                      Laser Port
                    </div>
                    <div className="d-flex align-items-center small text-nowrap" style={{ gap: '5px', fontSize: '11px' }}>
                      <span
                        className={`rounded-circle d-inline-block flex-shrink-0 ${laserStatus.connected
                          ? 'bg-success'
                          : laserStatus.checking
                            ? 'bg-warning'
                            : 'bg-danger'
                          }`}
                        style={{ width: '6px', height: '6px' }}
                      ></span>
                      <span
                        className={`fw-medium text-truncate ${laserStatus.connected
                          ? 'text-success'
                          : laserStatus.checking
                            ? 'text-warning-emphasis'
                            : 'text-muted'
                          }`}
                        title={
                          laserStatus.connected
                            ? (laserStatus.friendlyName || selectedLaserPort || laserStatus.port || 'Connected')
                            : laserStatus.checking
                              ? 'Connecting...'
                              : 'Disconnected'
                        }
                      >
                        {laserStatus.connected
                          ? (laserStatus.friendlyName || selectedLaserPort || laserStatus.port || 'Connected')
                          : laserStatus.checking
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
                    setShowLaserSettings(true);
                    refreshPairedLaserPorts();
                    refreshHardwarePortOptions();
                  }}
                  title="Configure Laser Port COM Settings"
                >
                  <i className="ti ti-settings" style={{ fontSize: '13px' }}></i>
                  <span>Settings</span>
                </button>
              </div>
            </div>

                {/* PCB Port Card */}
                <div className="col-md-4 col-sm-6 col-12">
                  <div
                    className="p-2 rounded-3 bg-white border border-light-subtle shadow-2xs d-flex align-items-center justify-content-between"
                    style={{ gap: '8px' }}
                  >
                    <div className="d-flex align-items-center overflow-hidden" style={{ gap: '8px', minWidth: 0, flex: '1 1 0' }}>
                      <div
                        className="rounded-2 d-flex align-items-center justify-content-center flex-shrink-0 bg-light text-secondary border border-secondary-subtle"
                        style={{ width: '34px', height: '34px' }}
                      >
                        <i
                          className={`ti ${pcbStatus.checking
                            ? 'ti-loader spin text-warning'
                            : pcbStatus.connected
                              ? 'ti-cpu text-success'
                              : 'ti-cpu'
                            } fs-4`}
                        ></i>
                      </div>
                      <div className="d-flex flex-column justify-content-center" style={{ gap: '2px', minWidth: 0 }}>
                        <div className="fw-semibold text-dark text-nowrap" style={{ fontSize: '13px', lineHeight: 1.2 }}>
                          PCB Port
                        </div>
                        <div className="d-flex align-items-center small text-nowrap" style={{ gap: '5px', fontSize: '11px' }}>
                          <span
                            className={`rounded-circle d-inline-block flex-shrink-0 ${pcbStatus.connected
                              ? 'bg-success'
                              : pcbStatus.checking
                                ? 'bg-warning'
                                : 'bg-danger'
                              }`}
                            style={{ width: '6px', height: '6px' }}
                          ></span>
                          <span
                            className={`fw-medium text-truncate ${pcbStatus.connected
                              ? 'text-success'
                              : pcbStatus.checking
                                ? 'text-warning-emphasis'
                                : 'text-muted'
                              }`}
                            title={
                              pcbStatus.connected
                                ? (pcbStatus.friendlyName || selectedPcbPort || pcbStatus.port || 'Connected')
                                : pcbStatus.checking
                                  ? 'Connecting...'
                                  : 'Disconnected'
                            }
                          >
                            {pcbStatus.connected
                              ? (pcbStatus.friendlyName || selectedPcbPort || pcbStatus.port || 'Connected')
                              : pcbStatus.checking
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
                        setShowPcbSettings(true);
                        refreshHardwarePortOptions();
                      }}
                      title="Configure PCB Port COM Settings"
                    >
                      <i className="ti ti-settings" style={{ fontSize: '13px' }}></i>
                      <span>Settings</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Split: Left = Meter Body Image Preview, Right = Parameter Editor */}
      <div className="row g-4 mb-4">
        {/* LEFT COLUMN: Front Enclosure Laser Marking Preview & DB Saved Meters */}
        <div className="col-xl-5 col-lg-5 col-12 d-flex flex-column gap-3">
          {/* 1. Laser Marking Enclosure Preview Card */}
          <div className="card shadow-sm border-0">
            <div className="card-header bg-white py-2 px-3 border-bottom d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div className="d-flex align-items-center gap-2">
                <i className="ti ti-cpu fs-5 text-primary flex-shrink-0"></i>
                <h6 className="mb-0 fw-bold text-dark text-nowrap" style={{ fontSize: '13.5px' }}>
                  Laser Marking Preview
                </h6>
              </div>

              {/* Actual Print Button on RIGHT SIDE */}
              <div className="d-flex align-items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  className={`btn btn-sm px-2.5 py-1 text-xs fw-semibold text-nowrap d-inline-flex align-items-center gap-1.5 ${viewMode === 'actual_print' ? 'text-white shadow-xs' : 'btn-outline-secondary bg-white text-dark'
                    }`}
                  style={
                    viewMode === 'actual_print'
                      ? { backgroundColor: '#ea580c', borderColor: '#ea580c' }
                      : {}
                  }
                  onClick={() => setViewMode('actual_print')}
                  title="Actual Print Photo Preview"
                >
                  <i
                    className="ti ti-photo"
                    style={{ fontSize: '13px', color: viewMode === 'actual_print' ? '#ffffff' : '#ea580c' }}
                  ></i>
                  <span>Actual Print</span>
                </button>
              </div>
            </div>

            <div className="card-body p-3 d-flex flex-column align-items-center justify-content-center bg-light-subtle">
              {/* Interactive Meter Body Preview Component with Assigned Work Order Layout */}
              {activeWorkForm ? (
                <MeterInteractiveTextEditor
                  readOnly={true}
                  variableTexts={currentConfig?.variableTexts || activeWorkForm.print_config?.variableTexts || []}
                  logos={currentConfig?.logos || activeWorkForm.print_config?.logos || []}
                  qrCodes={currentConfig?.qrCodes || activeWorkForm.print_config?.qrCodes || []}
                  actualPrintImage={currentConfig?.actualPrintImageUrl || activeWorkForm.print_config?.actualPrintImageUrl || null}
                  maxWidth="460px"
                  hideHeader={true}
                  viewMode={viewMode}
                />
              ) : (
                <div className="text-center py-5 text-muted">
                  <i className="ti ti-device-laptop fs-1 text-secondary opacity-50 d-block mb-2"></i>
                  <h6 className="fw-semibold">No Assigned Work Order</h6>
                  <p className="small mb-0">Assign a Work ID in Stage Management to preview the housing layout.</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        {canManageWorkId ? (
          /* ADMIN / SUPERVISOR VIEW: Work ID Parameter Configuration & Control Panel */
          <div className="col-xl-7 col-lg-7 col-12">
            <div className="card shadow-sm border-0 h-100 d-flex flex-column">
              <div className="card-header bg-white py-2.5 px-3.5 border-bottom d-flex align-items-center justify-content-between flex-wrap gap-2">
                <div className="d-flex align-items-center gap-2">
                  <i className="ti ti-adjustments-alt fs-4 text-primary"></i>
                  <h6 className="mb-0 fw-bold text-dark">
                    Parameter Specifications: <span className="font-mono text-dark">{activeFormId}</span>
                  </h6>
                </div>

                <div className="d-flex align-items-center gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setCurrentConfig({ ...DEFAULT_PRINT_SPECS, workId: activeFormId })}
                    title="Reset to 1st image original specifications"
                  >
                    <i className="ti ti-refresh me-1"></i> Reset
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-success fw-bold px-3 d-inline-flex align-items-center gap-1.5 shadow-2xs"
                    onClick={handleSaveWorkId}
                    disabled={saving}
                  >
                    <i className={`ti ${saving ? 'ti-loader spin' : 'ti-device-floppy'}`}></i>
                    <span>{saving ? 'Saving...' : 'Save & Update Work ID'}</span>
                  </button>
                </div>
              </div>

              {/* Tab navigation for parameter categories */}
              <div className="border-bottom bg-light px-3 pt-2">
                <ul className="nav nav-tabs card-header-tabs gap-1">
                  <li className="nav-item">
                    <button
                      type="button"
                      className={`nav-link fw-semibold small ${activeTab === 'branding' ? 'active text-primary' : 'text-muted'}`}
                      onClick={() => setActiveTab('branding')}
                    >
                      <i className="ti ti-award me-1"></i> Logos & Branding
                    </button>
                  </li>
                  <li className="nav-item">
                    <button
                      type="button"
                      className={`nav-link fw-semibold small ${activeTab === 'identity' ? 'active text-primary' : 'text-muted'}`}
                      onClick={() => setActiveTab('identity')}
                    >
                      <i className="ti ti-qrcode me-1"></i> QR & Serial ID
                    </button>
                  </li>
                  <li className="nav-item">
                    <button
                      type="button"
                      className={`nav-link fw-semibold small ${activeTab === 'specs' ? 'active text-primary' : 'text-muted'}`}
                      onClick={() => setActiveTab('specs')}
                    >
                      <i className="ti ti-bolt me-1"></i> Technical Ratings
                    </button>
                  </li>
                  <li className="nav-item">
                    <button
                      type="button"
                      className={`nav-link fw-semibold small ${activeTab === 'compliance' ? 'active text-primary' : 'text-muted'}`}
                      onClick={() => setActiveTab('compliance')}
                    >
                      <i className="ti ti-shield-check me-1"></i> Utility & Compliance
                    </button>
                  </li>
                </ul>
              </div>

              {/* Tab Form Body */}
              <div className="card-body p-4 flex-grow-1 overflow-auto" style={{ maxHeight: '520px' }}>
                {/* TAB 1: LOGOS & BRANDING */}
                {activeTab === 'branding' && (
                  <div className="vstack gap-3">
                    <div>
                      <div className="p-3 bg-light rounded-3 border mb-3">
                        <div className="d-flex align-items-center justify-content-between mb-2">
                          <span className="fw-bold text-dark small d-flex align-items-center gap-1.5">
                            <i className="ti ti-typography text-primary fs-5"></i>
                            <span>Custom Variable Texts On Housing</span>
                          </span>
                          {canManageWorkId && (
                            <button
                              type="button"
                              className="btn btn-xs btn-outline-primary fw-semibold"
                              onClick={() => {
                                const list = currentConfig.variableTexts || [];
                                const nextNum = list.length + 1;
                                const newVT = {
                                  id: `vt-${Date.now()}`,
                                  text: `VARIABLE TEXT #${nextNum}`,
                                  x: 95,
                                  y: 40 + (nextNum * 25),
                                  leftPercent: 22,
                                  topPercent: 8 + (nextNum * 5),
                                  fontSize: 13,
                                  fontWeight: 'bold',
                                  color: '#0f172a'
                                };
                                handleParamChange('variableTexts', [...list, newVT]);
                              }}
                            >
                              <i className="ti ti-plus me-1"></i> Add Text
                            </button>
                          )}
                        </div>
                        {(!currentConfig.variableTexts || currentConfig.variableTexts.length === 0) ? (
                          <div className="text-muted small py-1">No custom variable texts added yet. Click "+ Add Text" to place text on meter.</div>
                        ) : (
                          <div className="vstack gap-2">
                            {currentConfig.variableTexts.map((vt, idx) => (
                              <div key={vt.id || idx} className="p-2 bg-white rounded border">
                                <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                                  <span className="badge bg-light text-primary border font-mono small">#{idx + 1}</span>
                                  <span className="badge bg-secondary-subtle text-dark font-mono text-xs">
                                    X: {vt.x || Math.round(vt.leftPercent * 4)}px &bull; Y: {vt.y || Math.round(vt.topPercent * 4)}px
                                  </span>
                                  {canManageWorkId && (
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-link text-danger p-0 border-0"
                                      onClick={() => {
                                        const updated = currentConfig.variableTexts.filter(t => t.id !== vt.id);
                                        handleParamChange('variableTexts', updated);
                                      }}
                                    >
                                      <i className="ti ti-trash"></i>
                                    </button>
                                  )}
                                </div>
                                <input
                                  type="text"
                                  className="form-control form-control-sm font-sans"
                                  value={vt.text || ''}
                                  readOnly={!canManageWorkId}
                                  onChange={(e) => {
                                    const updated = currentConfig.variableTexts.map(t => t.id === vt.id ? { ...t, text: e.target.value } : t);
                                    handleParamChange('variableTexts', updated);
                                  }}
                                  placeholder="Enter variable text..."
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <label className="form-label fw-bold text-dark small mb-1.5">
                        Select Primary Utility / OEM Logo
                      </label>
                      <div className="row g-2">
                        {UTILITY_LOGO_OPTIONS.map(opt => (
                          <div key={opt.id} className="col-md-6 col-12">
                            <div
                              className={`p-2.5 rounded-3 border d-flex align-items-center gap-2 transition-all ${currentConfig.logoType === opt.id
                                ? 'border-primary bg-primary-subtle text-primary shadow-xs'
                                : 'border-light-subtle bg-white hover-bg-light text-dark'
                                }`}
                              style={{
                                cursor: canManageWorkId ? 'pointer' : 'default',
                                opacity: !canManageWorkId && currentConfig.logoType !== opt.id ? 0.45 : 1
                              }}
                              onClick={() => canManageWorkId && handleParamChange('logoType', opt.id)}
                            >
                              <i className={`ti ${opt.icon} fs-5 ${currentConfig.logoType === opt.id ? 'text-primary' : 'text-secondary'}`}></i>
                              <div className="lh-1 text-truncate">
                                <span className="small fw-semibold d-block text-truncate">{opt.name}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {(currentConfig.logoType === 'custom' || !currentConfig.logoType) && (
                      <div className="row g-2 p-2.5 bg-light rounded border">
                        <div className="col-md-7">
                          <label className="form-label text-muted small fw-semibold">Custom Utility Text</label>
                          <input
                            type="text"
                            className="form-control form-control-sm font-sans"
                            placeholder="e.g. ADANI ELECTRICITY"
                            value={currentConfig.customLogoText || ''}
                            readOnly={!canManageWorkId}
                            onChange={(e) => handleParamChange('customLogoText', e.target.value)}
                          />
                        </div>
                        <div className="col-md-5">
                          <label className="form-label text-muted small fw-semibold">Upload Logo Image</label>
                          <input
                            type="file"
                            accept="image/*"
                            className="form-control form-control-sm"
                            disabled={!canManageWorkId}
                            onChange={(e) => {
                              const file = e.target.files[0];
                              if (file) {
                                const reader = new FileReader();
                                reader.onload = (ev) => handleParamChange('customLogoUrl', ev.target.result);
                                reader.readAsDataURL(file);
                              }
                            }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="row g-3">
                      <div className="col-md-6">
                        <label className="form-label fw-semibold text-dark small mb-1">Brand Tagline</label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          value={currentConfig.logoTagline || ''}
                          readOnly={!canManageWorkId}
                          onChange={(e) => handleParamChange('logoTagline', e.target.value)}
                        />
                      </div>
                      <div className="col-md-6">
                        <label className="form-label fw-semibold text-dark small mb-1">Top Right Sub-Brand Title</label>
                        <input
                          type="text"
                          className="form-control form-control-sm font-sans"
                          value={currentConfig.brandTitle || ''}
                          readOnly={!canManageWorkId}
                          onChange={(e) => handleParamChange('brandTitle', e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="p-3 bg-light rounded-3 border">
                      <h6 className="fw-bold text-dark small mb-1">Work ID Branding Scope</h6>
                      <p className="text-secondary small mb-0">
                        When changing the logo for <span className="font-mono text-dark fw-bold">{activeFormId}</span>, only meters printed under this Work ID will feature this utility logo. Other Work IDs can maintain separate utility seals.
                      </p>
                    </div>
                  </div>
                )}

                {/* TAB 2: QR & SERIAL IDENTIFICATION */}
                {activeTab === 'identity' && (
                  <div className="vstack gap-3">
                    <div className="row g-3">
                      <div className="col-md-6">
                        <label className="form-label fw-bold text-dark small mb-1">
                          Meter Serial Number (S/N) *
                        </label>
                        <input
                          type="text"
                          className="form-control form-control-sm font-mono fw-bold"
                          value={currentConfig.serialNo || ''}
                          readOnly={!canManageWorkId}
                          onChange={(e) => handleParamChange('serialNo', e.target.value)}
                        />
                        <small className="text-muted">Auto-increments after each successful laser print cycle.</small>
                      </div>

                      <div className="col-md-6">
                        <label className="form-label fw-bold text-dark small mb-1">
                          Modem IMEI Number *
                        </label>
                        <input
                          type="text"
                          className="form-control form-control-sm font-mono"
                          maxLength="15"
                          value={currentConfig.imei || ''}
                          readOnly={!canManageWorkId}
                          onChange={(e) => handleParamChange('imei', e.target.value)}
                        />
                        <small className="text-muted">15-digit cellular IMEI mapped from Stage 4 NIC JIG test.</small>
                      </div>
                    </div>

                    <div>
                      <label className="form-label fw-semibold text-dark small mb-1">
                        Dynamic 2D DataMatrix / QR Code Value
                      </label>
                      <textarea
                        rows="2"
                        className="form-control form-control-sm font-mono"
                        placeholder="Leave blank to auto-encode: WorkID | Serial | IMEI | Batch"
                        value={currentConfig.qrValue || ''}
                        readOnly={!canManageWorkId}
                        onChange={(e) => handleParamChange('qrValue', e.target.value)}
                      />
                      <small className="text-muted">
                        Current QR Encoded: <span className="font-mono text-dark">{currentConfig.qrValue || `${activeFormId}|SN:${currentConfig.serialNo}|IMEI:${currentConfig.imei}|TYPE:${currentConfig.meterType}`}</span>
                      </small>
                    </div>

                    <div className="row g-3">
                      <div className="col-md-6">
                        <label className="form-label fw-semibold text-dark small mb-1">WAN Cellular Frequencies</label>
                        <input
                          type="text"
                          className="form-control form-control-sm font-mono"
                          value={currentConfig.wanComm || ''}
                          readOnly={!canManageWorkId}
                          onChange={(e) => handleParamChange('wanComm', e.target.value)}
                        />
                      </div>
                      <div className="col-md-6">
                        <label className="form-label fw-semibold text-dark small mb-1">Simulated LCD Reading (kWh)</label>
                        <input
                          type="text"
                          className="form-control form-control-sm font-mono fw-bold"
                          value={currentConfig.lcdReading || ''}
                          readOnly={!canManageWorkId}
                          onChange={(e) => handleParamChange('lcdReading', e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: TECHNICAL SPECIFICATIONS */}
                {activeTab === 'specs' && (
                  <div className="vstack gap-3">
                    <div>
                      <label className="form-label fw-bold text-dark small mb-1">Meter Specification Title</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={currentConfig.meterTitle || ''}
                        readOnly={!canManageWorkId}
                        onChange={(e) => handleParamChange('meterTitle', e.target.value)}
                      />
                    </div>

                    <div className="row g-3">
                      <div className="col-md-6">
                        <label className="form-label fw-bold text-dark small mb-1">Meter Model / Type</label>
                        <input
                          type="text"
                          className="form-control form-control-sm font-mono fw-bold"
                          value={currentConfig.meterType || ''}
                          readOnly={!canManageWorkId}
                          onChange={(e) => handleParamChange('meterType', e.target.value)}
                        />
                      </div>
                      <div className="col-md-6">
                        <label className="form-label fw-bold text-dark small mb-1">Voltage & Current Rating</label>
                        <input
                          type="text"
                          className="form-control form-control-sm font-mono"
                          value={currentConfig.voltageCurrent || ''}
                          readOnly={!canManageWorkId}
                          onChange={(e) => handleParamChange('voltageCurrent', e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="row g-3">
                      <div className="col-md-4">
                        <label className="form-label fw-semibold text-dark small mb-1">Accuracy Class</label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          value={currentConfig.accuracyClass || ''}
                          readOnly={!canManageWorkId}
                          onChange={(e) => handleParamChange('accuracyClass', e.target.value)}
                        />
                      </div>
                      <div className="col-md-4">
                        <label className="form-label fw-semibold text-dark small mb-1">Category & Protection</label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          value={currentConfig.category || ''}
                          readOnly={!canManageWorkId}
                          onChange={(e) => handleParamChange('category', e.target.value)}
                        />
                      </div>
                      <div className="col-md-4">
                        <label className="form-label fw-semibold text-dark small mb-1">Pulse Constant</label>
                        <input
                          type="text"
                          className="form-control form-control-sm font-mono fw-bold"
                          value={currentConfig.pulseConstant || ''}
                          readOnly={!canManageWorkId}
                          onChange={(e) => handleParamChange('pulseConstant', e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: UTILITY & COMPLIANCE */}
                {activeTab === 'compliance' && (
                  <div className="vstack gap-3">
                    <div className="row g-3">
                      <div className="col-md-6">
                        <label className="form-label fw-bold text-dark small mb-1">Property of (Utility / Discom)</label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          value={currentConfig.propertyOf || ''}
                          readOnly={!canManageWorkId}
                          onChange={(e) => handleParamChange('propertyOf', e.target.value)}
                        />
                      </div>
                      <div className="col-md-6">
                        <label className="form-label fw-bold text-dark small mb-1">LOA Number</label>
                        <input
                          type="text"
                          className="form-control form-control-sm font-mono"
                          value={currentConfig.loaNo || ''}
                          readOnly={!canManageWorkId}
                          onChange={(e) => handleParamChange('loaNo', e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="row g-3">
                      <div className="col-md-4">
                        <label className="form-label fw-bold text-dark small mb-1">Manufacturing Date (MM/YY)</label>
                        <input
                          type="text"
                          className="form-control form-control-sm font-mono fw-bold"
                          value={currentConfig.mfgDate || ''}
                          readOnly={!canManageWorkId}
                          onChange={(e) => handleParamChange('mfgDate', e.target.value)}
                        />
                      </div>
                      <div className="col-md-8">
                        <label className="form-label fw-semibold text-dark small mb-1">Manufacturer Name & Address</label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          value={currentConfig.manufacturer || ''}
                          readOnly={!canManageWorkId}
                          onChange={(e) => handleParamChange('manufacturer', e.target.value)}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="form-label fw-semibold text-dark small mb-1">BIS Certification Notice</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={currentConfig.bisText || ''}
                        readOnly={!canManageWorkId}
                        onChange={(e) => handleParamChange('bisText', e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Actions footer */}
              {canManageWorkId && (
                <div className="card-footer bg-white border-top py-3 px-4 d-flex align-items-center justify-content-between">
                  <span className="small text-muted font-mono">
                    Active ID: <strong className="text-dark">{activeFormId}</strong> &bull; Changes ready to apply
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary px-4 py-2 fw-bold shadow-sm d-inline-flex align-items-center gap-2"
                    onClick={handleSaveWorkId}
                    disabled={saving}
                  >
                    <i className={`ti ${saving ? 'ti-loader spin' : 'ti-check'}`}></i>
                    <span>{saving ? 'Updating...' : `Update ${activeFormId}`}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* OPERATOR VIEW: Station Laser Engraving & Optical Telemetry Stream (Right Column) */
          <div className="col-xl-7 col-lg-7 col-12">
            <div className="card shadow-sm border-0 d-flex flex-column">
              <div className="card-body p-3.5 d-flex flex-column gap-3">
                {/* 1. Active Work Order Specs Summary */}
                <div className="card border bg-light-subtle shadow-none">
                  <div className="card-body p-3">
                    <div className="d-flex align-items-center justify-content-between mb-2">
                      <span className="fw-bold text-dark small text-uppercase d-flex align-items-center gap-1.5">
                        <i className="ti ti-id-badge text-primary fs-5"></i>
                        <span>Active Work ID:</span>
                        <span className="font-mono text-dark fw-bold ms-1">{activeFormId}</span>
                      </span>
                      <span className="badge bg-primary text-white font-mono px-2 py-0.5 small">
                        {activeWorkForm?.batch_no || ''}
                      </span>
                    </div>

                    <div className="row g-2 small font-mono mb-2">
                      <div className="col-6">
                        <span className="text-muted">Serial No:</span> <strong className="text-dark">{currentConfig.serialNo || '-'}</strong>
                      </div>
                      <div className="col-6">
                        <span className="text-muted">IMEI No:</span> <strong className="text-dark">{currentConfig.imei || '-'}</strong>
                      </div>
                      <div className="col-6">
                        <span className="text-muted">MM/YYYY:</span> <strong className="text-dark">{activeWorkForm?.month_year || currentConfig.mfgDate || '-'}</strong>
                      </div>
                      <div className="col-6">
                        <span className="text-muted">NIC Sr.No:</span>{' '}
                        <strong className="text-dark">
                          {(currentConfig.nicsrno && currentConfig.nicsrno !== `NIC-${currentConfig.serialNo}`) ? currentConfig.nicsrno : '-'}
                        </strong>
                      </div>
                    </div>

                    {lastReadMeterData?.isDemo && (
                      <div className="mb-2 p-1.5 px-2 bg-info-subtle text-info-emphasis rounded text-2xs fw-bold d-flex align-items-center gap-1 border border-info-subtle">
                        <i className="ti ti-test-pipe fs-6"></i>
                        <span>DEMO MODE &mdash; Meter details loaded for laser testing (Will NOT be saved to database)</span>
                      </div>
                    )}

                    {lastReadMeterData?.savedToDb === false && !lastReadMeterData?.isDemo && (
                      <div className="mb-2 p-1.5 px-2 bg-danger-subtle text-danger rounded text-2xs fw-bold d-flex align-items-center gap-1 border border-danger-subtle">
                        <i className="ti ti-alert-circle fs-6"></i>
                        <span>NOT SAVED TO DB (Missing from meter: {lastReadMeterData.missingFields?.join(', ') || 'Serial No, IMEI No, or NIC Sr.No'})</span>
                      </div>
                    )}

                    {/* Progress Bar (Operator only; hidden for Supervisor and QC) */}
                    {!hideProductionMetrics && (
                      <div className="pt-2 border-top">
                        <div className="d-flex justify-content-between align-items-center mb-1 text-xs font-mono">
                          <span className="text-secondary">Batch Production Progress:</span>
                          <strong className="text-dark">
                            {displayedCompletedCount} / {targetQuantity} Meters
                            ({progressPercentage}%)
                          </strong>
                        </div>
                        <div className="progress" style={{ height: '7px' }}>
                          <div
                            className="progress-bar bg-success progress-bar-striped progress-bar-animated"
                            style={{
                              width: `${progressBarWidth}%`
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 4. Operator Actions: Read Meter & Execute Laser Print (Above Telemetry Stream) */}
                <div className="d-flex flex-column align-items-stretch gap-2 pt-1">
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    {(pcbFlowState === 'DISCONNECTED' || pcbFlowState === 'WAITING_PORTS' || pcbFlowState === 'READY_TO_START') ? (
                      /* Cycle Start Button (Only button shown until clicked; enabled when all 3 ports connect) */
                      <button
                        type="button"
                        className="btn btn-info text-white px-3.5 py-2 fw-bold shadow-sm d-inline-flex align-items-center gap-2 text-nowrap"
                        onClick={handleCycleStart}
                        disabled={!pcbStatus.connected || !opticalStatus.connected || !laserStatus.connected || pcbFlowState !== 'READY_TO_START'}
                        title={
                          (!pcbStatus.connected || !opticalStatus.connected || !laserStatus.connected)
                            ? 'Connect Optical Port, Laser Port, and PCB Port to enable Cycle Start'
                            : 'Send CYCLE_START to PCB Port and start automation'
                        }
                      >
                        <i className="ti ti-player-play fs-5"></i>
                        <span>Cycle Start</span>
                      </button>
                    ) : (
                      <>
                        {/* Reset Button (Only displayed when some meter data is missing) */}
                        {isIncompleteRead && (
                          <button
                            type="button"
                            className="btn btn-outline-danger px-3 py-2 fw-bold shadow-sm d-inline-flex align-items-center gap-1.5 text-nowrap"
                            onClick={handleResetIncompleteRead}
                            title="Clear incomplete meter data and re-enable Read Meter"
                          >
                            <i className="ti ti-rotate fs-5"></i>
                            <span>Reset</span>
                          </button>
                        )}

                        {/* Read Meter Button (Disabled when reading, when all 3 data are verified for print, or when incomplete read needs Reset) */}
                        <button
                          type="button"
                          className="btn btn-success px-3.5 py-2 fw-bold shadow-sm d-inline-flex align-items-center gap-2 text-nowrap"
                          onClick={handleReadMeterOptical}
                          disabled={isReadMeterDisabled || isLaserActive}
                          title={
                            !opticalStatus.connected
                              ? 'Optical cable is disconnected. Please connect USB Optical Cable in Device Manager to enable.'
                              : (!activeFormId || activeFormId === 'UNASSIGNED')
                                ? 'Please select a Work ID first'
                                : hasValidMeterData
                                  ? 'All 3 meter numbers verified and saved to database. Ready for Laser Print.'
                                  : isIncompleteRead
                                    ? 'Meter read was incomplete. Click Reset to clear old data before reading again.'
                                    : `Read meter details via Optical Probe DLMS (${opticalStatus.friendlyName || selectedOpticalPort || opticalStatus.port})`
                          }
                        >
                          <i className={`ti ${isReadingOptical ? 'ti-loader spin' : 'ti-scan'} fs-5`}></i>
                          <span>{isReadingOptical ? 'Reading...' : 'Read Meter'}</span>
                        </button>

                        {/* Demo Read Meter Button (Manual Type S/N, IMEI, NIC for Laser Print) */}
                        <button
                          type="button"
                          className="btn btn-outline-success px-3 py-2 fw-bold shadow-sm d-inline-flex align-items-center gap-2 text-nowrap"
                          onClick={handleDemoReadMeter}
                          disabled={isReadingOptical || isPrinting || isLaserActive || !activeFormId || activeFormId === 'UNASSIGNED'}
                          title="Manually enter Meter Serial, IMEI, and NIC Serial for testing/demo"
                        >
                          <i className="ti ti-keyboard fs-5"></i>
                          <span>Demo Read Meter</span>
                        </button>

                        {/* Laser Print & Stop Laser Toggle */}
                        {isLaserActive ? (
                          <button
                            type="button"
                            className="btn btn-danger px-3.5 py-2 fw-bold shadow-sm d-inline-flex align-items-center gap-2 text-nowrap"
                            onClick={handleStopLaserPrint}
                            disabled={isPrinting}
                            title="Stop serial communication with Laser Machine"
                          >
                            <i className={`ti ${isPrinting ? 'ti-loader spin' : 'ti-player-stop-filled'} fs-5`}></i>
                            <span>{isPrinting ? 'Stopping Laser...' : 'Stop Laser'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-primary px-3.5 py-2 fw-bold shadow-sm d-inline-flex align-items-center gap-2 text-nowrap"
                            onClick={handleStartLaserPrint}
                            disabled={
                              isPrinting ||
                              isLaserActive ||
                              !laserStatus.connected ||
                              (!opticalStatus.connected && !lastReadMeterData) ||
                              !activeFormId ||
                              activeFormId === 'UNASSIGNED' ||
                              (!activeWorkForm?.assigned_operator_id && !isSupervisor && !isQC && !isAdmin) ||
                              !hasValidMeterData
                            }
                            title={
                              !laserStatus.connected
                                ? 'Laser Machine serial COM port is disconnected. Please connect Laser Port above to enable.'
                                : !opticalStatus.connected && !lastReadMeterData
                                  ? 'Optical cable is disconnected. Please connect USB Optical Cable or use Demo Read Meter to enable.'
                                  : (!activeFormId || activeFormId === 'UNASSIGNED')
                                    ? 'Please assign a Work ID to Stage first'
                                    : (!activeWorkForm?.assigned_operator_id && !isSupervisor && !isQC && !isAdmin)
                                      ? 'Operator assignment required'
                                      : isMeterAlreadyPrinted
                                        ? 'Laser Print Disabled: This meter has already been laser printed.'
                                        : !hasAllThreeNumbers
                                          ? 'Cannot Print: All 3 numbers (Serial No, IMEI No, NIC Sr. No) are required before laser printing.'
                                          : (!lastReadMeterData?.isDemo && (lastReadMeterData?.savedToDb === false || !lastReadMeterData?.recordId))
                                            ? 'Cannot Print: Meter data was NOT saved to database due to missing meter fields.'
                                            : !hasValidMeterData
                                              ? 'Please read meter using "Read Meter" or "Demo Read Meter" first to enable Laser Print'
                                              : 'Execute Laser Print via Laser Machine Serial COM'
                            }
                          >
                            <i className={`ti ${isPrinting ? 'ti-loader spin' : 'ti-flame'} fs-5`}></i>
                            <span>Laser Print</span>
                          </button>
                        )}

                        {/* Abort Button (Right of Laser Print) */}
                        <button
                          type="button"
                          className="btn btn-danger px-3.5 py-2 fw-bold shadow-sm d-inline-flex align-items-center gap-2 text-nowrap"
                          onClick={handleAbortPcbCycle}
                          disabled={!pcbStatus.connected || (pcbFlowState !== 'WAIT_10S' && pcbFlowState !== 'READING_METER')}
                          title={
                            !pcbStatus.connected
                              ? 'Connect PCB Port to enable Abort'
                              : pcbFlowState === 'PRINTING'
                                ? 'Abort disabled after START_PRINT is sent'
                                : (pcbFlowState !== 'WAIT_10S' && pcbFlowState !== 'READING_METER')
                                  ? 'Abort is enabled only after MACHINE_READY / METER_READY and before START_PRINT'
                                  : 'Abort current cycle, send ABORT to PCB Port, and wait for next MICHANE_READY'
                          }
                        >
                          <i className="ti ti-ban fs-5"></i>
                          <span>{pcbFlowState === 'ABORTING' ? 'Aborting...' : 'Abort'}</span>
                        </button>

                        {/* Cycle Stop Button (Right of Abort) */}
                        <button
                          type="button"
                          className="btn btn-outline-danger px-3.5 py-2 fw-bold shadow-sm d-inline-flex align-items-center gap-2 text-nowrap"
                          onClick={handleCycleStop}
                          disabled={
                            !pcbStatus.connected ||
                            pcbFlowState === 'STOPPING'
                          }
                          title={
                            !pcbStatus.connected
                              ? 'Connect PCB Port to enable Cycle Stop'
                              : pcbFlowState === 'STOPPING'
                                ? 'Waiting for CONTROLLER_RESET from PCB Port'
                                : 'Send CYCLE_STOP to PCB Port and wait for CONTROLLER_RESET'
                          }
                        >
                          <i className="ti ti-player-stop fs-5"></i>
                          <span>{pcbFlowState === 'STOPPING' ? 'Stopping...' : 'Cycle Stop'}</span>
                        </button>
                      </>
                    )}
                  </div>
                  {isLaserActive && (
                    <div className="w-100 mt-2 px-3 py-2 rounded-3 bg-danger-subtle border border-danger-subtle d-flex align-items-center justify-content-between flex-wrap gap-2 text-dark">
                      <div className="d-flex align-items-center gap-2">
                        <span className="spinner-grow spinner-grow-sm text-danger" role="status"></span>
                        <strong className="text-danger small">
                          {pcbStatus.connected && pcbFlowState === 'PRINTING' && pcbControllerAck
                            ? 'Printing....'
                            : 'Laser Communication Active:'}
                        </strong>
                        <span className="small text-muted">Listening for Laser Machine requests (9600 8N1) &bull;</span>
                      </div>
                      <div className="d-flex align-items-center gap-2 flex-wrap">
                        <span className={`badge px-2 py-1 font-mono ${laserQueryStatus.f3 ? 'bg-success text-white' : 'bg-secondary text-white'}`}>
                          {laserQueryStatus.f3 ? '✓ F3 (Serial) Sent' : 'F3 (Serial): Waiting...'}
                        </span>
                        <span className={`badge px-2 py-1 font-mono ${laserQueryStatus.f1 ? 'bg-success text-white' : 'bg-secondary text-white'}`}>
                          {laserQueryStatus.f1 ? '✓ F1 (IMEI) Sent' : 'F1 (IMEI): Waiting...'}
                        </span>
                        <span className={`badge px-2 py-1 font-mono ${laserQueryStatus.f2 ? 'bg-success text-white' : 'bg-secondary text-white'}`}>
                          {laserQueryStatus.f2 ? '✓ F2 (NIC) Sent' : 'F2 (NIC): Waiting...'}
                        </span>
                      </div>
                      <div className="small text-danger fw-semibold">
                        Click &ldquo;Stop Laser&rdquo; when marking completes to stop serial comm
                      </div>
                    </div>
                  )}
                  {renderReadMeterStatusLine()}
                </div>
              </div>

              {/* 5. Live Console / Terminal Stream (Below Action Buttons) */}
              <div className="card-footer bg-white border-top p-3 d-flex flex-column">
                <div className="d-flex align-items-center justify-content-between mb-1">
                  <span className="text-muted small fw-semibold d-flex align-items-center gap-1">
                    <i className="ti ti-terminal text-primary"></i>
                    <span>Telemetry Stream:</span>
                  </span>
                  <div className="d-flex align-items-center gap-2">
                    {showTerminal && (
                      <button
                        type="button"
                        className="btn btn-link btn-sm text-secondary text-decoration-none p-0 text-xs"
                        onClick={handleClearLogs}
                      >
                        Clear Logs
                      </button>
                    )}
                    <button
                      type="button"
                      className={`btn btn-sm font-mono d-inline-flex align-items-center gap-1 px-2.5 py-1 ${showTerminal ? 'btn-primary text-white shadow-2xs' : 'btn-light border text-secondary'}`}
                      onClick={() => setShowTerminal(prev => !prev)}
                    >
                      <i className={`ti ${showTerminal ? 'ti-eye-off' : 'ti-terminal-2'}`}></i>
                      <span>{showTerminal ? 'Hide' : 'View Terminal'}</span>
                    </button>
                  </div>
                </div>
                {showTerminal && (
                  <div
                    className="p-3 font-mono text-xs bg-dark text-light rounded-3 flex-grow-1 shadow-inner border border-dark-subtle mt-1"
                    style={{
                      minHeight: '220px',
                      maxHeight: '280px',
                      overflowX: 'auto',
                      overflowY: 'auto'
                    }}
                  >
                    <div style={{ minWidth: 'max-content' }}>
                      {printLogs.map(lg => (
                        <div key={lg.id} className="d-flex align-items-center gap-2 mb-1.5 lh-sm text-nowrap">
                          <span className="text-secondary font-mono flex-shrink-0" style={{ fontSize: '11px' }}>[{lg.time}]</span>
                          <span className={`badge px-1 py-0 text-xs font-mono flex-shrink-0 ${lg.status === 'SUCCESS' ? 'bg-success' : lg.status === 'ERROR' ? 'bg-danger' : 'bg-primary'}`}>
                            {lg.status}
                          </span>
                          <span className="text-light text-nowrap" style={{ fontSize: '11.5px' }}>{lg.msg}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Laser Station Logs & Optical Probe (shown at bottom for Admin / Supervisor) */}
      {canManageWorkId && (
        <div className="row">
          <div className="col-12">
            <div className="card shadow-sm border-0 mb-4">
              <div className="card-header bg-white py-3 border-bottom d-flex align-items-center justify-content-between flex-wrap gap-2">
                <div className="d-flex align-items-center gap-2">
                  <i className="ti ti-terminal-2 text-primary fs-5"></i>
                  <h6 className="mb-0 fw-bold text-dark">Station Laser Engraving & Optical Telemetry Stream</h6>
                  <span className={`badge font-mono px-2 py-0.5 ms-2 ${opticalStatus.connected ? 'bg-success text-white' : 'bg-danger text-white'}`}>
                    <i className={`ti ${opticalStatus.connected ? 'ti-plug-connected' : 'ti-plug-connected-x'} me-1`}></i>
                    {opticalStatus.connected ? `Optical: ${opticalStatus.port}` : 'Optical: Disconnected'}
                  </span>
                  <span className={`badge font-mono px-2 py-0.5 ms-1 ${laserStatus.connected ? 'bg-success text-white' : 'bg-danger text-white'}`}>
                    <i className={`ti ${laserStatus.connected ? 'ti-printer' : 'ti-printer-off'} me-1`}></i>
                    {laserStatus.connected ? `Laser: ${laserStatus.port}` : 'Laser: Disconnected'}
                  </span>
                </div>
                <div className="d-flex align-items-center gap-2">
                  <button
                    type="button"
                    className={`btn btn-sm font-mono d-inline-flex align-items-center gap-1 ${showTerminal ? 'btn-primary text-white shadow-2xs' : 'btn-outline-secondary'}`}
                    onClick={() => setShowTerminal(prev => !prev)}
                  >
                    <i className={`ti ${showTerminal ? 'ti-eye-off' : 'ti-terminal-2'}`}></i>
                    <span>{showTerminal ? 'Hide Terminal' : 'View Terminal'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary font-sans"
                    onClick={() => checkOpticalCable(true)}
                    disabled={opticalStatus.checking}
                  >
                    <i className={`ti ${opticalStatus.checking ? 'ti-loader spin' : 'ti-refresh'} me-1`}></i>
                    Check Cable
                  </button>
                  {isIncompleteRead && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger fw-bold d-inline-flex align-items-center gap-1.5"
                      onClick={handleResetIncompleteRead}
                      title="Clear incomplete meter data and re-enable Read Meter"
                    >
                      <i className="ti ti-rotate"></i>
                      <span>Reset</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-success fw-bold d-inline-flex align-items-center gap-1.5"
                    onClick={handleReadMeterOptical}
                    disabled={isReadMeterDisabled}
                    title={
                      !opticalStatus.connected
                        ? 'Connect USB Optical Cable in Device Manager to enable'
                        : (!activeFormId || activeFormId === 'UNASSIGNED')
                          ? 'Please select a Work ID first'
                          : hasValidMeterData
                            ? 'All 3 meter numbers verified and saved to database. Ready for Laser Print.'
                            : isIncompleteRead
                              ? 'Meter read was incomplete. Click Reset to clear old data before reading again.'
                              : `Read meter via DLMS optical probe (${opticalStatus.friendlyName || selectedOpticalPort || opticalStatus.port})`
                    }
                  >
                    <i className={`ti ${isReadingOptical ? 'ti-loader spin' : 'ti-scan'}`}></i>
                    <span>{isReadingOptical ? 'Reading...' : 'Read Meter'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-success fw-bold d-inline-flex align-items-center gap-1.5"
                    onClick={handleDemoReadMeter}
                    disabled={isReadingOptical || isPrinting || !activeFormId || activeFormId === 'UNASSIGNED'}
                    title="Manually enter Meter Serial, IMEI, and NIC Serial for testing/demo"
                  >
                    <i className="ti ti-keyboard"></i>
                    <span>Demo Read Meter</span>
                  </button>
                </div>
              </div>
              {renderReadMeterStatusLine('px-3 py-2 border-bottom')}
              {showTerminal && (
                <div
                  className="card-body p-3 font-mono text-xs bg-dark text-light rounded-bottom"
                  style={{ maxHeight: '220px', overflowX: 'auto', overflowY: 'auto' }}
                >
                  <div style={{ minWidth: 'max-content' }}>
                    {printLogs.map(lg => (
                      <div key={lg.id} className="d-flex align-items-center gap-2 mb-1 text-nowrap">
                        <span className="text-muted flex-shrink-0">[{lg.time}]</span>
                        <span className={`badge px-1.5 py-0.5 text-xs flex-shrink-0 ${lg.status === 'SUCCESS' ? 'bg-success' : lg.status === 'ERROR' ? 'bg-danger' : 'bg-primary'}`}>
                          {lg.status}
                        </span>
                        <span className="text-light text-nowrap">{lg.msg}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Work Order Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title={`Create Work Order for Stage #${stageId}: ${stageTitle}`}
      >
        <form onSubmit={handleCreateNewForm}>
          <div className="row g-2 mb-3">
            <div className="col-md-5">
              <label className="form-label fw-semibold text-dark small">Work ID / Form ID *</label>
              <input
                type="text"
                className="form-control form-control-sm font-mono fw-bold"
                required
                value={newFormId}
                onChange={(e) => setNewFormId(e.target.value)}
              />
            </div>
            <div className="col-md-7">
              <label className="form-label fw-semibold text-dark small">Form / Work Title *</label>
              <input
                type="text"
                className="form-control form-control-sm"
                required
                value={newFormTitle}
                onChange={(e) => setNewFormTitle(e.target.value)}
              />
            </div>
          </div>

          <div className="row g-2 mb-3">
            <div className="col-md-6">
              <label className="form-label fw-semibold text-dark small text-nowrap">Production Batch No *</label>
              <input
                type="text"
                className="form-control form-control-sm font-mono"
                required
                value={newBatchNo}
                onChange={(e) => setNewBatchNo(e.target.value)}
              />
            </div>
            <div className="col-md-6">
              <label className="form-label fw-semibold text-dark small text-nowrap">Target Quantity (Meters) *</label>
              <input
                type="number"
                min="1"
                className="form-control form-control-sm"
                required
                value={newTargetQty}
                onChange={(e) => setNewTargetQty(e.target.value)}
              />
            </div>
          </div>

          <div className="row g-2 mb-3">
            <div className="col-md-6">
              <label className="form-label fw-semibold text-dark small text-nowrap">Month and Year</label>
              <input
                type="text"
                className="form-control form-control-sm font-mono"
                value={newMonthYear}
                onChange={(e) => setNewMonthYear(e.target.value)}
                placeholder="MM/YYYY"
              />
            </div>
          </div>

          <div className="mb-3">
            <label className="form-label fw-semibold text-dark small">Variable / Custom Text</label>
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="e.g. ZENMETER SMART METER or Utility Name"
              value={newCustomText}
              onChange={(e) => setNewCustomText(e.target.value)}
            />
            <small className="text-muted text-xs">Laser marking machine will engrave this custom text on the meter housing.</small>
          </div>

          <div className="mb-3">
            <label className="form-label fw-semibold text-dark small">Process Instructions & Checklist</label>
            <textarea
              className="form-control form-control-sm"
              rows="2"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
            />
          </div>

          <div className="d-flex justify-content-end gap-2 pt-2 border-top">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => setIsCreateModalOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-sm btn-primary fw-semibold px-3"
            >
              Create Form & Work ID
            </button>
          </div>
        </form>
      </Modal>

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

      {/* Modal Popup: Laser Port COM Settings (Image 2) */}
      <HardwarePortModal
        isOpen={showLaserSettings}
        onClose={() => setShowLaserSettings(false)}
        title="Laser Port"
        connected={laserStatus.connected}
        checking={laserStatus.checking}
        portOptions={laserPortOptions}
        selectedPort={selectedLaserPort}
        onSelectPort={(val) => {
          setSelectedLaserPort(val);
          setSelectedLaserPortId(val);
        }}
        onPairNewPort={async () => {
          try {
            const paired = await unifiedHardwarePortManager.pairNewPort('laser');
            if (paired) {
              setSelectedLaserPort(paired.friendlyName);
              setSelectedLaserPortId(paired.friendlyName);
              await refreshHardwarePortOptions();
            }
          } catch (e) {
            showErrorAlert('Port Pair Notice', e.message);
          }
        }}
        onConnect={handleDirectConnectLaser}
        onDisconnect={handleToggleLaserConnection}
        onResetPorts={handleResetLaserPorts}
        config={laserSerialConfig}
        onChangeConfig={(newCfg) => setLaserSerialConfig(newCfg)}
      />

      {/* Modal Popup: PCB Port COM Settings */}
      <HardwarePortModal
        isOpen={showPcbSettings}
        onClose={() => setShowPcbSettings(false)}
        title="PCB Port"
        connected={pcbStatus.connected}
        checking={pcbStatus.checking}
        portOptions={pcbPortOptions}
        selectedPort={selectedPcbPort}
        onSelectPort={(val) => setSelectedPcbPort(val)}
        onPairNewPort={async () => {
          try {
            const paired = await unifiedHardwarePortManager.pairNewPort('pcb');
            if (paired) {
              setSelectedPcbPort(paired.friendlyName);
              await refreshHardwarePortOptions();
            }
          } catch (e) {
            showErrorAlert('Port Pair Notice', e.message);
          }
        }}
        onConnect={handleDirectConnectPcb}
        onDisconnect={handleTogglePcbConnection}
        onResetPorts={handleResetPcbPorts}
        config={pcbSerialConfig}
        onChangeConfig={(newCfg) => {
          setPcbSerialConfig(newCfg);
          try { localStorage.setItem('stage9_pcb_serial_config', JSON.stringify(newCfg)); } catch (_) { }
        }}
      />

      {/* 1st Time Connection Guide Modal for Other Laptops */}
      <Modal
        isOpen={showInsecureHelpModal}
        onClose={() => setShowInsecureHelpModal(false)}
        title="1st-Time Setup: Enable USB Optical Cable on this Laptop"
        size="modal-lg"
      >
        <div className="p-3">
          <div className="alert alert-warning d-flex align-items-start gap-2.5 mb-3">
            <i className="ti ti-alert-triangle fs-4 text-warning flex-shrink-0 mt-0.5"></i>
            <div>
              <strong className="d-block mb-1">One-Time Chrome Setup Required:</strong>
              <div className="small">
                Google Chrome blocks websites from reading Device Manager over local network IP addresses.
                Follow these 4 quick steps once on this laptop so Chrome can connect directly to your <strong>Optical Port</strong>:
              </div>
            </div>
          </div>

          <ol className="list-group list-group-numbered mb-3 font-sans small">
            <li className="list-group-item d-flex justify-content-between align-items-start py-2.5">
              <div className="ms-2 me-auto">
                <div className="fw-bold">Step 1: Open Chrome Flag Settings in a new tab</div>
                <div className="d-flex align-items-center gap-2 mt-1">
                  <span className="font-mono bg-light border px-2 py-1 rounded text-primary user-select-all" style={{ fontSize: '12px' }}>
                    chrome://flags/#unsafely-treat-insecure-origin-as-secure
                  </span>
                </div>
              </div>
            </li>
            <li className="list-group-item d-flex justify-content-between align-items-start py-2.5">
              <div className="ms-2 me-auto">
                <div className="fw-bold">Step 2: Add this Server URL into the text box</div>
                <div className="d-flex align-items-center gap-2 mt-1">
                  <span className="font-mono bg-light border px-2 py-1 rounded text-dark fw-bold user-select-all" style={{ fontSize: '12px' }}>
                    {typeof window !== 'undefined' ? window.location.origin : 'http://192.168.20.7:3030'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-xs btn-outline-primary"
                    onClick={() => {
                      if (typeof window !== 'undefined') {
                        navigator.clipboard.writeText(window.location.origin);
                        setCopiedUrl(true);
                        setTimeout(() => setCopiedUrl(false), 2000);
                      }
                    }}
                  >
                    <i className={`ti ${copiedUrl ? 'ti-check' : 'ti-copy'} me-1`}></i>
                    {copiedUrl ? 'Copied!' : 'Copy URL'}
                  </button>
                </div>
              </div>
            </li>
            <li className="list-group-item d-flex justify-content-between align-items-start py-2.5">
              <div className="ms-2 me-auto">
                <div className="fw-bold">Step 3: Change the dropdown from "Disabled" to "Enabled"</div>
                <div className="text-muted">Select <strong>Enabled</strong> in the dropdown menu next to the text box.</div>
              </div>
            </li>
            <li className="list-group-item d-flex justify-content-between align-items-start py-2.5">
              <div className="ms-2 me-auto">
                <div className="fw-bold">Step 4: Click the blue "Relaunch" button</div>
                <div className="text-muted">Chrome will restart, and your optical cable will now auto-connect on this laptop!</div>
              </div>
            </li>
          </ol>

          <div className="d-flex justify-content-between align-items-center pt-2 border-top">
            <span className="text-muted small">
              <i className="ti ti-info-circle me-1"></i>You only need to do this <strong>once</strong> on this laptop!
            </span>
            <button
              type="button"
              className="btn btn-sm btn-primary px-3 fw-semibold"
              onClick={() => setShowInsecureHelpModal(false)}
            >
              Done / Close
            </button>
          </div>
        </div>
      </Modal>

    </div>
  );
}
