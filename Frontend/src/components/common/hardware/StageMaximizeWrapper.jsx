import React, { useState, useEffect, useCallback } from 'react';

export function useStageMaximize(stageNumber) {
  const storageKey = `zenmeter_stage${String(stageNumber).padStart(2, '0')}_is_maximized`;

  const [isMaximized, setIsMaximized] = useState(() => {
    try {
      return localStorage.getItem(storageKey) === 'true';
    } catch (_) {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, String(isMaximized));
    } catch (_) {}
  }, [storageKey, isMaximized]);

  useEffect(() => {
    if (!isMaximized) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsMaximized(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMaximized]);

  const toggleMaximize = useCallback(() => {
    setIsMaximized(prev => !prev);
  }, []);

  return { isMaximized, setIsMaximized, toggleMaximize };
}

export function MaximizeToggleButton({ isMaximized, onToggle, className = '' }) {
  return (
    <button
      type="button"
      className={`btn btn-sm btn-outline-secondary fw-semibold text-nowrap d-inline-flex align-items-center gap-1 flex-shrink-0 ${className}`}
      style={{ padding: '2px 8px', fontSize: '11px', height: '24px' }}
      onClick={onToggle}
      title={isMaximized ? 'Exit Fullscreen (Esc)' : 'Maximize'}
    >
      <i className={`ti ${isMaximized ? 'ti-arrows-minimize' : 'ti-arrows-maximize'}`} style={{ fontSize: '12px' }}></i>
      <span>{isMaximized ? 'Minimize' : 'Maximize'}</span>
    </button>
  );
}

export function StageMaximizeContainer({
  isMaximized,
  onToggleMaximize,
  className = 'container-fluid px-0 pb-4',
  children
}) {
  return (
    <div
      className={isMaximized ? 'p-3' : className}
      style={
        isMaximized
          ? {
              position: 'fixed',
              inset: 0,
              zIndex: 1045,
              overflowY: 'auto',
              backgroundColor: '#f8fafc'
            }
          : undefined
      }
    >
      {onToggleMaximize && (
        <div className="d-flex justify-content-end mb-2">
          <MaximizeToggleButton isMaximized={isMaximized} onToggle={onToggleMaximize} />
        </div>
      )}
      {children}
    </div>
  );
}
