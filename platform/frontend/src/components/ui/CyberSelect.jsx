import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';

export default function CyberSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Select...',
  className = '',
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState({});
  const triggerRef = useRef(null);
  const panelRef = useRef(null);

  // Position the portal panel relative to the trigger button
  function updatePosition() {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const panelHeight = Math.min(260, options.length * 44 + 8);
    const spaceBelow = viewportHeight - rect.bottom;
    const openUpward = spaceBelow < panelHeight + 8 && rect.top > panelHeight;

    setPanelStyle({
      position: 'fixed',
      left: rect.left,
      width: rect.width,
      zIndex: 9999,
      ...(openUpward
        ? { bottom: viewportHeight - rect.top, top: 'auto' }
        : { top: rect.bottom + 2, bottom: 'auto' }),
    });
  }

  function handleOpen() {
    if (disabled) return;
    updatePosition();
    setOpen((o) => !o);
  }

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    function handler(e) {
      if (
        triggerRef.current && !triggerRef.current.contains(e.target) &&
        panelRef.current && !panelRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  // Close on Escape, reposition on scroll/resize
  useEffect(() => {
    if (!open) return;
    function onKey(e) { if (e.key === 'Escape') setOpen(false); }
    function onScroll() { updatePosition(); }
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  const selected = options.find((o) => o.value === value);
  const displayLabel = selected?.label ?? placeholder;
  const isEmpty = !value;

  const panel = open ? (
    <div
      ref={panelRef}
      style={{
        ...panelStyle,
        background: 'rgba(10,7,20,0.99)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: '1px solid #9b7dff',
        boxShadow: '0 8px 32px rgba(111,53,255,0.3), 0 0 0 1px rgba(155,125,255,0.1)',
        maxHeight: '260px',
        overflowY: 'auto',
      }}
      role="listbox"
    >
      {options.map((opt) => {
        const isSelected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            disabled={opt.disabled}
            onClick={() => {
              if (!opt.disabled) {
                onChange(opt.value);
                setOpen(false);
              }
            }}
            className={`
              w-full text-left px-3 py-3 font-mono text-sm border-b border-[#2e2350]
              last:border-b-0 transition-colors duration-100
              ${isSelected
                ? 'bg-[rgba(111,53,255,0.2)] text-[#9b7dff]'
                : opt.disabled
                ? 'text-[#c6b8e8] opacity-40 cursor-not-allowed'
                : 'text-[#f4f0ff] hover:bg-[rgba(111,53,255,0.12)] hover:text-[#9b7dff]'
              }
            `}
            role="option"
            aria-selected={isSelected}
            style={{ fontSize: '14px' }}
          >
            <span className="flex items-center gap-2">
              {isSelected && (
                <span className="text-[#6f35ff] shrink-0" style={{ fontSize: '0.6rem' }}>▶</span>
              )}
              {opt.label}
            </span>
          </button>
        );
      })}
    </div>
  ) : null;

  return (
    <div ref={triggerRef} className={`relative ${className}`}>
      {/* Trigger */}
      <button
        type="button"
        disabled={disabled}
        onClick={handleOpen}
        className={`
          w-full flex items-center justify-between gap-2
          bg-bg border px-3 py-2.5 text-left font-mono text-sm
          transition-colors duration-150 focus:outline-none
          ${open ? 'border-purple-2' : 'border-border-accent hover:border-purple-2'}
          ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
        `}
        aria-haspopup="listbox"
        aria-expanded={open}
        style={{ fontSize: '14px' }}
      >
        <span className={isEmpty ? 'text-muted' : 'text-text'}>
          {displayLabel}
        </span>
        <span
          className={`text-purple-2 transition-transform duration-200 shrink-0 ${open ? 'rotate-180' : ''}`}
          style={{ fontSize: '0.7rem' }}
        >
          ▼
        </span>
      </button>

      {/* Portal panel — renders outside any overflow:hidden parent */}
      {typeof document !== 'undefined' && createPortal(panel, document.body)}
    </div>
  );
}
