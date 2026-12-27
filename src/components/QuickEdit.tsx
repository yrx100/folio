import { useEffect, useRef, useState } from 'react';
import { ArrowCounterClockwise, Check, GearSix, HardDrive } from '@phosphor-icons/react';
import { rpc } from '@/bridge';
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
  const { root, dir } = boot;
  const [original, setOriginal] = useState('');
  const [text, setText] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [readAttempt, setReadAttempt] = useState(0);
  const [working, setWorking] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [modelDirty, setModelDirty] = useState(false);
  const discard = useDiscardPrompt();
  const [error, setError] = useState('');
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
    rpc('dirty', { value: dirty ? '1' : '0' }).catch(() => {});
  }, [dirty]);

  async function requestClose() {
    if (working === 'saving') return;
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

  async function handleSave() {
    if (working || !loaded || text.length > limit) return;
    setWorking('saving');
    setError('');
    try {
      const saved = await rpc<string>('save', { path: root, original, value: text });
      setOriginal(saved);
      setText(saved);
      await rpc('close');
    } catch (err: any) {
      setError(err.message || String(err));
      setWorking('');
    }
  }

  const busy = Boolean(working);
  return (
    <div className="quick-shell">
      {dir && <CommentColumnChip path={root} quick onError={err => setError(err.message)} />}
      {discard.prompt}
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
              <h1 title={item.name} className="truncate">{item.name}</h1>
              <div className="quick-path" title={root}>
                <span>{label}</span><span className="truncate">{root}</span>
              </div>
            </div>
          </div>
          <NotePad id="quick-note-box" label="备注内容" value={text} inputRef={textareaRef}
            placeholder={dir ? '写下这个文件夹的用途…' : '记录用途、版本或下次要做的事…'}
            onChange={setText} limit={limit} disabled={!loaded || busy}
            onSubmit={handleSave} onGenerate={startAi}
            onStop={working === 'generating' ? () => rpc('cancel') : undefined} />
          {error ? <div role="alert" className="form-error">
            {error}
            {!loaded && <Button size="xs" onClick={() => setReadAttempt(n => n + 1)}>重新读取</Button>}
          </div> : (
            <div role="status" className="note-storage">
              <HardDrive size={15} />
              {!loaded ? '正在读取备注…' : working === 'generating' ? '正在拟稿，确认保存后才会写入…' : working === 'saving' ? '正在保存…'
                : dir ? '保存后，可在上级目录的「备注」列查看。' : '文件备注仅保存在这台电脑上。'}
            </div>
          )}
          <div className="quick-actions">
            {beforeAi !== null ? (
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => {
                setText(beforeAi);
                setBeforeAi(null);
                textareaRef.current?.focus();
              }}><ArrowCounterClockwise size={14} />撤销拟稿</Button>
            ) : <span><kbd>Ctrl</kbd> + <kbd>Enter</kbd> 保存</span>}
            <Button disabled={working === 'saving'} onClick={requestClose}>取消</Button>
            <Button variant="primary" disabled={!loaded || busy || text.length > limit} onClick={handleSave}>
              <Check weight="bold" size={15} />保存备注
            </Button>
          </div>
        </main>
      )}
    </div>
  );
}
