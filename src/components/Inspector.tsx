// SPDX-License-Identifier: MPL-2.0
import { useEffect, useRef } from 'react';
import {
  ArrowCounterClockwise, ArrowSquareOut, Check, CheckCircle, FolderOpen, HardDrive,
  NotePencil, Sparkle, X,
} from '@phosphor-icons/react';
import { AiProposal, EntryItem } from '@/types';
import { classifyEntry, formatBytes, formatTimestamp } from '@/utils/paths';
import { FileGlyph } from './FileGlyph';
import { NotePad } from './NotePad';
import { Button } from './ui/button';
import { ConfirmButton } from './ui/confirm-button';
import { CopyButton } from './ui/copy-button';
import folder from '@/assets/folio.webp';

interface InspectorProps {
  target: EntryItem | null;
  example: boolean;
  isCurrentFolder: boolean;
  savedNote: string | null | undefined;
  draft: string;
  dirty: boolean;
  working: boolean;
  aiGenerating: boolean;
  aiProposal: AiProposal | null;
  error: string;
  focusNonce: number;
  onDraftChange: (value: string) => void;
  onProposalChange: (value: string) => void;
  onSave: () => void;
  onRevert: () => void;
  onClearNote: () => void;
  onStartAi: () => void;
  onCancelAi: () => void;
  onAcceptProposal: () => void;
  onDiscardProposal: () => void;
  onOpenFolder: (path: string) => void;
  onLocate: (path: string) => void;
  onClose: () => void;
}

export function Inspector({
  target,
  example,
  isCurrentFolder,
  savedNote,
  draft,
  dirty,
  working,
  aiGenerating,
  aiProposal,
  error,
  focusNonce,
  onDraftChange,
  onProposalChange,
  onSave,
  onRevert,
  onClearNote,
  onStartAi,
  onCancelAi,
  onAcceptProposal,
  onDiscardProposal,
  onOpenFolder,
  onLocate,
  onClose,
}: InspectorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const proposalRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!focusNonce) return;
    const frame = requestAnimationFrame(() => {
      if (aiProposal) proposalRef.current?.focus();
      else textareaRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [focusNonce, aiProposal?.path]);

  if (!target) return null;
  const limit = target.dir ? 200 : 2000;
  const unavailable = target.link || savedNote === null;
  const loading = !target.link && savedNote === undefined;
  const disabled = working || unavailable || loading;
  const meta = classifyEntry(target);
  const storage = example ? '改动只保留到退出示例。'
    : target.dir ? '文件夹备注会显示在上级目录的「备注」列。' : '文件备注仅保存在这台电脑上。';

  return (
    <aside className="inspector" aria-label="备注详情栏">
      <header className="inspector-header">
        <NotePencil size={18} weight="duotone" />
        <span>备注详情</span>
        <Button variant="icon" size="xs" title="关闭详情栏 (Ctrl+I)" aria-label="关闭详情栏"
          disabled={aiGenerating} onClick={onClose}><X size={16} /></Button>
      </header>
      <div className="inspector-scroll" key={target.path}>
        <div className="note-identity">
          {target.dir ? <img alt="" src={folder} draggable={false} /> : <FileGlyph item={target} size={27} framed />}
          <div>
            <h2 title={target.name}>{target.name}</h2>
            <span>{isCurrentFolder ? '当前文件夹' : meta.label}</span>
          </div>
        </div>
        <div className="inspector-editor">
          {aiGenerating ? (
            <section className="generating" role="status">
              <h3><Sparkle size={17} weight="fill" />{example ? '正在演示拟稿…' : '正在生成候选备注…'}</h3>
              <p>{example ? '示例使用预设文字，不会连接模型。' : '生成后可以修改，确认后才会保存。'}</p>
              <i className="skeleton-line" /><i className="skeleton-line w-3/4" />
              <Button size="sm" onClick={onCancelAi}>取消生成</Button>
            </section>
          ) : aiProposal ? (
            <section className="proposal">
              <h3><Sparkle size={16} weight="fill" />{example ? '示例候选备注' : 'AI 候选备注'}</h3>
              {savedNote && <div className="old-note"><span>原备注</span><p>{savedNote}</p></div>}
              <NotePad id="proposal-input" label="确认或微调 AI 生成的备注"
                inputRef={proposalRef} value={aiProposal.text} disabled={working}
                limit={limit} onChange={onProposalChange} onSubmit={onAcceptProposal} />
              {error && <div role="alert" className="form-error">{error}</div>}
              <Button variant="primary" disabled={working || !aiProposal.text.trim()} onClick={onAcceptProposal}>
                <Check weight="bold" size={16} />采用并保存
              </Button>
              <div className="proposal-actions">
                <Button size="sm" disabled={working} onClick={onStartAi}><ArrowCounterClockwise size={15} />重新生成</Button>
                <Button variant="ghost" size="sm" disabled={working} onClick={onDiscardProposal}>放弃候选</Button>
              </div>
            </section>
          ) : (
            <>
              <div className="note-caption">
                <label htmlFor="inspector-note-input">备注内容</label>
                {dirty ? <span className="dirty">未保存</span> : !!savedNote && (
                  <span><CheckCircle size={14} weight="fill" />已保存</span>
                )}
              </div>
              <NotePad id="inspector-note-input" label="备注内容" inputRef={textareaRef} value={draft}
                limit={limit} disabled={disabled} onChange={onDraftChange} onSubmit={() => { if (dirty) onSave(); }}
                onGenerate={onStartAi} aiLabel="AI 生成草稿"
                placeholder={unavailable ? (target.link ? '链接不可编辑' : '此项备注暂时无法读取') : loading ? '正在读取备注…'
                  : target.dir ? '写下这个文件夹的用途…' : '记录用途、版本或下次要做的事…'} />
              {error && <div role="alert" className="form-error">{error}</div>}
              <Button className="save-note" variant="primary" disabled={disabled || !dirty} onClick={onSave}
                aria-keyshortcuts="Control+S" title="保存备注 (Ctrl+S)">
                <Check size={16} weight="bold" />保存备注 <kbd aria-hidden="true">Ctrl S</kbd>
              </Button>
              {(dirty || Boolean(savedNote)) && !unavailable && (
                <div className="note-reset">
                  {dirty ? (
                    <Button variant="ghost" size="xs" disabled={working} onClick={onRevert}>
                      <ArrowCounterClockwise size={14} />还原修改
                    </Button>
                  ) : (
                    <ConfirmButton label="清空备注" confirmLabel="再次点击确认清空" disabled={working} onConfirm={onClearNote} />
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <section className="file-properties">
          <h3>详细信息</h3>
          <dl>
            <div>
              <dt>路径</dt>
              <dd><span className="truncate" title={target.path}>{target.path}</span><CopyButton value={target.path} /></dd>
            </div>
            {!target.dir && target.size != null && target.size >= 0 && <div><dt>大小</dt><dd>{formatBytes(target.size)}</dd></div>}
            {!!target.modified && <div><dt>修改时间</dt><dd>{formatTimestamp(target.modified)}</dd></div>}
          </dl>
          <div className="properties-actions">
            {target.dir && !isCurrentFolder && !target.link && (
              <Button size="sm" onClick={() => onOpenFolder(target.path)}><FolderOpen size={15} />进入文件夹</Button>
            )}
            {!example && !target.link && (
              <Button size="sm" variant="ghost" onClick={() => onLocate(target.path)}>
                <ArrowSquareOut size={15} />资源管理器定位
              </Button>
            )}
          </div>
        </section>
        <div className="note-storage"><HardDrive size={16} /> <span>{storage}</span></div>
      </div>
    </aside>
  );
}
