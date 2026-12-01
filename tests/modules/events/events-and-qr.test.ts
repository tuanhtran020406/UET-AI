import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthError } from '@/modules/auth/guards';
import { ALUMNI_DISABLED_CTA_MESSAGE, type CoreMemberSession } from '@/modules/auth/types';
import {
  INTERNAL_MEDIA_PREFIX,
  PUBLIC_MEDIA_PREFIX,
  type StorageAdminLike,
  type StorageBucket,
} from '@/modules/media/storage';

const {
  getCoreMemberSessionMock,
  requireEditorOrAdminMock,
  getServerEnvMock,
  createSupabaseAdminClientMock,
} = vi.hoisted(() => ({
  getCoreMemberSessionMock: vi.fn(),
  requireEditorOrAdminMock: vi.fn(),
  getServerEnvMock: vi.fn(),
  createSupabaseAdminClientMock: vi.fn(),
}));

vi.mock('@/modules/auth/member-session', () => ({
  getCoreMemberSession: getCoreMemberSessionMock,
}));

vi.mock('@/modules/auth/guards', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/modules/auth/guards')>();
  return {
    ...actual,
    requireEditorOrAdmin: requireEditorOrAdminMock,
  };
});

vi.mock('@/lib/env', () => ({
  getServerEnv: getServerEnvMock,
}));

vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: createSupabaseAdminClientMock,
}));

import { buildGoogleCalendarUrl } from '@/modules/events/calendar';
import { buildDynamicQrUrl, generateQrPngBuffer, generateQrSvg } from '@/modules/events/qr';
import {
  EventConflictError,
  EventValidationError,
  createSupabaseEventRepo,
  deleteEvent,
  getEventBySlugForViewer,
  getEventForCms,
  listEventsForCms,
  listEventsForViewer,
  resolveRegistrationRedirect,
  upsertEvent,
  type EventRepo,
} from '@/modules/events/repository';
import { eventPatchSchema, eventUpsertSchema, validateRegistrationUrl } from '@/modules/events/schemas';
import {
  computeEventTimeBadge,
  type EventRecord,
  type EventResource,
} from '@/modules/events/types';
import { GET as publicEventsGet } from '@/app/api/events/route';
import { GET as publicEventSlugGet } from '@/app/api/events/[slug]/route';
import { GET as cmsEventsGet, POST as cmsEventsPost } from '@/app/api/cms/events/route';
import {
  DELETE as cmsEventIdDelete,
  GET as cmsEventIdGet,
  PATCH as cmsEventIdPatch,
} from '@/app/api/cms/events/[id]/route';
import { GET as cmsEventQrGet } from '@/app/api/cms/events/[id]/qr/route';
import { GET as dynamicQrRedirectGet } from '@/app/dang-ky/[slug]/route';

function makeMember(overrides: Partial<CoreMemberSession> = {}): CoreMemberSession {
  return {
    userId: 'member-1',
    email: 'member@vnu.edu.vn',
    fullName: 'Nguyen Van A',
    role: 'member',
    status: 'active',
    isBcn: false,
    positionLabel: null,
    ...overrides,
  };
}

function makeEventRecord(overrides: Partial<EventRecord> = {}): EventRecord {
  return {
    id: 'event-1',
    slug: 'seminar-ai-1',
    title: 'Seminar AI #1',
    summary: 'Buổi chia sẻ chuyên đề AI.',
    contentMd: '## Nội dung chi tiết',
    coverImageUrl: `${PUBLIC_MEDIA_PREFIX}events/cover-1.webp`,
    visibility: 'public',
    lifecycleStatus: 'open',
    eventType: 'seminar',
    tags: ['llm', 'research'],
    startAt: '2026-06-01T09:00:00.000Z',
    endAt: '2026-06-01T11:30:00.000Z',
    format: 'offline',
    location: 'Hội trường G2, ĐHCN',
    registrationUrl: 'https://forms.gle/seminar-ai-1',
    registrationClicks: 0,
    speakers: [{ name: 'TS. Trần Văn B', role: 'Cố vấn chuyên môn' }],
    timeline: [{ time: '09:00', title: 'Khai mạc' }],
    recapMd: '## Tổng kết sự kiện',
    recapGallery: [`${PUBLIC_MEDIA_PREFIX}recaps/gallery-1.webp`],
    isFeatured: false,
    createdByMemberId: 'member-1',
    updatedByLabel: 'Editor',
    createdAt: '2026-05-01T00:00:00.000Z',
    updatedAt: '2026-05-01T00:00:00.000Z',
    resources: [],
    ...overrides,
  };
}

function makeResource(overrides: Partial<EventResource> = {}): EventResource {
  return {
    id: 'res-1',
    eventId: 'event-1',
    title: 'Slide bài giảng',
    resourceType: 'slides',
    url: 'https://drive.google.com/file/d/public-slide',
    visibility: 'public',
    sortOrder: 0,
    ...overrides,
  };
}

function createInMemoryEventRepo(initialEvents: EventRecord[] = []): EventRepo & {
  events: EventRecord[];
  incrementCalls: string[];
} {
  const events: EventRecord[] = initialEvents.map((e) => ({
    ...e,
    tags: [...e.tags],
    speakers: [...e.speakers],
    timeline: [...e.timeline],
    recapGallery: [...e.recapGallery],
    resources: (e.resources ?? []).map((r) => ({ ...r })),
  }));
  const incrementCalls: string[] = [];

  return {
    events,
    incrementCalls,
    async listAll() {
      return events.map((e) => ({ ...e, resources: [...(e.resources ?? [])] }));
    },
    async findById(id: string) {
      const found = events.find((e) => e.id === id);
      return found ? { ...found, resources: [...(found.resources ?? [])] } : null;
    },
    async findBySlug(slug: string) {
      const found = events.find((e) => e.slug === slug);
      return found ? { ...found, resources: [...(found.resources ?? [])] } : null;
    },
    async create(data) {
      if (events.some((e) => e.slug === data.slug)) {
        throw new Error(`DUPLICATE_SLUG:${data.slug}`);
      }
      const created: EventRecord = {
        ...data,
        id: `event-${events.length + 1}`,
        registrationClicks: 0,
        createdAt: '2026-05-10T00:00:00.000Z',
        updatedAt: '2026-05-10T00:00:00.000Z',
        resources: (data.resources ?? []).map((r, idx) => ({
          id: r.id ?? `res-${idx + 1}`,
          eventId: `event-${events.length + 1}`,
          title: r.title,
          resourceType: r.resourceType,
          url: r.url,
          visibility: r.visibility,
          sortOrder: r.sortOrder ?? idx,
        })),
      };
      events.push(created);
      return { ...created, resources: [...(created.resources ?? [])] };
    },
    async update(id, data) {
      const idx = events.findIndex((e) => e.id === id);
      if (idx === -1) {
        return null;
      }
      const current = events[idx]!;
      if (data.slug && data.slug !== current.slug && events.some((e) => e.slug === data.slug)) {
        throw new Error(`DUPLICATE_SLUG:${data.slug}`);
      }
      const updated: EventRecord = {
        ...current,
        ...data,
        id: current.id,
        updatedAt: '2026-05-11T00:00:00.000Z',
        resources: data.resources
          ? data.resources.map((r, rIdx) => ({
              id: r.id ?? `res-${rIdx + 1}`,
              eventId: current.id,
              title: r.title,
              resourceType: r.resourceType,
              url: r.url,
              visibility: r.visibility,
              sortOrder: r.sortOrder ?? rIdx,
            }))
          : current.resources,
      };
      events[idx] = updated;
      return { ...updated, resources: [...(updated.resources ?? [])] };
    },
    async deleteById(id: string) {
      const idx = events.findIndex((e) => e.id === id);
      if (idx === -1) {
        return false;
      }
      events.splice(idx, 1);
      return true;
    },
    async incrementRegistrationClicks(id: string) {
      const found = events.find((e) => e.id === id);
      if (!found) {
        return;
      }
      found.registrationClicks += 1;
      incrementCalls.push(id);
    },
  };
}

function createInMemoryStorageMock(seed?: {
  publicFiles?: Record<string, Buffer>;
  internalFiles?: Record<string, Buffer>;
}): {
  client: StorageAdminLike;
  buckets: Record<StorageBucket, Map<string, Buffer>>;
} {
  const buckets: Record<StorageBucket, Map<string, Buffer>> = {
    'public-media': new Map(Object.entries(seed?.publicFiles ?? {})),
    'internal-media': new Map(Object.entries(seed?.internalFiles ?? {})),
  };

  const client: StorageAdminLike = {
    from(bucket: StorageBucket) {
      return {
        async upload(path: string, fileBody: Buffer | Uint8Array) {
          buckets[bucket].set(path, Buffer.from(fileBody));
          return { data: { path }, error: null };
        },
        async download(path: string) {
          const buf = buckets[bucket].get(path);
          if (!buf) {
            return { data: null, error: { message: 'Not found' } };
          }
          return { data: buf, error: null };
        },
        async remove(paths: string[]) {
          for (const p of paths) {
            buckets[bucket].delete(p);
          }
          return { data: paths, error: null };
        },
        getPublicUrl(path: string) {
          return {
            data: {
              publicUrl: `https://cdn.example.supabase.co/storage/v1/object/public/public-media/${path}`,
            },
          };
        },
        async createSignedUrl(path: string, expiresIn: number) {
          return {
            data: {
              signedUrl: `https://cdn.example.supabase.co/storage/v1/object/sign/internal-media/${path}?token=signed-${expiresIn}`,
            },
            error: null,
          };
        },
      };
    },
  };

  return { client, buckets };
}

describe('computeEventTimeBadge', () => {
  it('computes upcoming, ongoing, and ended badges accurately', () => {
    const now = new Date('2026-06-01T10:00:00.000Z');
    expect(
      computeEventTimeBadge(
        {
          lifecycleStatus: 'open',
          startAt: '2026-06-02T09:00:00.000Z',
          endAt: '2026-06-02T11:00:00.000Z',
        },
        now,
      ),
    ).toBe('Sắp diễn ra');

    expect(
      computeEventTimeBadge(
        {
          lifecycleStatus: 'open',
          startAt: '2026-06-01T09:00:00.000Z',
          endAt: '2026-06-01T11:00:00.000Z',
        },
        now,
      ),
    ).toBe('Đang diễn ra');

    expect(
      computeEventTimeBadge(
        {
          lifecycleStatus: 'ended',
          startAt: '2026-06-02T09:00:00.000Z',
          endAt: '2026-06-02T11:00:00.000Z',
        },
        now,
      ),
    ).toBe('Đã kết thúc');

    expect(
      computeEventTimeBadge(
        {
          lifecycleStatus: 'open',
          startAt: '2026-05-01T09:00:00.000Z',
          endAt: '2026-05-01T11:00:00.000Z',
        },
        now,
      ),
    ).toBe('Đã kết thúc');
  });
});

describe('validateRegistrationUrl & eventUpsertSchema', () => {
  it('accepts https, http, and single-leading-slash /events/... paths while rejecting unsafe schemes', () => {
    expect(validateRegistrationUrl('https://forms.gle/abc')).toBe('https://forms.gle/abc');
    expect(validateRegistrationUrl('http://localhost:3000/form')).toBe('http://localhost:3000/form');
    expect(validateRegistrationUrl('/events/hackathon-2026/register')).toBe(
      '/events/hackathon-2026/register',
    );

    expect(validateRegistrationUrl('//evil.example.com/phish')).toBeNull();
    expect(validateRegistrationUrl('javascript:alert(1)')).toBeNull();
    expect(validateRegistrationUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(validateRegistrationUrl('/\\evil.com')).toBeNull();
    expect(validateRegistrationUrl('/admin/secret')).toBeNull();
  });

  it('validates eventUpsertSchema and rejects unsafe registrationUrl or resource urls', () => {
    const valid = eventUpsertSchema.safeParse({
      slug: 'workshop-rag-2026',
      title: 'Workshop RAG',
      visibility: 'public',
      lifecycleStatus: 'open',
      registrationUrl: '/events/workshop-rag-2026/register',
      resources: [
        {
          title: 'Slides',
          resourceType: 'slides',
          url: 'https://drive.google.com/file/d/xyz',
          visibility: 'public',
        },
      ],
    });
    expect(valid.success).toBe(true);

    const badRegUrl = eventUpsertSchema.safeParse({
      slug: 'workshop-rag-2026',
      title: 'Workshop RAG',
      registrationUrl: 'javascript:alert(1)',
    });
    expect(badRegUrl.success).toBe(false);

    const badProtocolRelative = eventUpsertSchema.safeParse({
      slug: 'workshop-rag-2026',
      title: 'Workshop RAG',
      registrationUrl: '//evil.com',
    });
    expect(badProtocolRelative.success).toBe(false);

    const badResourceUrl = eventUpsertSchema.safeParse({
      slug: 'workshop-rag-2026',
      title: 'Workshop RAG',
      resources: [
        {
          title: 'XSS',
          resourceType: 'document',
          url: 'data:text/html,xss',
          visibility: 'public',
        },
      ],
    });
    expect(badResourceUrl.success).toBe(false);
  });
});

describe('listEventsForViewer & getEventBySlugForViewer', () => {
  it('hides draft events from all viewers and hides internal events from guests and locked members', async () => {
    const publicOpen = makeEventRecord({
      id: 'e-pub-open',
      slug: 'pub-open',
      visibility: 'public',
      lifecycleStatus: 'open',
    });
    const publicDraft = makeEventRecord({
      id: 'e-pub-draft',
      slug: 'pub-draft',
      visibility: 'public',
      lifecycleStatus: 'draft',
    });
    const internalOpen = makeEventRecord({
      id: 'e-int-open',
      slug: 'int-open',
      visibility: 'internal',
      lifecycleStatus: 'open',
      coverImageUrl: `${INTERNAL_MEDIA_PREFIX}events/int-cover.webp`,
    });
    const internalEnded = makeEventRecord({
      id: 'e-int-ended',
      slug: 'int-ended',
      visibility: 'internal',
      lifecycleStatus: 'ended',
      coverImageUrl: `${INTERNAL_MEDIA_PREFIX}events/int-ended.webp`,
    });

    const repo = createInMemoryEventRepo([publicOpen, publicDraft, internalOpen, internalEnded]);
    const storage = createInMemoryStorageMock();

    const guestList = await listEventsForViewer(null, undefined, { repo, storageClient: storage.client });
    expect(guestList.map((e) => e.slug)).toEqual(['pub-open']);

    const lockedList = await listEventsForViewer(makeMember({ status: 'locked' }), undefined, {
      repo,
      storageClient: storage.client,
    });
    expect(lockedList.map((e) => e.slug)).toEqual(['pub-open']);

    const activeList = await listEventsForViewer(makeMember({ status: 'active' }), undefined, {
      repo,
      storageClient: storage.client,
    });
    expect(activeList.map((e) => e.slug)).toEqual(['pub-open', 'int-open', 'int-ended']);
    expect(activeList.find((e) => e.slug === 'int-open')?.coverImageUrl).toContain(
      '/object/sign/internal-media/events/int-cover.webp',
    );

    const alumniList = await listEventsForViewer(makeMember({ status: 'alumni' }), undefined, {
      repo,
      storageClient: storage.client,
    });
    expect(alumniList.map((e) => e.slug)).toEqual(['pub-open', 'int-open', 'int-ended']);
  });

  it('strips internal resources for guests, omits recap fields until ended, and resolves media with allowInternal', async () => {
    const publicOpenWithResources = makeEventRecord({
      id: 'e-1',
      slug: 'public-open',
      visibility: 'public',
      lifecycleStatus: 'open',
      coverImageUrl: `${PUBLIC_MEDIA_PREFIX}events/pub-cover.webp`,
      recapMd: 'Should not leak while open',
      recapGallery: [`${PUBLIC_MEDIA_PREFIX}recaps/r1.webp`],
      resources: [
        makeResource({ id: 'r-pub', title: 'Public Slides', visibility: 'public', sortOrder: 1 }),
        makeResource({
          id: 'r-int',
          title: 'Internal Drive Dataset',
          url: 'https://drive.google.com/internal-secret',
          visibility: 'internal',
          sortOrder: 2,
        }),
      ],
    });
    const publicEnded = makeEventRecord({
      id: 'e-2',
      slug: 'public-ended',
      visibility: 'public',
      lifecycleStatus: 'ended',
      recapMd: '## Recap chính thức',
      recapGallery: [`${PUBLIC_MEDIA_PREFIX}recaps/r2.webp`],
    });
    const internalOpen = makeEventRecord({
      id: 'e-3',
      slug: 'internal-open',
      visibility: 'internal',
      lifecycleStatus: 'open',
      coverImageUrl: `${INTERNAL_MEDIA_PREFIX}events/secret.webp`,
    });
    const draftEvent = makeEventRecord({
      id: 'e-4',
      slug: 'draft-1',
      visibility: 'public',
      lifecycleStatus: 'draft',
    });

    const repo = createInMemoryEventRepo([
      publicOpenWithResources,
      publicEnded,
      internalOpen,
      draftEvent,
    ]);
    const storage = createInMemoryStorageMock();

    expect(
      await getEventBySlugForViewer('draft-1', makeMember({ status: 'active' }), {
        repo,
        storageClient: storage.client,
      }),
    ).toBeNull();

    expect(
      await getEventBySlugForViewer('internal-open', null, {
        repo,
        storageClient: storage.client,
      }),
    ).toBeNull();

    const guestDetail = await getEventBySlugForViewer('public-open', null, {
      repo,
      storageClient: storage.client,
    });
    expect(guestDetail).not.toBeNull();
    expect(guestDetail!.resources.map((r) => r.title)).toEqual(['Public Slides']);
    expect(guestDetail!.recapMd).toBeUndefined();
    expect(guestDetail!.recapGallery).toBeUndefined();
    expect(guestDetail!.coverImageUrl).toContain('/object/public/public-media/events/pub-cover.webp');

    const memberDetail = await getEventBySlugForViewer(
      'public-open',
      makeMember({ status: 'active' }),
      { repo, storageClient: storage.client },
    );
    expect(memberDetail!.resources.map((r) => r.title)).toEqual([
      'Public Slides',
      'Internal Drive Dataset',
    ]);
    expect(memberDetail!.recapMd).toBeUndefined();

    const endedDetail = await getEventBySlugForViewer('public-ended', null, {
      repo,
      storageClient: storage.client,
    });
    expect(endedDetail!.recapMd).toBe('## Recap chính thức');
    expect(endedDetail!.recapGallery).toEqual([
      'https://cdn.example.supabase.co/storage/v1/object/public/public-media/recaps/r2.webp',
    ]);

    const internalMemberDetail = await getEventBySlugForViewer(
      'internal-open',
      makeMember({ status: 'alumni' }),
      { repo, storageClient: storage.client },
    );
    expect(internalMemberDetail).not.toBeNull();
    expect(internalMemberDetail!.coverImageUrl).toContain(
      '/object/sign/internal-media/events/secret.webp',
    );
    expect(internalMemberDetail!.canRegister).toBe(false);
    expect(internalMemberDetail!.registrationDisabledReason).toBe(ALUMNI_DISABLED_CTA_MESSAGE);
  });
});

describe('resolveRegistrationRedirect', () => {
  it('handles public, internal, guest, alumni, locked, active, draft, ended, and unsafe URLs accurately', async () => {
    const publicOpen = makeEventRecord({
      id: 'pub-open',
      slug: 'pub-open',
      visibility: 'public',
      lifecycleStatus: 'open',
      registrationUrl: 'https://forms.gle/public-form',
    });
    const internalOpen = makeEventRecord({
      id: 'int-open',
      slug: 'seminar-1',
      visibility: 'internal',
      lifecycleStatus: 'open',
      registrationUrl: '/events/seminar-1/internal-form',
    });
    const internalUnsafeUrl = makeEventRecord({
      id: 'int-unsafe',
      slug: 'int-unsafe',
      visibility: 'internal',
      lifecycleStatus: 'open',
      registrationUrl: 'javascript:alert(1)',
    });
    const internalDraft = makeEventRecord({
      id: 'int-draft',
      slug: 'int-draft',
      visibility: 'internal',
      lifecycleStatus: 'draft',
      registrationUrl: 'https://forms.gle/draft',
    });
    const internalEnded = makeEventRecord({
      id: 'int-ended',
      slug: 'int-ended',
      visibility: 'internal',
      lifecycleStatus: 'ended',
      registrationUrl: 'https://forms.gle/ended',
    });
    const missingUrl = makeEventRecord({
      id: 'pub-missing',
      slug: 'pub-missing',
      visibility: 'public',
      lifecycleStatus: 'open',
      registrationUrl: null,
    });

    const repo = createInMemoryEventRepo([
      publicOpen,
      internalOpen,
      internalUnsafeUrl,
      internalDraft,
      internalEnded,
      missingUrl,
    ]);

    // Public open event increments clicks and redirects
    const pubRes = await resolveRegistrationRedirect('pub-open', null, { repo });
    expect(pubRes).toEqual({ action: 'redirect', targetUrl: 'https://forms.gle/public-form' });
    expect(repo.events.find((e) => e.id === 'pub-open')?.registrationClicks).toBe(1);

    // Internal open + guest -> login redirect without incrementing clicks
    const guestIntRes = await resolveRegistrationRedirect('seminar-1', null, { repo });
    expect(guestIntRes).toEqual({
      action: 'login',
      targetUrl: '/dang-nhap?next=%2Fdang-ky%2Fseminar-1',
    });
    expect(repo.events.find((e) => e.id === 'int-open')?.registrationClicks).toBe(0);

    // Internal open + alumni -> 403 forbidden without incrementing clicks
    const alumniRes = await resolveRegistrationRedirect(
      'seminar-1',
      makeMember({ status: 'alumni' }),
      { repo },
    );
    expect(alumniRes).toEqual({
      action: 'forbidden',
      message: ALUMNI_DISABLED_CTA_MESSAGE,
    });
    expect(repo.events.find((e) => e.id === 'int-open')?.registrationClicks).toBe(0);

    // Internal open + locked -> forbidden without incrementing clicks
    const lockedRes = await resolveRegistrationRedirect(
      'seminar-1',
      makeMember({ status: 'locked' }),
      { repo },
    );
    expect(lockedRes.action).toBe('forbidden');
    expect(repo.events.find((e) => e.id === 'int-open')?.registrationClicks).toBe(0);

    // Internal open + active member -> increments clicks and redirects to /events/...
    const activeRes = await resolveRegistrationRedirect(
      'seminar-1',
      makeMember({ status: 'active' }),
      { repo },
    );
    expect(activeRes).toEqual({
      action: 'redirect',
      targetUrl: '/events/seminar-1/internal-form',
    });
    expect(repo.events.find((e) => e.id === 'int-open')?.registrationClicks).toBe(1);

    // Unsafe javascript: registrationUrl never redirects
    const unsafeRes = await resolveRegistrationRedirect(
      'int-unsafe',
      makeMember({ status: 'active' }),
      { repo },
    );
    expect(unsafeRes.action).toBe('closed');
    expect(repo.events.find((e) => e.id === 'int-unsafe')?.registrationClicks).toBe(0);

    // Draft and guest-on-internal-ended never leak
    expect(await resolveRegistrationRedirect('int-draft', null, { repo })).toEqual({
      action: 'not_found',
    });
    expect(
      await resolveRegistrationRedirect('int-draft', makeMember({ status: 'active' }), { repo }),
    ).toEqual({ action: 'not_found' });
    expect(await resolveRegistrationRedirect('int-ended', null, { repo })).toEqual({
      action: 'not_found',
    });
    expect(
      await resolveRegistrationRedirect('int-ended', makeMember({ status: 'active' }), { repo }),
    ).toMatchObject({ action: 'closed' });
    expect(await resolveRegistrationRedirect('pub-missing', null, { repo })).toMatchObject({
      action: 'closed',
    });
  });
});

describe('upsertEvent media visibility migration', () => {
  it('migrates coverImageUrl and recapGallery between public-media and internal-media on visibility toggle', async () => {
    const existing = makeEventRecord({
      id: 'evt-mig',
      slug: 'migrate-test',
      visibility: 'public',
      coverImageUrl: `${PUBLIC_MEDIA_PREFIX}events/cover.webp`,
      recapGallery: [
        `${PUBLIC_MEDIA_PREFIX}recaps/p1.webp`,
        'https://external.example.com/photo.jpg',
      ],
    });

    const repo = createInMemoryEventRepo([existing]);
    const storage = createInMemoryStorageMock({
      publicFiles: {
        'events/cover.webp': Buffer.from('cover-bytes'),
        'recaps/p1.webp': Buffer.from('p1-bytes'),
      },
    });

    const updated = await upsertEvent(
      { id: 'evt-mig', visibility: 'internal' },
      { kind: 'member', member: makeMember({ role: 'editor', status: 'active' }) },
      { repo, storageClient: storage.client },
    );

    expect(updated.visibility).toBe('internal');
    expect(updated.coverImageUrl).toBe(`${INTERNAL_MEDIA_PREFIX}events/cover.webp`);
    expect(updated.recapGallery).toEqual([
      `${INTERNAL_MEDIA_PREFIX}recaps/p1.webp`,
      'https://external.example.com/photo.jpg',
    ]);
    expect(storage.buckets['public-media'].has('events/cover.webp')).toBe(false);
    expect(storage.buckets['internal-media'].has('events/cover.webp')).toBe(true);
    expect(storage.buckets['public-media'].has('recaps/p1.webp')).toBe(false);
    expect(storage.buckets['internal-media'].has('recaps/p1.webp')).toBe(true);

    // Toggle back internal -> public
    const reverted = await upsertEvent(
      { id: 'evt-mig', visibility: 'public' },
      {
        kind: 'admin',
        admin: { adminId: 'admin-1', username: 'rootadmin', isRoot: true },
      },
      { repo, storageClient: storage.client },
    );
    expect(reverted.coverImageUrl).toBe(`${PUBLIC_MEDIA_PREFIX}events/cover.webp`);
    expect(reverted.recapGallery).toEqual([
      `${PUBLIC_MEDIA_PREFIX}recaps/p1.webp`,
      'https://external.example.com/photo.jpg',
    ]);
    expect(reverted.updatedByLabel).toContain('rootadmin');
  });

  it('does not migrate or delete source bucket files when upsertEvent fails slug-uniqueness check', async () => {
    const existing = makeEventRecord({
      id: 'evt-1',
      slug: 'original-slug',
      visibility: 'public',
      coverImageUrl: `${PUBLIC_MEDIA_PREFIX}events/cover-orig.webp`,
      recapGallery: [`${PUBLIC_MEDIA_PREFIX}recaps/gallery-orig.webp`],
    });
    const conflicting = makeEventRecord({
      id: 'evt-2',
      slug: 'taken-slug',
      visibility: 'public',
    });

    const repo = createInMemoryEventRepo([existing, conflicting]);
    const storage = createInMemoryStorageMock({
      publicFiles: {
        'events/cover-orig.webp': Buffer.from('cover-orig'),
        'recaps/gallery-orig.webp': Buffer.from('gallery-orig'),
      },
    });

    await expect(
      upsertEvent(
        { id: 'evt-1', slug: 'taken-slug', visibility: 'internal' },
        { kind: 'admin', admin: { adminId: 'admin-1', username: 'rootadmin', isRoot: true } },
        { repo, storageClient: storage.client },
      ),
    ).rejects.toThrow(EventConflictError);

    expect(storage.buckets['public-media'].has('events/cover-orig.webp')).toBe(true);
    expect(storage.buckets['public-media'].has('recaps/gallery-orig.webp')).toBe(true);
    expect(storage.buckets['internal-media'].size).toBe(0);
  });

  it('rolls back migrated media to original bucket when repo.update throws after migration', async () => {
    const existing = makeEventRecord({
      id: 'evt-rollback',
      slug: 'rollback-slug',
      visibility: 'public',
      coverImageUrl: `${PUBLIC_MEDIA_PREFIX}events/cover-rb.webp`,
      recapGallery: [`${PUBLIC_MEDIA_PREFIX}recaps/gallery-rb.webp`],
    });

    const baseRepo = createInMemoryEventRepo([existing]);
    const failingRepo: EventRepo = {
      ...baseRepo,
      async update() {
        throw new Error('Simulated DB failure after media migration');
      },
    };
    const storage = createInMemoryStorageMock({
      publicFiles: {
        'events/cover-rb.webp': Buffer.from('cover-rb'),
        'recaps/gallery-rb.webp': Buffer.from('gallery-rb'),
      },
    });

    await expect(
      upsertEvent(
        { id: 'evt-rollback', visibility: 'internal' },
        { kind: 'admin', admin: { adminId: 'admin-1', username: 'rootadmin', isRoot: true } },
        { repo: failingRepo, storageClient: storage.client },
      ),
    ).rejects.toThrow('Simulated DB failure after media migration');

    expect(storage.buckets['public-media'].has('events/cover-rb.webp')).toBe(true);
    expect(storage.buckets['public-media'].has('recaps/gallery-rb.webp')).toBe(true);
    expect(storage.buckets['internal-media'].has('events/cover-rb.webp')).toBe(false);
    expect(storage.buckets['internal-media'].has('recaps/gallery-rb.webp')).toBe(false);
  });
});

describe('QR and Google Calendar generators', () => {
  it('generates valid SVG and PNG QR artifacts encoding APP_URL/dang-ky/slug', async () => {
    const url = buildDynamicQrUrl('https://uet-ai.vnu.edu.vn/', 'seminar-1');
    expect(url).toBe('https://uet-ai.vnu.edu.vn/dang-ky/seminar-1');

    const svg = await generateQrSvg(url);
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');

    const png = await generateQrPngBuffer(url);
    expect(Buffer.isBuffer(png)).toBe(true);
    expect(png.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe(true);
  });

  it('builds valid Google Calendar template URL', () => {
    const url = buildGoogleCalendarUrl({
      title: 'UET AI Seminar',
      startAt: '2026-06-01T09:00:00.000Z',
      endAt: '2026-06-01T11:30:00.000Z',
      location: 'Giảng đường G2',
      summary: 'Chủ đề LLM Agents',
    });

    const parsed = new URL(url);
    expect(parsed.origin).toBe('https://calendar.google.com');
    expect(parsed.pathname).toBe('/calendar/render');
    expect(parsed.searchParams.get('action')).toBe('TEMPLATE');
    expect(parsed.searchParams.get('text')).toBe('UET AI Seminar');
    expect(parsed.searchParams.get('dates')).toBe('20260601T090000Z/20260601T113000Z');
    expect(parsed.searchParams.get('location')).toBe('Giảng đường G2');
    expect(parsed.searchParams.get('details')).toBe('Chủ đề LLM Agents');
  });
});

describe('API route handlers and /dang-ky/[slug] redirect route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getServerEnvMock.mockReturnValue({
      NEXT_PUBLIC_APP_URL: 'https://uet-ai.vnu.edu.vn',
    });
  });

  it('enforces visibility on GET /api/events and GET /api/events/[slug]', async () => {
    const eventsStore = [
      makeEventRecord({
        id: 'e1',
        slug: 'pub-1',
        visibility: 'public',
        lifecycleStatus: 'open',
      }),
      makeEventRecord({
        id: 'e2',
        slug: 'int-1',
        visibility: 'internal',
        lifecycleStatus: 'open',
      }),
    ];
    let currentSlug = '';
    createSupabaseAdminClientMock.mockReturnValue({
      from(table: string) {
        if (table === 'events') {
          return {
            select() {
              return {
                order() {
                  return Promise.resolve({
                    data: eventsStore.map(toDbRow),
                    error: null,
                  });
                },
                eq(_col: string, val: string) {
                  currentSlug = val;
                  return {
                    maybeSingle() {
                      const found = eventsStore.find((e) => e.slug === currentSlug);
                      return Promise.resolve({
                        data: found ? toDbRow(found) : null,
                        error: null,
                      });
                    },
                  };
                },
              };
            },
          };
        }
        return {
          select() {
            return {
              eq() {
                return {
                  order() {
                    return Promise.resolve({ data: [], error: null });
                  },
                };
              },
            };
          },
        };
      },
      storage: {
        from() {
          return {
            getPublicUrl(path: string) {
              return { data: { publicUrl: `https://cdn.example.com/public-media/${path}` } };
            },
            async createSignedUrl(path: string) {
              return {
                data: { signedUrl: `https://cdn.example.com/internal-media/${path}?sig=1` },
                error: null,
              };
            },
          };
        },
      },
    });

    getCoreMemberSessionMock.mockResolvedValueOnce(null);
    const guestListRes = await publicEventsGet(new Request('http://localhost:3000/api/events'));
    expect(guestListRes.status).toBe(200);
    const guestListBody = await guestListRes.json();
    expect(guestListBody.events.map((e: { slug: string }) => e.slug)).toEqual(['pub-1']);

    getCoreMemberSessionMock.mockResolvedValueOnce(null);
    const guestIntRes = await publicEventSlugGet(
      new Request('http://localhost:3000/api/events/int-1'),
      { params: Promise.resolve({ slug: 'int-1' }) },
    );
    expect(guestIntRes.status).toBe(404);
  });

  it('guards CMS routes with requireEditorOrAdmin and serves downloadable QR SVG/PNG', async () => {
    requireEditorOrAdminMock.mockRejectedValueOnce(
      new AuthError('Yêu cầu đăng nhập', 401, 'UNAUTHENTICATED'),
    );
    const unauthRes = await cmsEventsGet();
    expect(unauthRes.status).toBe(401);

    requireEditorOrAdminMock.mockResolvedValueOnce({
      kind: 'member',
      member: makeMember({ role: 'editor', status: 'active' }),
    });
    const eventRow = toDbRow(
      makeEventRecord({
        id: 'event-qr-1',
        slug: 'ai-summit',
      }),
    );
    createSupabaseAdminClientMock.mockReturnValue({
      from(table: string) {
        if (table === 'events') {
          return {
            select() {
              return {
                eq() {
                  return {
                    maybeSingle() {
                      return Promise.resolve({ data: eventRow, error: null });
                    },
                  };
                },
              };
            },
          };
        }
        return {
          select() {
            return {
              eq() {
                return {
                  order() {
                    return Promise.resolve({ data: [], error: null });
                  },
                };
              },
            };
          },
        };
      },
    });

    const qrRes = await cmsEventQrGet(
      new Request('http://localhost:3000/api/cms/events/event-qr-1/qr?format=svg'),
      { params: Promise.resolve({ id: 'event-qr-1' }) },
    );
    expect(qrRes.status).toBe(200);
    expect(qrRes.headers.get('content-disposition')).toBe('attachment; filename="qr-ai-summit.svg"');
    expect(await qrRes.text()).toContain('<svg');

    requireEditorOrAdminMock.mockResolvedValueOnce({
      kind: 'admin',
      admin: { adminId: 'admin-1', username: 'rootadmin', isRoot: true },
    });
    const qrPngRes = await cmsEventQrGet(
      new Request('http://localhost:3000/api/cms/events/event-qr-1/qr?format=png'),
      { params: Promise.resolve({ id: 'event-qr-1' }) },
    );
    expect(qrPngRes.status).toBe(200);
    expect(qrPngRes.headers.get('content-type')).toBe('image/png');
    expect(qrPngRes.headers.get('content-disposition')).toBe(
      'attachment; filename="qr-ai-summit.png"',
    );
    const pngBytes = Buffer.from(await qrPngRes.arrayBuffer());
    expect(pngBytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe(true);
  });

  it('rejects alumni hitting /dang-ky/[slug] for an internal event with 403 without incrementing clicks', async () => {
    let clicks = 3;
    const updateCalls: unknown[] = [];
    const internalRow = toDbRow(
      makeEventRecord({
        id: 'int-evt-1',
        slug: 'internal-workshop',
        visibility: 'internal',
        lifecycleStatus: 'open',
        registrationUrl: 'https://forms.gle/internal-only',
        registrationClicks: clicks,
      }),
    );

    createSupabaseAdminClientMock.mockReturnValue({
      from(table: string) {
        if (table === 'events') {
          return {
            select() {
              return {
                eq() {
                  return {
                    maybeSingle() {
                      return Promise.resolve({ data: internalRow, error: null });
                    },
                  };
                },
              };
            },
            update(payload: unknown) {
              updateCalls.push(payload);
              clicks += 1;
              return {
                eq() {
                  return {
                    eq() {
                      return {
                        select() {
                          return {
                            maybeSingle() {
                              return Promise.resolve({ data: { id: 'int-evt-1' }, error: null });
                            },
                          };
                        },
                      };
                    },
                  };
                },
              };
            },
          };
        }
        return {
          select() {
            return {
              eq() {
                return {
                  order() {
                    return Promise.resolve({ data: [], error: null });
                  },
                };
              },
            };
          },
        };
      },
    });

    getCoreMemberSessionMock.mockResolvedValueOnce(makeMember({ status: 'alumni' }));

    const res = await dynamicQrRedirectGet(
      new Request('http://localhost:3000/dang-ky/internal-workshop'),
      { params: Promise.resolve({ slug: 'internal-workshop' }) },
    );

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe(ALUMNI_DISABLED_CTA_MESSAGE);
    expect(updateCalls).toHaveLength(0);
    expect(clicks).toBe(3);

    // Also test HTML 403 notice when browser requests text/html
    getCoreMemberSessionMock.mockResolvedValueOnce(makeMember({ status: 'alumni' }));
    const alumniHtmlRes = await dynamicQrRedirectGet(
      new Request('http://localhost:3000/dang-ky/internal-workshop', {
        headers: { accept: 'text/html,application/xhtml+xml' },
      }),
      { params: Promise.resolve({ slug: 'internal-workshop' }) },
    );
    expect(alumniHtmlRes.status).toBe(403);
    expect(alumniHtmlRes.headers.get('content-type')).toContain('text/html');
    expect(await alumniHtmlRes.text()).toContain(ALUMNI_DISABLED_CTA_MESSAGE);
    expect(updateCalls).toHaveLength(0);

    // Guest hitting internal open event redirects to login without incrementing clicks
    getCoreMemberSessionMock.mockResolvedValueOnce(null);
    const guestLoginRes = await dynamicQrRedirectGet(
      new Request('http://localhost:3000/dang-ky/internal-workshop'),
      { params: Promise.resolve({ slug: 'internal-workshop' }) },
    );
    expect(guestLoginRes.status).toBe(302);
    expect(guestLoginRes.headers.get('location')).toBe(
      'http://localhost:3000/dang-nhap?next=%2Fdang-ky%2Finternal-workshop',
    );
    expect(updateCalls).toHaveLength(0);

    // Also test active member succeeds with 302 redirect and increments clicks
    getCoreMemberSessionMock.mockResolvedValueOnce(makeMember({ status: 'active' }));
    const activeRes = await dynamicQrRedirectGet(
      new Request('http://localhost:3000/dang-ky/internal-workshop'),
      { params: Promise.resolve({ slug: 'internal-workshop' }) },
    );
    expect(activeRes.status).toBe(302);
    expect(activeRes.headers.get('location')).toBe('https://forms.gle/internal-only');
    expect(updateCalls).toHaveLength(1);
    expect(clicks).toBe(4);
  });

  it('rejects unauthenticated POST/PATCH/DELETE on CMS endpoints', async () => {
    requireEditorOrAdminMock.mockRejectedValue(
      new AuthError('Forbidden', 403, 'EDITOR_REQUIRED'),
    );

    const postRes = await cmsEventsPost(
      new Request('http://localhost:3000/api/cms/events', {
        method: 'POST',
        body: JSON.stringify({ slug: 'x', title: 'X' }),
      }),
    );
    expect(postRes.status).toBe(403);

    const getOneRes = await cmsEventIdGet(
      new Request('http://localhost:3000/api/cms/events/e1'),
      { params: Promise.resolve({ id: 'e1' }) },
    );
    expect(getOneRes.status).toBe(403);

    const patchRes = await cmsEventIdPatch(
      new Request('http://localhost:3000/api/cms/events/e1', {
        method: 'PATCH',
        body: JSON.stringify({ title: 'Y' }),
      }),
      { params: Promise.resolve({ id: 'e1' }) },
    );
    expect(patchRes.status).toBe(403);

    const delRes = await cmsEventIdDelete(
      new Request('http://localhost:3000/api/cms/events/e1', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'e1' }) },
    );
    expect(delRes.status).toBe(403);
  });

  it('validates eventPatchSchema rejects invalid partial updates', () => {
    expect(eventPatchSchema.safeParse({ registrationUrl: 'javascript:alert(1)' }).success).toBe(
      false,
    );
    expect(eventPatchSchema.safeParse({ visibility: 'internal' }).success).toBe(true);
  });

  it('createSupabaseEventRepo().incrementRegistrationClicks retries when first CAS update matches 0 rows', async () => {
    let dbClicks = 5;
    let updateAttempts = 0;
    const updatedPayloads: Array<{ registration_clicks: number }> = [];

    createSupabaseAdminClientMock.mockReturnValue({
      from(table: string) {
        if (table !== 'events') {
          throw new Error(`Unexpected table ${table}`);
        }
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle() {
                    return Promise.resolve({
                      data: { registration_clicks: dbClicks },
                      error: null,
                    });
                  },
                };
              },
            };
          },
          update(payload: { registration_clicks: number }) {
            updateAttempts += 1;
            updatedPayloads.push(payload);
            return {
              eq() {
                return {
                  eq(_col: string, expectedClicks: number) {
                    return {
                      select() {
                        return {
                          maybeSingle() {
                            if (updateAttempts === 1) {
                              // Simulate concurrent request bumping registration_clicks before our update landed
                              dbClicks = 6;
                              return Promise.resolve({ data: null, error: null });
                            }
                            if (expectedClicks === dbClicks) {
                              dbClicks = payload.registration_clicks;
                              return Promise.resolve({ data: { id: 'evt-cas-1' }, error: null });
                            }
                            return Promise.resolve({ data: null, error: null });
                          },
                        };
                      },
                    };
                  },
                };
              },
            };
          },
        };
      },
    });

    const supabaseRepo = createSupabaseEventRepo();
    await supabaseRepo.incrementRegistrationClicks('evt-cas-1');

    expect(updateAttempts).toBe(2);
    expect(updatedPayloads).toEqual([
      { registration_clicks: 6 },
      { registration_clicks: 7 },
    ]);
    expect(dbClicks).toBe(7);
  });

  it('upsertEvent rejects partial PATCH updates whose merged startAt/endAt range is inverted', async () => {
    const existing = makeEventRecord({
      id: 'evt-dates-1',
      slug: 'date-invariant-test',
      startAt: '2026-06-10T09:00:00.000Z',
      endAt: '2026-06-10T11:00:00.000Z',
    });
    const repo = createInMemoryEventRepo([existing]);
    const actor = {
      kind: 'member' as const,
      member: makeMember({ role: 'editor', status: 'active' }),
    };

    await expect(
      upsertEvent(
        { id: 'evt-dates-1', endAt: '2026-06-10T08:00:00.000Z' },
        actor,
        { repo },
      ),
    ).rejects.toThrow(EventValidationError);

    await expect(
      upsertEvent(
        { id: 'evt-dates-1', startAt: '2026-06-10T12:00:00.000Z' },
        actor,
        { repo },
      ),
    ).rejects.toThrow(EventValidationError);

    // Original dates remain intact
    expect(repo.events[0]?.startAt).toBe('2026-06-10T09:00:00.000Z');
    expect(repo.events[0]?.endAt).toBe('2026-06-10T11:00:00.000Z');
  });

  it('createSupabaseEventRepo().update restores previous event_resources rows if replacement insert fails', async () => {
    const eventRow = toDbRow(
      makeEventRecord({
        id: 'evt-res-rb',
        slug: 'resource-rollback',
      }),
    );
    let storedResources = [
      {
        id: 'res-old-1',
        event_id: 'evt-res-rb',
        title: 'Old Drive Slides',
        resource_type: 'slides',
        url: 'https://drive.google.com/file/d/old-1',
        visibility: 'public',
        sort_order: 0,
      },
    ];
    let insertAttempt = 0;

    createSupabaseAdminClientMock.mockReturnValue({
      from(table: string) {
        if (table === 'events') {
          return {
            update() {
              return {
                eq() {
                  return {
                    select() {
                      return {
                        maybeSingle() {
                          return Promise.resolve({ data: eventRow, error: null });
                        },
                      };
                    },
                  };
                },
              };
            },
          };
        }

        if (table === 'event_resources') {
          return {
            select() {
              return {
                eq() {
                  return {
                    order() {
                      return Promise.resolve({ data: [...storedResources], error: null });
                    },
                  };
                },
              };
            },
            delete() {
              return {
                eq() {
                  storedResources = [];
                  return Promise.resolve({ error: null });
                },
              };
            },
            insert(rows: Array<Record<string, unknown>>) {
              insertAttempt += 1;
              if (insertAttempt === 1) {
                return {
                  select() {
                    return {
                      order() {
                        return Promise.resolve({
                          data: null,
                          error: { message: 'constraint violation' },
                        });
                      },
                    };
                  },
                };
              }
              // Second insert is the rollback restore
              storedResources = rows as typeof storedResources;
              return Promise.resolve({ error: null });
            },
          };
        }

        throw new Error(`Unexpected table ${table}`);
      },
    });

    const supabaseRepo = createSupabaseEventRepo();
    await expect(
      supabaseRepo.update('evt-res-rb', {
        title: 'Updated Title',
        resources: [
          {
            title: 'New Slides',
            resourceType: 'slides',
            url: 'https://drive.google.com/file/d/new-1',
            visibility: 'public',
          },
        ],
      }),
    ).rejects.toThrow('Không thể lưu tài nguyên sự kiện: constraint violation');

    expect(insertAttempt).toBe(2);
    expect(storedResources).toEqual([
      {
        id: 'res-old-1',
        event_id: 'evt-res-rb',
        title: 'Old Drive Slides',
        resource_type: 'slides',
        url: 'https://drive.google.com/file/d/old-1',
        visibility: 'public',
        sort_order: 0,
      },
    ]);
  });
});

function toDbRow(event: EventRecord) {
  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    summary: event.summary,
    content_md: event.contentMd,
    cover_image_url: event.coverImageUrl,
    visibility: event.visibility,
    lifecycle_status: event.lifecycleStatus,
    event_type: event.eventType,
    tags: event.tags,
    start_at: event.startAt,
    end_at: event.endAt,
    format: event.format,
    location: event.location,
    registration_url: event.registrationUrl,
    registration_clicks: event.registrationClicks,
    speakers_json: event.speakers,
    timeline_json: event.timeline,
    recap_md: event.recapMd,
    recap_gallery_json: event.recapGallery,
    is_featured: event.isFeatured,
    created_by_member_id: event.createdByMemberId,
    updated_by_label: event.updatedByLabel,
    created_at: event.createdAt,
    updated_at: event.updatedAt,
  };
}
