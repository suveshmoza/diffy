import {
  renderGitHubCommentBody,
  type RenderGitHubCommentBodyOptions,
} from '@/domains/github/comments/markdown';
import { cn } from '@/shared/utils';

type ReviewCommentBodyProps = RenderGitHubCommentBodyOptions & {
  body: string;
  emptyMessage?: string;
  className?: string;
};

export function ReviewCommentBody({
  body,
  pullRequestRef,
  suggestionComment,
  suggestionOriginal,
  suggestionPath,
  emptyMessage = 'Nothing to preview',
  className,
}: ReviewCommentBodyProps) {
  const trimmed = body.trim();

  if (!trimmed) {
    return (
      <p className={cn('gprv-review-text mt-1 min-w-0 text-muted-foreground italic', className)}>
        {emptyMessage}
      </p>
    );
  }

  return (
    <div className={cn('gprv-review-text mt-1 min-w-0 text-foreground', className)}>
      {renderGitHubCommentBody(body, {
        pullRequestRef,
        suggestionComment,
        suggestionOriginal,
        suggestionPath,
      })}
    </div>
  );
}
