// SPDX-License-Identifier: MPL-2.0
import { useLayoutEffect, useRef } from 'react';
import { Eraser, Sparkle, X } from '@phosphor-icons/react';
import type { EntryItem } from '@/types';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';

export interface Selection {
  checked: Set<string>;
  toggle: (item: EntryItem) => void;
}

export function ItemCheckbox({ item, selection, disabled }: {
  item: EntryItem; selection: Selection; disabled: boolean;
}) {
  return (
    <label className="entry-checkbox" onClick={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()}>
      <input type="checkbox" aria-label={'选择 ' + item.name} disabled={disabled}
        checked={!disabled && selection.checked.has(item.path)} onChange={() => selection.toggle(item)} />
    </label>
  );
}

export function BatchSelection({ count, total, noted, list, disabled, reading, onToggleAll, onCancel, onStart }: {
  count: number; total: number; noted: number; list: boolean; disabled: boolean; reading: boolean;
  onToggleAll: () => void; onCancel: () => void; onStart: (mode: 'ai' | 'clear') => void;
}) {
  const checkbox = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (checkbox.current) checkbox.current.indeterminate = count > 0 && count < total;
  }, [count, total]);
  return (
    <div className={cn('batch-selection', count > 0 && 'has-checked', !list && 'card-selection')}>
      <label className="entry-checkbox" title={reading ? '读取完成后可以全选' : '全选当前可编辑的项目 (Ctrl+A)'}>
        <input ref={checkbox} type="checkbox" aria-label="全选当前可编辑的项目"
          disabled={reading || !total} checked={!reading && total > 0 && count === total} onChange={onToggleAll} />
      </label>
      {count ? (
        <div className="batch-toolbar">
          <strong aria-live="polite">已选 {count} 项</strong>
          <Button variant="primary" size="xs" disabled={disabled} onClick={() => onStart('ai')}>
            <Sparkle size={14} weight="fill" />批量 AI 生成
          </Button>
          <Button size="xs" disabled={disabled || !noted} onClick={() => onStart('clear')}>
            <Eraser size={14} />批量清空
          </Button>
          <Button size="xs" variant="icon" aria-label="取消选择" title="取消选择 (Esc)" onClick={onCancel}><X size={15} /></Button>
        </div>
      ) : list ? (
        <div className="entry-columns">
          <span>名称</span>
          <span>{reading ? '备注读取中…' : '备注'}</span>
          <span className="column-date">修改日期</span>
          <span className="column-actions" aria-hidden="true" />
        </div>
      ) : (
        <button type="button" disabled={reading || !total} onClick={onToggleAll}>{reading ? '备注读取中…' : '全选'}</button>
      )}
    </div>
  );
}
