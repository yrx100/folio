// SPDX-License-Identifier: MPL-2.0
import { useEffect, useRef, useState } from 'react';
import {
  ArrowsDownUp, CaretDown, Check, ListBullets, SquaresFour,
} from '@phosphor-icons/react';
import { FilterMode, SortMode, ViewMode } from '@/types';
import { Button } from './ui/button';
import { SegmentedControl } from './ui/segmented-control';

interface WorkspaceToolbarProps {
  filter: FilterMode;
  sort: SortMode;
  view: ViewMode;
  counts: { all: number; noted: number; pending: number };
  onFilterChange: (next: FilterMode) => void;
  onSortChange: (next: SortMode) => void;
  onViewChange: (next: ViewMode) => void;
}

const sortLabels: Record<SortMode, string> = {
  default: '默认排序', name: '按名称', modified: '最近修改', pending: '待补充优先',
};

function SortMenu({ sort, onChange }: { sort: SortMode; onChange: (next: SortMode) => void }) {
  const [open, setOpen] = useState(false);
  const element = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: Event) => {
      if (!element.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    element.current?.querySelector<HTMLButtonElement>('[aria-checked=true]')?.focus();
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, [open]);
  function close() {
    setOpen(false);
    button.current?.focus();
  }
  return (
    <div ref={element} className="sort-selector" onKeyDown={event => {
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        close();
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      if (!open) return setOpen(true);
      const items = Array.from(element.current!.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'));
      const index = items.indexOf(event.target as HTMLButtonElement);
      items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    }}>
      <Button ref={button} variant="ghost" size="sm" aria-haspopup="menu" aria-expanded={open}
        aria-label={'排序方式，' + sortLabels[sort]} title={sortLabels[sort]} onClick={() => setOpen(!open)}>
        <ArrowsDownUp size={16} /><span>{sortLabels[sort]}</span><CaretDown size={11} />
      </Button>
      {open && (
        <div role="menu" aria-label="排序方式">
          {(Object.keys(sortLabels) as SortMode[]).map(id => (
            <button type="button" key={id} role="menuitemradio" aria-checked={id === sort}
              onClick={() => { onChange(id); close(); }}>
              {sortLabels[id]} {id === sort && <Check weight="bold" size={15} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function WorkspaceToolbar({
  filter, sort, view, counts, onFilterChange, onSortChange, onViewChange,
}: WorkspaceToolbarProps) {
  return (
    <div className="workspace-toolbar" data-tour="filters">
      <SegmentedControl<FilterMode> layoutId="workspace-filter" ariaLabel="按备注状态筛选"
        value={filter} onChange={onFilterChange} options={[
          { id: 'all', label: '全部', count: counts.all },
          { id: 'noted', label: '已备注', count: counts.noted },
          { id: 'pending', label: '待补充', count: counts.pending },
        ]} />
      <div className="view-controls">
        <SortMenu sort={sort} onChange={onSortChange} />
        <SegmentedControl<ViewMode> layoutId="workspace-view" ariaLabel="视图切换" iconOnly
          value={view} onChange={onViewChange} options={[
            { id: 'list', icon: <ListBullets size={17} weight="bold" />, label: '列表视图' },
            { id: 'cards', icon: <SquaresFour size={18} weight="bold" />, label: '卡片视图' },
          ]} />
      </div>
    </div>
  );
}
