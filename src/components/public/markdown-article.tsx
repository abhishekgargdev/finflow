import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

export interface MarkdownArticleProps {
  content: string;
}

/**
 * Renders trusted local markdown publications safely without raw HTML injection.
 */
export function MarkdownArticle({ content }: MarkdownArticleProps) {
  return (
    <div className="prose prose-slate dark:prose-invert max-w-none prose-headings:font-semibold prose-headings:tracking-tight prose-a:text-accent prose-blockquote:border-line-strong prose-blockquote:text-fg-secondary prose-code:text-accent">
      <Markdown remarkPlugins={[remarkGfm]}>{content}</Markdown>
    </div>
  );
}
