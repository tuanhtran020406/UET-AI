const DEFAULT_EVENT_DURATION_MS = 2 * 60 * 60 * 1000;

function formatGoogleCalendarUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Generates an "Add to Google Calendar" URL using the Google Calendar template endpoint.
 */
export function buildGoogleCalendarUrl(event: {
  title: string;
  startAt: string;
  endAt?: string | null;
  location?: string | null;
  summary?: string | null;
}): string {
  const startDate = new Date(event.startAt);
  if (Number.isNaN(startDate.getTime())) {
    throw new Error('Thời gian bắt đầu không hợp lệ để tạo lịch Google Calendar');
  }

  let endDate = event.endAt ? new Date(event.endAt) : null;
  if (!endDate || Number.isNaN(endDate.getTime()) || endDate.getTime() <= startDate.getTime()) {
    endDate = new Date(startDate.getTime() + DEFAULT_EVENT_DURATION_MS);
  }

  const url = new URL('https://calendar.google.com/calendar/render');
  url.searchParams.set('action', 'TEMPLATE');
  url.searchParams.set('text', event.title);
  url.searchParams.set(
    'dates',
    `${formatGoogleCalendarUtc(startDate)}/${formatGoogleCalendarUtc(endDate)}`,
  );

  if (event.summary?.trim()) {
    url.searchParams.set('details', event.summary.trim());
  }

  if (event.location?.trim()) {
    url.searchParams.set('location', event.location.trim());
  }

  return url.toString();
}
