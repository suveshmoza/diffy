import { useSyncExternalStore } from 'react';

import { DiffLoadingPane } from '@/domains/diff/components/DiffLoadingPane';
import {
  getLoadProgress,
  subscribeToLoadProgress,
  type GitHubPullRequestRef,
} from '@/domains/github/api';

import { ChromeModal } from './ChromeModal';

type LoadingOverlayProps = {
  onClose: () => void;
  pullRequestRef: GitHubPullRequestRef;
  title: string;
  opening?: boolean;
};

const fileNameWidths = ['53%', '74%', '43%', '62%'] as const;

export function LoadingOverlay({ onClose, pullRequestRef, title, opening }: LoadingOverlayProps) {
  const progress = useSyncExternalStore(subscribeToLoadProgress, () =>
    getLoadProgress(pullRequestRef),
  );
  const message = opening
    ? 'Preparing the diff viewer…'
    : progress?.phase === 'files'
      ? 'Loading changed files…'
      : progress?.phase === 'diff'
        ? 'Loading the patch…'
        : 'Loading pull request…';
  const count =
    !opening && progress?.phase === 'files' && progress.total > 0
      ? `${progress.loaded} / ${progress.total} files`
      : undefined;

  return (
    <ChromeModal
      title={title}
      onClose={onClose}
    >
      <div className='grid min-h-0 min-w-0 md:grid-cols-[16rem_minmax(0,1fr)]'>
        <aside
          aria-hidden='true'
          className='hidden overflow-hidden border-e border-border bg-sidebar px-4 py-4 md:block'
        >
          <div className='mb-5 h-2 w-18 rounded-full bg-muted-foreground/20' />
          {fileNameWidths.map((width) => (
            <div
              key={width}
              className='flex h-8 items-center gap-2.5'
            >
              <span className='size-3 shrink-0 rounded-sm border border-muted-foreground/25' />
              <span
                className='h-2 rounded-full bg-muted-foreground/15'
                style={{ width }}
              />
            </div>
          ))}
        </aside>
        <DiffLoadingPane
          message={message}
          count={count}
        />
      </div>
    </ChromeModal>
  );
}
