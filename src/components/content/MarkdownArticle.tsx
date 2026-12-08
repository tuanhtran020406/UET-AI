import { ChevronDown, ListTree } from 'lucide-react';
import type { TocHeading } from '@/modules/content/markdown';

type MarkdownArticleProps = {
  html: string;
  headings: TocHeading[];
  className?: string;
};

function TocList({ headings }: { headings: TocHeading[] }) {
  return (
    <ul className="space-y-1 text-sm">
      {headings.map((heading) => (
        <li key={heading.id} className={heading.level === 3 ? 'pl-3.5' : ''}>
          <a
            href={`#${heading.id}`}
            className="block rounded-[6px] px-2.5 py-1.5 leading-snug text-[var(--ink-secondary)] transition-colors hover:bg-[var(--brand-primary-soft)] hover:text-[var(--brand-primary-ink)]"
          >
            {heading.text}
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * Editorial academic reading container (max-w-[740px] / ~68ch) with sticky desktop TOC rail,
 * Plus Jakarta Sans headings, and Light/Dark-compatible KaTeX + dual-theme Shiki blocks.
 */
export function MarkdownArticle({ html, headings, className = '' }: MarkdownArticleProps) {
  const hasToc = headings.length > 0;

  return (
    <div
      className={`mx-auto w-full ${
        hasToc ? 'lg:grid lg:grid-cols-[minmax(0,740px)_240px] lg:items-start lg:gap-10' : ''
      } ${className}`.trim()}
    >
      <div className="mx-auto w-full max-w-[740px] min-w-0">
        {hasToc ? (
          <details className="mb-6 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 lg:hidden">
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-[var(--ink-primary)]">
              <span className="inline-flex items-center gap-2">
                <ListTree className="h-4 w-4 text-[var(--brand-teal)]" aria-hidden="true" />
                <span>Mục lục bài viết</span>
              </span>
              <ChevronDown className="h-4 w-4 text-[var(--ink-secondary)]" aria-hidden="true" />
            </summary>
            <nav
              aria-label="Mục lục trên di động"
              className="mt-3 border-t border-[var(--border-hairline)] pt-3"
            >
              <TocList headings={headings} />
            </nav>
          </details>
        ) : null}

        <article
          className={[
            'max-w-[740px] text-[1.0625rem] leading-[1.75] text-[var(--ink-primary)]',
            '[&_h1]:mt-9 [&_h1]:mb-4 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:tracking-tight [&_h1]:text-[var(--ink-primary)]',
            '[&_h2]:mt-11 [&_h2]:mb-3.5 [&_h2]:scroll-mt-24 [&_h2]:border-b [&_h2]:border-[var(--border-hairline)] [&_h2]:pb-2 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-[var(--ink-primary)]',
            '[&_h3]:mt-7 [&_h3]:mb-2.5 [&_h3]:scroll-mt-24 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-[var(--ink-primary)]',
            '[&_p]:my-4 [&_p]:text-[var(--ink-primary)]',
            '[&_a]:font-medium [&_a]:text-[var(--brand-teal)] [&_a]:underline [&_a]:underline-offset-3 hover:[&_a]:text-[var(--brand-teal-hover)]',
            '[&_ul]:my-4 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-6',
            '[&_ol]:my-4 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-6',
            '[&_li]:leading-[1.75]',
            '[&_blockquote]:my-6 [&_blockquote]:border-l-2 [&_blockquote]:border-[var(--brand-primary)] [&_blockquote]:bg-[var(--bg-subtle)] [&_blockquote]:px-4 [&_blockquote]:py-3 [&_blockquote]:text-[var(--ink-secondary)]',
            '[&_code]:rounded-[6px] [&_code]:bg-[var(--bg-subtle)] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.875em] [&_code]:text-[var(--brand-teal)]',
            '[&_pre]:my-5 [&_pre]:overflow-x-auto [&_pre]:rounded-[10px] [&_pre]:border [&_pre]:border-[var(--border-hairline)] [&_pre]:bg-[var(--bg-subtle)] [&_pre]:p-4 [&_pre]:font-mono [&_pre]:text-sm [&_pre]:leading-6',
            '[&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-inherit',
            '[&_table]:my-6 [&_table]:w-full [&_table]:border-collapse [&_table]:overflow-hidden [&_table]:rounded-[10px] [&_table]:border [&_table]:border-[var(--border-hairline)] [&_table]:text-sm',
            '[&_th]:border [&_th]:border-[var(--border-hairline)] [&_th]:bg-[var(--bg-subtle)] [&_th]:px-3 [&_th]:py-2.5 [&_th]:text-left [&_th]:font-semibold [&_th]:text-[var(--ink-primary)]',
            '[&_td]:border [&_td]:border-[var(--border-hairline)] [&_td]:px-3 [&_td]:py-2 [&_td]:text-[var(--ink-primary)]',
            '[&_hr]:my-8 [&_hr]:border-[var(--border-hairline)]',
            '[&_img]:my-6 [&_img]:max-w-full [&_img]:rounded-[10px] [&_img]:border [&_img]:border-[var(--border-hairline)]',
            '[&_.katex-display]:my-5 [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-1',
          ].join(' ')}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>

      {hasToc ? (
        <aside className="hidden lg:sticky lg:top-24 lg:block">
          <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-[var(--ink-primary)] uppercase">
              <ListTree className="h-4 w-4 text-[var(--brand-teal)]" aria-hidden="true" />
              <span>Mục lục</span>
            </div>
            <nav aria-label="Mục lục bài viết">
              <TocList headings={headings} />
            </nav>
          </div>
        </aside>
      ) : null}
    </div>
  );
}
