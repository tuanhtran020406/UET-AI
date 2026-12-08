import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import type { CoreAdminSession, CoreMemberSession } from '@/modules/auth/types';
import { createLogoContestService } from '@/modules/logo-contest/service';
import type { LogoContestRepo, SubmissionUpdatePatch } from '@/modules/logo-contest/repository';
import {
  DEFAULT_CONTEST_SLUG,
  DEFAULT_SUBMISSION_TITLE,
  type AuditLogRow,
  type BcnScoreRow,
  type ContestRow,
  type SubmissionRow,
  type VoteRound,
  type VoteRow,
} from '@/modules/logo-contest/types';
import type { StorageAdminLike, StorageBucket } from '@/modules/media/storage';
import {
  buildClubIntroUpdatedNotification,
  buildContestPhaseNotification,
  buildEventCreatedNotification,
  buildPartnerCreatedNotification,
  buildProjectCreatedNotification,
  buildSubmissionScreenedNotification,
  buildSubmissionVoteNotification,
} from '@/modules/notifications/copy';
import type { NotificationRepository } from '@/modules/notifications/repository';
import {
  createNotificationService,
  getAllowedScopesForMember,
} from '@/modules/notifications/service';
import type {
  EmitNotificationInput,
  NotificationScope,
  PortalNotificationRow,
} from '@/modules/notifications/types';

function createInMemoryNotificationRepo(): NotificationRepository {
  const rows: PortalNotificationRow[] = [];
  const reads = new Map<string, Set<string>>();

  return {
    async upsertNotification(input: EmitNotificationInput) {
      const nowIso = new Date(Date.now() + rows.length).toISOString();
      if (input.dedupeKey) {
        const existing = rows.find((r) => r.dedupe_key === input.dedupeKey);
        if (existing) {
          existing.title = input.title;
          existing.body = input.body;
          existing.href = input.href ?? null;
          existing.metadata_json = input.metadata ?? {};
          existing.updated_at = nowIso;

          const readerSet = reads.get(existing.id);
          if (readerSet) {
            if (existing.recipient_member_id) {
              readerSet.delete(existing.recipient_member_id);
            } else {
              readerSet.clear();
            }
          }
          return { ...existing };
        }
      }

      const row: PortalNotificationRow = {
        id: randomUUID(),
        scope: input.scope,
        recipient_member_id: input.scope === 'personal' ? (input.recipientMemberId ?? null) : null,
        category: input.category,
        title: input.title,
        body: input.body,
        href: input.href ?? null,
        dedupe_key: input.dedupeKey ?? null,
        metadata_json: input.metadata ?? {},
        created_at: nowIso,
        updated_at: nowIso,
      };
      rows.push(row);
      return { ...row };
    },

    async listForViewer({ scopes, memberId, limit }) {
      return [...rows]
        .filter((row) => {
          if (!scopes.includes(row.scope)) return false;
          if (row.scope === 'personal') {
            return memberId !== null && row.recipient_member_id === memberId;
          }
          return true;
        })
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        .slice(0, limit);
    },

    async listReadIds(memberId, notificationIds) {
      const result = new Set<string>();
      for (const id of notificationIds) {
        if (reads.get(id)?.has(memberId)) {
          result.add(id);
        }
      }
      return result;
    },

    async markAsRead(memberId, notificationIds) {
      for (const id of notificationIds) {
        let set = reads.get(id);
        if (!set) {
          set = new Set<string>();
          reads.set(id, set);
        }
        set.add(memberId);
      }
    },
  };
}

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

describe('0003_notifications.sql schema invariants', () => {
  const sql = fs.readFileSync(
    path.join(process.cwd(), 'supabase/migrations/0003_notifications.sql'),
    'utf8',
  );

  it('creates both notification tables with RLS enabled, deny-all policies, and personal CHECK constraint', () => {
    expect(sql).toMatch(/create table if not exists public\.portal_notifications/i);
    expect(sql).toMatch(/create table if not exists public\.portal_notification_reads/i);
    expect(sql).toMatch(/alter table public\.portal_notifications enable row level security/i);
    expect(sql).toMatch(/alter table public\.portal_notification_reads enable row level security/i);
    expect(sql).toContain('chk_portal_notifications_personal_recipient');
    expect(sql).toContain('dedupe_key text unique');
    expect(sql).toContain('portal_notifications_deny_all');
    expect(sql).toContain('portal_notification_reads_deny_all');
    expect(sql).toMatch(/grant all on[\s\S]*to service_role/i);
  });
});

describe('Notification natural-language builders', () => {
  it('builds natural Vietnamese notifications for public/internal events, games/projects, partners, and club intro', () => {
    const pubEvent = buildEventCreatedNotification({
      id: 'evt-1',
      slug: 'ai-talk-2026',
      title: 'Talkshow AI 2026',
      visibility: 'public',
    });
    expect(pubEvent.scope).toBe('public');
    expect(pubEvent.href).toBe('/su-kien/ai-talk-2026');
    expect(pubEvent.body).toContain('Talkshow AI 2026');

    const intEvent = buildEventCreatedNotification({
      id: 'evt-2',
      slug: 'internal-sync',
      title: 'Họp nội bộ',
      visibility: 'internal',
    });
    expect(intEvent.scope).toBe('members');

    const game = buildProjectCreatedNotification({
      id: 'proj-1',
      title: 'AI Snake',
      category: 'game',
    });
    expect(game.scope).toBe('public');
    expect(game.href).toBe('/du-an');
    expect(game.title).toContain('trò chơi');

    const partner = buildPartnerCreatedNotification({
      id: 'part-1',
      name: 'Lab ABC',
    });
    expect(partner.scope).toBe('public');
    expect(partner.href).toBe('/doi-tac');
    expect(partner.body).toContain('Lab ABC');

    const intro = buildClubIntroUpdatedNotification(new Date('2026-12-02T10:00:00Z'));
    expect(intro.dedupeKey).toBe('club_intro:2026-12-02');
    expect(intro.href).toBe('/gioi-thieu');
  });

  it('builds contest phase and personal vote-count notifications without leaking voter identity', () => {
    const phase = buildContestPhaseNotification({
      contestId: 'c-1',
      contestTitle: 'Logo Contest',
      phase: 'r2_voting',
    });
    expect(phase?.scope).toBe('active_members');
    expect(phase?.href).toBe('/events/logo-contest');

    const voteNotif = buildSubmissionVoteNotification({
      contestId: 'c-1',
      round: 'r1',
      submissionId: 'sub-1',
      recipientMemberId: 'author-1',
      submissionTitle: 'Ngọn Hải Đăng',
      currentVoteCount: 4,
    });
    expect(voteNotif.scope).toBe('personal');
    expect(voteNotif.recipientMemberId).toBe('author-1');
    expect(voteNotif.body).toContain('4 lượt bình chọn');
    expect(voteNotif.dedupeKey).toBe('logo_contest:vote:c-1:r1:sub-1');
    expect(JSON.stringify(voteNotif)).not.toContain('voter');
  });
});

describe('NotificationService visibility scopes, dedupe, and read state', () => {
  it('enforces scope visibility across guest, alumni, locked, and active members and isolates personal alerts', async () => {
    const repo = createInMemoryNotificationRepo();
    const service = createNotificationService({ getRepo: () => repo });

    const activeA = makeMember({ userId: 'member-a', status: 'active' });
    const activeB = makeMember({ userId: 'member-b', status: 'active' });
    const alumni = makeMember({ userId: 'member-alumni', status: 'alumni' });
    const locked = makeMember({ userId: 'member-locked', status: 'locked' });

    expect(getAllowedScopesForMember(null)).toEqual([]);
    expect(getAllowedScopesForMember(locked)).toEqual([]);
    expect(getAllowedScopesForMember(alumni)).toEqual(['public', 'members', 'personal']);
    expect(getAllowedScopesForMember(activeA)).toEqual([
      'public',
      'members',
      'active_members',
      'personal',
    ]);

    await service.emit(
      buildEventCreatedNotification({
        id: 'evt-pub',
        slug: 'pub',
        title: 'Sự kiện Công khai',
        visibility: 'public',
      }),
    );
    await service.emit(
      buildEventCreatedNotification({
        id: 'evt-int',
        slug: 'int',
        title: 'Sự kiện Nội bộ',
        visibility: 'internal',
      }),
    );
    await service.emit(
      buildContestPhaseNotification({
        contestId: 'c-1',
        contestTitle: 'Logo Contest',
        phase: 'r1_voting',
      })!,
    );
    await service.emit(
      buildSubmissionScreenedNotification({
        submissionId: 'sub-a',
        recipientMemberId: activeA.userId,
        submissionTitle: 'Bài của A',
        decision: 'approved',
      }),
    );

    const guestView = await service.listForViewer(null);
    expect(guestView.viewerType).toBe('guest');
    expect(guestView.notifications).toEqual([]);
    expect(guestView.unreadCount).toBe(0);

    const lockedView = await service.listForViewer(locked);
    expect(lockedView.viewerType).toBe('guest');
    expect(lockedView.notifications).toEqual([]);
    expect(lockedView.unreadCount).toBe(0);

    const adminView = await service.listForViewer(null, 25, { isAdmin: true });
    expect(adminView.viewerType).toBe('member');
    expect(adminView.notifications.map((n) => n.scope as NotificationScope).sort()).toEqual([
      'active_members',
      'members',
      'public',
    ]);

    const alumniView = await service.listForViewer(alumni);
    expect(alumniView.viewerType).toBe('member');
    expect(alumniView.notifications.map((n) => n.scope as NotificationScope).sort()).toEqual([
      'members',
      'public',
    ]);

    const activeBView = await service.listForViewer(activeB);
    expect(activeBView.notifications.map((n) => n.scope as NotificationScope).sort()).toEqual([
      'active_members',
      'members',
      'public',
    ]);

    const activeAView = await service.listForViewer(activeA);
    expect(activeAView.unreadCount).toBe(4);
    expect(activeAView.notifications.some((n) => n.title.includes('sơ loại'))).toBe(true);

    const singleRead = await service.markRead(activeA, {
      notificationId: activeAView.notifications[0].id,
    });
    expect(singleRead.unreadCount).toBe(3);

    const allRead = await service.markRead(activeA, { all: true });
    expect(allRead.unreadCount).toBe(0);
  });

  it('resets read marker when a deduped vote notification is updated with a new count', async () => {
    const repo = createInMemoryNotificationRepo();
    const service = createNotificationService({ getRepo: () => repo });
    const author = makeMember({ userId: 'author-1' });

    await service.emit(
      buildSubmissionVoteNotification({
        contestId: 'c-1',
        round: 'r1',
        submissionId: 'sub-1',
        recipientMemberId: author.userId,
        submissionTitle: 'Logo X',
        currentVoteCount: 1,
      }),
    );

    await service.markRead(author, { all: true });
    expect((await service.listForViewer(author)).unreadCount).toBe(0);

    await service.emit(
      buildSubmissionVoteNotification({
        contestId: 'c-1',
        round: 'r1',
        submissionId: 'sub-1',
        recipientMemberId: author.userId,
        submissionTitle: 'Logo X',
        currentVoteCount: 2,
      }),
    );

    const after = await service.listForViewer(author);
    expect(after.unreadCount).toBe(1);
    expect(after.notifications[0].body).toContain('2 lượt bình chọn');
  });
});

describe('LogoContestService notification hooks', () => {
  function createMinimalContestEnv(phase: ContestRow['phase']) {
    const contest: ContestRow = {
      id: 'contest-1',
      slug: DEFAULT_CONTEST_SLUG,
      title: 'Cuộc thi Logo UET AI',
      description: 'Desc',
      core_event_slug: null,
      prize_summary: 'Giải thưởng',
      phase,
      phase_deadline_at: null,
      r2_locked_at: null,
      tiebreak_ends_at: null,
      tiebreak_resolution_reason: null,
      finalist_quota: 5,
      winner_submission_id: null,
      published_at: null,
      final_snapshot_json: null,
      created_at: '2026-12-01T00:00:00.000Z',
      updated_at: '2026-12-01T00:00:00.000Z',
    };

    const submissions: SubmissionRow[] = [];
    const votes: VoteRow[] = [];
    const bcnScores: BcnScoreRow[] = [];
    const auditLogs: AuditLogRow[] = [];

    const repo: LogoContestRepo = {
      async findContestBySlug(slug) {
        return slug === contest.slug ? { ...contest } : null;
      },
      async updateContest(_id, patch) {
        Object.assign(contest, patch);
        return { ...contest };
      },
      async listSubmissions(_contestId) {
        return submissions.filter((s) => s.deleted_at === null).map((s) => ({ ...s }));
      },
      async findSubmissionById(_contestId, id) {
        return submissions.find((s) => s.id === id) ?? null;
      },
      async countMemberSubmissions(_contestId, authorId) {
        return submissions.filter(
          (s) => s.deleted_at === null && s.author_member_id === authorId,
        ).length;
      },
      async createSubmission(input) {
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
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        submissions.push(row);
        return { ...row };
      },
      async updateSubmission(_contestId, id, patch: SubmissionUpdatePatch) {
        const found = submissions.find((s) => s.id === id)!;
        Object.assign(found, patch);
        return { ...found };
      },
      async updateSubmissionsBulk(_contestId, updates) {
        for (const u of updates) {
          const found = submissions.find((s) => s.id === u.id);
          if (found) Object.assign(found, u.patch);
        }
      },
      async listVotes(_contestId, round: VoteRound, voterId?: string) {
        return votes
          .filter(
            (v) =>
              v.round === round && (voterId === undefined || v.voter_member_id === voterId),
          )
          .map((v) => ({ ...v }));
      },
      async insertVote(input) {
        const row: VoteRow = {
          id: randomUUID(),
          contest_id: input.contest_id,
          round: input.round,
          voter_member_id: input.voter_member_id,
          submission_id: input.submission_id,
          created_at: new Date().toISOString(),
        };
        votes.push(row);
        return { ...row };
      },
      async deleteVote(_contestId, voteId) {
        const idx = votes.findIndex((v) => v.id === voteId);
        if (idx >= 0) votes.splice(idx, 1);
      },
      async listBcnScores() {
        return [...bcnScores];
      },
      async upsertBcnScore(input) {
        const row: BcnScoreRow = {
          id: randomUUID(),
          ...input,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        bcnScores.push(row);
        return row;
      },
      async countActiveBcnJudges() {
        return 1;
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
          created_at: new Date().toISOString(),
        };
        auditLogs.push(row);
        return row;
      },
      async listAuditLogs() {
        return [...auditLogs];
      },
      async findMemberNamesByIds(ids) {
        return new Map(ids.map((id) => [id, `Member ${id.slice(0, 4)}`]));
      },
    };

    const storage: StorageAdminLike = {
      from(_bucket: StorageBucket) {
        return {
          async upload(p: string) {
            return { data: { path: p }, error: null };
          },
          getPublicUrl(p: string) {
            return { data: { publicUrl: `https://cdn.example.com/${p}` } };
          },
          async createSignedUrl(p: string) {
            return { data: { signedUrl: `https://cdn.example.com/${p}` }, error: null };
          },
          async createSignedUrls(paths: string[]) {
            return {
              data: paths.map((p) => ({
                path: p,
                signedUrl: `https://cdn.example.com/${p}`,
                error: null,
              })),
              error: null,
            };
          },
          async download() {
            return { data: new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>']), error: null };
          },
          async remove() {
            return { data: [], error: null };
          },
        };
      },
    };

    return { contest, submissions, repo, storage };
  }

  it('emits screening, R1 vote-count, and phase notifications without exposing voter identity', async () => {
    const env = createMinimalContestEnv('r1_submission');
    const emitted: EmitNotificationInput[] = [];
    const service = createLogoContestService({
      repo: env.repo,
      storage: env.storage,
      emitNotification: async (input) => {
        emitted.push(input);
      },
    });

    const author = makeMember({ userId: 'author-1' });
    const voter = makeMember({ userId: 'voter-1' });
    const admin: CoreAdminSession = { adminId: 'admin-1', username: 'rootadmin', isRoot: true };
    const png = await sharp({
      create: { width: 1024, height: 1024, channels: 3, background: { r: 10, g: 80, b: 160 } },
    })
      .png()
      .toBuffer();

    const sub = await service.createSubmission(
      DEFAULT_CONTEST_SLUG,
      { admin: null, member: author },
      { fileBuffer: png },
    );
    expect(sub.title).toBe(DEFAULT_SUBMISSION_TITLE);

    await service.screenSubmission(
      DEFAULT_CONTEST_SLUG,
      { admin, member: null },
      sub.id,
      { decision: 'approved' },
    );
    expect(emitted.some((e) => e.scope === 'personal' && e.recipientMemberId === author.userId)).toBe(
      true,
    );

    emitted.length = 0;
    await service.handlePhaseAction(
      DEFAULT_CONTEST_SLUG,
      { admin, member: null },
      { action: 'advance_phase', targetPhase: 'r1_voting' },
    );
    expect(emitted.some((e) => e.scope === 'active_members' && e.dedupeKey?.includes('r1_voting'))).toBe(
      true,
    );

    // Voting and unvoting should NOT emit vote notifications
    emitted.length = 0;
    await service.castOrToggleVote(
      DEFAULT_CONTEST_SLUG,
      { admin: null, member: voter },
      { submissionId: sub.id },
    );
    expect(emitted).toHaveLength(0);

    await service.castOrToggleVote(
      DEFAULT_CONTEST_SLUG,
      { admin: null, member: voter },
      { submissionId: sub.id },
    );
    expect(emitted).toHaveLength(0);
  });
});
