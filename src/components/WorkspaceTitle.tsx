// SPDX-License-Identifier: MPL-2.0
import { ArrowLeft, ArrowClockwise, CaretRight, MagnifyingGlass, SidebarSimple, X } from '@phosphor-icons/react';
import type { Crumb } from '@/utils/paths';
import { Button } from './ui/button';
import { TitleBar, Wordmark } from './TitleBar';

interface WorkspaceTitleProps {
  crumbs: Crumb[];
  sidebar: boolean;
  inspector: boolean;
  searchRef: React.RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (value: string) => void;
  onToggleSidebar: () => void;
  onToggleInspector: () => void;
  onOpenDir: (path: string) => void;
  onRefresh: () => void;
  onHome: () => void;
  onClose: () => void;
}

export function WorkspaceTitle({
  crumbs, sidebar, inspector, searchRef, query, onQueryChange,
  onToggleSidebar, onToggleInspector, onOpenDir, onRefresh, onHome, onClose,
}: WorkspaceTitleProps) {
  const sidebarLabel = sidebar ? '收起侧栏' : '展开侧栏';
  const inspectorLabel = inspector ? '收起详情栏' : '展开详情栏';
  const path = crumbs.at(-1)?.path;
  return (
    <TitleBar onClose={onClose} rightSlot={
      <>
        <div className="workspace-search" data-tour="search">
          <MagnifyingGlass size={16} aria-hidden="true" />
          <input ref={searchRef} value={query} placeholder="搜索名称或备注" aria-label="搜索名称或备注"
            onChange={e => onQueryChange(e.target.value)} />
          {query ? (
            <Button variant="icon" size="xs" aria-label="清除搜索" onClick={() => {
              onQueryChange('');
              searchRef.current?.focus();
            }}><X size={13} /></Button>
          ) : <kbd>Ctrl F</kbd>}
        </div>
        <Button variant="icon" size="sm" title="刷新目录 (F5)" aria-label="刷新目录" onClick={onRefresh}>
          <ArrowClockwise size={18} />
        </Button>
        <Button variant="icon" size="sm" title={inspectorLabel + ' (Ctrl+I)'} aria-label={inspectorLabel}
          aria-expanded={inspector} aria-controls="inspector-panel" onClick={onToggleInspector}>
          <SidebarSimple size={19} className="rotate-180" weight={inspector ? 'duotone' : 'regular'} />
        </Button>
      </>
    }>
      <div className="nav-heading">
        <Wordmark />
        <Button variant="icon" size="sm" title={sidebarLabel + ' (Ctrl+\\)'} aria-label={sidebarLabel}
          aria-expanded={sidebar} aria-controls="directory-tree" onClick={onToggleSidebar}>
          <SidebarSimple size={19} />
        </Button>
      </div>
      <nav aria-label="目录路径" className="breadcrumbs" title={path}>
        <Button variant="icon" size="sm"
          aria-label={crumbs.length > 1 ? '返回上一级目录' : '返回首页'}
          title={crumbs.length > 1 ? '上一级 (Alt+↑)' : '返回首页'}
          onClick={() => crumbs.length > 1 ? onOpenDir(crumbs.at(-2)!.path) : onHome()}>
          <ArrowLeft size={17} />
        </Button>
        {crumbs.map((crumb, index) => (
          <span key={crumb.path} className={index === crumbs.length - 1 ? 'crumb current' : 'crumb'}>
            {index > 0 && <CaretRight size={11} aria-hidden="true" />}
            <button type="button" title={crumb.path} aria-current={crumb.path === path ? 'page' : undefined}
              onClick={() => onOpenDir(crumb.path)}>{crumb.name}</button>
          </span>
        ))}
      </nav>
    </TitleBar>
  );
}
