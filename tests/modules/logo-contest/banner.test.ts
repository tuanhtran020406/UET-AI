import { describe, expect, it } from 'vitest';
import {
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

  it('shows draft banner to BCN and Admin with configuration CTA', () => {
    expect(
      resolveLogoContestBannerForViewer(
        { ...baseContest, phase: 'draft' },
        { member: bcnMember, admin: null },
      )?.ctaLabel,
    ).toBe('Cấu hình & Mở cuộc thi');

    expect(
      resolveLogoContestBannerForViewer(
        { ...baseContest, phase: 'draft' },
        { member: null, admin: adminSession },
      )?.ctaLabel,
    ).toBe('Cấu hình & Mở cuộc thi');
  });
});
