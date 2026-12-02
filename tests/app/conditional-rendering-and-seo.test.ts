import { describe, expect, it } from 'vitest';
import robots from '@/app/robots';
import { ALUMNI_DISABLED_CTA_MESSAGE, type CoreMemberSession } from '@/modules/auth/types';
import type { ClubSettingsRecord, ClubStat, PartnerRecord } from '@/modules/club/schemas';
import type { EventSummaryDto } from '@/modules/events/types';
import {
  buildEventCtaState,
  buildPublicSitemapEntries,
  computeVisibleHomeBlocks,
  resolvePublicAppUrl,
  selectHomeShowcaseProjects,
  toSiteFooterSettings,
} from '@/modules/pages/view-helpers';
import type { ProjectRecord } from '@/modules/projects/schemas';

const activeMember: CoreMemberSession = {
  userId: 'member-1',
  email: 'active@vnu.edu.vn',
  fullName: 'Nguyen Active',
  role: 'member',
  status: 'active',
  isBcn: false,
  positionLabel: null,
};

const alumniMember: CoreMemberSession = {
  userId: 'member-2',
  email: 'alumni@vnu.edu.vn',
  fullName: 'Nguyen Alumni',
  role: 'member',
  status: 'alumni',
  isBcn: false,
  positionLabel: null,
};

const lockedMember: CoreMemberSession = {
  userId: 'member-3',
  email: 'locked@vnu.edu.vn',
  fullName: 'Nguyen Locked',
  role: 'member',
  status: 'locked',
  isBcn: false,
  positionLabel: null,
};

function makeProject(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    id: 'proj-1',
    slug: 'ai-chatbot-uet',
    category: 'ai_project',
    title: 'UET AI Assistant',
    summary: 'Trợ lý học tập cho sinh viên UET.',
    contentMd: '# Giới thiệu',
    coverImageUrl: null,
    domainTags: ['LLM'],
    year: 2026,
    authorsText: 'Nhóm NLP UET AI',
    venueOrCompetition: null,
    awardRank: null,
    repoUrl: 'https://github.com/uet-ai/assistant',
    demoOrPlayUrl: null,
    paperUrl: null,
    isFeatured: true,
    isPublished: true,
    createdAt: '2026-01-10T00:00:00.000Z',
    updatedAt: '2026-01-12T00:00:00.000Z',
    ...overrides,
  };
}

function makeEventSummary(overrides: Partial<EventSummaryDto> = {}): EventSummaryDto {
  return {
    id: 'evt-1',
    slug: 'workshop-rag-2026',
    title: 'Workshop RAG Thực chiến',
    summary: 'Tìm hiểu kiến trúc Retrieval-Augmented Generation.',
    coverImageUrl: null,
    visibility: 'public',
    lifecycleStatus: 'open',
    timeBadge: 'Sắp diễn ra',
    eventType: 'Workshop',
    tags: ['RAG'],
    startAt: '2026-05-01T08:00:00.000Z',
    endAt: '2026-05-01T10:30:00.000Z',
    format: 'offline',
    location: 'Giảng đường G2',
    isFeatured: false,
    hasRegistrationUrl: true,
    dynamicQrPath: '/dang-ky/workshop-rag-2026',
    createdAt: '2026-04-01T00:00:00.000Z',
    updatedAt: '2026-04-02T00:00:00.000Z',
    ...overrides,
  };
}

describe('resolvePublicAppUrl', () => {
  it('falls back to localhost when env URL is missing or invalid', () => {
    expect(resolvePublicAppUrl(undefined)).toBe('http://localhost:3000');
    expect(resolvePublicAppUrl('')).toBe('http://localhost:3000');
    expect(resolvePublicAppUrl('not-a-valid-url')).toBe('http://localhost:3000');
  });

  it('normalizes valid app URLs by removing trailing slashes', () => {
    expect(resolvePublicAppUrl('https://uetai.edu.vn///')).toBe('https://uetai.edu.vn');
  });
});

describe('buildPublicSitemapEntries', () => {
  it('includes 5 public root routes, public open/ended events, and published projects while excluding internal, draft, and admin routes', () => {
    const entries = buildPublicSitemapEntries({
      appUrl: 'https://uetai.example.com/',
      publicEvents: [
        {
          slug: 'workshop-rag-2026',
          visibility: 'public',
          lifecycleStatus: 'open',
          updatedAt: '2026-04-02T00:00:00.000Z',
        },
        {
          slug: 'ai-day-2025',
          visibility: 'public',
          lifecycleStatus: 'ended',
          updatedAt: '2025-11-20T00:00:00.000Z',
        },
        {
          slug: 'internal-training-2026',
          visibility: 'internal',
          lifecycleStatus: 'open',
          updatedAt: '2026-04-05T00:00:00.000Z',
        },
        {
          slug: 'draft-public-event',
          visibility: 'public',
          lifecycleStatus: 'draft',
          updatedAt: '2026-04-06T00:00:00.000Z',
        },
      ],
      projects: [
        makeProject({ slug: 'ai-chatbot-uet', isPublished: true }),
        makeProject({ id: 'proj-2', slug: 'secret-draft', isPublished: false }),
      ],
    });

    const urls = entries.map((entry) => entry.url);

    expect(urls).toContain('https://uetai.example.com');
    expect(urls).toContain('https://uetai.example.com/gioi-thieu');
    expect(urls).toContain('https://uetai.example.com/su-kien');
    expect(urls).toContain('https://uetai.example.com/du-an');
    expect(urls).toContain('https://uetai.example.com/doi-tac');
    expect(urls).toContain('https://uetai.example.com/su-kien/workshop-rag-2026');
    expect(urls).toContain('https://uetai.example.com/su-kien/ai-day-2025');
    expect(urls).toContain('https://uetai.example.com/du-an/ai-chatbot-uet');

    expect(urls).not.toContain('https://uetai.example.com/su-kien/internal-training-2026');
    expect(urls).not.toContain('https://uetai.example.com/su-kien/draft-public-event');
    expect(urls).not.toContain('https://uetai.example.com/du-an/secret-draft');
    expect(urls.some((u) => u.includes('/quan-tri') || u.includes('system-gate'))).toBe(false);
  });
});

describe('buildEventCtaState', () => {
  it('returns disabled notice for alumni on internal open events', () => {
    const state = buildEventCtaState(
      {
        slug: 'internal-bootcamp',
        visibility: 'internal',
        lifecycleStatus: 'open',
        hasRegistrationUrl: true,
      },
      alumniMember,
    );

    expect(state).toEqual({
      mode: 'disabled',
      notice: ALUMNI_DISABLED_CTA_MESSAGE,
    });
  });

  it('returns active /dang-ky/<slug> link for active members on internal open events', () => {
    const state = buildEventCtaState(
      {
        slug: 'internal-bootcamp',
        visibility: 'internal',
        lifecycleStatus: 'open',
        hasRegistrationUrl: true,
      },
      activeMember,
    );

    expect(state).toEqual({
      mode: 'active',
      href: '/dang-ky/internal-bootcamp',
    });
  });

  it('returns active /dang-ky/<slug> link for guests on public open events', () => {
    const state = buildEventCtaState(
      {
        slug: 'public-seminar',
        visibility: 'public',
        lifecycleStatus: 'open',
        hasRegistrationUrl: true,
      },
      null,
    );

    expect(state).toEqual({
      mode: 'active',
      href: '/dang-ky/public-seminar',
    });
  });

  it('returns login CTA with safe next redirect for guests on internal open events', () => {
    const state = buildEventCtaState(
      {
        slug: 'internal-bootcamp',
        visibility: 'internal',
        lifecycleStatus: 'open',
        hasRegistrationUrl: true,
      },
      null,
    );

    expect(state).toEqual({
      mode: 'login',
      href: '/dang-nhap?next=%2Fsu-kien%2Finternal-bootcamp',
    });
  });

  it('returns disabled CTA for locked members on internal open events', () => {
    const state = buildEventCtaState(
      {
        slug: 'internal-bootcamp',
        visibility: 'internal',
        lifecycleStatus: 'open',
        hasRegistrationUrl: true,
      },
      lockedMember,
    );

    expect(state.mode).toBe('disabled');
  });

  it('returns hidden when registrationUrl is missing or lifecycleStatus is not open', () => {
    expect(
      buildEventCtaState(
        {
          slug: 'no-reg',
          visibility: 'public',
          lifecycleStatus: 'open',
          registrationUrl: null,
        },
        activeMember,
      ),
    ).toEqual({ mode: 'hidden' });

    expect(
      buildEventCtaState(
        {
          slug: 'ended-event',
          visibility: 'public',
          lifecycleStatus: 'ended',
          hasRegistrationUrl: true,
        },
        activeMember,
      ),
    ).toEqual({ mode: 'hidden' });

    expect(
      buildEventCtaState(
        {
          slug: 'draft-event',
          visibility: 'internal',
          lifecycleStatus: 'draft',
          hasRegistrationUrl: true,
        },
        activeMember,
      ),
    ).toEqual({ mode: 'hidden' });
  });
});

describe('computeVisibleHomeBlocks', () => {
  it('omits all blocks when all datasets are empty', () => {
    const result = computeVisibleHomeBlocks({
      stats: [],
      events: [],
      featuredProjects: [],
      games: [],
      partners: [],
    });

    expect(result).toEqual({
      showStats: false,
      showEvents: false,
      showFeaturedProjects: false,
      showGames: false,
      showPartners: false,
      visibleSections: [],
    });
  });

  it('enables only blocks with non-empty data', () => {
    const stats: ClubStat[] = [{ label: 'Thành viên', value: '60+' }];
    const events: EventSummaryDto[] = [makeEventSummary()];
    const games: ProjectRecord[] = [
      makeProject({
        id: 'game-1',
        slug: 'ai-trivia',
        category: 'game',
        demoOrPlayUrl: 'https://play.uetai.example.com',
      }),
    ];
    const partners: PartnerRecord[] = [
      {
        id: 'partner-1',
        name: 'Partner X',
        partnerType: 'enterprise',
        logoUrl: null,
        websiteUrl: 'https://partner.example.com',
        description: null,
        sortOrder: 0,
        isActive: true,
      },
    ];

    const result = computeVisibleHomeBlocks({
      stats,
      events,
      featuredProjects: [],
      games,
      partners,
    });

    expect(result).toEqual({
      showStats: true,
      showEvents: true,
      showFeaturedProjects: false,
      showGames: true,
      showPartners: true,
      visibleSections: ['stats', 'events', 'games', 'partners'],
    });
  });
});

describe('selectHomeShowcaseProjects', () => {
  it('excludes featured games from featuredProjects to prevent duplicate cards and caps Game Library preview at 3', () => {
    const allProjects: ProjectRecord[] = [
      makeProject({ id: 'ai-1', slug: 'ai-1', category: 'ai_project', isFeatured: true }),
      makeProject({ id: 'game-1', slug: 'game-1', category: 'game', title: 'Cuộc đua tối ưu', isFeatured: true }),
      makeProject({ id: 'game-2', slug: 'game-2', category: 'game', title: 'Game 2', isFeatured: false }),
      makeProject({ id: 'game-3', slug: 'game-3', category: 'game', title: 'Game 3', isFeatured: false }),
      makeProject({ id: 'game-4', slug: 'game-4', category: 'game', title: 'Game 4', isFeatured: false }),
    ];

    const result = selectHomeShowcaseProjects(allProjects);

    expect(result.featuredProjects.map((p) => p.id)).toEqual(['ai-1']);
    expect(result.highlightedProjects.map((p) => p.id)).toEqual(['ai-1']);
    expect(result.games.map((p) => p.id)).toEqual(['game-1', 'game-2', 'game-3', 'game-4']);
    expect(result.featuredGames.map((p) => p.id)).toEqual(['game-1', 'game-2', 'game-3']);
    expect(result.remainingGamesCount).toBe(1);
  });

  it('returns empty featuredProjects when only featured games exist', () => {
    const result = selectHomeShowcaseProjects([
      makeProject({ id: 'game-1', slug: 'game-1', category: 'game', isFeatured: true }),
    ]);

    expect(result.featuredProjects).toEqual([]);
    expect(result.featuredGames).toHaveLength(1);
    expect(result.remainingGamesCount).toBe(0);
  });
});

describe('robots metadata', () => {
  it('disallows internal and admin routes without leaking ADMIN_GATE_PATH', () => {
    const prevGate = process.env.ADMIN_GATE_PATH;
    process.env.ADMIN_GATE_PATH = '/secret-gate-xyz-999';
    try {
      const config = robots();
      const rules = Array.isArray(config.rules) ? config.rules[0] : config.rules;
      expect(rules?.disallow).toEqual(['/quan-tri', '/api', '/auth', '/dang-ky', '/events']);
      expect(JSON.stringify(config)).not.toContain('secret-gate-xyz-999');
      expect(config.sitemap).toMatch(/\/sitemap\.xml$/);
    } finally {
      if (prevGate === undefined) {
        delete process.env.ADMIN_GATE_PATH;
      } else {
        process.env.ADMIN_GATE_PATH = prevGate;
      }
    }
  });
});

describe('toSiteFooterSettings', () => {
  it('maps ClubSettingsRecord.heroTagline to SiteFooterSettings.tagline along with contact and social fields', () => {
    const clubSettings: ClubSettingsRecord = {
      id: 1,
      heroTagline: 'Tagline mới từ CMS',
      missionText: 'Sứ mệnh CLB',
      pillars: [],
      stats: [],
      recruitmentEnabled: false,
      recruitmentTitle: null,
      recruitmentUrl: null,
      contactEmail: 'contact@uetai.vn',
      facebookUrl: 'https://facebook.com/uetai',
      githubUrl: 'https://github.com/uetai',
      linkedinUrl: 'https://linkedin.com/company/uetai',
      youtubeUrl: 'https://youtube.com/@uetai',
      addressText: 'Nhà E3, UET',
      governingUnitText: 'ĐH Công nghệ - ĐHQGHN',
      partnershipModels: [],
      updatedAt: '2026-04-01T00:00:00.000Z',
    };

    expect(toSiteFooterSettings(clubSettings)).toEqual({
      tagline: 'Tagline mới từ CMS',
      governingUnitText: 'ĐH Công nghệ - ĐHQGHN',
      contactEmail: 'contact@uetai.vn',
      addressText: 'Nhà E3, UET',
      facebookUrl: 'https://facebook.com/uetai',
      githubUrl: 'https://github.com/uetai',
      linkedinUrl: 'https://linkedin.com/company/uetai',
      youtubeUrl: 'https://youtube.com/@uetai',
    });
  });
});
