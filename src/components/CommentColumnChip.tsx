import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Columns } from '@phosphor-icons/react';
import { onHostEvent, rpc } from '@/bridge';
import { cn, SPRING_SNAPPY } from '@/lib/utils';
import { leafName } from '@/utils/paths';
import { Button } from './ui/button';

type ColumnAction = 'Enable' | 'Disable';
const dismissed = new Set<string>();
const knownEnabled = new Set<string>();

export function CommentColumnChip({ path, onError, quick = false }: {
  path: string; onError: (error: Error) => void; quick?: boolean;
}) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const key = path.toLowerCase();
  const requestId = useRef(0);
  const changing = useRef(false);

  function applyState(state: boolean | null) {
    setEnabled(state);
    if (state === true) {
      knownEnabled.add(key);
      dismissed.delete(key);
      dialog.current?.close();
    } else if (state === false) {
      knownEnabled.delete(key);
    }
  }

  useEffect(() => {
    function check() {
      if (changing.current) return;
      const id = ++requestId.current;
      rpc<boolean | null>('commentColumn', { path, value: 'Check' })
        .then((state) => {
          if (id !== requestId.current) return;
          applyState(state);
          const needsPrompt = state === false || (state === null && !quick && !knownEnabled.has(key));
          if (needsPrompt && !dismissed.has(key) && !document.querySelector('dialog[open]')) {
            dialog.current?.showModal();
          }
        })
        .catch(() => {
          if (id === requestId.current) setEnabled(null);
        });
    }

    check();
    const off = onHostEvent((data) => {
      if (data.event === 'activate') check();
    });
    return () => {
      requestId.current++;
      off();
    };
  }, [path, quick]);

  async function trigger(action: ColumnAction) {
    if (changing.current) return;
    changing.current = true;
    const id = ++requestId.current;
    setBusy(true);
    try {
      const state = await rpc<boolean | null>('commentColumn', { path, value: action });
      if (id === requestId.current) {
        applyState(state);
        if (action === 'Disable') dismissed.add(key);
      }
    } catch (err: any) {
      if (id === requestId.current) {
        setEnabled(null);
        onError(err);
      }
    } finally {
      changing.current = false;
      if (id === requestId.current) setBusy(false);
    }
  }

  const action: ColumnAction = enabled ? 'Disable' : 'Enable';
  const statusText = busy
    ? '读取中…'
    : enabled === null
    ? '资源管理器备注列'
    : enabled
    ? '备注列已开启'
    : '备注列未开启';
  const ctaText = action === 'Enable' ? '开启' : '关闭';
  const titleText =
    action === 'Enable'
      ? '在资源管理器中切换为详细信息视图并开启「备注」列'
      : '在资源管理器中关闭当前目录的「备注」列';

  return (
    <>
    <dialog
      ref={dialog}
      aria-labelledby="column-title"
      onCancel={() => dismissed.add(key)}
      className="folio-dialog m-auto w-[min(394px,92vw)] rounded-[16px] border border-border-subtle bg-canvas p-5 text-ink shadow-lg"
    >
      <h2 id="column-title" className="flex items-center gap-2 text-[16px] font-semibold">
        <Columns size={19} />开启资源管理器备注列？
      </h2>
      <p className="mt-3 mb-4 text-[13px] leading-relaxed text-ink-secondary [overflow-wrap:anywhere]">
        {quick ? '上级目录未显示备注列。开启后可直接查看这个文件夹的备注。' :
          enabled === false ? '「' + leafName(path) + '」未显示备注列。开启后可在列表中直接查看子文件夹的备注。' :
          '尚未检测到「' + leafName(path) + '」的资源管理器窗口。确认后将打开这个目录并显示备注列。'}
        仅此目录会切换到详细信息视图。
      </p>
      <div className="flex justify-end gap-2">
        <Button onClick={() => { dismissed.add(key); dialog.current?.close(); }}>暂不开启</Button>
        <Button variant="primary" onClick={() => {
          dialog.current?.close();
          dismissed.add(key);
          trigger('Enable');
        }}>{enabled === null ? '打开并开启' : '开启备注列'}</Button>
      </div>
    </dialog>
    {!quick && <motion.button
      type="button"
      disabled={busy}
      whileTap={busy ? undefined : { scale: 0.97 }}
      transition={SPRING_SNAPPY}
      title={titleText}
      aria-label={`${statusText}，点击${ctaText}`}
      onClick={() => trigger(action)}
      className="inline-flex h-[31px] items-center gap-1.5 rounded-[8px] border border-border-subtle bg-elevated pl-2.5 pr-1 text-[12px] text-ink-secondary shadow-xs transition-colors duration-150 hover:border-border-strong hover:text-ink disabled:opacity-45"
    >
      {enabled === null ? (
        <Columns size={13} aria-hidden="true" className="text-ink-muted" />
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            'h-1.5 w-1.5 flex-none rounded-full',
            enabled ? 'bg-status-ok' : 'bg-status-warn'
          )}
        />
      )}
      <span className="cq-col-label whitespace-nowrap">{statusText}</span>
      <span
        className={cn(
          'rounded-[6px] px-2 py-0.5 text-[11px] font-semibold',
          enabled === true
            ? 'bg-status-ok-bg text-status-ok'
            : 'bg-accent text-accent-ink'
        )}
      >
        <span className="cq-col-short">备注列 · </span>{ctaText}
      </span>
    </motion.button>}
    </>
  );
}
