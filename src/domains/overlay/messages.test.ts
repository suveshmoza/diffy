import assert from 'node:assert/strict';

import { test } from 'vite-plus/test';

import {
  isOverlayFrameMessage,
  isOverlayHostMessage,
  OVERLAY_CHILD_SOURCE,
  OVERLAY_PARENT_SOURCE,
} from './messages.ts';

test('accepts host messages from the content-script source', () => {
  assert.equal(
    isOverlayHostMessage({ source: OVERLAY_PARENT_SOURCE, type: 'mount', pullRequestUrl: 'x' }),
    true,
  );
  assert.equal(isOverlayHostMessage({ source: OVERLAY_PARENT_SOURCE, type: 'layout' }), true);
  assert.equal(isOverlayHostMessage({ source: OVERLAY_CHILD_SOURCE, type: 'ready' }), false);
  assert.equal(isOverlayHostMessage({ type: 'mount' }), false);
  assert.equal(isOverlayHostMessage(null), false);
  assert.equal(isOverlayHostMessage('mount'), false);
});

test('accepts frame messages from the overlay iframe source', () => {
  assert.equal(isOverlayFrameMessage({ source: OVERLAY_CHILD_SOURCE, type: 'ready' }), true);
  assert.equal(isOverlayFrameMessage({ source: OVERLAY_CHILD_SOURCE, type: 'close' }), true);
  assert.equal(isOverlayFrameMessage({ source: OVERLAY_PARENT_SOURCE, type: 'unmount' }), false);
  assert.equal(isOverlayFrameMessage({}), false);
});
