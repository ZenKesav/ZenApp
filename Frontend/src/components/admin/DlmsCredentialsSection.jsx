import React, { useState } from 'react';

const DLMS_FIELDS = [
  {
    key: 'dlms_password',
    metaKey: 'has_password',
    label: 'DLMS Password',
    placeholder: 'Enter password',
    colClass: 'col-12 col-md-6'
  },
  {
    key: 'dlms_system_title',
    metaKey: 'has_system_title',
    label: 'System Title (Hex / 8-char ASCII)',
    placeholder: '16 hex chars or 8 ASCII chars',
    colClass: 'col-12 col-md-6'
  },
  {
    key: 'dlms_block_cipher_key',
    metaKey: 'has_block_cipher_key',
    label: 'Block Cipher Key (Hex / 16-char ASCII)',
    placeholder: '32 hex chars or 16 ASCII chars',
    colClass: 'col-12'
  },
  {
    key: 'dlms_auth_key',
    metaKey: 'has_auth_key',
    label: 'Auth Key (Hex / 16-char ASCII)',
    placeholder: '32 hex chars or 16 ASCII chars',
    colClass: 'col-12'
  }
];

export default function DlmsCredentialsSection({
  mode = 'create',
  values = {},
  onChange,
  meta = {},
  onFetchSecrets
}) {
  const [heldField, setHeldField] = useState(null);
  const [revealedSecrets, setRevealedSecrets] = useState(null);
  const [loadingField, setLoadingField] = useState(null);

  const handleHoldStart = async (fieldKey, hasSavedValue) => {
    setHeldField(fieldKey);
    if ((mode === 'view' || (mode === 'edit' && !values[fieldKey])) && hasSavedValue && onFetchSecrets) {
      setLoadingField(fieldKey);
      try {
        const secrets = await onFetchSecrets();
        if (secrets) {
          setRevealedSecrets(secrets);
        }
      } catch (e) {
        // Ignore; keep masked
      } finally {
        setLoadingField(null);
      }
    }
  };

  const handleHoldEnd = () => {
    setHeldField(null);
    setRevealedSecrets(null);
  };

  if (mode === 'view') {
    return (
      <div className="mb-3 pb-3 border-bottom">
        <div className="d-flex align-items-center justify-content-between mb-2">
          <span className="fw-semibold text-dark small d-inline-flex align-items-center gap-1">
            <i className="ti ti-lock text-primary"></i>
            <span>DLMS Security Credentials</span>
          </span>
        </div>
        <div className="row g-2">
          {DLMS_FIELDS.map(({ key, metaKey, label, colClass }) => {
            const hasSaved = Boolean(meta?.[metaKey]);
            const isHeld = heldField === key;
            const isLoading = loadingField === key;
            const plainVal = revealedSecrets?.[key];
            const displayValue = !hasSaved
              ? ''
              : isHeld && isLoading
                ? 'Decrypting...'
                : isHeld && plainVal
                  ? plainVal
                  : '••••••••';

            return (
              <div className={colClass} key={key}>
                <label className="form-label fw-semibold text-dark small mb-1">{label}</label>
                <div className="input-group input-group-sm">
                  <input
                    type={isHeld ? 'text' : 'password'}
                    readOnly
                    className="form-control form-control-sm font-mono bg-light"
                    value={displayValue}
                    placeholder={!hasSaved ? 'Using .env default' : ''}
                  />
                  {hasSaved && (
                    <button
                      type="button"
                      className={`btn ${isHeld ? 'btn-primary' : 'btn-outline-secondary'}`}
                      title="Press and hold to view"
                      onMouseDown={() => handleHoldStart(key, hasSaved)}
                      onMouseUp={handleHoldEnd}
                      onMouseLeave={handleHoldEnd}
                      onTouchStart={(e) => { e.preventDefault(); handleHoldStart(key, hasSaved); }}
                      onTouchEnd={handleHoldEnd}
                      onTouchCancel={handleHoldEnd}
                      onBlur={handleHoldEnd}
                    >
                      <i className={`ti ${isHeld ? 'ti-eye' : 'ti-eye-off'}`}></i>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2 pt-2 border-top">
      <div className="d-flex align-items-center justify-content-between mb-2">
        <span className="fw-semibold text-dark small d-inline-flex align-items-center gap-1">
          <i className="ti ti-lock text-primary"></i>
          <span>DLMS Security Credentials</span>
        </span>
      </div>

      <div className="row g-2">
        {DLMS_FIELDS.map(({ key, metaKey, label, placeholder, colClass }) => {
          const hasSaved = mode === 'edit' && Boolean(meta?.[metaKey]);
          const isHeld = heldField === key;
          const currentVal = values?.[key] ?? '';
          const displayVal = isHeld && !currentVal && hasSaved && revealedSecrets?.[key]
            ? revealedSecrets[key]
            : currentVal;

          return (
            <div className={colClass} key={key}>
              <label className="form-label fw-semibold text-dark small mb-1">{label}</label>
              <div className="input-group input-group-sm">
                <input
                  type={isHeld ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="form-control form-control-sm font-mono"
                  value={displayVal}
                  onChange={(e) => onChange && onChange(key, e.target.value)}
                  placeholder={hasSaved ? 'Saved (AES-128) — hold eye or type new' : placeholder}
                />
                <button
                  type="button"
                  className={`btn ${isHeld ? 'btn-primary' : 'btn-outline-secondary'}`}
                  title="Press and hold to view"
                  onMouseDown={() => handleHoldStart(key, hasSaved || Boolean(currentVal))}
                  onMouseUp={handleHoldEnd}
                  onMouseLeave={handleHoldEnd}
                  onTouchStart={(e) => { e.preventDefault(); handleHoldStart(key, hasSaved || Boolean(currentVal)); }}
                  onTouchEnd={handleHoldEnd}
                  onTouchCancel={handleHoldEnd}
                  onBlur={handleHoldEnd}
                >
                  <i className={`ti ${isHeld ? 'ti-eye' : 'ti-eye-off'}`}></i>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
