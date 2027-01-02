// SPDX-License-Identifier: MPL-2.0
import { useEffect, useRef, useState } from 'react';
import { NotePencil } from '@phosphor-icons/react';
import { Button } from './button';

export function useDiscardPrompt() {
  const dialog = useRef<HTMLDialogElement>(null);
  const decision = useRef<((discard: boolean) => void) | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => () => { decision.current?.(false); }, []);

  function ask(text = '当前备注尚未保存。离开后，这次修改会丢失。') {
    if (!dialog.current || decision.current) return Promise.resolve(false);
    setMessage(text);
    return new Promise<boolean>(resolve => {
      decision.current = resolve;
      dialog.current!.showModal();
    });
  }

  function finish(discard: boolean) {
    dialog.current?.close();
    decision.current?.(discard);
    decision.current = null;
  }

  const prompt = (
    <dialog className="folio-dialog prompt-dialog" ref={dialog} aria-label="放弃修改"
      onCancel={event => { event.preventDefault(); finish(false); }}>
      <div className="dialog-icon warning"><NotePencil size={25} weight="duotone" /></div>
      <h2>放弃这次修改？</h2>
      <p>{message}</p>
      <footer>
        <Button onClick={() => finish(false)}>继续编辑</Button>
        <Button variant="danger" onClick={() => finish(true)}>放弃修改</Button>
      </footer>
    </dialog>
  );
  return { ask, prompt };
}
