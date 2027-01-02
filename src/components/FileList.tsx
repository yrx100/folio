// SPDX-License-Identifier: MPL-2.0
import { useLayoutEffect, useMemo, useState } from 'react';
import { Check, X } from '@phosphor-icons/react';
import type { DensityMode, EntryItem } from '@/types';
import { formatTimestamp } from '@/utils/paths';
import { cn } from '@/lib/utils';
import { FileGlyph } from './FileGlyph';
import { EntryActions, EntryNote, type EntryViewProps } from './EntryActions';
import { Button } from './ui/button';
import { ItemCheckbox } from './BatchSelection';

interface FileListProps extends EntryViewProps {
  inlineItem: EntryItem | null;
  inlineDraft: string;
  density: DensityMode;
  inspectorOpen: boolean;
  onStartInline: (item: EntryItem) => void;
  onInlineChange: (value: string) => void;
  onInlineSave: () => void;
  onInlineCancel: () => void;
}

export function FileList({
  selection, items, notes, selectedPath, inlineItem, inlineDraft, working, density, inspectorOpen,
  scrollRef, onSelect, onOpenDir, onEditInspector, onStartInline, onInlineChange,
  onInlineSave, onInlineCancel, onStartAi,
}: FileListProps) {
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(520);
  const rowHeight = density === 'compact' ? 40 : 54;
  const selectedIndex = useMemo(() => selectedPath ? items.findIndex(item => item.path === selectedPath) : -1,
    [items, selectedPath]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const resize = () => setViewportHeight(el.clientHeight);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [scrollRef]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || selectedIndex < 0) return;
    const top = selectedIndex * rowHeight;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + rowHeight > el.scrollTop + el.clientHeight) el.scrollTop = top + rowHeight - el.clientHeight;
    setScrollTop(el.scrollTop);
  }, [selectedPath, selectedIndex, rowHeight, scrollRef]);

  const start = Math.max(0, Math.min(Math.floor(scrollTop / rowHeight) - 6, items.length - 1));
  const end = Math.min(items.length, start + Math.ceil(viewportHeight / rowHeight) + 14);
  const visible = items.slice(start, end).map((item, i) => ({ item, index: start + i }));

  // Keep the active input mounted when a wheel scroll takes it outside the virtual window.
  if (inlineItem) {
    const index = items.findIndex(item => item.path === inlineItem.path);
    if (index >= 0 && (index < start || index >= end)) visible.push({ item: inlineItem, index });
  }

  return (
    <div ref={scrollRef} className="file-list" onScroll={e => setScrollTop(e.currentTarget.scrollTop)}>
      <div style={{ height: items.length * rowHeight }} className="relative">
        {visible.map(({ item, index }) => {
          const note = notes[item.path];
          const editing = inlineItem?.path === item.path;
          const unavailable = item.link || note == null;
          const open = () => item.dir ? onOpenDir(item.path) : onEditInspector(item);
          return (
            <div key={item.path} data-selected={selectedPath === item.path} data-checked={selection.checked.has(item.path)}
              className={cn('file-row', item.link && 'linked', editing && 'editing')}
              style={{ top: index * rowHeight, height: rowHeight }}
              onClick={() => { if (!editing) onSelect(item); }}
              onDoubleClick={() => { if (!editing && !item.link) open(); }}>
              <ItemCheckbox item={item} selection={selection} disabled={unavailable} />
              <div className="entry-columns">
                <button type="button" className="entry-name" title={item.name + (item.dir ? ' · 双击进入目录' : ' · 双击编辑备注')}
                  disabled={item.link}
                  onKeyDown={e => {
                    if (e.key !== 'Enter') return;
                    e.preventDefault();
                    open();
                  }}>
                  <FileGlyph item={item} size={21} />
                  <span className="truncate">{item.name}</span>
                </button>
                {editing ? (
                  <form className="inline-note" onClick={e => e.stopPropagation()}
                    onSubmit={e => { e.preventDefault(); onInlineSave(); }}>
                    <input aria-label={'编辑 ' + item.name + ' 的备注'} autoFocus value={inlineDraft}
                      disabled={working} maxLength={item.dir ? 200 : 2000} placeholder="输入备注，回车保存…"
                      onChange={e => onInlineChange(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          e.stopPropagation();
                          onInlineCancel();
                        }
                      }} />
                    <Button type="submit" variant="icon" size="xs" disabled={working} title="保存 (Enter)" aria-label="保存行内备注">
                      <Check size={15} weight="bold" />
                    </Button>
                    <Button variant="icon" size="xs" onClick={onInlineCancel} title="取消 (Esc)" aria-label="取消行内编辑">
                      <X size={15} />
                    </Button>
                  </form>
                ) : (
                  <>
                    <EntryNote item={item} note={note} working={working}
                      onClick={() => inspectorOpen ? onEditInspector(item) : onStartInline(item)} />
                    <span className="column-date" title={formatTimestamp(item.modified)}>
                      {item.modified ? formatTimestamp(item.modified).slice(0, 10) : ''}
                    </span>
                    <EntryActions item={item} disabled={unavailable || working} onEditInspector={onEditInspector} onStartAi={onStartAi} />
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
