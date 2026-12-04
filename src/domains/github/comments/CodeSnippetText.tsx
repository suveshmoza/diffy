import type { ThemedToken } from '@pierre/diffs';
import type { CSSProperties } from 'react';

const FONT_STYLE_ITALIC = 1;
const FONT_STYLE_BOLD = 2;

function tokenStyle(token: ThemedToken): CSSProperties | undefined {
  const style: CSSProperties = {};
  if (token.htmlStyle != null) {
    Object.assign(style, token.htmlStyle);
  } else {
    if (token.color != null) {
      style.color = token.color;
    }
    if (token.bgColor != null) {
      style.backgroundColor = token.bgColor;
    }
  }
  if (token.fontStyle != null) {
    if ((token.fontStyle & FONT_STYLE_ITALIC) !== 0) {
      style.fontStyle = 'italic';
    }
    if ((token.fontStyle & FONT_STYLE_BOLD) !== 0) {
      style.fontWeight = 'bold';
    }
  }
  return Object.keys(style).length > 0 ? style : undefined;
}

export function CodeSnippetText({
  line,
  tokens,
  className,
}: {
  line: string;
  tokens: ThemedToken[] | undefined;
  className: string;
}) {
  if (tokens == null || tokens.length === 0) {
    return <span className={className}>{line || ' '}</span>;
  }

  return (
    <span className={className}>
      {tokens.map((token, tokenIndex) => (
        <span
          key={`${token.offset}:${tokenIndex}`}
          style={tokenStyle(token)}
        >
          {token.content}
        </span>
      ))}
    </span>
  );
}
