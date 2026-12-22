import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Modal from '../../common/Modal/Modal';
import { showErrorAlert, showSuccessAlert, showConfirmAlert } from '../../../utils/swal';
import { stage11Service } from '../../../services/stages/stage11.service';
import { MaximizeToggleButton } from '../../common/hardware/StageMaximizeWrapper';

/**
 * Parses a carton code like "ZEN100" into { prefix: "ZEN", numStr: "100", num: 100, padLen: 3 }
 */
function parseCartonCode(code) {
  if (!code || typeof code !== 'string') return null;
  const trimmed = code.trim().toUpperCase();
  const match = trimmed.match(/^([A-Za-z0-9_\-\s]*?)(\d+)$/);
  if (!match) return null;
  const prefix = match[1];
  const numStr = match[2];
  return {
    raw: trimmed,
    prefix,
    numStr,
    num: parseInt(numStr, 10),
    padLen: numStr.length
  };
}

/**
 * Formats a carton code with prefix and padded number
 */
function formatCartonCode(prefix, num, padLen) {
  return `${prefix}${String(num).padStart(padLen, '0')}`;
}

export default function MasterBoxRangeConsole({
  activeWorkForm,
  operatorDisplay = 'OPERATOR-11',
  printPortConnected = false,
  onCompletedCountUpdate,
  isMaximized = false,
  onToggleMaximize
}) {
  // Load persisted console state from localStorage so page reload does not lose created table
  const savedStateRef = useRef(null);
  if (savedStateRef.current === null) {
    try {
      const raw = localStorage.getItem('zenmeter_stage11_table_state');
      if (raw) {
        savedStateRef.current = JSON.parse(raw);
      }
    } catch (_) { }
  }
  const saved = savedStateRef.current;

  // 1. Range Inputs State
  const [fromCartonInput, setFromCartonInput] = useState(() => saved?.fromCartonInput ?? 'ZEN001');
  const [toCartonInput, setToCartonInput] = useState(() => saved?.toCartonInput ?? 'ZEN100');
  const [masterBoxNoInput, setMasterBoxNoInput] = useState(() => {
    // Do not auto-fill default MST-ZM prefix; start empty unless user manually entered a custom box number
    if (saved?.masterBoxNoInput && !saved.masterBoxNoInput.startsWith('MST-ZM-')) {
      return saved.masterBoxNoInput;
    }
    return '';
  });
  const [cartonsPerBoxOption, setCartonsPerBoxOption] = useState(() => saved?.cartonsPerBoxOption ?? '20'); // '10' | '20' | 'CUSTOM'
  const [customCartonsPerBox, setCustomCartonsPerBox] = useState(() => saved?.customCartonsPerBox ?? '15');

  // Effective Cartons Per Box Number
  const effectiveCartonsPerBox = useMemo(() => {
    if (cartonsPerBoxOption === 'CUSTOM') {
      const parsed = parseInt(customCartonsPerBox, 10);
      return (parsed && parsed > 0) ? parsed : 10;
    }
    return parseInt(cartonsPerBoxOption, 10) || 10;
  }, [cartonsPerBoxOption, customCartonsPerBox]);

  // Validation: Create button is only enabled when all 4 inputs have valid data
  const isFormValid = useMemo(() => {
    const fromValid = Boolean(fromCartonInput && fromCartonInput.trim().length > 0);
    const toValid = Boolean(toCartonInput && toCartonInput.trim().length > 0);
    const masterValid = Boolean(masterBoxNoInput && masterBoxNoInput.trim().length > 0);
    let cartonsValid = false;
    if (cartonsPerBoxOption === 'CUSTOM') {
      const parsed = parseInt(customCartonsPerBox, 10);
      cartonsValid = Boolean(parsed && parsed > 0);
    } else {
      cartonsValid = Boolean(cartonsPerBoxOption && cartonsPerBoxOption.trim().length > 0);
    }
    return fromValid && toValid && masterValid && cartonsValid;
  }, [fromCartonInput, toCartonInput, masterBoxNoInput, cartonsPerBoxOption, customCartonsPerBox]);

  // 2. Search & UI Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'PRINTED'

  // 3. Generated Master Boxes List & Creation Gate (Persisted across reloads)
  const [generatedBoxes, setGeneratedBoxes] = useState(() => (Array.isArray(saved?.generatedBoxes) ? saved.generatedBoxes : []));
  const [isTableCreated, setIsTableCreated] = useState(() => Boolean(saved?.isTableCreated && saved?.generatedBoxes?.length > 0));

  // 4. Modals State
  const [activeLabelModalBox, setActiveLabelModalBox] = useState(null);
  const [viewingCartonsBox, setViewingCartonsBox] = useState(null);

  // 5. Editing Individual Master Box
  const [editingBox, setEditingBox] = useState(null);
  const [editFormData, setEditFormData] = useState({
    fromCarton: '',
    toCarton: '',
    masterBoxNo: '',
    totalCartons: 10
  });

  // 6. Manual Add Master Box Modal
  const [showAddBoxModal, setShowAddBoxModal] = useState(false);
  const [newBoxFormData, setNewBoxFormData] = useState({
    fromCarton: '',
    toCarton: '',
    masterBoxNo: '',
    totalCartons: 10
  });

  // Master Box Sequential Counter (Persisted)
  const masterBoxCounterRef = useRef(1);
  useEffect(() => {
    try {
      const savedCount = localStorage.getItem('zenmeter_stage11_master_counter');
      if (savedCount) {
        masterBoxCounterRef.current = parseInt(savedCount, 10) || 1;
      }
    } catch (_) { }
  }, []);

  /**
   * Core Range Parsing & Grouping Calculation
   * Automatically groups whenever range inputs or cartons-per-box change.
   * Flexibly handles numeric ranges (e.g. ZEN100 - ZEN200) or any manual custom box names.
   */
  const calculateGroups = useCallback(() => {
    const fromTrimmed = fromCartonInput.trim();
    const toTrimmed = toCartonInput.trim();

    if (!fromTrimmed && !toTrimmed) {
      setGeneratedBoxes([]);
      return;
    }

    const startSeq = masterBoxCounterRef.current;
    const batchRaw = activeWorkForm?.batch_no || '2026-02';
    const batchCode = batchRaw.replace(/[^\w]/g, '').slice(-4).toUpperCase() || '2602';

    // Helper to generate Master Box No based on masterBoxNoInput (if entered) or sequential counter
    const getMasterBoxNoForSeq = (offset) => {
      const trimmedMst = masterBoxNoInput.trim();
      if (!trimmedMst) {
        return `MST-ZM-${batchCode}-${String(startSeq + offset).padStart(4, '0')}`;
      }
      const parsedMst = parseCartonCode(trimmedMst);
      if (parsedMst) {
        return formatCartonCode(parsedMst.prefix, parsedMst.num + offset, parsedMst.padLen);
      }
      return offset === 0 ? trimmedMst : `${trimmedMst}-${offset + 1}`;
    };

    // If one is empty while user is typing, use the entered one
    const effectiveFrom = fromTrimmed || toTrimmed;
    const effectiveTo = toTrimmed || fromTrimmed;

    const fromParsed = parseCartonCode(effectiveFrom);
    const toParsed = parseCartonCode(effectiveTo);
    const boxCapacity = effectiveCartonsPerBox;

    // If both share the same prefix and have numeric sequences, auto-group into chunks of boxCapacity
    if (fromParsed && toParsed && fromParsed.prefix === toParsed.prefix) {
      const startNum = Math.min(fromParsed.num, toParsed.num);
      const endNum = Math.max(fromParsed.num, toParsed.num);
      const padLen = Math.max(fromParsed.padLen, toParsed.padLen);

      // Cap at 5000 to prevent browser lockup if large range entered
      const effectiveEnd = Math.min(endNum, startNum + 4999);

      const groups = [];
      let currentStart = startNum;
      let seqOffset = 0;

      while (currentStart <= effectiveEnd) {
        const currentEnd = Math.min(currentStart + boxCapacity - 1, effectiveEnd);
        const boxCartonsCount = currentEnd - currentStart + 1;
        const fromCarton = formatCartonCode(fromParsed.prefix, currentStart, padLen);
        const toCarton = formatCartonCode(fromParsed.prefix, currentEnd, padLen);

        // List of all individual carton numbers in this master box
        const cartonItems = [];
        for (let c = currentStart; c <= currentEnd; c++) {
          cartonItems.push(formatCartonCode(fromParsed.prefix, c, padLen));
        }

        const masterBoxNo = getMasterBoxNoForSeq(seqOffset);

        groups.push({
          id: `mbx-${fromCarton}-${toCarton}-${startSeq + seqOffset}`,
          seqNumber: startSeq + seqOffset,
          masterBoxNo,
          fromCarton,
          toCarton,
          meterRange: fromCarton === toCarton ? fromCarton : `${fromCarton} to ${toCarton}`,
          totalCartons: boxCartonsCount,
          cartonItems,
          status: 'PENDING',
          operator: operatorDisplay,
          createdAt: new Date().toLocaleTimeString()
        });

        currentStart = currentEnd + 1;
        seqOffset++;
      }

      setGeneratedBoxes(groups);
      return;
    }

    // Manual / Custom carton box inputs (arbitrary strings like EMP, custom prefixes, or single boxes)
    const masterBoxNo = getMasterBoxNoForSeq(0);
    const singleGroup = [{
      id: `mbx-${effectiveFrom}-${effectiveTo}-${startSeq}`,
      seqNumber: startSeq,
      masterBoxNo,
      fromCarton: effectiveFrom,
      toCarton: effectiveTo,
      meterRange: effectiveFrom === effectiveTo ? effectiveFrom : `${effectiveFrom} to ${effectiveTo}`,
      totalCartons: boxCapacity,
      cartonItems: effectiveFrom === effectiveTo ? [effectiveFrom] : [effectiveFrom, effectiveTo],
      status: 'PENDING',
      operator: operatorDisplay,
      createdAt: new Date().toLocaleTimeString()
    }];

    setGeneratedBoxes(singleGroup);
  }, [fromCartonInput, toCartonInput, masterBoxNoInput, effectiveCartonsPerBox, activeWorkForm, operatorDisplay]);

  // Persist console inputs and created table state across page reloads
  useEffect(() => {
    try {
      const stateToSave = {
        fromCartonInput,
        toCartonInput,
        masterBoxNoInput,
        cartonsPerBoxOption,
        customCartonsPerBox,
        isTableCreated,
        generatedBoxes
      };
      localStorage.setItem('zenmeter_stage11_table_state', JSON.stringify(stateToSave));
    } catch (_) { }
  }, [
    fromCartonInput,
    toCartonInput,
    masterBoxNoInput,
    cartonsPerBoxOption,
    customCartonsPerBox,
    isTableCreated,
    generatedBoxes
  ]);

  /**
   * Explicit creation triggered by "Create" button
   * Only calculates and updates the table when the user clicks Create
   */
  const handleCreateMasterBoxes = () => {
    if (!isFormValid) {
      showErrorAlert(
        'Missing Details',
        'Please enterFrom Meter, To Meter, Master Box No, and Cartons Per Master Box.'
      );
      return;
    }

    calculateGroups();
    setIsTableCreated(true);
  };

  /**
   * Handlers for Editing and Manually Creating Master Boxes
   */
  const handleOpenEditModal = (box) => {
    setEditingBox(box);
    setEditFormData({
      fromCarton: box.fromCarton,
      toCarton: box.toCarton,
      masterBoxNo: box.masterBoxNo,
      totalCartons: box.totalCartons
    });
  };

  const handleSaveEditBox = () => {
    if (!editingBox) return;
    const updatedFrom = editFormData.fromCarton.trim() || editingBox.fromCarton;
    const updatedTo = editFormData.toCarton.trim() || editingBox.toCarton;
    const updatedMasterBoxNo = editFormData.masterBoxNo.trim() || editingBox.masterBoxNo;
    const updatedTotalCartons = parseInt(editFormData.totalCartons, 10) || editingBox.totalCartons;

    setGeneratedBoxes(prev => prev.map(b => {
      if (b.id === editingBox.id) {
        return {
          ...b,
          fromCarton: updatedFrom,
          toCarton: updatedTo,
          masterBoxNo: updatedMasterBoxNo,
          totalCartons: updatedTotalCartons,
          meterRange: updatedFrom === updatedTo ? updatedFrom : `${updatedFrom} to ${updatedTo}`,
          cartonItems: updatedFrom === updatedTo ? [updatedFrom] : [updatedFrom, updatedTo]
        };
      }
      return b;
    }));

    setEditingBox(null);
    showSuccessAlert('Master Box Updated', 'Carton box details updated successfully.');
  };

  const handleAddCustomBox = () => {
    const fromVal = newBoxFormData.fromCarton.trim();
    const toVal = newBoxFormData.toCarton.trim() || fromVal;
    if (!fromVal) {
      showErrorAlert('Missing Carton Box', 'Please enter at leastFrom Meter name.');
      return;
    }

    const startSeq = (generatedBoxes.length > 0
      ? Math.max(...generatedBoxes.map(b => b.seqNumber || 0)) + 1
      : masterBoxCounterRef.current);

    const batchRaw = activeWorkForm?.batch_no || '2026-02';
    const batchCode = batchRaw.replace(/[^\w]/g, '').slice(-4).toUpperCase() || '2602';
    const masterBoxNo = newBoxFormData.masterBoxNo.trim() || `MST-ZM-${batchCode}-${String(startSeq).padStart(4, '0')}`;
    const totalCartons = parseInt(newBoxFormData.totalCartons, 10) || effectiveCartonsPerBox;

    const newBox = {
      id: `mbx-manual-${Date.now()}`,
      seqNumber: startSeq,
      masterBoxNo,
      fromCarton: fromVal,
      toCarton: toVal,
      meterRange: fromVal === toVal ? fromVal : `${fromVal} to ${toVal}`,
      totalCartons,
      cartonItems: fromVal === toVal ? [fromVal] : [fromVal, toVal],
      status: 'PENDING',
      operator: operatorDisplay,
      createdAt: new Date().toLocaleTimeString()
    };

    setGeneratedBoxes(prev => [...prev, newBox]);
    setShowAddBoxModal(false);
    setNewBoxFormData({ fromCarton: '', toCarton: '', masterBoxNo: '', totalCartons: effectiveCartonsPerBox });
    showSuccessAlert('Master Box Added', `Added ${newBox.masterBoxNo} (${newBox.meterRange})`);
  };

  // Statistics
  const totalCartonsCount = useMemo(() => {
    return generatedBoxes.reduce((sum, b) => sum + b.totalCartons, 0);
  }, [generatedBoxes]);

  const pendingCount = useMemo(() => {
    return generatedBoxes.filter(b => b.status === 'PENDING').length;
  }, [generatedBoxes]);

  const printedCount = useMemo(() => {
    return generatedBoxes.filter(b => b.status === 'PRINTED').length;
  }, [generatedBoxes]);

  // Filtered boxes for display
  const filteredBoxes = useMemo(() => {
    return generatedBoxes.filter(box => {
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'PENDING' && box.status !== 'PENDING') return false;
        if (statusFilter === 'PRINTED' && box.status !== 'PRINTED') return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesBox = box.masterBoxNo.toLowerCase().includes(q);
        const matchesRange = box.meterRange.toLowerCase().includes(q);
        const matchesOperator = (box.operator || '').toLowerCase().includes(q);
        return matchesBox || matchesRange || matchesOperator;
      }
      return true;
    });
  }, [generatedBoxes, statusFilter, searchQuery]);

  /**
   * Open Print Modal for a specific Master Box
   */
  const handleOpenLabelModal = (box) => {
    if (!printPortConnected) {
      showErrorAlert(
        'Print Port Disconnected',
        'Hardware Print Port is disconnected. Please connect the Print Port in the top bar before printing.'
      );
      return;
    }
    setActiveLabelModalBox(box);
  };

  /**
   * Mark box as printed and persist to storage and backend
   */
  const handleConfirmPrint = async (box, isSilent = false) => {
    if (!printPortConnected) {
      if (!isSilent) {
        showErrorAlert(
          'Print Port Disconnected',
          'Hardware Print Port is disconnected. Please connect the Print Port in the top bar before printing.'
        );
      }
      return;
    }

    try {
      // 1. Submit to Backend Service
      await stage11Service.submitMasterBox({
        master_no: box.masterBoxNo,
        cartons: box.cartonItems,
        carton_count: box.totalCartons,
        gross_weight: `${(0.45 + (box.totalCartons * 0.485)).toFixed(2)} kg`,
        operator_id: operatorDisplay
      });

      // 2. Send Print command to Hardware Print Port if connected
      await stage11Service.printShippingLabel({
        master_no: box.masterBoxNo,
        carton_count: box.totalCartons,
        range: box.meterRange
      });
    } catch (err) {
      console.warn('[Stage11] Backend save note:', err.message);
    }

    // 3. Update box status in current list to PRINTED
    setGeneratedBoxes(prev =>
      prev.map(b => (b.id === box.id ? {
        ...b,
        status: 'PRINTED',
        printedAt: new Date().toLocaleTimeString()
      } : b))
    );

    // 4. Update master box counter for subsequent new batches
    if (box.seqNumber >= masterBoxCounterRef.current) {
      masterBoxCounterRef.current = box.seqNumber + 1;
      try {
        localStorage.setItem('zenmeter_stage11_master_counter', String(masterBoxCounterRef.current));
      } catch (_) { }
    }

    if (onCompletedCountUpdate) {
      onCompletedCountUpdate(prev => prev + 1);
    }

    setActiveLabelModalBox(null);

    if (!isSilent) {
      showSuccessAlert(
        'Label Printed Successfully',
        `Master Box #${box.masterBoxNo} (${box.fromCarton} - ${box.toCarton}, ${box.totalCartons} Cartons) printed and registered.`
      );
    }
  };

  /**
   * Trigger Native 4x6" Browser Thermal Print Window
   */
  const handlePrintNative = (box) => {
    if (!printPortConnected) {
      showErrorAlert(
        'Print Port Disconnected',
        'Hardware Print Port is disconnected. Please connect the Print Port in the top bar before printing.'
      );
      return;
    }

    const printWindow = window.open('', '_blank', 'width=620,height=750');
    if (!printWindow) {
      showErrorAlert('Popup Blocked', 'Please allow popups to open the shipping label print window.');
      return;
    }

    const workId = activeWorkForm?.form_id || 'WORK-STG11-003';
    const batchNo = activeWorkForm?.batch_no || 'BATCH-2026-02';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Master Box Shipping Label - ${box.masterBoxNo}</title>
          <style>
            @page {
              size: 4in 6in;
              margin: 0.15in;
            }
            * { box-sizing: border-box; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
              margin: 0;
              padding: 10px;
              color: #000;
              background: #fff;
            }
            .label-card {
              border: 3px solid #000;
              padding: 16px;
              border-radius: 8px;
              min-height: 540px;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
            }
            .header {
              text-align: center;
              border-bottom: 2px solid #000;
              padding-bottom: 10px;
              margin-bottom: 14px;
            }
            .company {
              font-size: 20px;
              font-weight: 900;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            .stage-title {
              font-size: 11px;
              font-weight: 700;
              text-transform: uppercase;
              color: #222;
              margin-top: 3px;
            }
            .barcode-section {
              text-align: center;
              background: #f8f8f8;
              border: 1px solid #333;
              border-radius: 6px;
              padding: 12px;
              margin-bottom: 14px;
            }
            .barcode-label {
              font-size: 11px;
              font-weight: 700;
              text-transform: uppercase;
              color: #555;
            }
            .master-box-no {
              font-size: 24px;
              font-weight: 900;
              font-family: "Courier New", monospace;
              letter-spacing: 1px;
              margin: 4px 0;
            }
            .barcode-lines {
              height: 48px;
              background: #000;
              margin: 8px auto;
              width: 80%;
              mask-image: repeating-linear-gradient(90deg, #000, #000 3px, transparent 3px, transparent 7px);
              -webkit-mask-image: repeating-linear-gradient(90deg, #000, #000 3px, transparent 3px, transparent 7px);
            }
            .range-grid {
              display: flex;
              border: 2px solid #000;
              border-radius: 6px;
              margin-bottom: 14px;
            }
            .range-col {
              flex: 1;
              padding: 10px;
            }
            .range-col:first-child {
              border-right: 2px solid #000;
            }
            .col-title {
              font-size: 11px;
              font-weight: 700;
              text-transform: uppercase;
              color: #444;
            }
            .col-value {
              font-size: 18px;
              font-weight: 900;
              font-family: "Courier New", monospace;
              margin-top: 4px;
            }
            .total-banner {
              background: #000;
              color: #fff;
              text-align: center;
              padding: 10px;
              border-radius: 6px;
              margin-bottom: 14px;
            }
            .total-label {
              font-size: 11px;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            .total-val {
              font-size: 22px;
              font-weight: 900;
              font-family: "Courier New", monospace;
            }
            .meta-footer {
              border-top: 2px solid #000;
              padding-top: 10px;
              display: flex;
              justify-content: space-between;
              font-family: "Courier New", monospace;
              font-size: 11px;
              font-weight: 700;
            }
          </style>
        </head>
        <body>
          <div class="label-card">
            <div>
              <div class="header">
                <div class="company">Zenmeter Solutions Pvt Ltd</div>
                <div class="stage-title">STAGE 11 &bull; MASTER OUTER SHIPPER PALLET LABEL</div>
              </div>

              <div class="barcode-section">
                <div class="barcode-label">Master Box Number</div>
                <div class="master-box-no">${box.masterBoxNo}</div>
                <div class="barcode-lines"></div>
                <div style="font-family: monospace; font-size: 11px;">*${box.masterBoxNo}*</div>
              </div>

              <div class="range-grid">
                <div class="range-col">
                  <div class="col-title">From Meter</div>
                  <div class="col-value">${box.fromCarton}</div>
                </div>
                <div class="range-col">
                  <div class="col-title">To Meter</div>
                  <div class="col-value">${box.toCarton}</div>
                </div>
              </div>

              <div class="total-banner">
                <div class="total-label">Total Carton Boxes Inside</div>
                <div class="total-val">${box.totalCartons} Units</div>
              </div>
            </div>

            <div class="meta-footer">
              <div>
                <div>WORK ID: ${workId}</div>
                <div>BATCH: ${batchNo}</div>
              </div>
              <div style="text-align: right;">
                <div>OPERATOR: ${box.operator || operatorDisplay}</div>
                <div>DATE: ${new Date().toLocaleString()}</div>
              </div>
            </div>
          </div>
          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 600);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
    handleConfirmPrint(box);
  };

  /**
   * Batch Print all pending master boxes
   */
  const handlePrintAll = async () => {
    if (!printPortConnected) {
      showErrorAlert(
        'Print Port Disconnected',
        'Hardware Print Port is disconnected. Please connect the Print Port in the top bar before batch printing.'
      );
      return;
    }

    const printable = generatedBoxes.filter(b => b.status === 'PENDING');
    if (printable.length === 0) {
      showErrorAlert('No Pending Boxes', 'There are no pending master boxes available for printing.');
      return;
    }

    const confirmed = await showConfirmAlert(
      'Batch Print Master Boxes',
      `Are you sure you want to print all ${printable.length} pending Master Boxes in this range?`
    );

    if (confirmed) {
      for (const box of printable) {
        await handleConfirmPrint(box, true);
      }
      showSuccessAlert('Batch Print Completed', `All ${printable.length} master boxes marked as printed.`);
    }
  };

  return (
    <div>
      {/* 1. Carton Range & Grouping Configuration Card */}
      <div className="card shadow-2xs border-0 mb-4 bg-white">
        <div className="card-header bg-white py-3 px-3.5 border-bottom border-secondary-subtle d-flex align-items-center justify-content-between flex-wrap gap-2">
          <div className="d-flex align-items-center gap-2">
            <i className="ti ti-packages text-primary fs-4"></i>
            <h6 className="mb-0 fw-bold text-dark">
              Master Box Carton Aggregation &amp; Label Generator
            </h6>
          </div>
          <div className="d-flex align-items-center gap-2 flex-wrap">
            {onToggleMaximize && (
              <MaximizeToggleButton isMaximized={isMaximized} onToggle={onToggleMaximize} />
            )}
          </div>
        </div>

        <div className="card-body p-3.5">
          {/* Row 1: The 4 compact input boxes */}
          <div className="row g-3">
            {/*From Meter */}
            <div className="col-12 col-sm-6 col-lg-3">
              <label className="form-label fw-semibold text-dark small mb-1">
                <i className="ti ti-box me-1 text-primary"></i>From Meter
              </label>
              <div className="input-group" style={{ maxWidth: '230px' }}>
                <span className="input-group-text bg-light text-muted border-secondary-subtle">
                  <i className="ti ti-barcode"></i>
                </span>
                <input
                  type="text"
                  className="form-control font-mono fw-bold text-uppercase border-secondary-subtle"
                  placeholder="e.g. ZEN001 or EMP"
                  value={fromCartonInput}
                  onChange={(e) => setFromCartonInput(e.target.value.toUpperCase())}
                />
              </div>
            </div>

            {/* To Meter */}
            <div className="col-12 col-sm-6 col-lg-3">
              <label className="form-label fw-semibold text-dark small mb-1">
                <i className="ti ti-box me-1 text-primary"></i> To Meter
              </label>
              <div className="input-group" style={{ maxWidth: '230px' }}>
                <span className="input-group-text bg-light text-muted border-secondary-subtle">
                  <i className="ti ti-barcode"></i>
                </span>
                <input
                  type="text"
                  className="form-control font-mono fw-bold text-uppercase border-secondary-subtle"
                  placeholder="e.g. ZEN100 or EMP"
                  value={toCartonInput}
                  onChange={(e) => setToCartonInput(e.target.value.toUpperCase())}
                />
              </div>
            </div>

            {/* Master Box No */}
            <div className="col-12 col-sm-6 col-lg-3">
              <label className="form-label fw-semibold text-dark small mb-1">
                <i className="ti ti-packages me-1 text-primary"></i> Master Box No
              </label>
              <div className="input-group" style={{ maxWidth: '230px' }}>
                <span className="input-group-text bg-light text-muted border-secondary-subtle">
                  <i className="ti ti-hash"></i>
                </span>
                <input
                  type="text"
                  className="form-control font-mono fw-bold text-uppercase border-secondary-subtle"
                  placeholder="E.G BOX-ZEN001"
                  value={masterBoxNoInput}
                  onChange={(e) => setMasterBoxNoInput(e.target.value.toUpperCase())}
                />
              </div>
            </div>

            {/* Cartons Per Master Box */}
            <div className="col-12 col-sm-6 col-lg-3">
              <label className="form-label fw-semibold text-dark small mb-1">
                <i className="ti ti-stack-2 me-1 text-primary"></i> Cartons Per Master Box
              </label>
              <div className="input-group" style={{ maxWidth: '230px' }}>
                <span className="input-group-text bg-light text-muted border-secondary-subtle">
                  <i className="ti ti-layout-grid"></i>
                </span>
                <select
                  className="form-select fw-semibold border-secondary-subtle"
                  value={cartonsPerBoxOption}
                  onChange={(e) => setCartonsPerBoxOption(e.target.value)}
                >
                  <option value="10">10</option>
                  <option value="20">20</option>
                  <option value="CUSTOM">Custom</option>
                </select>
                {cartonsPerBoxOption === 'CUSTOM' && (
                  <input
                    type="number"
                    className="form-control fw-bold border-secondary-subtle text-primary font-mono"
                    style={{ maxWidth: '85px' }}
                    min="1"
                    max="1000"
                    placeholder="Qty"
                    value={customCartonsPerBox}
                    onChange={(e) => setCustomCartonsPerBox(e.target.value)}
                    title="Enter custom carton count"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Row 2: Stats (left) & Create Button (right side below Cartons Per Master Box) */}
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mt-3 pt-2">
            {isTableCreated && generatedBoxes.length > 0 ? (
              <div className="d-flex align-items-center gap-2 flex-wrap">
                {/* Total Cartons */}
                <span
                  className="d-inline-flex align-items-center font-mono fw-semibold"
                  style={{
                    fontSize: '11.5px',
                    padding: '3px 10px',
                    borderRadius: '9999px',
                    color: '#a32814',
                    background: 'linear-gradient(180deg, #fff5f2 0%, #ffe3dc 100%)',
                    border: '1px solid #f6a694',
                    boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.9), 0 2px 5px rgba(242,101,34,0.16)'
                  }}
                >
                  <span>Total Cartons: <strong>{totalCartonsCount}</strong></span>
                </span>

                {/* Master Boxes */}
                <span
                  className="d-inline-flex align-items-center font-mono fw-semibold"
                  style={{
                    fontSize: '11.5px',
                    padding: '3px 10px',
                    borderRadius: '9999px',
                    color: '#0c5460',
                    background: 'linear-gradient(180deg, #f0fbff 0%, #d4f1fa 100%)',
                    border: '1px solid #7cd1e6',
                    boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.9), 0 2px 5px rgba(14,165,233,0.16)'
                  }}
                >
                  <span>Master Boxes: <strong>{generatedBoxes.length}</strong></span>
                </span>

                {/* Pending */}
                <span
                  className="d-inline-flex align-items-center font-mono fw-semibold"
                  style={{
                    fontSize: '11.5px',
                    padding: '3px 10px',
                    borderRadius: '9999px',
                    color: '#7a5200',
                    background: 'linear-gradient(180deg, #fffbe8 0%, #ffefc2 100%)',
                    border: '1px solid #f2c96b',
                    boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.9), 0 2px 5px rgba(234,179,8,0.18)'
                  }}
                >
                  <span>Pending: <strong>{pendingCount}</strong></span>
                </span>

                {/* Printed */}
                <span
                  className="d-inline-flex align-items-center font-mono fw-semibold"
                  style={{
                    fontSize: '11.5px',
                    padding: '3px 10px',
                    borderRadius: '9999px',
                    color: '#0e5a2f',
                    background: 'linear-gradient(180deg, #f0fdf5 0%, #ccf4dd 100%)',
                    border: '1px solid #76d79f',
                    boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.9), 0 2px 5px rgba(34,197,94,0.16)'
                  }}
                >
                  <span>Printed: <strong>{printedCount}</strong></span>
                </span>
              </div>
            ) : (
              <div />
            )}

            {/* Create Button on the right side below Cartons Per Master Box */}
            <div className="ms-auto">
              <button
                type="button"
                className={`btn ${isFormValid ? 'btn-primary' : 'btn-secondary'} rounded-pill px-4 fw-semibold d-inline-flex align-items-center justify-content-center gap-1.5`}
                style={{
                  height: '38px',
                  minWidth: '124px',
                  borderRadius: '9999px',
                  boxShadow: isFormValid ? '0 4px 12px rgba(242, 101, 34, 0.35)' : '0 2px 6px rgba(0, 0, 0, 0.12)',
                  opacity: isFormValid ? 1 : 0.6,
                  cursor: isFormValid ? 'pointer' : 'not-allowed'
                }}
                onClick={handleCreateMasterBoxes}
                disabled={!isFormValid}
                title={
                  !isFormValid
                    ? 'EnterFrom Meter, To Meter, Master Box No, and Cartons Per Master Box to enable Create'
                    : 'Create or update Master Shipper Packing Table'
                }
              >
                <span>Create</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Master Boxes Table - Shown only after Create is clicked */}
      {isTableCreated && (
        <div className="card shadow-2xs border-0 mb-4 bg-white">
          <div className="card-header bg-white py-3 px-3.5 border-bottom border-secondary-subtle d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div>
              <h6 className="mb-0 fw-bold text-dark d-flex align-items-center gap-2">
                <i className="ti ti-table text-primary fs-5"></i>
                <span>Master Shipper Packing Table</span>
              </h6>
              <small className="text-secondary">
                {generatedBoxes.length > 0
                  ? `Showing ${filteredBoxes.length} of ${generatedBoxes.length} master boxes generated (${totalCartonsCount} cartons total)`
                  : 'Enter a carton range above to generate master box groups'}
              </small>
            </div>

            <div className="d-flex align-items-center gap-2 flex-wrap">
              {generatedBoxes.length > 0 && (
                <>
                  {/* Search Filter */}
                  <div className="input-group input-group-sm" style={{ width: '180px' }}>
                    <span className="input-group-text bg-light border-secondary-subtle">
                      <i className="ti ti-search text-muted"></i>
                    </span>
                    <input
                      type="text"
                      className="form-control form-control-sm border-secondary-subtle"
                      placeholder="Search box or range..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>

                  {/* Status Filter */}
                  <select
                    className="form-select form-select-sm border-secondary-subtle"
                    style={{ width: '120px' }}
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="ALL">All Status</option>
                    <option value="PENDING">Pending</option>
                    <option value="PRINTED">Printed</option>
                  </select>

                  {/* Batch Print All */}
                  <button
                    type="button"
                    className={`btn btn-sm ${!printPortConnected
                      ? 'btn-secondary opacity-50'
                      : 'btn-primary'
                      } d-inline-flex align-items-center gap-1.5 fw-semibold shadow-xs`}
                    onClick={handlePrintAll}
                    disabled={pendingCount === 0 || !printPortConnected}
                    title={
                      !printPortConnected
                        ? 'Print Port Disconnected - Please connect Print Port to print'
                        : 'Batch print all pending labels'
                    }
                  >
                    <i className="ti ti-printer"></i>
                    <span>Print All ({pendingCount})</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="table-responsive">
            <table className="table table-hover table-striped align-middle mb-0 text-nowrap" style={{ width: '100%', tableLayout: 'auto' }}>
              <thead className="table-light border-bottom">
                <tr>
                  <th scope="col" style={{ width: '10%' }} className="text-center py-2.5">S.NO</th>
                  <th scope="col" style={{ width: '20%' }} className="text-center py-2.5">METER NO</th>
                  <th scope="col" style={{ width: '20%' }} className="text-center py-2.5">MASTER BOX NO</th>
                  <th scope="col" style={{ width: '20%' }} className="text-center py-2.5">OPERATOR/USER</th>
                  <th scope="col" style={{ width: '20%' }} className="text-center py-2.5">STATUS</th>
                </tr>
              </thead>
              <tbody>
                {filteredBoxes.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-5 text-muted">
                      <i className="ti ti-box-model-2 fs-1 text-secondary opacity-50 d-block mb-2"></i>
                      <div className="fw-semibold text-dark">No Master Boxes Generated</div>
                      <small className="text-secondary">
                        Enter From and To Meter numbers (e.g. ZEN001 to ZEN100) and click Create.
                      </small>
                    </td>
                  </tr>
                ) : (
                  filteredBoxes.map((box, idx) => (
                    <tr key={box.id}>
                      {/* S.NO */}
                      <td className="text-center font-mono text-muted py-2.5">{idx + 1}</td>

                      {/* METER NO */}
                      <td className="text-center py-2.5">
                        <span className="fw-bold text-dark font-mono">
                          {box.meterRange ? box.meterRange.replace(/\s*-\s*/g, ' to ') : `${box.fromCarton} to ${box.toCarton}`}
                        </span>
                      </td>

                      {/* MASTER BOX NO */}
                      <td className="text-center py-2.5">
                        <span className="font-mono fw-bold text-primary">{box.masterBoxNo}</span>
                      </td>

                      {/* OPERATOR/USER */}
                      <td className="text-center py-2.5">
                        <div className="d-flex align-items-center justify-content-center gap-1.5">
                          <i className="ti ti-user text-secondary fs-6"></i>
                          <span className="fw-medium text-dark">{box.operator || operatorDisplay}</span>
                        </div>
                      </td>

                      {/* STATUS */}
                      <td className="text-center py-2.5">
                        {box.status === 'PRINTED' ? (
                          <span className="badge bg-success text-white font-mono shadow-2xs px-2.5 py-1.5">
                            <i className="ti ti-check me-1"></i>PRINTED
                          </span>
                        ) : (
                          <span className="badge bg-warning-subtle text-warning-emphasis border border-warning font-mono px-2.5 py-1.5">
                            <i className="ti ti-clock me-1"></i>PENDING
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. Master Box Shipping Label Modal */}
      <Modal
        isOpen={Boolean(activeLabelModalBox)}
        onClose={() => setActiveLabelModalBox(null)}
        maxWidth="500px"
        title={
          <div className="d-flex align-items-center gap-2">
            <i className="ti ti-printer text-primary fs-5"></i>
            <span className="fw-bold text-dark font-sans" style={{ fontSize: '14px' }}>
              Master Box Shipping Label Preview
            </span>
          </div>
        }
      >
        {activeLabelModalBox && (
          <div>
            {/* 4x6" Physical Label Layout */}
            <div
              className="p-3 bg-white border border-dark rounded-2 text-dark font-sans"
              style={{
                borderWidth: '2.5px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.06)'
              }}
            >
              {/* Header */}
              <div className="text-center border-bottom border-dark pb-2 mb-2.5">
                <div className="fw-black text-uppercase" style={{ fontSize: '17px', letterSpacing: '0.5px' }}>
                  Zenmeter Solutions Pvt Ltd
                </div>
                <div className="small text-secondary fw-bold text-uppercase" style={{ fontSize: '10.5px' }}>
                  Stage 11 &bull; Master Box Outer Shipper Pallet Label
                </div>
              </div>

              {/* Master Box Number */}
              <div className="text-center py-2 px-3 mb-2.5 bg-light rounded border border-secondary-subtle">
                <div className="text-muted fw-bold text-uppercase" style={{ fontSize: '10.5px' }}>
                  Master Box Number
                </div>
                <div className="fs-3 fw-bold font-mono text-dark my-1" style={{ letterSpacing: '1px' }}>
                  {activeLabelModalBox.masterBoxNo}
                </div>
                {/* CSS Barcode Graphic */}
                <div
                  className="bg-dark mx-auto my-1.5"
                  style={{
                    height: '42px',
                    width: '85%',
                    maskImage: 'repeating-linear-gradient(90deg, #000, #000 3px, transparent 3px, transparent 7px)',
                    WebkitMaskImage: 'repeating-linear-gradient(90deg, #000, #000 3px, transparent 3px, transparent 7px)'
                  }}
                ></div>
                <div className="font-mono text-xs text-muted">
                  *{activeLabelModalBox.masterBoxNo}*
                </div>
              </div>

              {/* Range & Total Cartons Inside */}
              <div className="border border-dark rounded p-2.5 mb-2.5">
                <div className="row g-2">
                  <div className="col-6">
                    <span className="text-secondary small d-block" style={{ fontSize: '10.5px' }}>
                      From Meter:
                    </span>
                    <strong className="fs-6 font-mono text-dark d-block">
                      {activeLabelModalBox.fromCarton}
                    </strong>
                  </div>
                  <div className="col-6">
                    <span className="text-secondary small d-block" style={{ fontSize: '10.5px' }}>
                      To Meter:
                    </span>
                    <strong className="fs-6 font-mono text-dark d-block">
                      {activeLabelModalBox.toCarton}
                    </strong>
                  </div>
                  <div className="col-12 mt-2 pt-2 border-top border-secondary-subtle">
                    <span className="text-secondary small d-block" style={{ fontSize: '10.5px' }}>
                      Total Carton Boxes Inside:
                    </span>
                    <span className="fs-5 fw-bold text-success font-mono">
                      {activeLabelModalBox.totalCartons} Units
                    </span>
                  </div>
                </div>
              </div>

              {/* Metadata Footer */}
              <div className="row g-2 small font-mono text-secondary pt-1 border-top border-dark" style={{ fontSize: '10.5px' }}>
                <div className="col-6">
                  <div><strong>Work ID:</strong> {activeWorkForm?.form_id || 'WORK-STG11-003'}</div>
                  <div><strong>Batch:</strong> {activeWorkForm?.batch_no || 'BATCH-2026-02'}</div>
                </div>
                <div className="col-6 text-end">
                  <div><strong>Operator:</strong> {activeLabelModalBox.operator || operatorDisplay}</div>
                  <div><strong>Date:</strong> {new Date().toLocaleDateString()}</div>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="d-flex justify-content-between align-items-center gap-2 mt-3 pt-2 border-top">
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm px-3"
                onClick={() => setActiveLabelModalBox(null)}
              >
                Cancel
              </button>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className="btn btn-outline-primary btn-sm px-3 d-inline-flex align-items-center gap-1.5"
                  onClick={() => handlePrintNative(activeLabelModalBox)}
                >
                  <i className="ti ti-printer"></i>
                  <span>Browser Print</span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm px-3 fw-semibold d-inline-flex align-items-center gap-1.5"
                  onClick={() => handleConfirmPrint(activeLabelModalBox)}
                >
                  <i className="ti ti-check"></i>
                  <span>Mark as Printed</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* 4. Individual Cartons List Modal */}
      <Modal
        isOpen={Boolean(viewingCartonsBox)}
        onClose={() => setViewingCartonsBox(null)}
        maxWidth="500px"
        title={
          <div className="d-flex align-items-center gap-2">
            <i className="ti ti-box text-primary fs-5"></i>
            <span className="fw-bold text-dark font-sans" style={{ fontSize: '14px' }}>
              Carton Numbers in {viewingCartonsBox?.masterBoxNo}
            </span>
          </div>
        }
      >
        {viewingCartonsBox && (
          <div>
            <div className="d-flex align-items-center justify-content-between mb-3 pb-2 border-bottom">
              <div>
                <span className="text-secondary small d-block">Range:</span>
                <strong className="font-mono text-dark">{viewingCartonsBox.meterRange}</strong>
              </div>
              <span className="badge bg-primary text-white font-mono px-2.5 py-1">
                {viewingCartonsBox.totalCartons} Cartons Inside
              </span>
            </div>

            <div className="row row-cols-2 row-cols-sm-3 g-2">
              {viewingCartonsBox.cartonItems.map((carton, cIdx) => (
                <div key={carton} className="col">
                  <div className="p-2 rounded border text-center font-mono small bg-light border-secondary-subtle text-dark">
                    <span className="text-muted text-xs d-block">#{cIdx + 1}</span>
                    <strong>{carton}</strong>
                  </div>
                </div>
              ))}
            </div>

            <div className="text-end mt-4 pt-2 border-top">
              <button
                type="button"
                className="btn btn-secondary btn-sm px-3"
                onClick={() => setViewingCartonsBox(null)}
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* 5. Edit Master Box Details Modal */}
      <Modal
        isOpen={Boolean(editingBox)}
        onClose={() => setEditingBox(null)}
        maxWidth="480px"
        title={
          <div className="d-flex align-items-center gap-2">
            <i className="ti ti-edit text-primary fs-5"></i>
            <span className="fw-bold text-dark font-sans" style={{ fontSize: '14px' }}>
              Edit Master Box Details
            </span>
          </div>
        }
      >
        {editingBox && (
          <div>
            <div className="mb-3">
              <label className="form-label small fw-semibold text-dark mb-1">
                From Meter
              </label>
              <input
                type="text"
                className="form-control font-mono fw-bold border-secondary-subtle"
                value={editFormData.fromCarton}
                onChange={(e) => setEditFormData(prev => ({ ...prev, fromCarton: e.target.value.toUpperCase() }))}
                placeholder="e.g. ZEN100 or EMP"
              />
            </div>

            <div className="mb-3">
              <label className="form-label small fw-semibold text-dark mb-1">
                To Meter
              </label>
              <input
                type="text"
                className="form-control font-mono fw-bold border-secondary-subtle"
                value={editFormData.toCarton}
                onChange={(e) => setEditFormData(prev => ({ ...prev, toCarton: e.target.value.toUpperCase() }))}
                placeholder="e.g. ZEN109 or EMP"
              />
            </div>

            <div className="mb-3">
              <label className="form-label small fw-semibold text-dark mb-1">
                Master Box Number
              </label>
              <input
                type="text"
                className="form-control font-mono fw-bold border-secondary-subtle text-primary"
                value={editFormData.masterBoxNo}
                onChange={(e) => setEditFormData(prev => ({ ...prev, masterBoxNo: e.target.value.toUpperCase() }))}
                placeholder="E.G :BOX-ZEN001"
              />
            </div>

            <div className="mb-3">
              <label className="form-label small fw-semibold text-dark mb-1">
                Total Carton Boxes Inside
              </label>
              <input
                type="number"
                min="1"
                max="5000"
                className="form-control font-mono fw-bold border-secondary-subtle"
                value={editFormData.totalCartons}
                onChange={(e) => setEditFormData(prev => ({ ...prev, totalCartons: e.target.value }))}
              />
            </div>

            <div className="d-flex justify-content-end gap-2 pt-3 border-top">
              <button
                type="button"
                className="btn btn-secondary btn-sm px-3"
                onClick={() => setEditingBox(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm px-3 fw-semibold d-inline-flex align-items-center gap-1.5"
                onClick={handleSaveEditBox}
              >
                <i className="ti ti-check"></i>
                <span>Save Changes</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* 6. Manually Create Custom Master Box Modal */}
      <Modal
        isOpen={showAddBoxModal}
        onClose={() => setShowAddBoxModal(false)}
        maxWidth="480px"
        title={
          <div className="d-flex align-items-center gap-2">
            <i className="ti ti-plus text-primary fs-5"></i>
            <span className="fw-bold text-dark font-sans" style={{ fontSize: '14px' }}>
              Create Custom Master Box
            </span>
          </div>
        }
      >
        <div>
          <div className="mb-3">
            <label className="form-label small fw-semibold text-dark mb-1">
              From Meter <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              className="form-control font-mono fw-bold border-secondary-subtle"
              value={newBoxFormData.fromCarton}
              onChange={(e) => setNewBoxFormData(prev => ({ ...prev, fromCarton: e.target.value.toUpperCase() }))}
              placeholder="e.g. ZEN100 or EMP"
            />
          </div>

          <div className="mb-3">
            <label className="form-label small fw-semibold text-dark mb-1">
              To Meter (optional)
            </label>
            <input
              type="text"
              className="form-control font-mono fw-bold border-secondary-subtle"
              value={newBoxFormData.toCarton}
              onChange={(e) => setNewBoxFormData(prev => ({ ...prev, toCarton: e.target.value.toUpperCase() }))}
              placeholder="Leave blank if single carton box"
            />
          </div>

          <div className="mb-3">
            <label className="form-label small fw-semibold text-dark mb-1">
              Master Box Number (optional, auto-generated if blank)
            </label>
            <input
              type="text"
              className="form-control font-mono fw-bold border-secondary-subtle"
              value={newBoxFormData.masterBoxNo}
              onChange={(e) => setNewBoxFormData(prev => ({ ...prev, masterBoxNo: e.target.value.toUpperCase() }))}
              placeholder="E.G BOX-ZEN001"
            />
          </div>

          <div className="mb-3">
            <label className="form-label small fw-semibold text-dark mb-1">
              Total Carton Boxes Inside
            </label>
            <input
              type="number"
              min="1"
              max="5000"
              className="form-control font-mono fw-bold border-secondary-subtle"
              value={newBoxFormData.totalCartons}
              onChange={(e) => setNewBoxFormData(prev => ({ ...prev, totalCartons: e.target.value }))}
            />
          </div>

          <div className="d-flex justify-content-end gap-2 pt-3 border-top">
            <button
              type="button"
              className="btn btn-secondary btn-sm px-3"
              onClick={() => setShowAddBoxModal(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm px-3 fw-semibold d-inline-flex align-items-center gap-1.5"
              onClick={handleAddCustomBox}
            >
              <i className="ti ti-check"></i>
              <span>Create Master Box</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
