import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Clock, Search, Trophy, X } from 'lucide-react';
import { EventCard } from '@/components/events/EventCard';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { getClubSettings } from '@/modules/club/repository';
import type { EventLifecycleStatus, EventVisibility } from '@/modules/events/types';
import {
  safeGetLogoContestBannerForViewer,
  safeListArchivedLogoContestEventsForViewer,
} from '@/modules/logo-contest/banner';
import {
  safeGetCoreAdminSession,
  safeGetCoreMemberSession,
  safeGetSiteHeaderAdminContext,
  safeListEventsForViewer,
} from '@/modules/pages/data';
import { formatVietnamDateTime, toSiteFooterSettings } from '@/modules/pages/view-helpers';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Sự kiện',
  description:
    'Danh sách các buổi Workshop, Seminar học thuật, Hackathon và hoạt động của Câu lạc bộ UET AI.',
};

type EventsSearchParams = {
  visibility?: string;
  status?: string;
  tag?: string;
  q?: string;
};

function buildEventsFilterHref(params: {
  visibility?: EventVisibility;
  status?: Exclude<EventLifecycleStatus, 'draft'>;
  tag?: string;
  q?: string;
}): string {
  const sp = new URLSearchParams();
  if (params.visibility) sp.set('visibility', params.visibility);
  if (params.status) sp.set('status', params.status);
  if (params.tag) sp.set('tag', params.tag);
  if (params.q) sp.set('q', params.q);
  const qs = sp.toString();
  return qs ? `/su-kien?${qs}` : '/su-kien';
}

export default async function SuKienPage({
  searchParams,
}: {
  searchParams: Promise<EventsSearchParams>;
}) {
  const resolved = await searchParams;
  const [member, admin, headerAdmin] = await Promise.all([
    safeGetCoreMemberSession(),
    safeGetCoreAdminSession(),
    safeGetSiteHeaderAdminContext(),
  ]);
  const canSeeInternal = Boolean(admin) || (member !== null && member.status !== 'locked');

  const activeVisibility: EventVisibility | undefined =
    resolved.visibility === 'public'
      ? 'public'
      : resolved.visibility === 'internal' && canSeeInternal
        ? 'internal'
        : undefined;

  const activeStatus: Exclude<EventLifecycleStatus, 'draft'> | undefined =
    resolved.status === 'open' || resolved.status === 'ended' ? resolved.status : undefined;

  const activeTag = resolved.tag?.trim() || undefined;
  const activeSearch = resolved.q?.trim() || undefined;

  const [settings, cmsEvents, archivedLogoContestEvents, logoContestBanner] = await Promise.all([
    getClubSettings(),
    safeListEventsForViewer(member),
    safeListArchivedLogoContestEventsForViewer({ member, admin }),
    safeGetLogoContestBannerForViewer({ member, admin }),
  ]);

  const allAccessibleEvents = [...cmsEvents, ...archivedLogoContestEvents];

  const showLogoContestBanner =
    logoContestBanner !== null &&
    !(logoContestBanner.phase === 'published' && admin === null) &&
    activeVisibility !== 'public' &&
    !(activeStatus === 'open' && logoContestBanner.phase === 'published') &&
    !(activeStatus === 'ended' && logoContestBanner.phase !== 'published');

  const logoContestDeadlineLabel = logoContestBanner?.deadlineIso
    ? formatVietnamDateTime(logoContestBanner.deadlineIso)
    : null;

  const normalizedTag = activeTag?.toLowerCase();
  const normalizedSearch = activeSearch?.toLowerCase();
  const filteredEvents = allAccessibleEvents.filter((event) => {
    if (activeVisibility && event.visibility !== activeVisibility) {
      return false;
    }
    if (activeStatus && event.lifecycleStatus !== activeStatus) {
      return false;
    }
    if (normalizedTag && !event.tags.some((t) => t.toLowerCase() === normalizedTag)) {
      return false;
    }
    if (normalizedSearch) {
      const haystack = `${event.title} ${event.summary} ${event.tags.join(' ')}`.toLowerCase();
      if (!haystack.includes(normalizedSearch)) {
        return false;
      }
    }
    return true;
  });

  const openCount = allAccessibleEvents.filter((e) => e.lifecycleStatus === 'open').length;
  const endedCount = allAccessibleEvents.filter((e) => e.lifecycleStatus === 'ended').length;
  const availableTags = Array.from(
    new Set(allAccessibleEvents.flatMap((e) => e.tags).filter(Boolean)),
  ).slice(0, 12);

  const hasActiveFilter = Boolean(activeVisibility || activeStatus || activeTag || activeSearch);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <SiteHeader member={member} admin={headerAdmin} />

      <main id="main-content" className="flex-1">
        <section className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
            <div className="max-w-3xl space-y-3">
              <h1 className="text-3xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-4xl">
                Sự kiện UET AI
              </h1>
              <p className="text-base leading-relaxed text-[var(--ink-secondary)]">
                Theo dõi các buổi workshop chuyên đề, seminar nghiên cứu và sự kiện cộng đồng do
                Câu lạc bộ Trí tuệ Nhân tạo tổ chức.
              </p>
            </div>
          </div>
        </section>

        {showLogoContestBanner && logoContestBanner ? (
          <section
            className={`mx-auto max-w-6xl px-4 pt-8 sm:px-6 ${
              allAccessibleEvents.length === 0 ? 'pb-12 sm:pb-16' : 'pb-2'
            }`}
          >
            <div className="rounded-[12px] border border-[var(--border-strong)] bg-[var(--brand-primary-soft)] p-5 sm:p-6">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="max-w-3xl space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-semibold text-[var(--brand-primary-ink)]">
                      Nội bộ CLB
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${logoContestBanner.phaseBadgeClass}`}
                    >
                      {logoContestBanner.phaseLabel}
                    </span>
                  </div>
                  <h2 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)] sm:text-2xl">
                    {logoContestBanner.title}
                  </h2>
                  {logoContestBanner.description ? (
                    <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
                      {logoContestBanner.description}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs sm:text-sm">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent-gold-ink)]">
                      <Trophy className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                      <span>{logoContestBanner.prizeSummary}</span>
                    </span>
                    {logoContestDeadlineLabel ? (
                      <span className="inline-flex items-center gap-1.5 font-mono text-[var(--ink-secondary)]">
                        <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Hạn chót: {logoContestDeadlineLabel}</span>
                      </span>
                    ) : null}
                  </div>
                </div>

                <Link
                  href={logoContestBanner.href}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-[6px] bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)]"
                >
                  <span>{logoContestBanner.ctaLabel}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>
        ) : null}

        {allAccessibleEvents.length > 0 ? (
          <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
            {/* Filters */}
            <div className="mb-8 space-y-4 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  {canSeeInternal ? (
                    <>
                      <Link
                        href={buildEventsFilterHref({
                          status: activeStatus,
                          tag: activeTag,
                          q: activeSearch,
                        })}
                        className={`inline-flex min-h-[44px] items-center rounded-[6px] px-4 text-sm font-medium transition-colors ${
                          !activeVisibility
                            ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                            : 'border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        Tất cả
                      </Link>
                      <Link
                        href={buildEventsFilterHref({
                          visibility: 'public',
                          status: activeStatus,
                          tag: activeTag,
                          q: activeSearch,
                        })}
                        className={`inline-flex min-h-[44px] items-center rounded-[6px] px-4 text-sm font-medium transition-colors ${
                          activeVisibility === 'public'
                            ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                            : 'border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        Công khai
                      </Link>
                      <Link
                        href={buildEventsFilterHref({
                          visibility: 'internal',
                          status: activeStatus,
                          tag: activeTag,
                          q: activeSearch,
                        })}
                        className={`inline-flex min-h-[44px] items-center rounded-[6px] px-4 text-sm font-medium transition-colors ${
                          activeVisibility === 'internal'
                            ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                            : 'border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        Sự kiện nội bộ
                      </Link>
                    </>
                  ) : null}

                  {openCount > 0 && endedCount > 0 ? (
                    <>
                      {!canSeeInternal ? (
                        <Link
                          href={buildEventsFilterHref({
                            visibility: activeVisibility,
                            tag: activeTag,
                            q: activeSearch,
                          })}
                          className={`inline-flex min-h-[44px] items-center rounded-[6px] px-4 text-sm font-medium transition-colors ${
                            !activeStatus
                              ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                              : 'border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          Tất cả trạng thái
                        </Link>
                      ) : null}
                      <Link
                        href={buildEventsFilterHref({
                          visibility: activeVisibility,
                          status: activeStatus === 'open' ? undefined : 'open',
                          tag: activeTag,
                          q: activeSearch,
                        })}
                        className={`inline-flex min-h-[44px] items-center rounded-[6px] px-4 text-sm font-medium transition-colors ${
                          activeStatus === 'open'
                            ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)] ring-1 ring-[var(--brand-primary)]'
                            : 'border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        Đang mở
                      </Link>
                      <Link
                        href={buildEventsFilterHref({
                          visibility: activeVisibility,
                          status: activeStatus === 'ended' ? undefined : 'ended',
                          tag: activeTag,
                          q: activeSearch,
                        })}
                        className={`inline-flex min-h-[44px] items-center rounded-[6px] px-4 text-sm font-medium transition-colors ${
                          activeStatus === 'ended'
                            ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)] ring-1 ring-[var(--brand-primary)]'
                            : 'border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        Đã kết thúc
                      </Link>
                    </>
                  ) : null}
                </div>

                <form method="get" action="/su-kien" className="flex w-full gap-2 lg:w-80">
                  {activeVisibility ? (
                    <input type="hidden" name="visibility" value={activeVisibility} />
                  ) : null}
                  {activeStatus ? <input type="hidden" name="status" value={activeStatus} /> : null}
                  {activeTag ? <input type="hidden" name="tag" value={activeTag} /> : null}
                  <div className="relative flex-1">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ink-tertiary)]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      name="q"
                      defaultValue={activeSearch ?? ''}
                      placeholder="Tìm kiếm sự kiện..."
                      aria-label="Tìm kiếm sự kiện"
                      className="min-h-[44px] w-full rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] pr-3 pl-10 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-tertiary)] focus:border-[var(--brand-teal)]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)]"
                  >
                    Tìm
                  </button>
                </form>
              </div>

              {availableTags.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] pt-3">
                  <span className="text-xs font-semibold text-[var(--ink-secondary)]">Chủ đề:</span>
                  {availableTags.map((tag) => {
                    const isSelected = activeTag?.toLowerCase() === tag.toLowerCase();
                    return (
                      <Link
                        key={tag}
                        href={buildEventsFilterHref({
                          visibility: activeVisibility,
                          status: activeStatus,
                          tag: isSelected ? undefined : tag,
                          q: activeSearch,
                        })}
                        className={`inline-flex min-h-[36px] items-center rounded-[6px] px-3 font-mono text-xs font-medium transition-colors ${
                          isSelected
                            ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                            : 'border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        #{tag}
                      </Link>
                    );
                  })}

                  {hasActiveFilter ? (
                    <Link
                      href="/su-kien"
                      className="ml-auto inline-flex min-h-[36px] items-center gap-1 rounded-[6px] px-3 text-xs font-semibold text-[var(--brand-teal)] hover:bg-[var(--brand-teal-soft)]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Xóa bộ lọc</span>
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </div>

            {filteredEvents.length > 0 ? (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {filteredEvents.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>
            ) : (
              <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center">
                <p className="text-sm text-[var(--ink-secondary)]">
                  Không tìm thấy sự kiện nào phù hợp với bộ lọc hiện tại.
                </p>
                <Link
                  href="/su-kien"
                  className="mt-4 inline-flex min-h-[44px] items-center rounded-[6px] bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)]"
                >
                  Xem tất cả sự kiện
                </Link>
              </div>
            )}
          </section>
        ) : !logoContestBanner ? (
          <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
            <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center">
              <p className="text-sm text-[var(--ink-secondary)]">
                Hiện chưa có sự kiện nào được công bố.
              </p>
            </div>
          </section>
        ) : null}
      </main>

      <SiteFooter settings={toSiteFooterSettings(settings)} />
    </div>
  );
}
