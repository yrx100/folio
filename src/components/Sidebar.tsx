import React, { useLayoutEffect, useRef } from 'react';
import {
  CaretRight, FolderPlus, GearSix, House, Moon, Note, Question, Sun, TreeStructure,
} from '@phosphor-icons/react';
import { EntryItem, NotesMap } from '@/types';
import { folderItem } from '@/utils/paths';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';
import { FileGlyph } from './FileGlyph';
import valley from '@/assets/valley.webp';

interface SidebarProps {
  open: boolean;
  root: string;
  currentPath: string;
  selectedPath: string | null;
  lists: Record<string, EntryItem[]>;
  expanded: Set<string>;
  treeLimits: Record<string, number>;
  notes: NotesMap;
  isDark: boolean;
  example: boolean;
  onHome: () => void;
  onPickRoot: () => void;
  onToggleExpand: (item: EntryItem) => void;
  onOpenDir: (path: string) => void;
  onSelectFile: (item: EntryItem) => void;
  onExpandMore: (path: string) => void;
  onOpenSettings: () => void;
  onStartTour: () => void;
  onToggleTheme: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

export function Sidebar({
  open, root, currentPath, selectedPath, lists, expanded, treeLimits, notes, isDark, example,
  onHome, onPickRoot, onToggleExpand, onOpenDir, onSelectFile, onExpandMore,
  onOpenSettings, onStartTour, onToggleTheme,
}: SidebarProps) {
  const themeLabel = isDark ? '切换为浅色' : '切换为深色';
  const tree = useRef<HTMLDivElement>(null);

  // The entire tree is a single tab stop, even with hundreds of siblings.
  // Native buttons still provide Enter/Space activation and hover labels.
  useLayoutEffect(() => {
    const nav = tree.current;
    if (!nav) return;
    const previous = nav.querySelector<HTMLButtonElement>('button[tabindex="0"]');
    const focused = nav.querySelector<HTMLButtonElement>('.tree-entry:focus, .tree-more:focus');
    const active = nav.querySelector<HTMLButtonElement>('.selected .tree-entry, .active .tree-entry');
    const current = focused ?? active ?? nav.querySelector<HTMLButtonElement>('.tree-entry:enabled');
    if (previous && previous !== current) previous.tabIndex = -1;
    if (current) current.tabIndex = 0;
  }, [open, expanded, currentPath, selectedPath, treeLimits, lists]);

  function navigateTree(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey ||
      !['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    const row = (event.target as HTMLElement).closest<HTMLElement>('[role="treeitem"]');
    if (!row) return;
    event.preventDefault();
    const rows = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="treeitem"]:not(.linked)'));
    const index = rows.indexOf(row);
    const level = (el: HTMLElement) => Number(el.getAttribute('aria-level'));
    const expanded = row.getAttribute('aria-expanded');
    let next = index;
    switch (event.key) {
      case 'Home': next = 0; break;
      case 'End': next = rows.length - 1; break;
      case 'ArrowDown': next++; break;
      case 'ArrowUp': next--; break;
      case 'ArrowRight':
        if (expanded === 'false') row.querySelector<HTMLButtonElement>('.tree-toggle')?.click();
        else if (rows[index + 1] && level(rows[index + 1]) > level(row)) next++;
        break;
      case 'ArrowLeft':
        if (expanded === 'true') row.querySelector<HTMLButtonElement>('.tree-toggle')?.click();
        else if (level(row) > 1) {
          while (next > 0 && level(rows[next]) >= level(row)) next--;
        }
        break;
    }
    rows[next]?.querySelector<HTMLButtonElement>('.tree-entry, .tree-more')?.focus();
  }

  function renderNode(item: EntryItem, depth = 0): React.ReactNode {
    const current = item.dir && item.path === currentPath;
    const selected = item.path === selectedPath;
    const unfolded = item.dir && expanded.has(item.path);
    const children = lists[item.path] || [];
    const limit = treeLimits[item.path] || 120;
    return (
      <React.Fragment key={item.path}>
        <div role="treeitem" aria-level={depth + 1} aria-expanded={item.dir ? unfolded : undefined}
          aria-selected={selectedPath ? selected : current}
          className={cn('tree-row', current && 'active', selected && 'selected', item.link && 'linked')}
          style={{ '--depth': Math.min(depth, 8) } as React.CSSProperties}>
          {item.dir && !item.link ? (
            <button type="button" tabIndex={-1} className="tree-toggle" aria-label={(unfolded ? '折叠 ' : '展开 ') + item.name}
              onClick={() => onToggleExpand(item)}>
              <CaretRight size={11} weight="bold" />
            </button>
          ) : <span className="tree-toggle" />}
          <button type="button" className="tree-entry" title={item.path} disabled={item.link} tabIndex={-1}
            aria-current={current ? 'page' : undefined}
            onClick={() => item.dir ? onOpenDir(item.path) : onSelectFile(item)}>
            <FileGlyph item={item} open={current || unfolded} size={17} />
            <span className="truncate">{item.name}</span>
            {Boolean(notes[item.path]) && (
              <span className="tree-mark" title="已有备注" aria-hidden="true"><Note size={12} weight="fill" /></span>
            )}
          </button>
        </div>
        {unfolded && depth < 80 && children.slice(0, limit).map(child => renderNode(child, depth + 1))}
        {unfolded && children.length > limit && (
          <div role="treeitem" aria-level={depth + 2}>
            <button type="button" tabIndex={-1} className="tree-more" onClick={() => onExpandMore(item.path)}>
              再显示 {Math.min(children.length - limit, 120)} 项
            </button>
          </div>
        )}
      </React.Fragment>
    );
  }

  return (
    <aside className="directory-nav" aria-label="工作区导航">
      <div className="nav-shortcuts">
        <button className="nav-shortcut" type="button" title="首页" aria-label="首页" onClick={onHome}>
          <House size={18} weight="duotone" />{open && <span>首页</span>}
        </button>
        <button className="nav-shortcut" type="button" data-tour="switch" title="打开其他工作目录 (Ctrl+O)"
          aria-keyshortcuts="Control+O" aria-label={open ? undefined : '打开文件夹'} onClick={onPickRoot}>
          <FolderPlus size={19} weight="duotone" />
          {open && <><span>打开文件夹</span><kbd aria-hidden="true">Ctrl O</kbd></>}
        </button>
      </div>
      {open && (
        <>
          <h2 className="tree-heading" title={root}><TreeStructure size={14} />目录树</h2>
          <div ref={tree} className="tree-scroll" role="tree" aria-label="目录结构"
            onKeyDown={navigateTree}
            onFocus={event => {
              const active = event.target;
              if (!active.matches('.tree-entry, .tree-more')) return;
              const previous = event.currentTarget.querySelector<HTMLButtonElement>('button[tabindex="0"]');
              if (previous) previous.tabIndex = -1;
              active.tabIndex = 0;
            }}>
            {renderNode(folderItem(root))}
          </div>
          {example && (
            <div className="example-notice">
              <strong>示例文件夹</strong>
              <p>在这里试写备注，退出后清空。拟稿使用本地示例。</p>
              <img alt="" src={valley} draggable={false} />
            </div>
          )}
        </>
      )}
      <div className="nav-footer">
        <button type="button" className="nav-shortcut" data-tour="settings" aria-label="设置"
          title="设置 (Ctrl+,)" onClick={onOpenSettings}>
          <GearSix size={19} />{open && <span>设置</span>}
        </button>
        <Button variant="icon" size="sm" title="快速上手 (F1)" aria-label="快速上手" onClick={onStartTour}>
          <Question size={18} />
        </Button>
        <Button variant="icon" size="sm" title={themeLabel} aria-label={themeLabel} data-tour="theme" onClick={onToggleTheme}>
          {isDark ? <Sun size={19} /> : <Moon size={18} />}
        </Button>
      </div>
    </aside>
  );
}
