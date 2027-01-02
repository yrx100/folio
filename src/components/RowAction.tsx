// SPDX-License-Identifier: MPL-2.0
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface RowActionProps {
  kind: 'edit' | 'ai';
  label: string;
  hint: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

export function RowAction({ kind, label, hint, disabled = false, onClick, children }: RowActionProps) {
  const [anchor, setAnchor] = useState<{ right: number; top: number } | null>(null);

  function show(button: HTMLButtonElement) {
    const rect = button.getBoundingClientRect();
    setAnchor({
      right: Math.max(12, window.innerWidth - rect.right),
      top: Math.max(40, rect.top - 8),
    });
  }

  useEffect(() => {
    if (!anchor) return;
    const hide = () => setAnchor(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
      window.removeEventListener('keydown', onKey);
    };
  }, [anchor]);

  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      className={'row-action ' + kind}
      onPointerEnter={(e) => show(e.currentTarget)}
      onPointerLeave={() => setAnchor(null)}
      onFocus={(e) => {
        if (e.currentTarget.matches(':focus-visible')) show(e.currentTarget);
      }}
      onBlur={() => setAnchor(null)}
      onClick={(e) => {
        e.stopPropagation();
        setAnchor(null);
        onClick();
      }}
    >
      {children}
      {anchor && !disabled && createPortal(
        <span role="tooltip" className="row-hint" style={anchor}>{hint}</span>,
        document.body
      )}
    </button>
  );
}
