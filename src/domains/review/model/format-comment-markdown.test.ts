import assert from 'node:assert/strict';

import { parseDiffFromFile } from '@pierre/diffs';
import { test } from 'vite-plus/test';

import { formatCommentMarkdown } from './format-comment-markdown.ts';
import { getSelectedCode } from './selected-code.ts';

test('formats the selection and places the cursor at the next edit', () => {
  const bold = formatCommentMarkdown('Start here', 6, 10, 'bold');
  assert.deepEqual(bold, { value: 'Start **here**', selectionStart: 8, selectionEnd: 12 });
  const link = formatCommentMarkdown('See docs', 4, 8, 'link');
  assert.equal(link.value, 'See [docs](https://)');
  assert.equal(link.value.slice(link.selectionStart, link.selectionEnd), 'https://');
  const url = 'https://example.com';
  const linkedUrl = formatCommentMarkdown(url, 0, url.length, 'link');
  assert.equal(linkedUrl.value, '[link text](https://example.com)');
  assert.equal(
    linkedUrl.value.slice(linkedUrl.selectionStart, linkedUrl.selectionEnd),
    'link text',
  );
});

test('inserts the selected PR lines in a suggestion without replacing draft prose', () => {
  const before = { name: 'sample.ts', contents: 'const n = 1;\n  const x = 1;\nconst y = 2;\n' };
  const after = { ...before, contents: 'const n = 1;\n  const x = 4;\nconst y = 2;\n' };
  const diff = parseDiffFromFile(before, after);
  const selected = getSelectedCode(diff, { start: 2, end: 3, side: 'additions' });
  assert.equal(selected, '  const x = 4;\nconst y = 2;');
  assert.equal(getSelectedCode(diff, { start: 2, end: 3, side: 'deletions' }), undefined);
  assert.equal(getSelectedCode(diff, { start: 2, end: 4 }), undefined);

  const prose = 'Please simplify this';
  const suggestion = formatCommentMarkdown(prose, 0, prose.length, 'suggestion', selected);
  assert.equal(suggestion.value, prose + '\n\n```suggestion\n' + selected + '\n```');
  assert.equal(
    suggestion.value.slice(suggestion.selectionStart, suggestion.selectionEnd),
    selected,
  );
});
