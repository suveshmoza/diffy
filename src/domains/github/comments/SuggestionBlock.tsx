import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import type { GitHubPullRequestRef, GitHubPullRequestReviewComment } from '../api';
import { CodeSnippetText } from './CodeSnippetText';
import { permalinkFileQueryOptions } from './permalink-query';
import { getSuggestionRange, getSuggestionRows, readSuggestionOriginal } from './suggestion-diff';
import { useCodeSnippetHighlight } from './useCodeSnippetHighlight';

type SuggestionBlockProps = {
  replacement: string;
  comment?: GitHubPullRequestReviewComment;
  pullRequestRef?: GitHubPullRequestRef;
  selectedCode?: string;
  path?: string;
};

type SuggestionPreviewProps = {
  replacement: string;
  original?: string;
  path?: string;
  rangeLabel?: string;
  isLoading?: boolean;
};

export function SuggestionBlock({
  replacement,
  comment,
  pullRequestRef,
  selectedCode,
  path: selectedPath,
}: SuggestionBlockProps) {
  const range = comment ? getSuggestionRange(comment) : null;
  const path = comment?.path ?? selectedPath;
  const original =
    selectedCode ?? (range ? readSuggestionOriginal(comment?.diff_hunk, range) : undefined);
  const rangeLabel = range
    ? range.startLine === range.endLine
      ? `Line ${range.startLine}`
      : `Lines ${range.startLine}–${range.endLine}`
    : undefined;

  if (original === undefined && range?.side === 'RIGHT' && range.commit && path && pullRequestRef) {
    return (
      <SuggestionAtRevision
        source={{
          owner: pullRequestRef.owner,
          repo: pullRequestRef.repo,
          ref: range.commit,
          path,
          startLine: range.startLine,
          endLine: range.endLine,
        }}
        replacement={replacement}
        rangeLabel={rangeLabel}
      />
    );
  }

  return <SuggestionPreview {...{ replacement, original, path, rangeLabel }} />;
}

function SuggestionAtRevision({
  source,
  replacement,
  rangeLabel,
}: Pick<SuggestionPreviewProps, 'replacement' | 'rangeLabel'> & {
  source: Parameters<typeof permalinkFileQueryOptions>[0];
}) {
  const { data, isPending } = useQuery({
    ...permalinkFileQueryOptions(source),
    retry: false,
  });
  const original =
    data?.startLine === source.startLine && data.endLine === source.endLine
      ? data.lines.join('\n')
      : undefined;
  return (
    <SuggestionPreview
      replacement={replacement}
      original={original}
      path={source.path}
      rangeLabel={rangeLabel}
      isLoading={isPending}
    />
  );
}

function SuggestionPreview({
  replacement,
  original,
  path,
  rangeLabel,
  isLoading,
}: SuggestionPreviewProps) {
  const before = useMemo(() => original?.split('\n'), [original]);
  const after = useMemo(() => (replacement === '' ? [] : replacement.split('\n')), [replacement]);
  const rows = useMemo(
    () => (before ? getSuggestionRows(before, after) : undefined),
    [before, after],
  );
  const originalTokens = useCodeSnippetHighlight(path ?? '', path ? original : undefined);
  const replacementTokens = useCodeSnippetHighlight(
    path ?? '',
    path && after.length > 0 ? replacement : undefined,
  );
  const title = after.length === 0 ? 'Suggested deletion' : 'Suggested change';

  return (
    <div
      className='gprv-markdown-suggestion'
      aria-busy={isLoading || undefined}
    >
      <div className='gprv-markdown-suggestion-label'>
        <span>{title}</span>
        {rangeLabel ? <span className='gprv-markdown-suggestion-range'>{rangeLabel}</span> : null}
      </div>
      {rows == null ? (
        <div
          className='gprv-markdown-suggestion-status'
          role='status'
        >
          {isLoading ? 'Loading original lines…' : 'Original lines unavailable'}
        </div>
      ) : rows.every(({ kind }) => kind === 'context') ? (
        <div className='gprv-markdown-suggestion-status'>No changes</div>
      ) : null}
      {before || after.length > 0 ? (
        <pre>
          <code aria-label={before ? 'Suggested change diff' : 'Proposed code'}>
            {(rows ?? after.map((_, index) => ({ kind: 'context' as const, index }))).map(
              ({ kind, index: lineIndex }, rowIndex) => {
                const useOriginal = before != null && kind !== 'added';
                const line = (useOriginal ? before : after)[lineIndex] ?? '';
                const tokens = (useOriginal ? originalTokens : replacementTokens)?.[lineIndex];
                return (
                  <span
                    key={rowIndex}
                    className='gprv-markdown-suggestion-row'
                    data-change={kind}
                  >
                    <span
                      className='gprv-markdown-suggestion-marker'
                      aria-hidden='true'
                    >
                      {kind === 'removed' ? '−' : kind === 'added' ? '+' : ''}
                    </span>
                    {kind === 'context' ? null : (
                      <span className='sr-only'>
                        {kind === 'removed' ? 'Removed: ' : 'Added: '}
                      </span>
                    )}
                    <CodeSnippetText
                      className='gprv-markdown-suggestion-code'
                      line={line}
                      tokens={tokens}
                    />
                  </span>
                );
              },
            )}
          </code>
        </pre>
      ) : null}
    </div>
  );
}
