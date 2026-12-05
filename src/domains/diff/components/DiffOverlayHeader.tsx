import { IconConvo, IconRefresh, IconSidebarLeft, IconSidebarLeftOpen, IconX } from '@pierre/icons';
import { memo } from 'react';

import type { CodeViewDisplayPrefs } from '@/domains/diff/prefs/display-prefs';
import type { FileCollapsePrefs } from '@/domains/diff/prefs/file-collapse-prefs';
import type { DiffLayout } from '@/domains/diff/prefs/layout-prefs';
import { useSidebarContext } from '@/domains/diff/providers/SidebarContext';
import { type GitHubPullRequest, type RateLimitState } from '@/domains/github/api';
import { isStandaloneOverlay } from '@/domains/overlay/standalone';
import { getStopReviewLabel } from '@/domains/review/model/publish-review';
import { useReviewQueueContext } from '@/domains/review/providers/ReviewQueueContext';
import { Button } from '@/shared/ui/button';
import { Hint } from '@/shared/ui/hint';
import { cn } from '@/shared/utils';

import { BranchContextPopover } from './header/BranchContextPopover';
import { CollapseAllToggle } from './header/CollapseAllToggle';
import { DiffLayoutToggle } from './header/DiffLayoutToggle';
import { HeaderSettingsDialog } from './header/HeaderSettingsDialog';
import { HeaderStatusStrip } from './header/HeaderStatusStrip';

type DiffOverlayHeaderProps = {
  pullRequest: GitHubPullRequest;
  diffLayout: DiffLayout;
  displayPrefs: CodeViewDisplayPrefs;
  reviewCommentsLoadError?: string | null;
  rateLimit?: RateLimitState | null;
  viewedFilesError?: string | null;
  canReview?: boolean;
  onDiffLayoutChange: (layout: DiffLayout) => void;
  onDisplayPrefsChange: (partial: Partial<CodeViewDisplayPrefs>) => void;
  collapsePrefs: FileCollapsePrefs | null;
  onSaveCollapsePrefs: (prefs: FileCollapsePrefs) => Promise<void>;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  onClose: () => void;
  allCollapsed?: boolean;
  onExpandAll?: () => void;
  onCollapseAll?: () => void;
};

export const DiffOverlayHeader = memo(function DiffOverlayHeader({
  pullRequest,
  diffLayout,
  displayPrefs,
  reviewCommentsLoadError,
  rateLimit,
  viewedFilesError,
  canReview = false,
  onDiffLayoutChange,
  onDisplayPrefsChange,
  collapsePrefs,
  onSaveCollapsePrefs,
  onRefresh,
  isRefreshing = false,
  onClose,
  allCollapsed = false,
  onExpandAll,
  onCollapseAll,
}: DiffOverlayHeaderProps) {
  const { isSidebarCollapsed, toggleSidebar } = useSidebarContext();
  const { isBatchMode, queue, startReview, stopReview, expandReviewDock } = useReviewQueueContext();
  const queuedCount = queue.length;
  const stopReviewLabel = getStopReviewLabel(queuedCount);
  const { base, head } = pullRequest;
  const isRateLimitExhausted = rateLimit != null && rateLimit.remaining <= 0;
  const isStandalone = isStandaloneOverlay();

  return (
    <div
      className={cn(
        'shrink-0 border-b border-border',
        isRateLimitExhausted && 'border-destructive/40',
      )}
    >
      <header className='flex min-h-11.25 items-center gap-3 bg-background px-2 py-1 text-foreground'>
        <Hint
          content='Toggle Sidebar'
          side='bottom'
        >
          <Button
            variant='ghost'
            size='icon-sm'
            type='button'
            onClick={toggleSidebar}
            aria-label='Toggle Sidebar'
            aria-pressed={!isSidebarCollapsed}
          >
            {isSidebarCollapsed ? <IconSidebarLeftOpen /> : <IconSidebarLeft />}
          </Button>
        </Hint>

        <div className='flex min-w-0 flex-1 flex-col justify-center gap-0.5'>
          <div className='flex min-w-0 items-center gap-2'>
            <span className='shrink-0 text-xs leading-snug text-muted-foreground tabular-nums'>
              #{pullRequest.number}
            </span>
            <Hint
              content={pullRequest.title}
              side='bottom'
            >
              <strong className='min-w-0 flex-1 truncate text-xs font-semibold leading-snug'>
                {pullRequest.title}
              </strong>
            </Hint>
          </div>
          <BranchContextPopover
            baseRef={base.ref}
            headRef={head.ref}
          />
        </div>

        <div className='inline-flex shrink-0 items-center gap-1'>
          {canReview ? (
            <div className='inline-flex items-center gap-1'>
              <Hint
                content={
                  isBatchMode
                    ? queuedCount > 0
                      ? 'Discard queued comments and stop reviewing'
                      : 'Stop reviewing without publishing'
                    : 'Collect comments into a single review before publishing'
                }
                side='bottom'
              >
                <Button
                  type='button'
                  variant={isBatchMode ? 'destructive' : 'outline'}
                  size='sm'
                  onClick={isBatchMode ? stopReview : startReview}
                  aria-pressed={isBatchMode}
                >
                  <IconConvo />
                  {isBatchMode ? stopReviewLabel : 'Review'}
                </Button>
              </Hint>
              {isBatchMode ? (
                <Button
                  type='button'
                  variant='default'
                  size='sm'
                  onClick={expandReviewDock}
                >
                  {queuedCount > 0 ? `Publish (${queuedCount})` : 'Finish'}
                </Button>
              ) : null}
            </div>
          ) : null}

          <DiffLayoutToggle
            value={diffLayout}
            onChange={onDiffLayoutChange}
          />

          {onExpandAll && onCollapseAll ? (
            <CollapseAllToggle
              allCollapsed={allCollapsed}
              onExpandAll={onExpandAll}
              onCollapseAll={onCollapseAll}
            />
          ) : null}

          {onRefresh ? (
            <Hint
              content={isRefreshing ? 'Refreshing pull request…' : 'Refresh pull request'}
              side='bottom'
            >
              <Button
                type='button'
                variant='ghost'
                size='icon-sm'
                onClick={onRefresh}
                aria-label={isRefreshing ? 'Refreshing pull request' : 'Refresh pull request'}
                disabled={isRefreshing}
                focusableWhenDisabled
                className={isRefreshing ? 'opacity-50' : undefined}
                aria-busy={isRefreshing}
              >
                <IconRefresh
                  className='size-3.5'
                  aria-hidden='true'
                  style={{
                    animation: isRefreshing ? 'spin 1s linear infinite reverse' : 'none',
                  }}
                />
              </Button>
            </Hint>
          ) : null}

          <HeaderSettingsDialog
            displayPrefs={displayPrefs}
            onDisplayPrefsChange={onDisplayPrefsChange}
            collapsePrefs={collapsePrefs}
            onSaveCollapsePrefs={onSaveCollapsePrefs}
          />

          {!isStandalone ? (
            <Button
              type='button'
              variant='ghost'
              size='icon-sm'
              onClick={onClose}
              aria-label='Close diff viewer'
            >
              <IconX />
            </Button>
          ) : null}
        </div>
      </header>

      <HeaderStatusStrip
        reviewCommentsLoadError={reviewCommentsLoadError}
        rateLimit={rateLimit}
        viewedFilesError={viewedFilesError}
      />
    </div>
  );
});
