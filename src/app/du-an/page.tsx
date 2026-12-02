import type { Metadata } from 'next';
import Link from 'next/link';
import { FolderKanban, X } from 'lucide-react';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { ProjectCard } from '@/components/projects/ProjectCard';
import { getClubSettings } from '@/modules/club/repository';
import { safeGetCoreMemberSession } from '@/modules/pages/data';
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
  const member = await safeGetCoreMemberSession();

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
    <div className="flex min-h-screen flex-col bg-[#FFFFFF] text-[#1E293B]">
      <SiteHeader member={member} />

      <main className="flex-1">
        <section className="border-b border-[#E2E8F0] bg-[#FFFFFF]">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
            <div className="max-w-3xl space-y-3">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[var(--brand-primary)] uppercase">
                <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sản phẩm & Thành tựu</span>
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-[#1E293B] sm:text-4xl">
                Dự án, Nghiên cứu & Trò chơi
              </h1>
              <p className="text-base leading-relaxed text-[#475569]">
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
              <div className="mb-8 flex flex-col gap-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:flex-row sm:items-center sm:justify-between">
                {availableCategories.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {availableCategories.length > 1 ? (
                      <Link
                        href={buildProjectsFilterHref({ year: activeYear })}
                        className={`inline-flex min-h-[44px] items-center rounded-xl px-4 text-sm font-medium transition-colors ${
                          !activeCategory
                            ? 'bg-[var(--brand-primary)] text-white'
                            : 'border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:text-[#1E293B]'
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
                          className={`inline-flex min-h-[44px] items-center rounded-xl px-4 text-sm font-medium transition-colors ${
                            isSelected
                              ? 'bg-[var(--brand-primary)] text-white'
                              : 'border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:text-[#1E293B]'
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
                    <span className="text-xs font-semibold text-[#475569]">Năm:</span>
                    <Link
                      href={buildProjectsFilterHref({ category: activeCategory })}
                      className={`inline-flex min-h-[38px] items-center rounded-lg px-3 text-xs font-medium transition-colors ${
                        activeYear === undefined
                          ? 'bg-[var(--brand-soft)] text-[var(--brand-primary-hover)] ring-1 ring-sky-200'
                          : 'border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:text-[#1E293B]'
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
                          className={`inline-flex min-h-[38px] items-center rounded-lg px-3 text-xs font-medium transition-colors ${
                            isSelected
                              ? 'bg-[var(--brand-soft)] text-[var(--brand-primary-hover)] ring-1 ring-sky-200'
                              : 'border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:text-[#1E293B]'
                          }`}
                        >
                          {year}
                        </Link>
                      );
                    })}

                    {hasFilter ? (
                      <Link
                        href="/du-an"
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[var(--brand-primary)] hover:bg-[var(--brand-soft)]"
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
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filteredProjects.map((project) => (
                  <ProjectCard key={project.id} project={project} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 text-center">
                <p className="text-sm text-[#475569]">
                  Không tìm thấy dự án nào phù hợp với bộ lọc đã chọn.
                </p>
                <Link
                  href="/du-an"
                  className="mt-3 inline-flex min-h-[44px] items-center rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
                >
                  Xem tất cả dự án
                </Link>
              </div>
            )}
          </section>
        ) : null}
      </main>

      <SiteFooter settings={toSiteFooterSettings(settings)} />
    </div>
  );
}
