export type EventVisibility = 'public' | 'internal';
export type EventLifecycleStatus = 'draft' | 'open' | 'ended';
export type EventFormat = 'online' | 'offline' | 'hybrid';
export type EventResourceType =
  | 'slides'
  | 'photos'
  | 'video'
  | 'document'
  | 'dataset'
  | 'other';

export type EventTimeBadge = 'Sắp diễn ra' | 'Đang diễn ra' | 'Đã kết thúc';

export type EventSpeaker = {
  name: string;
  role?: string | null;
  organization?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
};

export type EventTimelineItem = {
  time: string;
  title: string;
  description?: string | null;
};

export type EventResource = {
  id: string;
  eventId: string;
  title: string;
  resourceType: EventResourceType;
  url: string;
  visibility: EventVisibility;
  sortOrder: number;
};

export type EventRecord = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  contentMd: string;
  coverImageUrl: string | null;
  visibility: EventVisibility;
  lifecycleStatus: EventLifecycleStatus;
  eventType: string;
  tags: string[];
  startAt: string | null;
  endAt: string | null;
  format: EventFormat;
  location: string | null;
  registrationUrl: string | null;
  registrationClicks: number;
  speakers: EventSpeaker[];
  timeline: EventTimelineItem[];
  recapMd: string | null;
  recapGallery: string[];
  isFeatured: boolean;
  createdByMemberId: string | null;
  updatedByLabel: string | null;
  createdAt: string;
  updatedAt: string;
  resources?: EventResource[];
};

export type EventSummaryDto = {
  id: string;
  slug: string;
  href?: string;
  title: string;
  summary: string;
  coverImageUrl: string | null;
  visibility: EventVisibility;
  lifecycleStatus: Exclude<EventLifecycleStatus, 'draft'>;
  timeBadge: EventTimeBadge;
  eventType: string;
  tags: string[];
  startAt: string | null;
  endAt: string | null;
  format: EventFormat;
  location: string | null;
  isFeatured: boolean;
  hasRegistrationUrl: boolean;
  dynamicQrPath: string;
  createdAt: string;
  updatedAt: string;
};

export type EventDetailDto = EventSummaryDto & {
  contentMd: string;
  speakers: EventSpeaker[];
  timeline: EventTimelineItem[];
  resources: EventResource[];
  googleCalendarUrl: string | null;
  canRegister: boolean;
  registrationDisabledReason: string | null;
  recapMd?: string | null;
  recapGallery?: string[];
};

function parseValidDate(value: string | null | undefined): Date | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Computes the Vietnamese time badge for an event based on its lifecycle status and schedule.
 */
export function computeEventTimeBadge(
  event: {
    lifecycleStatus: EventLifecycleStatus;
    startAt: string | null;
    endAt: string | null;
  },
  now: Date = new Date(),
): EventTimeBadge {
  if (event.lifecycleStatus === 'ended') {
    return 'Đã kết thúc';
  }

  const nowMs = now.getTime();
  const startDate = parseValidDate(event.startAt);
  const endDate = parseValidDate(event.endAt);

  if (endDate && nowMs > endDate.getTime()) {
    return 'Đã kết thúc';
  }

  if (startDate) {
    if (nowMs < startDate.getTime()) {
      return 'Sắp diễn ra';
    }
    return 'Đang diễn ra';
  }

  return 'Sắp diễn ra';
}
