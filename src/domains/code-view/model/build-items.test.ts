import assert from 'node:assert/strict';

import { afterEach, test } from 'vite-plus/test';

import type { GitHubPullRequest, GitHubPullRequestFile } from '@/domains/github/api';

import {
  buildCodeViewItems,
  getCodeViewItemIdForFile,
  invalidateCodeViewItemsCache,
  isLargePullRequestData,
} from './build-items.ts';
import { getItemPath } from './comments.ts';

const ref = {
  owner: 'example',
  repo: 'diffy',
  pullNumber: 42,
  url: 'https://github.com/example/diffy/pull/42',
};

const pullRequest = {
  head: { sha: 'abc123' },
  base: { sha: 'def456' },
} as GitHubPullRequest;

function makeFile(
  partial: Pick<GitHubPullRequestFile, 'filename' | 'status'> &
    Partial<
      Pick<
        GitHubPullRequestFile,
        'previous_filename' | 'patch' | 'additions' | 'deletions' | 'changes'
      >
    >,
): GitHubPullRequestFile {
  return {
    additions: 1,
    deletions: 1,
    changes: 2,
    patch: '@@ -1 +1 @@\n-old\n+new',
    ...partial,
  } as GitHubPullRequestFile;
}

afterEach(() => {
  invalidateCodeViewItemsCache();
});

test('builds code-view items that map file-tree paths to scrollable item ids', () => {
  const textFile = makeFile({ filename: 'src/app.ts', status: 'modified' });
  const imageFile = makeFile({
    filename: 'assets/logo.png',
    status: 'added',
    patch: undefined,
    additions: 0,
    deletions: 0,
    changes: 0,
  });
  const binaryFile = makeFile({
    filename: 'vendor/font.woff2',
    status: 'modified',
    patch: undefined,
    additions: 0,
    deletions: 0,
    changes: 0,
  });
  const patch = [
    'diff --git a/src/app.ts b/src/app.ts',
    '--- a/src/app.ts',
    '+++ b/src/app.ts',
    textFile.patch,
  ].join('\n');

  const result = buildCodeViewItems({
    ref,
    pullRequest,
    files: [textFile, imageFile, binaryFile],
    patch,
  });

  assert.equal(result.items.length, 3);
  assert.equal(result.fileByPath.get('src/app.ts')?.filename, 'src/app.ts');
  assert.equal(getItemPath(result.items[0]!), 'src/app.ts');
  assert.equal(getCodeViewItemIdForFile(textFile, result.diffPathSet), 'diff:src/app.ts');
  assert.equal(result.items[0]!.id, 'diff:src/app.ts');
  assert.equal(getCodeViewItemIdForFile(imageFile, result.diffPathSet), 'media:assets/logo.png');
  assert.equal(result.items[1]!.id, 'media:assets/logo.png');
  assert.equal(getCodeViewItemIdForFile(binaryFile, result.diffPathSet), 'media:vendor/font.woff2');
  assert.equal(result.items[2]!.id, 'media:vendor/font.woff2');
});

test('falls back to a file item when the aggregate patch does not cover a text file', () => {
  const uncovered = makeFile({
    filename: 'src/uncovered.ts',
    status: 'modified',
    patch: '@@ -1 +1 @@\n-old\n+new',
  });

  const result = buildCodeViewItems({
    ref,
    pullRequest,
    files: [uncovered],
    // Non-empty aggregate patch that does not mention this file.
    patch: [
      'diff --git a/README.md b/README.md',
      '--- a/README.md',
      '+++ b/README.md',
      '@@ -1 +1 @@',
      '-docs',
      '+Docs',
    ].join('\n'),
  });

  assert.equal(result.items.length, 1);
  assert.equal(result.items[0]!.type, 'file');
  assert.equal(result.items[0]!.id, 'file:src/uncovered.ts');
  assert.equal(getCodeViewItemIdForFile(uncovered, result.diffPathSet), 'file:src/uncovered.ts');
  assert.equal(getItemPath(result.items[0]!), 'src/uncovered.ts');
});

test('treats patchless renames as media items (no GitHub text hunk)', () => {
  const renamed = makeFile({
    filename: 'src/new-name.ts',
    previous_filename: 'src/old-name.ts',
    status: 'renamed',
    patch: undefined,
    changes: 0,
    additions: 0,
    deletions: 0,
  });

  const result = buildCodeViewItems({
    ref,
    pullRequest,
    files: [renamed],
    patch: '',
  });

  assert.equal(result.items.length, 1);
  assert.equal(result.items[0]!.id, 'media:src/new-name.ts');
  assert.equal(getCodeViewItemIdForFile(renamed, result.diffPathSet), 'media:src/new-name.ts');
});

test('reuses cached code-view items for the same PR head and invalidates on demand', () => {
  const file = makeFile({ filename: 'README.md', status: 'modified' });
  const patch = [
    'diff --git a/README.md b/README.md',
    '--- a/README.md',
    '+++ b/README.md',
    file.patch,
  ].join('\n');
  const content = { ref, pullRequest, files: [file], patch };

  const first = buildCodeViewItems(content);
  const second = buildCodeViewItems(content);
  assert.equal(first, second);

  invalidateCodeViewItemsCache(ref);
  const third = buildCodeViewItems(content);
  assert.notEqual(first, third);
  assert.equal(third.items[0]!.id, 'diff:README.md');
});

test('flags large pull requests by file count or patch size', () => {
  assert.equal(isLargePullRequestData({ files: [], patch: '' }), false);
  assert.equal(
    isLargePullRequestData({
      files: Array.from({ length: 151 }, (_, index) =>
        makeFile({ filename: `f${index}.ts`, status: 'modified' }),
      ),
      patch: '',
    }),
    true,
  );
  assert.equal(isLargePullRequestData({ files: [], patch: 'x'.repeat(500_001) }), true);
});
