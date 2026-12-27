import { useEffect, useRef, useState } from 'react';
import { Columns } from '@phosphor-icons/react';
import { onHostEvent, rpc } from '@/bridge';
import { leafName } from '@/utils/paths';
import { Button } from './ui/button';

type ColumnAction = 'Enable' | 'Disable';
const dismissed = new Set<string>();
const knownEnabled = new Set<string>();
let quietSession = false;

export function CommentColumnChip({ path, onError, quick = false }: {
  path: string; onError: (error: Error) => void; quick?: boolean;
}) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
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
          const needsPrompt = state === false || (state === null && !quick && !knownEnabled.has(key));
          if (needsPrompt && !quietSession && !dismissed.has(key) && !document.querySelector('dialog[open]')) {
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

  function dismiss() {
    dismissed.add(key);
    if (quiet) quietSession = true;
    dialog.current?.close();
  }

  return (
    <>
      <dialog ref={dialog} aria-labelledby="column-title" onCancel={dismiss}
        className="folio-dialog prompt-dialog column-prompt">
        <div className="dialog-icon"><Columns size={25} weight="duotone" /></div>
        <h2 id="column-title">在资源管理器中显示备注？</h2>
        <p>{quick ? '开启上级目录的「备注」列，就能在资源管理器中看到这个文件夹的备注。'
          : enabled === false ? '为「' + leafName(path) + '」开启「备注」列，直接查看子文件夹的备注。'
          : '将打开「' + leafName(path) + '」并显示「备注」列，方便查看子文件夹的备注。'}
          仅{quick ? '上级目录' : '此目录'}会切换到详细信息视图。
        </p>
        {!quick && (
          <label className="quiet-session">
            <input type="checkbox" checked={quiet} onChange={e => setQuiet(e.target.checked)} />
            本次使用不再自动询问
          </label>
        )}
        <footer>
          <Button onClick={dismiss}>暂不开启</Button>
          <Button variant="primary" onClick={() => {
            dismiss();
            trigger('Enable');
          }}>{enabled === null ? '打开并开启' : '开启备注列'}</Button>
        </footer>
      </dialog>
      {!quick && (
        <button type="button" disabled={busy} title={titleText} className="column-status"
          aria-label={statusText + '，点击' + ctaText} aria-pressed={Boolean(enabled)}
          onClick={() => trigger(action)}>
          <Columns size={16} weight="duotone" />
          <span>{statusText}</span>
          <span className="short-label">{busy ? '读取中' : '备注列'}</span>
          <i aria-hidden="true" />
        </button>
      )}
    </>
  );
}
