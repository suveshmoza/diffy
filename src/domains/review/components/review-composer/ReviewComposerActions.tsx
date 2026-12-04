import type { ReactNode } from 'react';

import { Button } from '@/shared/ui/button';
import { cn } from '@/shared/utils';

type ReviewComposerActionsProps = {
  error: string | null;
  errorId: string;
  tokenHint: string | null;
  isSubmitting: boolean;
  submitLabel: ReactNode;
  submittingLabel: string;
  onCancel: () => void;
  onDiscard?: () => void;
  secondarySubmitLabel?: ReactNode;
  /** The edit composer keeps its own spacing before these rows. */
  hintSpacing?: boolean;
};

/** Token hint, error message, and Cancel/Submit footer shared by all composers. */
export function ReviewComposerActions({
  error,
  errorId,
  tokenHint,
  isSubmitting,
  submitLabel,
  submittingLabel,
  onCancel,
  onDiscard,
  secondarySubmitLabel,
  hintSpacing = true,
}: ReviewComposerActionsProps) {
  return (
    <>
      {tokenHint ? (
        <p className={cn('gprv-review-text text-muted-foreground', hintSpacing && 'mt-2')}>
          {tokenHint}
        </p>
      ) : null}
      {error ? (
        <p
          id={errorId}
          role='alert'
          className={cn('gprv-review-text text-destructive', hintSpacing && 'mt-2')}
        >
          {error}
        </p>
      ) : null}
      <div className='mt-3 flex flex-wrap items-center justify-between gap-2'>
        <kbd className='gprv-review-meta text-muted-foreground [font-family:inherit]'>
          ⌘ / Ctrl + Enter
        </kbd>
        <div className='ms-auto flex max-w-full flex-wrap justify-end gap-2'>
          {onDiscard ? (
            <Button
              type='button'
              variant='ghost'
              className='gprv-review-text'
              onClick={onDiscard}
              disabled={isSubmitting}
            >
              Discard draft
            </Button>
          ) : null}
          <Button
            type='button'
            variant='ghost'
            className='gprv-review-text'
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Close
          </Button>
          {secondarySubmitLabel ? (
            <Button
              type='submit'
              name='review-action'
              value='secondary'
              variant='outline'
              className='gprv-review-text'
              disabled={isSubmitting}
            >
              {secondarySubmitLabel}
            </Button>
          ) : null}
          <Button
            type='submit'
            data-primary-submit
            className='gprv-review-text'
            disabled={isSubmitting}
            aria-busy={isSubmitting}
          >
            {isSubmitting ? submittingLabel : submitLabel}
          </Button>
        </div>
      </div>
    </>
  );
}
