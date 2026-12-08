import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  Calendar,
  Cpu,
  Gamepad2,
  Handshake,
  Megaphone,
  Microscope,
  Users,
} from 'lucide-react';
import { EventCard } from '@/components/events/EventCard';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { ProjectCard } from '@/components/projects/ProjectCard';
import { BentoCard } from '@/components/ui/BentoCard';
import { getClubSettings, listActivePartners } from '@/modules/club/repository';
import type { ClubPillar } from '@/modules/club/schemas';
import {
  safeGetCoreMemberSession,
  safeGetSiteHeaderAdminContext,
  safeListEventsForViewer,
} from '@/modules/pages/data';
import {
  computeVisibleHomeBlocks,
  formatPartnerTypeLabel,
  sanitizeActionHref,
  sanitizeExternalHttpUrl,
  selectHomeShowcaseProjects,
  toSiteFooterSettings,
} from '@/modules/pages/view-helpers';
import { listPublicProjects } from '@/modules/projects/repository';

const PILLAR_FALLBACK_ICONS = [Microscope, Cpu, Users] as const;

function resolvePillarIcon(pillar: ClubPillar, index: number) {
  const haystack = `${pillar.title} ${pillar.subtitle ?? ''}`.toLowerCase();
  if (
    haystack.includes('nghiên') ||
    haystack.includes('nghien') ||
    haystack.includes('research')
  ) {
    return Microscope;
  }
  if (
    haystack.includes('thực') ||
    haystack.includes('thuc') ||
    haystack.includes('applied') ||
    haystack.includes('engineering')
  ) {
    return Cpu;
  }
  if (
    haystack.includes('chia') ||
    haystack.includes('community') ||
    haystack.includes('mentor')
  ) {
    return Users;
  }
  return PILLAR_FALLBACK_ICONS[index % PILLAR_FALLBACK_ICONS.length];
}

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [member, admin] = await Promise.all([
    safeGetCoreMemberSession(),
    safeGetSiteHeaderAdminContext(),
  ]);

  const [settings, events, allProjects, partners] = await Promise.all([
    getClubSettings(),
    safeListEventsForViewer(member),
    listPublicProjects(),
    listActivePartners(),
  ]);

  const hasGames = allProjects.some((project) => project.category === 'game');
  const { featuredProjects, highlightedProjects, games, featuredGames, remainingGamesCount } =
    selectHomeShowcaseProjects(allProjects, {
      maxFeaturedProjects: hasGames ? 2 : 3,
    });

  const recruitmentHref =
    settings.recruitmentEnabled && settings.recruitmentUrl
      ? sanitizeActionHref(settings.recruitmentUrl)
      : null;

  const visibleBlocks = computeVisibleHomeBlocks({
    stats: settings.stats,
    events,
    featuredProjects: highlightedProjects,
    games,
    partners,
  });

  const hasFeaturedProjects =
    visibleBlocks.showFeaturedProjects && highlightedProjects.length > 0;

  const heroStats = settings.stats.slice(0, 3);
  const pillars = settings.pillars.slice(0, 3);
  const latestEvents = events.slice(0, 3);
  const displayedPartners = partners.slice(0, 8);
  const remainingPartnersCount = Math.max(0, partners.length - displayedPartners.length);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <SiteHeader member={member} admin={admin} />

      <main id="main-content" className="flex-1">
        {/* Masthead Hero */}
        <section className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:py-20">
            <div className="max-w-4xl space-y-5">
              <h1 className="text-3xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-4xl lg:text-[3.25rem] lg:leading-[1.12]">
                {settings.heroTagline}
              </h1>

              <p className="text-sm font-semibold text-[var(--ink-secondary)]">
                {settings.governingUnitText?.trim() ||
                  'Câu lạc bộ Trí tuệ Nhân tạo · Trường Đại học Công nghệ - ĐHQGHN'}
              </p>

              <p className="max-w-3xl text-base leading-relaxed text-[var(--ink-secondary)] sm:text-lg">
                {settings.missionText}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {recruitmentHref ? (
                  recruitmentHref.startsWith('/') ? (
                    <Link
                      href={recruitmentHref}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)]"
                    >
                      <span>Ứng tuyển ngay</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  ) : (
                    <a
                      href={recruitmentHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)]"
                    >
                      <span>Ứng tuyển ngay</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                  )
                ) : (
                  <Link
                    href="/du-an"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)]"
                  >
                    <span>Khám phá dự án</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}

                <Link
                  href="/gioi-thieu"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--brand-primary-ink)]"
                >
                  <span>Giới thiệu</span>
                </Link>

                <Link
                  href="/su-kien"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                >
                  <Calendar className="h-4 w-4 text-[var(--brand-teal)]" aria-hidden="true" />
                  <span>Sự kiện mới nhất</span>
                </Link>
              </div>
            </div>

            {heroStats.length > 0 ? (
              <div
                aria-label="Số liệu nổi bật của UET AI"
                className={`mt-10 grid grid-cols-1 gap-4 ${
                  heroStats.length === 1
                    ? 'md:grid-cols-1'
                    : heroStats.length === 2
                      ? 'md:grid-cols-2'
                      : 'md:grid-cols-3'
                }`}
              >
                {heroStats.map((stat, index) => (
                  <div
                    key={`${stat.label}-${index}`}
                    className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-5 py-4"
                  >
                    <p className="text-xs font-semibold tracking-wide text-[var(--ink-secondary)] uppercase">
                      {stat.label}
                    </p>
                    <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight tabular-nums text-[var(--brand-primary-ink)]">
                      {stat.value}
                    </p>
                    {stat.description ? (
                      <p className="mt-1 text-xs leading-relaxed text-[var(--ink-tertiary)]">
                        {stat.description}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            {recruitmentHref ? (
              <div className="mt-8 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--brand-primary-soft)] p-5">
                <div className="flex items-start gap-3.5">
                  <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] bg-[var(--brand-primary)] text-[var(--brand-on-primary)]">
                    <Megaphone className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-lg font-semibold tracking-tight text-[var(--ink-primary)]">
                      {settings.recruitmentTitle?.trim() || 'Tuyển thành viên UET AI'}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-[var(--brand-primary-ink)]">
                      Đang mở đơn tuyển thành viên · Chọn nút Ứng tuyển ngay phía trên để xem thông tin chi tiết và nộp đơn.
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* 3 Core Pillars Strip */}
        {pillars.length > 0 ? (
          <section
            aria-labelledby="home-pillars-heading"
            className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
          >
            <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
              <h2 id="home-pillars-heading" className="sr-only">
                Ba trụ cột hoạt động của UET AI
              </h2>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                {pillars.map((pillar, index) => {
                  const PillarIcon = resolvePillarIcon(pillar, index);
                  const pillarImageUrl = pillar.imageUrl
                    ? sanitizeActionHref(pillar.imageUrl)
                    : null;

                  return (
                    <div
                      key={`${pillar.title}-${index}`}
                      className="flex flex-col overflow-hidden rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
                    >
                      {pillarImageUrl ? (
                        <div className="aspect-[16/10] w-full overflow-hidden border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
                          <img
                            src={pillarImageUrl}
                            alt=""
                            aria-hidden="true"
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ) : null}

                      <div className="flex flex-1 flex-col p-6">
                        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)]">
                          <PillarIcon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                        </span>
                        <h2 className="mt-4 text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
                          {pillar.title}
                        </h2>
                        {pillar.subtitle ? (
                          <p className="mt-1 font-mono text-xs font-medium tracking-wide text-[var(--brand-teal)] uppercase">
                            {pillar.subtitle}
                          </p>
                        ) : null}
                        <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
                          {pillar.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}

        {/* Latest Events Editorial Section */}
        {visibleBlocks.showEvents ? (
          <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
                  Sự kiện nổi bật & mới nhất
                </h2>
                <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
                  Workshop chuyên môn, seminar nghiên cứu và các hoạt động cộng đồng UET AI.
                </p>
              </div>
              <Link
                href="/su-kien"
                className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--brand-teal)] transition-colors hover:text-[var(--brand-teal-hover)]"
              >
                <span>Tất cả sự kiện</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {latestEvents.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          </section>
        ) : null}

        {/* Featured Projects & Games Balanced Showcase */}
        {visibleBlocks.showFeaturedProjects || visibleBlocks.showGames ? (
          <section className="border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/65">
            <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14">
              <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
                    Dự án, Nghiên cứu & Sản phẩm
                  </h2>
                  <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
                    Những đề tài AI ứng dụng, bài báo khoa học và sản phẩm tương tác do thành viên
                    thực hiện.
                  </p>
                </div>
                <Link
                  href="/du-an"
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--brand-teal)] transition-colors hover:text-[var(--brand-teal-hover)]"
                >
                  <span>Khám phá dự án</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              <div
                className={
                  hasFeaturedProjects
                    ? 'grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3'
                    : 'grid grid-cols-1 gap-6'
                }
              >
                {hasFeaturedProjects
                  ? highlightedProjects.map((project) => (
                      <ProjectCard key={project.id} project={project} />
                    ))
                  : null}

                {visibleBlocks.showGames ? (
                  <BentoCard
                    as="article"
                    hoverable={false}
                    className="flex h-full flex-col justify-between border-[var(--border-strong)] bg-[var(--bg-surface)] p-6"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-[6px] bg-[var(--brand-primary)] text-[var(--brand-on-primary)]">
                          <Gamepad2 className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="inline-flex items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--brand-teal-soft)] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-[var(--brand-teal)]">
                          {games.length} trò chơi
                        </span>
                      </div>
                      <h3 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
                        Thư viện Trò chơi
                      </h3>
                      <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
                        Trải nghiệm các trò chơi tương tác và demo AI trực quan do thành viên UET
                        AI xây dựng.
                      </p>

                      <ul className="space-y-2 pt-1">
                        {featuredGames.map((game) => {
                          const playUrl = sanitizeExternalHttpUrl(game.demoOrPlayUrl);
                          return (
                            <li
                              key={game.id}
                              className="flex items-center justify-between gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 text-sm"
                            >
                              <Link
                                href={`/du-an/${game.slug}`}
                                className="inline-flex min-h-[44px] min-w-0 flex-1 items-center truncate px-2 font-medium text-[var(--ink-primary)] hover:text-[var(--brand-teal)]"
                              >
                                <span className="truncate">{game.title}</span>
                              </Link>
                              {playUrl ? (
                                <a
                                  href={playUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-h-[44px] shrink-0 items-center px-2.5 text-xs font-semibold text-[var(--brand-teal)] hover:text-[var(--brand-teal-hover)]"
                                >
                                  Chơi ngay
                                </a>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>

                      {remainingGamesCount > 0 ? (
                        <p className="font-mono text-xs font-medium text-[var(--ink-tertiary)]">
                          +{remainingGamesCount} trò chơi khác trong thư viện
                        </p>
                      ) : null}
                    </div>

                    <div className="pt-5">
                      <Link
                        href="/du-an?category=game"
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[6px] border border-[var(--brand-primary)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--brand-primary-ink)] transition-colors hover:bg-[var(--brand-primary-soft)]"
                      >
                        <span>Mở Thư viện Trò chơi</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </BentoCard>
                ) : null}
              </div>
            </div>
          </section>
        ) : null}

        {/* Partners Strip */}
        {visibleBlocks.showPartners ? (
          <section className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
            <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <Handshake className="h-5 w-5 text-[var(--brand-teal)]" aria-hidden="true" />
                  <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
                    Đối tác đồng hành
                  </h2>
                </div>
                <Link
                  href="/doi-tac"
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--brand-teal)] transition-colors hover:text-[var(--brand-teal-hover)]"
                >
                  <span>
                    {remainingPartnersCount > 0
                      ? `Xem thêm +${remainingPartnersCount} đối tác`
                      : 'Thông tin hợp tác'}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {displayedPartners.map((partner) => {
                  const websiteUrl = sanitizeExternalHttpUrl(partner.websiteUrl);
                  const partnerLabel = formatPartnerTypeLabel(partner.partnerType);
                  const tileBody = (
                    <>
                      {partner.logoUrl ? (
                        <img
                          src={partner.logoUrl}
                          alt=""
                          aria-hidden="true"
                          loading="lazy"
                          className="h-10 w-10 shrink-0 rounded-[6px] border border-[var(--border-hairline)] bg-white object-contain p-1"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)]"
                        >
                          <Building2 className="h-4 w-4" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                          {partner.name}
                        </p>
                        <p className="truncate text-xs text-[var(--ink-secondary)]">
                          {partnerLabel}
                        </p>
                      </div>
                    </>
                  );

                  if (websiteUrl) {
                    return (
                      <a
                        key={partner.id}
                        href={websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[68px] items-center gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-card-hover)]"
                      >
                        {tileBody}
                      </a>
                    );
                  }

                  return (
                    <Link
                      key={partner.id}
                      href="/doi-tac"
                      className="flex min-h-[68px] items-center gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-card-hover)]"
                    >
                      {tileBody}
                    </Link>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}
      </main>

      <SiteFooter settings={toSiteFooterSettings(settings)} />
    </div>
  );
}
