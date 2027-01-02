// SPDX-License-Identifier: MPL-2.0
import React, { useEffect, useRef, useState } from 'react';
import { Check, FolderOpen, NotePencil, Sparkle, X } from '@phosphor-icons/react';
import { EntryItem } from '@/types';
import { cn } from '@/lib/utils';
import { CommentColumnChip } from './CommentColumnChip';
import folderArt from '@/assets/folio.webp';
import { Button } from './ui/button';

interface FolderHeaderProps {
  directory: EntryItem;
  loading: boolean;
  example: boolean;
  folderCount: number;
  fileCount: number;
  notedCount: number;
  totalCount: number;
  directoryNote: string | null | undefined;
  working: boolean;
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  onSaveFolderNote: (value: string, original: string) => Promise<boolean>;
  onStartFolderAi: () => void;
  onOpenFolderInInspector: () => void;
  onLocateFolder: () => void;
  onError: (err: Error) => void;
  onInlineDirtyChange: (dirty: boolean) => void;
  onConfirmCancel: () => Promise<boolean>;
}

export function FolderHeader({
  directory,
  loading,
  example,
  folderCount,
  fileCount,
  notedCount,
  totalCount,
  directoryNote,
  working,
  editing,
  onEditingChange: setEditing,
  onSaveFolderNote,
  onStartFolderAi,
  onOpenFolderInInspector,
  onLocateFolder,
  onError,
  onInlineDirtyChange,
  onConfirmCancel,
}: FolderHeaderProps) {
  const [draft, setDraft] = useState('');
  const [original, setOriginal] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setEditing(false);
    setDraft('');
    setOriginal('');
    onInlineDirtyChange(false);
  }, [directory.path]);

  useEffect(() => {
    onInlineDirtyChange(editing && draft !== original);
  }, [editing, draft, original]);

  useEffect(() => {
    if (!editing) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editing]);

  function beginEdit() {
    if (directoryNote === null || directoryNote === undefined || working) return;
    setOriginal(directoryNote);
    setDraft(directoryNote);
    setEditing(true);
  }

  async function cancelEdit() {
    if (draft !== original && !await onConfirmCancel()) return;
    setEditing(false);
    setDraft(original);
    onInlineDirtyChange(false);
  }

  async function commitEdit(e?: React.FormEvent) {
    e?.preventDefault();
    if (working) return;
    if (await onSaveFolderNote(draft, original)) {
      setEditing(false);
      onInlineDirtyChange(false);
    }
  }

  const note = directoryNote || (directoryNote === '' ? '为当前目录补充一句用途说明…'
    : directoryNote === null ? '无法读取目录备注' : '正在读取目录备注…');
  return (
    <section className="folder-heading">
      <div className="folder-summary">
        <img alt="" src={folderArt} draggable={false} />
        <div className="folder-identity">
          <h1 title={directory.path}>{directory.name}</h1>
          <div className="folder-stats">
            {loading ? '正在读取目录…' : (
              <>
                <span>{folderCount} 个文件夹</span>
                <span>{fileCount} 个文件</span>
                {totalCount > 0 && (
                  <span className="noted-ratio" title={'共 ' + totalCount + ' 项，已备注 ' + notedCount + ' 项'}>
                    <i style={{ '--noted': notedCount / totalCount } as React.CSSProperties} aria-hidden="true" />
                    {notedCount}/{totalCount} 已备注
                  </span>
                )}
              </>
            )}
          </div>
        </div>
        <div className="folder-tools">
          {example ? (
            <span className="example-label" title="所有改动仅在本次体验中保留，拟稿使用预设文本">示例模式</span>
          ) : (
            <>
              <CommentColumnChip key={directory.path} path={directory.path} onError={onError} />
              <Button variant="icon" size="sm" title="在资源管理器中打开当前目录"
                aria-label="在资源管理器中打开当前目录" onClick={onLocateFolder}>
                <FolderOpen size={19} />
              </Button>
            </>
          )}
        </div>
      </div>

      <div data-tour="folder-note" className={cn('directory-note', editing && 'editing')}>
        <NotePencil size={17} weight="duotone" aria-hidden="true" />
        {editing ? (
          <form onSubmit={commitEdit}>
            <input ref={inputRef} value={draft} disabled={working} maxLength={200}
              placeholder="写一句这个目录的用途…" aria-label="当前文件夹备注"
              onChange={e => setDraft(e.target.value)}
              onKeyDown={e => {
                if (e.nativeEvent.isComposing) return;
                if (e.ctrlKey && e.key.toLowerCase() === 's') {
                  e.preventDefault();
                  e.stopPropagation();
                  commitEdit();
                }
                if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  cancelEdit();
                }
              }} />
            <span className={cn('note-limit', draft.length >= 180 && 'near-limit')}>{draft.length}/200</span>
            <Button type="submit" size="xs" variant="primary" disabled={working} title="保存 (Enter)" aria-label="保存目录备注">
              <Check size={15} weight="bold" />
            </Button>
            <Button variant="icon" size="xs" title="取消 (Esc)" aria-label="取消编辑目录备注" onClick={cancelEdit}>
              <X size={15} />
            </Button>
          </form>
        ) : (
          <>
            <button type="button" disabled={directoryNote == null || working}
              className={cn('directory-note-text', !directoryNote && 'placeholder')}
              title={directoryNote || '点击直接编辑目录备注'} onClick={beginEdit}>
              {note}
            </button>
            <Button size="xs" variant="ghost" title="在详情栏编辑目录备注" aria-label="在详情栏编辑目录备注"
              disabled={working || directoryNote == null} onClick={onOpenFolderInInspector}>编辑</Button>
            <Button size="xs" variant="ghost" title={example ? '用本地示例演示拟稿' : '为当前文件夹生成候选备注'}
              aria-label="为当前目录 AI 拟稿" disabled={working || directoryNote == null} onClick={onStartFolderAi}>
              <Sparkle size={15} weight="duotone" /> AI 拟稿
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
