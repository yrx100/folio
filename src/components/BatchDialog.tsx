import React, { useEffect, useRef, useState } from 'react';
import { rpc } from '@/bridge';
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

export function BatchDialog({ batch, onSave, onClose, onDirty }: {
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

  function close() {
    if (busy) return;
    if (review && pending.length && !window.confirm('放弃尚未保存的候选备注？')) return;
    onClose(done);
  }

  async function generate() {
    if (busy) return;
    stopped.current = false;
    setPhase('generating');
    for (let index = 0; index < rows.length; index++) {
      if (stopped.current) break;
      const row = rows[index];
      if (row.draft || row.saved) continue;
      setProgress('正在生成 ' + (index + 1) + ' / ' + rows.length + ' · ' + row.item.name);
      try {
        const draft = await rpc<string>('suggest', { path: row.item.path });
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
    }
    setPhase('done');
  }

  return (
    <dialog ref={dialog} aria-labelledby="batch-title" onCancel={e => { e.preventDefault(); close(); }}
      className="folio-dialog m-auto w-[min(640px,90vw)] overflow-hidden rounded-[16px] border border-border-subtle bg-canvas p-0 text-ink shadow-lg">
      <div className="flex max-h-[85vh] flex-col">
        <header className="border-b border-hairline px-5 py-4">
          <h2 id="batch-title" className="text-[17px] font-semibold">
            {done ? '批量操作结果' : ai ? '批量 AI 生成备注' : '批量清空备注'}
          </h2>
          <p role="status" className="mt-1 truncate text-[12.5px] text-ink-secondary">
            {busy ? progress : done ? '已' + (ai ? '保存 ' : '清空 ') + saved + ' 项，失败 ' + failures + ' 项，跳过 ' + (rows.length - saved - failures) + ' 项' :
              review ? '将写入 ' + pending.length + ' 项，覆盖其中 ' + pending.filter(row => row.original).length + ' 条原备注。可修改或取消勾选。' :
              ai ? '共 ' + rows.length + ' 项，其中 ' + existing + ' 项已有备注。生成后可逐条审阅。' :
              '将清空以下 ' + rows.length + ' 条备注，保留文件和文件夹。此操作无法撤销。'}
          </p>
          {ai && ready && <p className="mt-1 text-[12px] text-ink-muted">将依次向所选模型发送名称、目录结构、已有备注和可读文件摘录。</p>}
        </header>
        <div className="min-h-0 overflow-y-auto px-5" key={page}>
          {rows.slice(page * pageSize, (page + 1) * pageSize).map((row, offset) => {
            const index = page * pageSize + offset;
            return (
              <div key={row.item.path} className="flex items-start gap-2.5 border-b border-hairline py-3 last:border-0">
                {review && !!row.draft && <input type="checkbox" checked={row.include}
                  className="mt-0.5 h-[15px] w-[15px] flex-none" aria-label={'采用 ' + row.item.name}
                  onChange={e => update(index, { include: e.target.checked })} />}
                <FileGlyph item={row.item} size={17} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <strong className="min-w-0 flex-1 truncate font-medium" title={row.item.path}>{row.item.name}</strong>
                    {done && <span className="text-[12px] text-ink-muted">{row.saved ? ai ? '已保存' : '已清空' : row.error ? '失败' : '已跳过'}</span>}
                  </div>
                  {row.original && <p className="truncate text-[12px] text-ink-muted" title={row.original}>原备注 · {row.original}</p>}
                  {row.error && <p className="mt-1 text-[12px] text-status-danger">{row.error}</p>}
                  {done && row.error && row.draft && <p className="mt-1 select-text break-words text-[12px]">候选备注 · {row.draft}</p>}
                  {ai && !ready && !done && (row.draft || (review && !row.error)) && (
                    <input type="text" aria-label={'候选备注 ' + row.item.name} value={row.draft}
                      disabled={busy} maxLength={row.item.dir ? 200 : 2000} placeholder="尚未生成，可直接填写"
                      onChange={e => update(index, { draft: e.target.value, include: true })}
                      className="mt-1.5 h-9 w-full rounded-[8px] border border-border-subtle bg-elevated px-2.5 text-[13px] text-ink outline-none focus:border-accent-border focus:shadow-[0_0_0_3px_var(--accent-subtle)]" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-hairline px-5 py-3">
          {rows.length > pageSize && (
            <div className="mr-auto flex items-center gap-1 text-[12px] text-ink-muted">
              <Button size="xs" disabled={!page} onClick={() => setPage(page - 1)}>上一页</Button>
              {page + 1} / {Math.ceil(rows.length / pageSize)}
              <Button size="xs" disabled={(page + 1) * pageSize >= rows.length} onClick={() => setPage(page + 1)}>下一页</Button>
            </div>
          )}
          {phase === 'generating' && <Button onClick={() => {
            stopped.current = true;
            rpc('cancel').catch(() => {});
          }}>停止生成</Button>}
          {!busy && <Button onClick={close} variant={done ? 'primary' : 'secondary'}>{done ? '完成' : '取消'}</Button>}
          {ready && ai && <Button variant="primary" onClick={generate}>开始生成</Button>}
          {review && rows.some(row => !row.draft) && <Button onClick={generate}>生成剩余项</Button>}
          {(review || (ready && !ai)) && <Button variant="primary" disabled={!pending.length} onClick={save}>
            {ai ? '保存所选 ' + pending.length + ' 项' : '确认清空 ' + pending.length + ' 条'}
          </Button>}
          {phase === 'saving' && <span className="text-[12px] text-ink-muted">保存中…</span>}
        </footer>
      </div>
    </dialog>
  );
}
