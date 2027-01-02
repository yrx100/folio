// SPDX-License-Identifier: MPL-2.0
import { NotePencil, Plus, Sparkle } from '@phosphor-icons/react';
import type { EntryItem, NotesMap } from '@/types';
import type { Selection } from './BatchSelection';
import { RowAction } from './RowAction';
import { cn } from '@/lib/utils';

export interface EntryViewProps {
  selection: Selection;
  items: EntryItem[];
  notes: NotesMap;
  selectedPath: string | null;
  working: boolean;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onSelect: (item: EntryItem) => void;
  onOpenDir: (path: string) => void;
  onEditInspector: (item: EntryItem) => void;
  onStartAi: (item: EntryItem) => void;
}

export function EntryActions({ item, disabled, onEditInspector, onStartAi }: {
  item: EntryItem; disabled: boolean;
} & Pick<EntryViewProps, 'onEditInspector' | 'onStartAi'>) {
  return (
    <div role="group" aria-label={item.name + ' 的备注操作'} className="entry-actions"
      onClick={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>
      <RowAction kind="edit" hint="在详情栏编辑备注" label={'编辑 ' + item.name + ' 的备注'}
        disabled={disabled} onClick={() => onEditInspector(item)}><NotePencil size={16} /></RowAction>
      <RowAction kind="ai" hint="AI 拟稿，确认后保存" label={'为 ' + item.name + ' AI 生成备注'}
        disabled={disabled} onClick={() => onStartAi(item)}><Sparkle size={16} weight="duotone" /></RowAction>
    </div>
  );
}

export function EntryNote({ item, note, onClick, working }: {
  item: EntryItem; note?: string | null; onClick: () => void; working: boolean;
}) {
  const text = item.link ? '链接不可编辑' : note === null ? '无法读取备注' : note === undefined ? '正在读取备注…' : note;
  return (
    <button type="button" className={cn('entry-note', !note && 'no-note')}
      title={text || '点击添加备注'} disabled={working || item.link || note == null}
      onClick={e => { e.stopPropagation(); onClick(); }}
      onDoubleClick={e => e.stopPropagation()}>
      {text ? <span>{text}</span> : <><Plus size={13} weight="bold" /> 添加备注</>}
    </button>
  );
}
