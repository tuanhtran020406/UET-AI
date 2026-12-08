import Link from 'next/link';
import { ArrowRight, Calendar, Lock, MapPin } from 'lucide-react';
import { BentoCard } from '@/components/ui/BentoCard';
import type { EventSummaryDto } from '@/modules/events/types';
import { EVENT_FORMAT_LABELS, formatVietnamDateTime } from '@/modules/pages/view-helpers';

type EventCardProps = {
  event: EventSummaryDto;
};

/**
 * Editorial card for displaying an event summary on Home and Events pages.
 * Uses a single stretched heading link so the entire card has 1 tab stop.
 */
export function EventCard({ event }: EventCardProps) {
  const formattedStart = formatVietnamDateTime(event.startAt);
  const badgeTone =
    event.timeBadge === 'Đang diễn ra'
      ? 'border-[var(--status-success)]/30 bg-[var(--status-success-soft)] text-[var(--status-success)]'
      : event.timeBadge === 'Sắp diễn ra'
        ? 'border-[var(--brand-teal)]/30 bg-[var(--brand-teal-soft)] text-[var(--brand-teal)]'
        : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]';

  return (
    <BentoCard as="article" className="group relative flex h-full flex-col overflow-hidden">
      {event.coverImageUrl ? (
        <div className="aspect-[16/9] overflow-hidden border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
          <img
            src={event.coverImageUrl}
            alt={event.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        </div>
      ) : null}

      <div className="flex flex-1 flex-col p-6">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium">
          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 ${badgeTone}`}>
            {event.timeBadge}
          </span>
          {event.visibility === 'internal' ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--status-warning)]/30 bg-[var(--status-warning-soft)] px-2.5 py-0.5 text-[var(--status-warning)]">
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span>Nội bộ</span>
            </span>
          ) : null}
          {event.eventType ? (
            <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-0.5 font-mono text-xs text-[var(--ink-secondary)]">
              {event.eventType}
            </span>
          ) : null}
        </div>

        <h3 className="text-xl font-semibold leading-snug tracking-tight text-[var(--ink-primary)]">
          <Link
            href={event.href ?? `/su-kien/${event.slug}`}
            className="transition-colors after:absolute after:inset-0 hover:text-[var(--brand-teal)]"
          >
            {event.title}
          </Link>
        </h3>

        {event.summary ? (
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
            {event.summary}
          </p>
        ) : null}

        <div className="mt-4 space-y-1.5 text-xs text-[var(--ink-secondary)]">
          {formattedStart ? (
            <p className="flex items-center gap-1.5 font-mono tabular-nums">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--brand-teal)]" aria-hidden="true" />
              <span>{formattedStart}</span>
            </p>
          ) : null}
          <p className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--brand-teal)]" aria-hidden="true" />
            <span>
              {EVENT_FORMAT_LABELS[event.format]}
              {event.location ? ` · ${event.location}` : ''}
            </span>
          </p>
        </div>

        {event.tags.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {event.tags.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-xs text-[var(--ink-secondary)]"
              >
                #{tag}
              </span>
            ))}
          </div>
        ) : null}

        <div className="mt-auto pt-4">
          <span
            aria-hidden="true"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--brand-teal)] transition-colors group-hover:text-[var(--brand-teal-hover)]"
          >
            <span>Xem chi tiết</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
      </div>
    </BentoCard>
  );
}
