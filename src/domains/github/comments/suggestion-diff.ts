import { parseDiffFromFile } from '@pierre/diffs';

import type { GitHubPullRequestReviewComment } from '../api';

const HUNK_HEADER = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

type SuggestionRange = {
  startLine: number;
  endLine: number;
  side: 'LEFT' | 'RIGHT';
  commit: string | undefined;
};

export function getSuggestionRange(
  comment: GitHubPullRequestReviewComment,
): SuggestionRange | null {
  const side = comment.side;
  if (!side || (comment.start_side != null && comment.start_side !== side)) {
    return null;
  }

  const originalEnd = comment.original_line;
  const endLine = originalEnd ?? comment.line;
  if (endLine == null || endLine < 1) {
    return null;
  }

  if (
    originalEnd != null &&
    comment.original_start_line == null &&
    comment.start_line != null &&
    comment.start_line !== comment.line
  ) {
    return null;
  }

  const startLine =
    (originalEnd == null ? comment.start_line : comment.original_start_line) ?? endLine;
  if (startLine < 1 || startLine > endLine) {
    return null;
  }

  return {
    startLine,
    endLine,
    side,
    commit: originalEnd == null ? comment.commit_id : comment.original_commit_id,
  };
}

/** GitHub supplies the hunk at the reviewed revision, which may differ from the current PR. */
export function readSuggestionOriginal(
  hunk: string | undefined,
  range: SuggestionRange,
): string | undefined {
  if (!hunk) {
    return undefined;
  }

  const { side, startLine, endLine } = range;
  const lines = new Map<number, string>();
  let lineNumber = 0;
  for (const row of hunk.replace(/\r\n/g, '\n').split('\n')) {
    const header = HUNK_HEADER.exec(row);
    if (header) {
      lineNumber = Number(header[side === 'LEFT' ? 1 : 2]);
      continue;
    }
    if (lineNumber === 0) {
      continue;
    }

    const marker = row[0];
    if (marker === ' ' || marker === (side === 'LEFT' ? '-' : '+')) {
      if (lineNumber >= startLine && lineNumber <= endLine) {
        lines.set(lineNumber, row.slice(1));
      }
      lineNumber += 1;
    }
  }

  if (lines.size !== endLine - startLine + 1) {
    return undefined;
  }
  return Array.from({ length: lines.size }, (_, index) => lines.get(startLine + index)).join('\n');
}

export type SuggestionRow = {
  kind: 'context' | 'removed' | 'added';
  index: number;
};

export function getSuggestionRows(original: string[], replacement: string[]): SuggestionRow[] {
  const before = original.map((line) => `${line}\n`).join('');
  const after = replacement.map((line) => `${line}\n`).join('');
  if (before === after) {
    return original.map((_, index) => ({ kind: 'context', index }));
  }

  const diff = parseDiffFromFile(
    { name: 'suggestion', contents: before },
    { name: 'suggestion', contents: after },
    { context: Infinity, disableLineMatching: true },
  );

  const rows: SuggestionRow[] = [];
  for (const hunk of diff.hunks) {
    for (const group of hunk.hunkContent) {
      if (group.type === 'context') {
        for (let offset = 0; offset < group.lines; offset += 1) {
          rows.push({ kind: 'context', index: group.deletionLineIndex + offset });
        }
      } else {
        for (let offset = 0; offset < group.deletions; offset += 1) {
          rows.push({ kind: 'removed', index: group.deletionLineIndex + offset });
        }
        for (let offset = 0; offset < group.additions; offset += 1) {
          rows.push({ kind: 'added', index: group.additionLineIndex + offset });
        }
      }
    }
  }
  return rows;
}
