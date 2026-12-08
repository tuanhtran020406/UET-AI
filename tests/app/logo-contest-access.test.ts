import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CoreAdminSession, CoreMemberSession } from '@/modules/plugins';
import { LogoContestError, type LogoContestWorkspaceDTO } from '@/modules/logo-contest/types';

class RedirectInterrupt extends Error {
  readonly url: string;
  constructor(url: string) {
    super(`REDIRECT:${url}`);
    this.url = url;
  }
}

const mocks = vi.hoisted(() => ({
  redirect: vi.fn((url: string): never => {
    throw new RedirectInterrupt(url);
  }),
  resolveLogoContestViewer: vi.fn(),
  getWorkspace: vi.fn(),
  getClubSettings: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  redirect: mocks.redirect,
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
  usePathname: () => '/events/logo-contest',
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => React.createElement('a', { href, ...rest }, children),
}));

vi.mock('@/components/layout/SiteHeader', () => ({
  SiteHeader: ({ member }: { member: CoreMemberSession | null }) =>
    React.createElement(
      'header',
      { 'data-testid': 'site-header' },
      member ? member.fullName : 'guest',
    ),
}));

vi.mock('@/components/layout/SiteFooter', () => ({
  SiteFooter: ({ settings }: { settings: { tagline?: string | null } }) =>
    React.createElement('footer', { 'data-testid': 'site-footer' }, settings.tagline ?? 'footer'),
}));

vi.mock('@/modules/logo-contest/auth', () => ({
  resolveLogoContestViewer: mocks.resolveLogoContestViewer,
}));

vi.mock('@/modules/logo-contest/service', () => ({
  logoContestService: {
    getWorkspace: mocks.getWorkspace,
  },
}));

vi.mock('@/modules/club/repository', () => ({
  getClubSettings: mocks.getClubSettings,
}));

const activeMember: CoreMemberSession = {
  userId: 'member-active-1',
  email: 'active@vnu.edu.vn',
  fullName: 'Nguyen Van A',
  role: 'member',
  status: 'active',
  isBcn: false,
  positionLabel: null,
};

const alumniMember: CoreMemberSession = {
  userId: 'member-alumni-1',
  email: 'alumni@vnu.edu.vn',
  fullName: 'Nguyen Alumni',
  role: 'member',
  status: 'alumni',
  isBcn: false,
  positionLabel: null,
};

const lockedMember: CoreMemberSession = {
  userId: 'member-locked-1',
  email: 'locked@vnu.edu.vn',
  fullName: 'Nguyen Locked',
  role: 'member',
  status: 'locked',
  isBcn: false,
  positionLabel: null,
};

const activeAdmin: CoreAdminSession = {
  adminId: 'admin-1',
  username: 'superadmin',
  isRoot: true,
};

function makePublishedWorkspace(): LogoContestWorkspaceDTO {
  return {
    contest: {
      id: 'contest-1',
      slug: 'logo-contest',
      title: 'Cuộc thi Thiết kế Logo CLB UET AI',
      description: 'Tìm kiếm nhận diện chính thức cho CLB UET AI.',
      coreEventSlug: 'logo-contest-2026',
      prizeSummary: 'Giải Nhất 3.000.000đ + Giấy chứng nhận',
      phase: 'published',
      phaseDeadlineAt: null,
      r2LockedAt: '2026-06-01T10:00:00.000Z',
      tiebreakEndsAt: null,
      tiebreakResolutionReason: null,
      finalistQuota: 5,
      winnerSubmissionId: 'sub-win-1',
      publishedAt: '2026-06-02T10:00:00.000Z',
      finalSnapshot: {
        winnerSubmissionId: 'sub-win-1',
        publishedAt: '2026-06-02T10:00:00.000Z',
        tiebreakUsed: false,
        tiebreakResolutionReason: null,
        standings: [
          {
            submissionId: 'sub-win-1',
            anonymousCode: '#03',
            title: 'Biểu tượng Mạng Nơ-ron Xanh',
            authorMemberId: 'member-active-1',
            authorName: 'Trần Minh Khôi',
            imageRef: 'storage://logo-contest/win.webp',
            meaningText: 'Thiết kế kết hợp chữ UET và mạch trí tuệ nhân tạo hiện đại.',
            r1VoteCount: 28,
            r2Status: 'finalist',
            r2RankOrder: 1,
            r2VoteCount: 35,
            r2VoteScore: 100,
            r2BcnCount: 4,
            r2BcnScore: 95,
            r2TotalScore: 98.5,
            tiebreakVoteCount: 0,
            isWinner: true,
          },
        ],
      },
    },
    archivedSeasons: [],
    viewer: {
      role: 'member',
      canParticipate: false,
      canOperate: false,
      canVoteR1: false,
      r1VoteLimit: 3,
      r1VotesUsed: 0,
      canVoteR2: false,
      canScoreBcn: false,
      canVoteTiebreak: false,
    },
    mySubmissions: [],
    gallerySubmissions: [
      {
        id: 'sub-win-1',
        anonymousCode: '#03',
        title: 'Biểu tượng Mạng Nơ-ron Xanh',
        imageUrl: 'https://cdn.example.com/win.webp',
        imageWidth: 1024,
        imageHeight: 1024,
        meaningText: 'Thiết kế kết hợp chữ UET và mạch trí tuệ nhân tạo hiện đại.',
        screeningStatus: 'approved',
        rejectionReason: null,
        r2Status: 'finalist',
        supplementStatus: 'submitted',
        supplementRevisionReason: null,
        hasSvg: false,
        isOwnSubmission: false,
        hasVoted: false,
        myBcnScore: null,
        myBcnNote: null,
        isTiebreakCandidate: false,
        createdAt: '2026-06-02T10:00:00.000Z',
        authorName: 'Trần Minh Khôi',
        r1VoteCount: 28,
        r2RankOrder: 1,
        r2VoteCount: 35,
        r2VoteScore: 100,
        r2BcnCount: 4,
        r2BcnScore: 95,
        r2TotalScore: 98.5,
        tiebreakVoteCount: 0,
        isWinner: true,
      },
    ],
    ops: null,
  };
}

function makeActiveMemberR1VotingWorkspace(): LogoContestWorkspaceDTO {
  return {
    contest: {
      id: 'contest-1',
      slug: 'logo-contest',
      title: 'Cuộc thi Thiết kế Logo CLB UET AI',
      description: 'Bình chọn những phương án xuất sắc nhất.',
      coreEventSlug: 'logo-contest-2026',
      prizeSummary: 'Giải Nhất 3.000.000đ',
      phase: 'r1_voting',
      phaseDeadlineAt: '2026-05-20T12:00:00.000Z',
      r2LockedAt: null,
      tiebreakEndsAt: null,
      tiebreakResolutionReason: null,
      finalistQuota: null,
      winnerSubmissionId: null,
      publishedAt: null,
      finalSnapshot: null,
    },
    archivedSeasons: [],
    viewer: {
      role: 'member',
      canParticipate: true,
      canOperate: false,
      canVoteR1: true,
      r1VoteLimit: 3,
      r1VotesUsed: 1,
      canVoteR2: false,
      canScoreBcn: false,
      canVoteTiebreak: false,
    },
    mySubmissions: [],
    gallerySubmissions: [
      {
        id: 'sub-1',
        anonymousCode: '#07',
        title: 'Logo Đỉnh Cao',
        imageUrl: 'https://cdn.example.com/sub-1.webp',
        imageWidth: 1024,
        imageHeight: 1024,
        meaningText: null,
        screeningStatus: 'approved',
        rejectionReason: null,
        r2Status: 'none',
        supplementStatus: 'pending',
        supplementRevisionReason: null,
        hasSvg: false,
        isOwnSubmission: false,
        hasVoted: true,
        myBcnScore: null,
        myBcnNote: null,
        isTiebreakCandidate: false,
        createdAt: '2026-05-10T00:00:00.000Z',
      },
    ],
    ops: null,
  };
}

describe('/events/logo-contest layout and SSR page access control', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getClubSettings.mockResolvedValue({
      heroTagline: 'CLB Trí tuệ Nhân tạo UET',
      governingUnitText: 'ĐH Công nghệ',
      contactEmail: 'uetai@vnu.edu.vn',
      addressText: 'Hà Nội',
      facebookUrl: null,
      githubUrl: null,
      linkedinUrl: null,
      youtubeUrl: null,
    });
  });

  it('exports force-dynamic and noindex/nofollow metadata in layout.tsx', async () => {
    const layoutMod = await import('@/app/events/logo-contest/layout');
    expect(layoutMod.dynamic).toBe('force-dynamic');
    expect(layoutMod.metadata).toMatchObject({
      title: 'Cuộc thi Thiết kế Logo CLB UET AI',
      robots: { index: false, follow: false },
    });
  });

  it('redirects unauthenticated guests to /dang-nhap?next=%2Fevents%2Flogo-contest in layout.tsx', async () => {
    const { default: LogoContestLayout } = await import('@/app/events/logo-contest/layout');
    mocks.resolveLogoContestViewer.mockResolvedValue({ admin: null, member: null });

    await expect(
      LogoContestLayout({
        children: React.createElement('div', null, 'WORKSPACE'),
      }),
    ).rejects.toThrow('REDIRECT:/dang-nhap?next=%2Fevents%2Flogo-contest');

    expect(mocks.redirect).toHaveBeenCalledWith('/dang-nhap?next=%2Fevents%2Flogo-contest');
  });

  it('renders locked-account notice in layout.tsx for locked members without admin session', async () => {
    const { default: LogoContestLayout } = await import('@/app/events/logo-contest/layout');
    mocks.resolveLogoContestViewer.mockResolvedValue({ admin: null, member: lockedMember });

    const element = await LogoContestLayout({
      children: React.createElement('div', null, 'SECRET_WORKSPACE_CHILD'),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('Tài khoản đã bị khóa');
    expect(html).toContain('Tài khoản thành viên đã bị khóa, vui lòng liên hệ BCN để được hỗ trợ.');
    expect(html).toContain('href="/"');
    expect(html).not.toContain('SECRET_WORKSPACE_CHILD');
  });

  it('renders shared SiteHeader and SiteFooter for active members and admins in layout.tsx', async () => {
    const { default: LogoContestLayout } = await import('@/app/events/logo-contest/layout');
    mocks.resolveLogoContestViewer.mockResolvedValue({ admin: activeAdmin, member: null });

    const element = await LogoContestLayout({
      children: React.createElement('div', null, 'CONTEST_CONTENT'),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-testid="site-header"');
    expect(html).toContain('data-testid="site-footer"');
    expect(html).toContain('CONTEST_CONTENT');
  });

  it('exports force-dynamic in page.tsx and redirects on 401', async () => {
    const pageMod = await import('@/app/events/logo-contest/page');
    expect(pageMod.dynamic).toBe('force-dynamic');

    mocks.resolveLogoContestViewer.mockResolvedValue({ admin: null, member: null });
    mocks.getWorkspace.mockRejectedValue(
      new LogoContestError('Vui lòng đăng nhập để truy cập cuộc thi', 401, 'UNAUTHENTICATED'),
    );

    await expect(pageMod.default({})).rejects.toThrow(
      'REDIRECT:/dang-nhap?next=%2Fevents%2Flogo-contest',
    );
  });

  it('blocks alumni during active phases (403) without leaking contest or submission details in SSR HTML', async () => {
    const { default: LogoContestPage } = await import('@/app/events/logo-contest/page');
    mocks.resolveLogoContestViewer.mockResolvedValue({ admin: null, member: alumniMember });
    mocks.getWorkspace.mockRejectedValue(
      new LogoContestError('Hoạt động chỉ dành cho thành viên đang hoạt động', 403, 'ALUMNI_BLOCKED'),
    );

    const element = await LogoContestPage({});
    const html = renderToStaticMarkup(element);

    expect(html).toContain('Hoạt động chỉ dành cho thành viên đang hoạt động');
    expect(html).toContain('href="/su-kien"');
    expect(html).not.toContain('Biểu tượng Mạng Nơ-ron Xanh');
    expect(html).not.toContain('Logo Đỉnh Cao');
    expect(html).not.toContain('Đã chọn');
  });

  it('allows alumni to view the read-only archive when phase is published without titles or SVG download links', async () => {
    const { default: LogoContestPage } = await import('@/app/events/logo-contest/page');
    mocks.resolveLogoContestViewer.mockResolvedValue({ admin: null, member: alumniMember });
    const publishedWs = makePublishedWorkspace();
    publishedWs.gallerySubmissions[0].hasSvg = true;
    mocks.getWorkspace.mockResolvedValue(publishedWs);

    const element = await LogoContestPage({});
    const html = renderToStaticMarkup(element);

    expect(html).toContain('Cuộc thi Thiết kế Logo CLB UET AI');
    expect(html).toContain('Lưu trữ kết quả chính thức');
    expect(html).toContain('Trần Minh Khôi');
    expect(html).not.toContain('Biểu tượng Mạng Nơ-ron Xanh');
    expect(html).not.toContain('Bài nộp của tôi');
    expect(html).not.toContain('/api/events/logo-contest/submissions/');
  });

  it('hides published SVG download links and Vector column across all roles (member, BCN, Admin)', async () => {
    const { default: LogoContestPage } = await import('@/app/events/logo-contest/page');

    const memberPublishedWs = makePublishedWorkspace();
    memberPublishedWs.gallerySubmissions[0].hasSvg = true;
    mocks.resolveLogoContestViewer.mockResolvedValue({ admin: null, member: activeMember });
    mocks.getWorkspace.mockResolvedValue(memberPublishedWs);

    const memberHtml = renderToStaticMarkup(await LogoContestPage({}));
    expect(memberHtml).toContain('Trần Minh Khôi');
    expect(memberHtml).not.toContain('Biểu tượng Mạng Nơ-ron Xanh');
    expect(memberHtml).not.toContain('/api/events/logo-contest/submissions/');

    const bcnMember: CoreMemberSession = {
      ...activeMember,
      userId: 'member-bcn-1',
      fullName: 'Le BCN',
      isBcn: true,
      positionLabel: 'Trưởng ban Chuyên môn',
    };
    const bcnPublishedWs = makePublishedWorkspace();
    bcnPublishedWs.viewer.role = 'bcn';
    bcnPublishedWs.viewer.canOperate = false;
    bcnPublishedWs.gallerySubmissions[0].hasSvg = true;
    mocks.resolveLogoContestViewer.mockResolvedValue({ admin: null, member: bcnMember });
    mocks.getWorkspace.mockResolvedValue(bcnPublishedWs);

    const bcnHtml = renderToStaticMarkup(await LogoContestPage({}));
    expect(bcnHtml).not.toContain('/api/events/logo-contest/submissions/');

    const adminPublishedWs = makePublishedWorkspace();
    adminPublishedWs.viewer.role = 'admin';
    adminPublishedWs.viewer.canOperate = true;
    adminPublishedWs.gallerySubmissions[0].hasSvg = true;
    mocks.resolveLogoContestViewer.mockResolvedValue({ admin: activeAdmin, member: null });
    mocks.getWorkspace.mockResolvedValue(adminPublishedWs);

    const adminHtml = renderToStaticMarkup(await LogoContestPage({}));
    expect(adminHtml).not.toContain('/api/events/logo-contest/submissions/');
    expect(adminHtml).not.toContain('Tải tệp vector (.svg)');
    expect(adminHtml).not.toContain('>Vector<');
  });

  it('renders interactive contest workspace for active members without leaking titles or codes during voting', async () => {
    const { default: LogoContestPage } = await import('@/app/events/logo-contest/page');
    mocks.resolveLogoContestViewer.mockResolvedValue({ admin: null, member: activeMember });
    mocks.getWorkspace.mockResolvedValue(makeActiveMemberR1VotingWorkspace());

    const element = await LogoContestPage({});
    const html = renderToStaticMarkup(element);

    expect(html).toContain('Cuộc thi Thiết kế Logo CLB UET AI');
    expect(html).toContain('https://cdn.example.com/sub-1.webp');
    expect(html).not.toContain('Logo Đỉnh Cao');
    expect(html).not.toContain('#07');
    expect(html).toContain('Đã chọn 1/3 phiếu');
    expect(html).toContain('Bài nộp của tôi');
    expect(html).not.toContain('Điều hành cuộc thi');
    expect(html).not.toContain('Duyệt sơ loại');
    expect(html).not.toContain('/api/events/logo-contest/submissions/');
  });

  it('renders BCN R2 scoring view without Admin operation tabs or SVG download links and zero inline SVG rendering', async () => {
    const { default: LogoContestPage } = await import('@/app/events/logo-contest/page');
    const bcnMember: CoreMemberSession = {
      ...activeMember,
      userId: 'member-bcn-1',
      fullName: 'Le BCN',
      isBcn: true,
      positionLabel: 'Trưởng ban Chuyên môn',
    };
    const r2BcnWorkspace: LogoContestWorkspaceDTO = {
      contest: {
        id: 'contest-1',
        slug: 'logo-contest',
        title: 'Cuộc thi Thiết kế Logo CLB UET AI',
        description: 'Chung kết Vòng 2.',
        coreEventSlug: 'logo-contest-2026',
        prizeSummary: 'Giải Nhất 3.000.000đ',
        phase: 'r2_voting',
        phaseDeadlineAt: '2026-05-30T12:00:00.000Z',
        r2LockedAt: null,
        tiebreakEndsAt: null,
        tiebreakResolutionReason: null,
        finalistQuota: 5,
        winnerSubmissionId: null,
        publishedAt: null,
        finalSnapshot: null,
      },
      archivedSeasons: [],
      viewer: {
        role: 'bcn',
        canParticipate: true,
        canOperate: false,
        canVoteR1: false,
        r1VoteLimit: 5,
        r1VotesUsed: 0,
        canVoteR2: false,
        canScoreBcn: true,
        canVoteTiebreak: false,
      },
      mySubmissions: [],
      gallerySubmissions: [
        {
          id: 'sub-final-1',
          anonymousCode: '#02',
          title: 'Ngọn Hải Đăng AI',
          imageUrl: 'https://cdn.example.com/sub-final-1.webp',
          imageWidth: 1024,
          imageHeight: 1024,
          meaningText: 'Biểu tượng kết nối tri thức và công nghệ.',
          screeningStatus: 'approved',
          rejectionReason: null,
          r2Status: 'finalist',
          supplementStatus: 'submitted',
          supplementRevisionReason: null,
          hasSvg: true,
          isOwnSubmission: false,
          hasVoted: false,
          myBcnScore: 8.5,
          myBcnNote: 'Bố cục cân đối',
          isTiebreakCandidate: false,
          createdAt: '2026-05-10T00:00:00.000Z',
        },
      ],
      ops: null,
    };

    mocks.resolveLogoContestViewer.mockResolvedValue({ admin: null, member: bcnMember });
    mocks.getWorkspace.mockResolvedValue(r2BcnWorkspace);

    const element = await LogoContestPage({});
    const html = renderToStaticMarkup(element);

    expect(html).toContain('BCN chấm điểm chuyên môn thay vì bỏ phiếu Vòng 2');
    expect(html).not.toContain('Duyệt sơ loại');
    expect(html).not.toContain('Điều hành cuộc thi');
    expect(html).not.toContain('/api/events/logo-contest/submissions/');
    expect(html).toContain('src="https://cdn.example.com/sub-final-1.webp"');
    expect(html).not.toMatch(/<img[^>]*\.svg/i);
    expect(html).not.toMatch(/<iframe/i);
  });

  it('renders Round 1 Top 5/8 selection rules in r1_voting and Round 2 70/30 scoring guide (max 10.00) + Tie-break to regular members in r2_voting', async () => {
    const { default: LogoContestPage } = await import('@/app/events/logo-contest/page');

    const r1VotingWorkspace: LogoContestWorkspaceDTO = {
      contest: {
        id: 'contest-1',
        slug: 'logo-contest',
        title: 'Cuộc thi Thiết kế Logo CLB UET AI',
        description: 'Vòng 1.',
        coreEventSlug: null,
        prizeSummary: 'Giải thưởng',
        phase: 'r1_voting',
        phaseDeadlineAt: null,
        r2LockedAt: null,
        tiebreakEndsAt: null,
        tiebreakResolutionReason: null,
        finalistQuota: null,
        winnerSubmissionId: null,
        publishedAt: null,
        finalSnapshot: null,
      },
      archivedSeasons: [],
      viewer: {
        role: 'member',
        canParticipate: true,
        canOperate: false,
        canVoteR1: true,
        r1VoteLimit: 3,
        r1VotesUsed: 0,
        canVoteR2: false,
        canScoreBcn: false,
        canVoteTiebreak: false,
      },
      mySubmissions: [],
      gallerySubmissions: [],
      ops: null,
    };

    mocks.resolveLogoContestViewer.mockResolvedValue({ admin: null, member: activeMember });
    mocks.getWorkspace.mockResolvedValue(r1VotingWorkspace);

    const r1Html = renderToStaticMarkup(await LogoContestPage({}));
    expect(r1Html).toContain('Top 5 phương án');
    expect(r1Html).toContain('Top 8 phương án');

    const r2MemberWorkspace: LogoContestWorkspaceDTO = {
      ...r1VotingWorkspace,
      contest: {
        ...r1VotingWorkspace.contest,
        phase: 'r2_voting',
        finalistQuota: 5,
      },
      archivedSeasons: [],
      viewer: {
        role: 'member',
        canParticipate: true,
        canOperate: false,
        canVoteR1: false,
        r1VoteLimit: 3,
        r1VotesUsed: 0,
        canVoteR2: true,
        canScoreBcn: false,
        canVoteTiebreak: false,
      },
    };

    mocks.getWorkspace.mockResolvedValue(r2MemberWorkspace);
    const r2Html = renderToStaticMarkup(await LogoContestPage({}));
    expect(r2Html).toContain('Thang tối đa 10.00 điểm');
    expect(r2Html).toContain('0.7 × Điểm Vote + 0.3 × Điểm BCN');
    expect(r2Html).toContain('Tie-break 24 giờ');
  });
});
