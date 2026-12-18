import React, { useState, useEffect } from 'react';
import { Modal } from '../../CommonComponents';

const REASON_TYPES = [
  'Printing Defect',
  'Label / QR Mismatch',
  'Hardware / Telemetry Failure',
  'IMEI / Serial Duplicate',
  'Cosmetic Damage',
  'Calibration Out of Range',
  'Other'
];

export default function QcVerdictModal({
  isOpen,
  onClose,
  title = 'QC Verdict (Hold / Reject)',
  subtitle = '',
  initialStatus = 'HOLD',
  initialReason = '',
  allowHold = true,
  allowReject = true,
  submitting = false,
  onSubmit
}) {
  const defaultStatus = allowHold ? 'HOLD' : allowReject ? 'REJECTED' : 'PASS';
  const [status, setStatus] = useState(initialStatus || defaultStatus);
  const [reasonType, setReasonType] = useState(REASON_TYPES[0]);
  const [remarks, setRemarks] = useState('');

  useEffect(() => {
    if (isOpen) {
      const upper = String(initialStatus || '').toUpperCase();
      let st = upper;
      if (st === 'HOLD' && !allowHold) st = allowReject ? 'REJECTED' : 'PASS';
      else if (st === 'REJECTED' && !allowReject) st = allowHold ? 'HOLD' : 'PASS';
      else if (!['HOLD', 'REJECTED', 'PASS'].includes(st)) st = defaultStatus;
      setStatus(st);
      setReasonType(REASON_TYPES[0]);
      setRemarks(initialReason || '');
    }
  }, [isOpen, initialStatus, initialReason, allowHold, allowReject, defaultStatus]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const combinedReason = status === 'PASS'
      ? (remarks.trim() || 'Cleared by QC')
      : (remarks.trim() ? `${reasonType}: ${remarks.trim()}` : reasonType);
    onSubmit?.({ status, reason: combinedReason });
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="md">
      <form onSubmit={handleSubmit}>
        {subtitle && (
          <div className="alert alert-light border small py-2 px-3 mb-3 text-dark fw-semibold">
            {subtitle}
          </div>
        )}

        <div className="mb-3">
          <label className="form-label fw-semibold text-dark small">QC Status *</label>
          <div className="d-flex gap-2">
            {[
              ...(allowHold ? [{ value: 'HOLD', label: 'Hold', icon: 'ti-clock-pause', cls: 'btn-outline-warning', activeCls: 'btn-warning text-dark' }] : []),
              ...(allowReject ? [{ value: 'REJECTED', label: 'Reject', icon: 'ti-circle-x', cls: 'btn-outline-danger', activeCls: 'btn-danger text-white' }] : []),
              { value: 'PASS', label: 'Pass / Release', icon: 'ti-circle-check', cls: 'btn-outline-success', activeCls: 'btn-success text-white' }
            ].map(opt => (
              <button
                key={opt.value}
                type="button"
                className={`btn flex-fill fw-semibold d-flex align-items-center justify-content-center gap-1 ${
                  status === opt.value ? opt.activeCls : opt.cls
                }`}
                onClick={() => setStatus(opt.value)}
              >
                <i className={`ti ${opt.icon}`}></i>
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        {status !== 'PASS' && (
          <div className="mb-3">
            <label className="form-label fw-semibold text-dark small">Reason Type *</label>
            <select
              className="form-select"
              value={reasonType}
              onChange={(e) => setReasonType(e.target.value)}
            >
              {REASON_TYPES.map(rt => (
                <option key={rt} value={rt}>{rt}</option>
              ))}
            </select>
          </div>
        )}

        <div className="mb-3">
          <label className="form-label fw-semibold text-dark small">
            {status === 'PASS' ? 'Remarks (Optional)' : 'Reason Details *'}
          </label>
          <textarea
            className="form-control"
            rows={3}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder={status === 'PASS' ? 'Optional QC release note...' : 'Enter reason for Hold / Reject...'}
            required={status !== 'PASS'}
          />
        </div>

        <div className="d-flex justify-content-end gap-2 pt-2 border-top">
          <button type="button" className="btn btn-light fw-semibold" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button
            type="submit"
            className={`btn fw-semibold ${
              status === 'REJECTED' ? 'btn-danger' : status === 'HOLD' ? 'btn-warning text-dark' : 'btn-success'
            }`}
            disabled={submitting}
          >
            {submitting ? 'Saving...' : `Save ${status}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
