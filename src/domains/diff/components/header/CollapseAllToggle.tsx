import { IconChevrons, IconChevronsClose } from '@pierre/icons';

import { Button } from '@/shared/ui/button';
import { Hint } from '@/shared/ui/hint';

type CollapseAllToggleProps = {
  allCollapsed: boolean;
  onExpandAll: () => void;
  onCollapseAll: () => void;
};

export function CollapseAllToggle({
  allCollapsed,
  onExpandAll,
  onCollapseAll,
}: CollapseAllToggleProps) {
  const label = allCollapsed ? 'Expand all files' : 'Collapse all files';

  return (
    <Hint content={label}>
      <Button
        type='button'
        variant='ghost'
        size='icon-sm'
        onClick={() => (allCollapsed ? onExpandAll() : onCollapseAll())}
        aria-label={label}
      >
        {allCollapsed ? <IconChevronsClose /> : <IconChevrons />}
      </Button>
    </Hint>
  );
}
