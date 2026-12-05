import type { FileDiffMetadata, SelectedLineRange } from '@pierre/diffs';

const TRAILING_NEWLINE = /\r?\n$/;

/** A suggestion replaces a contiguous selection on the PR side of the diff. */
export function getSelectedCode(
  diff: FileDiffMetadata,
  range: SelectedLineRange,
): string | undefined {
  if (range.side === 'deletions' || range.endSide === 'deletions') return;

  const start = Math.min(range.start, range.end);
  const end = Math.max(range.start, range.end);
  for (const hunk of diff.hunks) {
    if (start < hunk.additionStart || end >= hunk.additionStart + hunk.additionCount) continue;
    const offset = hunk.additionLineIndex + start - hunk.additionStart;
    const lines = diff.additionLines.slice(offset, offset + end - start + 1);
    if (lines.length === end - start + 1) {
      return lines.map((line) => line.replace(TRAILING_NEWLINE, '')).join('\n');
    }
  }
}
