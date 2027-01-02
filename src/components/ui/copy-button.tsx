// SPDX-License-Identifier: MPL-2.0
import { useEffect, useState } from 'react';
import { Check, Copy, WarningCircle } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { Button } from './button';

interface CopyButtonProps {
  value: string;
  label?: string;
  className?: string;
}

export function CopyButton({ value, label = '复制完整路径', className }: CopyButtonProps) {
  const [result, setResult] = useState<{ value: string; ok: boolean } | null>(null);
  const status = result?.value === value ? result.ok ? '已复制路径' : '复制失败，请手动复制路径' : '';

  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), 2400);
    return () => clearTimeout(timer);
  }, [result]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setResult({ value, ok: true });
    } catch {
      setResult({ value, ok: false });
    }
  }

  return (
    <Button variant="icon" size="xs" title={status || label} aria-label={label} onClick={handleCopy}
      className={cn('copy-path', status && (result?.ok ? 'copied' : 'copy-failed'), className)}>
      {!status ? <Copy size={14} /> : result?.ok ? <Check size={14} weight="bold" /> : <WarningCircle size={15} />}
      <span className="sr-only" role="status">{status}</span>
    </Button>
  );
}
