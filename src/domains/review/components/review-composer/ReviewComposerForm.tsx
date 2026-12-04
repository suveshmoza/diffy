import type { SubmitEvent, KeyboardEvent, ReactNode } from 'react';

type ReviewComposerFormProps = {
  className?: string;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  onCancel: () => void;
  children: ReactNode;
};

/**
 * Semantic form wrapper for every review composer. Centralizes the keyboard
 * contract: Escape cancels, Cmd/Ctrl+Enter submits, and composer keystrokes do
 * not reach the overlay's global shortcuts.
 */
export function ReviewComposerForm({
  className,
  onSubmit,
  onCancel,
  children,
}: ReviewComposerFormProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    event.stopPropagation();
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      if (!event.currentTarget.querySelector('[data-primary-submit]:disabled')) onCancel();
      return;
    }

    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      const primary = event.currentTarget.querySelector<HTMLButtonElement>('[data-primary-submit]');
      if (primary && !primary.disabled) event.currentTarget.requestSubmit(primary);
    }
  };

  return (
    <form
      className={className}
      data-review-composer
      onSubmit={onSubmit}
      onKeyDown={handleKeyDown}
    >
      {children}
    </form>
  );
}
