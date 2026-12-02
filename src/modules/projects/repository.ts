import { cachedPublicRead, invalidatePublicCache } from '@/lib/cache/public-cache';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { resolveMediaUrl, type StorageAdminLike } from '@/modules/media/storage';
import {
  PROJECT_CATEGORIES,
  projectUpsertSchema,
  type ProjectCategory,
  type ProjectPatchInput,
  type ProjectRecord,
  type ProjectUpsertInput,
} from '@/modules/projects/schemas';

export class ProjectNotFoundError extends Error {
  readonly status = 404 as const;

  constructor(message = 'Không tìm thấy dự án') {
    super(message);
    this.name = 'ProjectNotFoundError';
  }
}

export class ProjectConflictError extends Error {
  readonly status = 409 as const;

  constructor(message = 'Slug dự án đã tồn tại') {
    super(message);
    this.name = 'ProjectConflictError';
  }
}

export class ProjectValidationError extends Error {
  readonly status = 400 as const;

  constructor(message = 'Dữ liệu dự án không hợp lệ') {
    super(message);
    this.name = 'ProjectValidationError';
  }
}

export type ProjectPersistenceCreateData = {
  slug: string;
  category: ProjectCategory;
  title: string;
  summary: string;
  contentMd: string;
  coverImageUrl: string | null;
  domainTags: string[];
  year: number;
  authorsText: string | null;
  venueOrCompetition: string | null;
  awardRank: string | null;
  repoUrl: string | null;
  demoOrPlayUrl: string | null;
  paperUrl: string | null;
  isFeatured: boolean;
  isPublished: boolean;
};

export type ProjectPersistenceUpdateData = Partial<ProjectPersistenceCreateData>;

export interface ProjectRepo {
  listAll(): Promise<ProjectRecord[]>;
  findById(id: string): Promise<ProjectRecord | null>;
  findBySlug(slug: string): Promise<ProjectRecord | null>;
  create(data: ProjectPersistenceCreateData): Promise<ProjectRecord>;
  update(id: string, data: ProjectPersistenceUpdateData): Promise<ProjectRecord | null>;
  deleteById(id: string): Promise<boolean>;
}

export type ProjectServiceDeps = {
  repo?: ProjectRepo;
  storageClient?: StorageAdminLike;
};

export type ListPublicProjectsFilter = {
  category?: ProjectCategory;
  year?: number;
  featuredOnly?: boolean;
};

type DbProjectRow = {
  id: string;
  slug: string;
  category: ProjectCategory;
  title: string;
  summary: string;
  content_md: string;
  cover_image_url: string | null;
  domain_tags: string[] | null;
  year: number;
  authors_text: string | null;
  venue_or_competition: string | null;
  award_rank: string | null;
  repo_url: string | null;
  demo_or_play_url: string | null;
  paper_url: string | null;
  is_featured: boolean;
  is_published: boolean;
  created_at: string;
  updated_at: string;
};

const PROJECT_SELECT_COLUMNS = [
  'id',
  'slug',
  'category',
  'title',
  'summary',
  'content_md',
  'cover_image_url',
  'domain_tags',
  'year',
  'authors_text',
  'venue_or_competition',
  'award_rank',
  'repo_url',
  'demo_or_play_url',
  'paper_url',
  'is_featured',
  'is_published',
  'created_at',
  'updated_at',
].join(', ');

function mapDbProjectRow(row: DbProjectRow): ProjectRecord {
  return {
    id: row.id,
    slug: row.slug,
    category: row.category,
    title: row.title,
    summary: row.summary,
    contentMd: row.content_md,
    coverImageUrl: row.cover_image_url,
    domainTags: Array.isArray(row.domain_tags) ? row.domain_tags : [],
    year: row.year,
    authorsText: row.authors_text,
    venueOrCompetition: row.venue_or_competition,
    awardRank: row.award_rank,
    repoUrl: row.repo_url,
    demoOrPlayUrl: row.demo_or_play_url,
    paperUrl: row.paper_url,
    isFeatured: Boolean(row.is_featured),
    isPublished: Boolean(row.is_published),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function isDuplicateError(error: { code?: string; message?: string } | null): boolean {
  if (!error) {
    return false;
  }
  return error.code === '23505' || (error.message ?? '').toLowerCase().includes('duplicate');
}

function isInvalidUuidError(error: { code?: string } | null): boolean {
  return error?.code === '22P02';
}

function isProjectRepoInstance(value: unknown): value is ProjectRepo {
  return (
    value !== null &&
    typeof value === 'object' &&
    'listAll' in value &&
    typeof (value as ProjectRepo).listAll === 'function'
  );
}

function resolveProjectDeps(repoOrDeps?: ProjectRepo | ProjectServiceDeps): {
  repo: ProjectRepo;
  storageClient?: StorageAdminLike;
} {
  if (!repoOrDeps) {
    return { repo: createSupabaseProjectRepo() };
  }
  if (isProjectRepoInstance(repoOrDeps)) {
    return { repo: repoOrDeps };
  }
  return {
    repo: repoOrDeps.repo ?? createSupabaseProjectRepo(),
    storageClient: repoOrDeps.storageClient,
  };
}

function tryResolvePublicProjectDeps(repoOrDeps?: ProjectRepo | ProjectServiceDeps): {
  repo: ProjectRepo | null;
  storageClient?: StorageAdminLike;
} {
  if (repoOrDeps) {
    if (isProjectRepoInstance(repoOrDeps)) {
      return { repo: repoOrDeps };
    }
    if (repoOrDeps.repo) {
      return { repo: repoOrDeps.repo, storageClient: repoOrDeps.storageClient };
    }
  }

  try {
    return {
      repo: createSupabaseProjectRepo(),
      storageClient: isProjectRepoInstance(repoOrDeps) ? undefined : repoOrDeps?.storageClient,
    };
  } catch {
    return { repo: null };
  }
}

async function safeResolvePublicCoverUrl(
  coverImageUrl: string | null,
  storageClient?: StorageAdminLike,
): Promise<string | null> {
  if (!coverImageUrl) {
    return null;
  }
  try {
    return await resolveMediaUrl(coverImageUrl, { allowInternal: false }, storageClient);
  } catch {
    return null;
  }
}

function sortProjectsFeaturedNewest(a: ProjectRecord, b: ProjectRecord): number {
  if (a.isFeatured !== b.isFeatured) {
    return a.isFeatured ? -1 : 1;
  }
  if (a.year !== b.year) {
    return b.year - a.year;
  }
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
}

/**
 * Creates a Supabase service-role repository for `public.projects`.
 */
export function createSupabaseProjectRepo(): ProjectRepo {
  const supabase = createSupabaseAdminClient();

  return {
    async listAll(): Promise<ProjectRecord[]> {
      const { data, error } = await supabase
        .from('projects')
        .select(PROJECT_SELECT_COLUMNS)
        .order('is_featured', { ascending: false })
        .order('year', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) {
        throw new Error(`Không thể tải danh sách dự án: ${error.message}`);
      }

      const rows = (data as unknown as DbProjectRow[] | null) ?? [];
      return rows.map(mapDbProjectRow);
    },

    async findById(id: string): Promise<ProjectRecord | null> {
      const { data, error } = await supabase
        .from('projects')
        .select(PROJECT_SELECT_COLUMNS)
        .eq('id', id)
        .maybeSingle<DbProjectRow>();

      if (error) {
        if (isInvalidUuidError(error)) {
          return null;
        }
        throw new Error(`Không thể tải chi tiết dự án: ${error.message}`);
      }

      return data ? mapDbProjectRow(data) : null;
    },

    async findBySlug(slug: string): Promise<ProjectRecord | null> {
      const { data, error } = await supabase
        .from('projects')
        .select(PROJECT_SELECT_COLUMNS)
        .eq('slug', slug)
        .maybeSingle<DbProjectRow>();

      if (error) {
        throw new Error(`Không thể tải dự án theo slug: ${error.message}`);
      }

      return data ? mapDbProjectRow(data) : null;
    },

    async create(input: ProjectPersistenceCreateData): Promise<ProjectRecord> {
      const { data, error } = await supabase
        .from('projects')
        .insert({
          slug: input.slug,
          category: input.category,
          title: input.title,
          summary: input.summary,
          content_md: input.contentMd,
          cover_image_url: input.coverImageUrl,
          domain_tags: input.domainTags,
          year: input.year,
          authors_text: input.authorsText,
          venue_or_competition: input.venueOrCompetition,
          award_rank: input.awardRank,
          repo_url: input.repoUrl,
          demo_or_play_url: input.demoOrPlayUrl,
          paper_url: input.paperUrl,
          is_featured: input.isFeatured,
          is_published: input.isPublished,
        })
        .select(PROJECT_SELECT_COLUMNS)
        .single<DbProjectRow>();

      if (error) {
        if (isDuplicateError(error)) {
          throw new ProjectConflictError();
        }
        throw new Error(`Không thể tạo dự án mới: ${error.message}`);
      }

      return mapDbProjectRow(data);
    },

    async update(id: string, input: ProjectPersistenceUpdateData): Promise<ProjectRecord | null> {
      const patchPayload: Record<string, unknown> = {};
      if (input.slug !== undefined) patchPayload.slug = input.slug;
      if (input.category !== undefined) patchPayload.category = input.category;
      if (input.title !== undefined) patchPayload.title = input.title;
      if (input.summary !== undefined) patchPayload.summary = input.summary;
      if (input.contentMd !== undefined) patchPayload.content_md = input.contentMd;
      if (input.coverImageUrl !== undefined) patchPayload.cover_image_url = input.coverImageUrl;
      if (input.domainTags !== undefined) patchPayload.domain_tags = input.domainTags;
      if (input.year !== undefined) patchPayload.year = input.year;
      if (input.authorsText !== undefined) patchPayload.authors_text = input.authorsText;
      if (input.venueOrCompetition !== undefined) {
        patchPayload.venue_or_competition = input.venueOrCompetition;
      }
      if (input.awardRank !== undefined) patchPayload.award_rank = input.awardRank;
      if (input.repoUrl !== undefined) patchPayload.repo_url = input.repoUrl;
      if (input.demoOrPlayUrl !== undefined) patchPayload.demo_or_play_url = input.demoOrPlayUrl;
      if (input.paperUrl !== undefined) patchPayload.paper_url = input.paperUrl;
      if (input.isFeatured !== undefined) patchPayload.is_featured = input.isFeatured;
      if (input.isPublished !== undefined) patchPayload.is_published = input.isPublished;

      if (Object.keys(patchPayload).length === 0) {
        return this.findById(id);
      }

      const { data, error } = await supabase
        .from('projects')
        .update(patchPayload)
        .eq('id', id)
        .select(PROJECT_SELECT_COLUMNS)
        .maybeSingle<DbProjectRow>();

      if (error) {
        if (isInvalidUuidError(error)) {
          return null;
        }
        if (isDuplicateError(error)) {
          throw new ProjectConflictError();
        }
        throw new Error(`Không thể cập nhật dự án: ${error.message}`);
      }

      return data ? mapDbProjectRow(data) : null;
    },

    async deleteById(id: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('projects')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle<{ id: string }>();

      if (error) {
        if (isInvalidUuidError(error)) {
          return false;
        }
        throw new Error(`Không thể xóa dự án: ${error.message}`);
      }

      return Boolean(data);
    },
  };
}

async function loadAllPublishedProjectsPublic(
  repoOrDeps?: ProjectRepo | ProjectServiceDeps,
): Promise<ProjectRecord[]> {
  const load = async (): Promise<ProjectRecord[]> => {
    const { repo, storageClient } = tryResolvePublicProjectDeps(repoOrDeps);
    if (!repo) {
      return [];
    }

    let allProjects: ProjectRecord[];
    try {
      allProjects = await repo.listAll();
    } catch {
      return [];
    }

    const published = allProjects
      .filter((project) => project.isPublished)
      .sort(sortProjectsFeaturedNewest);

    return Promise.all(
      published.map(async (project) => ({
        ...project,
        coverImageUrl: await safeResolvePublicCoverUrl(project.coverImageUrl, storageClient),
      })),
    );
  };

  if (repoOrDeps) {
    return load();
  }

  return cachedPublicRead(['public', 'projects'], 'projects', load);
}

/**
 * Lists published public projects, supporting optional category, year, and featured filters.
 * Orders featured items first, then newest by year and creation time.
 */
export async function listPublicProjects(
  filter: ListPublicProjectsFilter = {},
  repoOrDeps?: ProjectRepo | ProjectServiceDeps,
): Promise<ProjectRecord[]> {
  const published = await loadAllPublishedProjectsPublic(repoOrDeps);

  return published.filter((project) => {
    if (filter.category && project.category !== filter.category) {
      return false;
    }
    if (filter.year !== undefined && project.year !== filter.year) {
      return false;
    }
    if (filter.featuredOnly && !project.isFeatured) {
      return false;
    }
    return true;
  });
}

/**
 * Returns only project categories that have at least one published project (Conditional Rendering).
 */
export async function getAvailableProjectCategories(
  repoOrDeps?: ProjectRepo | ProjectServiceDeps,
): Promise<ProjectCategory[]> {
  const published = await loadAllPublishedProjectsPublic(repoOrDeps);

  const activeCategories = new Set<ProjectCategory>();
  for (const project of published) {
    activeCategories.add(project.category);
  }

  return PROJECT_CATEGORIES.filter((category) => activeCategories.has(category));
}

/**
 * Fetches a single published project by slug for public display.
 */
export async function getPublicProjectBySlug(
  slug: string,
  repoOrDeps?: ProjectRepo | ProjectServiceDeps,
): Promise<ProjectRecord | null> {
  const { repo, storageClient } = tryResolvePublicProjectDeps(repoOrDeps);
  if (!repo) {
    return null;
  }

  let project: ProjectRecord | null;
  try {
    project = await repo.findBySlug(slug);
  } catch {
    return null;
  }

  if (!project || !project.isPublished) {
    return null;
  }

  return {
    ...project,
    coverImageUrl: await safeResolvePublicCoverUrl(project.coverImageUrl, storageClient),
  };
}

/**
 * Lists all projects (published and draft) for CMS management.
 */
export async function listAllProjectsForCms(
  repoOrDeps?: ProjectRepo | ProjectServiceDeps,
): Promise<ProjectRecord[]> {
  const { repo } = resolveProjectDeps(repoOrDeps);
  return repo.listAll();
}

/**
 * Fetches a single project by ID for CMS editing.
 */
export async function getProjectForCms(
  id: string,
  repoOrDeps?: ProjectRepo | ProjectServiceDeps,
): Promise<ProjectRecord | null> {
  const { repo } = resolveProjectDeps(repoOrDeps);
  return repo.findById(id);
}

/**
 * Creates or updates a project in the CMS, enforcing game showcase `demoOrPlayUrl` requirements.
 */
export async function upsertProject(
  input: (ProjectUpsertInput & { id?: string }) | (ProjectPatchInput & { id: string }),
  repoOrDeps?: ProjectRepo | ProjectServiceDeps,
): Promise<ProjectRecord> {
  const { repo } = resolveProjectDeps(repoOrDeps);

  if (input.id) {
    const existing = await repo.findById(input.id);
    if (!existing) {
      throw new ProjectNotFoundError();
    }

    const nextCategory = input.category ?? existing.category;
    const nextDemoUrl =
      input.demoOrPlayUrl !== undefined ? input.demoOrPlayUrl : existing.demoOrPlayUrl;

    if (nextCategory === 'game' && !nextDemoUrl) {
      throw new ProjectValidationError(
        'Game tương tác phải có liên kết chơi/demo (demoOrPlayUrl)',
      );
    }

    const updatePayload: ProjectPersistenceUpdateData = {};
    if (input.slug !== undefined) updatePayload.slug = input.slug;
    if (input.category !== undefined) updatePayload.category = input.category;
    if (input.title !== undefined) updatePayload.title = input.title;
    if (input.summary !== undefined) updatePayload.summary = input.summary;
    if (input.contentMd !== undefined) updatePayload.contentMd = input.contentMd;
    if (input.coverImageUrl !== undefined) updatePayload.coverImageUrl = input.coverImageUrl;
    if (input.domainTags !== undefined) updatePayload.domainTags = input.domainTags;
    if (input.year !== undefined) updatePayload.year = input.year;
    if (input.authorsText !== undefined) updatePayload.authorsText = input.authorsText;
    if (input.venueOrCompetition !== undefined) {
      updatePayload.venueOrCompetition = input.venueOrCompetition;
    }
    if (input.awardRank !== undefined) updatePayload.awardRank = input.awardRank;
    if (input.repoUrl !== undefined) updatePayload.repoUrl = input.repoUrl;
    if (input.demoOrPlayUrl !== undefined) updatePayload.demoOrPlayUrl = input.demoOrPlayUrl;
    if (input.paperUrl !== undefined) updatePayload.paperUrl = input.paperUrl;
    if (input.isFeatured !== undefined) updatePayload.isFeatured = input.isFeatured;
    if (input.isPublished !== undefined) updatePayload.isPublished = input.isPublished;

    const updated = await repo.update(existing.id, updatePayload);
    if (!updated) {
      throw new ProjectNotFoundError();
    }
    invalidatePublicCache('projects');
    return updated;
  }

  const parsed = projectUpsertSchema.parse(input);
  const created = await repo.create({
    slug: parsed.slug,
    category: parsed.category,
    title: parsed.title,
    summary: parsed.summary,
    contentMd: parsed.contentMd,
    coverImageUrl: parsed.coverImageUrl ?? null,
    domainTags: parsed.domainTags,
    year: parsed.year,
    authorsText: parsed.authorsText ?? null,
    venueOrCompetition: parsed.venueOrCompetition ?? null,
    awardRank: parsed.awardRank ?? null,
    repoUrl: parsed.repoUrl ?? null,
    demoOrPlayUrl: parsed.demoOrPlayUrl ?? null,
    paperUrl: parsed.paperUrl ?? null,
    isFeatured: parsed.isFeatured,
    isPublished: parsed.isPublished,
  });
  invalidatePublicCache('projects');
  return created;
}

/**
 * Deletes a project by ID. Returns `false` if no matching project exists.
 */
export async function deleteProject(
  id: string,
  repoOrDeps?: ProjectRepo | ProjectServiceDeps,
): Promise<boolean> {
  const { repo } = resolveProjectDeps(repoOrDeps);
  const deleted = await repo.deleteById(id);
  if (deleted) {
    invalidatePublicCache('projects');
  }
  return deleted;
}
