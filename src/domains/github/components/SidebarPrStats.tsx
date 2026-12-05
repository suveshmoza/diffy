import { IconComment, IconFiles } from '@pierre/icons';
import { memo, type ReactNode } from 'react';

import type { GitHubPullRequest } from '@/domains/github/api';
import { Hint } from '@/shared/ui/hint';
import { cn } from '@/shared/utils';

const exact = new Intl.NumberFormat('en');
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

// Keep small numbers exact, abbreviate huge ones so large PRs don't overflow the sidebar.
const shouldAbbreviate = (value: number) => value >= 10_000;
const formatCount = (value: number) =>
  shouldAbbreviate(value) ? compact.format(value) : exact.format(value);
const pluralize = (value: number, one: string, many: string) => (value === 1 ? one : many);

type SidebarPrStatsProps = {
  pullRequest: GitHubPullRequest;
  reviewCommentCount: number;
  viewedFileProgress?: ReactNode;
};

export const SidebarPrStats = memo(function SidebarPrStats({
  pullRequest,
  reviewCommentCount,
  viewedFileProgress,
}: SidebarPrStatsProps) {
  const { changed_files: files, additions, deletions } = pullRequest;

  const summary = [
    `${files} ${pluralize(files, 'file', 'files')} changed`,
    `${additions} ${pluralize(additions, 'addition', 'additions')}`,
    `${deletions} ${pluralize(deletions, 'deletion', 'deletions')}`,
  ].join(', ');

  const commentSummary = `${exact.format(reviewCommentCount)} review ${pluralize(reviewCommentCount, 'comment', 'comments')}`;

  return (
    <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 pt-2'>
      <p className='sr-only'>{summary}</p>

      <div
        aria-hidden
        className='inline-flex items-center gap-2 text-xs font-semibold tabular-nums'
      >
        <IconFiles
          size={14}
          className='text-muted-foreground'
        />
        <span className='text-muted-foreground'>
          {formatCount(files)} {pluralize(files, 'file', 'files')}
        </span>
        <Hint
          content={shouldAbbreviate(additions) ? `${exact.format(additions)} additions` : undefined}
        >
          <span className='text-green-500'>+{formatCount(additions)}</span>
        </Hint>
        <Hint
          content={shouldAbbreviate(deletions) ? `${exact.format(deletions)} deletions` : undefined}
        >
          <span className='text-red-500'>−{formatCount(deletions)}</span>
        </Hint>
      </div>

      <div className='ms-auto inline-flex shrink-0 items-center gap-1.5'>
        <Hint content={commentSummary}>
          <span
            role='img'
            aria-label={commentSummary}
            tabIndex={0}
            className={cn(
              'inline-flex items-center gap-1 text-xs tabular-nums text-muted-foreground',
              reviewCommentCount === 0 && 'opacity-60',
            )}
          >
            <IconComment size={14} />
            <span>{formatCount(reviewCommentCount)}</span>
          </span>
        </Hint>
        {viewedFileProgress}
      </div>
    </div>
  );
});
