import type { ReactNode } from 'react';

import { useGitHubAuth } from '@/domains/github/auth/GitHubAuthProvider';

type ReviewComposerAuthorProps = {
  children: ReactNode;
};

/** Avatar + login header shared by the comment and reply composers. */
export function ReviewComposerAuthor({ children }: ReviewComposerAuthorProps) {
  const { viewerUser } = useGitHubAuth();
  return (
    <div className='grid min-w-0'>
      {viewerUser ? (
        <div className='flex min-w-0 items-center gap-2'>
          <span
            className='gprv-review-meta grid size-6 shrink-0 place-items-center overflow-hidden rounded-full bg-muted font-semibold text-muted-foreground'
            aria-hidden='true'
          >
            {viewerUser.avatar_url ? (
              <img
                src={viewerUser.avatar_url}
                alt=''
                width={24}
                height={24}
                loading='lazy'
                className='size-full object-cover'
              />
            ) : (
              viewerUser.login.slice(0, 1).toUpperCase()
            )}
          </span>
          <strong className='gprv-review-author [overflow-wrap:anywhere]'>
            {viewerUser.login}
          </strong>
        </div>
      ) : null}
      {children}
    </div>
  );
}
