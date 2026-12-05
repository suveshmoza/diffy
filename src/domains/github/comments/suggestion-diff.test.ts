import assert from 'node:assert/strict';

import { test } from 'vite-plus/test';

import type { GitHubPullRequestReviewComment } from '../api';
import {
  getSuggestionRange,
  getSuggestionRows,
  readSuggestionOriginal,
} from './suggestion-diff.ts';

const hunk = [
  '@@ -5,3 +10,3 @@',
  '   const retries = 3;',
  '-  const delay = 3000;',
  '+  const delay = 5000;  ',
  '   return delay;',
].join('\n');

const comment: GitHubPullRequestReviewComment = {
  id: 1,
  body: '',
  path: 'src/example.ts',
  created_at: '2026-12-05T00:00:00Z',
  html_url: '',
  user: { login: 'reviewer', avatar_url: '' },
  side: 'RIGHT',
  line: 26,
  start_line: 25,
  commit_id: 'current',
  original_line: 11,
  original_start_line: 10,
  original_commit_id: 'reviewed',
};

test('reads complete ranges from the correct side of the reviewed hunk', () => {
  const right = getSuggestionRange(comment);
  assert.ok(right);
  assert.equal(right.commit, 'reviewed');
  assert.equal(
    readSuggestionOriginal(hunk, right),
    '  const retries = 3;\n  const delay = 5000;  ',
  );
  assert.equal(
    readSuggestionOriginal(hunk, { ...right, startLine: 5, endLine: 6, side: 'LEFT' }),
    '  const retries = 3;\n  const delay = 3000;',
  );
  assert.equal(readSuggestionOriginal(hunk, { ...right, endLine: 13 }), undefined);
  assert.equal(getSuggestionRange({ ...comment, start_side: 'LEFT' }), null);
  assert.equal(getSuggestionRange({ ...comment, original_start_line: null }), null);
});

test('retains context and whitespace changes, and represents an empty suggestion as a deletion', () => {
  assert.deepEqual(
    getSuggestionRows(['keep', '  replace', 'also keep'], ['keep', 'replace', 'also keep']),
    [
      { kind: 'context', index: 0 },
      { kind: 'removed', index: 1 },
      { kind: 'added', index: 1 },
      { kind: 'context', index: 2 },
    ],
  );
  assert.deepEqual(getSuggestionRows(['', 'remove'], []), [
    { kind: 'removed', index: 0 },
    { kind: 'removed', index: 1 },
  ]);
});
