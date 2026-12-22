import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../../app/store';
import { useStage11MasterCarton } from '../../../hooks/stages/useStage11MasterCarton';
import { stageManagementService } from '../../../services/apiServices';
import HardwarePortHeaderWidget from '../../../components/common/hardware/HardwarePortHeaderWidget';
import HardwarePortModal from '../../../components/common/hardware/HardwarePortModal';
import {
  useStageMaximize,
  StageMaximizeContainer
} from '../../../components/common/hardware/StageMaximizeWrapper';
import MasterBoxRangeConsole from '../../../components/stages/stage11-master-carton/MasterBoxRangeConsole';
import unifiedHardwarePortManager, { extractComKey } from '../../../services/common/unifiedHardwarePortManager';
import webSerialService from '../../../services/common/webSerialService';
import hardwarePortLockService from '../../../services/common/hardwarePortLockService';
import { showErrorAlert } from '../../../utils/swal';
import { shouldHideStageProductionMetrics } from '../../../utils/permissionUtils';

const isAllowedPrintPort = (portValue) => {
  if (!portValue) return false;
  const comKey = extractComKey(portValue);
  if (comKey === 'COM1') return false;
  if (String(portValue).toLowerCase().includes('communications port')) return false;
  return true;
};

export default function Stage11Page() {
  const auth = useAuth?.() || {};
  const { isMaximized, toggleMaximize } = useStageMaximize(11);
  const currentUser = auth.user;
  const hideProductionMetrics = shouldHideStageProductionMetrics(currentUser);
  const currentOperatorId = currentUser?.employee_id || currentUser?.id || 'OPERATOR-11';

  const {
    records = []
  } = useStage11MasterCarton();

  // Active Work Order State
  const [activeWorkForm, setActiveWorkForm] = useState(null);
  const [loadingForm, setLoadingForm] = useState(true);
  const [completedCount, setCompletedCount] = useState(0);

  // Print Port State (Always start disconnected until physical COM port presence is verified)
  const [printPortStatus, setPrintPortStatus] = useState({
    connected: false,
    port: null,
    friendlyName: null,
    checking: false
  });

  const [selectedPrintPort, setSelectedPrintPort] = useState(() => {
    try {
      const saved = localStorage.getItem('zenmeter_print_last_port') || '';
      return isAllowedPrintPort(saved) ? saved : '';
    } catch (_) {
      return '';
    }
  });

  const [printPortOptions, setPrintPortOptions] = useState([]);
  const [showPortSettings, setShowPortSettings] = useState(false);
  const [printSerialConfig, setPrintSerialConfig] = useState(() => {
    try {
      const saved = localStorage.getItem('zenmeter_print_serial_config');
      if (saved) return JSON.parse(saved);
    } catch (_) { }
    return {
      baudRate: '9600',
      dataBits: '8',
      parity: 'None',
      stopBits: '1',
      parityErrorChar: "63 ('?')"
    };
  });

  // Load active assigned work form for Stage 11
  const loadActiveWorkForm = useCallback(async () => {
    try {
      const res = await stageManagementService.getForms({ stage_number: 11 });
      const forms = Array.isArray(res) ? res : (res?.forms || res?.data || []);

      if (forms && forms.length > 0) {
        const assigned = forms.find(f =>
          Boolean(f.assigned_operator_id) &&
          f.status !== 'DE-ACTIVE' &&
          f.status !== 'COMPLETED'
        ) || forms.find(f => f.status !== 'DE-ACTIVE' && f.status !== 'COMPLETED') || forms[0];

        if (assigned) {
          setActiveWorkForm(assigned);
          setCompletedCount(assigned.completed_quantity || (records && records.length) || 0);
          return;
        }
      }
      // Graceful fallback matching Stage 08 / Image 1 ribbon style
      setActiveWorkForm({
        form_id: 'WORK-STG11-001',
        batch_no: 'BATCH-2026-01',
        target_quantity: 500,
        completed_quantity: (records && records.length) || 0
      });
      setCompletedCount((records && records.length) || 0);
    } catch (err) {
      console.warn('[Stage11] Error loading work forms:', err.message);
      setActiveWorkForm({
        form_id: 'WORK-STG11-001',
        batch_no: 'BATCH-2026-01',
        target_quantity: 500,
        completed_quantity: (records && records.length) || 0
      });
      setCompletedCount((records && records.length) || 0);
    } finally {
      setLoadingForm(false);
    }
  }, [records]);

  // Refresh port options from unified hardware manager (exclude built-in Communications Port COM1)
  const refreshHardwarePortOptions = useCallback(async () => {
    try {
      const list = await unifiedHardwarePortManager.getAvailablePorts(
        'print',
        11,
        null,
        printPortStatus.connected ? printPortStatus.port : null
      );
      setPrintPortOptions((list || []).filter(p => isAllowedPrintPort(p.value)));
    } catch (_) { }
  }, [printPortStatus.connected, printPortStatus.port]);

  useEffect(() => {
    loadActiveWorkForm();
    refreshHardwarePortOptions();

    let isMounted = true;
    const restoreIfPhysicallyConnected = async () => {
      try {
        const lastPort = localStorage.getItem('zenmeter_print_last_port');
        if (lastPort && !isAllowedPrintPort(lastPort)) {
          localStorage.setItem('zenmeter_print_was_connected', 'false');
          localStorage.removeItem('zenmeter_print_last_port');
          return;
        }
        const restored = await unifiedHardwarePortManager.restorePortOnMount({
          role: 'print',
          stageId: 11,
          stageName: 'Stage 11',
          portType: 'Print Port',
          config: printSerialConfig,
          operatorId: currentOperatorId
        });
        if (isMounted && restored?.success && isAllowedPrintPort(restored.portName)) {
          const cleanName = restored.portName;
          setSelectedPrintPort(cleanName);
          setPrintPortStatus({
            connected: true,
            port: cleanName,
            friendlyName: cleanName,
            checking: false
          });
        }
      } catch (_) { }
    };
    restoreIfPhysicallyConnected();

    return () => {
      isMounted = false;
    };
  }, [loadActiveWorkForm, refreshHardwarePortOptions]);

  // Monitor physical USB cable removal & port hotplug events
  useEffect(() => {
    let isMounted = true;

    const handlePhysicalDisconnect = async () => {
      if (!isMounted) return;
      try {
        if (printPortStatus.port) {
          hardwarePortLockService.releaseLock(printPortStatus.port);
        }
        await unifiedHardwarePortManager.disconnectPort({
          role: 'print',
          portName: printPortStatus.port,
          stageId: 11
        });
      } catch (_) { }

      if (!isMounted) return;
      setPrintPortStatus({
        connected: false,
        port: null,
        friendlyName: null,
        checking: false
      });
      try {
        localStorage.setItem('zenmeter_print_was_connected', 'false');
      } catch (_) { }
      refreshHardwarePortOptions();
    };

    const verifyPortStillPresent = async () => {
      if (!printPortStatus.connected || !printPortStatus.port) return;

      // 1. If connected via WebSerial, verify native port object is still attached
      if (webSerialService.port) {
        const stillUp = await webSerialService.checkPortStillConnected();
        if (!stillUp) {
          await handlePhysicalDisconnect();
          return;
        }
      }

      // 2. Verify against live physical ports list (pass null for currentConnectedPort so stale ports are not injected)
      try {
        const rawLivePorts = await unifiedHardwarePortManager.getAvailablePorts('print', 11, null, null);
        const livePorts = (rawLivePorts || []).filter(p => isAllowedPrintPort(p.value));
        const connKey = extractComKey(printPortStatus.port);
        const stillPresent = isAllowedPrintPort(printPortStatus.port) && livePorts.some(p => {
          const pKey = extractComKey(p.value);
          return (connKey && pKey) ? pKey === connKey : p.value === printPortStatus.port;
        });
        if (!stillPresent) {
          await handlePhysicalDisconnect();
        }
      } catch (_) { }
    };

    const unsubHardware = unifiedHardwarePortManager.setupHardwareListeners(() => {
      refreshHardwarePortOptions();
      verifyPortStillPresent();
    });

    const unsubDisconnect = unifiedHardwarePortManager.setupDisconnectWatcher('print', () => {
      handlePhysicalDisconnect();
    });

    let pollTimer = null;
    if (printPortStatus.connected) {
      pollTimer = setInterval(verifyPortStillPresent, 2500);
    }

    return () => {
      isMounted = false;
      unsubHardware?.();
      unsubDisconnect?.();
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [printPortStatus.connected, printPortStatus.port, refreshHardwarePortOptions]);

  // Keep selectedPrintPort in sync with available options
  useEffect(() => {
    if (printPortStatus.connected) return;
    const valid = printPortOptions.filter(o => !o.isTaken);
    const currentMatches = valid.some(o => o.value === selectedPrintPort);
    if (!currentMatches && valid.length > 0) {
      setSelectedPrintPort(valid[0].value);
    } else if (valid.length === 0 && !selectedPrintPort) {
      setSelectedPrintPort('');
    }
  }, [printPortOptions, printPortStatus.connected, selectedPrintPort]);

  // Direct connect handler from Settings modal
  const handleConnectPrintPort = async () => {
    if (printPortStatus.checking) return;

    // Verify live physical ports right now before allowing connection (exclude COM1)
    let livePorts = [];
    try {
      const rawLivePorts = await unifiedHardwarePortManager.getAvailablePorts('print', 11, null, null);
      livePorts = (rawLivePorts || []).filter(p => isAllowedPrintPort(p.value));
      setPrintPortOptions(livePorts);
    } catch (_) {
      livePorts = printPortOptions.filter(p => isAllowedPrintPort(p.value));
    }

    const availablePorts = livePorts.filter(o => !o.isTaken && isAllowedPrintPort(o.value));
    const targetPort = selectedPrintPort && isAllowedPrintPort(selectedPrintPort) && availablePorts.some(o => o.value === selectedPrintPort)
      ? selectedPrintPort
      : availablePorts[0]?.value;

    if (!targetPort) {
      setSelectedPrintPort('');
      if (!unifiedHardwarePortManager.isServerMachine()) {
        try {
          const paired = await unifiedHardwarePortManager.pairNewPort('print');
          if (paired) {
            if (!isAllowedPrintPort(paired.friendlyName)) {
              showErrorAlert('Port Not Allowed', 'Communications Port (COM1) cannot be used as a Print Port. Please select a USB Serial port.');
              return;
            }
            setSelectedPrintPort(paired.friendlyName);
            await refreshHardwarePortOptions();
          }
        } catch (e) {
          if (e.name !== 'NotFoundError') {
            showErrorAlert('Port Pair Notice', e.message);
          }
        }
        return;
      }
      showErrorAlert('COM Port Not Connected', 'No USB COM port is currently connected to your device. Please plug in the USB cable and try again.');
      return;
    }

    setPrintPortStatus(prev => ({ ...prev, checking: true }));
    try {
      const res = await unifiedHardwarePortManager.connectPort({
        role: 'print',
        portName: targetPort,
        stageId: 11,
        stageName: 'Stage 11',
        portType: 'Print Port',
        config: printSerialConfig,
        operatorId: currentOperatorId
      });

      const cleanName = res?.portName || targetPort;
      setSelectedPrintPort(cleanName);
      setPrintPortStatus({
        connected: true,
        port: cleanName,
        friendlyName: cleanName,
        checking: false
      });

      try {
        localStorage.setItem('zenmeter_print_was_connected', 'true');
        localStorage.setItem('zenmeter_print_last_port', cleanName);
        localStorage.setItem('zenmeter_print_manual_disconnect', 'false');
        localStorage.setItem('zenmeter_print_serial_config', JSON.stringify(printSerialConfig));
      } catch (_) { }

      setShowPortSettings(false);
    } catch (err) {
      setPrintPortStatus(prev => ({ ...prev, connected: false, checking: false }));
      showErrorAlert('Print Port Connection Failed', err.message);
    }
  };

  // Disconnection handler
  const handleDisconnectPrintPort = async () => {
    setPrintPortStatus(prev => ({ ...prev, checking: true }));
    try {
      if (printPortStatus.port) {
        hardwarePortLockService.releaseLock(printPortStatus.port);
      }
      await unifiedHardwarePortManager.disconnectPort({
        role: 'print',
        portName: printPortStatus.port,
        stageId: 11
      });
    } catch (_) { }

    setPrintPortStatus({
      connected: false,
      port: null,
      friendlyName: null,
      checking: false
    });

    try {
      localStorage.setItem('zenmeter_print_was_connected', 'false');
      localStorage.setItem('zenmeter_print_manual_disconnect', 'true');
    } catch (_) { }
  };

  const handleResetPrintPorts = async () => {
    const prevPort = printPortStatus.port || selectedPrintPort;
    if (printPortStatus.connected) {
      await handleDisconnectPrintPort();
    }
    await unifiedHardwarePortManager.resetAllPorts({
      role: 'print',
      portName: prevPort,
      stageId: 11
    });
    setSelectedPrintPort('');
    setPrintPortOptions([]);
    await refreshHardwarePortOptions();
  };

  // Chrome Web Serial Device Picker
  const handlePairNewPort = async () => {
    try {
      const paired = await unifiedHardwarePortManager.pairNewPort('print');
      if (paired) {
        if (!isAllowedPrintPort(paired.friendlyName)) {
          showErrorAlert('Port Not Allowed', 'Communications Port (COM1) cannot be used as a Print Port. Please select a USB Serial port.');
          return;
        }
        setSelectedPrintPort(paired.friendlyName);
        await refreshHardwarePortOptions();
      }
    } catch (e) {
      if (e.name !== 'NotFoundError') {
        showErrorAlert('Port Pair Notice', e.message);
      }
    }
  };

  return (
    <>
    <StageMaximizeContainer isMaximized={isMaximized}>
      {/* 1. Active Work Order Ribbon Banner with Print Port (Image 1 Style - Print Port) */}
      <div className="card shadow-2xs border-0 mb-4 bg-white">
        <div className="card-body py-2.5 px-3.5">
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-3">
            {/* Left: Active Work Info */}
            <div>
              {!activeWorkForm ? (
                <div className="text-secondary small fst-italic d-flex align-items-center gap-1.5 py-1">
                  <i className="ti ti-info-circle text-warning fs-5"></i>
                  <span>No Work ID currently assigned to Stage #11. Assign a Work ID in Stage Management to start production.</span>
                </div>
              ) : (
                <div className="small font-mono text-secondary d-flex align-items-center flex-wrap">
                  <span className="d-inline-flex align-items-center gap-1.5">
                    <i className="ti ti-id-badge text-primary fs-5"></i>
                    <strong className="text-dark me-1">ACTIVE WORK ID:</strong>
                    <span className="text-dark fw-bold">{activeWorkForm.form_id || 'WORK-STG11-001'}</span>
                  </span>
                  <span className="text-muted mx-2" style={{ margin: '0 10px' }}>|</span>
                  <span>
                    <strong className="me-1">Batch:</strong>
                    <span className="text-dark fw-bold">{activeWorkForm.batch_no || 'BATCH-2026-01'}</span>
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
                        <span className="text-dark fw-bold" style={{ fontWeight: 800, fontSize: '1.15em' }}>{activeWorkForm.target_quantity || 500}</span>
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
                          {Math.max(0, Number(activeWorkForm.target_quantity || 500) - Number(completedCount || 0))}
                        </span>
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Right: Print Port Widget Card (Image 1 Style - Print Port) */}
            <HardwarePortHeaderWidget
              icon="ti-printer"
              title="Print Port"
              connected={printPortStatus.connected}
              checking={printPortStatus.checking}
              portName={printPortStatus.friendlyName || selectedPrintPort}
              onOpenSettings={() => {
                setShowPortSettings(true);
                refreshHardwarePortOptions();
              }}
            />
          </div>
        </div>
      </div>

      {/* 2. Master Box Carton Range & Packing Console */}
      <MasterBoxRangeConsole
        activeWorkForm={activeWorkForm}
        operatorDisplay={currentUser?.name ? `${currentUser.name} (${currentOperatorId})` : (currentUser?.employee_name || 'Kesavan D (ZMRD1008)')}
        printPortConnected={printPortStatus.connected}
        onCompletedCountUpdate={setCompletedCount}
        isMaximized={isMaximized}
        onToggleMaximize={toggleMaximize}
      />
    </StageMaximizeContainer>

      {/* Modal Popup: Print Port COM Settings */}
      <HardwarePortModal
        isOpen={showPortSettings}
        onClose={() => setShowPortSettings(false)}
        title="Print Port"
        connected={printPortStatus.connected}
        checking={printPortStatus.checking}
        portOptions={printPortOptions}
        selectedPort={selectedPrintPort}
        onSelectPort={(val) => {
          setSelectedPrintPort(val);
        }}
        onPairNewPort={handlePairNewPort}
        onConnect={handleConnectPrintPort}
        onDisconnect={handleDisconnectPrintPort}
        onResetPorts={handleResetPrintPorts}
        config={printSerialConfig}
        onChangeConfig={(newCfg) => setPrintSerialConfig(newCfg)}
      />
    </>
  );
}
