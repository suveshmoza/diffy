export type CommentFormat = 'bold' | 'italic' | 'link' | 'code' | 'list' | 'quote' | 'suggestion';

const HTTPS_URL = /^https?:\/\/\S+$/i;
const SURROUNDED_BY_SPACES = /^ .+ $/;

function fenceFor(text: string, minimum: number): string {
  const lengths = (text.match(/`+/g) ?? []).map(({ length }) => length);
  return '`'.repeat(Math.max(minimum, ...lengths.map((length) => length + 1)));
}

export function formatCommentMarkdown(
  value: string,
  start: number,
  end: number,
  format: CommentFormat,
  suggestedCode = '',
) {
  if (format === 'suggestion') start = end;
  let selected = value.slice(start, end);
  let prefix = '';
  let suffix = '';
  let selectionStart = start;
  let selectionEnd: number;
  let editLinkDestination = false;

  switch (format) {
    case 'bold':
    case 'italic':
      prefix = suffix = format === 'bold' ? '**' : '_';
      selected ||= 'text';
      break;
    case 'link':
      prefix = '[';
      if (HTTPS_URL.test(selected)) {
        suffix = `](${selected.replaceAll('(', '%28').replaceAll(')', '%29')})`;
        selected = 'link text';
      } else {
        suffix = '](https://)';
        editLinkDestination = selected.length > 0;
        selected ||= 'link text';
      }
      break;
    case 'code':
      selected ||= 'code';
      if (!selected.includes('\n')) {
        prefix = suffix = fenceFor(selected, 1);
        if (
          selected.startsWith('`') ||
          selected.endsWith('`') ||
          SURROUNDED_BY_SPACES.test(selected)
        ) {
          prefix += ' ';
          suffix = ' ' + suffix;
        }
        break;
      }
      prefix = fenceFor(selected, 3) + '\n';
      suffix = '\n' + fenceFor(selected, 3);
      break;
    case 'list':
    case 'quote': {
      selected ||= format === 'list' ? 'List item' : 'Quoted text';
      const marker = format === 'list' ? '- ' : '> ';
      prefix = marker;
      selected = selected.replaceAll('\n', '\n' + marker);
      break;
    }
    case 'suggestion': {
      selected = suggestedCode;
      const fence = fenceFor(selected, 3);
      prefix = fence + 'suggestion\n';
      suffix = '\n' + fence;
      break;
    }
  }

  if (format === 'list' || format === 'quote' || format === 'suggestion' || prefix.endsWith('\n')) {
    const before = value.slice(0, start);
    const after = value.slice(end);
    if (before && !before.endsWith('\n\n'))
      prefix = (before.endsWith('\n') ? '\n' : '\n\n') + prefix;
    if (after && !after.startsWith('\n\n')) suffix += after.startsWith('\n') ? '\n' : '\n\n';
  }

  selectionStart += prefix.length;
  selectionEnd = selectionStart + selected.length;
  if (editLinkDestination) {
    selectionStart = selectionEnd + 2;
    selectionEnd = selectionStart + 'https://'.length;
  }
  return {
    value: value.slice(0, start) + prefix + selected + suffix + value.slice(end),
    selectionStart,
    selectionEnd,
  };
}
