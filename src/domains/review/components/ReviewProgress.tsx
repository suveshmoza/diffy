import { Button } from '@/shared/ui/button';
import { Hint } from '@/shared/ui/hint';
import { cn } from '@/shared/utils';

const fileCount = new Intl.NumberFormat('en');

type ReviewProgressProps = {
  viewed: number;
  total: number;
  onJumpToNextUnviewed: () => void;
};

export function ReviewProgress({ viewed, total, onJumpToNextUnviewed }: ReviewProgressProps) {
  if (!Number.isFinite(total) || total <= 0) return null;

  const safeViewed = Number.isFinite(viewed) ? Math.min(Math.max(viewed, 0), total) : 0;
  const isComplete = safeViewed === total;
  const summary = isComplete
    ? `All ${fileCount.format(total)} files viewed`
    : `${fileCount.format(safeViewed)} of ${fileCount.format(total)} files viewed`;
  // Leave a visible arc for the first viewed file and a gap until the last one is viewed.
  const fill = isComplete
    ? 100
    : safeViewed === 0
      ? 0
      : Math.min(96, Math.max(4, (safeViewed / total) * 100));
  const ring = (
    <svg
      aria-hidden='true'
      viewBox='0 0 16 16'
      fill='none'
      className={cn('size-4 -rotate-90', isComplete && 'text-green-700 dark:text-green-400')}
    >
      <circle
        cx='8'
        cy='8'
        r='6'
        stroke='currentColor'
        strokeWidth='2'
        className='opacity-25'
      />
      <circle
        cx='8'
        cy='8'
        r='6'
        pathLength='100'
        stroke='currentColor'
        strokeWidth='2'
        strokeDasharray={`${fill} 100`}
        className='motion-safe:transition-[stroke-dasharray] motion-safe:duration-150'
      />
    </svg>
  );

  if (isComplete) {
    return (
      <Hint content={summary}>
        <span
          role='img'
          tabIndex={0}
          aria-label={summary}
          className='grid size-6 place-items-center'
        >
          {ring}
        </span>
      </Hint>
    );
  }

  const jumpLabel = `${summary}. Jump to next unviewed file`;
  return (
    <Hint content={jumpLabel}>
      <Button
        type='button'
        variant='ghost'
        size='icon-xs'
        onClick={onJumpToNextUnviewed}
        aria-label={jumpLabel}
      >
        {ring}
      </Button>
    </Hint>
  );
}

export function ReviewProgressSkeleton() {
  return (
    <span
      className='grid size-6 place-items-center'
      role='status'
      aria-label='Loading viewed-file progress'
    >
      <span
        aria-hidden='true'
        className='size-3.5 rounded-full border-2 border-muted-foreground/25 motion-safe:animate-pulse'
      />
    </span>
  );
}
