import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Award, BookOpen, ExternalLink, Gamepad2, Github } from 'lucide-react';
import { MarkdownArticle } from '@/components/content/MarkdownArticle';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { getClubSettings } from '@/modules/club/repository';
import { renderAcademicMarkdown } from '@/modules/content/markdown';
import { safeGetCoreMemberSession, safeGetSiteHeaderAdminContext } from '@/modules/pages/data';
import {
  PROJECT_CATEGORY_LABELS,
  resolvePublicAppUrl,
  sanitizeExternalHttpUrl,
  toSiteFooterSettings,
} from '@/modules/pages/view-helpers';
import { getPublicProjectBySlug } from '@/modules/projects/repository';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const project = await getPublicProjectBySlug(slug);

  if (!project) {
    return {
      title: 'Không tìm thấy dự án',
      robots: { index: false, follow: false },
    };
  }

  const appUrl = resolvePublicAppUrl();
  const canonicalUrl = `${appUrl}/du-an/${encodeURIComponent(project.slug)}`;

  return {
    title: project.title,
    description: project.summary || `${project.title} — UET AI`,
    openGraph: {
      type: 'article',
      locale: 'vi_VN',
      url: canonicalUrl,
      title: project.title,
      description: project.summary || `${project.title} — UET AI`,
      images: project.coverImageUrl ? [{ url: project.coverImageUrl, alt: project.title }] : undefined,
    },
  };
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [member, admin, settings, project] = await Promise.all([
    safeGetCoreMemberSession(),
    safeGetSiteHeaderAdminContext(),
    getClubSettings(),
    getPublicProjectBySlug(slug),
  ]);

  if (!project) {
    notFound();
  }

  const renderedContent = project.contentMd.trim()
    ? await renderAcademicMarkdown(project.contentMd)
    : null;

  const repoUrl = sanitizeExternalHttpUrl(project.repoUrl);
  const demoOrPlayUrl = sanitizeExternalHttpUrl(project.demoOrPlayUrl);
  const paperUrl = sanitizeExternalHttpUrl(project.paperUrl);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <SiteHeader member={member} admin={admin} />

      <main id="main-content" className="flex-1">
        <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
          <Link
            href="/du-an"
            className="mb-6 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--brand-teal)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Quay lại danh sách Dự án</span>
          </Link>

          <header className="max-w-[740px] space-y-4">
            <h1 className="text-3xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-4xl lg:leading-[1.15]">
              {project.title}
            </h1>

            <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
              <span className="inline-flex items-center gap-1 rounded-[6px] bg-[var(--brand-teal-soft)] px-3 py-1 text-[var(--brand-teal)]">
                {project.category === 'game' ? (
                  <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : null}
                {project.category === 'award' ? (
                  <Award className="h-3.5 w-3.5" aria-hidden="true" />
                ) : null}
                <span>{PROJECT_CATEGORY_LABELS[project.category]}</span>
              </span>
              <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1 font-mono tabular-nums text-[var(--ink-secondary)]">
                Năm {project.year}
              </span>
              {project.awardRank ? (
                <span className="rounded-full border border-[var(--accent-gold)]/30 bg-[var(--accent-gold-soft)] px-3 py-1 text-[var(--accent-gold-ink)]">
                  {project.awardRank}
                </span>
              ) : null}
            </div>

            {project.summary ? (
              <p className="text-base leading-relaxed text-[var(--ink-secondary)] sm:text-lg">
                {project.summary}
              </p>
            ) : null}

            {project.authorsText || project.venueOrCompetition ? (
              <div className="space-y-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-sm text-[var(--ink-secondary)]">
                {project.authorsText ? (
                  <p>
                    <span className="font-semibold text-[var(--ink-primary)]">
                      Tác giả / Nhóm thực hiện:
                    </span>{' '}
                    {project.authorsText}
                  </p>
                ) : null}
                {project.venueOrCompetition ? (
                  <p>
                    <span className="font-semibold text-[var(--ink-primary)]">
                      Hội nghị / Cuộc thi:
                    </span>{' '}
                    {project.venueOrCompetition}
                  </p>
                ) : null}
              </div>
            ) : null}

            {project.domainTags.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {project.domainTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-xs font-medium text-[var(--ink-secondary)]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}

            {demoOrPlayUrl || repoUrl || paperUrl ? (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {demoOrPlayUrl ? (
                  <a
                    href={demoOrPlayUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)]"
                  >
                    {project.category === 'game' ? (
                      <Gamepad2 className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{project.category === 'game' ? 'Chơi ngay' : 'Xem Demo'}</span>
                  </a>
                ) : null}

                {repoUrl ? (
                  <a
                    href={repoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-teal)]"
                  >
                    <Github className="h-4 w-4" aria-hidden="true" />
                    <span>Mã nguồn GitHub</span>
                  </a>
                ) : null}

                {paperUrl ? (
                  <a
                    href={paperUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-teal)]"
                  >
                    <BookOpen className="h-4 w-4 text-[var(--brand-teal)]" aria-hidden="true" />
                    <span>Bài báo / Tài liệu</span>
                  </a>
                ) : null}
              </div>
            ) : null}
          </header>

          {project.coverImageUrl ? (
            <div className="mt-8 max-w-[740px] overflow-hidden rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
              <img
                src={project.coverImageUrl}
                alt={project.title}
                className="max-h-[420px] w-full object-cover"
              />
            </div>
          ) : null}

          {renderedContent ? (
            <section className="mt-10">
              <MarkdownArticle html={renderedContent.html} headings={renderedContent.headings} />
            </section>
          ) : null}
        </div>
      </main>

      <SiteFooter settings={toSiteFooterSettings(settings)} />
    </div>
  );
}
