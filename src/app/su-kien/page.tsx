import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Calendar, Clock, Search, Trophy, X } from 'lucide-react';
import { EventCard } from '@/components/events/EventCard';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { getClubSettings } from '@/modules/club/repository';
import type { EventLifecycleStatus, EventVisibility } from '@/modules/events/types';
import { safeGetLogoContestBannerForViewer } from '@/modules/logo-contest/banner';
import {
  safeGetCoreAdminSession,
  safeGetCoreMemberSession,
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
  const [member, admin] = await Promise.all([
    safeGetCoreMemberSession(),
    safeGetCoreAdminSession(),
  ]);
  const canSeeInternal = member !== null && member.status !== 'locked';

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

  const [settings, allAccessibleEvents, logoContestBanner] = await Promise.all([
    getClubSettings(),
    safeListEventsForViewer(member),
    safeGetLogoContestBannerForViewer({ member, admin }),
  ]);

  const showLogoContestBanner =
    logoContestBanner !== null &&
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
    <div className="flex min-h-screen flex-col bg-[#FFFFFF] text-[#1E293B]">
      <SiteHeader member={member} />

      <main className="flex-1">
        <section className="border-b border-[#E2E8F0] bg-[#FFFFFF]">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
            <div className="max-w-3xl space-y-3">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[var(--brand-primary)] uppercase">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sự kiện & Hoạt động</span>
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-[#1E293B] sm:text-4xl">
                Sự kiện UET AI
              </h1>
              <p className="text-base leading-relaxed text-[#475569]">
                Theo dõi các buổi workshop chuyên đề, seminar nghiên cứu và sự kiện cộng đồng do
                Câu lạc bộ Trí tuệ Nhân tạo tổ chức.
              </p>
            </div>
          </div>
        </section>

        {showLogoContestBanner && logoContestBanner ? (
          <section className="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
            <div className="rounded-2xl border border-[#BAE6FD] bg-gradient-to-r from-[#F0F9FF] to-[#FFFFFF] p-5 shadow-sm sm:p-6">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="max-w-3xl space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full border border-[#BAE6FD] bg-[#FFFFFF] px-3 py-1 text-xs font-semibold text-[#0369A1]">
                      Nội bộ CLB
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${logoContestBanner.phaseBadgeClass}`}
                    >
                      {logoContestBanner.phaseLabel}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-[#1E293B] sm:text-2xl">
                    {logoContestBanner.title}
                  </h2>
                  {logoContestBanner.description ? (
                    <p className="text-sm leading-relaxed text-[#475569]">
                      {logoContestBanner.description}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs sm:text-sm">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#0369A1]">
                      <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{logoContestBanner.prizeSummary}</span>
                    </span>
                    {logoContestDeadlineLabel ? (
                      <span className="inline-flex items-center gap-1.5 text-[#475569]">
                        <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Hạn chót: {logoContestDeadlineLabel}</span>
                      </span>
                    ) : null}
                  </div>
                </div>

                <Link
                  href={logoContestBanner.href}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--brand-primary-hover)]"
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
            <div className="mb-8 space-y-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:p-5">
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
                        className={`inline-flex min-h-[44px] items-center rounded-xl px-4 text-sm font-medium transition-colors ${
                          !activeVisibility
                            ? 'bg-[var(--brand-primary)] text-white'
                            : 'border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:text-[#1E293B]'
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
                        className={`inline-flex min-h-[44px] items-center rounded-xl px-4 text-sm font-medium transition-colors ${
                          activeVisibility === 'public'
                            ? 'bg-[var(--brand-primary)] text-white'
                            : 'border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:text-[#1E293B]'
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
                        className={`inline-flex min-h-[44px] items-center rounded-xl px-4 text-sm font-medium transition-colors ${
                          activeVisibility === 'internal'
                            ? 'bg-[var(--brand-primary)] text-white'
                            : 'border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:text-[#1E293B]'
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
                          className={`inline-flex min-h-[44px] items-center rounded-xl px-4 text-sm font-medium transition-colors ${
                            !activeStatus
                              ? 'bg-[var(--brand-primary)] text-white'
                              : 'border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:text-[#1E293B]'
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
                        className={`inline-flex min-h-[44px] items-center rounded-xl px-4 text-sm font-medium transition-colors ${
                          activeStatus === 'open'
                            ? 'bg-[var(--brand-soft)] text-[var(--brand-primary-hover)] ring-1 ring-sky-200'
                            : 'border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:text-[#1E293B]'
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
                        className={`inline-flex min-h-[44px] items-center rounded-xl px-4 text-sm font-medium transition-colors ${
                          activeStatus === 'ended'
                            ? 'bg-[var(--brand-soft)] text-[var(--brand-primary-hover)] ring-1 ring-sky-200'
                            : 'border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:text-[#1E293B]'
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
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#475569]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      name="q"
                      defaultValue={activeSearch ?? ''}
                      placeholder="Tìm kiếm sự kiện..."
                      aria-label="Tìm kiếm sự kiện"
                      className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] pr-3 pl-10 text-sm text-[#1E293B] placeholder:text-[#475569]/70 focus:border-[var(--brand-primary)] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
                  >
                    Tìm
                  </button>
                </form>
              </div>

              {availableTags.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3">
                  <span className="text-xs font-semibold text-[#475569]">Chủ đề:</span>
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
                        className={`inline-flex min-h-[36px] items-center rounded-lg px-3 text-xs font-medium transition-colors ${
                          isSelected
                            ? 'bg-[var(--brand-primary)] text-white'
                            : 'border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:text-[#1E293B]'
                        }`}
                      >
                        #{tag}
                      </Link>
                    );
                  })}

                  {hasActiveFilter ? (
                    <Link
                      href="/su-kien"
                      className="ml-auto inline-flex min-h-[36px] items-center gap-1 rounded-lg px-3 text-xs font-semibold text-[var(--brand-primary)] hover:bg-[var(--brand-soft)]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Xóa bộ lọc</span>
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </div>

            {filteredEvents.length > 0 ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filteredEvents.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 text-center">
                <p className="text-sm text-[#475569]">
                  Không tìm thấy sự kiện nào phù hợp với bộ lọc hiện tại.
                </p>
                <Link
                  href="/su-kien"
                  className="mt-3 inline-flex min-h-[44px] items-center rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
                >
                  Xem tất cả sự kiện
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
