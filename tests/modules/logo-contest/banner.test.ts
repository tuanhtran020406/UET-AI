import { describe, expect, it } from 'vitest';
import {
  mapPublishedContestsToInternalEvents,
  resolveLogoContestBannerForViewer,
  type ContestBannerSource,
} from '@/modules/logo-contest/banner';
import type { ContestPhase } from '@/modules/logo-contest/types';
import type { CoreAdminSession, CoreMemberSession } from '@/modules/plugins';

const baseContest: ContestBannerSource = {
  slug: 'logo-contest',
  title: 'Cuộc thi Thiết kế Logo CLB UET AI',
  description: 'Thiết kế logo chính thức cho CLB.',
  prize_summary: 'Logo chính thức CLB UET AI, 200.000đ và Giấy chứng nhận',
  phase: 'r1_submission',
  phase_deadline_at: '2026-12-09T16:59:00.000Z',
  tiebreak_ends_at: null,
};

const activeMember: CoreMemberSession = {
  userId: 'member-1',
  email: 'member@vnu.edu.vn',
  fullName: 'Nguyen Active',
  role: 'member',
  status: 'active',
  isBcn: false,
  positionLabel: null,
};

const bcnMember: CoreMemberSession = {
  ...activeMember,
  userId: 'bcn-1',
  isBcn: true,
  positionLabel: 'Chủ nhiệm',
};

const alumniMember: CoreMemberSession = {
  ...activeMember,
  userId: 'alumni-1',
  status: 'alumni',
};

const lockedMember: CoreMemberSession = {
  ...activeMember,
  userId: 'locked-1',
  status: 'locked',
};

const adminSession: CoreAdminSession = {
  adminId: 'admin-1',
  username: 'rootadmin',
  isRoot: true,
};

const ALL_PHASES: ContestPhase[] = [
  'draft',
  'r1_submission',
  'r1_voting',
  'r1_tiebreak',
  'r2_supplement',
  'r2_voting',
  'r2_locked',
  'final_tiebreak',
  'published',
];

describe('resolveLogoContestBannerForViewer', () => {
  it('hides banner completely for guests and locked members across all phases', () => {
    for (const phase of ALL_PHASES) {
      const contest = { ...baseContest, phase };
      expect(
        resolveLogoContestBannerForViewer(contest, { member: null, admin: null }),
      ).toBeNull();
      expect(
        resolveLogoContestBannerForViewer(contest, { member: lockedMember, admin: null }),
      ).toBeNull();
    }
  });

  it('hides active phases from alumni and shows published archive CTA only on published', () => {
    for (const phase of ALL_PHASES.filter((p) => p !== 'published')) {
      expect(
        resolveLogoContestBannerForViewer(
          { ...baseContest, phase },
          { member: alumniMember, admin: null },
        ),
      ).toBeNull();
    }

    const publishedBanner = resolveLogoContestBannerForViewer(
      { ...baseContest, phase: 'published' },
      { member: alumniMember, admin: null },
    );
    expect(publishedBanner).not.toBeNull();
    expect(publishedBanner?.ctaLabel).toBe('Xem kết quả & Lưu trữ');
    expect(publishedBanner?.deadlineIso).toBeNull();
    expect(publishedBanner?.href).toBe('/events/logo-contest');
  });

  it('hides draft from regular active members and shows context-aware CTAs for active phases', () => {
    expect(
      resolveLogoContestBannerForViewer(
        { ...baseContest, phase: 'draft' },
        { member: activeMember, admin: null },
      ),
    ).toBeNull();

    expect(
      resolveLogoContestBannerForViewer(
        { ...baseContest, phase: 'r1_submission' },
        { member: activeMember, admin: null },
      )?.ctaLabel,
    ).toBe('Nộp bài dự thi ngay');

    expect(
      resolveLogoContestBannerForViewer(
        { ...baseContest, phase: 'r1_voting' },
        { member: activeMember, admin: null },
      )?.ctaLabel,
    ).toBe('Bình chọn Vòng 1 ngay');

    expect(
      resolveLogoContestBannerForViewer(
        { ...baseContest, phase: 'r2_voting' },
        { member: activeMember, admin: null },
      )?.ctaLabel,
    ).toBe('Vào Chung kết Vòng 2');

    const tiebreakBanner = resolveLogoContestBannerForViewer(
      {
        ...baseContest,
        phase: 'final_tiebreak',
        tiebreak_ends_at: '2026-12-12T10:00:00.000Z',
      },
      { member: activeMember, admin: null },
    );
    expect(tiebreakBanner?.ctaLabel).toBe('Bình chọn Tie-break 24h');
    expect(tiebreakBanner?.deadlineIso).toBe('2026-12-12T10:00:00.000Z');
  });

  it('hides draft banner from BCN and shows draft banner strictly to Admin with configuration CTA', () => {
    expect(
      resolveLogoContestBannerForViewer(
        { ...baseContest, phase: 'draft' },
        { member: bcnMember, admin: null },
      ),
    ).toBeNull();

    expect(
      resolveLogoContestBannerForViewer(
        { ...baseContest, phase: 'draft' },
        { member: null, admin: adminSession },
      )?.ctaLabel,
    ).toBe('Cấu hình & Mở cuộc thi');
  });
});

describe('mapPublishedContestsToInternalEvents', () => {
  it('maps published seasons to ended internal EventSummaryDto cards pointing to ket-qua recap', () => {
    const events = mapPublishedContestsToInternalEvents([
      {
        id: 'contest-old',
        slug: 'logo-contest-2026-12-08',
        title: 'Cuộc thi Thiết kế Logo CLB UET AI Mùa 1',
        published_at: '2026-12-08T10:30:00.000Z',
        finalist_quota: 5,
        final_snapshot_json: {
          winnerSubmissionId: 'sub-1',
          publishedAt: '2026-12-08T10:30:00.000Z',
          tiebreakUsed: false,
          tiebreakResolutionReason: null,
          standings: [
            {
              submissionId: 'sub-1',
              anonymousCode: '#03',
              title: 'Phương án dự thi',
              authorMemberId: 'm-1',
              authorName: 'Nguyễn Minh A',
              imageRef: 'internal/logo.webp',
              meaningText: 'Ý nghĩa...',
              r1VoteCount: 15,
              r2Status: 'finalist',
              r2RankOrder: 1,
              r2VoteCount: 20,
              r2VoteScore: 10,
              r2BcnCount: 4,
              r2BcnScore: 9.2,
              r2TotalScore: 9.76,
              tiebreakVoteCount: 0,
              isWinner: true,
            },
            {
              submissionId: 'sub-2',
              anonymousCode: '#01',
              title: 'Phương án dự thi',
              authorMemberId: 'm-2',
              authorName: 'Trần Văn B',
              imageRef: 'internal/logo2.webp',
              meaningText: 'Ý nghĩa 2...',
              r1VoteCount: 12,
              r2Status: 'finalist',
              r2RankOrder: 2,
              r2VoteCount: 12,
              r2VoteScore: 6,
              r2BcnCount: 4,
              r2BcnScore: 8.5,
              r2TotalScore: 6.75,
              tiebreakVoteCount: 0,
              isWinner: false,
            },
          ],
        },
      },
    ]);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      slug: 'logo-contest-2026-12-08',
      href: '/events/logo-contest/ket-qua/logo-contest-2026-12-08',
      visibility: 'internal',
      lifecycleStatus: 'ended',
      timeBadge: 'Đã kết thúc',
      startAt: '2026-12-08T10:30:00.000Z',
    });
    expect(events[0].summary).toContain('Quán quân: Nguyễn Minh A');
    expect(events[0].summary).toContain('Top 2');
  });
});
