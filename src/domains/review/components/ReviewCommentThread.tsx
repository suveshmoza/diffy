import { Menu } from '@base-ui/react/menu';
import type { DiffLineAnnotation, LineAnnotation } from '@pierre/diffs';
import { IconEllipsis, IconReply } from '@pierre/icons';
import { memo, useRef, useState } from 'react';

import {
  formatReviewCommentHiddenLabel,
  isReviewCommentHidden,
  type ReviewAnnotationMetadata,
} from '@/domains/code-view/model/comments';
import type { GitHubPullRequestReviewComment } from '@/domains/github/api';
import { useGitHubAuth } from '@/domains/github/auth/GitHubAuthProvider';
import {
  formatReviewCommentLineLabel,
  reviewCommentToSelectedLineRange,
} from '@/domains/review/model/format-line-range';
import { formatRelativeCommentTime } from '@/domains/review/model/format-relative-comment-time';
import { useReview } from '@/domains/review/providers/ReviewContext';
import {
  getCommentDraftKey,
  readLocalReviewDraft,
  writeLocalReviewDraft,
} from '@/domains/review/state/review-session';
import { useOverlayPortalContainer } from '@/shared/overlay-portal-context';
import { Button } from '@/shared/ui/button';
import { Hint } from '@/shared/ui/hint';

import { ReviewCommentBody } from './ReviewCommentBody';
import { ReviewCommentEditComposer } from './ReviewCommentEditComposer';
import { ReviewReplyComposer } from './ReviewReplyComposer';

type ReviewCommentThreadProps = {
  annotation:
    | LineAnnotation<ReviewAnnotationMetadata>
    | DiffLineAnnotation<ReviewAnnotationMetadata>;
  itemId?: string;
};

export const ReviewCommentThread = memo(function ReviewCommentThread(
  props: ReviewCommentThreadProps,
) {
  return (
    <Thread
      {...props}
      isOrphaned={false}
    />
  );
});

export const HeaderReviewCommentThread = memo(function HeaderReviewCommentThread(
  props: ReviewCommentThreadProps,
) {
  return (
    <Thread
      {...props}
      isOrphaned
    />
  );
});

function Thread({
  annotation,
  itemId,
  isOrphaned,
}: ReviewCommentThreadProps & { isOrphaned: boolean }) {
  const metadata = annotation.metadata;
  if (metadata?.kind !== 'thread' || !metadata.comments.length || !itemId) return null;
  const [root, ...replies] = metadata.comments;
  if (!root) return null;

  return (
    <ThreadConversation
      key={root.id}
      itemId={itemId}
      root={root}
      replies={replies}
      isOrphaned={isOrphaned}
    />
  );
}

function ThreadConversation({
  itemId,
  root,
  replies,
  isOrphaned,
}: {
  itemId: string;
  root: GitHubPullRequestReviewComment;
  replies: GitHubPullRequestReviewComment[];
  isOrphaned: boolean;
}) {
  const { hasToken } = useGitHubAuth();
  const {
    actions,
    meta: { pullRequestRef },
  } = useReview();
  const draftKey = getCommentDraftKey(pullRequestRef, 'reply', root.id);
  const [replyBody, setReplyBody] = useState(() => readLocalReviewDraft(draftKey));
  const [isReplyOpen, setIsReplyOpen] = useState(false);
  const [quoteVersion, setQuoteVersion] = useState(0);
  const replyButton = useRef<HTMLButtonElement>(null);
  const range = reviewCommentToSelectedLineRange(root);
  const lineLabel = formatReviewCommentLineLabel(root);

  function changeReply(body: string) {
    writeLocalReviewDraft(draftKey, body);
    setReplyBody(body);
  }

  function closeReply() {
    setIsReplyOpen(false);
    requestAnimationFrame(() => replyButton.current?.focus({ preventScroll: true }));
  }

  function quoteReply(comment: GitHubPullRequestReviewComment) {
    const quote = comment.body
      .split('\n')
      .map((line) => '> ' + line)
      .join('\n');
    changeReply(quote + '\n\n' + replyBody);
    setQuoteVersion((version) => version + 1);
    setIsReplyOpen(true);
  }

  return (
    <section
      aria-label='Review thread'
      className='box-border w-full min-w-0 max-w-full p-0.5 whitespace-normal text-foreground'
    >
      <div className='@container box-border w-full min-w-0 rounded-[10px] border border-border bg-card px-2.5 py-2'>
        {lineLabel ? (
          <div className='mb-1'>
            {isOrphaned || !range ? (
              <span className='gprv-review-meta text-muted-foreground'>
                Original {lineLabel.toLowerCase()}
              </span>
            ) : (
              <Button
                type='button'
                variant='ghost'
                size='xs'
                className='gprv-review-meta px-1 font-normal text-muted-foreground'
                onClick={() => actions.jumpToRange({ id: itemId, range })}
                onMouseEnter={() => actions.highlightRange({ id: itemId, range })}
                onMouseLeave={actions.clearHighlight}
                onFocus={() => actions.highlightRange({ id: itemId, range })}
                onBlur={actions.clearHighlight}
              >
                {lineLabel}
              </Button>
            )}
          </div>
        ) : null}
        <CommentEntry
          comment={root}
          root={root}
          itemId={itemId}
          isOrphaned={isOrphaned}
          onQuote={quoteReply}
        />
        {replies.length ? (
          <div className='mt-2 grid min-w-0 gap-2 border-s border-border ps-2 @sm:ps-3'>
            {replies.map((reply) => (
              <CommentEntry
                key={reply.id}
                comment={reply}
                root={root}
                itemId={itemId}
                isOrphaned={isOrphaned}
                onQuote={quoteReply}
              />
            ))}
          </div>
        ) : null}
        {hasToken ? (
          <div className='mt-2 border-t border-border pt-1'>
            {isReplyOpen ? (
              <ReviewReplyComposer
                pullRequestRef={pullRequestRef}
                inReplyToId={root.id}
                body={replyBody}
                quoteVersion={quoteVersion}
                onBodyChange={changeReply}
                onCancel={closeReply}
                onDiscard={() => {
                  if (window.confirm('Discard this reply draft?')) {
                    changeReply('');
                    closeReply();
                  }
                }}
                onSuccess={(comment) => {
                  changeReply('');
                  closeReply();
                  actions.submitReply(itemId, comment, isOrphaned);
                }}
              />
            ) : (
              <Button
                ref={replyButton}
                type='button'
                variant='ghost'
                className='gprv-review-text h-7'
                onClick={() => setIsReplyOpen(true)}
              >
                <IconReply
                  className='size-4'
                  aria-hidden='true'
                />
                {replyBody ? 'Resume reply draft' : 'Reply'}
              </Button>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function CommentEntry({
  comment,
  root,
  itemId,
  isOrphaned,
  onQuote,
}: {
  comment: GitHubPullRequestReviewComment;
  root: GitHubPullRequestReviewComment;
  itemId: string;
  isOrphaned: boolean;
  onQuote: (comment: GitHubPullRequestReviewComment) => void;
}) {
  const { viewerUser, hasToken } = useGitHubAuth();
  const {
    actions,
    meta: { pullRequestRef },
  } = useReview();
  const portal = useOverlayPortalContainer();
  const [isExpanded, setIsExpanded] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const focusAfterMenu = useRef(true);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const hidden = isReviewCommentHidden(comment) && !isExpanded;
  const canManage = hasToken && viewerUser?.login === comment.user.login;
  const time = new Date(comment.created_at);
  const dateLabel = formatRelativeCommentTime(time);

  function closeEdit() {
    setIsEditing(false);
    requestAnimationFrame(() => menuTrigger.current?.focus({ preventScroll: true }));
  }

  return (
    <article className='min-w-0'>
      <div className='flex min-w-0 items-center gap-2'>
        <span
          aria-hidden='true'
          className='gprv-review-meta grid size-6 shrink-0 place-items-center overflow-hidden rounded-full bg-muted font-semibold text-muted-foreground'
        >
          {comment.user.avatar_url ? (
            <img
              src={comment.user.avatar_url}
              alt=''
              width={24}
              height={24}
              loading='lazy'
              className='size-full object-cover'
            />
          ) : (
            comment.user.login.slice(0, 1).toUpperCase()
          )}
        </span>
        <div className='gprv-review-byline flex min-w-0 flex-1 flex-col @sm:flex-row @sm:flex-wrap @sm:items-baseline @sm:gap-x-2'>
          <strong className='gprv-review-author [overflow-wrap:anywhere]'>
            {comment.user.login}
          </strong>
          <Hint content={dateLabel ? time.toLocaleString() : undefined}>
            <time
              className='gprv-review-meta'
              dateTime={comment.created_at}
              tabIndex={dateLabel ? 0 : undefined}
            >
              {dateLabel ?? comment.created_at}
            </time>
          </Hint>
        </div>
        <Menu.Root
          onOpenChange={(open) => {
            if (open) focusAfterMenu.current = true;
          }}
        >
          <Menu.Trigger
            ref={menuTrigger}
            render={
              <Button
                type='button'
                variant='ghost'
                size='icon'
                className='shrink-0 text-muted-foreground'
              />
            }
            aria-label={'Actions for comment by ' + comment.user.login}
            disabled={isDeleting || isEditing}
          >
            <IconEllipsis
              aria-hidden='true'
              className='size-4'
            />
          </Menu.Trigger>
          <Menu.Portal container={portal ?? undefined}>
            <Menu.Positioner
              align='end'
              sideOffset={4}
              className='isolate z-2147483647'
            >
              <Menu.Popup
                className='gprv-comment-menu'
                finalFocus={() => focusAfterMenu.current}
              >
                {hasToken && !hidden ? (
                  <Menu.Item
                    onClick={() => {
                      focusAfterMenu.current = false;
                      onQuote(comment);
                    }}
                  >
                    Quote reply
                  </Menu.Item>
                ) : null}
                <Menu.Item
                  onClick={() => {
                    setCopyStatus('');
                    void navigator.clipboard.writeText(comment.html_url).then(
                      () => setCopyStatus('Comment link copied.'),
                      () =>
                        setCopyStatus(
                          'Could not copy the link. Open the comment on GitHub to copy it.',
                        ),
                    );
                  }}
                >
                  Copy link
                </Menu.Item>
                <Menu.LinkItem
                  href={comment.html_url}
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  Open on GitHub
                </Menu.LinkItem>
                {canManage ? (
                  <>
                    <Menu.Item
                      onClick={() => {
                        focusAfterMenu.current = false;
                        setIsEditing(true);
                      }}
                    >
                      Edit comment
                    </Menu.Item>
                    <Menu.Item
                      className='text-destructive'
                      onClick={() => {
                        if (!window.confirm('Delete this comment?')) return;
                        setIsDeleting(true);
                        void Promise.resolve(
                          actions.deleteComment(itemId, comment, isOrphaned),
                        ).finally(() => setIsDeleting(false));
                      }}
                    >
                      Delete comment
                    </Menu.Item>
                  </>
                ) : null}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </div>
      {copyStatus ? (
        <p
          className='gprv-review-meta mt-1 text-muted-foreground'
          role='status'
        >
          {copyStatus}
        </p>
      ) : null}
      {isDeleting ? (
        <p
          className='gprv-review-meta mt-1 text-muted-foreground'
          role='status'
        >
          Deleting comment…
        </p>
      ) : null}
      {isEditing ? (
        <ReviewCommentEditComposer
          comment={comment}
          suggestionComment={root}
          onCancel={closeEdit}
          onSave={async (body) => {
            await actions.editComment(itemId, comment, body, isOrphaned);
            closeEdit();
          }}
        />
      ) : hidden ? (
        <div className='gprv-review-text mt-2 flex flex-wrap items-center gap-2 text-muted-foreground'>
          <span>{formatReviewCommentHiddenLabel(comment)}</span>
          <Button
            type='button'
            variant='ghost'
            className='gprv-review-text'
            onClick={() => setIsExpanded(true)}
          >
            Show comment
          </Button>
        </div>
      ) : (
        <ReviewCommentBody
          body={comment.body}
          pullRequestRef={pullRequestRef}
          suggestionComment={root}
        />
      )}
    </article>
  );
}
