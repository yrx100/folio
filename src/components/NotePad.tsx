// SPDX-License-Identifier: MPL-2.0
import { Sparkle, StopCircle } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';

interface NotePadProps {
  id: string;
  label: string;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  placeholder?: string;
  disabled: boolean;
  limit: number;
  onChange: (next: string) => void;
  onSubmit: () => void;
  onGenerate?: () => void;
  onStop?: () => void;
  aiLabel?: string;
}

export function NotePad({
  id, label, inputRef, value, placeholder, disabled, limit, onChange, onSubmit,
  onGenerate, onStop, aiLabel = 'AI 拟稿',
}: NotePadProps) {
  return (
    <div className="note-pad">
      <textarea id={id} ref={inputRef} value={value} maxLength={limit} disabled={disabled}
        aria-label={label} placeholder={placeholder} rows={4}
        onChange={event => onChange(event.target.value)}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.ctrlKey && (event.key === 'Enter' || event.key.toLowerCase() === 's')) {
            event.preventDefault();
            event.stopPropagation();
            if (!disabled && value.length <= limit) onSubmit();
          }
        }} />
      <div className="pad-footer">
        {onStop ? (
          <Button size="xs" variant="ai" onClick={onStop}><StopCircle size={15} />取消生成</Button>
        ) : onGenerate ? (
          <Button size="xs" variant="ai" disabled={disabled} onClick={onGenerate}>
            <Sparkle weight="duotone" size={15} />{aiLabel}
          </Button>
        ) : null}
        <span className={cn('note-limit', value.length >= limit * .9 && 'near-limit')}>{value.length} / {limit}</span>
      </div>
    </div>
  );
}
