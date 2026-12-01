import { ChevronDown, ListTree } from 'lucide-react';
import type { TocHeading } from '@/modules/content/markdown';

type MarkdownArticleProps = {
  html: string;
  headings: TocHeading[];
  className?: string;
};

function TocList({ headings }: { headings: TocHeading[] }) {
  return (
    <ul className="space-y-1.5 text-sm">
      {headings.map((heading) => (
        <li key={heading.id} className={heading.level === 3 ? 'pl-3.5' : ''}>
          <a
            href={`#${heading.id}`}
            className="block rounded-lg px-2 py-1 leading-snug text-[#475569] transition-colors hover:bg-[var(--brand-soft)] hover:text-[var(--brand-primary-hover)]"
          >
            {heading.text}
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * Minimalist academic reading container (max-w-[740px]) with sticky desktop TOC rail
 * and collapsible mobile TOC. Omits TOC entirely when there are no headings.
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
          <details className="mb-6 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 lg:hidden">
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-[#1E293B]">
              <span className="inline-flex items-center gap-2">
                <ListTree className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
                <span>Mục lục bài viết</span>
              </span>
              <ChevronDown className="h-4 w-4 text-[#475569]" aria-hidden="true" />
            </summary>
            <nav aria-label="Mục lục trên di động" className="mt-3 border-t border-[#E2E8F0] pt-3">
              <TocList headings={headings} />
            </nav>
          </details>
        ) : null}

        <article
          className={[
            'max-w-[740px] text-base leading-7 text-[#1E293B]',
            '[&_h1]:mt-8 [&_h1]:mb-4 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:tracking-tight [&_h1]:text-[#1E293B]',
            '[&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:scroll-mt-24 [&_h2]:border-b [&_h2]:border-[#E2E8F0] [&_h2]:pb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-[#1E293B]',
            '[&_h3]:mt-7 [&_h3]:mb-2.5 [&_h3]:scroll-mt-24 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-[#1E293B]',
            '[&_p]:my-4 [&_p]:text-[#1E293B]',
            '[&_a]:font-medium [&_a]:text-[var(--brand-primary)] [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-[var(--brand-primary-hover)]',
            '[&_ul]:my-4 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-6',
            '[&_ol]:my-4 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-6',
            '[&_li]:leading-7',
            '[&_blockquote]:my-5 [&_blockquote]:rounded-r-xl [&_blockquote]:border-l-4 [&_blockquote]:border-[var(--brand-primary)] [&_blockquote]:bg-[#F8FAFC] [&_blockquote]:px-4 [&_blockquote]:py-2.5 [&_blockquote]:text-[#475569]',
            '[&_code]:rounded-md [&_code]:bg-[#F8FAFC] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.875em] [&_code]:text-[#0369A1]',
            '[&_pre]:my-5 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:border [&_pre]:border-[#E2E8F0] [&_pre]:bg-[#F8FAFC] [&_pre]:p-4 [&_pre]:text-sm [&_pre]:leading-6',
            '[&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-inherit',
            '[&_table]:my-6 [&_table]:w-full [&_table]:border-collapse [&_table]:overflow-hidden [&_table]:rounded-xl [&_table]:border [&_table]:border-[#E2E8F0] [&_table]:text-sm',
            '[&_th]:border [&_th]:border-[#E2E8F0] [&_th]:bg-[#F8FAFC] [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold [&_th]:text-[#1E293B]',
            '[&_td]:border [&_td]:border-[#E2E8F0] [&_td]:px-3 [&_td]:py-2 [&_td]:text-[#1E293B]',
            '[&_hr]:my-8 [&_hr]:border-[#E2E8F0]',
            '[&_img]:my-6 [&_img]:max-w-full [&_img]:rounded-xl [&_img]:border [&_img]:border-[#E2E8F0]',
            '[&_.katex-display]:my-5 [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-1',
          ].join(' ')}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>

      {hasToc ? (
        <aside className="hidden lg:sticky lg:top-24 lg:block">
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-[#1E293B] uppercase">
              <ListTree className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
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
