// SPDX-License-Identifier: MPL-2.0
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { classifyEntry, formatBytes } from '@/utils/paths';
import { FileGlyph } from './FileGlyph';
import { ItemCheckbox } from './BatchSelection';
import { EntryActions, EntryNote, type EntryViewProps } from './EntryActions';
import folder from '@/assets/folio.webp';

const windowThreshold = 96;
type CardRange = { start: number; end: number; top: number; height: number };

function CardSection({
  dir, items, selection, notes, selectedPath, working,
  onSelect, onOpenDir, onEditInspector, onStartAi,
}: EntryViewProps & { dir: boolean }) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<CardRange | null>(null);
  const count = items.length;
  const virtual = count > windowThreshold;
  const selectedIndex = useMemo(() => selectedPath ? items.findIndex(item => item.path === selectedPath) : -1,
    [items, selectedPath]);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    const host = grid?.closest<HTMLElement>('.file-cards');
    if (!grid || !host || !virtual) return;

    // Use the rendered CSS grid as the source of truth for column count.
    // Both groups share the same scroller but have different card heights.
    let columns = 1;
    let gap = 0;
    let step = 1;
    const updateWindow = () => {
      const top = host.scrollTop - grid.offsetTop;
      const rows = Math.ceil(count / columns);
      const first = Math.max(0, Math.min(rows, Math.floor(top / step) - 2));
      const last = Math.min(rows, Math.max(first, Math.ceil((top + host.clientHeight) / step) + 2));
      const start = first * columns;
      const end = Math.min(count, last * columns);
      const height = rows * step - gap;
      const inset = Math.min(height, first * step);
      setRange(old => old && start === old.start && end === old.end && inset === old.top && height === old.height
        ? old : { start, end, top: inset, height });
    };
    const measure = () => {
      const style = getComputedStyle(grid);
      columns = style.gridTemplateColumns.split(' ').length;
      gap = parseFloat(style.rowGap);
      step = parseFloat(style.gridAutoRows) + gap;
      updateWindow();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    observer.observe(grid);
    const preceding = grid.parentElement?.previousElementSibling;
    if (preceding) observer.observe(preceding);
    host.addEventListener('scroll', updateWindow, { passive: true });
    return () => {
      observer.disconnect();
      host.removeEventListener('scroll', updateWindow);
    };
  }, [count, virtual]);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    const host = grid?.closest<HTMLElement>('.file-cards');
    if (!grid || !host || selectedIndex < 0) return;
    if (!virtual) {
      grid.querySelector('[data-selected="true"]')?.scrollIntoView({ block: 'nearest' });
      return;
    }
    const style = getComputedStyle(grid);
    const columns = style.gridTemplateColumns.split(' ').length;
    const height = parseFloat(style.gridAutoRows);
    const top = grid.offsetTop + Math.floor(selectedIndex / columns) * (height + parseFloat(style.rowGap));
    if (top < host.scrollTop) host.scrollTop = top;
    else if (top + height > host.scrollTop + host.clientHeight) host.scrollTop = top + height - host.clientHeight;
  }, [selectedPath, selectedIndex, virtual, range?.height]);

  if (!count) return null;
  const visible = virtual ? items.slice(range?.start ?? 0, range?.end ?? 24) : items;
  return (
    <section>
      <h2>{dir ? '文件夹' : '文件'} <span>{count}</span></h2>
      <div ref={gridRef} className="card-grid" data-virtual={virtual} data-folders={dir}
        style={virtual && range ? { height: range.height, paddingTop: range.top } : undefined}>
        {visible.map(item => {
          const note = notes[item.path];
          const unavailable = item.link || note == null;
          const { label } = classifyEntry(item);
          const open = () => item.dir ? onOpenDir(item.path) : onEditInspector(item);
          return (
            <article key={item.path} className="file-card" data-selected={selectedPath === item.path}
              data-checked={selection.checked.has(item.path)} onClick={() => onSelect(item)}
              onDoubleClick={() => { if (!item.link) open(); }}>
              <header>
                {dir ? <img src={folder} alt="" draggable={false} /> : <FileGlyph item={item} size={22} framed />}
                <EntryActions item={item} disabled={working || unavailable} onEditInspector={onEditInspector} onStartAi={onStartAi} />
                <ItemCheckbox item={item} selection={selection} disabled={unavailable} />
              </header>
              <button type="button" className="card-name" disabled={item.link} title={item.name}
                onKeyDown={event => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    open();
                  }
                }}>
                {item.name}
              </button>
              <EntryNote item={item} note={note} working={working} onClick={() => onEditInspector(item)} />
              {!dir && <small>{label}{item.size != null && item.size >= 0 ? ' · ' + formatBytes(item.size) : ''}</small>}
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function FileCards(props: EntryViewProps) {
  const folders = useMemo(() => props.items.filter(item => item.dir), [props.items]);
  const files = useMemo(() => props.items.filter(item => !item.dir), [props.items]);
  return (
    <div ref={props.scrollRef} className="file-cards">
      <CardSection {...props} dir={true} items={folders} />
      <CardSection {...props} dir={false} items={files} />
    </div>
  );
}
