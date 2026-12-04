import type { SelectedLineRange } from '@pierre/diffs';
import { IconComment, IconInReview } from '@pierre/icons';
import { useCallback, useMemo, useRef, useState } from 'react';

import type { GitHubPullRequestReviewComment } from '@/domains/github/api';
import { useGitHubAuth } from '@/domains/github/auth/GitHubAuthProvider';
import { createImmediateReviewComment } from '@/domains/github/review-write';
import { useCommentSubmit } from '@/domains/review/hooks/useCommentSubmit';
import { formatSelectedLineRangeLabel } from '@/domains/review/model/format-line-range';
import { useReview } from '@/domains/review/providers/ReviewContext';
import { Button } from '@/shared/ui/button';

import { ReviewComposerActions } from './review-composer/ReviewComposerActions';
import { ReviewComposerAuthor } from './review-composer/ReviewComposerAuthor';
import { ReviewComposerForm } from './review-composer/ReviewComposerForm';
import { createComposerValidator } from './review-composer/validation';
import { ReviewMarkdownComposer } from './ReviewMarkdownComposer';

const commentNowLabel = (
  <>
    <IconComment
      className='size-4'
      aria-hidden='true'
    />
    Comment now
  </>
);

const addToReviewLabel = (
  <>
    <IconInReview
      className='size-4'
      aria-hidden='true'
    />
    Add to review
  </>
);

type ReviewCommentComposerProps = {
  path: string;
  range: SelectedLineRange;
  isBatchMode?: boolean;
  initialBody?: string;
  initiallyClosed?: boolean;
  onClosedChange: (closed: boolean) => void;
  suggestionOriginal?: string;
  draftHeadSha?: string;
  onBodyChange?: (body: string) => void;
  onCancel: () => void;
  onSuccess: (comment: GitHubPullRequestReviewComment) => void;
  onQueue?: (body: string) => void;
};

export function ReviewCommentComposer({
  path,
  range,
  isBatchMode = false,
  initialBody = '',
  initiallyClosed = false,
  onClosedChange,
  suggestionOriginal,
  draftHeadSha,
  onBodyChange,
  onCancel,
  onSuccess,
  onQueue,
}: ReviewCommentComposerProps) {
  const { hasToken } = useGitHubAuth();
  const {
    meta: { pullRequestRef, headSha: commitId },
  } = useReview();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const resumeRef = useRef<HTMLButtonElement>(null);
  const [body, setBody] = useState(initialBody);
  const [closed, setClosed] = useState(initiallyClosed);
  const earlierRevision = draftHeadSha != null && draftHeadSha !== commitId;

  const validate = useMemo(() => {
    const validateComment = createComposerValidator({
      hasToken,
      empty: 'Write a comment before submitting.',
      missingToken: 'Add a GitHub token in the diffy extension popup to comment.',
    });
    return (value: string) =>
      earlierRevision
        ? 'This draft targets an earlier revision. Copy it into a new comment on the current diff.'
        : validateComment(value);
  }, [earlierRevision, hasToken]);

  const { error, errorId, isSubmitting, onSubmit, reset } = useCommentSubmit({
    body,
    validate,
    submit: (trimmedBody, submitter) => {
      const secondary = submitter instanceof HTMLButtonElement && submitter.value === 'secondary';
      if (onQueue && isBatchMode !== secondary) {
        onQueue(trimmedBody);
        return;
      }

      return createImmediateReviewComment(pullRequestRef, {
        body: trimmedBody,
        commitId,
        path,
        range,
      }).then(onSuccess);
    },
  });

  const handleBodyChange = useCallback(
    (nextBody: string) => {
      reset();
      setBody(nextBody);
      onBodyChange?.(nextBody);
    },
    [onBodyChange, reset],
  );

  function updateClosed(value: boolean) {
    setClosed(value);
    onClosedChange(value);
    if (value) requestAnimationFrame(() => resumeRef.current?.focus({ preventScroll: true }));
  }

  if (closed) {
    return (
      <div className='flex flex-wrap items-center gap-2 p-2 text-foreground'>
        <Button
          ref={resumeRef}
          type='button'
          className='gprv-review-text'
          variant='outline'
          onClick={() => updateClosed(false)}
        >
          Resume comment draft
        </Button>
        <span className='gprv-review-meta text-muted-foreground'>
          {formatSelectedLineRangeLabel(range)}
        </span>
      </div>
    );
  }

  const handleClose = () => (body ? updateClosed(true) : onCancel());

  return (
    <ReviewComposerForm
      className='box-border w-full min-w-0 max-w-full p-1 whitespace-normal text-foreground'
      onSubmit={onSubmit}
      onCancel={handleClose}
    >
      <div className='@container box-border w-full min-w-0 rounded-[10px] border border-border bg-card p-3 text-foreground @sm:p-4'>
        <p className='gprv-review-meta mb-2.5 font-medium text-muted-foreground'>
          {formatSelectedLineRangeLabel(range)}
        </p>
        <ReviewComposerAuthor>
          <div className='mt-2 block w-full'>
            <ReviewMarkdownComposer
              ref={textareaRef}
              value={body}
              suggestionOriginal={earlierRevision ? undefined : suggestionOriginal}
              suggestionPath={path}
              onChange={handleBodyChange}
              placeholder='Leave a comment'
              rows={3}
              disabled={isSubmitting}
              aria-label='Comment'
              aria-invalid={error != null}
              aria-describedby={error ? errorId : undefined}
            />
          </div>
          <ReviewComposerActions
            error={error}
            errorId={errorId}
            tokenHint={
              earlierRevision
                ? 'This draft targets an earlier revision. Copy it into a new comment on the current diff.'
                : hasToken
                  ? null
                  : 'Add a GitHub token in the diffy popup to post comments.'
            }
            isSubmitting={isSubmitting}
            submitLabel={isBatchMode ? addToReviewLabel : commentNowLabel}
            secondarySubmitLabel={
              onQueue ? (isBatchMode ? commentNowLabel : addToReviewLabel) : undefined
            }
            submittingLabel='Submitting…'
            onCancel={handleClose}
            onDiscard={
              body
                ? () => {
                    if (window.confirm('Discard this comment draft?')) onCancel();
                  }
                : undefined
            }
          />
        </ReviewComposerAuthor>
      </div>
    </ReviewComposerForm>
  );
}
