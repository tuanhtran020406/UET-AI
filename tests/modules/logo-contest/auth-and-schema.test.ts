import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockGetCoreAdminSession, mockGetCoreMemberSession } = vi.hoisted(() => ({
  mockGetCoreAdminSession: vi.fn(),
  mockGetCoreMemberSession: vi.fn(),
}));

vi.mock('@/modules/plugins', async () => {
  const actual = await vi.importActual<typeof import('@/modules/plugins')>('@/modules/plugins');
  return {
    ...actual,
    getCoreAdminSession: mockGetCoreAdminSession,
    getCoreMemberSession: mockGetCoreMemberSession,
  };
});

import type { CoreAdminSession, CoreMemberSession } from '@/modules/plugins';
import {
  assertCanOperateContest,
  assertCanParticipate,
  assertCanViewContest,
  assertNoSelfConflict,
  resolveLogoContestViewer,
  type LogoContestViewer,
} from '@/modules/logo-contest/auth';
import {
  CONTEST_PHASES,
  DEFAULT_CONTEST_SLUG,
  LogoContestError,
  MAX_SUBMISSIONS_PER_MEMBER,
  R1_BCN_VOTE_LIMIT,
  R1_MEMBER_VOTE_LIMIT,
  R2_MEMBER_VOTE_LIMIT,
  SCREENING_HARD_RULES,
  TIEBREAK_DURATION_MS,
  TIEBREAK_VOTE_LIMIT,
  bcnScoreSchema,
  contestConfigSchema,
  phaseActionSchema,
  screeningDecisionSchema,
  submissionTitleSchema,
  supplementMeaningSchema,
  supplementRevisionSchema,
  voteActionSchema,
  type ContestPhase,
} from '@/modules/logo-contest/types';

function makeMember(overrides: Partial<CoreMemberSession> = {}): CoreMemberSession {
  return {
    userId: '11111111-1111-4111-8111-111111111111',
    email: 'member@vnu.edu.vn',
    fullName: 'Nguyen Van A',
    role: 'member',
    status: 'active',
    isBcn: false,
    positionLabel: null,
    ...overrides,
  };
}

function makeAdmin(overrides: Partial<CoreAdminSession> = {}): CoreAdminSession {
  return {
    adminId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    username: 'rootadmin',
    isRoot: true,
    ...overrides,
  };
}

function makeViewer(overrides: Partial<LogoContestViewer> = {}): LogoContestViewer {
  return {
    admin: null,
    member: null,
    ...overrides,
  };
}

describe('0002_logo_contest.sql schema migration', () => {
  const migrationPath = path.resolve(
    process.cwd(),
    'supabase/migrations/0002_logo_contest.sql',
  );

  it('defines all 5 logo_contest_* tables, RLS deny-all policies, unique constraints, 9 phases, and seed', () => {
    expect(fs.existsSync(migrationPath)).toBe(true);
    const sql = fs.readFileSync(migrationPath, 'utf8');
    const normalized = sql.replace(/\s+/g, ' ').toLowerCase();

    const requiredTables = [
      'logo_contest_contests',
      'logo_contest_submissions',
      'logo_contest_votes',
      'logo_contest_bcn_scores',
      'logo_contest_audit_logs',
    ];

    for (const table of requiredTables) {
      expect(normalized).toContain(`create table if not exists public.${table}`);
      expect(normalized).toContain(`alter table public.${table} enable row level security`);
      expect(normalized).toContain(`on public.${table} for all to anon, authenticated using (false) with check (false)`);
    }

    expect(normalized).toContain('unique (contest_id, round, voter_member_id, submission_id)');
    expect(normalized).toContain(
      "create unique index if not exists idx_logo_contest_votes_single_round on public.logo_contest_votes (contest_id, round, voter_member_id) where round in ('r2', 'final_tiebreak')",
    );
    expect(normalized).toContain('unique (contest_id, submission_id, judge_member_id)');

    const phases: ContestPhase[] = [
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
    for (const phase of phases) {
      expect(normalized).toContain(`'${phase}'`);
    }

    expect(normalized).toContain("'logo-contest'");
    expect(normalized).toContain('to service_role');
    expect(normalized).toContain('from anon, authenticated');
  });
});

describe('logo-contest dual-session auth guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('resolveLogoContestViewer', () => {
    it('reads both Core sessions and degrades gracefully on reader error', async () => {
      const admin = makeAdmin();
      const member = makeMember({ isBcn: true });
      mockGetCoreAdminSession.mockResolvedValueOnce(admin);
      mockGetCoreMemberSession.mockResolvedValueOnce(member);

      await expect(resolveLogoContestViewer()).resolves.toEqual({ admin, member });

      mockGetCoreAdminSession.mockRejectedValueOnce(new Error('cookie read failed'));
      mockGetCoreMemberSession.mockResolvedValueOnce(member);

      await expect(resolveLogoContestViewer()).resolves.toEqual({ admin: null, member });
    });
  });

  describe('assertCanViewContest', () => {
    const prePublishedPhases: ContestPhase[] = [
      'draft',
      'r1_submission',
      'r1_voting',
      'r1_tiebreak',
      'r2_supplement',
      'r2_voting',
      'r2_locked',
      'final_tiebreak',
    ];

    it('rejects unauthenticated viewer with 401', () => {
      try {
        assertCanViewContest(makeViewer(), 'r1_voting');
        expect.unreachable('Expected 401 LogoContestError');
      } catch (err) {
        expect(err).toBeInstanceOf(LogoContestError);
        expect((err as LogoContestError).status).toBe(401);
      }
    });

    it('rejects locked member with 403 across phases', () => {
      const locked = makeViewer({ member: makeMember({ status: 'locked' }) });
      for (const phase of CONTEST_PHASES) {
        try {
          assertCanViewContest(locked, phase);
          expect.unreachable(`Expected 403 for locked member in ${phase}`);
        } catch (err) {
          expect(err).toBeInstanceOf(LogoContestError);
          expect((err as LogoContestError).status).toBe(403);
        }
      }
    });

    it('rejects alumni in all pre-published phases (403) and allows alumni in published phase', () => {
      const alumni = makeViewer({ member: makeMember({ status: 'alumni' }) });

      for (const phase of prePublishedPhases) {
        try {
          assertCanViewContest(alumni, phase);
          expect.unreachable(`Expected 403 for alumni in ${phase}`);
        } catch (err) {
          expect(err).toBeInstanceOf(LogoContestError);
          expect((err as LogoContestError).status).toBe(403);
        }
      }

      expect(() => assertCanViewContest(alumni, 'published')).not.toThrow();
    });

    it('allows active member, active BCN, and admin in all phases', () => {
      const viewers: LogoContestViewer[] = [
        makeViewer({ member: makeMember({ status: 'active', isBcn: false }) }),
        makeViewer({ member: makeMember({ status: 'active', isBcn: true }) }),
        makeViewer({ admin: makeAdmin() }),
      ];

      for (const viewer of viewers) {
        for (const phase of CONTEST_PHASES) {
          expect(() => assertCanViewContest(viewer, phase)).not.toThrow();
        }
      }
    });
  });

  describe('assertCanParticipate', () => {
    it('allows active member, active BCN, and dual-session admin + active member', () => {
      const member = makeMember({ status: 'active', isBcn: false });
      const bcn = makeMember({ userId: 'bcn-1', status: 'active', isBcn: true });
      const admin = makeAdmin();

      expect(assertCanParticipate(makeViewer({ member }))).toEqual(member);
      expect(assertCanParticipate(makeViewer({ member: bcn }))).toEqual(bcn);
      expect(assertCanParticipate(makeViewer({ admin, member }))).toEqual(member);
    });

    it('rejects unauthenticated (401), admin-only (403), alumni (403), and locked (403)', () => {
      try {
        assertCanParticipate(makeViewer());
        expect.unreachable('Expected 401');
      } catch (err) {
        expect(err).toBeInstanceOf(LogoContestError);
        expect((err as LogoContestError).status).toBe(401);
      }

      const forbiddenViewers: LogoContestViewer[] = [
        makeViewer({ admin: makeAdmin() }),
        makeViewer({ member: makeMember({ status: 'alumni' }) }),
        makeViewer({ member: makeMember({ status: 'locked' }) }),
        makeViewer({ admin: makeAdmin(), member: makeMember({ status: 'alumni' }) }),
      ];

      for (const viewer of forbiddenViewers) {
        try {
          assertCanParticipate(viewer);
          expect.unreachable('Expected 403');
        } catch (err) {
          expect(err).toBeInstanceOf(LogoContestError);
          expect((err as LogoContestError).status).toBe(403);
        }
      }
    });
  });

  describe('assertCanOperateContest', () => {
    it('allows active BCN, admin-only, and dual-session admin + active member (preserving memberUserId)', () => {
      const bcnMember = makeMember({
        userId: '22222222-2222-4222-8222-222222222222',
        status: 'active',
        isBcn: true,
        positionLabel: 'Chủ nhiệm CLB',
      });
      const bcnOp = assertCanOperateContest(makeViewer({ member: bcnMember }));
      expect(bcnOp.actorType).toBe('bcn');
      expect(bcnOp.actorId).toBe(bcnMember.userId);
      expect(bcnOp.memberUserId).toBe(bcnMember.userId);

      const admin = makeAdmin();
      const adminOnlyOp = assertCanOperateContest(makeViewer({ admin }));
      expect(adminOnlyOp.actorType).toBe('admin');
      expect(adminOnlyOp.actorId).toBe(admin.adminId);
      expect(adminOnlyOp.memberUserId).toBeNull();

      const activeMember = makeMember({
        userId: '33333333-3333-4333-8333-333333333333',
        status: 'active',
        isBcn: false,
      });
      const dualOp = assertCanOperateContest(makeViewer({ admin, member: activeMember }));
      expect(dualOp.actorType).toBe('admin');
      expect(dualOp.actorId).toBe(admin.adminId);
      expect(dualOp.memberUserId).toBe(activeMember.userId);
    });

    it('rejects unauthenticated (401), active non-BCN member/editor (403), alumni BCN (403), locked BCN (403)', () => {
      try {
        assertCanOperateContest(makeViewer());
        expect.unreachable('Expected 401');
      } catch (err) {
        expect(err).toBeInstanceOf(LogoContestError);
        expect((err as LogoContestError).status).toBe(401);
      }

      const forbidden: LogoContestViewer[] = [
        makeViewer({ member: makeMember({ role: 'member', status: 'active', isBcn: false }) }),
        makeViewer({ member: makeMember({ role: 'editor', status: 'active', isBcn: false }) }),
        makeViewer({ member: makeMember({ role: 'member', status: 'alumni', isBcn: true }) }),
        makeViewer({ member: makeMember({ role: 'member', status: 'locked', isBcn: true }) }),
      ];

      for (const viewer of forbidden) {
        try {
          assertCanOperateContest(viewer);
          expect.unreachable('Expected 403');
        } catch (err) {
          expect(err).toBeInstanceOf(LogoContestError);
          expect((err as LogoContestError).status).toBe(403);
        }
      }
    });
  });

  describe('assertNoSelfConflict', () => {
    it('throws 403 when viewer.member.userId is in targetAuthorMemberIds even if viewer.admin !== null', () => {
      const ownId = '44444444-4444-4444-8444-444444444444';
      const dualViewer = makeViewer({
        admin: makeAdmin(),
        member: makeMember({ userId: ownId, isBcn: true }),
      });

      try {
        assertNoSelfConflict(dualViewer, ['other-id', ownId], 'Bài của bạn — thành viên BCN khác sẽ duyệt');
        expect.unreachable('Expected 403 self-conflict');
      } catch (err) {
        expect(err).toBeInstanceOf(LogoContestError);
        expect((err as LogoContestError).status).toBe(403);
        expect((err as LogoContestError).message).toBe('Bài của bạn — thành viên BCN khác sẽ duyệt');
      }
    });

    it('passes for pure admin-only (member === null) or non-matching member.userId', () => {
      expect(() =>
        assertNoSelfConflict(makeViewer({ admin: makeAdmin(), member: null }), ['author-1']),
      ).not.toThrow();

      expect(() =>
        assertNoSelfConflict(
          makeViewer({ member: makeMember({ userId: 'bcn-1', isBcn: true }) }),
          ['author-1', 'author-2'],
        ),
      ).not.toThrow();
    });
  });
});

describe('logo-contest domain constants & Zod schemas', () => {
  it('exposes spec constants and 5 hard screening rules', () => {
    expect(DEFAULT_CONTEST_SLUG).toBe('logo-contest');
    expect(MAX_SUBMISSIONS_PER_MEMBER).toBe(3);
    expect(R1_MEMBER_VOTE_LIMIT).toBe(3);
    expect(R1_BCN_VOTE_LIMIT).toBe(5);
    expect(R2_MEMBER_VOTE_LIMIT).toBe(1);
    expect(TIEBREAK_VOTE_LIMIT).toBe(1);
    expect(TIEBREAK_DURATION_MS).toBe(24 * 60 * 60 * 1000);
    expect(CONTEST_PHASES).toHaveLength(9);
    expect(SCREENING_HARD_RULES).toHaveLength(5);
  });

  it('validates bcnScoreSchema with 0..10 and at most 1 decimal place', () => {
    for (const valid of [0, 7.5, 8.3, 10]) {
      expect(bcnScoreSchema.safeParse({ score: valid }).success).toBe(true);
    }

    for (const invalid of [-0.1, 10.1, 7.25]) {
      expect(bcnScoreSchema.safeParse({ score: invalid }).success).toBe(false);
    }
  });

  it('validates screeningDecisionSchema requiring rejectionReason (5-500 chars) on rejected', () => {
    expect(screeningDecisionSchema.safeParse({ decision: 'approved' }).success).toBe(true);
    expect(
      screeningDecisionSchema.safeParse({
        decision: 'rejected',
        rejectionReason: 'Dính watermark của công cụ AI',
      }).success,
    ).toBe(true);

    expect(screeningDecisionSchema.safeParse({ decision: 'rejected' }).success).toBe(false);
    expect(
      screeningDecisionSchema.safeParse({ decision: 'rejected', rejectionReason: 'ngắn' }).success,
    ).toBe(false);
    expect(
      screeningDecisionSchema.safeParse({
        decision: 'rejected',
        rejectionReason: 'x'.repeat(501),
      }).success,
    ).toBe(false);
  });

  it('validates supplementMeaningSchema (20-3000 chars) and other input schemas', () => {
    expect(supplementMeaningSchema.safeParse('a'.repeat(20)).success).toBe(true);
    expect(supplementMeaningSchema.safeParse('a'.repeat(3000)).success).toBe(true);
    expect(supplementMeaningSchema.safeParse('a'.repeat(19)).success).toBe(false);
    expect(supplementMeaningSchema.safeParse('a'.repeat(3001)).success).toBe(false);

    expect(submissionTitleSchema.safeParse('Logo UET').success).toBe(true);
    expect(submissionTitleSchema.safeParse('ab').success).toBe(false);
    expect(submissionTitleSchema.safeParse('a'.repeat(101)).success).toBe(false);

    expect(supplementRevisionSchema.safeParse({ reason: 'SVG bị lỗi font chữ' }).success).toBe(true);
    expect(supplementRevisionSchema.safeParse({ reason: 'lỗi' }).success).toBe(false);

    expect(
      contestConfigSchema.safeParse({
        title: 'Cuộc thi Logo UET AI',
        description: 'Mô tả ngắn',
        coreEventSlug: 'cuoc-thi-logo',
        prizeSummary: '100.000đ và Giấy chứng nhận',
        phaseDeadlineAt: null,
      }).success,
    ).toBe(true);

    expect(
      voteActionSchema.safeParse({ submissionId: '11111111-1111-4111-8111-111111111111' }).success,
    ).toBe(true);
    expect(phaseActionSchema.safeParse({ action: 'advance_phase' }).success).toBe(true);
  });
});
