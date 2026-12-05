import assert from 'node:assert/strict';

import { test, vi } from 'vite-plus/test';

test('restores local drafts after the review session is recreated and clears only the draft requested', async () => {
  const values = new Map<string, string>();
  vi.stubGlobal('browser', {});
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, body: string) => values.set(key, body),
    removeItem: (key: string) => values.delete(key),
  });

  const drafts = await import('./review-session');
  const ref = { owner: 'example', repo: 'project', pullNumber: 8, url: '' };
  const replyKey = drafts.getCommentDraftKey(ref, 'reply', 21);
  drafts.writeLocalReviewDraft(replyKey, 'Reply before refreshing');
  drafts.upsertReviewDraft(ref, {
    itemId: 'file',
    path: 'sample.ts',
    draftId: 'draft',
    range: { start: 4, end: 4 },
    body: 'Initial text',
    headSha: 'reviewed',
  });
  drafts.updateReviewDraftBody(ref, 'draft', 'Last edit');
  drafts.setReviewDraftClosed(ref, 'draft', true);
  drafts.syncReviewQueue(ref, [], true);
  drafts.clearAllReviewSessions();

  assert.equal(drafts.readLocalReviewDraft(replyKey), 'Reply before refreshing');
  assert.equal(drafts.getReviewDraft(ref, 'draft')?.body, 'Last edit');
  assert.equal(drafts.getReviewDraft(ref, 'draft')?.closed, true);
  assert.equal(drafts.getReviewDraft(ref, 'draft')?.headSha, 'reviewed');
  const otherPr = { ...ref, pullNumber: 9 };
  assert.equal(drafts.readLocalReviewDraft(drafts.getCommentDraftKey(otherPr, 'reply', 21)), '');

  drafts.removeReviewDraft(ref, 'draft');
  drafts.clearAllReviewSessions();
  assert.equal(drafts.getReviewDraft(ref, 'draft'), undefined);
  assert.equal(drafts.readLocalReviewDraft(replyKey), 'Reply before refreshing');
});
