import { randomInt as cryptoRandomInt } from 'node:crypto';
import { z } from 'zod';
import type { ContestOperator } from '@/modules/logo-contest/auth';
import {
  createSupabaseLogoContestRepo,
  type ContestUpdatePatch,
  type LogoContestRepo,
} from '@/modules/logo-contest/repository';
import {
  LogoContestError,
  type AuditLogDTO,
  type AuditLogRow,
  type BcnScoreRow,
  type ContestRow,
  type FinalSnapshotData,
  type FinalSnapshotSubmissionEntry,
  type LogoContestWorkspaceDTO,
  type SubmissionRow,
} from '@/modules/logo-contest/types';
import {
  createSupabaseStorageAdmin,
  parseStorageMediaRef,
  resolveMediaUrls,
  type StorageAdminLike,
} from '@/modules/media/storage';
import { buildContestPhaseNotification } from '@/modules/notifications/copy';
import { safeEmitNotification } from '@/modules/notifications/service';
import type { EmitNotificationInput } from '@/modules/notifications/types';

export type LogoContestServiceDeps = {
  repo?: LogoContestRepo;
  storage?: StorageAdminLike;
  now?: () => Date;
  randomInt?: (max: number) => number;
  emitNotification?: (input: EmitNotificationInput) => Promise<void>;
};

export const uuidSchema = z.string().uuid('Mã bài dự thi không hợp lệ');

export function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const firstMessage = result.error.issues[0]?.message ?? 'Dữ liệu đầu vào không hợp lệ';
    throw new LogoContestError(firstMessage, 400, 'VALIDATION_ERROR');
  }
  return result.data;
}

export function assertNotPublished(contest: ContestRow): void {
  if (contest.phase === 'published') {
    throw new LogoContestError(
      'Cuộc thi đã công bố kết quả chính thức và không thể chỉnh sửa',
      409,
      'CONTEST_PUBLISHED',
    );
  }
}

export function toContestDTO(contest: ContestRow): LogoContestWorkspaceDTO['contest'] {
  return {
    id: contest.id,
    slug: contest.slug,
    title: contest.title,
    description: contest.description,
    coreEventSlug: contest.core_event_slug,
    prizeSummary: contest.prize_summary,
    phase: contest.phase,
    phaseDeadlineAt: contest.phase_deadline_at,
    r2LockedAt: contest.r2_locked_at,
    tiebreakEndsAt: contest.tiebreak_ends_at,
    tiebreakResolutionReason: contest.tiebreak_resolution_reason,
    finalistQuota: contest.finalist_quota,
    winnerSubmissionId: contest.winner_submission_id,
    publishedAt: contest.published_at,
    finalSnapshot: contest.final_snapshot_json,
  };
}

export function toAuditLogDTO(row: AuditLogRow): AuditLogDTO {
  return {
    id: row.id,
    actorType: row.actor_type,
    actorLabel: row.actor_label,
    action: row.action,
    targetSubmissionId: row.target_submission_id,
    details: row.details_json,
    createdAt: row.created_at,
  };
}

export function formatAnonymousCodes(rows: SubmissionRow[]): string[] {
  return rows.map((row) => row.anonymous_code ?? row.id.slice(0, 8));
}

export function resolveQuotaFallback(submissions: SubmissionRow[], storedQuota: number | null): 5 | 8 {
  if (storedQuota === 5 || storedQuota === 8) {
    return storedQuota;
  }
  const uniqueAuthors = new Set(
    submissions
      .filter((s) => s.screening_status === 'approved')
      .map((s) => s.author_member_id),
  ).size;
  return uniqueAuthors < 10 ? 5 : 8;
}

export function normalizeConfigInput(input: unknown): unknown {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return input;
  }
  const record = input as Record<string, unknown>;
  if (typeof record.coreEventSlug === 'string' && record.coreEventSlug.trim() === '') {
    return {
      ...record,
      coreEventSlug: null,
    };
  }
  return input;
}

export function isCompletedBcnJudge(
  judgeId: string,
  finalists: SubmissionRow[],
  scoresByJudge: Map<string, Set<string>>,
): boolean {
  const eligible = finalists.filter((f) => f.author_member_id !== judgeId);
  if (eligible.length === 0) {
    return false;
  }
  const scoredSet = scoresByJudge.get(judgeId);
  if (!scoredSet) {
    return false;
  }
  return eligible.every((f) => scoredSet.has(f.id));
}

export function compareStandingsRows(a: SubmissionRow, b: SubmissionRow, winnerId: string): number {
  if (a.id === winnerId && b.id !== winnerId) return -1;
  if (b.id === winnerId && a.id !== winnerId) return 1;

  const statusRank = (s: SubmissionRow): number => {
    if (s.r2_status === 'finalist') return 0;
    if (s.r2_status === 'reserve') return 1;
    if (s.r2_status === 'cutoff_tied') return 2;
    if (s.r2_status === 'disqualified_overdue') return 3;
    return 4;
  };

  const rankDiff = statusRank(a) - statusRank(b);
  if (rankDiff !== 0) {
    return rankDiff;
  }

  const totalDiff = (b.r2_total_score ?? -1) - (a.r2_total_score ?? -1);
  if (totalDiff !== 0) {
    return totalDiff;
  }

  const tbDiff = b.tiebreak_vote_count - a.tiebreak_vote_count;
  if (tbDiff !== 0) {
    return tbDiff;
  }

  const r1Diff = b.r1_vote_count - a.r1_vote_count;
  if (r1Diff !== 0) {
    return r1Diff;
  }

  return (a.anonymous_code ?? a.id).localeCompare(b.anonymous_code ?? b.id);
}

export function buildBcnScoreLookup(
  bcnScores: BcnScoreRow[],
  viewerMemberId: string | null,
  isBcn: boolean,
): Map<string, { score: number; note: string | null }> {
  const map = new Map<string, { score: number; note: string | null }>();
  if (!viewerMemberId || !isBcn) {
    return map;
  }
  for (const row of bcnScores) {
    if (row.judge_member_id === viewerMemberId) {
      map.set(row.submission_id, { score: row.score, note: row.note });
    }
  }
  return map;
}

export function createLogoContestContext(deps?: LogoContestServiceDeps) {
  let cachedRepo: LogoContestRepo | undefined;
  const getRepo = (): LogoContestRepo => (cachedRepo ??= deps?.repo ?? createSupabaseLogoContestRepo());
  const getStorage = (): StorageAdminLike => deps?.storage ?? createSupabaseStorageAdmin();
  const getNow = (): Date => (deps?.now ? deps.now() : new Date());
  const getRandomInt = (max: number): number =>
    deps?.randomInt ? deps.randomInt(max) : cryptoRandomInt(max);
  const emitNotification =
    deps?.emitNotification ?? ((input: EmitNotificationInput) => safeEmitNotification(input));

  async function notifyBestEffort(input: EmitNotificationInput | null): Promise<void> {
    if (!input) return;
    try {
      await emitNotification(input);
    } catch {
      // Never block primary contest operations on notification side-effects
    }
  }

  async function requireContest(slug: string): Promise<ContestRow> {
    const contest = await getRepo().findContestBySlug(slug);
    if (!contest) {
      throw new LogoContestError('Không tìm thấy cuộc thi', 404, 'CONTEST_NOT_FOUND');
    }
    return contest;
  }

  async function requireActiveSubmission(
    contestId: string,
    submissionId: string,
  ): Promise<SubmissionRow> {
    const validId = parseOrThrow(uuidSchema, submissionId);
    const submission = await getRepo().findSubmissionById(contestId, validId);
    if (!submission || submission.deleted_at !== null) {
      throw new LogoContestError('Không tìm thấy bài dự thi', 404, 'SUBMISSION_NOT_FOUND');
    }
    return submission;
  }

  async function bestEffortRemoveInternalMedia(
    refs: ReadonlyArray<string | null | undefined>,
  ): Promise<void> {
    const paths: string[] = [];
    for (const raw of refs) {
      if (!raw) continue;
      const parsed = parseStorageMediaRef(raw);
      if (parsed && parsed.bucket === 'internal-media') {
        paths.push(parsed.path);
      }
    }
    if (paths.length === 0) {
      return;
    }
    try {
      await getStorage().from('internal-media').remove(paths);
    } catch {
      // Best-effort cleanup only; DB mutation already succeeded
    }
  }

  async function signSingleImage(imageRef: string): Promise<string> {
    const [url] = await resolveMediaUrls([imageRef], { allowInternal: true }, getStorage());
    return url ?? '';
  }

  async function transitionContestPhase(
    contest: ContestRow,
    patch: ContestUpdatePatch,
  ): Promise<ContestRow> {
    const repo = getRepo();
    if (repo.updateContestIfPhase) {
      const updated = await repo.updateContestIfPhase(contest.id, contest.phase, patch);
      if (!updated) {
        throw new LogoContestError(
          'Giai đoạn cuộc thi vừa được cập nhật bởi thao tác khác, vui lòng tải lại',
          409,
          'PHASE_CONFLICT',
        );
      }
      return updated;
    }
    return repo.updateContest(contest.id, patch);
  }

  async function publishContest(params: {
    contest: ContestRow;
    submissions: SubmissionRow[];
    winnerSubmissionId: string;
    tiebreakUsed: boolean;
    resolutionReason: string | null;
    operator: ContestOperator;
  }): Promise<ContestRow> {
    const { contest, submissions, winnerSubmissionId, tiebreakUsed, resolutionReason, operator } =
      params;
    const approved = submissions.filter(
      (s) => s.deleted_at === null && s.screening_status === 'approved',
    );
    const winner = approved.find((s) => s.id === winnerSubmissionId);
    if (!winner) {
      throw new LogoContestError(
        'Không tìm thấy bài thắng cuộc hợp lệ để công bố',
        409,
        'INVALID_WINNER',
      );
    }

    const memberNames = await getRepo().findMemberNamesByIds(
      approved.map((s) => s.author_member_id),
    );
    const publishedAt = getNow().toISOString();

    const sortedApproved = [...approved].sort((a, b) =>
      compareStandingsRows(a, b, winnerSubmissionId),
    );

    const standings: FinalSnapshotSubmissionEntry[] = sortedApproved.map((row) => ({
      submissionId: row.id,
      anonymousCode: row.anonymous_code,
      title: row.title,
      authorMemberId: row.author_member_id,
      authorName: memberNames.get(row.author_member_id) ?? 'Thành viên',
      imageRef: row.image_ref,
      meaningText: row.meaning_text,
      r1VoteCount: row.r1_vote_count,
      r2Status: row.r2_status,
      r2RankOrder: row.r2_rank_order,
      r2VoteCount: row.r2_vote_count,
      r2VoteScore: row.r2_vote_score,
      r2BcnCount: row.r2_bcn_count,
      r2BcnScore: row.r2_bcn_score,
      r2TotalScore: row.r2_total_score,
      tiebreakVoteCount: row.tiebreak_vote_count,
      isWinner: row.id === winnerSubmissionId,
    }));

    const snapshot: FinalSnapshotData = {
      winnerSubmissionId,
      publishedAt,
      tiebreakUsed,
      tiebreakResolutionReason: resolutionReason,
      standings,
    };

    const updatedContest = await transitionContestPhase(contest, {
      phase: 'published',
      winner_submission_id: winnerSubmissionId,
      published_at: publishedAt,
      tiebreak_resolution_reason: resolutionReason,
      final_snapshot_json: snapshot,
      phase_deadline_at: null,
    });

    await getRepo().insertAuditLog({
      contest_id: contest.id,
      actor_type: operator.actorType,
      actor_id: operator.actorId,
      actor_label: operator.actorLabel,
      action: 'contest_published',
      target_submission_id: winnerSubmissionId,
      details_json: {
        winnerCode: winner.anonymous_code,
        tiebreakUsed,
        ...(resolutionReason ? { resolutionReason } : {}),
      },
    });

    await notifyBestEffort(
      buildContestPhaseNotification({
        contestId: contest.id,
        contestTitle: contest.title,
        phase: 'published',
      }),
    );

    return updatedContest;
  }

  return {
    getRepo,
    getStorage,
    getNow,
    getRandomInt,
    notifyBestEffort,
    requireContest,
    requireActiveSubmission,
    bestEffortRemoveInternalMedia,
    signSingleImage,
    transitionContestPhase,
    publishContest,
  };
}

export type LogoContestServiceContext = ReturnType<typeof createLogoContestContext>;
