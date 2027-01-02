// SPDX-License-Identifier: MPL-2.0
import { useEffect, useRef, useState } from 'react';
import { ArrowCounterClockwise, Check, FolderSimple, GearSix, HardDrive, NotePencil } from '@phosphor-icons/react';
import { onHostEvent, rpc } from '@/bridge';
import { BootPayload, ModelProfiles } from '@/types';
import { classifyEntry, leafName } from '@/utils/paths';
import { NotePad } from './NotePad';
import folder from '@/assets/folio.webp';
import { FileGlyph } from './FileGlyph';
import { ModelSettingsForm } from './ModelSettingsForm';
import { CommentColumnChip } from './CommentColumnChip';
import { TitleBar, Wordmark } from './TitleBar';
import { Button } from './ui/button';
import { useDiscardPrompt } from './ui/discard-prompt';

export function QuickEdit({ boot }: { boot: BootPayload }) {
  const [target, setTarget] = useState(boot);
  return <QuickEditor key={target.root} boot={target} onSwitch={setTarget} />;
}

function QuickEditor({ boot, onSwitch }: { boot: BootPayload; onSwitch: (target: BootPayload) => void }) {
  const { root, dir, parent } = boot;
  const [currentFolder, setCurrentFolder] = useState(boot.currentFolder);
  const [pending, setPending] = useState<string | null>(null);
  const switchDialog = useRef<HTMLDialogElement>(null);
  const [original, setOriginal] = useState('');
  const [text, setText] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [readAttempt, setReadAttempt] = useState(0);
  const [working, setWorking] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [modelDirty, setModelDirty] = useState(false);
  const discard = useDiscardPrompt();
  const [error, setError] = useState('');
  const [columnError, setColumnError] = useState('');
  const [beforeAi, setBeforeAi] = useState<string | null>(null);
  const resumeAi = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const item = { name: leafName(root), path: root, dir, link: false };
  const limit = dir ? 200 : 2000;
  const { label } = classifyEntry(item);

  useEffect(() => {
    setError('');
    rpc<Record<string, string | null>>('notes', { path: root, paths: [root] })
      .then((res) => {
        if (res[root] == null) throw new Error('无法读取此项备注。');
        setOriginal(res[root]!);
        setText(res[root]!);
        setLoaded(true);
      })
      .catch((err) => setError(err.message));
  }, [root, readAttempt]);

  const dirty = original !== text || modelDirty;
  useEffect(() => {
    const off = onHostEvent(data => {
      if (data.event !== 'quickTarget') return;
      setCurrentFolder(data.currentFolder);
      setPending(data.path);
      if (!data.path && !document.querySelector('dialog[open]')) textareaRef.current?.focus();
    });
    rpc('quickReady').catch(err => setError(err.message));
    return off;
  }, []);

  function cancelSwitch(path: string) {
    setPending(previous => previous === path ? null : previous);
    rpc('cancelSwitch', { path }).catch(err => setError(err.message));
  }

  async function changeTarget(path: string, save: boolean) {
    setWorking('switching');
    setError('');
    try {
      if (save) await saveDraft();
      onSwitch(await rpc<BootPayload>('switchQuick', { path }));
    } catch (err: any) {
      cancelSwitch(path);
      setError(err.message);
      setWorking('');
    }
  }

  useEffect(() => {
    const dialog = switchDialog.current!;
    if (!pending) {
      dialog.close();
      return;
    }
    if (working) return;
    // Finish the current confirmation before showing another modal.
    const other = document.querySelector('dialog[open]:not(.quick-switch)');
    const proceed = () => {
      if (dirty) {
        if (!dialog.open) dialog.showModal();
      } else changeTarget(pending, false);
    };
    if (!other) { proceed(); return; }
    other.addEventListener('close', proceed, { once: true });
    return () => other.removeEventListener('close', proceed);
  }, [pending, dirty, working]);

  useEffect(() => {
    rpc('dirty', { value: dirty ? '1' : '0' }).catch(() => {});
  }, [dirty]);

  async function requestClose() {
    if (working === 'saving' || working === 'switching') return;
    if (dirty && !await discard.ask('关闭窗口后，尚未保存的修改会丢失。')) return;
    rpc('close', { value: 'confirmed' }).catch(err => setError(err.message));
  }

  async function backToEditor() {
    if (modelDirty && !await discard.ask('模型设置尚未保存。返回后，这些修改会丢失。')) return;
    resumeAi.current = false;
    setModelDirty(false);
    setShowSettings(false);
  }

  useEffect(() => {
    if (!loaded || showSettings || document.querySelector('dialog[open]')) return;
    textareaRef.current?.focus();
    textareaRef.current?.select();
  }, [loaded, showSettings]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing && !document.querySelector('dialog[open]')) {
        e.preventDefault();
        if (showSettings) backToEditor();
        else requestClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showSettings, dirty, modelDirty, working]);

  async function generate() {
    if (working) return;
    setWorking('generating');
    setError('');
    try {
      const suggestion = await rpc<string>('suggest', { path: root });
      if (!suggestion.trim()) throw new Error('没有生成有效的备注。');
      if (suggestion.length > limit) throw new Error('生成的备注超过长度限制。');
      setBeforeAi(originalDraft => originalDraft ?? text);
      setText(suggestion);
      requestAnimationFrame(() => textareaRef.current?.focus());
    } catch (err: any) {
      setError(err.message || String(err));
    } finally {
      setWorking('');
    }
  }

  async function startAi() {
    if (working || !loaded) return;
    setWorking('checking');
    try {
      const profile = await rpc<ModelProfiles>('getSettings');
      if (profile.ready) await generate();
      else {
        resumeAi.current = true;
        setShowSettings(true);
      }
    } catch (err: any) {
      setError(err.message || String(err));
    } finally {
      setWorking('');
    }
  }

  async function saveDraft() {
    const saved = await rpc<string>('save', { path: root, original, value: text });
    setOriginal(saved);
    setText(saved);
  }

  async function handleSave() {
    if (working || !loaded || text.length > limit) return;
    setWorking('saving');
    setError('');
    try {
      await saveDraft();
      if (await rpc('close', { value: 'saved' }) === false) setWorking('');
    } catch (err: any) {
      setError(err.message || String(err));
      setWorking('');
    }
  }

  const busy = Boolean(working);
  return (
    <div className="quick-shell">
      {discard.prompt}
      <dialog ref={switchDialog} className="folio-dialog prompt-dialog quick-switch" aria-labelledby="switch-title"
        onCancel={e => { e.preventDefault(); if (pending && !busy) cancelSwitch(pending); }}>
        <div className="dialog-icon warning"><NotePencil size={25} weight="duotone" /></div>
        <h2 id="switch-title">{modelDirty ? '放弃未保存的修改？' : '是否保存对「' + item.name + '」的修改？'}</h2>
        <p>即将切换到「{pending}」。{modelDirty && '切换会放弃未保存的模型设置和备注。'}</p>
        <footer>
          <Button disabled={busy} onClick={() => pending && cancelSwitch(pending)}>取消</Button>
          <Button disabled={busy} onClick={() => pending && changeTarget(pending, false)}>不保存</Button>
          {!modelDirty && <Button variant="primary" disabled={busy || !loaded || text.length > limit}
            onClick={() => pending && changeTarget(pending, true)}>{busy ? '保存中…' : '保存并切换'}</Button>}
        </footer>
      </dialog>
      <TitleBar quick onClose={requestClose} rightSlot={!showSettings && (
        <Button variant="icon" size="xs" title="模型设置" aria-label="模型设置" disabled={busy}
          onClick={() => setShowSettings(true)}><GearSix size={17} /></Button>
      )}>
        <Wordmark compact />
        <span className="quick-caption">{showSettings ? '模型设置' : '快捷备注'}</span>
      </TitleBar>

      {showSettings ? (
        <main className="quick-models">
          <h1 className="sr-only">模型设置</h1>
          <ModelSettingsForm
            onCancel={backToEditor}
            onDirtyChange={setModelDirty}
            onSave={profiles => {
              setModelDirty(false);
              setShowSettings(false);
              if (resumeAi.current) {
                resumeAi.current = false;
                if (profiles.ready) generate();
                else setError('请先配置模型 API Key。');
              }
            }}
          />
        </main>
      ) : (
        <main className="quick-editor">
          <div className="note-identity">
            {item.dir ? <img src={folder} alt="" draggable={false} /> : <FileGlyph item={item} size={25} framed />}
            <div>
              <div className="quick-name">
                <h1 title={item.name} className="truncate">{item.name}</h1>
                {dir && parent && <CommentColumnChip path={root} parent={parent}
                  disabled={busy || !loaded} onError={err => setColumnError(err.message)}
                  onToggle={() => setColumnError('')} />}
              </div>
              <div className="quick-path" title={root}>
                <span>{dir ? currentFolder ? '当前文件夹' : '选中的文件夹' : label}</span><span className="truncate">{root}</span>
              </div>
            </div>
          </div>
          <NotePad id="quick-note-box" label="备注内容" value={text} inputRef={textareaRef}
            placeholder={dir ? '写下这个文件夹的用途…' : '记录用途、版本或下次要做的事…'}
            onChange={setText} limit={limit} disabled={!loaded || busy}
            onSubmit={handleSave} onGenerate={startAi}
            onStop={working === 'generating' ? () => rpc('cancel') : undefined} />
          {(error || columnError) && <div role="alert" className="form-error">
            {error || columnError}
            {!loaded && <Button size="xs" onClick={() => setReadAttempt(n => n + 1)}>重新读取</Button>}
          </div>}
          {!error && !columnError && (dir && parent && loaded && !busy ? (
            <div className="note-storage column-hint" title={parent}>
              <FolderSimple size={16} weight="duotone" />
              <span>在上级目录「</span>
              <span className="column-parent truncate">{parent.endsWith('\\') ? parent : leafName(parent)}</span>
              <span>」的备注列查看</span>
            </div>
          ) : (
            <div role="status" className="note-storage">
              <HardDrive size={15} />
              {!loaded ? '正在读取备注…' : working === 'generating' ? '正在拟稿，确认保存后才会写入…' : working === 'saving' ? '正在保存…'
                : working === 'checking' ? '正在读取模型设置…' : working === 'switching' ? '正在切换…'
                : dir ? '根目录没有上级目录，可在 Folio 中查看备注。' : '文件备注仅保存在这台电脑上。'}
            </div>
          ))}
          <div className="quick-actions">
            {beforeAi !== null ? (
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => {
                setText(beforeAi);
                setBeforeAi(null);
                textareaRef.current?.focus();
              }}><ArrowCounterClockwise size={14} />撤销拟稿</Button>
            ) : <span><kbd>Ctrl</kbd> + <kbd>Enter</kbd> 保存</span>}
            <Button disabled={working === 'saving' || working === 'switching'} onClick={requestClose}>取消</Button>
            <Button variant="primary" disabled={!loaded || busy || text.length > limit} onClick={handleSave}>
              <Check weight="bold" size={15} />保存备注
            </Button>
          </div>
        </main>
      )}
    </div>
  );
}
