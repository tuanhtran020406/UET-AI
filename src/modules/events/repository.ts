import {
  cachedPublicRead,
  cachedServerRead,
  invalidateInternalCache,
  invalidatePublicCache,
} from '@/lib/cache/public-cache';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { InternalViewer } from '@/modules/auth/guards';
import { ALUMNI_DISABLED_CTA_MESSAGE, type CoreMemberSession } from '@/modules/auth/types';
import { buildGoogleCalendarUrl } from '@/modules/events/calendar';
import {
  eventUpsertSchema,
  validateRegistrationUrl,
  type EventPatchInput,
  type EventUpsertInput,
} from '@/modules/events/schemas';
import {
  computeEventTimeBadge,
  type EventDetailDto,
  type EventFormat,
  type EventLifecycleStatus,
  type EventRecord,
  type EventResource,
  type EventResourceType,
  type EventSpeaker,
  type EventSummaryDto,
  type EventTimelineItem,
  type EventVisibility,
} from '@/modules/events/types';
import {
  INTERNAL_MEDIA_PREFIX,
  PUBLIC_MEDIA_PREFIX,
  migrateMediaVisibility,
  parseStorageMediaRef,
  resolveMediaUrl,
  resolveMediaUrls,
  type StorageAdminLike,
} from '@/modules/media/storage';

export class EventNotFoundError extends Error {
  readonly status = 404 as const;

  constructor(message = 'Không tìm thấy sự kiện') {
    super(message);
    this.name = 'EventNotFoundError';
  }
}

export class EventConflictError extends Error {
  readonly status = 409 as const;

  constructor(message = 'Slug sự kiện đã tồn tại') {
    super(message);
    this.name = 'EventConflictError';
  }
}

export class EventValidationError extends Error {
  readonly status = 400 as const;

  constructor(message = 'Dữ liệu sự kiện không hợp lệ') {
    super(message);
    this.name = 'EventValidationError';
  }
}

export type EventResourceCreateInput = {
  id?: string;
  title: string;
  resourceType: EventResourceType;
  url: string;
  visibility: EventVisibility;
  sortOrder?: number;
};

export type EventCreatePersistenceData = {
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
  speakers: EventSpeaker[];
  timeline: EventTimelineItem[];
  recapMd: string | null;
  recapGallery: string[];
  isFeatured: boolean;
  createdByMemberId: string | null;
  updatedByLabel: string | null;
  resources?: EventResourceCreateInput[];
};

export type EventUpdatePersistenceData = Partial<
  Omit<EventCreatePersistenceData, 'createdByMemberId'>
>;

export interface EventRepo {
  listAll(): Promise<EventRecord[]>;
  findById(id: string): Promise<EventRecord | null>;
  findBySlug(slug: string): Promise<EventRecord | null>;
  create(data: EventCreatePersistenceData): Promise<EventRecord>;
  update(id: string, data: EventUpdatePersistenceData): Promise<EventRecord | null>;
  deleteById(id: string): Promise<boolean>;
  incrementRegistrationClicks(id: string): Promise<void>;
}

export type EventServiceDeps = {
  repo?: EventRepo;
  storageClient?: StorageAdminLike;
};

export type ListEventsFilter = {
  visibility?: EventVisibility;
  lifecycleStatus?: Exclude<EventLifecycleStatus, 'draft'>;
  eventType?: string;
  tag?: string;
  search?: string;
  featuredOnly?: boolean;
};

export type RegistrationRedirectResolution =
  | { action: 'redirect'; targetUrl: string }
  | { action: 'login'; targetUrl: string }
  | { action: 'forbidden'; message: string }
  | { action: 'not_found' }
  | { action: 'closed'; message: string };

type DbEventRow = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  content_md: string;
  cover_image_url: string | null;
  visibility: EventVisibility;
  lifecycle_status: EventLifecycleStatus;
  event_type: string;
  tags: string[] | null;
  start_at: string | null;
  end_at: string | null;
  format: EventFormat;
  location: string | null;
  registration_url: string | null;
  registration_clicks: number;
  speakers_json: unknown;
  timeline_json: unknown;
  recap_md: string | null;
  recap_gallery_json: unknown;
  is_featured: boolean;
  created_by_member_id: string | null;
  updated_by_label: string | null;
  created_at: string;
  updated_at: string;
};

type DbEventResourceRow = {
  id: string;
  event_id: string;
  title: string;
  resource_type: EventResourceType;
  url: string;
  visibility: EventVisibility;
  sort_order: number;
};

const EVENT_SELECT_COLUMNS = [
  'id',
  'slug',
  'title',
  'summary',
  'content_md',
  'cover_image_url',
  'visibility',
  'lifecycle_status',
  'event_type',
  'tags',
  'start_at',
  'end_at',
  'format',
  'location',
  'registration_url',
  'registration_clicks',
  'speakers_json',
  'timeline_json',
  'recap_md',
  'recap_gallery_json',
  'is_featured',
  'created_by_member_id',
  'updated_by_label',
  'created_at',
  'updated_at',
].join(', ');

function asStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter((item): item is string => typeof item === 'string');
}

function asObjectArray<T>(raw: unknown): T[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter((item): item is T => item !== null && typeof item === 'object');
}

function mapDbResourceRow(row: DbEventResourceRow): EventResource {
  return {
    id: row.id,
    eventId: row.event_id,
    title: row.title,
    resourceType: row.resource_type,
    url: row.url,
    visibility: row.visibility,
    sortOrder: row.sort_order,
  };
}

type DbEventRowWithResources = DbEventRow & {
  event_resources?: DbEventResourceRow[] | null;
};

const EVENT_WITH_RESOURCES_SELECT = `${EVENT_SELECT_COLUMNS}, event_resources (id, event_id, title, resource_type, url, visibility, sort_order)`;

function mapEmbeddedResources(rows: DbEventResourceRow[] | null | undefined): EventResource[] {
  if (!Array.isArray(rows) || rows.length === 0) {
    return [];
  }
  return rows.map(mapDbResourceRow).sort((a, b) => a.sortOrder - b.sortOrder);
}

function mapDbEventRow(row: DbEventRow, resources: EventResource[] = []): EventRecord {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    contentMd: row.content_md,
    coverImageUrl: row.cover_image_url,
    visibility: row.visibility,
    lifecycleStatus: row.lifecycle_status,
    eventType: row.event_type,
    tags: Array.isArray(row.tags) ? row.tags : [],
    startAt: row.start_at,
    endAt: row.end_at,
    format: row.format,
    location: row.location,
    registrationUrl: row.registration_url,
    registrationClicks: row.registration_clicks ?? 0,
    speakers: asObjectArray<EventSpeaker>(row.speakers_json),
    timeline: asObjectArray<EventTimelineItem>(row.timeline_json),
    recapMd: row.recap_md,
    recapGallery: asStringArray(row.recap_gallery_json),
    isFeatured: Boolean(row.is_featured),
    createdByMemberId: row.created_by_member_id,
    updatedByLabel: row.updated_by_label,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    resources,
  };
}

function isRepoInstance(value: unknown): value is EventRepo {
  return (
    value !== null &&
    typeof value === 'object' &&
    'findBySlug' in value &&
    typeof (value as EventRepo).findBySlug === 'function'
  );
}

function resolveDeps(repoOrDeps?: EventRepo | EventServiceDeps): {
  repo: EventRepo;
  storageClient?: StorageAdminLike;
} {
  if (!repoOrDeps) {
    return { repo: createSupabaseEventRepo() };
  }
  if (isRepoInstance(repoOrDeps)) {
    return { repo: repoOrDeps };
  }
  return {
    repo: repoOrDeps.repo ?? createSupabaseEventRepo(),
    storageClient: repoOrDeps.storageClient,
  };
}

function canViewerAccessInternal(viewer: CoreMemberSession | null | undefined): boolean {
  return Boolean(viewer && (viewer.status === 'active' || viewer.status === 'alumni'));
}

function isDuplicateSlugError(error: { code?: string; message?: string } | null): boolean {
  if (!error) {
    return false;
  }
  return error.code === '23505' || (error.message ?? '').toLowerCase().includes('duplicate');
}

/**
 * Creates a Supabase service-role repository for events and attached resources.
 */
export function createSupabaseEventRepo(): EventRepo {
  const supabase = createSupabaseAdminClient();

  async function fetchResourcesForEvent(eventId: string): Promise<EventResource[]> {
    const { data, error } = await supabase
      .from('event_resources')
      .select('id, event_id, title, resource_type, url, visibility, sort_order')
      .eq('event_id', eventId)
      .order('sort_order', { ascending: true });

    if (error) {
      throw new Error(`Không thể tải tài nguyên sự kiện: ${error.message}`);
    }

    return (data as DbEventResourceRow[] | null)?.map(mapDbResourceRow) ?? [];
  }

  async function replaceResources(
    eventId: string,
    resources: EventResourceCreateInput[],
  ): Promise<EventResource[]> {
    const previousResources = await fetchResourcesForEvent(eventId);

    const { error: deleteError } = await supabase
      .from('event_resources')
      .delete()
      .eq('event_id', eventId);

    if (deleteError) {
      throw new Error(`Không thể cập nhật tài nguyên sự kiện: ${deleteError.message}`);
    }

    if (resources.length === 0) {
      return [];
    }

    const rowsToInsert = resources.map((res, index) => ({
      event_id: eventId,
      title: res.title,
      resource_type: res.resourceType,
      url: res.url,
      visibility: res.visibility,
      sort_order: res.sortOrder ?? index,
    }));

    const { data, error: insertError } = await supabase
      .from('event_resources')
      .insert(rowsToInsert)
      .select('id, event_id, title, resource_type, url, visibility, sort_order')
      .order('sort_order', { ascending: true });

    if (insertError) {
      if (previousResources.length > 0) {
        const restoreRows = previousResources.map((res) => ({
          id: res.id,
          event_id: eventId,
          title: res.title,
          resource_type: res.resourceType,
          url: res.url,
          visibility: res.visibility,
          sort_order: res.sortOrder,
        }));
        try {
          await supabase.from('event_resources').insert(restoreRows);
        } catch {
          // Best-effort restore of previous resources when replacement insert fails
        }
      }
      throw new Error(`Không thể lưu tài nguyên sự kiện: ${insertError.message}`);
    }

    return (data as DbEventResourceRow[] | null)?.map(mapDbResourceRow) ?? [];
  }

  return {
    async listAll(): Promise<EventRecord[]> {
      const { data, error } = await supabase
        .from('events')
        .select(EVENT_SELECT_COLUMNS)
        .order('start_at', { ascending: false, nullsFirst: false });

      if (error) {
        throw new Error(`Không thể tải danh sách sự kiện: ${error.message}`);
      }

      const rows = (data as unknown as DbEventRow[] | null) ?? [];
      return rows.map((row) => mapDbEventRow(row, []));
    },

    async findById(id: string): Promise<EventRecord | null> {
      const { data, error } = await supabase
        .from('events')
        .select(EVENT_WITH_RESOURCES_SELECT)
        .eq('id', id)
        .maybeSingle<DbEventRowWithResources>();

      if (error) {
        if (error.code === '22P02') {
          return null;
        }
        throw new Error(`Không thể tải chi tiết sự kiện: ${error.message}`);
      }
      if (!data) {
        return null;
      }

      return mapDbEventRow(data, mapEmbeddedResources(data.event_resources));
    },

    async findBySlug(slug: string): Promise<EventRecord | null> {
      const { data, error } = await supabase
        .from('events')
        .select(EVENT_WITH_RESOURCES_SELECT)
        .eq('slug', slug)
        .maybeSingle<DbEventRowWithResources>();

      if (error) {
        throw new Error(`Không thể tải sự kiện theo slug: ${error.message}`);
      }
      if (!data) {
        return null;
      }

      return mapDbEventRow(data, mapEmbeddedResources(data.event_resources));
    },

    async create(input: EventCreatePersistenceData): Promise<EventRecord> {
      const { data, error } = await supabase
        .from('events')
        .insert({
          slug: input.slug,
          title: input.title,
          summary: input.summary,
          content_md: input.contentMd,
          cover_image_url: input.coverImageUrl,
          visibility: input.visibility,
          lifecycle_status: input.lifecycleStatus,
          event_type: input.eventType,
          tags: input.tags,
          start_at: input.startAt,
          end_at: input.endAt,
          format: input.format,
          location: input.location,
          registration_url: input.registrationUrl,
          speakers_json: input.speakers,
          timeline_json: input.timeline,
          recap_md: input.recapMd,
          recap_gallery_json: input.recapGallery,
          is_featured: input.isFeatured,
          created_by_member_id: input.createdByMemberId,
          updated_by_label: input.updatedByLabel,
        })
        .select(EVENT_SELECT_COLUMNS)
        .single<DbEventRow>();

      if (error) {
        if (isDuplicateSlugError(error)) {
          throw new EventConflictError();
        }
        throw new Error(`Không thể tạo sự kiện mới: ${error.message}`);
      }

      const resources = input.resources
        ? await replaceResources(data.id, input.resources)
        : [];
      return mapDbEventRow(data, resources);
    },

    async update(id: string, input: EventUpdatePersistenceData): Promise<EventRecord | null> {
      const patchPayload: Record<string, unknown> = {};
      if (input.slug !== undefined) patchPayload.slug = input.slug;
      if (input.title !== undefined) patchPayload.title = input.title;
      if (input.summary !== undefined) patchPayload.summary = input.summary;
      if (input.contentMd !== undefined) patchPayload.content_md = input.contentMd;
      if (input.coverImageUrl !== undefined) patchPayload.cover_image_url = input.coverImageUrl;
      if (input.visibility !== undefined) patchPayload.visibility = input.visibility;
      if (input.lifecycleStatus !== undefined) patchPayload.lifecycle_status = input.lifecycleStatus;
      if (input.eventType !== undefined) patchPayload.event_type = input.eventType;
      if (input.tags !== undefined) patchPayload.tags = input.tags;
      if (input.startAt !== undefined) patchPayload.start_at = input.startAt;
      if (input.endAt !== undefined) patchPayload.end_at = input.endAt;
      if (input.format !== undefined) patchPayload.format = input.format;
      if (input.location !== undefined) patchPayload.location = input.location;
      if (input.registrationUrl !== undefined) patchPayload.registration_url = input.registrationUrl;
      if (input.speakers !== undefined) patchPayload.speakers_json = input.speakers;
      if (input.timeline !== undefined) patchPayload.timeline_json = input.timeline;
      if (input.recapMd !== undefined) patchPayload.recap_md = input.recapMd;
      if (input.recapGallery !== undefined) patchPayload.recap_gallery_json = input.recapGallery;
      if (input.isFeatured !== undefined) patchPayload.is_featured = input.isFeatured;
      if (input.updatedByLabel !== undefined) patchPayload.updated_by_label = input.updatedByLabel;

      let row: DbEventRow | null = null;

      if (Object.keys(patchPayload).length > 0) {
        const { data, error } = await supabase
          .from('events')
          .update(patchPayload)
          .eq('id', id)
          .select(EVENT_SELECT_COLUMNS)
          .maybeSingle<DbEventRow>();

        if (error) {
          if (isDuplicateSlugError(error)) {
            throw new EventConflictError();
          }
          throw new Error(`Không thể cập nhật sự kiện: ${error.message}`);
        }

        row = data;
      } else {
        const { data, error } = await supabase
          .from('events')
          .select(EVENT_SELECT_COLUMNS)
          .eq('id', id)
          .maybeSingle<DbEventRow>();

        if (error) {
          if (error.code === '22P02') {
            return null;
          }
          throw new Error(`Không thể tải sự kiện cần cập nhật: ${error.message}`);
        }

        row = data;
      }

      if (!row) {
        return null;
      }

      const resources =
        input.resources !== undefined
          ? await replaceResources(row.id, input.resources)
          : await fetchResourcesForEvent(row.id);

      return mapDbEventRow(row, resources);
    },

    async deleteById(id: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('events')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle<{ id: string }>();

      if (error) {
        if (error.code === '22P02') {
          return false;
        }
        throw new Error(`Không thể xóa sự kiện: ${error.message}`);
      }

      return Boolean(data);
    },

    async incrementRegistrationClicks(id: string): Promise<void> {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const { data: currentRow, error: readError } = await supabase
          .from('events')
          .select('registration_clicks')
          .eq('id', id)
          .maybeSingle<{ registration_clicks: number }>();

        if (readError || !currentRow) {
          return;
        }

        const currentClicks = currentRow.registration_clicks ?? 0;
        const { data: updatedRow, error: updateError } = await supabase
          .from('events')
          .update({ registration_clicks: currentClicks + 1 })
          .eq('id', id)
          .eq('registration_clicks', currentClicks)
          .select('id')
          .maybeSingle<{ id: string }>();

        if (!updateError && updatedRow) {
          return;
        }
      }
    },
  };
}

function toSummaryDto(
  event: EventRecord,
  resolvedCoverUrl: string | null,
): EventSummaryDto {
  const lifecycleStatus = event.lifecycleStatus === 'ended' ? 'ended' : 'open';
  const hasRegistrationUrl = Boolean(validateRegistrationUrl(event.registrationUrl));

  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    summary: event.summary,
    coverImageUrl: resolvedCoverUrl,
    visibility: event.visibility,
    lifecycleStatus,
    timeBadge: computeEventTimeBadge({
      lifecycleStatus,
      startAt: event.startAt,
      endAt: event.endAt,
    }),
    eventType: event.eventType,
    tags: event.tags,
    startAt: event.startAt,
    endAt: event.endAt,
    format: event.format,
    location: event.location,
    isFeatured: event.isFeatured,
    hasRegistrationUrl,
    dynamicQrPath: `/dang-ky/${encodeURIComponent(event.slug)}`,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
}

function filterEventSummaries(
  summaries: EventSummaryDto[],
  options: ListEventsFilter,
): EventSummaryDto[] {
  const normalizedSearch = options.search?.trim().toLowerCase();
  const normalizedTag = options.tag?.trim().toLowerCase();
  const normalizedType = options.eventType?.trim().toLowerCase();

  return summaries.filter((event) => {
    if (options.visibility && event.visibility !== options.visibility) {
      return false;
    }
    if (options.lifecycleStatus && event.lifecycleStatus !== options.lifecycleStatus) {
      return false;
    }
    if (options.featuredOnly && !event.isFeatured) {
      return false;
    }
    if (normalizedType && event.eventType.toLowerCase() !== normalizedType) {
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
}

/**
 * Lists published (`open` / `ended`) events visible to the current viewer,
 * hiding `draft` events from everyone and hiding `internal` events from guests/locked users.
 * Public guest reads use `public-events` cache; authenticated internal reads are
 * strictly gated on `allowInternal === true` and cached server-side under `internal-events`
 * (TTL 300s << 3600s signed URL TTL, invalidated immediately on any CMS event write).
 */
export async function listEventsForViewer(
  viewer: CoreMemberSession | null,
  options: ListEventsFilter = {},
  repoOrDeps?: EventRepo | EventServiceDeps,
): Promise<EventSummaryDto[]> {
  const allowInternal = canViewerAccessInternal(viewer);

  const loadSummaries = async (): Promise<EventSummaryDto[]> => {
    const { repo, storageClient } = resolveDeps(repoOrDeps);
    const allEvents = await repo.listAll();

    const visibleEvents = allEvents.filter((event) => {
      if (event.lifecycleStatus === 'draft') {
        return false;
      }
      if (event.visibility === 'internal' && !allowInternal) {
        return false;
      }
      return true;
    });

    const resolvedCovers = await resolveMediaUrls(
      visibleEvents.map((event) => event.coverImageUrl),
      { allowInternal },
      storageClient,
    );

    return visibleEvents.map((event, index) =>
      toSummaryDto(event, resolvedCovers[index] ?? null),
    );
  };

  if (!repoOrDeps) {
    const summaries = allowInternal
      ? await cachedServerRead(['internal', 'events-list'], 'internal-events', loadSummaries, 300)
      : await cachedPublicRead(['public', 'events-list'], 'public-events', loadSummaries, 300);

    return filterEventSummaries(summaries, options);
  }

  return filterEventSummaries(await loadSummaries(), options);
}

/**
 * Fetches an event detail DTO by slug for a viewer, enforcing visibility, lifecycle,
 * resource stripping, recap gating (`ended` only), and single-batch media URL signing.
 * Base event + signed media payload is cached server-side per `(slug, scope)` (300s,
 * invalidated on CMS event writes) while viewer-specific registration state is computed
 * live from `viewer.status`.
 */
export async function getEventBySlugForViewer(
  slug: string,
  viewer: CoreMemberSession | null,
  deps?: EventRepo | EventServiceDeps,
): Promise<EventDetailDto | null> {
  const allowInternal = canViewerAccessInternal(viewer);

  const loadBaseDetail = async (): Promise<Omit<
    EventDetailDto,
    'canRegister' | 'registrationDisabledReason'
  > | null> => {
    const { repo, storageClient } = resolveDeps(deps);
    const event = await repo.findBySlug(slug);

    if (!event || event.lifecycleStatus === 'draft') {
      return null;
    }

    if (event.visibility === 'internal' && !allowInternal) {
      return null;
    }

    const includeRecap = event.lifecycleStatus === 'ended';
    const speakerAvatars = event.speakers.map((speaker) => speaker.avatarUrl ?? null);
    const recapRawUrls = includeRecap ? event.recapGallery : [];

    // Batch-sign cover, speaker avatars, and recap gallery in a single Storage round-trip.
    const allResolvedMedia = await resolveMediaUrls(
      [event.coverImageUrl, ...speakerAvatars, ...recapRawUrls],
      { allowInternal },
      storageClient,
    );

    const resolvedCover = allResolvedMedia[0] ?? null;
    const resolvedSpeakers: EventSpeaker[] = event.speakers.map((speaker, idx) => ({
      ...speaker,
      avatarUrl: speaker.avatarUrl ? (allResolvedMedia[1 + idx] ?? null) : null,
    }));
    const resolvedGallery = includeRecap
      ? allResolvedMedia
          .slice(1 + speakerAvatars.length)
          .filter((url): url is string => Boolean(url))
      : [];

    const visibleResources = (event.resources ?? [])
      .filter((resource) => allowInternal || resource.visibility === 'public')
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const summary = toSummaryDto(event, resolvedCover);

    let googleCalendarUrl: string | null = null;
    if (event.startAt) {
      try {
        googleCalendarUrl = buildGoogleCalendarUrl({
          title: event.title,
          startAt: event.startAt,
          endAt: event.endAt,
          location: event.location,
          summary: event.summary,
        });
      } catch {
        googleCalendarUrl = null;
      }
    }

    const base: Omit<EventDetailDto, 'canRegister' | 'registrationDisabledReason'> = {
      ...summary,
      contentMd: event.contentMd,
      speakers: resolvedSpeakers,
      timeline: event.timeline,
      resources: visibleResources,
      googleCalendarUrl,
    };

    if (includeRecap) {
      base.recapMd = event.recapMd;
      base.recapGallery = resolvedGallery;
    }

    return base;
  };

  const baseDetail = !deps
    ? allowInternal
      ? await cachedServerRead(
          ['internal', 'event-detail', slug],
          'internal-events',
          loadBaseDetail,
          300,
        )
      : await cachedPublicRead(
          ['public', 'event-detail', slug],
          'public-events',
          loadBaseDetail,
          300,
        )
    : await loadBaseDetail();

  if (!baseDetail) {
    return null;
  }

  let canRegister = false;
  let registrationDisabledReason: string | null = null;

  if (baseDetail.lifecycleStatus === 'ended') {
    registrationDisabledReason = 'Sự kiện đã kết thúc';
  } else if (!baseDetail.hasRegistrationUrl) {
    registrationDisabledReason = 'Sự kiện chưa mở đăng ký';
  } else if (baseDetail.visibility === 'internal') {
    if (viewer?.status === 'active') {
      canRegister = true;
    } else if (viewer?.status === 'alumni') {
      registrationDisabledReason = ALUMNI_DISABLED_CTA_MESSAGE;
    }
  } else {
    canRegister = true;
  }

  return {
    ...baseDetail,
    canRegister,
    registrationDisabledReason,
  };
}

/**
 * Resolves a Dynamic QR `/dang-ky/[slug]` redirect with strict visibility, status, and URL checks.
 * Increments `registrationClicks` ONLY when a redirect is actually granted.
 */
export async function resolveRegistrationRedirect(
  slug: string,
  viewer: CoreMemberSession | null,
  deps?: EventRepo | EventServiceDeps,
): Promise<RegistrationRedirectResolution> {
  const { repo } = resolveDeps(deps);
  const event = await repo.findBySlug(slug);

  if (!event || event.lifecycleStatus === 'draft') {
    return { action: 'not_found' };
  }

  if (event.visibility === 'internal') {
    if (event.lifecycleStatus === 'ended') {
      if (!canViewerAccessInternal(viewer)) {
        return { action: 'not_found' };
      }
      return { action: 'closed', message: 'Sự kiện đã kết thúc' };
    }

    if (!viewer) {
      const nextPath = `/dang-ky/${encodeURIComponent(slug)}`;
      return {
        action: 'login',
        targetUrl: `/dang-nhap?next=${encodeURIComponent(nextPath)}`,
      };
    }

    if (viewer.status === 'locked') {
      return { action: 'forbidden', message: 'Tài khoản thành viên đã bị khóa' };
    }

    if (viewer.status !== 'active') {
      return { action: 'forbidden', message: ALUMNI_DISABLED_CTA_MESSAGE };
    }
  } else if (event.lifecycleStatus === 'ended') {
    return { action: 'closed', message: 'Sự kiện đã kết thúc' };
  }

  const safeTargetUrl = validateRegistrationUrl(event.registrationUrl);
  if (!safeTargetUrl) {
    return { action: 'closed', message: 'Sự kiện chưa có liên kết đăng ký hợp lệ' };
  }

  await repo.incrementRegistrationClicks(event.id);
  return { action: 'redirect', targetUrl: safeTargetUrl };
}

function formatActorLabel(actor: InternalViewer): string {
  if (actor.kind === 'admin') {
    return `Admin (${actor.admin.username})`;
  }
  return actor.member.fullName.trim() || actor.member.email;
}

function hasOppositeBucketMediaRef(
  values: Array<string | null | undefined>,
  targetVisibility: EventVisibility,
): boolean {
  const wrongBucket = targetVisibility === 'internal' ? 'public-media' : 'internal-media';
  return values.some((val) => {
    if (!val) {
      return false;
    }
    const ref = parseStorageMediaRef(val);
    return ref?.bucket === wrongBucket;
  });
}

function mapMediaRef(value: string | null, mapping: Record<string, string>): string | null {
  if (!value) {
    return null;
  }
  return mapping[value.trim()] ?? value;
}

/**
 * Lists all events (including drafts) for CMS management.
 */
export async function listEventsForCms(deps?: EventRepo | EventServiceDeps): Promise<EventRecord[]> {
  const { repo } = resolveDeps(deps);
  return repo.listAll();
}

/**
 * Fetches a single event with resources by ID for CMS management.
 */
export async function getEventForCms(
  id: string,
  deps?: EventRepo | EventServiceDeps,
): Promise<EventRecord | null> {
  const { repo } = resolveDeps(deps);
  return repo.findById(id);
}

/**
 * Creates or updates an event and automatically migrates `coverImageUrl` and `recapGallery`
 * between `public-media` and `internal-media` when visibility changes.
 */
export async function upsertEvent(
  input: (EventUpsertInput & { id?: string }) | (EventPatchInput & { id: string }),
  actor: InternalViewer,
  deps?: EventServiceDeps,
): Promise<EventRecord> {
  const { repo, storageClient } = resolveDeps(deps);
  const updatedByLabel = formatActorLabel(actor);

  if (input.id) {
    const existing = await repo.findById(input.id);
    if (!existing) {
      throw new EventNotFoundError();
    }

    const mergedStartAt = input.startAt !== undefined ? input.startAt : existing.startAt;
    const mergedEndAt = input.endAt !== undefined ? input.endAt : existing.endAt;
    if (
      mergedStartAt &&
      mergedEndAt &&
      new Date(mergedEndAt).getTime() < new Date(mergedStartAt).getTime()
    ) {
      throw new EventValidationError('Thời gian kết thúc phải sau thời gian bắt đầu');
    }

    if (input.slug !== undefined && input.slug !== existing.slug) {
      const conflict = await repo.findBySlug(input.slug);
      if (conflict && conflict.id !== existing.id) {
        throw new EventConflictError();
      }
    }

    const nextVisibility: EventVisibility = input.visibility ?? existing.visibility;
    let nextCoverImageUrl =
      input.coverImageUrl !== undefined ? input.coverImageUrl : existing.coverImageUrl;
    let nextRecapGallery =
      input.recapGallery !== undefined ? input.recapGallery : existing.recapGallery;
    let nextSpeakers =
      input.speakers !== undefined ? input.speakers : existing.speakers;

    const speakerAvatarRefs = nextSpeakers
      .map((speaker) => speaker.avatarUrl)
      .filter((url): url is string => Boolean(url));

    const mediaRefs = [
      ...(nextCoverImageUrl ? [nextCoverImageUrl] : []),
      ...nextRecapGallery,
      ...speakerAvatarRefs,
    ];

    const visibilityToggled = existing.visibility !== nextVisibility;
    const hasMismatchedRefs = hasOppositeBucketMediaRef(mediaRefs, nextVisibility);
    let migrationRollback: {
      refs: string[];
      from: EventVisibility;
      to: EventVisibility;
    } | null = null;

    if (mediaRefs.length > 0 && (visibilityToggled || hasMismatchedRefs)) {
      const sourceVisibility: EventVisibility = visibilityToggled
        ? existing.visibility
        : nextVisibility === 'internal'
          ? 'public'
          : 'internal';

      const mapping = await migrateMediaVisibility(
        mediaRefs,
        sourceVisibility,
        nextVisibility,
        storageClient,
      );

      const migratedTargetRefs = Object.entries(mapping)
        .filter(([fromRef, toRef]) => fromRef !== toRef)
        .map(([, toRef]) => toRef);
      if (migratedTargetRefs.length > 0) {
        migrationRollback = {
          refs: migratedTargetRefs,
          from: nextVisibility,
          to: sourceVisibility,
        };
      }

      nextCoverImageUrl = mapMediaRef(nextCoverImageUrl, mapping);
      nextRecapGallery = nextRecapGallery.map((item) => mapping[item.trim()] ?? item);
      nextSpeakers = nextSpeakers.map((speaker) => ({
        ...speaker,
        avatarUrl: mapMediaRef(speaker.avatarUrl ?? null, mapping),
      }));
    }

    const updatePayload: EventUpdatePersistenceData = {
      ...input,
      updatedByLabel,
    };

    if (input.coverImageUrl !== undefined || visibilityToggled || hasMismatchedRefs) {
      updatePayload.coverImageUrl = nextCoverImageUrl;
    }
    if (input.recapGallery !== undefined || visibilityToggled || hasMismatchedRefs) {
      updatePayload.recapGallery = nextRecapGallery;
    }
    if (input.speakers !== undefined || visibilityToggled || hasMismatchedRefs) {
      updatePayload.speakers = nextSpeakers;
    }

    try {
      const updated = await repo.update(existing.id, updatePayload);
      if (!updated) {
        throw new EventNotFoundError();
      }
      invalidatePublicCache('public-events');
  invalidateInternalCache('internal-events');
      return updated;
    } catch (error) {
      if (migrationRollback) {
        try {
          await migrateMediaVisibility(
            migrationRollback.refs,
            migrationRollback.from,
            migrationRollback.to,
            storageClient,
          );
        } catch {
          // Best-effort rollback of migrated media when DB update fails
        }
      }
      if (error instanceof EventConflictError) {
        throw error;
      }
      if (error instanceof Error && error.message.startsWith('DUPLICATE_SLUG:')) {
        throw new EventConflictError();
      }
      throw error;
    }
  }

  const parsed = eventUpsertSchema.parse(input);
  const existingBySlug = await repo.findBySlug(parsed.slug);
  if (existingBySlug) {
    throw new EventConflictError();
  }

  let coverImageUrl = parsed.coverImageUrl ?? null;
  let recapGallery = parsed.recapGallery;
  let speakers = parsed.speakers;
  const speakerAvatarRefs = speakers
    .map((speaker) => speaker.avatarUrl)
    .filter((url): url is string => Boolean(url));
  const mediaRefs = [
    ...(coverImageUrl ? [coverImageUrl] : []),
    ...recapGallery,
    ...speakerAvatarRefs,
  ];
  let createMigrationRollback: {
    refs: string[];
    from: EventVisibility;
    to: EventVisibility;
  } | null = null;

  if (mediaRefs.length > 0 && hasOppositeBucketMediaRef(mediaRefs, parsed.visibility)) {
    const fromVisibility: EventVisibility =
      parsed.visibility === 'internal' ? 'public' : 'internal';
    const mapping = await migrateMediaVisibility(
      mediaRefs,
      fromVisibility,
      parsed.visibility,
      storageClient,
    );
    const migratedTargetRefs = Object.entries(mapping)
      .filter(([fromRef, toRef]) => fromRef !== toRef)
      .map(([, toRef]) => toRef);
    if (migratedTargetRefs.length > 0) {
      createMigrationRollback = {
        refs: migratedTargetRefs,
        from: parsed.visibility,
        to: fromVisibility,
      };
    }
    coverImageUrl = mapMediaRef(coverImageUrl, mapping);
    recapGallery = recapGallery.map((item) => mapping[item.trim()] ?? item);
    speakers = speakers.map((speaker) => ({
      ...speaker,
      avatarUrl: mapMediaRef(speaker.avatarUrl ?? null, mapping),
    }));
  }

  const createPayload: EventCreatePersistenceData = {
    slug: parsed.slug,
    title: parsed.title,
    summary: parsed.summary,
    contentMd: parsed.contentMd,
    coverImageUrl,
    visibility: parsed.visibility,
    lifecycleStatus: parsed.lifecycleStatus,
    eventType: parsed.eventType,
    tags: parsed.tags,
    startAt: parsed.startAt ?? null,
    endAt: parsed.endAt ?? null,
    format: parsed.format,
    location: parsed.location ?? null,
    registrationUrl: parsed.registrationUrl ?? null,
    speakers,
    timeline: parsed.timeline,
    recapMd: parsed.recapMd ?? null,
    recapGallery,
    isFeatured: parsed.isFeatured,
    createdByMemberId: actor.kind === 'member' ? actor.member.userId : null,
    updatedByLabel,
    resources: parsed.resources,
  };

  try {
    const created = await repo.create(createPayload);
    invalidatePublicCache('public-events');
  invalidateInternalCache('internal-events');
    return created;
  } catch (error) {
    if (createMigrationRollback) {
      try {
        await migrateMediaVisibility(
          createMigrationRollback.refs,
          createMigrationRollback.from,
          createMigrationRollback.to,
          storageClient,
        );
      } catch {
        // Best-effort rollback of migrated media when DB create fails
      }
    }
    if (error instanceof EventConflictError) {
      throw error;
    }
    if (error instanceof Error && error.message.startsWith('DUPLICATE_SLUG:')) {
      throw new EventConflictError();
    }
    throw error;
  }
}

/**
 * Deletes an event by ID. Returns `false` if no matching event exists.
 */
export async function deleteEvent(
  id: string,
  deps?: EventRepo | EventServiceDeps,
): Promise<boolean> {
  const { repo } = resolveDeps(deps);
  const deleted = await repo.deleteById(id);
  if (deleted) {
    invalidatePublicCache('public-events');
  invalidateInternalCache('internal-events');
  }
  return deleted;
}

export { INTERNAL_MEDIA_PREFIX, PUBLIC_MEDIA_PREFIX };
