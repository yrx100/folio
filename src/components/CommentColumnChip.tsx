// SPDX-License-Identifier: MPL-2.0
import { useEffect, useRef, useState } from 'react';
import { CircleNotch, Columns, Sparkle } from '@phosphor-icons/react';
import { onHostEvent, rpc } from '@/bridge';
import { leafName } from '@/utils/paths';
import { Button } from './ui/button';

type ColumnAction = 'Enable' | 'Disable';
const dismissed = new Set<string>();
const knownEnabled = new Set<string>();
let quietSession = false;

export function CommentColumnChip({ path, onError, onToggle, parent, disabled }: {
  path: string; onError: (error: Error) => void; onToggle?: () => void; parent?: string; disabled?: boolean;
}) {
  const quick = !!parent;
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [quiet, setQuiet] = useState(false);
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
          setChecked(true);
          const needsPrompt = !quick && (state === false || (state === null && !knownEnabled.has(key)));
          if (needsPrompt && !quietSession && !dismissed.has(key) && !document.querySelector('dialog[open]')) {
            dialog.current?.showModal();
          }
        })
        .catch(() => {
          if (id === requestId.current) {
            setEnabled(null);
            setChecked(true);
          }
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
    setCelebrate(false);
    try {
      const state = await rpc<boolean | null>('commentColumn', { path, value: action });
      if (id === requestId.current) {
        applyState(state);
        setCelebrate(action === 'Enable' && state === true);
        if (action === 'Disable') dismissed.add(key);
        onToggle?.();
      }
    } catch (err: any) {
      if (id === requestId.current) onError(err);
    } finally {
      changing.current = false;
      if (id === requestId.current) setBusy(false);
    }
  }

  const action: ColumnAction = enabled ? 'Disable' : 'Enable';
  const target = parent ? '上级目录「' + parent + '」' : '「' + path + '」';
  const progress = !checked ? '读取中…' : busy ? (enabled ? '关闭中…' : '开启中…') : '';
  // This switch reflects visibility in an open Explorer view. A closed view
  // has no visible column, and enabling it opens the target folder first.
  const titleText = progress || (enabled === null
    ? '将打开' + target + '并在详细信息视图中开启备注列'
    : enabled ? '关闭' + target + '的备注列' : '在' + target + '的详细信息视图中开启备注列');

  function dismiss() {
    dismissed.add(key);
    if (quiet) quietSession = true;
    dialog.current?.close();
  }

  return (
    <>
      {!quick && <dialog ref={dialog} aria-labelledby="column-title" onCancel={dismiss}
        className="folio-dialog prompt-dialog column-prompt">
        <div className="dialog-icon"><Columns size={25} weight="duotone" /></div>
        <h2 id="column-title">在资源管理器中显示备注？</h2>
        <p>{enabled === false ? '为「' + leafName(path) + '」开启「备注」列，直接查看子文件夹的备注。'
          : '将打开「' + leafName(path) + '」并显示「备注」列，方便查看子文件夹的备注。'}
          仅此目录会切换到详细信息视图。
        </p>
        <label className="quiet-session">
          <input type="checkbox" checked={quiet} onChange={e => setQuiet(e.target.checked)} />
          本次使用不再自动询问
        </label>
        <footer>
          <Button onClick={dismiss}>暂不开启</Button>
          <Button variant="primary" onClick={() => {
            dismiss();
            trigger('Enable');
          }}>{enabled === null ? '打开并开启' : '开启备注列'}</Button>
        </footer>
      </dialog>}
      <button type="button" className="column-status" role="switch" title={titleText}
        aria-checked={enabled === true} aria-busy={Boolean(progress)} aria-description={titleText}
        disabled={disabled || Boolean(progress)} onClick={() => trigger(action)}>
        资源管理器备注列
        <span className="column-track" aria-hidden="true">
          <span className="column-state">{progress ? <CircleNotch size={15} weight="bold" /> : enabled ? '开' : '关'}</span>
          <span className="column-paper">
            <span className="column-sheet" />
          </span>
          {celebrate && <Sparkle className="column-glint" size={14} weight="fill"
            onAnimationEnd={() => setCelebrate(false)} />}
        </span>
      </button>
    </>
  );
}
