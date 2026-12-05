import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import remarkGfm from 'remark-gfm';

import type { GitHubPullRequestRef, GitHubPullRequestReviewComment } from '@/domains/github/api';
import { preprocessGithubCommentAutolinks } from '@/domains/github/comments/autolinks';
import { CodeSnippetText } from '@/domains/github/comments/CodeSnippetText';
import { parseGitHubPermalink } from '@/domains/github/comments/parse-github-permalink';
import { PermalinkCodeEmbed } from '@/domains/github/comments/PermalinkCodeEmbed';
import { remarkCommentLineBreaks } from '@/domains/github/comments/remark-comment-line-breaks';
import { SuggestionBlock } from '@/domains/github/comments/SuggestionBlock';
import { useCodeSnippetHighlight } from '@/domains/github/comments/useCodeSnippetHighlight';
import { Button } from '@/shared/ui/button';

export type RenderGitHubCommentBodyOptions = {
  pullRequestRef?: GitHubPullRequestRef;
  suggestionComment?: GitHubPullRequestReviewComment;
  suggestionOriginal?: string;
  suggestionPath?: string;
};

const SuggestionContext = createContext<RenderGitHubCommentBodyOptions>({});

const TRAILING_NEWLINE = /\n$/;
const CODE_LANGUAGE_CLASS = /(?:lang(?:uage)?-)(\S+)/;

export function renderGitHubCommentBody(
  body: string,
  options?: RenderGitHubCommentBodyOptions,
): ReactNode {
  return (
    <GitHubCommentMarkdown
      body={body}
      pullRequestRef={options?.pullRequestRef}
      suggestionComment={options?.suggestionComment}
      suggestionOriginal={options?.suggestionOriginal}
      suggestionPath={options?.suggestionPath}
    />
  );
}

type GitHubCommentMarkdownProps = RenderGitHubCommentBodyOptions & {
  body: string;
};

function GitHubCommentMarkdown({
  body,
  pullRequestRef,
  suggestionComment,
  suggestionOriginal,
  suggestionPath,
}: GitHubCommentMarkdownProps) {
  const trimmed = body.trim();
  const markdown = useMemo(
    () => preprocessGithubCommentAutolinks(trimmed, pullRequestRef),
    [trimmed, pullRequestRef],
  );
  const suggestion = useMemo(
    () => ({ pullRequestRef, suggestionComment, suggestionOriginal, suggestionPath }),
    [pullRequestRef, suggestionComment, suggestionOriginal, suggestionPath],
  );

  if (!trimmed) {
    return null;
  }

  return (
    <div className='markdown-body gprv-markdown'>
      <SuggestionContext.Provider value={suggestion}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkCommentLineBreaks]}
          rehypePlugins={[rehypeRaw]}
          components={MARKDOWN_COMPONENTS}
        >
          {markdown}
        </ReactMarkdown>
      </SuggestionContext.Provider>
    </div>
  );
}

/** Only security + GitHub suggestion UX — styling comes from github-markdown-css. */
const MARKDOWN_COMPONENTS: Components = {
  a: SafeMarkdownLink,
  img: SafeMarkdownImage,
  input: MarkdownTaskCheckbox,
  pre: MarkdownPre,
  code: MarkdownCode,
  table: MarkdownTable,
};

function MarkdownTable({
  children,
  node: _node,
  ...props
}: React.ComponentPropsWithoutRef<'table'> & { node?: unknown }) {
  return (
    <div
      className='gprv-markdown-table'
      tabIndex={0}
      role='region'
      aria-label='Comment table'
    >
      <table {...props}>{children}</table>
    </div>
  );
}

function SafeMarkdownLink({
  href,
  children,
  node: _node,
  ...props
}: React.ComponentPropsWithoutRef<'a'> & { node?: unknown }) {
  if (!href || !isSafeLinkUrl(href)) {
    return <span>{children}</span>;
  }

  const link = (
    <a
      href={href}
      target='_blank'
      rel='noopener noreferrer'
      {...props}
    >
      {children}
    </a>
  );

  const permalink = parseGitHubPermalink(href);
  if (!permalink) {
    return link;
  }

  return (
    <PermalinkCodeEmbed
      permalink={permalink}
      fallback={link}
    />
  );
}

function SafeMarkdownImage({
  src,
  alt,
  width: _width,
  height: _height,
  style: _style,
  node: _node,
  ...props
}: React.ComponentPropsWithoutRef<'img'> & { node?: unknown }) {
  if (!src || !isSafeImageUrl(src)) {
    return null;
  }

  return (
    <img
      src={src}
      alt={alt ?? ''}
      loading='lazy'
      decoding='async'
      {...props}
    />
  );
}

function MarkdownTaskCheckbox({
  type,
  checked,
  disabled,
  node: _node,
  ...props
}: React.ComponentPropsWithoutRef<'input'> & { node?: unknown }) {
  if (type !== 'checkbox') {
    return null;
  }

  return (
    <input
      type='checkbox'
      checked={checked}
      disabled={disabled ?? true}
      readOnly
      {...props}
    />
  );
}

function MarkdownPre({ children }: { children?: ReactNode; node?: unknown }) {
  return <>{children}</>;
}

function MarkdownCode({
  className,
  children,
  node: _node,
  ...props
}: React.ComponentPropsWithoutRef<'code'> & { node?: unknown }) {
  const language = getCodeLanguage(className);
  const { pullRequestRef, suggestionComment, suggestionOriginal, suggestionPath } =
    useContext(SuggestionContext);
  const rawContent = children == null ? '' : String(children);
  const content = rawContent.replace(TRAILING_NEWLINE, '');
  const isFenced = language != null || rawContent.includes('\n');

  if (!isFenced) {
    return (
      <code
        className={className}
        {...props}
      >
        {children}
      </code>
    );
  }

  if (language === 'suggestion') {
    return (
      <SuggestionBlock
        replacement={content}
        comment={suggestionComment}
        selectedCode={suggestionOriginal}
        path={suggestionPath}
        pullRequestRef={pullRequestRef}
      />
    );
  }

  return (
    <MarkdownCodeBlock
      content={content}
      language={language}
    />
  );
}

function MarkdownCodeBlock({ content, language }: { content: string; language: string | null }) {
  const tokens = useCodeSnippetHighlight('', language ? content : undefined, language ?? undefined);
  const [copyStatus, setCopyStatus] = useState('');

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(content);
      setCopyStatus('Code copied.');
    } catch {
      setCopyStatus('Could not copy. Select the code to copy it.');
    }
  }

  return (
    <div className='gprv-markdown-code-block'>
      <div className='gprv-markdown-code-header'>
        {language ? <span>{language}</span> : null}
        <Button
          type='button'
          variant='ghost'
          className='gprv-review-text ms-auto h-7'
          onClick={() => void copyCode()}
        >
          Copy code
        </Button>
      </div>
      {copyStatus ? (
        <p
          className='gprv-markdown-code-status'
          role='status'
        >
          {copyStatus}
        </p>
      ) : null}
      <pre
        tabIndex={0}
        role='region'
        aria-label={language ? language + ' code' : 'Code block'}
      >
        <code>
          {content.split('\n').map((line, index) => (
            <CodeSnippetText
              key={index}
              className='gprv-markdown-code-line'
              line={line}
              tokens={tokens?.[index]}
            />
          ))}
        </code>
      </pre>
    </div>
  );
}

function getCodeLanguage(className?: string): string | null {
  if (!className) {
    return null;
  }

  const match = CODE_LANGUAGE_CLASS.exec(className);
  return match?.[1] ?? null;
}

function isSafeLinkUrl(url: string): boolean {
  try {
    const protocol = new URL(url, 'https://github.com').protocol;
    return protocol === 'http:' || protocol === 'https:' || protocol === 'mailto:';
  } catch {
    return false;
  }
}

function isSafeImageUrl(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}
