import type { Metadata } from 'next';
import Link from 'next/link';
import { X } from 'lucide-react';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { ProjectCard } from '@/components/projects/ProjectCard';
import { getClubSettings } from '@/modules/club/repository';
import { safeGetCoreMemberSession, safeGetSiteHeaderAdminContext } from '@/modules/pages/data';
import { PROJECT_CATEGORY_LABELS, toSiteFooterSettings } from '@/modules/pages/view-helpers';
import { listPublicProjects } from '@/modules/projects/repository';
import { PROJECT_CATEGORIES, type ProjectCategory } from '@/modules/projects/schemas';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Dự án',
  description:
    'Tổng hợp dự án AI, công trình nghiên cứu khoa học, giải thưởng và trò chơi tương tác của Câu lạc bộ UET AI.',
};

type ProjectsSearchParams = {
  category?: string;
  year?: string;
};

function buildProjectsFilterHref(params: {
  category?: ProjectCategory;
  year?: number;
}): string {
  const sp = new URLSearchParams();
  if (params.category) sp.set('category', params.category);
  if (params.year !== undefined) sp.set('year', String(params.year));
  const qs = sp.toString();
  return qs ? `/du-an?${qs}` : '/du-an';
}

export default async function DuAnPage({
  searchParams,
}: {
  searchParams: Promise<ProjectsSearchParams>;
}) {
  const resolved = await searchParams;
  const [member, admin] = await Promise.all([
    safeGetCoreMemberSession(),
    safeGetSiteHeaderAdminContext(),
  ]);

  const [settings, allPublished] = await Promise.all([
    getClubSettings(),
    listPublicProjects(),
  ]);

  const publishedCategorySet = new Set(allPublished.map((p) => p.category));
  const availableCategories = PROJECT_CATEGORIES.filter((c) => publishedCategorySet.has(c));

  const activeCategory = availableCategories.find((c) => c === resolved.category);

  const parsedYear = resolved.year ? Number.parseInt(resolved.year, 10) : Number.NaN;
  const availableYears = Array.from(
    new Set(
      allPublished
        .filter((p) => !activeCategory || p.category === activeCategory)
        .map((p) => p.year),
    ),
  ).sort((a, b) => b - a);

  const activeYear =
    Number.isInteger(parsedYear) && availableYears.includes(parsedYear) ? parsedYear : undefined;

  const filteredProjects = allPublished.filter((project) => {
    if (activeCategory && project.category !== activeCategory) {
      return false;
    }
    if (activeYear !== undefined && project.year !== activeYear) {
      return false;
    }
    return true;
  });

  const hasFilter = Boolean(activeCategory || activeYear !== undefined);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <SiteHeader member={member} admin={admin} />

      <main id="main-content" className="flex-1">
        <section className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
            <div className="max-w-3xl space-y-3">
              <h1 className="text-3xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-4xl">
                Dự án, Nghiên cứu & Trò chơi
              </h1>
              <p className="text-base leading-relaxed text-[var(--ink-secondary)]">
                Khám phá các sản phẩm AI ứng dụng, bài báo nghiên cứu, giải thưởng cuộc thi và thư
                viện trò chơi tương tác do thành viên UET AI phát triển.
              </p>
            </div>
          </div>
        </section>

        {allPublished.length > 0 ? (
          <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
            {/* Conditional Category Tabs + Year Filter */}
            {availableCategories.length > 1 || availableYears.length > 1 ? (
              <div className="mb-8 flex flex-col gap-4 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
                {availableCategories.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {availableCategories.length > 1 ? (
                      <Link
                        href={buildProjectsFilterHref({ year: activeYear })}
                        className={`inline-flex min-h-[44px] items-center rounded-[6px] px-4 text-sm font-medium transition-colors ${
                          !activeCategory
                            ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                            : 'border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        Tất cả
                      </Link>
                    ) : null}
                    {availableCategories.map((category) => {
                      const isSelected = activeCategory === category;
                      return (
                        <Link
                          key={category}
                          href={buildProjectsFilterHref({
                            category,
                            year: undefined,
                          })}
                          className={`inline-flex min-h-[44px] items-center rounded-[6px] px-4 text-sm font-medium transition-colors ${
                            isSelected
                              ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                              : 'border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          {PROJECT_CATEGORY_LABELS[category]}
                        </Link>
                      );
                    })}
                  </div>
                ) : null}

                {availableYears.length > 1 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[var(--ink-secondary)]">Năm:</span>
                    <Link
                      href={buildProjectsFilterHref({ category: activeCategory })}
                      className={`inline-flex min-h-[38px] items-center rounded-[6px] px-3 text-xs font-medium transition-colors ${
                        activeYear === undefined
                          ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)] ring-1 ring-[var(--brand-primary)]'
                          : 'border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      Tất cả
                    </Link>
                    {availableYears.map((year) => {
                      const isSelected = activeYear === year;
                      return (
                        <Link
                          key={year}
                          href={buildProjectsFilterHref({
                            category: activeCategory,
                            year: isSelected ? undefined : year,
                          })}
                          className={`inline-flex min-h-[38px] items-center rounded-[6px] px-3 font-mono text-xs font-medium tabular-nums transition-colors ${
                            isSelected
                              ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)] ring-1 ring-[var(--brand-primary)]'
                              : 'border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          {year}
                        </Link>
                      );
                    })}

                    {hasFilter ? (
                      <Link
                        href="/du-an"
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-[6px] px-2.5 text-xs font-semibold text-[var(--brand-teal)] hover:bg-[var(--brand-teal-soft)]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Đặt lại</span>
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}

            {filteredProjects.length > 0 ? (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {filteredProjects.map((project) => (
                  <ProjectCard key={project.id} project={project} />
                ))}
              </div>
            ) : (
              <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center">
                <p className="text-sm text-[var(--ink-secondary)]">
                  Không tìm thấy dự án nào phù hợp với bộ lọc đã chọn.
                </p>
                <Link
                  href="/du-an"
                  className="mt-4 inline-flex min-h-[44px] items-center rounded-[6px] bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)]"
                >
                  Xem tất cả dự án
                </Link>
              </div>
            )}
          </section>
        ) : (
          <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
            <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center">
              <p className="text-sm text-[var(--ink-secondary)]">
                Hiện chưa có dự án hoặc sản phẩm nào được công bố.
              </p>
            </div>
          </section>
        )}
      </main>

      <SiteFooter settings={toSiteFooterSettings(settings)} />
    </div>
  );
}
