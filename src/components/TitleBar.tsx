// SPDX-License-Identifier: MPL-2.0
import React, { useEffect, useState } from 'react';
import { CopySimple, Minus, Square, X } from '@phosphor-icons/react';
import { onHostEvent, rpc } from '@/bridge';
import { cn } from '@/lib/utils';
import { BrandMark } from './BrandMark';

interface TitleBarProps {
  children?: React.ReactNode;
  rightSlot?: React.ReactNode;
  quick?: boolean;
  onClose?: () => void;
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className={cn('wordmark', compact && 'compact')}>
      <BrandMark size={compact ? 25 : 31} />
      <span>Folio</span>
    </span>
  );
}

export function TitleBar({ children, rightSlot, quick = false, onClose }: TitleBarProps) {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const off = onHostEvent((data) => {
      if (data.event === 'windowState') setMaximized(Boolean(data.maximized));
    });
    rpc<boolean>('window').then(setMaximized).catch(() => {});
    return off;
  }, []);

  const resizeLabel = maximized ? '还原窗口' : '最大化窗口';
  return (
    <header className={cn('app-drag titlebar', quick && 'quick-titlebar')}>
      <div className="titlebar-leading">{children}</div>
      <div className="titlebar-drag" aria-hidden="true" />
      {rightSlot && <div className="app-no-drag titlebar-tools">{rightSlot}</div>}
      <div className="app-no-drag window-controls">
        <button type="button" title="最小化窗口" aria-label="最小化窗口"
          onClick={() => rpc('window', { value: 'minimize' }).catch(() => {})}>
          <Minus size={14} />
        </button>
        {!quick && (
          <button type="button" title={resizeLabel} aria-label={resizeLabel}
            onClick={() => rpc('window', { value: 'maximize' }).catch(() => {})}>
            {maximized ? <CopySimple size={14} /> : <Square size={12} />}
          </button>
        )}
        <button type="button" title="关闭窗口" aria-label="关闭窗口" onClick={onClose ?? (() => rpc('close').catch(() => {}))}>
          <X size={15} />
        </button>
      </div>
    </header>
  );
}
