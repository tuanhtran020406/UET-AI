import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  Calendar,
  CalendarPlus,
  Clock,
  ExternalLink,
  FileText,
  Lock,
  MapPin,
  QrCode,
  Users,
} from 'lucide-react';
import { MarkdownArticle } from '@/components/content/MarkdownArticle';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { BentoCard } from '@/components/ui/BentoCard';
import { getClubSettings } from '@/modules/club/repository';
import { renderAcademicMarkdown } from '@/modules/content/markdown';
import { buildDynamicQrUrl, generateQrSvg } from '@/modules/events/qr';
import type { EventResourceType } from '@/modules/events/types';
import {
  safeGetCoreMemberSession,
  safeGetEventBySlugForViewer,
  safeGetSiteHeaderAdminContext,
} from '@/modules/pages/data';
import {
  buildEventCtaState,
  EVENT_FORMAT_LABELS,
  formatVietnamDateTime,
  resolvePublicAppUrl,
  sanitizeExternalHttpUrl,
  toSiteFooterSettings,
} from '@/modules/pages/view-helpers';

export const dynamic = 'force-dynamic';

const RESOURCE_TYPE_LABELS: Record<EventResourceType, string> = {
  slides: 'Slide',
  photos: 'Ảnh sự kiện',
  video: 'Video',
  document: 'Tài liệu',
  dataset: 'Bộ dữ liệu',
  other: 'Liên kết',
};

function EventResourcesList({
  resources,
  showTypeBadge = true,
}: {
  resources: Array<{
    id: string;
    title: string;
    resourceType: EventResourceType;
    url: string;
    visibility: 'public' | 'internal';
  }>;
  showTypeBadge?: boolean;
}) {
  const validResources = resources
    .map((resource) => ({
      ...resource,
      safeUrl: sanitizeExternalHttpUrl(resource.url),
    }))
    .filter((resource): resource is typeof resource & { safeUrl: string } =>
      Boolean(resource.safeUrl),
    );

  if (validResources.length === 0) {
    return null;
  }

  return (
    <ul className="space-y-2.5">
      {validResources.map((resource) => (
        <li key={resource.id}>
          <a
            href={resource.safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[44px] items-center justify-between gap-3 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-sm font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--brand-teal)]"
          >
            <span className="flex flex-wrap items-center gap-2.5">
              <FileText
                className="h-4 w-4 shrink-0 text-[var(--brand-teal)]"
                aria-hidden="true"
              />
              <span>{resource.title}</span>
              {showTypeBadge ? (
                <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-xs text-[var(--ink-secondary)]">
                  {RESOURCE_TYPE_LABELS[resource.resourceType]}
                </span>
              ) : null}
              {resource.visibility === 'internal' ? (
                <span className="rounded-[6px] bg-[var(--status-warning-soft)] px-2 py-0.5 text-xs text-[var(--status-warning)]">
                  Nội bộ
                </span>
              ) : null}
            </span>
            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [member, admin] = await Promise.all([
    safeGetCoreMemberSession(),
    safeGetSiteHeaderAdminContext(),
  ]);
  const event = await safeGetEventBySlugForViewer(slug, member);

  if (!event || event.visibility === 'internal') {
    return {
      title: event ? event.title : 'Không tìm thấy sự kiện',
      robots: { index: false, follow: false },
    };
  }

  const appUrl = resolvePublicAppUrl();
  const canonicalUrl = `${appUrl}/su-kien/${encodeURIComponent(event.slug)}`;

  return {
    title: event.title,
    description: event.summary || `${event.title} — Sự kiện Câu lạc bộ UET AI`,
    openGraph: {
      type: 'article',
      locale: 'vi_VN',
      url: canonicalUrl,
      title: event.title,
      description: event.summary || `${event.title} — Sự kiện Câu lạc bộ UET AI`,
      images: event.coverImageUrl ? [{ url: event.coverImageUrl, alt: event.title }] : undefined,
    },
  };
}

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [member, admin] = await Promise.all([
    safeGetCoreMemberSession(),
    safeGetSiteHeaderAdminContext(),
  ]);

  const [settings, event] = await Promise.all([
    getClubSettings(),
    safeGetEventBySlugForViewer(slug, member),
  ]);

  if (!event) {
    notFound();
  }

  const ctaState = buildEventCtaState(event, member);
  const appUrl = resolvePublicAppUrl();

  const [renderedContent, renderedRecap, qrSvg] = await Promise.all([
    event.contentMd.trim() ? renderAcademicMarkdown(event.contentMd) : Promise.resolve(null),
    event.lifecycleStatus === 'ended' && event.recapMd?.trim()
      ? renderAcademicMarkdown(event.recapMd)
      : Promise.resolve(null),
    ctaState.mode === 'active'
      ? generateQrSvg(buildDynamicQrUrl(appUrl, event.slug)).catch(() => null)
      : Promise.resolve(null),
  ]);

  const formattedStart = formatVietnamDateTime(event.startAt);
  const formattedEnd = formatVietnamDateTime(event.endAt);
  const safeCalendarUrl = sanitizeExternalHttpUrl(event.googleCalendarUrl);
  const recapGallery = event.recapGallery ?? [];
  const hasEndedSection =
    event.lifecycleStatus === 'ended' &&
    Boolean(renderedRecap || recapGallery.length > 0 || event.resources.length > 0);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <SiteHeader member={member} admin={admin} />

      <main id="main-content" className="flex-1">
        <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
          <Link
            href="/su-kien"
            className="mb-6 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--brand-teal)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Quay lại danh sách Sự kiện</span>
          </Link>

          {/* Header */}
          <header className="max-w-[740px] space-y-4">
            <h1 className="text-3xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-4xl lg:leading-[1.15]">
              {event.title}
            </h1>

            <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
              <span className="rounded-full border border-[var(--brand-teal)]/30 bg-[var(--brand-teal-soft)] px-3 py-1 text-[var(--brand-teal)]">
                {event.timeBadge}
              </span>
              {event.visibility === 'internal' ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--status-warning)]/30 bg-[var(--status-warning-soft)] px-3 py-1 text-[var(--status-warning)]">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sự kiện nội bộ</span>
                </span>
              ) : null}
              {event.eventType ? (
                <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1 font-mono text-[var(--ink-secondary)]">
                  {event.eventType}
                </span>
              ) : null}
            </div>

            {event.summary ? (
              <p className="text-base leading-relaxed text-[var(--ink-secondary)] sm:text-lg">
                {event.summary}
              </p>
            ) : null}

            <div className="grid grid-cols-1 gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-sm text-[var(--ink-secondary)] sm:grid-cols-2">
              {formattedStart ? (
                <div className="flex items-start gap-2.5">
                  <Calendar
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-teal)]"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold text-[var(--ink-primary)]">Thời gian</p>
                    <p className="font-mono text-xs tabular-nums sm:text-sm">
                      {formattedStart}
                      {formattedEnd ? ` – ${formattedEnd}` : ''}
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="flex items-start gap-2.5">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-teal)]"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold text-[var(--ink-primary)]">
                    Hình thức: {EVENT_FORMAT_LABELS[event.format]}
                  </p>
                  {event.location ? <p>{event.location}</p> : null}
                </div>
              </div>
            </div>

            {event.tags.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {event.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-xs font-medium text-[var(--ink-secondary)]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}
          </header>

          {event.coverImageUrl ? (
            <div className="mt-8 max-w-[740px] overflow-hidden rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
              <img
                src={event.coverImageUrl}
                alt={event.title}
                className="max-h-[420px] w-full object-cover"
              />
            </div>
          ) : null}

          {/* Registration CTA, Dynamic QR & Google Calendar */}
          {ctaState.mode !== 'hidden' || safeCalendarUrl ? (
            <section className="mt-8 max-w-[740px]">
              <BentoCard surface="muted" hoverable={false} className="p-5 sm:p-6">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-3">
                    {ctaState.mode === 'active' ? (
                      <div className="flex flex-wrap items-center gap-3">
                        <a
                          href={ctaState.href}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)]"
                        >
                          <span>Đăng ký tham gia</span>
                          <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        </a>
                      </div>
                    ) : null}

                    {ctaState.mode === 'disabled' ? (
                      <div
                        role="status"
                        className="inline-flex min-h-[44px] items-center rounded-[6px] border border-[var(--status-warning)]/30 bg-[var(--status-warning-soft)] px-4 py-2.5 text-sm font-medium text-[var(--status-warning)]"
                      >
                        {ctaState.notice}
                      </div>
                    ) : null}

                    {ctaState.mode === 'login' ? (
                      <Link
                        href={ctaState.href}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)]"
                      >
                        <span>Đăng nhập để đăng ký</span>
                      </Link>
                    ) : null}

                    {safeCalendarUrl ? (
                      <div>
                        <a
                          href={safeCalendarUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-teal)]"
                        >
                          <CalendarPlus
                            className="h-4 w-4 text-[var(--brand-teal)]"
                            aria-hidden="true"
                          />
                          <span>Thêm vào Google Calendar</span>
                        </a>
                      </div>
                    ) : null}
                  </div>

                  {qrSvg ? (
                    <div className="flex shrink-0 flex-col items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-white p-3">
                      <div
                        aria-label="Mã QR đăng ký sự kiện"
                        className="h-32 w-32 [&>svg]:h-full [&>svg]:w-full"
                        dangerouslySetInnerHTML={{ __html: qrSvg }}
                      />
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#111827]">
                        <QrCode className="h-3.5 w-3.5 text-[#1E3A5F]" aria-hidden="true" />
                        <span>Quét QR đăng ký</span>
                      </span>
                    </div>
                  ) : null}
                </div>
              </BentoCard>
            </section>
          ) : null}

          {/* Main Markdown Content */}
          {renderedContent ? (
            <section className="mt-10">
              <MarkdownArticle html={renderedContent.html} headings={renderedContent.headings} />
            </section>
          ) : null}

          {/* Speakers */}
          {event.speakers.length > 0 ? (
            <section className="mt-12 max-w-[740px] space-y-4">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-[var(--brand-teal)]" aria-hidden="true" />
                <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
                  Diễn giả
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {event.speakers.map((speaker, index) => (
                  <BentoCard
                    key={`${speaker.name}-${index}`}
                    surface="white"
                    hoverable={false}
                    className="flex items-start gap-3.5 p-4"
                  >
                    {speaker.avatarUrl ? (
                      <img
                        src={speaker.avatarUrl}
                        alt={speaker.name}
                        loading="lazy"
                        className="h-12 w-12 shrink-0 rounded-full border border-[var(--border-hairline)] object-cover"
                      />
                    ) : (
                      <div
                        aria-hidden="true"
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--brand-primary-soft)] text-sm font-bold text-[var(--brand-primary-ink)]"
                      >
                        {speaker.name.trim().slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                        {speaker.name}
                      </h3>
                      {speaker.role || speaker.organization ? (
                        <p className="text-xs font-medium text-[var(--brand-teal)]">
                          {[speaker.role, speaker.organization].filter(Boolean).join(' · ')}
                        </p>
                      ) : null}
                      {speaker.bio ? (
                        <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                          {speaker.bio}
                        </p>
                      ) : null}
                    </div>
                  </BentoCard>
                ))}
              </div>
            </section>
          ) : null}

          {/* Timeline */}
          {event.timeline.length > 0 ? (
            <section className="mt-12 max-w-[740px] space-y-4">
              <div className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-[var(--brand-teal)]" aria-hidden="true" />
                <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
                  Lịch trình chương trình
                </h2>
              </div>

              <ol className="space-y-3">
                {event.timeline.map((item, index) => (
                  <li
                    key={`${item.time}-${index}`}
                    className="flex flex-col gap-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-start sm:gap-4"
                  >
                    <span className="shrink-0 rounded-[6px] bg-[var(--brand-primary-soft)] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-[var(--brand-primary-ink)]">
                      {item.time}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--ink-primary)]">
                        {item.title}
                      </p>
                      {item.description ? (
                        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                          {item.description}
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {/* Recap & Resources when ended (and resources when open if present) */}
          {hasEndedSection ? (
            <section className="mt-12 border-t border-[var(--border-hairline)] pt-10">
              <h2 className="mb-6 max-w-[740px] text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
                Tổng kết & Tài nguyên sau sự kiện
              </h2>

              {renderedRecap ? (
                <div className="mb-8">
                  <MarkdownArticle html={renderedRecap.html} headings={renderedRecap.headings} />
                </div>
              ) : null}

              {recapGallery.length > 0 ? (
                <div className="mb-8 max-w-[740px] space-y-3">
                  <h3 className="text-lg font-semibold tracking-tight text-[var(--ink-primary)]">
                    Hình ảnh ghi nhận
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {recapGallery.map((imgUrl, index) => (
                      <div
                        key={`${imgUrl}-${index}`}
                        className="overflow-hidden rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)]"
                      >
                        <img
                          src={imgUrl}
                          alt={`${event.title} — Hình ảnh ${index + 1}`}
                          loading="lazy"
                          className="aspect-[16/10] w-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {event.resources.length > 0 ? (
                <div className="max-w-[740px] space-y-3">
                  <h3 className="text-lg font-semibold tracking-tight text-[var(--ink-primary)]">
                    Tài liệu & Liên kết
                  </h3>
                  <EventResourcesList resources={event.resources} showTypeBadge />
                </div>
              ) : null}
            </section>
          ) : event.resources.length > 0 ? (
            <section className="mt-12 max-w-[740px] space-y-3 border-t border-[var(--border-hairline)] pt-8">
              <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
                Tài liệu đính kèm
              </h2>
              <EventResourcesList resources={event.resources} showTypeBadge />
            </section>
          ) : null}
        </div>
      </main>

      <SiteFooter settings={toSiteFooterSettings(settings)} />
    </div>
  );
}
