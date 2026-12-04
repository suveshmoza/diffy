import { useState } from 'react';

import type { GitHubPullRequestRef } from '@/domains/github/api';
import { formatSelectedLineRangeLabel } from '@/domains/review/model/format-line-range';
import { getReviewSession, removeReviewDraft } from '@/domains/review/state/review-session';
import { Button } from '@/shared/ui/button';

export function ReviewDraftRecovery({
  pullRequestRef,
  headSha,
}: {
  pullRequestRef: GitHubPullRequestRef;
  headSha: string;
}) {
  const [discarded, setDiscarded] = useState<string[]>([]);
  const drafts = getReviewSession(pullRequestRef).drafts.filter(
    (draft) =>
      draft.body &&
      draft.headSha &&
      draft.headSha !== headSha &&
      !discarded.includes(draft.draftId),
  );
  if (!drafts.length) return null;

  return (
    <details className='gprv-review-text shrink-0 border-b border-border bg-card px-4 py-2 text-foreground'>
      <summary className='cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-ring'>
        {drafts.length === 1 ? '1 draft' : `${drafts.length} drafts`} from an earlier revision
      </summary>
      <div className='mt-2 grid max-h-64 gap-3 overflow-y-auto pb-1'>
        <p className='text-muted-foreground'>
          Copy a draft into a new comment on the current diff.
        </p>
        {drafts.map((draft) => (
          <div
            key={draft.draftId}
            className='grid min-w-0 gap-1'
          >
            <p className='gprv-review-meta font-medium [overflow-wrap:anywhere]'>
              {draft.path} · {formatSelectedLineRangeLabel(draft.range)}
            </p>
            <textarea
              readOnly
              value={draft.body}
              aria-label={`Draft for ${draft.path}`}
              rows={3}
              className='gprv-review-text w-full rounded-md border border-border bg-background p-2 focus-visible:outline-ring'
            />
            <Button
              type='button'
              variant='ghost'
              className='gprv-review-text justify-self-end'
              onClick={() => {
                if (window.confirm('Discard this comment draft?')) {
                  removeReviewDraft(pullRequestRef, draft.draftId);
                  setDiscarded((current) => [...current, draft.draftId]);
                }
              }}
            >
              Discard draft
            </Button>
          </div>
        ))}
      </div>
    </details>
  );
}
