import { IconCommentSuggest } from '@pierre/icons';
import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
} from 'react';

import type { RenderGitHubCommentBodyOptions } from '@/domains/github/comments/markdown';
import {
  formatCommentMarkdown,
  type CommentFormat,
} from '@/domains/review/model/format-comment-markdown';
import { useReviewOptional } from '@/domains/review/providers/ReviewContext';
import { Button } from '@/shared/ui/button';
import { cn } from '@/shared/utils';

import { ReviewCommentBody } from './ReviewCommentBody';

type ComposerMode = 'write' | 'preview';

const MODE_OPTIONS = [
  {
    value: 'write' as const,
    label: 'Write',
  },
  {
    value: 'preview' as const,
    label: 'Preview',
  },
] as const;

function modeToggleButtonClassName(isSelected: boolean) {
  return cn(
    'gprv-review-text inline-flex h-8 shrink-0 items-center justify-center rounded-md px-2.5 font-medium whitespace-nowrap transition-colors outline-none',
    'focus-visible:ring-2 focus-visible:ring-ring',
    'disabled:pointer-events-none disabled:opacity-50',
    isSelected
      ? 'bg-muted text-foreground'
      : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
  );
}

type ReviewMarkdownComposerProps = RenderGitHubCommentBodyOptions & {
  value: string;
  onChange: (value: string) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  rows?: number;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
};

export const ReviewMarkdownComposer = forwardRef(function ReviewMarkdownComposer(
  {
    value,
    onChange,
    onKeyDown,
    placeholder,
    rows = 3,
    disabled = false,
    id,
    'aria-label': ariaLabel,
    'aria-invalid': ariaInvalid,
    'aria-describedby': ariaDescribedBy,
    pullRequestRef: pullRequestRefProp,
    suggestionComment,
    suggestionOriginal,
    suggestionPath,
  }: ReviewMarkdownComposerProps,
  ref: Ref<HTMLTextAreaElement>,
) {
  const reviewContext = useReviewOptional();
  const pullRequestRef = pullRequestRefProp ?? reviewContext?.meta.pullRequestRef;
  const [mode, setMode] = useState<ComposerMode>('write');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const setTextareaRef = useCallback(
    (node: HTMLTextAreaElement | null) => {
      textareaRef.current = node;
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref],
  );

  const handleModeChange = useCallback((next: ComposerMode) => {
    setMode(next);
  }, []);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || mode !== 'write') return;
    textarea.style.height = 'auto';
    textarea.style.height = `${textarea.scrollHeight + 2}px`;
  }, [mode, value]);

  function formatSelection(format: CommentFormat) {
    const textarea = textareaRef.current;
    if (!textarea || disabled) return;
    const next = formatCommentMarkdown(
      value,
      textarea.selectionStart,
      textarea.selectionEnd,
      format,
      suggestionOriginal,
    );
    onChange(next.value);
    requestAnimationFrame(() => {
      textarea.focus({ preventScroll: true });
      textarea.setSelectionRange(next.selectionStart, next.selectionEnd);
    });
  }

  function handleEditorKeys(event: KeyboardEvent<HTMLTextAreaElement>) {
    onKeyDown?.(event);
    if (
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      !(event.metaKey || event.ctrlKey) ||
      event.altKey
    )
      return;
    const key = event.key.toLowerCase();
    const format = key === 'b' ? 'bold' : key === 'i' ? 'italic' : key === 'k' ? 'link' : null;
    if (format) {
      event.preventDefault();
      formatSelection(format);
    }
  }

  useEffect(() => {
    if (mode !== 'write') {
      return;
    }
    textareaRef.current?.focus({ preventScroll: true });
  }, [mode]);

  return (
    <div className='grid min-w-0 gap-2'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div
          role='group'
          aria-label='Comment editor mode'
          className='inline-flex w-fit items-center gap-0.5'
        >
          {MODE_OPTIONS.map((option) => {
            const isSelected = mode === option.value;
            return (
              <button
                key={option.value}
                type='button'
                aria-pressed={isSelected}
                disabled={disabled}
                onClick={() => handleModeChange(option.value)}
                className={modeToggleButtonClassName(isSelected)}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        {mode === 'write' && suggestionOriginal !== undefined ? (
          <Button
            type='button'
            variant='secondary'
            className='gprv-review-text'
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => formatSelection('suggestion')}
          >
            <IconCommentSuggest
              className='size-4'
              aria-hidden='true'
            />
            Suggest changes
          </Button>
        ) : null}
      </div>
      {mode === 'write' ? (
        <textarea
          ref={setTextareaRef}
          id={id}
          className='gprv-review-text flex max-h-80 min-h-20 w-full resize-none rounded-lg border border-input bg-transparent px-2.5 py-2 transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50'
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleEditorKeys}
          placeholder={placeholder}
          rows={rows}
          disabled={disabled}
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
        />
      ) : (
        <div className='gprv-review-text flex min-h-20 w-full rounded-lg border border-input bg-transparent px-2.5 py-2'>
          <ReviewCommentBody
            body={value}
            pullRequestRef={pullRequestRef}
            suggestionComment={suggestionComment}
            suggestionOriginal={suggestionOriginal}
            suggestionPath={suggestionPath}
            className='mt-0'
          />
        </div>
      )}
    </div>
  );
});
