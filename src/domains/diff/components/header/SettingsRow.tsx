import type { ReactNode } from 'react';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { cn } from '@/shared/utils';

export function SettingsGroup({ children }: { children: ReactNode }) {
  return <div className='divide-y divide-border/60'>{children}</div>;
}

export function SettingsRow({
  label,
  description,
  stacked = false,
  children,
}: {
  label: string;
  description?: string;
  stacked?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'gap-2 text-sm',
        stacked ? 'grid min-w-0' : 'flex min-h-12 flex-wrap items-center gap-x-4 py-3',
      )}
    >
      <div className={cn('min-w-0', !stacked && 'flex-[1_1_5rem]')}>
        <p className='font-medium'>{label}</p>
        {description ? (
          <p className='mt-0.5 text-xs leading-relaxed text-[color:var(--gprv-settings-muted)]'>
            {description}
          </p>
        ) : null}
      </div>
      <div className={cn('min-w-0 max-w-full', !stacked && 'ms-auto')}>{children}</div>
    </div>
  );
}

type SettingsSelectProps<T extends string> = {
  id?: string;
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  stacked?: boolean;
  onValueChange: (value: T) => void;
};

export function SettingsSelect<T extends string>({
  id,
  label,
  options,
  value,
  stacked = false,
  onValueChange,
}: SettingsSelectProps<T>) {
  return (
    <SettingsRow
      label={label}
      stacked={stacked}
    >
      <Select
        value={value}
        items={options}
        onValueChange={(next) => {
          if (next != null) onValueChange(next as T);
        }}
      >
        <SelectTrigger
          id={id}
          className={cn(
            'min-w-0 max-w-full bg-background/35',
            stacked ? 'w-full' : 'w-36 min-[36rem]:w-42',
          )}
          aria-label={label}
        >
          <SelectValue className='min-w-0 truncate' />
        </SelectTrigger>
        <SelectContent
          align='end'
          alignItemWithTrigger={false}
          className='w-max min-w-(--anchor-width) max-w-(--available-width)'
        >
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              className='whitespace-normal wrap-anywhere'
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </SettingsRow>
  );
}
