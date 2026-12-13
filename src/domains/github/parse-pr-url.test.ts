import assert from 'node:assert/strict';

import { test } from 'vite-plus/test';

import { parseGitHubPullRequestUrl } from './api.ts';
import { isPullRequestPage } from './page.ts';

test('parses canonical GitHub pull request URLs', () => {
  assert.deepEqual(parseGitHubPullRequestUrl('https://github.com/suveshmoza/diffy/pull/7'), {
    owner: 'suveshmoza',
    repo: 'diffy',
    pullNumber: 7,
    url: 'https://github.com/suveshmoza/diffy/pull/7',
  });

  assert.deepEqual(
    parseGitHubPullRequestUrl('https://github.com/suveshmoza/diffy/pull/7/files?diff=split'),
    {
      owner: 'suveshmoza',
      repo: 'diffy',
      pullNumber: 7,
      url: 'https://github.com/suveshmoza/diffy/pull/7/files?diff=split',
    },
  );
});

test('rejects non-PR URLs and empty input', () => {
  assert.equal(parseGitHubPullRequestUrl(null), null);
  assert.equal(parseGitHubPullRequestUrl(''), null);
  assert.equal(parseGitHubPullRequestUrl('https://github.com/suveshmoza/diffy'), null);
  assert.equal(parseGitHubPullRequestUrl('https://github.com/suveshmoza/diffy/issues/7'), null);
  assert.equal(parseGitHubPullRequestUrl('https://gitlab.com/suveshmoza/diffy/pull/7'), null);
});

test('detects pull request pages for the content-script gate', () => {
  assert.equal(isPullRequestPage('https://github.com/suveshmoza/diffy/pull/7'), true);
  assert.equal(isPullRequestPage('https://github.com/suveshmoza/diffy/pull/7/commits'), true);
  assert.equal(isPullRequestPage('https://github.com/suveshmoza/diffy'), false);
});
