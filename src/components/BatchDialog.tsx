// SPDX-License-Identifier: MPL-2.0
import { useEffect, useRef, useState } from 'react';
import { CaretLeft, CaretRight, Check, CheckCircle, Eraser, ShieldCheck, Sparkle, StopCircle, WarningCircle, X } from '@phosphor-icons/react';
import { Workspace } from '@/workspace';
import { cn } from '@/lib/utils';
import { useDiscardPrompt } from './ui/discard-prompt';
import { EntryItem, NotesMap } from '@/types';
import { Button } from './ui/button';
import { FileGlyph } from './FileGlyph';

type Phase = 'ready' | 'generating' | 'review' | 'saving' | 'done';
interface Row {
  item: EntryItem;
  original: string;
  draft: string;
  include: boolean;
  error?: string;
  saved?: boolean;
}

export interface Batch {
  mode: 'ai' | 'clear';
  items: EntryItem[];
  notes: NotesMap;
}

const pageSize = 30;

export function BatchDialog({ batch, workspace, onSave, onClose, onDirty }: {
  workspace: Workspace;
  batch: Batch;
  onSave: (item: EntryItem, value: string, original: string) => Promise<string>;
  onClose: (done: boolean) => void;
  onDirty: (dirty: boolean) => void;
}) {
  const ai = batch.mode === 'ai';
  const [rows, setRows] = useState<Row[]>(() => batch.items.map(item => ({
    item, original: batch.notes[item.path]!, draft: '', include: true,
  })));
  const [phase, setPhase] = useState<Phase>('ready');
  const [page, setPage] = useState(0);
  const [progress, setProgress] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const stopped = useRef(false);
  const discard = useDiscardPrompt();
  const [processed, setProcessed] = useState(0);
  const [taskSize, setTaskSize] = useState(rows.length);
  const busy = phase === 'generating' || phase === 'saving';
  const ready = phase === 'ready';
  const review = phase === 'review';
  const done = phase === 'done';
  const actionable = (row: Row) => !row.saved && row.include && (!ai || (row.draft.trim() && row.draft.trim() !== row.original));
  const pending = rows.filter(actionable);
  const saved = rows.filter(row => row.saved).length;
  const failures = rows.filter(row => row.error).length;
  const existing = rows.filter(row => row.original).length;

  useEffect(() => {
    onDirty(busy || (review && pending.length > 0));
  }, [busy, review, pending.length, onDirty]);

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  function update(index: number, patch: Partial<Row>) {
    setRows(prev => {
      const next = prev.slice();
      next[index] = { ...next[index], ...patch };
      return next;
    });
  }

  async function close() {
    if (busy) return;
    if (review && pending.length && !await discard.ask('尚未保存的候选备注会丢失，已保存在本机的备注不会改变。')) return;
    onClose(done);
  }

  async function generate() {
    if (busy) return;
    stopped.current = false;
    setPhase('generating');
    setTaskSize(rows.length);
    setProcessed(0);
    for (let index = 0; index < rows.length; index++) {
      if (stopped.current) break;
      const row = rows[index];
      setProcessed(index);
      if (row.draft || row.saved) continue;
      setProgress('正在生成 ' + (index + 1) + ' / ' + rows.length + ' · ' + row.item.name);
      try {
        const draft = await workspace.suggest(row.item.path);
        if (stopped.current) break;
        if (!draft.trim()) throw new Error('没有生成有效的备注。');
        if (draft.length > (row.item.dir ? 200 : 2000)) throw new Error('生成的备注超过长度限制。');
        update(index, { draft, error: undefined, include: draft !== row.original });
      } catch (err: any) {
        if (!stopped.current) update(index, { include: false, error: err.message });
      }
    }
    setPhase('review');
  }

  async function save() {
    if (busy || !pending.length) return;
    setPhase('saving');
    setTaskSize(pending.length);
    setProcessed(0);
    let completed = 0;
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      if (!actionable(row)) continue;
      setProgress('正在保存 ' + (++completed) + ' / ' + pending.length + ' · ' + row.item.name);
      try {
        const draft = await onSave(row.item, row.draft, row.original);
        update(index, { draft, saved: true, error: undefined });
      } catch (err: any) {
        update(index, { error: err.message });
      }
      setProcessed(completed);
    }
    setPhase('done');
  }

  const heading = done ? '批量操作结果' : ai ? review ? '审阅候选备注' : '批量 AI 生成备注' : '批量清空备注';
  const status = done
    ? '已' + (ai ? '保存 ' : '清空 ') + saved + ' 项，失败 ' + failures + ' 项，跳过 ' + (rows.length - saved - failures) + ' 项'
    : review ? '将写入 ' + pending.length + ' 项，其中 ' + pending.filter(row => row.original).length + ' 项会覆盖原备注。'
    : ai ? '已选 ' + rows.length + ' 项，其中 ' + existing + ' 项已有备注。确认保存前，可以逐条修改。'
    : '将清空以下 ' + rows.length + ' 条备注，文件和文件夹会保留。此操作无法撤销。';

  return (
    <>
      <dialog ref={dialog} aria-labelledby="batch-title" onCancel={e => { e.preventDefault(); close(); }}
        className="folio-dialog batch-dialog">
        <div className="batch-body">
          <header className="batch-header">
            <div className={cn('dialog-icon', done ? failures ? 'warning' : 'success' : !ai && 'danger')}>
              {done ? failures ? <WarningCircle size={25} /> : <CheckCircle size={25} weight="duotone" />
                : ai ? <Sparkle size={25} weight="duotone" /> : <Eraser size={25} weight="duotone" />}
            </div>
            <div>
              <h2 id="batch-title">{heading}</h2>
              <p role="status" title={busy ? progress : status}>{busy ? progress : status}</p>
            </div>
            {!busy && <Button variant="icon" size="sm" aria-label="关闭批量操作" onClick={close}><X size={17} /></Button>}
          </header>
          {busy && <progress value={processed} max={taskSize} aria-label="批量处理进度" />}
          {ai && ready && <div className="batch-privacy">
            <ShieldCheck size={17} weight="duotone" />
            {workspace.example ? '这里使用本地示例文本，不会请求模型，也不会写入磁盘。' :
              '将逐项向模型发送名称、目录结构、已有备注和部分可读文件的摘录，可能产生费用。'}
          </div>}
          <div className="batch-rows" key={page + '-' + phase}>
            {rows.slice(page * pageSize, (page + 1) * pageSize).map((row, offset) => {
              const index = page * pageSize + offset;
              const showDraft = ai && !ready && !done && (row.draft || (review && !row.error));
              return (
                <article key={row.item.path} className={cn('batch-item', showDraft && 'with-draft')}>
                  <div>
                    {review && <input type="checkbox" checked={Boolean(row.draft && row.include)}
                      disabled={!row.draft} aria-label={'采用 ' + row.item.name}
                      onChange={e => update(index, { include: e.target.checked })} />}
                    <FileGlyph item={row.item} size={21} />
                    <div className="batch-identity">
                      <strong title={row.item.path}>{row.item.name}</strong>
                      {row.original && <p title={row.original}>{ai && '原备注 · '}{row.original}</p>}
                      {row.error && <div className="batch-error">{row.error}</div>}
                      {done && row.error && row.draft && <div className="failed-draft">候选备注 · {row.draft}</div>}
                    </div>
                    {done && <span className={cn('batch-result', row.saved ? 'ok' : row.error && 'failed')}>
                      {row.saved ? ai ? '已保存' : '已清空' : row.error ? '失败' : '已跳过'}
                    </span>}
                  </div>
                  {showDraft && (
                    <textarea aria-label={'候选备注 ' + row.item.name} value={row.draft} rows={2}
                      disabled={busy} maxLength={row.item.dir ? 200 : 2000} placeholder="尚未生成，可直接填写"
                      onChange={e => update(index, { draft: e.target.value, include: true })} />
                  )}
                </article>
              );
            })}
          </div>
          <footer className="batch-actions">
            {rows.length > pageSize && (
              <div className="batch-pages">
                <Button aria-label="上一页" title="上一页" size="xs" variant="icon"
                  disabled={!page} onClick={() => setPage(page - 1)}><CaretLeft size={15} /></Button>
                {page + 1} / {Math.ceil(rows.length / pageSize)}
                <Button aria-label="下一页" title="下一页" size="xs" variant="icon"
                  disabled={(page + 1) * pageSize >= rows.length} onClick={() => setPage(page + 1)}><CaretRight size={15} /></Button>
              </div>
            )}
            {phase === 'generating' && <Button onClick={() => {
              stopped.current = true;
              workspace.cancel();
            }}><StopCircle size={16} />停止生成</Button>}
            {!busy && <Button onClick={close} variant={done ? 'primary' : 'secondary'}>{done ? '完成' : '取消'}</Button>}
            {ready && ai && <Button variant="primary" onClick={generate}><Sparkle size={16} weight="fill" />开始生成</Button>}
            {review && rows.some(row => !row.draft) && <Button onClick={generate}>生成剩余项</Button>}
            {(review || (ready && !ai)) && <Button variant={ai ? 'primary' : 'danger'} disabled={!pending.length} onClick={save}>
              {ai ? <Check size={16} weight="bold" /> : <Eraser size={16} />}
              {ai ? '保存所选 ' + pending.length + ' 项' : '确认清空 ' + pending.length + ' 条'}
            </Button>}
            {phase === 'saving' && <span>保存中…</span>}
          </footer>
        </div>
      </dialog>
      {discard.prompt}
    </>
  );
}
