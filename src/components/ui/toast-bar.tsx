// SPDX-License-Identifier: MPL-2.0
import { ArrowCounterClockwise, CheckCircle, WarningCircle, X } from '@phosphor-icons/react';
import type { UndoRecord } from '@/types';
import { Button } from './button';

interface ToastBarProps {
  message: string;
  isError?: boolean;
  undo: UndoRecord | null;
  working: boolean;
  onUndo: () => void;
  onDismiss: () => void;
}

export function ToastBar({ message, isError = false, undo, working, onUndo, onDismiss }: ToastBarProps) {
  if (!message && !undo) return null;
  const text = message || (undo ? '已写入「' + undo.item.name + '」的 AI 备注' : '');

  return (
    <div className="toast-dock">
      <div className="toast" data-error={isError}>
        {isError ? <WarningCircle weight="fill" size={18} /> : <CheckCircle weight="fill" size={18} />}
        <span role={isError ? 'alert' : 'status'} title={text}>{text}</span>
        {undo && (
          <Button size="xs" variant="ai" onClick={onUndo} disabled={working}
            title={'撤销「' + undo.item.name + '」的 AI 备注'}>
            <ArrowCounterClockwise size={14} /> 撤销 AI 备注
          </Button>
        )}
        <Button size="xs" variant="icon" aria-label="关闭提示" onClick={onDismiss}><X size={15} /></Button>
      </div>
    </div>
  );
}
