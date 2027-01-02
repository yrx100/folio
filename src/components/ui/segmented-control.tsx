// SPDX-License-Identifier: MPL-2.0
import { motion } from 'motion/react';
import { SPRING_PILL, cn } from '@/lib/utils';

export interface SegmentOption<T extends string> {
  id: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

interface SegmentedControlProps<T extends string> {
  layoutId: string;
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  iconOnly?: boolean;
}

export function SegmentedControl<T extends string>({
  layoutId, value, options, onChange, ariaLabel, iconOnly,
}: SegmentedControlProps<T>) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={cn('segments', iconOnly && 'icon-segments')}>
      {options.map(({ id, label, count, icon }, index) => {
        const active = value === id;
        return (
          <button key={id} type="button" role="tab" aria-selected={active}
            aria-description={typeof count === 'number' ? count + ' 项' : undefined}
            tabIndex={active ? 0 : -1} aria-label={icon ? label : undefined} title={label}
            onClick={() => { if (!active) onChange(id); }}
            onKeyDown={event => {
              const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
              if (!offset) return;
              event.preventDefault();
              const next = (index + offset + options.length) % options.length;
              onChange(options[next].id);
              (event.currentTarget.parentElement?.children[next] as HTMLElement)?.focus();
            }}>
            {active && (
              <motion.span className="segment-indicator" layoutId={layoutId} layoutDependency={value}
                transition={SPRING_PILL} aria-hidden="true" />
            )}
            {icon || label}
            {typeof count === 'number' && <span className="segment-count" aria-hidden="true">{count}</span>}
          </button>
        );
      })}
    </div>
  );
}
