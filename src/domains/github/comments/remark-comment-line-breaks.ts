type CommentMarkdownNode = {
  type: string;
  value?: string;
  children?: CommentMarkdownNode[];
};

export function remarkCommentLineBreaks() {
  return (root: CommentMarkdownNode) => {
    function transform(parent: CommentMarkdownNode) {
      if (!parent.children) return;
      parent.children = parent.children.flatMap((child) => {
        if (child.type !== 'text' || !child.value?.includes('\n')) {
          transform(child);
          return [child];
        }

        return child.value
          .split('\n')
          .flatMap((value, index) =>
            index === 0 ? [{ type: 'text', value }] : [{ type: 'break' }, { type: 'text', value }],
          );
      });
    }
    transform(root);
  };
}
