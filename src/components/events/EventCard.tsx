import Link from 'next/link';
import { ArrowRight, Calendar, Lock, MapPin } from 'lucide-react';
import { BentoCard } from '@/components/ui/BentoCard';
import type { EventSummaryDto } from '@/modules/events/types';
import { EVENT_FORMAT_LABELS, formatVietnamDateTime } from '@/modules/pages/view-helpers';

type EventCardProps = {
  event: EventSummaryDto;
};

/**
 * Shared Bento Grid card for displaying an event summary on Home and Events pages.
 */
export function EventCard({ event }: EventCardProps) {
  const formattedStart = formatVietnamDateTime(event.startAt);
  const badgeTone =
    event.timeBadge === 'Đang diễn ra'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : event.timeBadge === 'Sắp diễn ra'
        ? 'bg-[var(--brand-soft)] text-[var(--brand-primary-hover)] border-sky-200'
        : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]';

  return (
    <BentoCard as="article" className="flex h-full flex-col overflow-hidden">
      {event.coverImageUrl ? (
        <Link href={`/su-kien/${event.slug}`} className="block aspect-[16/9] overflow-hidden bg-[#F8FAFC]">
          <img
            src={event.coverImageUrl}
            alt={event.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.02]"
          />
        </Link>
      ) : null}

      <div className="flex flex-1 flex-col p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium">
          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 ${badgeTone}`}>
            {event.timeBadge}
          </span>
          {event.visibility === 'internal' ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-amber-800">
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span>Nội bộ</span>
            </span>
          ) : null}
          {event.eventType ? (
            <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[#475569]">
              {event.eventType}
            </span>
          ) : null}
        </div>

        <h3 className="text-lg font-semibold leading-snug text-[#1E293B]">
          <Link
            href={`/su-kien/${event.slug}`}
            className="transition-colors hover:text-[var(--brand-primary)]"
          >
            {event.title}
          </Link>
        </h3>

        {event.summary ? (
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#475569]">
            {event.summary}
          </p>
        ) : null}

        <div className="mt-4 space-y-1.5 text-xs text-[#475569]">
          {formattedStart ? (
            <p className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>{formattedStart}</span>
            </p>
          ) : null}
          <p className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>
              {EVENT_FORMAT_LABELS[event.format]}
              {event.location ? ` · ${event.location}` : ''}
            </span>
          </p>
        </div>

        {event.tags.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {event.tags.slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-[#F8FAFC] px-2 py-0.5 text-xs text-[#475569]"
              >
                #{tag}
              </span>
            ))}
          </div>
        ) : null}

        <div className="mt-auto pt-4">
          <Link
            href={`/su-kien/${event.slug}`}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--brand-primary)] transition-colors hover:text-[var(--brand-primary-hover)]"
          >
            <span>Xem chi tiết</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </BentoCard>
  );
}
