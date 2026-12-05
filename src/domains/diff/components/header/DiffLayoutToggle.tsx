import { IconDiffSplit, IconDiffUnified } from '@pierre/icons';

import type { DiffLayout } from '@/domains/diff/prefs/layout-prefs';
import { Button } from '@/shared/ui/button';
import { Hint } from '@/shared/ui/hint';

type DiffLayoutToggleProps = {
  value: DiffLayout;
  onChange: (layout: DiffLayout) => void;
};

export function DiffLayoutToggle({ value, onChange }: DiffLayoutToggleProps) {
  const isSideBySide = value === 'switched';
  const nextLayout = isSideBySide ? 'stacked' : 'switched';
  const nextLabel = isSideBySide ? 'unified diff' : 'side-by-side diff';

  return (
    <Hint content={`Switch to ${nextLabel}`}>
      <Button
        type='button'
        variant='ghost'
        size='icon-sm'
        onClick={() => onChange(nextLayout)}
        aria-label={`Switch to ${nextLabel}`}
      >
        {isSideBySide ? <IconDiffSplit size={16} /> : <IconDiffUnified size={16} />}
      </Button>
    </Hint>
  );
}
