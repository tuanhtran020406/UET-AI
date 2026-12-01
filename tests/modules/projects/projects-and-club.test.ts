import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthError } from '@/modules/auth/guards';
import { ALUMNI_DISABLED_CTA_MESSAGE, type CoreMemberSession } from '@/modules/auth/types';
import {
  INTERNAL_MEDIA_PREFIX,
  PUBLIC_MEDIA_PREFIX,
  type StorageAdminLike,
  type StorageBucket,
} from '@/modules/media/storage';

const { requireEditorOrAdminMock, createSupabaseAdminClientMock } = vi.hoisted(() => ({
  requireEditorOrAdminMock: vi.fn(),
  createSupabaseAdminClientMock: vi.fn(),
}));

vi.mock('@/modules/auth/guards', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/modules/auth/guards')>();
  return {
    ...actual,
    requireEditorOrAdmin: requireEditorOrAdminMock,
  };
});

vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: createSupabaseAdminClientMock,
}));

import {
  getAvailableProjectCategories,
  getPublicProjectBySlug,
  listAllProjectsForCms,
  listPublicProjects,
  upsertProject,
  deleteProject,
  ProjectConflictError,
  type ProjectRepo,
} from '@/modules/projects/repository';
import {
  projectPatchSchema,
  projectUpsertSchema,
  type ProjectCategory,
  type ProjectRecord,
} from '@/modules/projects/schemas';
import {
  DEFAULT_CLUB_SETTINGS,
  deleteFaq,
  deleteOrgMember,
  deletePartner,
  getClubSettings,
  listActiveOrgMembers,
  listActivePartners,
  listPublishedFaqs,
  updateClubSettings,
  upsertFaq,
  upsertOrgMember,
  upsertPartner,
  type ClubRepo,
} from '@/modules/club/repository';
import {
  clubFaqUpsertSchema,
  clubOrgMemberUpsertSchema,
  clubSettingsUpdateSchema,
  partnerUpsertSchema,
  type ClubFaqRecord,
  type ClubOrgMemberRecord,
  type ClubSettingsRecord,
  type PartnerRecord,
} from '@/modules/club/schemas';
import { GET as cmsProjectsGet, POST as cmsProjectsPost } from '@/app/api/cms/projects/route';
import {
  DELETE as cmsProjectIdDelete,
  GET as cmsProjectIdGet,
  PATCH as cmsProjectIdPatch,
} from '@/app/api/cms/projects/[id]/route';
import {
  GET as cmsClubSettingsGet,
  PATCH as cmsClubSettingsPatch,
} from '@/app/api/cms/club-settings/route';
import {
  GET as cmsOrgMembersGet,
  POST as cmsOrgMembersPost,
} from '@/app/api/cms/org-members/route';
import {
  DELETE as cmsOrgMemberIdDelete,
  PATCH as cmsOrgMemberIdPatch,
} from '@/app/api/cms/org-members/[id]/route';
import { GET as cmsFaqsGet, POST as cmsFaqsPost } from '@/app/api/cms/faqs/route';
import {
  DELETE as cmsFaqIdDelete,
  PATCH as cmsFaqIdPatch,
} from '@/app/api/cms/faqs/[id]/route';
import { GET as cmsPartnersGet, POST as cmsPartnersPost } from '@/app/api/cms/partners/route';
import {
  DELETE as cmsPartnerIdDelete,
  PATCH as cmsPartnerIdPatch,
} from '@/app/api/cms/partners/[id]/route';

function makeEditorMember(overrides: Partial<CoreMemberSession> = {}): CoreMemberSession {
  return {
    userId: 'editor-1',
    email: 'editor@vnu.edu.vn',
    fullName: 'Ban Chủ Nhiệm',
    role: 'editor',
    status: 'active',
    isBcn: true,
    positionLabel: 'Chủ nhiệm',
    ...overrides,
  };
}

function makeProjectRecord(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    id: 'proj-1',
    slug: 'uet-rag-assistant',
    category: 'ai_project',
    title: 'UET RAG Assistant',
    summary: 'Trợ lý hỏi đáp quy chế đào tạo.',
    contentMd: '## Kiến trúc hệ thống',
    coverImageUrl: `${PUBLIC_MEDIA_PREFIX}projects/rag-cover.webp`,
    domainTags: ['NLP', 'RAG'],
    year: 2025,
    authorsText: 'Nhóm NLP UET AI',
    venueOrCompetition: null,
    awardRank: null,
    repoUrl: 'https://github.com/uet-ai/rag-assistant',
    demoOrPlayUrl: 'https://rag.uet-ai.vn',
    paperUrl: null,
    isFeatured: false,
    isPublished: true,
    createdAt: '2025-10-01T00:00:00.000Z',
    updatedAt: '2025-10-01T00:00:00.000Z',
    ...overrides,
  };
}

function createFakeStorageClient(): StorageAdminLike {
  return {
    from(bucket: StorageBucket) {
      return {
        upload: async (path: string) => ({ data: { path }, error: null }),
        download: async () => ({ data: Buffer.from(''), error: null }),
        remove: async () => ({ data: [], error: null }),
        getPublicUrl: (path: string) => ({
          data: { publicUrl: `https://cdn.example.com/storage/v1/object/public/${bucket}/${path}` },
        }),
        createSignedUrl: async (path: string) => ({
          data: { signedUrl: `https://cdn.example.com/signed/${bucket}/${path}` },
          error: null,
        }),
      };
    },
  };
}

function createInMemoryProjectRepo(initial: ProjectRecord[] = []): ProjectRepo {
  const rows = initial.map((r) => ({ ...r, domainTags: [...r.domainTags] }));
  let seq = 100;

  return {
    async listAll() {
      return rows.map((r) => ({ ...r, domainTags: [...r.domainTags] }));
    },
    async findById(id: string) {
      const found = rows.find((r) => r.id === id);
      return found ? { ...found, domainTags: [...found.domainTags] } : null;
    },
    async findBySlug(slug: string) {
      const found = rows.find((r) => r.slug === slug);
      return found ? { ...found, domainTags: [...found.domainTags] } : null;
    },
    async create(data) {
      if (rows.some((r) => r.slug === data.slug)) {
        throw new ProjectConflictError();
      }
      seq += 1;
      const now = new Date(Date.UTC(2026, 0, seq)).toISOString();
      const record: ProjectRecord = {
        id: `proj-${seq}`,
        slug: data.slug,
        category: data.category,
        title: data.title,
        summary: data.summary,
        contentMd: data.contentMd,
        coverImageUrl: data.coverImageUrl,
        domainTags: [...data.domainTags],
        year: data.year,
        authorsText: data.authorsText,
        venueOrCompetition: data.venueOrCompetition,
        awardRank: data.awardRank,
        repoUrl: data.repoUrl,
        demoOrPlayUrl: data.demoOrPlayUrl,
        paperUrl: data.paperUrl,
        isFeatured: data.isFeatured,
        isPublished: data.isPublished,
        createdAt: now,
        updatedAt: now,
      };
      rows.push(record);
      return { ...record, domainTags: [...record.domainTags] };
    },
    async update(id, data) {
      const idx = rows.findIndex((r) => r.id === id);
      if (idx === -1) return null;
      const current = rows[idx]!;
      if (data.slug && data.slug !== current.slug && rows.some((r) => r.slug === data.slug)) {
        throw new ProjectConflictError();
      }
      const updated: ProjectRecord = {
        ...current,
        ...data,
        domainTags: data.domainTags ? [...data.domainTags] : [...current.domainTags],
        updatedAt: new Date().toISOString(),
      };
      rows[idx] = updated;
      return { ...updated, domainTags: [...updated.domainTags] };
    },
    async deleteById(id: string) {
      const idx = rows.findIndex((r) => r.id === id);
      if (idx === -1) return false;
      rows.splice(idx, 1);
      return true;
    },
  };
}

function createInMemoryClubRepo(seed?: {
  settings?: ClubSettingsRecord | null;
  orgMembers?: ClubOrgMemberRecord[];
  faqs?: ClubFaqRecord[];
  partners?: PartnerRecord[];
}): ClubRepo {
  let settings: ClubSettingsRecord | null = seed?.settings ? { ...seed.settings } : null;
  const orgMembers: ClubOrgMemberRecord[] = (seed?.orgMembers ?? []).map((m) => ({ ...m }));
  const faqs: ClubFaqRecord[] = (seed?.faqs ?? []).map((f) => ({ ...f }));
  const partners: PartnerRecord[] = (seed?.partners ?? []).map((p) => ({ ...p }));
  let seq = 100;

  return {
    async getSettings() {
      return settings ? { ...settings } : null;
    },
    async updateSettings(input) {
      const base = settings ?? { ...DEFAULT_CLUB_SETTINGS };
      settings = {
        ...base,
        ...input,
        id: 1,
        updatedAt: new Date().toISOString(),
      };
      return { ...settings };
    },
    async listOrgMembers() {
      return orgMembers.map((m) => ({ ...m }));
    },
    async findOrgMemberById(id: string) {
      return orgMembers.find((m) => m.id === id) ?? null;
    },
    async createOrgMember(data) {
      seq += 1;
      const created: ClubOrgMemberRecord = { id: `org-${seq}`, ...data };
      orgMembers.push(created);
      return { ...created };
    },
    async updateOrgMember(id, data) {
      const idx = orgMembers.findIndex((m) => m.id === id);
      if (idx === -1) return null;
      orgMembers[idx] = { ...orgMembers[idx]!, ...data };
      return { ...orgMembers[idx]! };
    },
    async deleteOrgMember(id: string) {
      const idx = orgMembers.findIndex((m) => m.id === id);
      if (idx === -1) return false;
      orgMembers.splice(idx, 1);
      return true;
    },
    async listFaqs() {
      return faqs.map((f) => ({ ...f }));
    },
    async findFaqById(id: string) {
      return faqs.find((f) => f.id === id) ?? null;
    },
    async createFaq(data) {
      seq += 1;
      const created: ClubFaqRecord = { id: `faq-${seq}`, ...data };
      faqs.push(created);
      return { ...created };
    },
    async updateFaq(id, data) {
      const idx = faqs.findIndex((f) => f.id === id);
      if (idx === -1) return null;
      faqs[idx] = { ...faqs[idx]!, ...data };
      return { ...faqs[idx]! };
    },
    async deleteFaq(id: string) {
      const idx = faqs.findIndex((f) => f.id === id);
      if (idx === -1) return false;
      faqs.splice(idx, 1);
      return true;
    },
    async listPartners() {
      return partners.map((p) => ({ ...p }));
    },
    async findPartnerById(id: string) {
      return partners.find((p) => p.id === id) ?? null;
    },
    async createPartner(data) {
      seq += 1;
      const created: PartnerRecord = { id: `partner-${seq}`, ...data };
      partners.push(created);
      return { ...created };
    },
    async updatePartner(id, data) {
      const idx = partners.findIndex((p) => p.id === id);
      if (idx === -1) return null;
      partners[idx] = { ...partners[idx]!, ...data };
      return { ...partners[idx]! };
    },
    async deletePartner(id: string) {
      const idx = partners.findIndex((p) => p.id === id);
      if (idx === -1) return false;
      partners.splice(idx, 1);
      return true;
    },
  };
}

/**
 * Minimal query builder mock for SupabasePostgrest so CMS route handlers can run
 * end-to-end against in-memory rows via `createSupabaseAdminClientMock`.
 */
function makeSupabaseCrudMock(state: {
  projects: Record<string, unknown>[];
  clubSettings: Record<string, unknown>[];
  orgMembers: Record<string, unknown>[];
  faqs: Record<string, unknown>[];
  partners: Record<string, unknown>[];
}) {
  let seq = 500;
  const tableMap: Record<string, Record<string, unknown>[]> = {
    projects: state.projects,
    club_settings: state.clubSettings,
    club_org_members: state.orgMembers,
    club_faqs: state.faqs,
    partners: state.partners,
  };

  return {
    from(table: string) {
      const rows = tableMap[table];
      if (!rows) {
        throw new Error(`Unexpected table ${table}`);
      }

      const eqFilters: Array<[string, unknown]> = [];
      let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
      let payload: Record<string, unknown> | null = null;
      const orderBy: Array<{ column: string; ascending: boolean }> = [];

      const applyFilters = (list: Record<string, unknown>[]) =>
        list.filter((row) => eqFilters.every(([col, val]) => row[col] === val));

      const applySort = (list: Record<string, unknown>[]) => {
        if (orderBy.length === 0) return list;
        return [...list].sort((a, b) => {
          for (const rule of orderBy) {
            const av = a[rule.column];
            const bv = b[rule.column];
            if (av === bv) continue;
            if (av === null || av === undefined) return 1;
            if (bv === null || bv === undefined) return -1;
            const cmp = av < bv ? -1 : 1;
            return rule.ascending ? cmp : -cmp;
          }
          return 0;
        });
      };

      const execute = (): { data: unknown; error: { code?: string; message: string } | null } => {
        if (op === 'select') {
          return { data: applySort(applyFilters(rows)), error: null };
        }
        if (op === 'insert') {
          if (table === 'projects' && rows.some((r) => r.slug === payload?.slug)) {
            return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
          }
          seq += 1;
          const now = new Date().toISOString();
          const newRow = {
            id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
            created_at: now,
            updated_at: now,
            ...payload,
          };
          rows.push(newRow);
          return { data: [newRow], error: null };
        }
        if (op === 'upsert') {
          const existingIdx = rows.findIndex((r) => r.id === (payload?.id ?? 1));
          const now = new Date().toISOString();
          if (existingIdx >= 0) {
            rows[existingIdx] = { ...rows[existingIdx], ...payload, updated_at: now };
            return { data: [rows[existingIdx]!], error: null };
          }
          const newRow = { id: 1, updated_at: now, ...payload };
          rows.push(newRow);
          return { data: [newRow], error: null };
        }
        if (op === 'update') {
          const matched = applyFilters(rows);
          if (matched.length === 0) {
            return { data: [], error: null };
          }
          if (
            table === 'projects' &&
            payload?.slug &&
            rows.some((r) => r.slug === payload?.slug && r.id !== matched[0]!.id)
          ) {
            return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
          }
          const updatedRows = matched.map((row) => {
            Object.assign(row, payload, { updated_at: new Date().toISOString() });
            return { ...row };
          });
          return { data: updatedRows, error: null };
        }
        if (op === 'delete') {
          const matched = applyFilters(rows);
          for (const m of matched) {
            const idx = rows.indexOf(m);
            if (idx >= 0) rows.splice(idx, 1);
          }
          return { data: matched, error: null };
        }
        return { data: [], error: null };
      };

      const builder = {
        select() {
          return builder;
        },
        insert(data: Record<string, unknown>) {
          op = 'insert';
          payload = data;
          return builder;
        },
        upsert(data: Record<string, unknown>) {
          op = 'upsert';
          payload = data;
          return builder;
        },
        update(data: Record<string, unknown>) {
          op = 'update';
          payload = data;
          return builder;
        },
        delete() {
          op = 'delete';
          return builder;
        },
        eq(column: string, value: unknown) {
          eqFilters.push([column, value]);
          return builder;
        },
        order(column: string, opts?: { ascending?: boolean }) {
          orderBy.push({ column, ascending: opts?.ascending ?? true });
          return builder;
        },
        async maybeSingle() {
          const res = execute();
          if (res.error) return { data: null, error: res.error };
          const list = Array.isArray(res.data) ? res.data : [];
          return { data: list[0] ?? null, error: null };
        },
        async single() {
          const res = execute();
          if (res.error) return { data: null, error: res.error };
          const list = Array.isArray(res.data) ? res.data : [];
          if (!list[0]) {
            return { data: null, error: { code: 'PGRST116', message: 'Row not found' } };
          }
          return { data: list[0], error: null };
        },
        then<TResult1 = unknown, TResult2 = never>(
          onfulfilled?: ((value: { data: unknown; error: unknown }) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
        ) {
          return Promise.resolve(execute()).then(onfulfilled, onrejected);
        },
      };

      return builder;
    },
    storage: createFakeStorageClient(),
  };
}

describe('Projects & Game Showcase domain', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createSupabaseAdminClientMock.mockImplementation(() => {
      throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    });
  });

  it('getAvailableProjectCategories omits any category with 0 published items', async () => {
    const repo = createInMemoryProjectRepo([
      makeProjectRecord({ id: 'p1', slug: 'p1', category: 'ai_project', isPublished: true }),
      makeProjectRecord({ id: 'p2', slug: 'p2', category: 'research', isPublished: false }),
      makeProjectRecord({
        id: 'p3',
        slug: 'p3',
        category: 'game',
        demoOrPlayUrl: 'https://play.uet-ai.vn/snake',
        isPublished: true,
      }),
    ]);

    const categories = await getAvailableProjectCategories(repo);
    expect(categories).toEqual(['ai_project', 'game'] satisfies ProjectCategory[]);
    expect(categories).not.toContain('research');
    expect(categories).not.toContain('award');
  });

  it('listPublicProjects filters out unpublished items, supports category/year/featuredOnly, and orders featured/newest first', async () => {
    const repo = createInMemoryProjectRepo([
      makeProjectRecord({
        id: 'p-draft',
        slug: 'draft-item',
        category: 'ai_project',
        year: 2026,
        isFeatured: true,
        isPublished: false,
      }),
      makeProjectRecord({
        id: 'p-2024',
        slug: 'old-ai',
        category: 'ai_project',
        year: 2024,
        isFeatured: false,
        isPublished: true,
        createdAt: '2024-05-01T00:00:00.000Z',
      }),
      makeProjectRecord({
        id: 'p-2025-normal',
        slug: 'normal-2025',
        category: 'ai_project',
        year: 2025,
        isFeatured: false,
        isPublished: true,
        createdAt: '2025-09-01T00:00:00.000Z',
      }),
      makeProjectRecord({
        id: 'p-2024-featured',
        slug: 'featured-2024',
        category: 'research',
        year: 2024,
        isFeatured: true,
        isPublished: true,
        paperUrl: 'https://arxiv.org/abs/2401.00001',
        createdAt: '2024-11-01T00:00:00.000Z',
      }),
      makeProjectRecord({
        id: 'p-2026-featured',
        slug: 'featured-game-2026',
        category: 'game',
        year: 2026,
        isFeatured: true,
        isPublished: true,
        demoOrPlayUrl: 'https://game.uet-ai.vn/chess',
        coverImageUrl: `${INTERNAL_MEDIA_PREFIX}projects/secret.webp`,
        createdAt: '2026-02-01T00:00:00.000Z',
      }),
    ]);

    const storageClient = createFakeStorageClient();

    const allPublished = await listPublicProjects({}, { repo, storageClient });
    expect(allPublished.map((p) => p.id)).toEqual([
      'p-2026-featured',
      'p-2024-featured',
      'p-2025-normal',
      'p-2024',
    ]);
    // Never expose internal-media on public projects
    expect(allPublished[0]?.coverImageUrl).toBeNull();
    expect(allPublished[2]?.coverImageUrl).toBe(
      'https://cdn.example.com/storage/v1/object/public/public-media/projects/rag-cover.webp',
    );

    const games2026 = await listPublicProjects(
      { category: 'game', year: 2026, featuredOnly: true },
      { repo, storageClient },
    );
    expect(games2026).toHaveLength(1);
    expect(games2026[0]?.slug).toBe('featured-game-2026');

    const byYear2024 = await listPublicProjects({ year: 2024 }, { repo, storageClient });
    expect(byYear2024.map((p) => p.id)).toEqual(['p-2024-featured', 'p-2024']);

    expect(await getPublicProjectBySlug('draft-item', { repo, storageClient })).toBeNull();
    const found = await getPublicProjectBySlug('normal-2025', { repo, storageClient });
    expect(found?.title).toBe('UET RAG Assistant');
  });

  it('projectUpsertSchema rejects javascript:/data: URLs and requires non-empty demoOrPlayUrl for game category', () => {
    const baseValid = {
      slug: 'ai-agent-maze',
      category: 'game' as const,
      title: 'AI Agent Maze',
      year: 2026,
      demoOrPlayUrl: 'https://uet-ai.vn/games/maze',
    };

    expect(projectUpsertSchema.safeParse(baseValid).success).toBe(true);

    // Game missing demoOrPlayUrl
    expect(
      projectUpsertSchema.safeParse({
        slug: 'ai-agent-maze',
        category: 'game',
        title: 'AI Agent Maze',
        year: 2026,
      }).success,
    ).toBe(false);

    expect(
      projectUpsertSchema.safeParse({
        ...baseValid,
        demoOrPlayUrl: '   ',
      }).success,
    ).toBe(false);

    // Unsafe schemes in demoOrPlayUrl, repoUrl, paperUrl
    expect(
      projectUpsertSchema.safeParse({
        ...baseValid,
        demoOrPlayUrl: 'javascript:alert(1)',
      }).success,
    ).toBe(false);

    expect(
      projectUpsertSchema.safeParse({
        ...baseValid,
        repoUrl: 'data:text/html,<script>alert(1)</script>',
      }).success,
    ).toBe(false);

    expect(
      projectUpsertSchema.safeParse({
        ...baseValid,
        category: 'research',
        demoOrPlayUrl: null,
        paperUrl: 'javascript:void(0)',
      }).success,
    ).toBe(false);

    // Non-game category allows omitted demoOrPlayUrl
    expect(
      projectUpsertSchema.safeParse({
        slug: 'llm-benchmark',
        category: 'research',
        title: 'LLM Vietnamese Benchmark',
        year: 2025,
        paperUrl: 'https://arxiv.org/abs/2501.12345',
      }).success,
    ).toBe(true);

    // Patch schema also rejects unsafe URLs
    expect(projectPatchSchema.safeParse({ repoUrl: 'javascript:alert(1)' }).success).toBe(false);
  });

  it('public read helpers handle missing Supabase env cleanly without throwing', async () => {
    await expect(listPublicProjects()).resolves.toEqual([]);
    await expect(getAvailableProjectCategories()).resolves.toEqual([]);
    await expect(getPublicProjectBySlug('any-slug')).resolves.toBeNull();
    await expect(listActiveOrgMembers()).resolves.toEqual([]);
    await expect(listPublishedFaqs()).resolves.toEqual([]);
    await expect(listActivePartners()).resolves.toEqual([]);
  });
});

describe('Club Settings, Org, FAQ & Partners domain', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createSupabaseAdminClientMock.mockImplementation(() => {
      throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    });
  });

  it('getClubSettings falls back to default UET AI tagline, mission, and 3 pillars when DB has no row or env is absent', async () => {
    const emptyRepo = createInMemoryClubRepo({ settings: null });

    const fromEmptyDb = await getClubSettings(emptyRepo);
    expect(fromEmptyDb.heroTagline).toBe(
      'UET AI — Nơi kết nối tư duy học thuật và năng lực thực chiến.',
    );
    expect(fromEmptyDb.missionText.length).toBeGreaterThan(20);
    expect(fromEmptyDb.pillars).toHaveLength(3);

    const fromMissingEnv = await getClubSettings();
    expect(fromMissingEnv.heroTagline).toBe(
      'UET AI — Nơi kết nối tư duy học thuật và năng lực thực chiến.',
    );
    expect(fromMissingEnv.pillars).toHaveLength(3);
  });

  it('club schemas reject unsafe URL schemes and allow safe relative recruitmentUrl', () => {
    expect(
      clubSettingsUpdateSchema.safeParse({
        recruitmentEnabled: true,
        recruitmentUrl: '/su-kien/tuyen-thanh-vien',
        facebookUrl: 'https://facebook.com/uetai',
        githubUrl: 'https://github.com/uet-ai',
      }).success,
    ).toBe(true);

    expect(
      clubSettingsUpdateSchema.safeParse({ recruitmentUrl: 'javascript:alert(1)' }).success,
    ).toBe(false);
    expect(
      clubSettingsUpdateSchema.safeParse({ recruitmentUrl: '//evil.com/phish' }).success,
    ).toBe(false);
    expect(
      clubSettingsUpdateSchema.safeParse({ facebookUrl: 'data:text/html,hi' }).success,
    ).toBe(false);
    expect(
      clubSettingsUpdateSchema.safeParse({ youtubeUrl: 'javascript:alert(1)' }).success,
    ).toBe(false);

    expect(
      partnerUpsertSchema.safeParse({
        name: 'VNG AI Lab',
        websiteUrl: 'javascript:alert(1)',
      }).success,
    ).toBe(false);

    expect(
      clubOrgMemberUpsertSchema.safeParse({
        fullName: 'Nguyễn Văn A',
        roleTitle: 'Chủ nhiệm',
        groupType: 'bcn',
        avatarUrl: 'javascript:alert(1)',
      }).success,
    ).toBe(false);

    expect(
      clubFaqUpsertSchema.safeParse({
        question: 'CLB tuyển thành viên khi nào?',
        answerMd: 'Đầu mỗi học kỳ mùa thu.',
      }).success,
    ).toBe(true);
  });

  it('public club helpers filter inactive/unpublished items and resolve public media URLs', async () => {
    const storageClient = createFakeStorageClient();
    const repo = createInMemoryClubRepo({
      orgMembers: [
        {
          id: 'org-2',
          fullName: 'Thành viên 2',
          roleTitle: 'Trưởng ban',
          groupType: 'department',
          departmentName: 'Ban Chuyên môn',
          avatarUrl: `${PUBLIC_MEDIA_PREFIX}org/m2.webp`,
          bio: null,
          sortOrder: 2,
          isActive: true,
        },
        {
          id: 'org-1',
          fullName: 'Chủ nhiệm 1',
          roleTitle: 'Chủ nhiệm',
          groupType: 'bcn',
          departmentName: null,
          avatarUrl: `${INTERNAL_MEDIA_PREFIX}org/hidden.webp`,
          bio: null,
          sortOrder: 1,
          isActive: true,
        },
        {
          id: 'org-inactive',
          fullName: 'Cựu thành viên',
          roleTitle: 'Phó chủ nhiệm',
          groupType: 'bcn',
          departmentName: null,
          avatarUrl: null,
          bio: null,
          sortOrder: 0,
          isActive: false,
        },
      ],
      faqs: [
        { id: 'f2', question: 'Q2', answerMd: 'A2', sortOrder: 2, isPublished: true },
        { id: 'f1', question: 'Q1', answerMd: 'A1', sortOrder: 1, isPublished: true },
        { id: 'f0', question: 'Draft Q', answerMd: 'Hidden', sortOrder: 0, isPublished: false },
      ],
      partners: [
        {
          id: 'pt-1',
          name: 'Partner A',
          partnerType: 'enterprise',
          logoUrl: `${PUBLIC_MEDIA_PREFIX}partners/a.webp`,
          websiteUrl: 'https://partner-a.example.com',
          description: 'Đối tác chiến lược',
          sortOrder: 1,
          isActive: true,
        },
        {
          id: 'pt-inactive',
          name: 'Old Partner',
          partnerType: 'academic',
          logoUrl: null,
          websiteUrl: null,
          description: null,
          sortOrder: 0,
          isActive: false,
        },
      ],
    });

    const members = await listActiveOrgMembers({ repo, storageClient });
    expect(members.map((m) => m.id)).toEqual(['org-1', 'org-2']);
    expect(members[0]?.avatarUrl).toBeNull();
    expect(members[1]?.avatarUrl).toBe(
      'https://cdn.example.com/storage/v1/object/public/public-media/org/m2.webp',
    );

    const faqs = await listPublishedFaqs(repo);
    expect(faqs.map((f) => f.id)).toEqual(['f1', 'f2']);

    const partners = await listActivePartners({ repo, storageClient });
    expect(partners.map((p) => p.id)).toEqual(['pt-1']);
    expect(partners[0]?.logoUrl).toBe(
      'https://cdn.example.com/storage/v1/object/public/public-media/partners/a.webp',
    );
  });

  it('repository CRUD helpers support create, update, delete, and 404/409 semantics', async () => {
    const projectRepo = createInMemoryProjectRepo();
    const createdProject = await upsertProject(
      {
        slug: 'vision-2026',
        category: 'ai_project',
        title: 'Vision 2026',
        summary: 'Summary',
        contentMd: 'Body',
        domainTags: ['CV'],
        year: 2026,
        isFeatured: true,
        isPublished: true,
      },
      projectRepo,
    );
    expect(createdProject.slug).toBe('vision-2026');
    await expect(
      upsertProject(
        {
          slug: 'vision-2026',
          category: 'ai_project',
          title: 'Duplicate',
          summary: '',
          contentMd: '',
          domainTags: [],
          year: 2026,
          isFeatured: false,
          isPublished: false,
        },
        projectRepo,
      ),
    ).rejects.toBeInstanceOf(ProjectConflictError);

    expect(await listAllProjectsForCms(projectRepo)).toHaveLength(1);
    expect(await deleteProject(createdProject.id, projectRepo)).toBe(true);
    expect(await deleteProject('missing-id', projectRepo)).toBe(false);

    const clubRepo = createInMemoryClubRepo();
    const updatedSettings = await updateClubSettings(
      { heroTagline: 'Tagline mới', recruitmentEnabled: true },
      clubRepo,
    );
    expect(updatedSettings.heroTagline).toBe('Tagline mới');
    expect(updatedSettings.recruitmentEnabled).toBe(true);

    const org = await upsertOrgMember(
      {
        fullName: 'Lê Minh',
        roleTitle: 'Cố vấn',
        groupType: 'advisor',
        sortOrder: 1,
        isActive: true,
      },
      clubRepo,
    );
    expect(await deleteOrgMember(org.id, clubRepo)).toBe(true);

    const faq = await upsertFaq(
      { question: 'Hỏi?', answerMd: 'Đáp.', sortOrder: 1, isPublished: true },
      clubRepo,
    );
    expect(await deleteFaq(faq.id, clubRepo)).toBe(true);

    const partner = await upsertPartner(
      { name: 'TechCorp', partnerType: 'enterprise', sortOrder: 1, isActive: true },
      clubRepo,
    );
    expect(await deletePartner(partner.id, clubRepo)).toBe(true);
  });
});

describe('CMS API Routes RBAC & CRUD (/api/cms/*)', () => {
  let dbState: {
    projects: Record<string, unknown>[];
    clubSettings: Record<string, unknown>[];
    orgMembers: Record<string, unknown>[];
    faqs: Record<string, unknown>[];
    partners: Record<string, unknown>[];
  };

  beforeEach(() => {
    vi.clearAllMocks();
    dbState = {
      projects: [],
      clubSettings: [],
      orgMembers: [],
      faqs: [],
      partners: [],
    };
    createSupabaseAdminClientMock.mockImplementation(() => makeSupabaseCrudMock(dbState));
  });

  it('returns 401 for guests on CMS write routes', async () => {
    requireEditorOrAdminMock.mockRejectedValue(
      new AuthError('Yêu cầu đăng nhập để thực hiện thao tác quản trị', 401, 'UNAUTHENTICATED'),
    );

    const req = (method: string, body: unknown) =>
      new Request('https://uet-ai.local/api/cms', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

    const responses = await Promise.all([
      cmsProjectsPost(req('POST', { slug: 'a', category: 'ai_project', title: 'A', year: 2026 })),
      cmsClubSettingsPatch(req('PATCH', { heroTagline: 'Hi' })),
      cmsOrgMembersPost(req('POST', { fullName: 'A', roleTitle: 'B', groupType: 'bcn' })),
      cmsFaqsPost(req('POST', { question: 'Q', answerMd: 'A' })),
      cmsPartnersPost(req('POST', { name: 'P' })),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
    }
  });

  it('returns 403 for member and editor(alumni) on CMS write routes', async () => {
    const req = (method: string, body: unknown) =>
      new Request('https://uet-ai.local/api/cms', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

    // Regular member -> 403 EDITOR_REQUIRED
    requireEditorOrAdminMock.mockRejectedValue(
      new AuthError('Bạn không có quyền biên tập nội dung', 403, 'EDITOR_REQUIRED'),
    );

    const memberResponses = await Promise.all([
      cmsProjectsPost(req('POST', {})),
      cmsClubSettingsPatch(req('PATCH', {})),
      cmsOrgMembersPost(req('POST', {})),
      cmsFaqsPost(req('POST', {})),
      cmsPartnersPost(req('POST', {})),
    ]);

    for (const res of memberResponses) {
      expect(res.status).toBe(403);
    }

    // Alumni editor -> 403 MEMBER_NOT_ACTIVE
    requireEditorOrAdminMock.mockRejectedValue(
      new AuthError(ALUMNI_DISABLED_CTA_MESSAGE, 403, 'MEMBER_NOT_ACTIVE'),
    );

    const alumniResponses = await Promise.all([
      cmsProjectsPost(req('POST', {})),
      cmsClubSettingsPatch(req('PATCH', {})),
      cmsOrgMembersPost(req('POST', {})),
      cmsFaqsPost(req('POST', {})),
      cmsPartnersPost(req('POST', {})),
    ]);

    for (const res of alumniResponses) {
      expect(res.status).toBe(403);
    }
  });

  it('handles full CMS lifecycle (GET, POST, PATCH, DELETE, 400, 404, 409) for active editor/admin', async () => {
    requireEditorOrAdminMock.mockResolvedValue({ kind: 'member', member: makeEditorMember() });

    // 1. Projects CRUD + 400 + 409 + 404
    const createProjRes = await cmsProjectsPost(
      new Request('https://uet-ai.local/api/cms/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: 'ai-chess',
          category: 'game',
          title: 'AI Chess',
          year: 2026,
          demoOrPlayUrl: 'https://chess.uet-ai.vn',
          isPublished: true,
        }),
      }),
    );
    expect(createProjRes.status).toBe(201);
    const createdProjBody = await createProjRes.json();
    const projectId = createdProjBody.project.id as string;

    // Duplicate slug -> 409
    const dupProjRes = await cmsProjectsPost(
      new Request('https://uet-ai.local/api/cms/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: 'ai-chess',
          category: 'ai_project',
          title: 'Duplicate',
          year: 2026,
        }),
      }),
    );
    expect(dupProjRes.status).toBe(409);

    // Invalid URL -> 400
    const badProjRes = await cmsProjectsPost(
      new Request('https://uet-ai.local/api/cms/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: 'bad-url',
          category: 'game',
          title: 'Bad',
          year: 2026,
          demoOrPlayUrl: 'javascript:alert(1)',
        }),
      }),
    );
    expect(badProjRes.status).toBe(400);

    // List & get by id
    expect((await cmsProjectsGet()).status).toBe(200);
    expect(
      (
        await cmsProjectIdGet(new Request('https://uet-ai.local'), {
          params: Promise.resolve({ id: projectId }),
        })
      ).status,
    ).toBe(200);

    // Patch clearing demoOrPlayUrl on a game -> 400
    const badPatchRes = await cmsProjectIdPatch(
      new Request('https://uet-ai.local', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoOrPlayUrl: null }),
      }),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect(badPatchRes.status).toBe(400);

    // Patch valid -> 200
    const okPatchRes = await cmsProjectIdPatch(
      new Request('https://uet-ai.local', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'AI Chess v2' }),
      }),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect(okPatchRes.status).toBe(200);

    // Delete & 404 on missing
    expect(
      (
        await cmsProjectIdDelete(new Request('https://uet-ai.local'), {
          params: Promise.resolve({ id: projectId }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await cmsProjectIdDelete(new Request('https://uet-ai.local'), {
          params: Promise.resolve({ id: projectId }),
        })
      ).status,
    ).toBe(404);

    // 2. Club settings GET & PATCH
    expect((await cmsClubSettingsGet()).status).toBe(200);
    const patchSettingsRes = await cmsClubSettingsPatch(
      new Request('https://uet-ai.local/api/cms/club-settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          heroTagline: 'UET AI — Cập nhật mới',
          recruitmentEnabled: true,
          recruitmentUrl: '/su-kien/tuyen-gen-8',
        }),
      }),
    );
    expect(patchSettingsRes.status).toBe(200);
    const settingsJson = await patchSettingsRes.json();
    expect(settingsJson.settings.heroTagline).toBe('UET AI — Cập nhật mới');

    // 3. Org members CRUD
    const orgRes = await cmsOrgMembersPost(
      new Request('https://uet-ai.local/api/cms/org-members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Trần Văn C',
          roleTitle: 'Chủ nhiệm',
          groupType: 'bcn',
        }),
      }),
    );
    expect(orgRes.status).toBe(201);
    const orgId = (await orgRes.json()).orgMember.id as string;
    expect((await cmsOrgMembersGet()).status).toBe(200);
    expect(
      (
        await cmsOrgMemberIdPatch(
          new Request('https://uet-ai.local', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ roleTitle: 'Cố vấn' }),
          }),
          { params: Promise.resolve({ id: orgId }) },
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await cmsOrgMemberIdDelete(new Request('https://uet-ai.local'), {
          params: Promise.resolve({ id: orgId }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await cmsOrgMemberIdDelete(new Request('https://uet-ai.local'), {
          params: Promise.resolve({ id: orgId }),
        })
      ).status,
    ).toBe(404);

    // 4. FAQs CRUD
    const faqRes = await cmsFaqsPost(
      new Request('https://uet-ai.local/api/cms/faqs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'Tham gia ra sao?', answerMd: 'Theo dõi fanpage.' }),
      }),
    );
    expect(faqRes.status).toBe(201);
    const faqId = (await faqRes.json()).faq.id as string;
    expect((await cmsFaqsGet()).status).toBe(200);
    expect(
      (
        await cmsFaqIdPatch(
          new Request('https://uet-ai.local', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ isPublished: false }),
          }),
          { params: Promise.resolve({ id: faqId }) },
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await cmsFaqIdDelete(new Request('https://uet-ai.local'), {
          params: Promise.resolve({ id: faqId }),
        })
      ).status,
    ).toBe(200);

    // 5. Partners CRUD
    const partnerRes = await cmsPartnersPost(
      new Request('https://uet-ai.local/api/cms/partners', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'AI Corp',
          websiteUrl: 'https://aicorp.example.com',
        }),
      }),
    );
    expect(partnerRes.status).toBe(201);
    const partnerId = (await partnerRes.json()).partner.id as string;
    expect((await cmsPartnersGet()).status).toBe(200);
    expect(
      (
        await cmsPartnerIdPatch(
          new Request('https://uet-ai.local', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'AI Corp VN' }),
          }),
          { params: Promise.resolve({ id: partnerId }) },
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await cmsPartnerIdDelete(new Request('https://uet-ai.local'), {
          params: Promise.resolve({ id: partnerId }),
        })
      ).status,
    ).toBe(200);
  });
});
