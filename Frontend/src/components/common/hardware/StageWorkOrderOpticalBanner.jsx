import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../../app/store';
import { stageManagementService } from '../../../services/apiServices';
import HardwarePortHeaderWidget from './HardwarePortHeaderWidget';
import HardwarePortModal from './HardwarePortModal';
import unifiedHardwarePortManager, { extractComKey } from '../../../services/common/unifiedHardwarePortManager';
import webSerialService from '../../../services/common/webSerialService';
import hardwarePortLockService from '../../../services/common/hardwarePortLockService';
import { showErrorAlert } from '../../../utils/swal';
import { shouldHideStageProductionMetrics } from '../../../utils/permissionUtils';

const isAllowedOpticalPort = (portValue) => {
  if (!portValue) return false;
  const comKey = extractComKey(portValue);
  if (comKey === 'COM1') return false;
  if (String(portValue).toLowerCase().includes('communications port')) return false;
  return true;
};

/**
 * Shared Active Work Order ribbon banner + Optical Port widget & settings modal.
 */
export default function StageWorkOrderOpticalBanner({ stageNumber, getRecords, rightExtra = null }) {
  const paddedStage = String(stageNumber).padStart(2, '0');
  const stageName = `Stage ${stageNumber}`;
  const fallbackFormId = `WORK-STG${stageNumber}-001`;

  const auth = useAuth?.() || {};
  const currentUser = auth.user;
  const hideProductionMetrics = shouldHideStageProductionMetrics(currentUser);
  const currentOperatorId = currentUser?.employee_id || currentUser?.id || `OPERATOR-${paddedStage}`;

  const [activeWorkForm, setActiveWorkForm] = useState(null);
  const [completedCount, setCompletedCount] = useState(0);

  const [opticalPortStatus, setOpticalPortStatus] = useState({
    connected: false,
    port: null,
    friendlyName: null,
    checking: false
  });

  const [selectedOpticalPort, setSelectedOpticalPort] = useState(() => {
    try {
      const saved = localStorage.getItem('zenmeter_optical_last_port') || '';
      return isAllowedOpticalPort(saved) ? saved : '';
    } catch (_) {
      return '';
    }
  });

  const [opticalPortOptions, setOpticalPortOptions] = useState([]);
  const [showPortSettings, setShowPortSettings] = useState(false);
  const [opticalSerialConfig, setOpticalSerialConfig] = useState(() => {
    try {
      const saved = localStorage.getItem('zenmeter_optical_serial_config');
      if (saved) return JSON.parse(saved);
    } catch (_) { }
    return {
      baudRate: '9600',
      dataBits: '8',
      parity: 'None',
      stopBits: '1',
      parityErrorChar: '(ignore)'
    };
  });

  const loadActiveWorkForm = useCallback(async () => {
    let recordCount = 0;
    if (getRecords) {
      try {
        const recRes = await getRecords();
        const list = Array.isArray(recRes) ? recRes : (recRes?.data || recRes?.records || []);
        recordCount = list.length;
      } catch (_) { }
    }

    try {
      const res = await stageManagementService.getForms({ stage_number: stageNumber });
      const rawForms = Array.isArray(res) ? res : (res?.forms || res?.data || []);
      const forms = rawForms.filter(f => Number(f.stage_number) === Number(stageNumber));

      if (forms && forms.length > 0) {
        const assigned = forms.find(f =>
          Boolean(f.assigned_operator_id) &&
          f.status !== 'DE-ACTIVE' &&
          f.status !== 'COMPLETED'
        ) || forms.find(f => f.status !== 'DE-ACTIVE' && f.status !== 'COMPLETED') || forms[0];

        if (assigned) {
          setActiveWorkForm(assigned);
          setCompletedCount(assigned.completed_quantity ?? recordCount);
          return;
        }
      }

      setActiveWorkForm({
        form_id: fallbackFormId,
        batch_no: 'BATCH-2026-01',
        target_quantity: 500,
        completed_quantity: recordCount
      });
      setCompletedCount(recordCount);
    } catch (err) {
      console.warn(`[Stage${paddedStage}] Error loading work forms:`, err.message);
      setActiveWorkForm({
        form_id: fallbackFormId,
        batch_no: 'BATCH-2026-01',
        target_quantity: 500,
        completed_quantity: recordCount
      });
      setCompletedCount(recordCount);
    }
  }, [stageNumber, paddedStage, fallbackFormId, getRecords]);

  const refreshHardwarePortOptions = useCallback(async () => {
    try {
      const list = await unifiedHardwarePortManager.getAvailablePorts(
        'optical',
        stageNumber,
        null,
        opticalPortStatus.connected ? opticalPortStatus.port : null
      );
      setOpticalPortOptions((list || []).filter(p => isAllowedOpticalPort(p.value)));
    } catch (_) { }
  }, [stageNumber, opticalPortStatus.connected, opticalPortStatus.port]);

  useEffect(() => {
    loadActiveWorkForm();
    refreshHardwarePortOptions();

    let isMounted = true;
    const restoreIfPhysicallyConnected = async () => {
      try {
        const lastPort = localStorage.getItem('zenmeter_optical_last_port');
        if (lastPort && !isAllowedOpticalPort(lastPort)) {
          localStorage.setItem('zenmeter_optical_was_connected', 'false');
          localStorage.removeItem('zenmeter_optical_last_port');
          return;
        }
        const restored = await unifiedHardwarePortManager.restorePortOnMount({
          role: 'optical',
          stageId: stageNumber,
          stageName,
          portType: 'Optical Port',
          config: opticalSerialConfig,
          operatorId: currentOperatorId
        });
        if (isMounted && restored?.success && isAllowedOpticalPort(restored.portName)) {
          const cleanName = restored.portName;
          setSelectedOpticalPort(cleanName);
          setOpticalPortStatus({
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

  useEffect(() => {
    let isMounted = true;

    const handlePhysicalDisconnect = async () => {
      if (!isMounted) return;
      try {
        if (opticalPortStatus.port) {
          hardwarePortLockService.releaseLock(opticalPortStatus.port);
        }
        await unifiedHardwarePortManager.disconnectPort({
          role: 'optical',
          portName: opticalPortStatus.port,
          stageId: stageNumber
        });
      } catch (_) { }

      if (!isMounted) return;
      setOpticalPortStatus({
        connected: false,
        port: null,
        friendlyName: null,
        checking: false
      });
      try {
        localStorage.setItem('zenmeter_optical_was_connected', 'false');
      } catch (_) { }
      refreshHardwarePortOptions();
    };

    const verifyPortStillPresent = async () => {
      if (!opticalPortStatus.connected || !opticalPortStatus.port) return;

      if (webSerialService.port) {
        const stillUp = await webSerialService.checkPortStillConnected();
        if (!stillUp) {
          await handlePhysicalDisconnect();
          return;
        }
      }

      try {
        const rawLivePorts = await unifiedHardwarePortManager.getAvailablePorts('optical', stageNumber, null, null);
        const livePorts = (rawLivePorts || []).filter(p => isAllowedOpticalPort(p.value));
        const connKey = extractComKey(opticalPortStatus.port);
        const stillPresent = isAllowedOpticalPort(opticalPortStatus.port) && livePorts.some(p => {
          const pKey = extractComKey(p.value);
          return (connKey && pKey) ? pKey === connKey : p.value === opticalPortStatus.port;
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

    const unsubDisconnect = unifiedHardwarePortManager.setupDisconnectWatcher('optical', () => {
      handlePhysicalDisconnect();
    });

    let pollTimer = null;
    if (opticalPortStatus.connected) {
      pollTimer = setInterval(verifyPortStillPresent, 2500);
    }

    return () => {
      isMounted = false;
      unsubHardware?.();
      unsubDisconnect?.();
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [stageNumber, opticalPortStatus.connected, opticalPortStatus.port, refreshHardwarePortOptions]);

  useEffect(() => {
    if (opticalPortStatus.connected) return;
    const valid = opticalPortOptions.filter(o => !o.isTaken);
    const currentMatches = valid.some(o => o.value === selectedOpticalPort);
    if (!currentMatches && valid.length > 0) {
      setSelectedOpticalPort(valid[0].value);
    } else if (valid.length === 0 && !selectedOpticalPort) {
      setSelectedOpticalPort('');
    }
  }, [opticalPortOptions, opticalPortStatus.connected, selectedOpticalPort]);

  const handleConnectOpticalPort = async () => {
    if (opticalPortStatus.checking) return;

    let livePorts = [];
    try {
      const rawLivePorts = await unifiedHardwarePortManager.getAvailablePorts('optical', stageNumber, null, null);
      livePorts = (rawLivePorts || []).filter(p => isAllowedOpticalPort(p.value));
      setOpticalPortOptions(livePorts);
    } catch (_) {
      livePorts = opticalPortOptions.filter(p => isAllowedOpticalPort(p.value));
    }

    const availablePorts = livePorts.filter(o => !o.isTaken && isAllowedOpticalPort(o.value));
    const targetPort = selectedOpticalPort && isAllowedOpticalPort(selectedOpticalPort) && availablePorts.some(o => o.value === selectedOpticalPort)
      ? selectedOpticalPort
      : availablePorts[0]?.value;

    if (!targetPort) {
      setSelectedOpticalPort('');
      if (!unifiedHardwarePortManager.isServerMachine()) {
        try {
          const paired = await unifiedHardwarePortManager.pairNewPort('optical');
          if (paired) {
            if (!isAllowedOpticalPort(paired.friendlyName)) {
              showErrorAlert('Port Not Allowed', 'Communications Port (COM1) cannot be used as an Optical Port. Please select a USB Serial port.');
              return;
            }
            setSelectedOpticalPort(paired.friendlyName);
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

    setOpticalPortStatus(prev => ({ ...prev, checking: true }));
    try {
      const res = await unifiedHardwarePortManager.connectPort({
        role: 'optical',
        portName: targetPort,
        stageId: stageNumber,
        stageName,
        portType: 'Optical Port',
        config: opticalSerialConfig,
        operatorId: currentOperatorId
      });

      const cleanName = res?.portName || targetPort;
      setSelectedOpticalPort(cleanName);
      setOpticalPortStatus({
        connected: true,
        port: cleanName,
        friendlyName: cleanName,
        checking: false
      });

      try {
        localStorage.setItem('zenmeter_optical_was_connected', 'true');
        localStorage.setItem('zenmeter_optical_last_port', cleanName);
        localStorage.setItem('zenmeter_optical_manual_disconnect', 'false');
        localStorage.setItem('zenmeter_optical_serial_config', JSON.stringify(opticalSerialConfig));
      } catch (_) { }

      setShowPortSettings(false);
    } catch (err) {
      setOpticalPortStatus(prev => ({ ...prev, connected: false, checking: false }));
      showErrorAlert('Optical Port Connection Failed', err.message);
    }
  };

  const handleDisconnectOpticalPort = async () => {
    setOpticalPortStatus(prev => ({ ...prev, checking: true }));
    try {
      if (opticalPortStatus.port) {
        hardwarePortLockService.releaseLock(opticalPortStatus.port);
      }
      await unifiedHardwarePortManager.disconnectPort({
        role: 'optical',
        portName: opticalPortStatus.port,
        stageId: stageNumber
      });
    } catch (_) { }

    setOpticalPortStatus({
      connected: false,
      port: null,
      friendlyName: null,
      checking: false
    });

    try {
      localStorage.setItem('zenmeter_optical_was_connected', 'false');
      localStorage.setItem('zenmeter_optical_manual_disconnect', 'true');
    } catch (_) { }
  };

  const handleResetOpticalPorts = async () => {
    const prevPort = opticalPortStatus.port || selectedOpticalPort;
    if (opticalPortStatus.connected) {
      await handleDisconnectOpticalPort();
    }
    await unifiedHardwarePortManager.resetAllPorts({
      role: 'optical',
      portName: prevPort,
      stageId: stageNumber
    });
    setSelectedOpticalPort('');
    setOpticalPortOptions([]);
    await refreshHardwarePortOptions();
  };

  const handlePairNewPort = async () => {
    try {
      const paired = await unifiedHardwarePortManager.pairNewPort('optical');
      if (paired) {
        if (!isAllowedOpticalPort(paired.friendlyName)) {
          showErrorAlert('Port Not Allowed', 'Communications Port (COM1) cannot be used as an Optical Port. Please select a USB Serial port.');
          return;
        }
        setSelectedOpticalPort(paired.friendlyName);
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
      <div className="card shadow-2xs border-0 mb-4 bg-white">
        <div className="card-body py-2.5 px-3.5">
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-3">
            {/* Left: Active Work Info */}
            <div>
              {!activeWorkForm ? (
                <div className="text-secondary small fst-italic d-flex align-items-center gap-1.5 py-1">
                  <i className="ti ti-info-circle text-warning fs-5"></i>
                  <span>No Work ID currently assigned to Stage #{stageNumber}. Assign a Work ID in Stage Management to start production.</span>
                </div>
              ) : (
                <div className="small font-mono text-secondary d-flex align-items-center flex-wrap">
                  <span className="d-inline-flex align-items-center gap-1.5">
                    <i className="ti ti-id-badge text-primary fs-5"></i>
                    <strong className="text-dark me-1">ACTIVE WORK ID:</strong>
                    <span className="text-dark fw-bold">{activeWorkForm.form_id || fallbackFormId}</span>
                  </span>
                  <span className="text-muted mx-2" style={{ margin: '0 10px' }}>|</span>
                  <span>
                    <strong className="me-1">Batch:</strong>
                    <span className="text-dark fw-bold">{activeWorkForm.batch_no || 'BATCH-2026-01'}</span>
                  </span>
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

            {/* Right: Optical Port Widget Card + Optional Action */}
            <div className="d-flex align-items-center gap-2 flex-wrap">
              <HardwarePortHeaderWidget
                icon="ti-usb"
                title="Optical Port"
                connected={opticalPortStatus.connected}
                checking={opticalPortStatus.checking}
                portName={opticalPortStatus.friendlyName || selectedOpticalPort}
                onOpenSettings={() => {
                  setShowPortSettings(true);
                  refreshHardwarePortOptions();
                }}
              />
              {rightExtra}
            </div>
          </div>
        </div>
      </div>

      {/* Modal Popup: Optical Port COM Settings */}
      <HardwarePortModal
        isOpen={showPortSettings}
        onClose={() => setShowPortSettings(false)}
        title="Optical Port"
        connected={opticalPortStatus.connected}
        checking={opticalPortStatus.checking}
        portOptions={opticalPortOptions}
        selectedPort={selectedOpticalPort}
        onSelectPort={(val) => setSelectedOpticalPort(val)}
        onPairNewPort={handlePairNewPort}
        onConnect={handleConnectOpticalPort}
        onDisconnect={handleDisconnectOpticalPort}
        onResetPorts={handleResetOpticalPorts}
        config={opticalSerialConfig}
        onChangeConfig={(newCfg) => setOpticalSerialConfig(newCfg)}
      />
    </>
  );
}
