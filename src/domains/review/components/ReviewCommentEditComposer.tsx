import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { GitHubPullRequestReviewComment } from '@/domains/github/api';
import { useGitHubAuth } from '@/domains/github/auth/GitHubAuthProvider';
import { useCommentSubmit } from '@/domains/review/hooks/useCommentSubmit';
import { useReview } from '@/domains/review/providers/ReviewContext';
import {
  getCommentDraftKey,
  readLocalReviewDraft,
  writeLocalReviewDraft,
} from '@/domains/review/state/review-session';

import { ReviewComposerActions } from './review-composer/ReviewComposerActions';
import { ReviewComposerForm } from './review-composer/ReviewComposerForm';
import { createComposerValidator } from './review-composer/validation';
import { ReviewMarkdownComposer } from './ReviewMarkdownComposer';

type ReviewCommentEditComposerProps = {
  comment: GitHubPullRequestReviewComment;
  suggestionComment: GitHubPullRequestReviewComment;
  onCancel: () => void;
  onSave: (body: string) => void | Promise<void>;
};

export function ReviewCommentEditComposer({
  comment,
  suggestionComment,
  onCancel,
  onSave,
}: ReviewCommentEditComposerProps) {
  const { hasToken } = useGitHubAuth();
  const {
    meta: { pullRequestRef },
  } = useReview();
  const draftKey = getCommentDraftKey(pullRequestRef, 'edit', comment.id);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState(() => {
    try {
      const saved: unknown = JSON.parse(readLocalReviewDraft(draftKey) || 'null');
      if (typeof saved === 'string') return saved;
    } catch {
      // Start from the posted comment when the saved edit cannot be read.
    }
    return comment.body;
  });

  useEffect(() => {
    const textarea = textareaRef.current;
    textarea?.focus({ preventScroll: true });
    if (textarea) {
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    }
  }, []);

  const validate = useMemo(
    () =>
      createComposerValidator({
        hasToken,
        empty: 'Write a comment before saving.',
        missingToken: 'Add a GitHub token in the diffy extension popup to edit comments.',
      }),
    [hasToken],
  );

  const { error, errorId, isSubmitting, onSubmit, reset } = useCommentSubmit({
    body,
    validate,
    submit: async (value) => {
      await onSave(value);
      writeLocalReviewDraft(draftKey, '');
    },
  });

  const handleBodyChange = useCallback(
    (nextBody: string) => {
      reset();
      setBody(nextBody);
      writeLocalReviewDraft(draftKey, nextBody === comment.body ? '' : JSON.stringify(nextBody));
    },
    [comment.body, draftKey, reset],
  );

  return (
    <ReviewComposerForm
      className='mt-1 grid gap-2'
      onSubmit={onSubmit}
      onCancel={onCancel}
    >
      <div className='mt-2 block w-full'>
        <ReviewMarkdownComposer
          ref={textareaRef}
          value={body}
          suggestionComment={suggestionComment}
          onChange={handleBodyChange}
          placeholder='Edit comment'
          rows={3}
          disabled={isSubmitting}
          aria-label='Edit comment'
          aria-invalid={error != null}
          aria-describedby={error ? errorId : undefined}
        />
      </div>
      <ReviewComposerActions
        error={error}
        errorId={errorId}
        tokenHint={hasToken ? null : 'Add a GitHub token in the diffy popup to edit comments.'}
        isSubmitting={isSubmitting}
        submitLabel='Save'
        submittingLabel='Saving…'
        onCancel={onCancel}
        onDiscard={
          body === comment.body
            ? undefined
            : () => {
                if (window.confirm('Discard this edit draft?')) {
                  writeLocalReviewDraft(draftKey, '');
                  onCancel();
                }
              }
        }
        hintSpacing={false}
      />
    </ReviewComposerForm>
  );
}
