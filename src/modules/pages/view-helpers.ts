import type { MetadataRoute } from 'next';
import type { SiteFooterSettings } from '@/components/layout/SiteFooter';
import { ALUMNI_DISABLED_CTA_MESSAGE, type CoreMemberSession } from '@/modules/auth/types';
import type { ClubSettingsRecord, ClubStat, PartnerRecord } from '@/modules/club/schemas';
import type { EventFormat, EventLifecycleStatus, EventSummaryDto, EventVisibility } from '@/modules/events/types';
import type { ProjectCategory, ProjectRecord } from '@/modules/projects/schemas';

export const DEFAULT_APP_URL = 'http://localhost:3000';

export const PROJECT_CATEGORY_LABELS: Record<ProjectCategory, string> = {
  ai_project: 'Dự án AI',
  research: 'Nghiên cứu',
  award: 'Giải thưởng',
  game: 'Trò chơi',
};

export const EVENT_FORMAT_LABELS: Record<EventFormat, string> = {
  online: 'Trực tuyến',
  offline: 'Trực tiếp',
  hybrid: 'Kết hợp',
};

export const PARTNER_TYPE_LABELS: Record<string, string> = {
  enterprise: 'Doanh nghiệp',
  corporate: 'Doanh nghiệp',
  academic: 'Học thuật',
  university: 'Trường đại học',
  lab: 'Phòng thí nghiệm',
  research_lab: 'Phòng thí nghiệm',
  community: 'Cộng đồng',
  sponsor: 'Nhà tài trợ',
  media: 'Truyền thông',
  partner: 'Đối tác',
};

/**
 * Translates common English partner category keys stored in CMS/DB into Vietnamese
 * while preserving custom Vietnamese labels unchanged.
 */
export function formatPartnerTypeLabel(partnerType: string): string {
  const trimmed = partnerType.trim();
  if (!trimmed) return 'Đối tác';
  const mapped = PARTNER_TYPE_LABELS[trimmed.toLowerCase()];
  return mapped ?? trimmed;
}

export type SitemapEventInput = {
  slug: string;
  visibility: EventVisibility;
  lifecycleStatus: EventLifecycleStatus;
  updatedAt?: string | null;
};

export type SitemapProjectInput = {
  slug: string;
  isPublished?: boolean;
  updatedAt?: string | null;
};

export type EventCtaInput = {
  slug: string;
  visibility: EventVisibility;
  lifecycleStatus: EventLifecycleStatus;
  hasRegistrationUrl?: boolean;
  registrationUrl?: string | null;
};

export type EventCtaState =
  | { mode: 'active'; href: string }
  | { mode: 'disabled'; notice: string }
  | { mode: 'login'; href: string }
  | { mode: 'hidden' };

export type HomeSectionKey = 'stats' | 'events' | 'featuredProjects' | 'games' | 'partners';

export type VisibleHomeBlocks = {
  showStats: boolean;
  showEvents: boolean;
  showFeaturedProjects: boolean;
  showGames: boolean;
  showPartners: boolean;
  visibleSections: HomeSectionKey[];
};

/**
 * Resolves `NEXT_PUBLIC_APP_URL` without requiring runtime `.env` during offline builds.
 */
export function resolvePublicAppUrl(
  rawUrl: string | undefined = process.env.NEXT_PUBLIC_APP_URL,
): string {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return DEFAULT_APP_URL;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().replace(/\/+$/, '');
    }
    return DEFAULT_APP_URL;
  } catch {
    return DEFAULT_APP_URL;
  }
}

/**
 * Sanitizes an external http(s) URL before rendering in anchor `href`.
 */
export function sanitizeExternalHttpUrl(rawUrl: string | null | undefined): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Sanitizes a CTA target that may be a safe internal `/path` or an external `http(s)://` URL.
 */
export function sanitizeActionHref(rawUrl: string | null | undefined): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('\\')) {
    return trimmed;
  }
  return sanitizeExternalHttpUrl(trimmed);
}

/**
 * Builds public sitemap entries containing only the 5 public root routes,
 * `public` (`open`/`ended`) events, and published projects. Never leaks `internal`
 * events, drafts, `/quan-tri`, or `ADMIN_GATE_PATH`.
 */
export function buildPublicSitemapEntries(input: {
  publicEvents: SitemapEventInput[];
  projects: SitemapProjectInput[];
  appUrl?: string;
}): MetadataRoute.Sitemap {
  const baseUrl = resolvePublicAppUrl(input.appUrl);

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: baseUrl, changeFrequency: 'weekly', priority: 1 },
    { url: `${baseUrl}/gioi-thieu`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/su-kien`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/du-an`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/doi-tac`, changeFrequency: 'monthly', priority: 0.7 },
  ];

  const eventEntries: MetadataRoute.Sitemap = input.publicEvents
    .filter(
      (event) =>
        event.visibility === 'public' &&
        (event.lifecycleStatus === 'open' || event.lifecycleStatus === 'ended'),
    )
    .map((event) => ({
      url: `${baseUrl}/su-kien/${encodeURIComponent(event.slug)}`,
      lastModified: event.updatedAt ? new Date(event.updatedAt) : undefined,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }));

  const projectEntries: MetadataRoute.Sitemap = input.projects
    .filter((project) => project.isPublished !== false)
    .map((project) => ({
      url: `${baseUrl}/du-an/${encodeURIComponent(project.slug)}`,
      lastModified: project.updatedAt ? new Date(project.updatedAt) : undefined,
      changeFrequency: 'monthly' as const,
      priority: 0.75,
    }));

  return [...staticRoutes, ...eventEntries, ...projectEntries];
}

/**
 * Computes the registration CTA state for an event detail page based on
 * event visibility, lifecycle status, registration link presence, and viewer session.
 */
export function buildEventCtaState(
  event: EventCtaInput,
  viewer: CoreMemberSession | null,
): EventCtaState {
  const hasRegUrl =
    typeof event.hasRegistrationUrl === 'boolean'
      ? event.hasRegistrationUrl
      : Boolean(sanitizeExternalHttpUrl(event.registrationUrl));

  if (event.lifecycleStatus !== 'open' || !hasRegUrl) {
    return { mode: 'hidden' };
  }

  const registrationPath = `/dang-ky/${encodeURIComponent(event.slug)}`;

  if (event.visibility === 'public') {
    return { mode: 'active', href: registrationPath };
  }

  if (!viewer) {
    const nextPath = `/su-kien/${encodeURIComponent(event.slug)}`;
    return {
      mode: 'login',
      href: `/dang-nhap?next=${encodeURIComponent(nextPath)}`,
    };
  }

  if (viewer.status === 'locked') {
    return {
      mode: 'disabled',
      notice: 'Tài khoản thành viên đã bị khóa, vui lòng liên hệ BCN',
    };
  }

  if (viewer.status === 'alumni') {
    return {
      mode: 'disabled',
      notice: ALUMNI_DISABLED_CTA_MESSAGE,
    };
  }

  return { mode: 'active', href: registrationPath };
}

/**
 * Splits published projects for the Home showcase so games are displayed
 * exclusively inside the Game Library card (capped at 3 visible items) instead
 * of duplicating as standalone featured project cards.
 */
export function selectHomeShowcaseProjects(
  allProjects: ProjectRecord[],
  options: { maxFeaturedProjects?: number; maxGames?: number } = {},
): {
  featuredProjects: ProjectRecord[];
  highlightedProjects: ProjectRecord[];
  games: ProjectRecord[];
  featuredGames: ProjectRecord[];
  remainingGamesCount: number;
} {
  const maxFeaturedProjects = options.maxFeaturedProjects ?? 4;
  const maxGames = options.maxGames ?? 3;

  const featuredProjects = allProjects.filter(
    (project) => project.isFeatured && project.category !== 'game',
  );
  const games = allProjects.filter((project) => project.category === 'game');
  const highlightedProjects = featuredProjects.slice(0, maxFeaturedProjects);
  const featuredGames = games.slice(0, maxGames);

  return {
    featuredProjects,
    highlightedProjects,
    games,
    featuredGames,
    remainingGamesCount: Math.max(0, games.length - featuredGames.length),
  };
}

/**
 * Determines which Home Bento sections should be rendered (Conditional Rendering:
 * sections with 0 active items are omitted completely).
 */
export function computeVisibleHomeBlocks(input: {
  stats: ClubStat[];
  events: EventSummaryDto[];
  featuredProjects: ProjectRecord[];
  games: ProjectRecord[];
  partners: PartnerRecord[];
}): VisibleHomeBlocks {
  const showStats = input.stats.length > 0;
  const showEvents = input.events.length > 0;
  const showFeaturedProjects = input.featuredProjects.length > 0;
  const showGames = input.games.length > 0;
  const showPartners = input.partners.length > 0;

  const visibleSections: HomeSectionKey[] = [];
  if (showStats) visibleSections.push('stats');
  if (showEvents) visibleSections.push('events');
  if (showFeaturedProjects) visibleSections.push('featuredProjects');
  if (showGames) visibleSections.push('games');
  if (showPartners) visibleSections.push('partners');

  return {
    showStats,
    showEvents,
    showFeaturedProjects,
    showGames,
    showPartners,
    visibleSections,
  };
}

/**
 * Maps `ClubSettingsRecord` (`heroTagline`) into `SiteFooterSettings` (`tagline`)
 * so CMS updates to `heroTagline` propagate cleanly to the shared footer.
 */
export function toSiteFooterSettings(settings: ClubSettingsRecord): SiteFooterSettings {
  return {
    tagline: settings.heroTagline,
    governingUnitText: settings.governingUnitText,
    contactEmail: settings.contactEmail,
    addressText: settings.addressText,
    facebookUrl: settings.facebookUrl,
    githubUrl: settings.githubUrl,
    linkedinUrl: settings.linkedinUrl,
    youtubeUrl: settings.youtubeUrl,
  };
}

/**
 * Formats an ISO timestamp into Vietnamese readable date/time in `Asia/Ho_Chi_Minh`.
 */
export function formatVietnamDateTime(iso: string | null | undefined): string | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
}
