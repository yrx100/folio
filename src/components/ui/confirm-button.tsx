// SPDX-License-Identifier: MPL-2.0
import { useEffect, useState } from 'react';
import { Trash, WarningCircle } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { Button } from './button';

interface ConfirmButtonProps {
  label: string;
  confirmLabel?: string;
  disabled?: boolean;
  onConfirm: () => void;
  className?: string;
}

export function ConfirmButton({
  label,
  confirmLabel = '再次点击确认',
  disabled = false,
  onConfirm,
  className,
}: ConfirmButtonProps) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    if (disabled) {
      setArmed(false);
      return;
    }
    const timer = setTimeout(() => setArmed(false), 3200);
    return () => clearTimeout(timer);
  }, [armed, disabled]);

  return (
    <Button size="xs" variant="ghost" className={cn('clear-note', className)}
      disabled={disabled} data-armed={armed} onBlur={() => setArmed(false)}
      onKeyDown={event => {
        if (event.key === 'Escape' && armed) {
          event.preventDefault();
          setArmed(false);
        }
        if (event.repeat) event.preventDefault();
      }}
      onClick={() => {
        setArmed(!armed);
        if (armed) onConfirm();
      }}>
      {armed ? <WarningCircle size={15} weight="fill" /> : <Trash size={14} />}
      {armed ? confirmLabel : label}
    </Button>
  );
}
