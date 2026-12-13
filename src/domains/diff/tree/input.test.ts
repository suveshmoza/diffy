import assert from 'node:assert/strict';

import { test } from 'vite-plus/test';

import type { GitHubPullRequestFile } from '@/domains/github/api';

import { createFileTreeInput } from './input.ts';

const REVIEW_COMMENTS_PATTERN = /review comments/;

function makeFile(
  partial: Pick<GitHubPullRequestFile, 'filename' | 'status'> &
    Partial<Pick<GitHubPullRequestFile, 'additions' | 'deletions' | 'changes'>>,
): GitHubPullRequestFile {
  return {
    additions: 2,
    deletions: 1,
    changes: 3,
    ...partial,
  } as GitHubPullRequestFile;
}

test('builds file-tree paths, git status, and decorations for PR files', () => {
  const files = [
    makeFile({ filename: 'src/a.ts', status: 'added', additions: 4, deletions: 0, changes: 4 }),
    makeFile({ filename: 'src/b.ts', status: 'removed', additions: 0, deletions: 3, changes: 3 }),
    makeFile({ filename: 'src/c.ts', status: 'renamed' }),
    makeFile({ filename: 'src/d.ts', status: 'modified' }),
  ];

  const input = createFileTreeInput(files, new Map([['src/a.ts', 2]]));

  assert.deepEqual(input.paths, ['src/a.ts', 'src/b.ts', 'src/c.ts', 'src/d.ts']);
  assert.deepEqual(
    input.gitStatus.map((entry) => entry.status),
    ['added', 'deleted', 'renamed', 'modified'],
  );

  const decoration = input.annotationsByPath.get('src/a.ts');
  assert.ok(decoration && 'text' in decoration);
  assert.match(decoration.title ?? '', REVIEW_COMMENTS_PATTERN);
  assert.ok(decoration.parts?.some((part) => part.text === '+4'));
  assert.ok(input.preparedInput);
});

test('reuses prepared input for an unchanged path list', () => {
  const files = [makeFile({ filename: 'README.md', status: 'modified' })];
  const first = createFileTreeInput(files);
  const second = createFileTreeInput(files);
  assert.equal(first.preparedInput, second.preparedInput);
  assert.equal(first.pathsSignature, second.pathsSignature);
});
