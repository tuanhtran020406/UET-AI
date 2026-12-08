import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import type { CoreAdminSession, CoreMemberSession } from '@/modules/auth/types';
import type { LogoContestViewer } from '@/modules/logo-contest/auth';
import {
  createLogoContestService,
  type LogoContestService,
} from '@/modules/logo-contest/service';
import type { LogoContestRepo } from '@/modules/logo-contest/repository';
import {
  DEFAULT_CONTEST_SLUG,
  LogoContestError,
  TIEBREAK_DURATION_MS,
  type AuditLogRow,
  type BcnScoreRow,
  type ContestRow,
  type PublishedSubmissionDTO,
  type SubmissionRow,
  type VoteRound,
  type VoteRow,
} from '@/modules/logo-contest/types';
import type { StorageAdminLike, StorageBucket } from '@/modules/media/storage';

function makeMember(overrides: Partial<CoreMemberSession> = {}): CoreMemberSession {
  const userId = overrides.userId ?? randomUUID();
  return {
    userId,
    email: `${userId.slice(0, 8)}@vnu.edu.vn`,
    fullName: `Member ${userId.slice(0, 6)}`,
    role: 'member',
    status: 'active',
    isBcn: false,
    positionLabel: null,
    ...overrides,
  };
}

function makeAdmin(overrides: Partial<CoreAdminSession> = {}): CoreAdminSession {
  return {
    adminId: overrides.adminId ?? randomUUID(),
    username: overrides.username ?? 'rootadmin',
    isRoot: overrides.isRoot ?? true,
    ...overrides,
  };
}

function asViewer(
  member: CoreMemberSession | null,
  admin: CoreAdminSession | null = null,
): LogoContestViewer {
  return { member, admin };
}

async function createValidSquarePng(rgb: { r: number; g: number; b: number } = { r: 20, g: 100, b: 220 }): Promise<Buffer> {
  return sharp({
    create: {
      width: 1024,
      height: 1024,
      channels: 3,
      background: rgb,
    },
  })
    .png()
    .toBuffer();
}

function createValidSvg(label = 'UET AI'): Buffer {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#2563eb"/><text x="50" y="55">${label}</text></svg>`,
    'utf8',
  );
}

function createInMemoryStorageMock(): {
  storage: StorageAdminLike;
  buckets: Record<StorageBucket, Map<string, Buffer>>;
  removedPaths: string[];
} {
  const buckets: Record<StorageBucket, Map<string, Buffer>> = {
    'public-media': new Map(),
    'internal-media': new Map(),
  };
  const removedPaths: string[] = [];

  const storage: StorageAdminLike = {
    from(bucket: StorageBucket) {
      return {
        async upload(path: string, body: Buffer | Uint8Array) {
          buckets[bucket].set(path, Buffer.from(body));
          return { data: { path }, error: null };
        },
        async download(path: string) {
          const data = buckets[bucket].get(path);
          if (!data) {
            return { data: null, error: { message: 'Not found' } };
          }
          return { data, error: null };
        },
        async remove(paths: string[]) {
          for (const p of paths) {
            buckets[bucket].delete(p);
            removedPaths.push(p);
          }
          return { data: [], error: null };
        },
        getPublicUrl(path: string) {
          return { data: { publicUrl: `https://public.local/${bucket}/${path}` } };
        },
        async createSignedUrl(path: string) {
          return {
            data: { signedUrl: `https://signed.local/${bucket}/${path}` },
            error: null,
          };
        },
        async createSignedUrls(paths: string[]) {
          return {
            data: paths.map((p) => ({
              path: p,
              signedUrl: `https://signed.local/${bucket}/${p}`,
              error: null,
            })),
            error: null,
          };
        },
      };
    },
  };

  return { storage, buckets, removedPaths };
}

function createInMemoryContestRepo(
  members: CoreMemberSession[],
  nowFn: () => Date,
): {
  repo: LogoContestRepo;
  contests: Map<string, ContestRow>;
  submissions: Map<string, SubmissionRow>;
  votes: Map<string, VoteRow>;
  bcnScores: Map<string, BcnScoreRow>;
  auditLogs: AuditLogRow[];
} {
  const contests = new Map<string, ContestRow>();
  const submissions = new Map<string, SubmissionRow>();
  const votes = new Map<string, VoteRow>();
  const bcnScores = new Map<string, BcnScoreRow>();
  const auditLogs: AuditLogRow[] = [];

  const defaultContestId = randomUUID();
  const initialNow = nowFn().toISOString();
  contests.set(DEFAULT_CONTEST_SLUG, {
    id: defaultContestId,
    slug: DEFAULT_CONTEST_SLUG,
    title: 'Cuộc thi Thiết kế Logo CLB UET AI',
    description: 'Thiết kế nhận diện chính thức cho CLB UET AI.',
    core_event_slug: null,
    prize_summary: 'Logo chính thức CLB UET AI, 100.000đ và Giấy chứng nhận',
    phase: 'draft',
    phase_deadline_at: null,
    r2_locked_at: null,
    tiebreak_ends_at: null,
    tiebreak_resolution_reason: null,
    finalist_quota: null,
    winner_submission_id: null,
    published_at: null,
    final_snapshot_json: null,
    created_at: initialNow,
    updated_at: initialNow,
  });

  const findContestById = (id: string): ContestRow | null => {
    for (const c of contests.values()) {
      if (c.id === id) return { ...c };
    }
    return null;
  };

  const repo: LogoContestRepo = {
    async findContestBySlug(slug: string) {
      const found = contests.get(slug);
      return found ? { ...found } : null;
    },

    async listPublishedContests() {
      return [...contests.values()]
        .filter((c) => c.phase === 'published')
        .sort((a, b) => (b.published_at ?? '').localeCompare(a.published_at ?? ''))
        .map((c) => ({
          id: c.id,
          slug: c.slug,
          title: c.title,
          published_at: c.published_at,
        }));
    },

    async createContest(input) {
      const ts = nowFn().toISOString();
      const created: ContestRow = {
        id: randomUUID(),
        slug: input.slug,
        title: input.title,
        description: input.description,
        core_event_slug: null,
        prize_summary: input.prize_summary,
        phase: input.phase,
        phase_deadline_at: null,
        r2_locked_at: null,
        tiebreak_ends_at: null,
        tiebreak_resolution_reason: null,
        finalist_quota: null,
        winner_submission_id: null,
        published_at: null,
        final_snapshot_json: null,
        created_at: ts,
        updated_at: ts,
      };
      contests.set(created.slug, created);
      return { ...created };
    },

    async updateContestSlug(contestId, newSlug) {
      const existing = findContestById(contestId);
      if (!existing) {
        throw new Error('Contest not found');
      }
      contests.delete(existing.slug);
      const updated: ContestRow = {
        ...existing,
        slug: newSlug,
        updated_at: nowFn().toISOString(),
      };
      contests.set(updated.slug, updated);
      return { ...updated };
    },

    async updateContest(contestId, patch) {
      const existing = findContestById(contestId);
      if (!existing) {
        throw new Error('Contest not found');
      }
      const updated: ContestRow = {
        ...existing,
        ...patch,
        updated_at: nowFn().toISOString(),
      };
      contests.set(updated.slug, updated);
      return { ...updated };
    },

    async updateContestIfPhase(contestId, expectedPhase, patch) {
      const existing = findContestById(contestId);
      if (!existing || existing.phase !== expectedPhase) {
        return null;
      }
      const updated: ContestRow = {
        ...existing,
        ...patch,
        updated_at: nowFn().toISOString(),
      };
      contests.set(updated.slug, updated);
      return { ...updated };
    },

    async listSubmissions(contestId, opts) {
      const includeDeleted = opts?.includeDeleted ?? false;
      return [...submissions.values()]
        .filter((s) => s.contest_id === contestId && (includeDeleted || s.deleted_at === null))
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((s) => ({ ...s }));
    },

    async findSubmissionById(contestId, submissionId) {
      const row = submissions.get(submissionId);
      if (!row || row.contest_id !== contestId || row.deleted_at !== null) {
        return null;
      }
      return { ...row };
    },

    async countMemberSubmissions(contestId, authorMemberId) {
      let count = 0;
      for (const s of submissions.values()) {
        if (
          s.contest_id === contestId &&
          s.author_member_id === authorMemberId &&
          s.deleted_at === null
        ) {
          count += 1;
        }
      }
      return count;
    },

    async createSubmission(input) {
      const ts = nowFn().toISOString();
      const row: SubmissionRow = {
        id: randomUUID(),
        contest_id: input.contest_id,
        author_member_id: input.author_member_id,
        title: input.title,
        image_ref: input.image_ref,
        image_width: input.image_width,
        image_height: input.image_height,
        screening_status: 'pending',
        rejection_reason: null,
        screened_by_label: null,
        screened_at: null,
        anonymous_code: null,
        r1_vote_count: 0,
        r2_status: 'none',
        r2_rank_order: null,
        meaning_text: null,
        svg_file_ref: null,
        svg_uploaded_at: null,
        supplement_status: 'pending',
        supplement_revision_reason: null,
        is_tiebreak_candidate: false,
        r2_vote_count: 0,
        r2_vote_score: null,
        r2_bcn_count: 0,
        r2_bcn_score: null,
        r2_total_score: null,
        tiebreak_vote_count: 0,
        deleted_at: null,
        created_at: ts,
        updated_at: ts,
      };
      submissions.set(row.id, row);
      return { ...row };
    },

    async updateSubmission(contestId, submissionId, patch) {
      const row = submissions.get(submissionId);
      if (!row || row.contest_id !== contestId) {
        throw new Error('Submission not found');
      }
      const updated: SubmissionRow = {
        ...row,
        ...patch,
        updated_at: nowFn().toISOString(),
      };
      submissions.set(submissionId, updated);
      return { ...updated };
    },

    async updateSubmissionsBulk(contestId, updates) {
      const ts = nowFn().toISOString();
      for (const { id, patch } of updates) {
        const row = submissions.get(id);
        if (!row || row.contest_id !== contestId) {
          throw new Error(`Submission not found: ${id}`);
        }
        submissions.set(id, {
          ...row,
          ...patch,
          updated_at: ts,
        });
      }
    },

    async listVotes(contestId, round: VoteRound, voterMemberId?: string) {
      return [...votes.values()]
        .filter(
          (v) =>
            v.contest_id === contestId &&
            v.round === round &&
            (voterMemberId === undefined || v.voter_member_id === voterMemberId),
        )
        .map((v) => ({ ...v }));
    },

    async insertVote(input) {
      const duplicate = [...votes.values()].find(
        (v) =>
          v.contest_id === input.contest_id &&
          v.round === input.round &&
          v.voter_member_id === input.voter_member_id &&
          (v.submission_id === input.submission_id ||
            input.round === 'r2' ||
            input.round === 'final_tiebreak'),
      );
      if (duplicate) {
        throw new Error('Duplicate vote');
      }
      const row: VoteRow = {
        id: randomUUID(),
        contest_id: input.contest_id,
        round: input.round,
        voter_member_id: input.voter_member_id,
        submission_id: input.submission_id,
        created_at: nowFn().toISOString(),
      };
      votes.set(row.id, row);
      return { ...row };
    },

    async deleteVote(contestId, voteId) {
      const existing = votes.get(voteId);
      if (existing && existing.contest_id === contestId) {
        votes.delete(voteId);
      }
    },

    async listBcnScores(contestId) {
      return [...bcnScores.values()]
        .filter((s) => s.contest_id === contestId)
        .map((s) => ({ ...s }));
    },

    async upsertBcnScore(input) {
      const key = `${input.contest_id}:${input.submission_id}:${input.judge_member_id}`;
      const existing = bcnScores.get(key);
      const ts = nowFn().toISOString();
      const row: BcnScoreRow = {
        id: existing?.id ?? randomUUID(),
        contest_id: input.contest_id,
        submission_id: input.submission_id,
        judge_member_id: input.judge_member_id,
        score: input.score,
        note: input.note,
        created_at: existing?.created_at ?? ts,
        updated_at: ts,
      };
      bcnScores.set(key, row);
      return { ...row };
    },

    async listAuditLogs(contestId, limit = 50) {
      return auditLogs
        .filter((a) => a.contest_id === contestId)
        .slice()
        .reverse()
        .slice(0, limit)
        .map((a) => ({ ...a }));
    },

    async insertAuditLog(input) {
      const row: AuditLogRow = {
        id: randomUUID(),
        contest_id: input.contest_id,
        actor_type: input.actor_type,
        actor_id: input.actor_id,
        actor_label: input.actor_label,
        action: input.action,
        target_submission_id: input.target_submission_id ?? null,
        details_json: input.details_json,
        created_at: nowFn().toISOString(),
      };
      auditLogs.push(row);
      return { ...row };
    },

    async countActiveBcnJudges() {
      return members.filter((m) => m.status === 'active' && m.isBcn).length;
    },

    async findMemberNamesByIds(memberIds) {
      const map = new Map<string, string>();
      for (const m of members) {
        if (memberIds.includes(m.userId)) {
          map.set(m.userId, m.fullName || m.email);
        }
      }
      return map;
    },
  };

  return { repo, contests, submissions, votes, bcnScores, auditLogs };
}

function setupHarness() {
  let clock = new Date('2026-12-02T09:00:00.000Z');
  const advanceTime = (ms: number) => {
    clock = new Date(clock.getTime() + ms);
  };

  const bcn1 = makeMember({
    userId: '11111111-1111-4111-8111-111111111111',
    fullName: 'Nguyen Van BCN One',
    email: 'bcn1@vnu.edu.vn',
    isBcn: true,
    positionLabel: 'Chủ nhiệm',
  });
  const bcn2 = makeMember({
    userId: '22222222-2222-4222-8222-222222222222',
    fullName: 'Tran Thi BCN Two',
    email: 'bcn2@vnu.edu.vn',
    isBcn: true,
    positionLabel: 'Phó Chủ nhiệm',
  });
  const regularMembers = Array.from({ length: 8 }, (_, idx) =>
    makeMember({
      userId: `33333333-3333-4333-8333-33333333330${idx + 1}`,
      fullName: `Secret Author ${idx + 1}`,
      email: `author${idx + 1}@vnu.edu.vn`,
    }),
  );
  const alumni = makeMember({
    userId: '44444444-4444-4444-8444-444444444444',
    fullName: 'Le Van Alumni',
    email: 'alumni@vnu.edu.vn',
    status: 'alumni',
  });
  const admin = makeAdmin({ username: 'tech-admin' });

  const allMembers = [bcn1, bcn2, ...regularMembers, alumni];
  const { repo, contests, submissions, votes, bcnScores, auditLogs } =
    createInMemoryContestRepo(allMembers, () => clock);
  const { storage, buckets, removedPaths } = createInMemoryStorageMock();

  const service: LogoContestService = createLogoContestService({
    repo,
    storage,
    now: () => clock,
    randomInt: (max: number) => (max > 1 ? 1 : 0),
  });

  return {
    service,
    repo,
    contests,
    submissions,
    votes,
    bcnScores,
    auditLogs,
    storage,
    buckets,
    removedPaths,
    bcn1,
    bcn2,
    regularMembers,
    alumni,
    admin,
    advanceTime,
    getNow: () => clock,
  };
}

async function expectContestError(
  promise: Promise<unknown>,
  expectedStatus: 400 | 401 | 403 | 404 | 409,
  expectedCode?: string,
) {
  let caught: unknown;
  try {
    await promise;
  } catch (err) {
    caught = err;
  }
  expect(caught).toBeInstanceOf(LogoContestError);
  const err = caught as LogoContestError;
  expect(err.status).toBe(expectedStatus);
  if (expectedCode) {
    expect(err.code).toBe(expectedCode);
  }
  return err;
}

function assertZeroAuthorLeakage(
  serialized: string,
  authors: CoreMemberSession[],
  submissions: SubmissionRow[],
) {
  for (const author of authors) {
    expect(serialized).not.toContain(author.userId);
    expect(serialized).not.toContain(author.fullName);
    expect(serialized).not.toContain(author.email);
  }
  for (const sub of submissions) {
    if (sub.svg_file_ref) {
      expect(serialized).not.toContain(sub.svg_file_ref);
    }
  }
  expect(serialized).not.toContain('author_member_id');
  expect(serialized).not.toContain('authorMemberId');
  expect(serialized).not.toContain('authorName');
  expect(serialized).not.toContain('authorEmail');
}

describe('LogoContestService full 9-phase workflow & security invariants', () => {
  it('1. enforces submission quota, screening, dual-session self-conflict, resubmission & delete slot recovery', async () => {
    const h = setupHarness();
    const png = await createValidSquarePng();
    const m1 = h.regularMembers[0];

    // Pure BCN member cannot operate/configure contest (403 ADMIN_REQUIRED)
    await expectContestError(
      h.service.updateConfig(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1), {
        title: 'Unauthorized BCN Update',
        description: 'Mô tả',
        prizeSummary: 'Giải thưởng',
      }),
      403,
      'ADMIN_REQUIRED',
    );

    // Config update by Admin normalizes whitespace-only coreEventSlug to null
    const updatedConfig = await h.service.updateConfig(
      DEFAULT_CONTEST_SLUG,
      asViewer(null, h.admin),
      {
        title: 'Cuộc thi Logo UET AI 2026',
        description: 'Mô tả cuộc thi',
        coreEventSlug: '   ',
        prizeSummary: 'Logo chính thức CLB UET AI, giấy chứng nhận và nhiều phần thưởng hấp dẫn khác',
      },
    );
    expect(updatedConfig.coreEventSlug).toBeNull();

    // Advance draft -> r1_submission
    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r1_submission',
    });

    // Alumni & admin-only cannot submit (403)
    await expectContestError(
      h.service.createSubmission(DEFAULT_CONTEST_SLUG, asViewer(h.alumni), {
        title: 'Alumni Logo',
        fileBuffer: png,
      }),
      403,
    );
    await expectContestError(
      h.service.createSubmission(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
        title: 'Admin Logo',
        fileBuffer: png,
      }),
      403,
      'ADMIN_PARTICIPATION_FORBIDDEN',
    );

    // Active member submits 3 entries -> 4th rejected 400
    const s1 = await h.service.createSubmission(DEFAULT_CONTEST_SLUG, asViewer(m1), {
      title: 'Phương án 1',
      fileBuffer: png,
    });
    const s2 = await h.service.createSubmission(DEFAULT_CONTEST_SLUG, asViewer(m1), {
      title: 'Phương án 2',
      fileBuffer: png,
    });
    const s3 = await h.service.createSubmission(DEFAULT_CONTEST_SLUG, asViewer(m1), {
      title: 'Phương án 3',
      fileBuffer: png,
    });
    await expectContestError(
      h.service.createSubmission(DEFAULT_CONTEST_SLUG, asViewer(m1), {
        title: 'Phương án 4',
        fileBuffer: png,
      }),
      400,
      'SUBMISSION_LIMIT_REACHED',
    );

    // BCN also submits an entry; dual-session admin + BCN CANNOT self-screen their own entry
    const bcnEntry = await h.service.createSubmission(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1), {
      title: 'BCN Entry',
      fileBuffer: png,
    });
    await expectContestError(
      h.service.screenSubmission(
        DEFAULT_CONTEST_SLUG,
        asViewer(h.bcn1, h.admin),
        bcnEntry.id,
        { decision: 'approved' },
      ),
      403,
      'SELF_CONFLICT_FORBIDDEN',
    );

    // Pure BCN cannot screen submissions (403 ADMIN_REQUIRED); Admin approves s1, rejects s2 with required reason
    await expectContestError(
      h.service.screenSubmission(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1), s1.id, {
        decision: 'approved',
      }),
      403,
      'ADMIN_REQUIRED',
    );

    const approvedS1 = await h.service.screenSubmission(
      DEFAULT_CONTEST_SLUG,
      asViewer(null, h.admin),
      s1.id,
      { decision: 'approved' },
    );
    expect(approvedS1.screeningStatus).toBe('approved');

    await expectContestError(
      h.service.screenSubmission(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), s2.id, {
        decision: 'rejected',
        rejectionReason: 'Ngắn',
      }),
      400,
    );

    const rejectedS2 = await h.service.screenSubmission(
      DEFAULT_CONTEST_SLUG,
      asViewer(null, h.admin),
      s2.id,
      {
        decision: 'rejected',
        rejectionReason: 'Logo bị dính watermark góc dưới bên phải.',
      },
    );
    expect(rejectedS2.screeningStatus).toBe('rejected');

    // Pure BCN workspace has canOperate = false and ops = null, while Admin sees sanitized auditLogs
    const bcnWorkspace = await h.service.getWorkspace(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1));
    expect(bcnWorkspace.viewer.canOperate).toBe(false);
    expect(bcnWorkspace.ops).toBeNull();

    const workspace = await h.service.getWorkspace(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin));
    const logsSerialized = JSON.stringify(workspace.ops?.auditLogs);
    expect(logsSerialized).not.toContain(m1.userId);
    expect(logsSerialized).not.toContain(m1.fullName);

    // Approved entry s1 cannot be edited (409)
    await expectContestError(
      h.service.updateSubmission(DEFAULT_CONTEST_SLUG, asViewer(m1), s1.id, {
        title: 'Sửa bài đã duyệt',
      }),
      409,
    );

    // Resubmitting rejected s2 resets status to pending and removes old image when replaced
    const prevImgCount = h.removedPaths.length;
    const resubmittedS2 = await h.service.updateSubmission(
      DEFAULT_CONTEST_SLUG,
      asViewer(m1),
      s2.id,
      {
        title: 'Phương án 2 (Đã sửa)',
        fileBuffer: png,
      },
    );
    expect(resubmittedS2.screeningStatus).toBe('pending');
    expect(resubmittedS2.rejectionReason).toBeNull();
    expect(h.removedPaths.length).toBeGreaterThan(prevImgCount);

    // Deleting s3 frees slot so member can submit a new entry
    await h.service.deleteSubmission(DEFAULT_CONTEST_SLUG, asViewer(m1), s3.id);
    const s4 = await h.service.createSubmission(DEFAULT_CONTEST_SLUG, asViewer(m1), {
      title: 'Phương án 4 mới',
      fileBuffer: png,
    });
    expect(s4.screeningStatus).toBe('pending');
  });

  it('2. enforces R1 shuffled codes, strict workspace anonymity, vote limits (3 member / 5 BCN), toggle & self-vote block', async () => {
    const h = setupHarness();
    const png = await createValidSquarePng();

    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r1_submission',
    });

    // 7 distinct authors submit 1 entry each; 6 approved, 1 left pending
    const entries: Array<{ id: string; author: CoreMemberSession }> = [];
    for (let i = 0; i < 7; i++) {
      const author = h.regularMembers[i];
      const sub = await h.service.createSubmission(DEFAULT_CONTEST_SLUG, asViewer(author), {
        title: `Logo Concept ${i + 1}`,
        fileBuffer: png,
      });
      entries.push({ id: sub.id, author });
      if (i < 6) {
        await h.service.screenSubmission(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), sub.id, {
          decision: 'approved',
        });
      }
    }

    // Cannot advance without confirmPendingSkip when pending exists
    await expectContestError(
      h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
        action: 'advance_phase',
        targetPhase: 'r1_voting',
      }),
      409,
      'PENDING_SUBMISSIONS_EXIST',
    );

    // Advance with confirmPendingSkip -> assigns #01..#06
    const moved = await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r1_voting',
      confirmPendingSkip: true,
    });
    expect(moved.phase).toBe('r1_voting');

    // Deep anonymity check for both member and BCN (and dual-session admin)
    const memberWs = await h.service.getWorkspace(
      DEFAULT_CONTEST_SLUG,
      asViewer(h.regularMembers[0]),
    );
    const bcnWs = await h.service.getWorkspace(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1));
    expect(memberWs.gallerySubmissions).toHaveLength(6);
    const codes = memberWs.gallerySubmissions.map((s) => s.anonymousCode).sort();
    expect(codes).toEqual(['#01', '#02', '#03', '#04', '#05', '#06']);
    assertZeroAuthorLeakage(
      JSON.stringify(memberWs),
      h.regularMembers,
      [...h.submissions.values()],
    );
    assertZeroAuthorLeakage(
      JSON.stringify(bcnWs),
      h.regularMembers,
      [...h.submissions.values()],
    );

    // Self-vote blocked (403)
    const m0 = h.regularMembers[0];
    await expectContestError(
      h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(m0), {
        submissionId: entries[0].id,
      }),
      403,
      'SELF_VOTE_FORBIDDEN',
    );

    // Regular member capped at 3 votes; toggle works
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(m0), {
      submissionId: entries[1].id,
    });
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(m0), {
      submissionId: entries[2].id,
    });
    const v3 = await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(m0), {
      submissionId: entries[3].id,
    });
    expect(v3).toEqual({ voted: true, votesUsed: 3, voteLimit: 3 });

    await expectContestError(
      h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(m0), {
        submissionId: entries[4].id,
      }),
      400,
      'VOTE_LIMIT_REACHED',
    );

    // Toggle #3 OFF -> votesUsed drops to 2 -> can vote #4
    const toggledOff = await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(m0), {
      submissionId: entries[3].id,
    });
    expect(toggledOff).toEqual({ voted: false, votesUsed: 2, voteLimit: 3 });
    const v4 = await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(m0), {
      submissionId: entries[4].id,
    });
    expect(v4).toEqual({ voted: true, votesUsed: 3, voteLimit: 3 });

    // BCN capped at 5 votes
    for (let i = 0; i < 5; i++) {
      const res = await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1), {
        submissionId: entries[i].id,
      });
      expect(res.voteLimit).toBe(5);
    }
    await expectContestError(
      h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1), {
        submissionId: entries[5].id,
      }),
      400,
      'VOTE_LIMIT_REACHED',
    );
  });

  it('3. enforces R1 cutoff tiebreak detection and blocks conflicted BCN (even with dual admin session)', async () => {
    const h = setupHarness();
    const png = await createValidSquarePng();

    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r1_submission',
    });

    // 7 distinct authors (<10 => quota = 5); bcn1 owns one of the entries tied at cutoff
    const authors = [
      h.regularMembers[0],
      h.regularMembers[1],
      h.regularMembers[2],
      h.regularMembers[3],
      h.bcn1,
      h.regularMembers[4],
      h.regularMembers[5],
    ];
    const subIds: string[] = [];
    for (let i = 0; i < authors.length; i++) {
      const sub = await h.service.createSubmission(DEFAULT_CONTEST_SLUG, asViewer(authors[i]), {
        title: `Entry ${i + 1}`,
        fileBuffer: png,
      });
      await h.service.screenSubmission(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), sub.id, {
        decision: 'approved',
      });
      subIds.push(sub.id);
    }

    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r1_voting',
    });

    // Votes: #0,#1,#2 get 3 votes; #3,#4(bcn1),#5 get 2 votes (cutoff tie for 2 remaining slots); #6 gets 0 votes
    for (let v = 0; v < 3; v++) {
      const voter = h.regularMembers[5 + (v % 3)];
      await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(voter), {
        submissionId: subIds[0],
      });
    }
    // Easier: cast from distinct voters directly via service
    const voters = [h.regularMembers[6], h.regularMembers[7], h.bcn2];
    // Reset and cast cleanly using distinct voters:
    // Actually entries 0,1,2: 3 votes each from (m6, m7, bcn2)
    for (const sid of [subIds[1], subIds[2]]) {
      for (const voter of voters) {
        await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(voter), {
          submissionId: sid,
        });
      }
    }
    // Wait: m6/m7 already used 2 votes above; check subIds[0] had 3 votes from m5, m6, m7! Let's give subIds[3], subIds[4], subIds[5] 2 votes each
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[0]), {
      submissionId: subIds[3],
    });
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[1]), {
      submissionId: subIds[3],
    });
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[0]), {
      submissionId: subIds[4],
    });
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[1]), {
      submissionId: subIds[4],
    });
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[2]), {
      submissionId: subIds[5],
    });
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[3]), {
      submissionId: subIds[5],
    });

    // Closing R1 detects tie at cutoff -> moves to r1_tiebreak
    const closed = await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
    });
    expect(closed.phase).toBe('r1_tiebreak');

    const ws = await h.service.getWorkspace(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin));
    expect(ws.ops?.tiebreakCutoffRemainingSlots).toBe(2);
    assertZeroAuthorLeakage(JSON.stringify(ws), authors, [...h.submissions.values()]);

    // bcn1 owns subIds[4] in cutoff_tied -> blocked EVEN with dual admin session!
    await expectContestError(
      h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1, h.admin), {
        action: 'resolve_r1_tiebreak',
        selectedSubmissionIds: [subIds[3], subIds[5]],
      }),
      403,
      'SELF_CONFLICT_FORBIDDEN',
    );

    // Wrong count rejected 400
    await expectContestError(
      h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
        action: 'resolve_r1_tiebreak',
        selectedSubmissionIds: [subIds[3]],
      }),
      400,
    );

    // Unconflicted Admin resolves exact 2 slots -> transitions to r2_supplement
    const resolved = await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'resolve_r1_tiebreak',
      selectedSubmissionIds: [subIds[3], subIds[5]],
    });
    expect(resolved.phase).toBe('r2_supplement');
  });

  it('4. enforces R2 supplement, SVG download/revision, overdue disqualification, reserve tie protection & minimum 1 finalist guard', async () => {
    const h = setupHarness();
    const png = await createValidSquarePng();
    const svg = createValidSvg();

    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r1_submission',
    });

    // 7 authors (<10 -> quota 5; 2 reserves with tied R1 votes)
    const subs: SubmissionRow[] = [];
    for (let i = 0; i < 7; i++) {
      const created = await h.service.createSubmission(
        DEFAULT_CONTEST_SLUG,
        asViewer(h.regularMembers[i]),
        { title: `Design ${i + 1}`, fileBuffer: png },
      );
      await h.service.screenSubmission(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), created.id, {
        decision: 'approved',
      });
      subs.push((await h.repo.findSubmissionById(h.contests.get(DEFAULT_CONTEST_SLUG)!.id, created.id))!);
    }

    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r1_voting',
    });

    // Give entries 0..4 (top 5) 2 votes each; entries 5 & 6 (reserves) get 1 vote each (tied!)
    for (let i = 0; i < 5; i++) {
      await h.service.castOrToggleVote(
        DEFAULT_CONTEST_SLUG,
        asViewer(h.regularMembers[(i + 1) % 7]),
        { submissionId: subs[i].id },
      );
      await h.service.castOrToggleVote(
        DEFAULT_CONTEST_SLUG,
        asViewer(h.regularMembers[(i + 2) % 7]),
        { submissionId: subs[i].id },
      );
    }
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1), {
      submissionId: subs[5].id,
    });
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.bcn2), {
      submissionId: subs[6].id,
    });

    const afterR1 = await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r2_supplement',
    });
    expect(afterR1.phase).toBe('r2_supplement');

    // Reserve cannot submit R2 supplement (403)
    await expectContestError(
      h.service.submitR2Supplement(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[5]), subs[5].id, {
        meaningText: 'Ý nghĩa dài hơn hai mươi ký tự cho bài dự bị.',
        svgBuffer: svg,
      }),
      403,
    );

    // Finalist 0 submits valid supplement
    await h.service.submitR2Supplement(
      DEFAULT_CONTEST_SLUG,
      asViewer(h.regularMembers[0]),
      subs[0].id,
      {
        meaningText: 'Logo thể hiện sự kết nối tri thức AI tại UET qua hình khối tối giản.',
        svgBuffer: svg,
      },
    );

    // Regular member and pure BCN blocked from downloading SVG (403); Admin downloads SVG cleanly
    await expectContestError(
      h.service.downloadSubmissionSvg(
        DEFAULT_CONTEST_SLUG,
        asViewer(h.regularMembers[0]),
        subs[0].id,
      ),
      403,
    );
    await expectContestError(
      h.service.downloadSubmissionSvg(
        DEFAULT_CONTEST_SLUG,
        asViewer(h.bcn1),
        subs[0].id,
      ),
      403,
      'ADMIN_REQUIRED',
    );
    const downloaded = await h.service.downloadSubmissionSvg(
      DEFAULT_CONTEST_SLUG,
      asViewer(null, h.admin),
      subs[0].id,
    );
    expect(downloaded.filename).toMatch(/^logo-.*\.svg$/);
    expect(downloaded.buffer.toString('utf8')).toContain('<svg');

    // Admin requests revision -> advancing to r2_voting blocked until re-uploaded
    const rev = await h.service.requestSupplementRevision(
      DEFAULT_CONTEST_SLUG,
      asViewer(null, h.admin),
      subs[0].id,
      { reason: 'Font chữ chưa được convert sang outline paths.' },
    );
    expect(rev.supplementStatus).toBe('revision_requested');

    // Submit supplements for finalists 1..4 so only finalist 0 is revision_requested
    for (let i = 1; i < 5; i++) {
      await h.service.submitR2Supplement(
        DEFAULT_CONTEST_SLUG,
        asViewer(h.regularMembers[i]),
        subs[i].id,
        {
          meaningText: 'Ý nghĩa logo đạt chuẩn dài trên hai mươi ký tự để mở vòng 2.',
          svgBuffer: svg,
        },
      );
    }

    await expectContestError(
      h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
        action: 'advance_phase',
        targetPhase: 'r2_voting',
      }),
      409,
      'INCOMPLETE_SUPPLEMENTS',
    );

    // Re-upload finalist 0 supplement
    await h.service.submitR2Supplement(
      DEFAULT_CONTEST_SLUG,
      asViewer(h.regularMembers[0]),
      subs[0].id,
      {
        meaningText: 'Đã convert toàn bộ font sang outline vector theo yêu cầu BCN.',
        svgBuffer: svg,
      },
    );

    // Disqualifying finalist 4 when reserves 5 & 6 are tied requires promoteSubmissionId (409)
    await expectContestError(
      h.service.disqualifyOverdueFinalist(
        DEFAULT_CONTEST_SLUG,
        asViewer(null, h.admin),
        subs[4].id,
      ),
      409,
      'RESERVE_TIE_SELECTION_REQUIRED',
    );

    // Selecting reserve 5 promotes reserve 5 and disqualifies finalist 4
    const dq1 = await h.service.disqualifyOverdueFinalist(
      DEFAULT_CONTEST_SLUG,
      asViewer(null, h.admin),
      subs[4].id,
      { promoteSubmissionId: subs[5].id },
    );
    expect(dq1).toEqual({ disqualifiedId: subs[4].id, promotedId: subs[5].id });

    // Disqualifying promoted finalist 5 auto-promotes last reserve 6 without tie
    const dq2 = await h.service.disqualifyOverdueFinalist(
      DEFAULT_CONTEST_SLUG,
      asViewer(null, h.admin),
      subs[5].id,
    );
    expect(dq2).toEqual({ disqualifiedId: subs[5].id, promotedId: subs[6].id });

    // Now 0 reserves remain; disqualifying 4 finalists shrinks pool down to 1, and last finalist fails 409
    for (const fid of [subs[1].id, subs[2].id, subs[3].id, subs[6].id]) {
      const res = await h.service.disqualifyOverdueFinalist(
        DEFAULT_CONTEST_SLUG,
        asViewer(null, h.admin),
        fid,
      );
      expect(res.promotedId).toBeNull();
    }
    await expectContestError(
      h.service.disqualifyOverdueFinalist(
        DEFAULT_CONTEST_SLUG,
        asViewer(null, h.admin),
        subs[0].id,
      ),
      409,
      'LAST_FINALIST_CANNOT_DISQUALIFY',
    );
  });

  it('5. enforces R2 voting (70%), BCN scoring (30%), r2_locked calculation, 24h tiebreak, publish, alumni view & 409 immutability', async () => {
    const h = setupHarness();
    const png = await createValidSquarePng();
    const svg = createValidSvg();

    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r1_submission',
    });

    // 3 submissions: bcn1 owns subA, m0 owns subB, m1 owns subC (<=5 so all 3 become finalists)
    const subA = await h.service.createSubmission(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1), {
      title: 'Alpha Logo',
      fileBuffer: png,
    });
    const subB = await h.service.createSubmission(
      DEFAULT_CONTEST_SLUG,
      asViewer(h.regularMembers[0]),
      { title: 'Beta Logo', fileBuffer: png },
    );
    const subC = await h.service.createSubmission(
      DEFAULT_CONTEST_SLUG,
      asViewer(h.regularMembers[1]),
      { title: 'Gamma Logo', fileBuffer: png },
    );

    await h.service.screenSubmission(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), subA.id, {
      decision: 'approved',
    });
    await h.service.screenSubmission(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), subB.id, {
      decision: 'approved',
    });
    await h.service.screenSubmission(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), subC.id, {
      decision: 'approved',
    });

    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r1_voting',
    });
    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r2_supplement',
    });

    await h.service.submitR2Supplement(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1), subA.id, {
      meaningText: 'Alpha symbol represents UET AI innovation and strength.',
      svgBuffer: svg,
    });
    await h.service.submitR2Supplement(
      DEFAULT_CONTEST_SLUG,
      asViewer(h.regularMembers[0]),
      subB.id,
      {
        meaningText: 'Beta symbol represents collaborative AI builders at UET.',
        svgBuffer: svg,
      },
    );
    await h.service.submitR2Supplement(
      DEFAULT_CONTEST_SLUG,
      asViewer(h.regularMembers[1]),
      subC.id,
      {
        meaningText: 'Gamma symbol represents forward-looking AI research.',
        svgBuffer: svg,
      },
    );

    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r2_voting',
    });

    // BCN cannot vote in R2 (403)
    await expectContestError(
      h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.bcn2), {
        submissionId: subB.id,
      }),
      403,
      'BCN_R2_VOTE_FORBIDDEN',
    );

    // Regular member cannot self-vote (403)
    await expectContestError(
      h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[0]), {
        submissionId: subB.id,
      }),
      403,
      'SELF_VOTE_FORBIDDEN',
    );

    // Regular member switches R2 vote cleanly (subC -> subA)
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[2]), {
      submissionId: subC.id,
    });
    const switched = await h.service.castOrToggleVote(
      DEFAULT_CONTEST_SLUG,
      asViewer(h.regularMembers[2]),
      { submissionId: subA.id },
    );
    expect(switched).toEqual({ voted: true, votesUsed: 1, voteLimit: 1 });

    // Give subA and subB equal votes (2 each): m2, m3 -> subA; m4, m5 -> subB; m6 -> subC
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[3]), {
      submissionId: subA.id,
    });
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[4]), {
      submissionId: subB.id,
    });
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[5]), {
      submissionId: subB.id,
    });
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[6]), {
      submissionId: subC.id,
    });

    // BCN self-scoring blocked (403), invalid decimal rejected (400)
    await expectContestError(
      h.service.upsertBcnScore(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1), {
        submissionId: subA.id,
        score: 10,
      }),
      403,
      'SELF_SCORE_FORBIDDEN',
    );
    await expectContestError(
      h.service.upsertBcnScore(DEFAULT_CONTEST_SLUG, asViewer(h.bcn2), {
        submissionId: subA.id,
        score: 8.55,
      }),
      400,
    );

    // Score subA and subB identically (9.0 avg) so total score ties at #1 (9.70)
    await h.service.upsertBcnScore(DEFAULT_CONTEST_SLUG, asViewer(h.bcn2), {
      submissionId: subA.id,
      score: 9.0,
      note: 'Rất tốt',
    });
    await h.service.upsertBcnScore(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1), {
      submissionId: subB.id,
      score: 9.0,
    });
    await h.service.upsertBcnScore(DEFAULT_CONTEST_SLUG, asViewer(h.bcn2), {
      submissionId: subB.id,
      score: 9.0,
    });
    await h.service.upsertBcnScore(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1), {
      submissionId: subC.id,
      score: 7.0,
    });
    await h.service.upsertBcnScore(DEFAULT_CONTEST_SLUG, asViewer(h.bcn2), {
      submissionId: subC.id,
      score: 7.0,
    });

    // Check r2Progress (5 voters, both BCN judges completed all non-own finalists)
    const r2Ws = await h.service.getWorkspace(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin));
    expect(r2Ws.ops?.r2Progress).toEqual({
      totalMemberVoters: 5,
      completedBcnJudges: 2,
      totalActiveBcnJudges: 2,
    });
    assertZeroAuthorLeakage(
      JSON.stringify(r2Ws),
      h.regularMembers,
      [...h.submissions.values()],
    );

    // Lock R2
    const locked = await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r2_locked',
    });
    expect(locked.phase).toBe('r2_locked');

    const lockedWs = await h.service.getWorkspace(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin));
    expect(lockedWs.ops?.r2LockedStandings).toHaveLength(3);
    expect(lockedWs.ops?.r2LockedStandings[0].r2TotalScore).toBe(9.7);
    expect(lockedWs.ops?.r2LockedStandings.filter((s) => s.isTiebreakCandidate)).toHaveLength(2);
    assertZeroAuthorLeakage(
      JSON.stringify(lockedWs),
      h.regularMembers,
      [...h.submissions.values()],
    );

    // Cannot jump straight from r2_locked to published when #1 is tied (409)
    await expectContestError(
      h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
        action: 'advance_phase',
        targetPhase: 'published',
      }),
      409,
    );

    // Start 24h final_tiebreak
    const tiebreakStartedAt = h.getNow().getTime();
    const tb = await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'final_tiebreak',
    });
    expect(tb.phase).toBe('final_tiebreak');

    const tbWs = await h.service.getWorkspace(
      DEFAULT_CONTEST_SLUG,
      asViewer(h.regularMembers[2]),
    );
    expect(tbWs.contest.tiebreakEndsAt).toBe(
      new Date(tiebreakStartedAt + TIEBREAK_DURATION_MS).toISOString(),
    );
    // Only the 2 tied candidates appear in gallery during final_tiebreak
    expect(tbWs.gallerySubmissions).toHaveLength(2);
    assertZeroAuthorLeakage(
      JSON.stringify(tbWs),
      h.regularMembers,
      [...h.submissions.values()],
    );

    // Both regular member and BCN can vote in final_tiebreak (tied 1-1)
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[2]), {
      submissionId: subA.id,
    });
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.bcn2), {
      submissionId: subB.id,
    });

    // Advance 25h -> votes rejected 409 TIEBREAK_EXPIRED
    h.advanceTime(25 * 60 * 60 * 1000);
    await expectContestError(
      h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[3]), {
        submissionId: subB.id,
      }),
      409,
      'TIEBREAK_EXPIRED',
    );

    // Extend tiebreak adds 24h and keeps existing 2 votes
    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'extend_tiebreak',
    });
    const tbVotesAfterExtend = await h.repo.listVotes(
      tbWs.contest.id,
      'final_tiebreak',
    );
    expect(tbVotesAfterExtend).toHaveLength(2);

    // Close tiebreak early -> still tied 1-1 -> auto publish blocked 409 TIEBREAK_STILL_TIED
    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'close_tiebreak_early',
      confirmEarlyClose: true,
    });
    await expectContestError(
      h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
        action: 'advance_phase',
        targetPhase: 'published',
      }),
      409,
      'TIEBREAK_STILL_TIED',
    );

    // Dual-session conflicted admin + bcn1 CANNOT resolve tiebreak (subA belongs to bcn1)
    await expectContestError(
      h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1, h.admin), {
        action: 'resolve_final_tiebreak',
        winnerSubmissionId: subB.id,
        resolutionReason: 'Ban Chủ nhiệm phân xử chọn phương án có tính ứng dụng cao hơn.',
      }),
      403,
      'SELF_CONFLICT_FORBIDDEN',
    );

    // Unconflicted Admin resolves tiebreak -> publishes!
    const published = await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'resolve_final_tiebreak',
      winnerSubmissionId: subB.id,
      resolutionReason: 'Phương án Beta sắc nét hơn khi thu nhỏ làm favicon và huy hiệu.',
    });
    expect(published.phase).toBe('published');

    // Alumni can now view published archive with real author names & frozen snapshot
    const alumniWs = await h.service.getWorkspace(DEFAULT_CONTEST_SLUG, asViewer(h.alumni));
    expect(alumniWs.contest.phase).toBe('published');
    expect(alumniWs.contest.winnerSubmissionId).toBe(subB.id);
    expect(alumniWs.contest.finalSnapshot?.tiebreakUsed).toBe(true);
    const publishedGallery = alumniWs.gallerySubmissions as PublishedSubmissionDTO[];
    expect(publishedGallery).toHaveLength(3);
    const winnerDto = publishedGallery.find((g) => g.id === subB.id)!;
    expect(winnerDto.isWinner).toBe(true);
    expect(winnerDto.authorName).toBe(h.regularMembers[0].fullName);
    expect(winnerDto.r2TotalScore).toBe(9.7);

    // Every mutation method returns 409 CONTEST_PUBLISHED once published
    await expectContestError(
      h.service.updateConfig(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
        title: 'Mutated',
        description: '',
        prizeSummary: 'Updated prize',
      }),
      409,
      'CONTEST_PUBLISHED',
    );
    await expectContestError(
      h.service.createSubmission(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[2]), {
        title: 'Late',
        fileBuffer: png,
      }),
      409,
      'CONTEST_PUBLISHED',
    );
    await expectContestError(
      h.service.updateSubmission(
        DEFAULT_CONTEST_SLUG,
        asViewer(h.regularMembers[0]),
        subB.id,
        { title: 'Late edit' },
      ),
      409,
      'CONTEST_PUBLISHED',
    );
    await expectContestError(
      h.service.deleteSubmission(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[0]), subB.id),
      409,
      'CONTEST_PUBLISHED',
    );
    await expectContestError(
      h.service.screenSubmission(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), subB.id, {
        decision: 'approved',
      }),
      409,
      'CONTEST_PUBLISHED',
    );
    await expectContestError(
      h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[2]), {
        submissionId: subB.id,
      }),
      409,
      'CONTEST_PUBLISHED',
    );
    await expectContestError(
      h.service.submitR2Supplement(
        DEFAULT_CONTEST_SLUG,
        asViewer(h.regularMembers[0]),
        subB.id,
        {
          meaningText: 'Mutated meaning text longer than twenty chars.',
          svgBuffer: svg,
        },
      ),
      409,
      'CONTEST_PUBLISHED',
    );
    await expectContestError(
      h.service.requestSupplementRevision(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), subB.id, {
        reason: 'Too late for revision',
      }),
      409,
      'CONTEST_PUBLISHED',
    );
    await expectContestError(
      h.service.disqualifyOverdueFinalist(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), subB.id),
      409,
      'CONTEST_PUBLISHED',
    );
    await expectContestError(
      h.service.upsertBcnScore(DEFAULT_CONTEST_SLUG, asViewer(h.bcn2), {
        submissionId: subB.id,
        score: 8.0,
      }),
      409,
      'CONTEST_PUBLISHED',
    );
    await expectContestError(
      h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
        action: 'advance_phase',
      }),
      409,
      'CONTEST_PUBLISHED',
    );
  });

  it('6. publishes directly from r2_locked when #1 is unique and blocks conflicted reserve tiebreak selection', async () => {
    const h = setupHarness();
    const png = await createValidSquarePng();
    const svg = createValidSvg();

    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r1_submission',
    });

    const sub1 = await h.service.createSubmission(
      DEFAULT_CONTEST_SLUG,
      asViewer(h.regularMembers[0]),
      { title: 'Unique Winner', fileBuffer: png },
    );
    const sub2 = await h.service.createSubmission(
      DEFAULT_CONTEST_SLUG,
      asViewer(h.regularMembers[1]),
      { title: 'Runner Up', fileBuffer: png },
    );

    await h.service.screenSubmission(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), sub1.id, {
      decision: 'approved',
    });
    await h.service.screenSubmission(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), sub2.id, {
      decision: 'approved',
    });

    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r1_voting',
    });
    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r2_supplement',
    });

    await h.service.submitR2Supplement(
      DEFAULT_CONTEST_SLUG,
      asViewer(h.regularMembers[0]),
      sub1.id,
      {
        meaningText: 'Unique Winner meaning longer than twenty characters.',
        svgBuffer: svg,
      },
    );
    await h.service.submitR2Supplement(
      DEFAULT_CONTEST_SLUG,
      asViewer(h.regularMembers[1]),
      sub2.id,
      {
        meaningText: 'Runner Up meaning longer than twenty characters.',
        svgBuffer: svg,
      },
    );

    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r2_voting',
    });

    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(h.regularMembers[2]), {
      submissionId: sub1.id,
    });
    await h.service.upsertBcnScore(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1), {
      submissionId: sub1.id,
      score: 9.5,
    });
    await h.service.upsertBcnScore(DEFAULT_CONTEST_SLUG, asViewer(h.bcn1), {
      submissionId: sub2.id,
      score: 7.0,
    });

    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r2_locked',
    });

    // Cannot open final_tiebreak when there is no tie at #1 (409)
    await expectContestError(
      h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
        action: 'advance_phase',
        targetPhase: 'final_tiebreak',
      }),
      409,
      'INVALID_PHASE_TRANSITION',
    );

    const published = await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'published',
    });
    expect(published.phase).toBe('published');

    const ws = await h.service.getWorkspace(DEFAULT_CONTEST_SLUG, asViewer(h.alumni));
    expect(ws.contest.winnerSubmissionId).toBe(sub1.id);
    expect(ws.contest.finalSnapshot?.tiebreakUsed).toBe(false);
    expect(h.buckets['internal-media'].size).toBeGreaterThan(0);
  });

  it('7. enforces R1 and R2 vote limits under concurrent Promise.all requests and restores previous vote on switch conflict', async () => {
    const h = setupHarness();
    const png = await createValidSquarePng();
    const svg = createValidSvg();

    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r1_submission',
    });

    const subs = [];
    for (let i = 0; i < 4; i++) {
      const sub = await h.service.createSubmission(
        DEFAULT_CONTEST_SLUG,
        asViewer(h.regularMembers[i]),
        { title: `Logo Concurrent ${i + 1}`, fileBuffer: png },
      );
      await h.service.screenSubmission(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), sub.id, {
        decision: 'approved',
      });
      subs.push(sub);
    }

    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r1_voting',
    });

    const voter = h.regularMembers[5];
    const contestId = h.contests.get(DEFAULT_CONTEST_SLUG)!.id;

    // Voter uses 2 of 3 R1 votes sequentially, then fires 2 concurrent votes
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(voter), {
      submissionId: subs[0].id,
    });
    await h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(voter), {
      submissionId: subs[1].id,
    });

    const r1Concurrent = await Promise.allSettled([
      h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(voter), {
        submissionId: subs[2].id,
      }),
      h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(voter), {
        submissionId: subs[3].id,
      }),
    ]);

    const r1Votes = await h.repo.listVotes(contestId, 'r1', voter.userId);
    expect(r1Votes.length).toBeLessThanOrEqual(3);
    const r1Rejected = r1Concurrent.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    expect(r1Rejected.length).toBeGreaterThanOrEqual(1);
    for (const rej of r1Rejected) {
      expect(rej.reason).toBeInstanceOf(LogoContestError);
      expect((rej.reason as LogoContestError).status).toBe(400);
      expect((rej.reason as LogoContestError).code).toBe('VOTE_LIMIT_REACHED');
    }

    // Advance to R2 voting
    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r2_supplement',
    });
    for (let i = 0; i < 4; i++) {
      await h.service.submitR2Supplement(
        DEFAULT_CONTEST_SLUG,
        asViewer(h.regularMembers[i]),
        subs[i].id,
        {
          meaningText: `Ý nghĩa thiết kế phương án ${i + 1} đạt độ dài tối thiểu.`,
        },
      );
    }
    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r2_voting',
    });

    // R2 concurrent initial vote: at most 1 vote stored, conflict rejected with 409 VOTE_CONFLICT
    const r2Concurrent = await Promise.allSettled([
      h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(voter), {
        submissionId: subs[0].id,
      }),
      h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(voter), {
        submissionId: subs[1].id,
      }),
    ]);

    const r2Votes = await h.repo.listVotes(contestId, 'r2', voter.userId);
    expect(r2Votes).toHaveLength(1);
    const r2Rejected = r2Concurrent.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    expect(r2Rejected).toHaveLength(1);
    expect(r2Rejected[0].reason).toBeInstanceOf(LogoContestError);
    expect((r2Rejected[0].reason as LogoContestError).status).toBe(409);
    expect((r2Rejected[0].reason as LogoContestError).code).toBe('VOTE_CONFLICT');

    // R2 switch conflict: if insertVote fails after deleting previous vote, previous vote is restored
    const currentVoteSubId = r2Votes[0].submission_id;
    const otherSubId = currentVoteSubId === subs[0].id ? subs[1].id : subs[0].id;
    const origInsertVote = h.repo.insertVote.bind(h.repo);
    let failNextInsert = true;
    h.repo.insertVote = async (input) => {
      if (failNextInsert) {
        failNextInsert = false;
        throw new Error('simulated unique constraint conflict');
      }
      return origInsertVote(input);
    };

    await expectContestError(
      h.service.castOrToggleVote(DEFAULT_CONTEST_SLUG, asViewer(voter), {
        submissionId: otherSubId,
      }),
      409,
      'VOTE_CONFLICT',
    );

    const r2VotesAfterRollback = await h.repo.listVotes(contestId, 'r2', voter.userId);
    expect(r2VotesAfterRollback).toHaveLength(1);
    expect(r2VotesAfterRollback[0].submission_id).toBe(currentVoteSubId);
  });

  it('8. archives published season and starts a fresh draft season cleanly, while keeping past results viewable by slug and rejecting PHASE_CONFLICT', async () => {
    const h = setupHarness();
    const png = await createValidSquarePng();

    // Reject archive_and_start_new before contest is published
    await expectContestError(
      h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
        action: 'archive_and_start_new',
      }),
      409,
      'CONTEST_NOT_PUBLISHED',
    );

    // Run contest quickly to published
    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r1_submission',
    });
    const sub1 = await h.service.createSubmission(
      DEFAULT_CONTEST_SLUG,
      asViewer(h.regularMembers[0]),
      { title: 'Winner Candidate', fileBuffer: png },
    );
    await h.service.screenSubmission(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), sub1.id, {
      decision: 'approved',
    });

    // Simulate concurrent phase conflict on updateContestIfPhase
    const origIfPhase = h.repo.updateContestIfPhase!;
    h.repo.updateContestIfPhase = async () => null;
    await expectContestError(
      h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
        action: 'advance_phase',
        targetPhase: 'r1_voting',
      }),
      409,
      'PHASE_CONFLICT',
    );
    h.repo.updateContestIfPhase = origIfPhase;

    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r1_voting',
    });
    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r2_supplement',
    });
    await h.service.submitR2Supplement(
      DEFAULT_CONTEST_SLUG,
      asViewer(h.regularMembers[0]),
      sub1.id,
      { meaningText: 'Thiết kế biểu trưng CLB UET AI rõ ràng sắc nét.' },
    );
    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r2_voting',
    });
    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'r2_locked',
    });
    await h.service.handlePhaseAction(DEFAULT_CONTEST_SLUG, asViewer(null, h.admin), {
      action: 'advance_phase',
      targetPhase: 'published',
    });

    const archiveRes = await h.service.handlePhaseAction(
      DEFAULT_CONTEST_SLUG,
      asViewer(null, h.admin),
      { action: 'archive_and_start_new' },
    );
    expect(archiveRes.phase).toBe('draft');
    expect(archiveRes.archivedSlug).toMatch(/^logo-contest-\d{4}-\d{2}-\d{2}$/);

    // Fresh active season is completely clean
    const freshWorkspace = await h.service.getWorkspace(
      DEFAULT_CONTEST_SLUG,
      asViewer(h.regularMembers[0]),
    );
    expect(freshWorkspace.contest.phase).toBe('draft');
    expect(freshWorkspace.mySubmissions).toHaveLength(0);
    expect(freshWorkspace.archivedSeasons).toHaveLength(1);
    expect(freshWorkspace.archivedSeasons[0].slug).toBe(archiveRes.archivedSlug);

    // Archived season preserves old winner & submissions cleanly
    const archivedWorkspace = await h.service.getWorkspace(
      archiveRes.archivedSlug!,
      asViewer(h.regularMembers[1]),
    );
    expect(archivedWorkspace.contest.phase).toBe('published');
    expect(archivedWorkspace.contest.winnerSubmissionId).toBe(sub1.id);
    expect(archivedWorkspace.gallerySubmissions).toHaveLength(1);
  });
});
