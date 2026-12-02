import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  ChevronDown,
  HelpCircle,
  Mail,
  Megaphone,
  Share2,
  Users,
} from 'lucide-react';
import { ClubMembersViewer } from '@/components/club/ClubMembersViewer';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { BentoCard } from '@/components/ui/BentoCard';
import { CLUB_DEPARTMENTS, type ClubDepartmentInfo } from '@/modules/club/org-structure';
import {
  getClubSettings,
  listActivePartners,
  listPublishedFaqs,
} from '@/modules/club/repository';
import { renderAcademicMarkdown } from '@/modules/content/markdown';
import {
  safeGetCoreAdminSession,
  safeGetCoreMemberSession,
  safeListEventsForViewer,
  safeListInternalClubDirectory,
} from '@/modules/pages/data';
import { sanitizeExternalHttpUrl, toSiteFooterSettings } from '@/modules/pages/view-helpers';
import { listPublicProjects } from '@/modules/projects/repository';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Giới thiệu',
  description:
    'Sứ mệnh, trụ cột hoạt động, cơ cấu tổ chức và giải đáp định hướng của Câu lạc bộ Trí tuệ Nhân tạo UET AI.',
};

function DepartmentStructureCard({ department }: { department: ClubDepartmentInfo }) {
  const Icon =
    department.id === 'bcn' ? Award : department.id === 'media' ? Megaphone : Users;

  return (
    <BentoCard surface="white" hoverable={false} className="flex h-full flex-col p-6">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-primary)]">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className="rounded-md bg-[#F8FAFC] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#475569]">
          {department.code}
        </span>
      </div>

      <div className="mt-4">
        <h3 className="text-lg font-bold text-[#1E293B]">{department.name}</h3>
        <p className="mt-0.5 text-xs font-semibold text-[var(--brand-primary)]">
          {department.englishSubtitle}
        </p>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-[#475569]">{department.summary}</p>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {department.subTeams ? (
          department.subTeams.map((sub) => (
            <span
              key={sub.name}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                sub.highlightBadge
                  ? 'border-sky-200 bg-[var(--brand-soft)] font-semibold text-[var(--brand-primary-hover)]'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#1E293B]'
              }`}
            >
              {sub.shortLabel}
            </span>
          ))
        ) : (
          <span className="rounded-lg border border-sky-200 bg-[var(--brand-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--brand-primary-hover)]">
            Core Board
          </span>
        )}
      </div>

      <details className="group mt-5 border-t border-[#E2E8F0] pt-4">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] px-3.5 text-xs font-semibold text-[#1E293B] transition-colors hover:bg-[var(--brand-soft)]/70 hover:text-[var(--brand-primary-hover)]">
          <span>Xem chi tiết &amp; tiêu chí</span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-[#475569] transition-transform duration-200 group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>

        <div className="mt-4 space-y-3">
          {department.responsibilities ? (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold tracking-wider text-[#475569] uppercase">
                Trách nhiệm then chốt
              </p>
              <ul className="space-y-1.5 text-sm leading-relaxed text-[#1E293B]">
                {department.responsibilities.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--brand-primary)]"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {department.subTeams ? (
            <div className="space-y-2">
              {department.subTeams.map((sub) => (
                <div
                  key={sub.name}
                  className={`rounded-xl border p-3 ${
                    sub.highlightBadge
                      ? 'border-sky-200 bg-[var(--brand-soft)]/40'
                      : 'border-[#E2E8F0] bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <p className="text-xs font-bold text-[#1E293B]">{sub.name}</p>
                    {sub.highlightBadge ? (
                      <span className="rounded-md bg-[var(--brand-primary)] px-2 py-0.5 text-[10px] font-semibold text-white uppercase">
                        {sub.highlightBadge}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#475569]">{sub.description}</p>
                </div>
              ))}
            </div>
          ) : null}

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <p className="text-[11px] font-semibold tracking-wider text-[var(--brand-primary-hover)] uppercase">
              Tiêu chí phù hợp
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#475569]">{department.goodFitFor}</p>
          </div>
        </div>
      </details>
    </BentoCard>
  );
}

export default async function GioiThieuPage() {
  const [member, admin] = await Promise.all([
    safeGetCoreMemberSession(),
    safeGetCoreAdminSession(),
  ]);

  const canViewMembers = Boolean(admin || (member && member.status !== 'locked'));

  const [settings, directoryMembers, faqs, events, projects, partners] = await Promise.all([
    getClubSettings(),
    safeListInternalClubDirectory(canViewMembers),
    listPublishedFaqs(),
    safeListEventsForViewer(member),
    listPublicProjects(),
    listActivePartners(),
  ]);

  const renderedFaqs = await Promise.all(
    faqs.map(async (faq) => ({
      ...faq,
      rendered: await renderAcademicMarkdown(faq.answerMd),
    })),
  );

  const awardsCount = projects.filter((p) => p.category === 'award').length;
  const highlights = [
    { label: 'Sự kiện đã công bố', count: events.length, href: '/su-kien' },
    { label: 'Dự án & Nghiên cứu', count: projects.length, href: '/du-an' },
    { label: 'Giải thưởng & Thành tích', count: awardsCount, href: '/du-an?category=award' },
    { label: 'Đối tác đồng hành', count: partners.length, href: '/doi-tac' },
  ].filter((item) => item.count > 0);

  const fanpageUrl = sanitizeExternalHttpUrl(settings.facebookUrl);
  const contactEmail = settings.contactEmail?.trim() || null;

  return (
    <div className="flex min-h-screen flex-col bg-[#FFFFFF] text-[#1E293B]">
      <SiteHeader member={member} />

      <main className="flex-1">
        {/* Mission & Tagline */}
        <section className="border-b border-[#E2E8F0] bg-[#FFFFFF]">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
            <div className="max-w-3xl space-y-4">
              <p className="text-xs font-semibold tracking-wider text-[var(--brand-primary)] uppercase">
                Giới thiệu Câu lạc bộ
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-[#1E293B] sm:text-4xl">
                {settings.heroTagline}
              </h1>
              <p className="text-base leading-relaxed text-[#475569] sm:text-lg">
                {settings.missionText}
              </p>
              {settings.governingUnitText ? (
                <p className="text-sm text-[#475569]">
                  <span className="font-semibold text-[#1E293B]">Đơn vị chủ quản:</span>{' '}
                  {settings.governingUnitText}
                </p>
              ) : null}
            </div>
          </div>
        </section>

        {/* 3 Horizontal Bento Pillars */}
        {settings.pillars.length > 0 ? (
          <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <div className="mb-6">
              <h2 className="text-2xl font-bold tracking-tight text-[#1E293B]">
                Ba trụ cột hoạt động
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Định hướng phát triển cân bằng giữa nền tảng học thuật, kỹ năng kỹ thuật và tinh
                thần chia sẻ cộng đồng.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {settings.pillars.map((pillar, index) => (
                <BentoCard key={`${pillar.title}-${index}`} surface="muted" hoverable={false} className="p-6">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-xs font-bold text-[var(--brand-primary-hover)]">
                    0{index + 1}
                  </span>
                  <h3 className="mt-4 text-lg font-bold text-[#1E293B]">{pillar.title}</h3>
                  {pillar.subtitle ? (
                    <p className="mt-0.5 text-xs font-medium tracking-wide text-[var(--brand-primary)] uppercase">
                      {pillar.subtitle}
                    </p>
                  ) : null}
                  <p className="mt-3 text-sm leading-relaxed text-[#475569]">
                    {pillar.description}
                  </p>
                </BentoCard>
              ))}
            </div>
          </section>
        ) : null}

        {/* Conditional Highlights */}
        {highlights.length > 0 ? (
          <section className="border-y border-[#E2E8F0] bg-[#F8FAFC]/60">
            <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
              <h2 className="mb-5 text-xl font-bold tracking-tight text-[#1E293B]">
                Dấu ấn hoạt động
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {highlights.map((item) => (
                  <Link key={item.label} href={item.href} className="block">
                    <BentoCard className="p-5">
                      <p className="text-3xl font-bold text-[var(--brand-primary)]">{item.count}</p>
                      <p className="mt-1 text-sm font-medium text-[#1E293B]">{item.label}</p>
                    </BentoCard>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {/* Org Structure: 3 Core Departments + Logged-in-only Members Directory Modal */}
        <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="space-y-2">
              <div className="flex items-start gap-2.5">
                <Users
                  className="mt-1 h-6 w-6 shrink-0 text-[var(--brand-primary)]"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-xs font-semibold tracking-wider text-[var(--brand-primary)] uppercase">
                    Cơ cấu bộ máy tổ chức
                  </p>
                  <h2 className="mt-0.5 text-2xl font-bold tracking-tight text-[#1E293B]">
                    3 Ban chuyên trách tại UET AI
                  </h2>
                </div>
              </div>
              <p className="max-w-xl text-sm leading-relaxed text-[#475569]">
                Bộ máy gồm Ban Chủ Nhiệm, Ban Truyền Thông (2 tiểu ban) và Ban Thành Viên (4 tiểu
                ban, trong đó Tiểu ban Chuyên môn tuyển lọc từ cả 2 ban).
              </p>
            </div>

            {canViewMembers ? (
              <div className="shrink-0">
                <ClubMembersViewer members={directoryMembers} />
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {CLUB_DEPARTMENTS.map((department) => (
              <DepartmentStructureCard key={department.id} department={department} />
            ))}
          </div>
        </section>

        {/* FAQ Accordion */}
        {renderedFaqs.length > 0 ? (
          <section className="border-t border-[#E2E8F0] bg-[#F8FAFC]/60">
            <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
              <div className="mb-6 flex items-center gap-2.5">
                <HelpCircle className="h-6 w-6 text-[var(--brand-primary)]" aria-hidden="true" />
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-[#1E293B]">
                    Hỏi đáp định hướng
                  </h2>
                  <p className="text-sm text-[#475569]">
                    Những câu hỏi thường gặp dành cho tân sinh viên và các bạn quan tâm đến UET AI.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {renderedFaqs.map((faq) => (
                  <details
                    key={faq.id}
                    className="group rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] px-5 py-4"
                  >
                    <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold text-[#1E293B]">
                      <span>{faq.question}</span>
                      <ChevronDown
                        className="h-5 w-5 shrink-0 text-[#475569] transition-transform group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div
                      className="mt-3 border-t border-[#E2E8F0] pt-3 text-sm leading-relaxed text-[#475569] [&_a]:font-medium [&_a]:text-[var(--brand-primary)] [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-5"
                      dangerouslySetInnerHTML={{ __html: faq.rendered.html }}
                    />
                  </details>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {/* Bottom CTA */}
        {fanpageUrl || contactEmail ? (
          <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <BentoCard surface="muted" hoverable={false} className="p-6 sm:p-8">
              <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
                <div className="max-w-xl space-y-2">
                  <h2 className="text-xl font-bold text-[#1E293B]">
                    Kết nối cùng Câu lạc bộ UET AI
                  </h2>
                  <p className="text-sm leading-relaxed text-[#475569]">
                    Theo dõi thông tin tuyển thành viên, các buổi chia sẻ chuyên môn và liên hệ trao
                    đổi học thuật hoặc hợp tác.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {fanpageUrl ? (
                    <a
                      href={fanpageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
                    >
                      <Share2 className="h-4 w-4" aria-hidden="true" />
                      <span>Fanpage CLB</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                  ) : null}

                  {contactEmail ? (
                    <a
                      href={`mailto:${contactEmail}`}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-5 text-sm font-semibold text-[#1E293B] transition-colors hover:border-sky-200 hover:text-[var(--brand-primary)]"
                    >
                      <Mail className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
                      <span>{contactEmail}</span>
                    </a>
                  ) : null}
                </div>
              </div>
            </BentoCard>
          </section>
        ) : null}
      </main>

      <SiteFooter settings={toSiteFooterSettings(settings)} />
    </div>
  );
}
