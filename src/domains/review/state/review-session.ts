import type { SelectedLineRange } from '@pierre/diffs';

import { getPullRequestRefPrefix, type GitHubPullRequestRef } from '@/domains/github/api';
import type { QueuedComment } from '@/domains/review/model/comment-queue';

export type PersistedReviewDraft = {
  itemId: string;
  path: string;
  draftId: string;
  range: SelectedLineRange;
  body: string;
  closed?: boolean;
  headSha?: string;
};

type ReviewSession = {
  queue: QueuedComment[];
  isBatchMode: boolean;
  drafts: PersistedReviewDraft[];
};

const sessions = new Map<string, ReviewSession>();

function sessionKey(ref: GitHubPullRequestRef): string {
  return getPullRequestRefPrefix(ref);
}

function emptySession(): ReviewSession {
  return { queue: [], isBatchMode: false, drafts: [] };
}

function persistSession(ref: GitHubPullRequestRef, session: ReviewSession): void {
  const key = sessionKey(ref);
  if (session.queue.length === 0 && session.drafts.length === 0 && !session.isBatchMode) {
    sessions.delete(key);
    return;
  }

  sessions.set(key, session);
}

function readInlineDrafts(ref: GitHubPullRequestRef): PersistedReviewDraft[] {
  try {
    const drafts: unknown = JSON.parse(readLocalReviewDraft(`inline:${sessionKey(ref)}`) || '[]');
    if (Array.isArray(drafts)) {
      return drafts.filter(
        (draft) =>
          typeof draft?.draftId === 'string' &&
          typeof draft.itemId === 'string' &&
          typeof draft.path === 'string' &&
          typeof draft.body === 'string' &&
          Number.isInteger(draft.range?.start) &&
          Number.isInteger(draft.range?.end),
      );
    }
  } catch {
    // A draft cache should never block opening a PR.
  }
  return [];
}

function persistInlineDrafts(ref: GitHubPullRequestRef, drafts: PersistedReviewDraft[]): void {
  const session = getReviewSession(ref);
  writeLocalReviewDraft(`inline:${sessionKey(ref)}`, drafts.length ? JSON.stringify(drafts) : '');
  persistSession(ref, { ...session, drafts });
}

export function getReviewSession(ref: GitHubPullRequestRef): ReviewSession {
  const key = sessionKey(ref);
  const cached = sessions.get(key);
  if (cached) return cached;

  const session = { ...emptySession(), drafts: readInlineDrafts(ref) };
  sessions.set(key, session);
  return session;
}

export function getReviewDraft(ref: GitHubPullRequestRef, draftId: string) {
  return getReviewSession(ref).drafts.find((draft) => draft.draftId === draftId);
}

export function setReviewDraftClosed(ref: GitHubPullRequestRef, draftId: string, closed: boolean) {
  const drafts = readInlineDrafts(ref).map((draft) =>
    draft.draftId === draftId ? { ...draft, closed } : draft,
  );
  persistInlineDrafts(ref, drafts);
}

export function syncReviewQueue(
  ref: GitHubPullRequestRef,
  queue: QueuedComment[],
  isBatchMode: boolean,
): void {
  const session = getReviewSession(ref);
  persistSession(ref, { ...session, queue, isBatchMode });
}

export function upsertReviewDraft(ref: GitHubPullRequestRef, draft: PersistedReviewDraft): void {
  const drafts = readInlineDrafts(ref).filter((entry) => entry.draftId !== draft.draftId);
  drafts.push(draft);
  persistInlineDrafts(ref, drafts);
}

export function updateReviewDraftBody(
  ref: GitHubPullRequestRef,
  draftId: string,
  body: string,
): void {
  const drafts = readInlineDrafts(ref).map((draft) =>
    draft.draftId === draftId ? { ...draft, body } : draft,
  );
  persistInlineDrafts(ref, drafts);
}

export function removeReviewDraft(ref: GitHubPullRequestRef, draftId: string): void {
  const drafts = readInlineDrafts(ref).filter((draft) => draft.draftId !== draftId);
  persistInlineDrafts(ref, drafts);
}

export function clearAllReviewSessions(): void {
  sessions.clear();
}

const draftStoragePrefix = 'diffy-review-drafts:v1:';
const transientDrafts = new Map<string, string>();

export function getCommentDraftKey(
  ref: GitHubPullRequestRef,
  kind: 'reply' | 'edit',
  commentId: number,
): string {
  return `${kind}:${sessionKey(ref)}:${commentId}`;
}

export function readLocalReviewDraft(key: string): string {
  const transient = transientDrafts.get(key);
  if (transient !== undefined) return transient;
  try {
    return globalThis.localStorage?.getItem(draftStoragePrefix + key) ?? '';
  } catch {
    return '';
  }
}

export function writeLocalReviewDraft(key: string, value: string): void {
  try {
    if (globalThis.localStorage) {
      if (value) globalThis.localStorage.setItem(draftStoragePrefix + key, value);
      else globalThis.localStorage.removeItem(draftStoragePrefix + key);
      transientDrafts.delete(key);
      return;
    }
  } catch {
    // Keep the draft in memory when storage is unavailable.
  }
  transientDrafts.set(key, value);
}
