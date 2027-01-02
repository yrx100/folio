// SPDX-License-Identifier: MPL-2.0
import React, { useEffect, useState } from 'react';
import { ArrowCounterClockwise, Check, CheckCircle, Eye, EyeSlash, ShieldCheck } from '@phosphor-icons/react';
import { rpc } from '@/bridge';
import { ModelProfiles, ServiceId } from '@/types';
import { Button } from './ui/button';
import { useDiscardPrompt } from './ui/discard-prompt';

interface ModelSettingsFormProps {
  onSave: (profiles: ModelProfiles) => void;
  onCancel?: () => void;
  onDirtyChange: (dirty: boolean) => void;
}

const PROVIDERS: { id: ServiceId; title: string; desc: string }[] = [
  { id: 'deepseek', title: 'DeepSeek', desc: '官方默认接口' },
  { id: 'custom', title: '自定义接口', desc: 'OpenAI Chat Completions 兼容' },
];

export function ModelSettingsForm({ onSave, onCancel, onDirtyChange }: ModelSettingsFormProps) {
  const [data, setData] = useState<ModelProfiles | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [service, setService] = useState<ServiceId>('deepseek');
  const [url, setUrl] = useState('');
  const [model, setModel] = useState('');
  const [prompt, setPrompt] = useState('');
  const [restored, setRestored] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [clearKey, setClearKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const discard = useDiscardPrompt();
  const serviceEdited = !!data && (data.profiles[service].url !== url ||
    data.profiles[service].model !== model || !!apiKey || clearKey);
  const dirty = !!data && (serviceEdited || data.active !== service || data.prompt !== prompt);

  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);

  async function changeService(next: ServiceId) {
    if (!data || next === service) return;
    if (serviceEdited && !await discard.ask('当前服务的模型或密钥尚未保存。切换服务会放弃这些修改。')) return;
    selectService(next, data);
  }

  function selectService(next: ServiceId, source: ModelProfiles) {
    setRestored(false);
    setSaved(false);
    setService(next);
    setUrl(source.profiles[next].url);
    setModel(source.profiles[next].model);
    setApiKey('');
    setShowKey(false);
    setClearKey(false);
    setError('');
  }

  useEffect(() => {
    setError('');
    rpc<ModelProfiles>('getSettings')
      .then((profiles) => {
        setData(profiles);
        setPrompt(profiles.prompt);
        selectService(profiles.active, profiles);
      })
      .catch((err) => setError(err.message));
  }, [attempt]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !data || !model.trim() || !url.trim() || !prompt.trim()) return;
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const updated = await rpc<ModelProfiles>('settings', {
        provider: service,
        url,
        model,
        prompt,
        key: clearKey ? '' : apiKey || null,
      });
      setData(updated);
      setPrompt(updated.prompt);
      setRestored(false);
      selectService(updated.active, updated);
      setSaved(true);
      onSave(updated);
    } catch (err: any) {
      setError(err.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  async function resetPrompt() {
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const updated = await rpc<ModelProfiles>('resetPrompt');
      setData(updated);
      setPrompt(updated.defaultPrompt);
      setRestored(true);
    } catch (err: any) {
      setError(err.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  const hasSavedKey = Boolean(data?.profiles[service].hasKey && data.profiles[service].url === url);

  const valid = data && url.trim() && model.trim() && prompt.trim();
  return (
    <form className="model-form" onSubmit={handleSave} onChange={() => setSaved(false)}>
      <div className="model-scroll">
        <fieldset disabled={busy || !data} className="provider-field">
          <legend>模型服务</legend>
          <div className="provider-options">
            {PROVIDERS.map(provider => {
              const selected = service === provider.id;
              return (
                <label key={provider.id}>
                  <input type="radio" name="provider" value={provider.id} checked={selected}
                    onChange={() => changeService(provider.id)} />
                  <span>
                    <strong>{provider.title}</strong>
                    <small>{provider.desc}</small>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <div className="model-row">
          <label className="model-field" htmlFor="model-url">
            <span>接口地址</span>
            <input id="model-url" value={url} disabled={!data || busy} spellCheck={false}
              readOnly={service === 'deepseek'} placeholder="https://…/v1/chat/completions"
              onChange={e => { setUrl(e.target.value); setClearKey(false); }} />
          </label>
          <label className="model-field" htmlFor="model-name">
            <span>模型名称</span>
            <input id="model-name" list={service === 'deepseek' ? 'ds-models' : undefined} disabled={!data || busy}
              value={model} spellCheck={false} placeholder="填写模型 ID" onChange={e => setModel(e.target.value)} />
            <datalist id="ds-models">
              <option value="deepseek-chat" />
              <option value="deepseek-reasoner" />
              <option value="deepseek-flash" />
              <option value="deepseek-v4-pro" />
            </datalist>
          </label>
        </div>
        <div className="model-field">
          <div className="model-field-top">
            <label htmlFor="model-key">API Key</label>
            {hasSavedKey && (
              <label className="remove-key">
                <input type="checkbox" disabled={busy} checked={clearKey} onChange={e => setClearKey(e.target.checked)} />
                清除已保存的密钥
              </label>
            )}
          </div>
          <div className="key-field">
            <input id="model-key" autoComplete="off" spellCheck={false} type={showKey ? 'text' : 'password'}
              value={clearKey ? '' : apiKey} disabled={busy || clearKey || !data}
              placeholder={clearKey ? '保存后将清除该服务的密钥' : hasSavedKey ? '密钥已加密保存，留空沿用'
                : service === 'deepseek' ? '输入 DeepSeek API Key' : '本地服务如无需密钥，可留空'}
              onChange={e => setApiKey(e.target.value)} />
            <Button variant="icon" size="xs" disabled={busy || clearKey}
              title={showKey ? '隐藏密钥' : '显示密钥'} aria-label={showKey ? '隐藏密钥' : '显示密钥'}
              onClick={() => setShowKey(v => !v)}>
              {showKey ? <EyeSlash size={17} /> : <Eye size={17} />}
            </Button>
          </div>
        </div>
        <div className="model-field">
          <div className="model-field-top">
            <label htmlFor="model-prompt">备注提示词 <small>{prompt === data?.defaultPrompt ? '内置' : '自定义'}</small></label>
            <Button variant="ghost" size="xs" disabled={busy || !data || (prompt === data.defaultPrompt && data.prompt === data.defaultPrompt)}
              title="立即还原并保存内置提示词，保留其他模型设置" onClick={resetPrompt}>
              <ArrowCounterClockwise size={14} />还原内置提示词
            </Button>
          </div>
          <textarea id="model-prompt" value={prompt} maxLength={4000} rows={4} disabled={busy || !data}
            onChange={e => { setPrompt(e.target.value); setRestored(false); }} />
          <div className="prompt-info">
            <span role="status">{restored ? '已还原并保存内置提示词' : prompt.trim() ? '单条、批量和快捷备注共用此提示词。' : '请输入提示词或还原内置提示词。'}</span>
            <span>{prompt.length} / 4000</span>
          </div>
        </div>
        <div className="privacy-hint">
          <ShieldCheck size={18} weight="duotone" />
          <p>密钥由 Windows 加密保存。使用 AI 拟稿时，所选服务会收到文件名、目录结构、已有备注和部分可读文件的摘录。</p>
        </div>
      </div>
      {error && <div role="alert" className="form-error">
        {error}
        {!data && <Button size="xs" onClick={() => setAttempt(n => n + 1)}>重新读取</Button>}
      </div>}
      <footer className="model-actions">
        {dirty ? <span role="status" className="unsaved-settings">有未保存的修改</span>
          : saved && <span role="status"><CheckCircle size={16} weight="fill" />已保存配置</span>}
        {onCancel && <Button onClick={onCancel} disabled={busy}>返回</Button>}
        <Button type="submit" variant="primary" disabled={busy || !valid}>
          <Check size={16} weight="bold" />保存模型设置
        </Button>
      </footer>
      {discard.prompt}
    </form>
  );
}
