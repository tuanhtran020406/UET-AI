import Link from 'next/link';
import { ArrowRight, Calendar, Gamepad2, Handshake, LogIn, Megaphone, Sparkles } from 'lucide-react';
import { EventCard } from '@/components/events/EventCard';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { ProjectCard } from '@/components/projects/ProjectCard';
import { BentoCard } from '@/components/ui/BentoCard';
import { getClubSettings, listActivePartners } from '@/modules/club/repository';
import { safeGetCoreMemberSession, safeListEventsForViewer } from '@/modules/pages/data';
import {
  computeVisibleHomeBlocks,
  sanitizeActionHref,
  sanitizeExternalHttpUrl,
  selectHomeShowcaseProjects,
  toSiteFooterSettings,
} from '@/modules/pages/view-helpers';
import { listPublicProjects } from '@/modules/projects/repository';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const member = await safeGetCoreMemberSession();

  const [settings, events, allProjects, partners] = await Promise.all([
    getClubSettings(),
    safeListEventsForViewer(member),
    listPublicProjects(),
    listActivePartners(),
  ]);

  const { featuredProjects, highlightedProjects, games, featuredGames, remainingGamesCount } =
    selectHomeShowcaseProjects(allProjects);

  const recruitmentHref =
    settings.recruitmentEnabled && settings.recruitmentUrl
      ? sanitizeActionHref(settings.recruitmentUrl)
      : null;

  const visibleBlocks = computeVisibleHomeBlocks({
    stats: settings.stats,
    events,
    featuredProjects,
    games,
    partners,
  });

  const latestEvents = events.slice(0, 3);

  return (
    <div className="flex min-h-screen flex-col bg-[#FFFFFF] text-[#1E293B]">
      <SiteHeader member={member} />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="border-b border-[#E2E8F0] bg-[#FFFFFF]">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
            <div className="max-w-3xl space-y-5">
              <span className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-[var(--brand-soft)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-primary-hover)]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Câu lạc bộ Trí tuệ Nhân tạo · ĐH Công nghệ - ĐHQGHN</span>
              </span>

              <h1 className="text-3xl font-bold tracking-tight text-[#1E293B] sm:text-4xl lg:text-5xl lg:leading-[1.15]">
                {settings.heroTagline}
              </h1>

              <p className="text-base leading-relaxed text-[#475569] sm:text-lg">
                {settings.missionText}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/gioi-thieu"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
                >
                  <span>Giới thiệu</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>

                <Link
                  href="/su-kien"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-5 text-sm font-semibold text-[#1E293B] transition-colors hover:border-sky-200 hover:bg-[#F8FAFC] hover:text-[var(--brand-primary)]"
                >
                  <Calendar className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
                  <span>Sự kiện mới nhất</span>
                </Link>

                {member === null ? (
                  <Link
                    href="/dang-nhap"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 text-sm font-medium text-[#475569] transition-colors hover:border-sky-200 hover:text-[var(--brand-primary)]"
                  >
                    <LogIn className="h-4 w-4" aria-hidden="true" />
                    <span>Đăng nhập thành viên</span>
                  </Link>
                ) : null}
              </div>
            </div>

            {recruitmentHref ? (
              <div className="mt-8 rounded-2xl border border-sky-200 bg-[var(--brand-soft)]/70 p-5 sm:flex sm:items-center sm:justify-between sm:gap-6">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-white">
                    <Megaphone className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-[var(--brand-primary-hover)] uppercase">
                      Đang mở đơn tuyển thành viên
                    </p>
                    <p className="mt-0.5 text-base font-semibold text-[#1E293B]">
                      {settings.recruitmentTitle?.trim() || 'Tuyển thành viên UET AI'}
                    </p>
                  </div>
                </div>
                <div className="mt-4 sm:mt-0 sm:shrink-0">
                  {recruitmentHref.startsWith('/') ? (
                    <Link
                      href={recruitmentHref}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
                    >
                      <span>Ứng tuyển ngay</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  ) : (
                    <a
                      href={recruitmentHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
                    >
                      <span>Ứng tuyển ngay</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* Stats Bento Row */}
        {visibleBlocks.showStats ? (
          <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {settings.stats.map((stat, index) => (
                <BentoCard
                  key={`${stat.label}-${index}`}
                  surface="muted"
                  hoverable={false}
                  className="p-6"
                >
                  <p className="text-xs font-semibold tracking-wider text-[#475569] uppercase">
                    {stat.label}
                  </p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--brand-primary)]">
                    {stat.value}
                  </p>
                  {stat.description ? (
                    <p className="mt-1.5 text-sm text-[#475569]">{stat.description}</p>
                  ) : null}
                </BentoCard>
              ))}
            </div>
          </section>
        ) : null}

        {/* Latest Events Bento Section */}
        {visibleBlocks.showEvents ? (
          <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-[#1E293B]">
                  Sự kiện nổi bật & mới nhất
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  Workshop chuyên môn, seminar nghiên cứu và các hoạt động cộng đồng UET AI.
                </p>
              </div>
              <Link
                href="/su-kien"
                className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--brand-primary)] transition-colors hover:text-[var(--brand-primary-hover)]"
              >
                <span>Tất cả sự kiện</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {latestEvents.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          </section>
        ) : null}

        {/* Featured Projects & Games Shortcut Bento Section */}
        {visibleBlocks.showFeaturedProjects || visibleBlocks.showGames ? (
          <section className="border-t border-[#E2E8F0] bg-[#F8FAFC]/60">
            <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-[#1E293B]">
                    Dự án, Nghiên cứu & Sản phẩm
                  </h2>
                  <p className="mt-1 text-sm text-[#475569]">
                    Những đề tài AI ứng dụng, bài báo khoa học và sản phẩm tương tác do thành viên
                    thực hiện.
                  </p>
                </div>
                <Link
                  href="/du-an"
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--brand-primary)] transition-colors hover:text-[var(--brand-primary-hover)]"
                >
                  <span>Khám phá dự án</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {visibleBlocks.showFeaturedProjects
                  ? highlightedProjects.map((project) => (
                      <ProjectCard key={project.id} project={project} />
                    ))
                  : null}

                {visibleBlocks.showGames ? (
                  <BentoCard
                    as="article"
                    className="flex h-full flex-col justify-between border-sky-200 bg-gradient-to-br from-[#FFFFFF] to-[#E0F2FE]/50 p-6"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-white">
                          <Gamepad2 className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="inline-flex items-center rounded-full border border-sky-200 bg-[#FFFFFF] px-3 py-1 text-xs font-semibold text-[var(--brand-primary-hover)]">
                          {games.length} trò chơi
                        </span>
                      </div>
                      <h3 className="text-xl font-bold text-[#1E293B]">Thư viện Trò chơi</h3>
                      <p className="text-sm leading-relaxed text-[#475569]">
                        Trải nghiệm các trò chơi tương tác và demo AI trực quan do thành viên UET
                        AI xây dựng.
                      </p>

                      <ul className="space-y-2 pt-1">
                        {featuredGames.map((game) => {
                          const playUrl = sanitizeExternalHttpUrl(game.demoOrPlayUrl);
                          return (
                            <li
                              key={game.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-2 text-sm"
                            >
                              <Link
                                href={`/du-an/${game.slug}`}
                                className="truncate font-medium text-[#1E293B] hover:text-[var(--brand-primary)]"
                              >
                                {game.title}
                              </Link>
                              {playUrl ? (
                                <a
                                  href={playUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="shrink-0 text-xs font-semibold text-[var(--brand-primary)] hover:text-[var(--brand-primary-hover)]"
                                >
                                  Chơi ngay
                                </a>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>

                      {remainingGamesCount > 0 ? (
                        <p className="text-xs font-medium text-[#475569]">
                          +{remainingGamesCount} trò chơi khác trong thư viện
                        </p>
                      ) : null}
                    </div>

                    <div className="pt-5">
                      <Link
                        href="/du-an?category=game"
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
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
          <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Handshake className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
                <h2 className="text-xl font-bold tracking-tight text-[#1E293B]">
                  Đối tác đồng hành
                </h2>
              </div>
              <Link
                href="/doi-tac"
                className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--brand-primary)] transition-colors hover:text-[var(--brand-primary-hover)]"
              >
                <span>Thông tin hợp tác</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {partners.slice(0, 8).map((partner) => (
                <BentoCard
                  key={partner.id}
                  surface="muted"
                  hoverable={false}
                  className="flex items-center gap-3 p-4"
                >
                  {partner.logoUrl ? (
                    <img
                      src={partner.logoUrl}
                      alt={partner.name}
                      loading="lazy"
                      className="h-10 w-10 shrink-0 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] object-contain p-1"
                    />
                  ) : null}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#1E293B]">{partner.name}</p>
                    <p className="truncate text-xs text-[#475569]">{partner.partnerType}</p>
                  </div>
                </BentoCard>
              ))}
            </div>
          </section>
        ) : null}
      </main>

      <SiteFooter settings={toSiteFooterSettings(settings)} />
    </div>
  );
}
