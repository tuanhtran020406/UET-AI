import { toDatetimeLocalValue } from '@/components/cms/cms-utils';
import type {
  EventFormat,
  EventLifecycleStatus,
  EventRecord,
  EventResourceType,
  EventSpeaker,
  EventTimelineItem,
  EventVisibility,
} from '@/modules/events/types';

export type EditableResource = {
  id?: string;
  title: string;
  resourceType: EventResourceType;
  url: string;
  visibility: EventVisibility;
  sortOrder: number;
};

export type EventDraft = {
  id?: string;
  title: string;
  slug: string;
  summary: string;
  contentMd: string;
  coverImageUrl: string | null;
  visibility: EventVisibility;
  lifecycleStatus: EventLifecycleStatus;
  eventType: string;
  tagsText: string;
  startAt: string;
  endAt: string;
  format: EventFormat;
  location: string;
  registrationUrl: string;
  registrationClicks: number;
  speakers: EventSpeaker[];
  timeline: EventTimelineItem[];
  recapMd: string;
  recapGallery: string[];
  isFeatured: boolean;
  resources: EditableResource[];
};

export const VISIBILITY_LABELS: Record<EventVisibility, string> = {
  public: 'Công khai',
  internal: 'Nội bộ',
};

export const LIFECYCLE_LABELS: Record<EventLifecycleStatus, string> = {
  draft: 'Nháp',
  open: 'Đang mở',
  ended: 'Đã kết thúc',
};

export function createEmptyEventDraft(): EventDraft {
  return {
    title: '',
    slug: '',
    summary: '',
    contentMd: '',
    coverImageUrl: null,
    visibility: 'public',
    lifecycleStatus: 'draft',
    eventType: 'workshop',
    tagsText: '',
    startAt: '',
    endAt: '',
    format: 'offline',
    location: '',
    registrationUrl: '',
    registrationClicks: 0,
    speakers: [],
    timeline: [],
    recapMd: '',
    recapGallery: [],
    isFeatured: false,
    resources: [],
  };
}

export function eventRecordToDraft(event: EventRecord): EventDraft {
  return {
    id: event.id,
    title: event.title,
    slug: event.slug,
    summary: event.summary,
    contentMd: event.contentMd,
    coverImageUrl: event.coverImageUrl,
    visibility: event.visibility,
    lifecycleStatus: event.lifecycleStatus,
    eventType: event.eventType,
    tagsText: event.tags.join(', '),
    startAt: toDatetimeLocalValue(event.startAt),
    endAt: toDatetimeLocalValue(event.endAt),
    format: event.format,
    location: event.location ?? '',
    registrationUrl: event.registrationUrl ?? '',
    registrationClicks: event.registrationClicks,
    speakers: event.speakers.map((s) => ({
      name: s.name,
      role: s.role ?? '',
      organization: s.organization ?? '',
      bio: s.bio ?? '',
      avatarUrl: s.avatarUrl ?? null,
    })),
    timeline: event.timeline.map((t) => ({
      time: t.time,
      title: t.title,
      description: t.description ?? '',
    })),
    recapMd: event.recapMd ?? '',
    recapGallery: [...event.recapGallery],
    isFeatured: event.isFeatured,
    resources: (event.resources ?? []).map((r, idx) => ({
      id: r.id,
      title: r.title,
      resourceType: r.resourceType,
      url: r.url,
      visibility: r.visibility,
      sortOrder: r.sortOrder ?? idx,
    })),
  };
}
