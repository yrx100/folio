import React, { useLayoutEffect, useRef } from 'react';
import { Eraser, Sparkle, X } from '@phosphor-icons/react';
import { EntryItem } from '@/types';
import { Button } from './ui/button';

export interface Selection {
  checked: Set<string>;
  toggle: (item: EntryItem) => void;
}

export function ItemCheckbox({ item, selection, disabled }: {
  item: EntryItem; selection: Selection; disabled: boolean;
}) {
  return (
    <label
      className="grid h-7 w-7 flex-none cursor-pointer place-items-center rounded-[6px] hover:bg-hover"
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <input type="checkbox" aria-label={'选择 ' + item.name} disabled={disabled}
        checked={!disabled && selection.checked.has(item.path)}
        onChange={() => selection.toggle(item)}
        className="h-[15px] w-[15px] cursor-pointer disabled:cursor-default disabled:opacity-40" />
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
    <div className="mx-[clamp(18px,2.6vw,28px)] flex min-h-8 flex-none items-center border-b border-border-subtle pl-1 pr-4 text-[12px] text-ink-muted">
      <label className="mr-1.5 grid h-7 w-7 flex-none cursor-pointer place-items-center rounded-[6px] hover:bg-hover"
        title={reading ? '正在读取备注，请稍后再全选' : '全选当前可编辑的项目'}>
        <input ref={checkbox} type="checkbox" aria-label="全选当前可编辑的项目"
          disabled={reading || !total} checked={!reading && total > 0 && count === total} onChange={onToggleAll}
          className="h-[15px] w-[15px] cursor-pointer disabled:cursor-default" />
      </label>
      {count ? (
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1 py-1">
          <strong className="mr-auto whitespace-nowrap font-medium text-ink" aria-live="polite">已选 {count} 项</strong>
          <Button variant="primary" size="xs" disabled={disabled} onClick={() => onStart('ai')}>
            <Sparkle size={13} />批量 AI 生成
          </Button>
          <Button size="xs" disabled={disabled || !noted} onClick={() => onStart('clear')}>
            <Eraser size={13} />批量清空
          </Button>
          <Button size="xs" variant="icon" aria-label="取消选择" title="取消选择" onClick={onCancel}><X size={14} /></Button>
        </div>
      ) : list ? (
        <div className="grid flex-1 grid-cols-[minmax(138px,39%)_minmax(0,1fr)] font-medium">
          <span>名称</span><span>{reading ? '备注读取中…' : '备注'}</span>
        </div>
      ) : (
        <button type="button" disabled={reading || !total} onClick={onToggleAll}>{reading ? '备注读取中…' : '全选'}</button>
      )}
    </div>
  );
}
