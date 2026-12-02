import { randomInt as cryptoRandomInt } from 'node:crypto';
import { z } from 'zod';
import {
  canJoinInternalEvent,
  canScoreAsBcn,
} from '@/modules/plugins';
import {
  assertCanOperateContest,
  assertCanParticipate,
  assertCanViewContest,
  assertNoSelfConflict,
  type ContestOperator,
  type LogoContestViewer,
} from '@/modules/logo-contest/auth';
import {
  downloadLogoContestSvg,
  uploadLogoContestImage,
  uploadLogoContestSvg,
} from '@/modules/logo-contest/media';
import {
  createSupabaseLogoContestRepo,
  type LogoContestRepo,
  type SubmissionUpdatePatch,
} from '@/modules/logo-contest/repository';
import {
  assignAnonymousCodes,
  computeR1Cutoff,
  computeR2Scoring,
  selectNextReservePromotion,
  sortSubmissionsForViewer,
  toAnonymousSubmissionDTO,
  toPublishedSubmissionDTO,
} from '@/modules/logo-contest/rules';
import {
  LogoContestError,
  MAX_SUBMISSIONS_PER_MEMBER,
  R1_BCN_VOTE_LIMIT,
  R1_MEMBER_VOTE_LIMIT,
  R2_MEMBER_VOTE_LIMIT,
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
  type AnonymousSubmissionDTO,
  type AuditLogDTO,
  type AuditLogRow,
  type BcnScoreRow,
  type ContestPhase,
  type ContestRow,
  type FinalSnapshotData,
  type FinalSnapshotSubmissionEntry,
  type LogoContestWorkspaceDTO,
  type PublishedSubmissionDTO,
  type SubmissionRow,
} from '@/modules/logo-contest/types';
import {
  createSupabaseStorageAdmin,
  parseStorageMediaRef,
  resolveMediaUrls,
  type StorageAdminLike,
} from '@/modules/media/storage';
import {
  buildContestPhaseNotification,
  buildFinalistSelectedNotification,
  buildOverdueDisqualifiedNotification,
  buildReservePromotedNotification,
  buildSubmissionScreenedNotification,
  buildSubmissionVoteNotification,
  buildSupplementRevisionNotification,
} from '@/modules/notifications/copy';
import { safeEmitNotification } from '@/modules/notifications/service';
import type { EmitNotificationInput } from '@/modules/notifications/types';

export type LogoContestServiceDeps = {
  repo?: LogoContestRepo;
  storage?: StorageAdminLike;
  now?: () => Date;
  randomInt?: (max: number) => number;
  emitNotification?: (input: EmitNotificationInput) => Promise<void>;
};

const uuidSchema = z.string().uuid('Mã bài dự thi không hợp lệ');

function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const firstMessage = result.error.issues[0]?.message ?? 'Dữ liệu đầu vào không hợp lệ';
    throw new LogoContestError(firstMessage, 400, 'VALIDATION_ERROR');
  }
  return result.data;
}

function assertNotPublished(contest: ContestRow): void {
  if (contest.phase === 'published') {
    throw new LogoContestError(
      'Cuộc thi đã công bố kết quả chính thức và không thể chỉnh sửa',
      409,
      'CONTEST_PUBLISHED',
    );
  }
}

function toContestDTO(contest: ContestRow): LogoContestWorkspaceDTO['contest'] {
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

function toAuditLogDTO(row: AuditLogRow): AuditLogDTO {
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

function formatAnonymousCodes(rows: SubmissionRow[]): string[] {
  return rows.map((row) => row.anonymous_code ?? row.id.slice(0, 8));
}

function resolveQuotaFallback(submissions: SubmissionRow[], storedQuota: number | null): 5 | 8 {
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

function normalizeConfigInput(input: unknown): unknown {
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

function isCompletedBcnJudge(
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

function compareStandingsRows(a: SubmissionRow, b: SubmissionRow, winnerId: string): number {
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

/**
 * Creates the Logo Contest domain service enforcing the 9-phase state machine,
 * strict pre-publish anonymity, dual-session self-conflict guards, and immutable archives.
 */
export function createLogoContestService(deps?: LogoContestServiceDeps) {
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

  async function bestEffortRemoveInternalMedia(refs: ReadonlyArray<string | null | undefined>): Promise<void> {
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

  function buildBcnScoreLookup(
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

    const updatedContest = await getRepo().updateContest(contest.id, {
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

  async function getWorkspace(
    slug: string,
    viewer: LogoContestViewer,
  ): Promise<LogoContestWorkspaceDTO> {
    const repo = getRepo();
    const contest = await requireContest(slug);
    assertCanViewContest(viewer, contest.phase);

    const viewerMemberId = viewer.member?.userId ?? null;
    const isBcn = canScoreAsBcn(viewer.member);
    const canParticipate = canJoinInternalEvent(viewer.member);
    const canOperate = Boolean(viewer.admin || isBcn);
    const viewerRole: 'admin' | 'bcn' | 'member' = viewer.admin
      ? 'admin'
      : isBcn
        ? 'bcn'
        : 'member';

    const submissions = await repo.listSubmissions(contest.id);

    const activeRound =
      contest.phase === 'r1_voting'
        ? 'r1'
        : contest.phase === 'r2_voting'
          ? 'r2'
          : contest.phase === 'final_tiebreak'
            ? 'final_tiebreak'
            : null;

    const viewerVotes =
      viewerMemberId && activeRound
        ? await repo.listVotes(contest.id, activeRound, viewerMemberId)
        : [];
    const votedSubmissionIds = new Set(viewerVotes.map((v) => v.submission_id));

    const r1VotesUsed = contest.phase === 'r1_voting' && viewerMemberId ? viewerVotes.length : 0;
    const r1VoteLimit = viewer.member?.isBcn ? R1_BCN_VOTE_LIMIT : R1_MEMBER_VOTE_LIMIT;

    const needsBcnScores =
      Boolean(viewerMemberId && isBcn) || (canOperate && contest.phase === 'r2_voting');
    const bcnScores = needsBcnScores ? await repo.listBcnScores(contest.id) : [];
    const myBcnScoreBySub = buildBcnScoreLookup(bcnScores, viewerMemberId, isBcn);

    // Batch-sign all image references in one call
    const allRefs: string[] = [];
    for (const s of submissions) {
      allRefs.push(s.image_ref);
    }
    if (contest.phase === 'published' && contest.final_snapshot_json) {
      for (const entry of contest.final_snapshot_json.standings) {
        allRefs.push(entry.imageRef);
      }
    }
    const uniqueRefs = Array.from(new Set(allRefs.filter(Boolean)));
    const signedUrls =
      uniqueRefs.length > 0
        ? await resolveMediaUrls(uniqueRefs, { allowInternal: true }, getStorage())
        : [];
    const imageUrlByRef = new Map<string, string>();
    uniqueRefs.forEach((ref, idx) => {
      imageUrlByRef.set(ref, signedUrls[idx] ?? '');
    });

    const toAnonDto = (row: SubmissionRow): AnonymousSubmissionDTO => {
      const myScore = myBcnScoreBySub.get(row.id);
      return toAnonymousSubmissionDTO(row, {
        imageUrl: imageUrlByRef.get(row.image_ref) ?? '',
        viewerMemberId,
        hasVoted: votedSubmissionIds.has(row.id),
        myBcnScore: myScore?.score ?? null,
        myBcnNote: myScore?.note ?? null,
      });
    };

    const mySubmissions = viewerMemberId
      ? submissions.filter((s) => s.author_member_id === viewerMemberId).map(toAnonDto)
      : [];

    let gallerySubmissions: AnonymousSubmissionDTO[] | PublishedSubmissionDTO[] = [];

    if (contest.phase === 'published') {
      const submissionById = new Map(submissions.map((s) => [s.id, s]));
      const snapshot = contest.final_snapshot_json;

      if (snapshot && snapshot.standings.length > 0) {
        const missingNameMemberIds = snapshot.standings
          .filter((entry) => !entry.authorName)
          .map((entry) => entry.authorMemberId);
        const resolvedNames =
          missingNameMemberIds.length > 0
            ? await repo.findMemberNamesByIds(missingNameMemberIds)
            : new Map<string, string>();

        gallerySubmissions = snapshot.standings.map((entry): PublishedSubmissionDTO => {
          const row = submissionById.get(entry.submissionId);
          const myScore = myBcnScoreBySub.get(entry.submissionId);
          const imageUrl = imageUrlByRef.get(entry.imageRef) ?? '';
          const authorName =
            entry.authorName || resolvedNames.get(entry.authorMemberId) || 'Thành viên';

          if (row) {
            return toPublishedSubmissionDTO(row, {
              authorName,
              imageUrl,
              viewerMemberId,
              hasVoted: false,
              myBcnScore: myScore?.score ?? null,
              myBcnNote: myScore?.note ?? null,
              isWinner: entry.isWinner,
            });
          }

          return {
            id: entry.submissionId,
            anonymousCode: entry.anonymousCode,
            title: entry.title,
            imageUrl,
            imageWidth: 1024,
            imageHeight: 1024,
            meaningText: entry.meaningText,
            screeningStatus: 'approved',
            rejectionReason: null,
            r2Status: entry.r2Status,
            supplementStatus: entry.meaningText ? 'submitted' : 'pending',
            supplementRevisionReason: null,
            hasSvg: false,
            isOwnSubmission:
              viewerMemberId !== null && entry.authorMemberId === viewerMemberId,
            hasVoted: false,
            myBcnScore: myScore?.score ?? null,
            myBcnNote: myScore?.note ?? null,
            isTiebreakCandidate: entry.tiebreakVoteCount > 0 || (snapshot.tiebreakUsed && entry.isWinner),
            createdAt: snapshot.publishedAt,
            authorName,
            r1VoteCount: entry.r1VoteCount,
            r2RankOrder: entry.r2RankOrder,
            r2VoteCount: entry.r2VoteCount,
            r2VoteScore: entry.r2VoteScore,
            r2BcnCount: entry.r2BcnCount,
            r2BcnScore: entry.r2BcnScore,
            r2TotalScore: entry.r2TotalScore,
            tiebreakVoteCount: entry.tiebreakVoteCount,
            isWinner: entry.isWinner,
          };
        });
      } else {
        const approved = submissions.filter((s) => s.screening_status === 'approved');
        const names = await repo.findMemberNamesByIds(approved.map((s) => s.author_member_id));
        const winnerId = contest.winner_submission_id ?? '';
        gallerySubmissions = [...approved]
          .sort((a, b) => compareStandingsRows(a, b, winnerId))
          .map((row) => {
            const myScore = myBcnScoreBySub.get(row.id);
            return toPublishedSubmissionDTO(row, {
              authorName: names.get(row.author_member_id) ?? 'Thành viên',
              imageUrl: imageUrlByRef.get(row.image_ref) ?? '',
              viewerMemberId,
              hasVoted: false,
              myBcnScore: myScore?.score ?? null,
              myBcnNote: myScore?.note ?? null,
              isWinner: row.id === contest.winner_submission_id,
            });
          });
      }
    } else {
      let visibleRows: SubmissionRow[] = [];
      if (contest.phase === 'r1_voting') {
        visibleRows = submissions.filter((s) => s.screening_status === 'approved');
      } else if (contest.phase === 'r1_tiebreak') {
        visibleRows = submissions.filter(
          (s) => s.screening_status === 'approved' || s.r2_status === 'cutoff_tied',
        );
      } else if (
        contest.phase === 'r2_supplement' ||
        contest.phase === 'r2_voting' ||
        contest.phase === 'r2_locked'
      ) {
        visibleRows = submissions.filter((s) => s.r2_status === 'finalist');
      } else if (contest.phase === 'final_tiebreak') {
        visibleRows = submissions.filter((s) => s.is_tiebreak_candidate === true);
      }

      const viewerKey = viewer.member?.userId ?? viewer.admin?.adminId ?? 'anon';
      const sorted = sortSubmissionsForViewer(visibleRows, {
        contestSlug: slug,
        round: contest.phase,
        viewerKey,
      });
      gallerySubmissions = sorted.map(toAnonDto);
    }

    let ops: LogoContestWorkspaceDTO['ops'] = null;
    if (canOperate) {
      const screeningRank = (s: SubmissionRow): number =>
        s.screening_status === 'pending' ? 0 : s.screening_status === 'approved' ? 1 : 2;
      const screeningQueue = [...submissions]
        .sort((a, b) => {
          const diff = screeningRank(a) - screeningRank(b);
          return diff !== 0 ? diff : a.created_at.localeCompare(b.created_at);
        })
        .map(toAnonDto);

      const pendingScreeningCount = submissions.filter(
        (s) => s.screening_status === 'pending',
      ).length;
      const approvedCount = submissions.filter((s) => s.screening_status === 'approved').length;

      let tiebreakCutoffRemainingSlots = 0;
      if (contest.phase === 'r1_tiebreak') {
        const quota = resolveQuotaFallback(submissions, contest.finalist_quota);
        const confirmedCount = submissions.filter((s) => s.r2_status === 'finalist').length;
        tiebreakCutoffRemainingSlots = Math.max(0, quota - confirmedCount);
      }

      let r2Progress: NonNullable<LogoContestWorkspaceDTO['ops']>['r2Progress'] = null;
      if (contest.phase === 'r2_voting') {
        const [r2Votes, totalActiveBcnJudges] = await Promise.all([
          repo.listVotes(contest.id, 'r2'),
          repo.countActiveBcnJudges(),
        ]);
        const totalMemberVoters = new Set(r2Votes.map((v) => v.voter_member_id)).size;
        const finalists = submissions.filter((s) => s.r2_status === 'finalist');
        const finalistIds = new Set(finalists.map((f) => f.id));
        const scoresByJudge = new Map<string, Set<string>>();
        for (const scoreRow of bcnScores) {
          if (!finalistIds.has(scoreRow.submission_id)) continue;
          let set = scoresByJudge.get(scoreRow.judge_member_id);
          if (!set) {
            set = new Set<string>();
            scoresByJudge.set(scoreRow.judge_member_id, set);
          }
          set.add(scoreRow.submission_id);
        }
        let completedBcnJudges = 0;
        for (const judgeId of scoresByJudge.keys()) {
          if (isCompletedBcnJudge(judgeId, finalists, scoresByJudge)) {
            completedBcnJudges += 1;
          }
        }
        r2Progress = {
          totalMemberVoters,
          completedBcnJudges,
          totalActiveBcnJudges,
        };
      }

      let r2LockedStandings: NonNullable<LogoContestWorkspaceDTO['ops']>['r2LockedStandings'] = [];
      if (contest.phase === 'r2_locked' || contest.phase === 'final_tiebreak') {
        r2LockedStandings = submissions
          .filter((s) => s.r2_status === 'finalist')
          .sort((a, b) => {
            const scoreDiff = (b.r2_total_score ?? 0) - (a.r2_total_score ?? 0);
            if (scoreDiff !== 0) return scoreDiff;
            const voteDiff = b.r2_vote_count - a.r2_vote_count;
            if (voteDiff !== 0) return voteDiff;
            return (a.anonymous_code ?? a.id).localeCompare(b.anonymous_code ?? b.id);
          })
          .map((s) => ({
            submissionId: s.id,
            anonymousCode: s.anonymous_code,
            title: s.title,
            r2VoteCount: s.r2_vote_count,
            r2VoteScore: s.r2_vote_score ?? 0,
            r2BcnCount: s.r2_bcn_count,
            r2BcnScore: s.r2_bcn_score ?? 0,
            r2TotalScore: s.r2_total_score ?? 0,
            isTiebreakCandidate: s.is_tiebreak_candidate,
          }));
      }

      const auditLogRows = await repo.listAuditLogs(contest.id, 50);

      ops = {
        pendingScreeningCount,
        approvedCount,
        screeningQueue,
        tiebreakCutoffRemainingSlots,
        r2Progress,
        r2LockedStandings,
        auditLogs: auditLogRows.map(toAuditLogDTO),
      };
    }

    const tiebreakOpen = Boolean(
      contest.phase === 'final_tiebreak' &&
        contest.tiebreak_ends_at &&
        getNow().getTime() <= new Date(contest.tiebreak_ends_at).getTime(),
    );

    return {
      contest: toContestDTO(contest),
      viewer: {
        role: viewerRole,
        canParticipate,
        canOperate,
        canVoteR1: canParticipate && contest.phase === 'r1_voting',
        r1VoteLimit,
        r1VotesUsed,
        canVoteR2: canParticipate && contest.phase === 'r2_voting' && !viewer.member?.isBcn,
        canScoreBcn: canParticipate && contest.phase === 'r2_voting' && Boolean(viewer.member?.isBcn),
        canVoteTiebreak: canParticipate && tiebreakOpen,
      },
      mySubmissions,
      gallerySubmissions,
      ops,
    };
  }

  async function updateConfig(
    slug: string,
    viewer: LogoContestViewer,
    input: unknown,
  ): Promise<LogoContestWorkspaceDTO['contest']> {
    const operator = assertCanOperateContest(viewer);
    const contest = await requireContest(slug);
    assertNotPublished(contest);

    const parsed = parseOrThrow(contestConfigSchema, normalizeConfigInput(input));
    const coreEventSlug =
      parsed.coreEventSlug !== undefined ? parsed.coreEventSlug : contest.core_event_slug;
    const phaseDeadlineAt =
      parsed.phaseDeadlineAt !== undefined ? parsed.phaseDeadlineAt : contest.phase_deadline_at;

    const updated = await getRepo().updateContest(contest.id, {
      title: parsed.title,
      description: parsed.description,
      core_event_slug: coreEventSlug,
      prize_summary: parsed.prizeSummary,
      phase_deadline_at: phaseDeadlineAt,
    });

    await getRepo().insertAuditLog({
      contest_id: contest.id,
      actor_type: operator.actorType,
      actor_id: operator.actorId,
      actor_label: operator.actorLabel,
      action: 'config_updated',
      target_submission_id: null,
      details_json: {
        title: updated.title,
        coreEventSlug: updated.core_event_slug,
        phaseDeadlineAt: updated.phase_deadline_at,
      },
    });

    return toContestDTO(updated);
  }

  async function createSubmission(
    slug: string,
    viewer: LogoContestViewer,
    input: { title: string; fileBuffer: Buffer },
  ): Promise<AnonymousSubmissionDTO> {
    const member = assertCanParticipate(viewer);
    const contest = await requireContest(slug);
    assertNotPublished(contest);

    if (contest.phase !== 'r1_submission') {
      throw new LogoContestError(
        'Hiện tại không trong giai đoạn nhận bài dự thi Vòng 1',
        409,
        'SUBMISSION_CLOSED',
      );
    }

    const existingCount = await getRepo().countMemberSubmissions(contest.id, member.userId);
    if (existingCount >= MAX_SUBMISSIONS_PER_MEMBER) {
      throw new LogoContestError(
        `Mỗi thành viên chỉ được nộp tối đa ${MAX_SUBMISSIONS_PER_MEMBER} phương án dự thi`,
        400,
        'SUBMISSION_LIMIT_REACHED',
      );
    }

    const title = parseOrThrow(submissionTitleSchema, input.title);
    const uploaded = await uploadLogoContestImage(
      { contestSlug: contest.slug, fileBuffer: input.fileBuffer },
      getStorage(),
    );

    const created = await getRepo().createSubmission({
      contest_id: contest.id,
      author_member_id: member.userId,
      title,
      image_ref: uploaded.storedRef,
      image_width: uploaded.width,
      image_height: uploaded.height,
    });

    const imageUrl = await signSingleImage(created.image_ref);
    return toAnonymousSubmissionDTO(created, {
      imageUrl,
      viewerMemberId: member.userId,
      hasVoted: false,
      myBcnScore: null,
      myBcnNote: null,
    });
  }

  async function updateSubmission(
    slug: string,
    viewer: LogoContestViewer,
    submissionId: string,
    input: { title?: string; fileBuffer?: Buffer },
  ): Promise<AnonymousSubmissionDTO> {
    const member = assertCanParticipate(viewer);
    const contest = await requireContest(slug);
    assertNotPublished(contest);

    if (contest.phase !== 'r1_submission') {
      throw new LogoContestError(
        'Chỉ có thể chỉnh sửa bài dự thi trong giai đoạn nộp bài Vòng 1',
        409,
        'SUBMISSION_CLOSED',
      );
    }

    const submission = await requireActiveSubmission(contest.id, submissionId);
    if (submission.author_member_id !== member.userId) {
      throw new LogoContestError(
        'Bạn không có quyền chỉnh sửa bài dự thi của thành viên khác',
        403,
        'NOT_SUBMISSION_OWNER',
      );
    }

    if (submission.screening_status === 'approved') {
      throw new LogoContestError(
        'Bài dự thi đã được duyệt sơ loại không thể chỉnh sửa',
        409,
        'APPROVED_SUBMISSION_LOCKED',
      );
    }

    if (input.title === undefined && input.fileBuffer === undefined) {
      throw new LogoContestError(
        'Vui lòng cung cấp tiêu đề hoặc tệp ảnh mới để cập nhật',
        400,
        'VALIDATION_ERROR',
      );
    }

    const patch: SubmissionUpdatePatch = {
      screening_status: 'pending',
      rejection_reason: null,
      screened_at: null,
      screened_by_label: null,
    };

    if (input.title !== undefined) {
      patch.title = parseOrThrow(submissionTitleSchema, input.title);
    }

    const oldImageRef = submission.image_ref;
    let replacedImage = false;
    if (input.fileBuffer !== undefined) {
      const uploaded = await uploadLogoContestImage(
        { contestSlug: contest.slug, fileBuffer: input.fileBuffer },
        getStorage(),
      );
      patch.image_ref = uploaded.storedRef;
      patch.image_width = uploaded.width;
      patch.image_height = uploaded.height;
      replacedImage = true;
    }

    const updated = await getRepo().updateSubmission(contest.id, submission.id, patch);

    if (replacedImage && oldImageRef && oldImageRef !== updated.image_ref) {
      await bestEffortRemoveInternalMedia([oldImageRef]);
    }

    const imageUrl = await signSingleImage(updated.image_ref);
    return toAnonymousSubmissionDTO(updated, {
      imageUrl,
      viewerMemberId: member.userId,
      hasVoted: false,
      myBcnScore: null,
      myBcnNote: null,
    });
  }

  async function deleteSubmission(
    slug: string,
    viewer: LogoContestViewer,
    submissionId: string,
  ): Promise<void> {
    const member = assertCanParticipate(viewer);
    const contest = await requireContest(slug);
    assertNotPublished(contest);

    if (contest.phase !== 'r1_submission') {
      throw new LogoContestError(
        'Chỉ có thể rút bài dự thi trong giai đoạn nộp bài Vòng 1',
        409,
        'SUBMISSION_CLOSED',
      );
    }

    const submission = await requireActiveSubmission(contest.id, submissionId);
    if (submission.author_member_id !== member.userId) {
      throw new LogoContestError(
        'Bạn không có quyền xóa bài dự thi của thành viên khác',
        403,
        'NOT_SUBMISSION_OWNER',
      );
    }

    await getRepo().updateSubmission(contest.id, submission.id, {
      deleted_at: getNow().toISOString(),
    });

    await bestEffortRemoveInternalMedia([submission.image_ref, submission.svg_file_ref]);
  }

  async function screenSubmission(
    slug: string,
    viewer: LogoContestViewer,
    submissionId: string,
    input: unknown,
  ): Promise<AnonymousSubmissionDTO> {
    const operator = assertCanOperateContest(viewer);
    const contest = await requireContest(slug);
    assertNotPublished(contest);

    if (contest.phase !== 'r1_submission') {
      throw new LogoContestError(
        'Chỉ có thể duyệt sơ loại trong giai đoạn nộp bài Vòng 1',
        409,
        'SCREENING_CLOSED',
      );
    }

    const submission = await requireActiveSubmission(contest.id, submissionId);
    assertNoSelfConflict(
      viewer,
      [submission.author_member_id],
      'Không thể tự duyệt hoặc từ chối bài dự thi của chính bạn',
    );

    const parsed = parseOrThrow(screeningDecisionSchema, input);
    const rejectionReason =
      parsed.decision === 'rejected' ? (parsed.rejectionReason?.trim() ?? null) : null;

    const updated = await getRepo().updateSubmission(contest.id, submission.id, {
      screening_status: parsed.decision,
      rejection_reason: rejectionReason,
      screened_by_label: operator.actorLabel,
      screened_at: getNow().toISOString(),
    });

    await getRepo().insertAuditLog({
      contest_id: contest.id,
      actor_type: operator.actorType,
      actor_id: operator.actorId,
      actor_label: operator.actorLabel,
      action: parsed.decision === 'approved' ? 'submission_approved' : 'submission_rejected',
      target_submission_id: submission.id,
      details_json: {
        decision: parsed.decision,
        title: updated.title,
        ...(rejectionReason ? { reason: rejectionReason } : {}),
      },
    });

    await notifyBestEffort(
      buildSubmissionScreenedNotification({
        submissionId: updated.id,
        recipientMemberId: updated.author_member_id,
        submissionTitle: updated.title,
        decision: parsed.decision,
        rejectionReason,
      }),
    );

    const imageUrl = await signSingleImage(updated.image_ref);
    return toAnonymousSubmissionDTO(updated, {
      imageUrl,
      viewerMemberId: viewer.member?.userId ?? null,
      hasVoted: false,
      myBcnScore: null,
      myBcnNote: null,
    });
  }

  async function castSingleRoundVote(params: {
    contestId: string;
    round: 'r2' | 'final_tiebreak';
    voterMemberId: string;
    submissionId: string;
    voteLimit: number;
  }): Promise<{ voted: boolean; votesUsed: number; voteLimit: number }> {
    const repo = getRepo();
    const { contestId, round, voterMemberId, submissionId, voteLimit } = params;
    const existingVotes = await repo.listVotes(contestId, round, voterMemberId);
    const sameVote = existingVotes.find((v) => v.submission_id === submissionId);

    if (sameVote) {
      await repo.deleteVote(contestId, sameVote.id);
      return {
        voted: false,
        votesUsed: Math.max(0, existingVotes.length - 1),
        voteLimit,
      };
    }

    const previousVotes = existingVotes.filter((v) => v.submission_id !== submissionId);
    for (const prev of previousVotes) {
      await repo.deleteVote(contestId, prev.id);
    }

    let inserted;
    try {
      inserted = await repo.insertVote({
        contest_id: contestId,
        round,
        voter_member_id: voterMemberId,
        submission_id: submissionId,
      });
    } catch {
      if (previousVotes.length > 0) {
        try {
          await repo.insertVote({
            contest_id: contestId,
            round,
            voter_member_id: voterMemberId,
            submission_id: previousVotes[0].submission_id,
          });
        } catch {
          // Best-effort restore only
        }
      }
      throw new LogoContestError(
        'Yêu cầu bình chọn xung đột, vui lòng thử lại',
        409,
        'VOTE_CONFLICT',
      );
    }

    const afterVotes = await repo.listVotes(contestId, round, voterMemberId);
    if (afterVotes.length > 1) {
      try {
        await repo.deleteVote(contestId, inserted.id);
      } catch {
        // Best-effort rollback only
      }
      throw new LogoContestError(
        'Yêu cầu bình chọn xung đột, vui lòng thử lại',
        409,
        'VOTE_CONFLICT',
      );
    }

    return {
      voted: true,
      votesUsed: afterVotes.length,
      voteLimit,
    };
  }

  async function castOrToggleVote(
    slug: string,
    viewer: LogoContestViewer,
    input: unknown,
  ): Promise<{ voted: boolean; votesUsed: number; voteLimit: number }> {
    const member = assertCanParticipate(viewer);
    const contest = await requireContest(slug);
    assertNotPublished(contest);

    const parsed = parseOrThrow(voteActionSchema, input);
    const repo = getRepo();

    if (contest.phase === 'r1_voting') {
      const submission = await requireActiveSubmission(contest.id, parsed.submissionId);
      if (submission.screening_status !== 'approved') {
        throw new LogoContestError(
          'Bài dự thi chưa được duyệt sơ loại nên không thể bình chọn',
          409,
          'SUBMISSION_NOT_ELIGIBLE',
        );
      }
      if (submission.author_member_id === member.userId) {
        throw new LogoContestError(
          'Không thể tự bình chọn cho bài dự thi của chính bạn',
          403,
          'SELF_VOTE_FORBIDDEN',
        );
      }

      const voteLimit = member.isBcn ? R1_BCN_VOTE_LIMIT : R1_MEMBER_VOTE_LIMIT;
      const existingVotes = await repo.listVotes(contest.id, 'r1', member.userId);
      const existing = existingVotes.find((v) => v.submission_id === submission.id);

      if (existing) {
        await repo.deleteVote(contest.id, existing.id);
        return {
          voted: false,
          votesUsed: existingVotes.length - 1,
          voteLimit,
        };
      }

      if (existingVotes.length >= voteLimit) {
        throw new LogoContestError(
          `Bạn đã sử dụng hết ${voteLimit} lượt bình chọn Vòng 1`,
          400,
          'VOTE_LIMIT_REACHED',
        );
      }

      const inserted = await repo.insertVote({
        contest_id: contest.id,
        round: 'r1',
        voter_member_id: member.userId,
        submission_id: submission.id,
      });

      const afterVotes = await repo.listVotes(contest.id, 'r1', member.userId);
      if (afterVotes.length > voteLimit) {
        try {
          await repo.deleteVote(contest.id, inserted.id);
        } catch {
          // Best-effort rollback only
        }
        throw new LogoContestError(
          `Bạn đã sử dụng hết ${voteLimit} lượt bình chọn Vòng 1`,
          400,
          'VOTE_LIMIT_REACHED',
        );
      }

      const allRoundVotes = await repo.listVotes(contest.id, 'r1');
      const currentVoteCount = allRoundVotes.filter(
        (v) => v.submission_id === submission.id,
      ).length;
      await notifyBestEffort(
        buildSubmissionVoteNotification({
          contestId: contest.id,
          round: 'r1',
          submissionId: submission.id,
          recipientMemberId: submission.author_member_id,
          submissionTitle: submission.title,
          currentVoteCount,
        }),
      );

      return {
        voted: true,
        votesUsed: afterVotes.length,
        voteLimit,
      };
    }

    if (contest.phase === 'r2_voting') {
      if (member.isBcn) {
        throw new LogoContestError(
          'Thành viên Ban Chủ nhiệm chấm điểm chuyên môn Vòng 2, không bỏ phiếu thành viên',
          403,
          'BCN_R2_VOTE_FORBIDDEN',
        );
      }

      const submission = await requireActiveSubmission(contest.id, parsed.submissionId);
      if (submission.r2_status !== 'finalist') {
        throw new LogoContestError(
          'Chỉ các phương án lọt vào Vòng 2 mới được bình chọn',
          409,
          'SUBMISSION_NOT_ELIGIBLE',
        );
      }
      if (submission.author_member_id === member.userId) {
        throw new LogoContestError(
          'Không thể tự bình chọn cho bài dự thi của chính bạn',
          403,
          'SELF_VOTE_FORBIDDEN',
        );
      }

      const voteResult = await castSingleRoundVote({
        contestId: contest.id,
        round: 'r2',
        voterMemberId: member.userId,
        submissionId: submission.id,
        voteLimit: R2_MEMBER_VOTE_LIMIT,
      });

      if (voteResult.voted) {
        const allRoundVotes = await repo.listVotes(contest.id, 'r2');
        const currentVoteCount = allRoundVotes.filter(
          (v) => v.submission_id === submission.id,
        ).length;
        await notifyBestEffort(
          buildSubmissionVoteNotification({
            contestId: contest.id,
            round: 'r2',
            submissionId: submission.id,
            recipientMemberId: submission.author_member_id,
            submissionTitle: submission.title,
            currentVoteCount,
          }),
        );
      }

      return voteResult;
    }

    if (contest.phase === 'final_tiebreak') {
      if (
        !contest.tiebreak_ends_at ||
        getNow().getTime() > new Date(contest.tiebreak_ends_at).getTime()
      ) {
        throw new LogoContestError(
          'Phiên bình chọn tie-break 24h đã hết thời hạn',
          409,
          'TIEBREAK_EXPIRED',
        );
      }

      const submission = await requireActiveSubmission(contest.id, parsed.submissionId);
      if (!submission.is_tiebreak_candidate) {
        throw new LogoContestError(
          'Bài dự thi không nằm trong danh sách bình chọn tie-break',
          409,
          'SUBMISSION_NOT_ELIGIBLE',
        );
      }
      if (submission.author_member_id === member.userId) {
        throw new LogoContestError(
          'Không thể tự bình chọn cho bài dự thi của chính bạn',
          403,
          'SELF_VOTE_FORBIDDEN',
        );
      }

      const voteResult = await castSingleRoundVote({
        contestId: contest.id,
        round: 'final_tiebreak',
        voterMemberId: member.userId,
        submissionId: submission.id,
        voteLimit: TIEBREAK_VOTE_LIMIT,
      });

      if (voteResult.voted) {
        const allRoundVotes = await repo.listVotes(contest.id, 'final_tiebreak');
        const currentVoteCount = allRoundVotes.filter(
          (v) => v.submission_id === submission.id,
        ).length;
        await notifyBestEffort(
          buildSubmissionVoteNotification({
            contestId: contest.id,
            round: 'final_tiebreak',
            submissionId: submission.id,
            recipientMemberId: submission.author_member_id,
            submissionTitle: submission.title,
            currentVoteCount,
          }),
        );
      }

      return voteResult;
    }

    throw new LogoContestError(
      'Hiện tại không trong thời gian bình chọn',
      409,
      'VOTING_CLOSED',
    );
  }

  async function submitR2Supplement(
    slug: string,
    viewer: LogoContestViewer,
    submissionId: string,
    input: { meaningText: string; svgBuffer: Buffer },
  ): Promise<AnonymousSubmissionDTO> {
    const member = assertCanParticipate(viewer);
    const contest = await requireContest(slug);
    assertNotPublished(contest);

    if (contest.phase !== 'r2_supplement') {
      throw new LogoContestError(
        'Hiện tại không trong giai đoạn bổ sung ý nghĩa và tệp SVG Vòng 2',
        409,
        'SUPPLEMENT_CLOSED',
      );
    }

    const submission = await requireActiveSubmission(contest.id, submissionId);
    if (submission.author_member_id !== member.userId) {
      throw new LogoContestError(
        'Bạn không có quyền bổ sung tài liệu cho bài dự thi của thành viên khác',
        403,
        'NOT_SUBMISSION_OWNER',
      );
    }
    if (submission.r2_status !== 'finalist') {
      throw new LogoContestError(
        'Chỉ các phương án lọt vào Vòng 2 mới cần bổ sung ý nghĩa và SVG',
        403,
        'NOT_FINALIST',
      );
    }

    const meaningText = parseOrThrow(supplementMeaningSchema, input.meaningText);
    const uploadedSvg = await uploadLogoContestSvg(
      { contestSlug: contest.slug, fileBuffer: input.svgBuffer },
      getStorage(),
    );

    const oldSvgRef = submission.svg_file_ref;
    const updated = await getRepo().updateSubmission(contest.id, submission.id, {
      meaning_text: meaningText,
      svg_file_ref: uploadedSvg.storedRef,
      svg_uploaded_at: getNow().toISOString(),
      supplement_status: 'submitted',
      supplement_revision_reason: null,
    });

    if (oldSvgRef && oldSvgRef !== uploadedSvg.storedRef) {
      await bestEffortRemoveInternalMedia([oldSvgRef]);
    }

    const imageUrl = await signSingleImage(updated.image_ref);
    return toAnonymousSubmissionDTO(updated, {
      imageUrl,
      viewerMemberId: member.userId,
      hasVoted: false,
      myBcnScore: null,
      myBcnNote: null,
    });
  }

  async function requestSupplementRevision(
    slug: string,
    viewer: LogoContestViewer,
    submissionId: string,
    input: unknown,
  ): Promise<AnonymousSubmissionDTO> {
    const operator = assertCanOperateContest(viewer);
    const contest = await requireContest(slug);
    assertNotPublished(contest);

    if (contest.phase !== 'r2_supplement') {
      throw new LogoContestError(
        'Chỉ có thể yêu cầu nộp lại hồ sơ bổ sung trong giai đoạn R2 Supplement',
        409,
        'SUPPLEMENT_CLOSED',
      );
    }

    const submission = await requireActiveSubmission(contest.id, submissionId);
    assertNoSelfConflict(
      viewer,
      [submission.author_member_id],
      'Không thể yêu cầu chỉnh sửa hồ sơ bổ sung trên bài dự thi của chính bạn',
    );

    if (submission.r2_status !== 'finalist') {
      throw new LogoContestError(
        'Bài dự thi không nằm trong danh sách chung kết Vòng 2',
        409,
        'NOT_FINALIST',
      );
    }

    const parsed = parseOrThrow(supplementRevisionSchema, input);
    const updated = await getRepo().updateSubmission(contest.id, submission.id, {
      supplement_status: 'revision_requested',
      supplement_revision_reason: parsed.reason,
    });

    await getRepo().insertAuditLog({
      contest_id: contest.id,
      actor_type: operator.actorType,
      actor_id: operator.actorId,
      actor_label: operator.actorLabel,
      action: 'supplement_revision_requested',
      target_submission_id: submission.id,
      details_json: {
        anonymousCode: updated.anonymous_code,
        reason: parsed.reason,
      },
    });

    await notifyBestEffort(
      buildSupplementRevisionNotification({
        submissionId: updated.id,
        recipientMemberId: updated.author_member_id,
        submissionTitle: updated.title,
        anonymousCode: updated.anonymous_code,
        reason: parsed.reason,
      }),
    );

    const imageUrl = await signSingleImage(updated.image_ref);
    return toAnonymousSubmissionDTO(updated, {
      imageUrl,
      viewerMemberId: viewer.member?.userId ?? null,
      hasVoted: false,
      myBcnScore: null,
      myBcnNote: null,
    });
  }

  async function downloadSubmissionSvg(
    slug: string,
    viewer: LogoContestViewer,
    submissionId: string,
  ): Promise<{ buffer: Buffer; filename: string }> {
    assertCanOperateContest(viewer);
    const contest = await requireContest(slug);

    const allowedSvgPhases: ReadonlySet<ContestPhase> = new Set([
      'r2_supplement',
      'r2_voting',
      'r2_locked',
      'final_tiebreak',
      'published',
    ]);
    if (!allowedSvgPhases.has(contest.phase)) {
      throw new LogoContestError(
        'Tệp SVG chỉ khả dụng kể từ giai đoạn bổ sung Vòng 2',
        409,
        'SVG_NOT_AVAILABLE',
      );
    }

    const submission = await requireActiveSubmission(contest.id, submissionId);
    if (!submission.svg_file_ref) {
      throw new LogoContestError('Bài dự thi chưa có tệp SVG', 404, 'SVG_NOT_FOUND');
    }

    const buffer = await downloadLogoContestSvg(submission.svg_file_ref, getStorage());
    const codePart = submission.anonymous_code
      ? submission.anonymous_code.replace(/[^a-zA-Z0-9_-]/g, '')
      : submission.id.slice(0, 8);
    const safeCode = codePart || submission.id.slice(0, 8);

    return {
      buffer,
      filename: `logo-${safeCode}.svg`,
    };
  }

  async function disqualifyOverdueFinalist(
    slug: string,
    viewer: LogoContestViewer,
    submissionId: string,
    input?: { promoteSubmissionId?: string },
  ): Promise<{ disqualifiedId: string; promotedId: string | null }> {
    const operator = assertCanOperateContest(viewer);
    const contest = await requireContest(slug);
    assertNotPublished(contest);

    if (contest.phase !== 'r2_supplement') {
      throw new LogoContestError(
        'Chỉ có thể loại thí sinh quá hạn bổ sung trong giai đoạn R2 Supplement',
        409,
        'INVALID_PHASE',
      );
    }

    const target = await requireActiveSubmission(contest.id, submissionId);
    if (target.r2_status !== 'finalist') {
      throw new LogoContestError(
        'Chỉ có thể loại các bài dự thi đang ở trạng thái chung kết Vòng 2',
        409,
        'NOT_FINALIST',
      );
    }

    // Conflict guard runs ONLY against the target finalist author (never reserve authors)
    assertNoSelfConflict(
      viewer,
      [target.author_member_id],
      'Không thể tự loại bài dự thi của chính bạn',
    );

    const allSubmissions = await getRepo().listSubmissions(contest.id);
    const remainingFinalists = allSubmissions.filter(
      (s) => s.r2_status === 'finalist' && s.id !== target.id,
    );
    const reserves = allSubmissions.filter((s) => s.r2_status === 'reserve');

    if (remainingFinalists.length === 0 && reserves.length === 0) {
      throw new LogoContestError(
        'Không thể loại thí sinh chung kết cuối cùng khi không còn bài dự bị',
        409,
        'LAST_FINALIST_CANNOT_DISQUALIFY',
      );
    }

    const promotion = selectNextReservePromotion(
      reserves.map((r) => ({ id: r.id, voteCount: r.r1_vote_count })),
    );

    let promotedSubmission: SubmissionRow | null = null;
    if (promotion.kind === 'tied') {
      const tiedSet = new Set(promotion.tiedSubmissionIds);
      const tiedReserves = reserves
        .filter((r) => tiedSet.has(r.id))
        .sort((a, b) => (a.anonymous_code ?? a.id).localeCompare(b.anonymous_code ?? b.id));

      const promoteId = input?.promoteSubmissionId;
      if (!promoteId) {
        const codeList = formatAnonymousCodes(tiedReserves).join(', ');
        throw new LogoContestError(
          `Nhiều bài dự bị đồng hạng phiếu Vòng 1 (${codeList}), vui lòng chọn một phương án để đôn lên thay thế`,
          409,
          'RESERVE_TIE_SELECTION_REQUIRED',
        );
      }

      const validPromoteId = parseOrThrow(uuidSchema, promoteId);
      if (!tiedSet.has(validPromoteId)) {
        throw new LogoContestError(
          'Phương án dự bị được chọn không thuộc nhóm đồng hạng cao nhất',
          400,
          'INVALID_RESERVE_SELECTION',
        );
      }

      assertNoSelfConflict(
        viewer,
        tiedReserves.map((r) => r.author_member_id),
        'Không thể chọn đôn bài dự bị khi có bài của chính bạn trong nhóm đồng hạng',
      );

      promotedSubmission = tiedReserves.find((r) => r.id === validPromoteId) ?? null;
    } else if (promotion.kind === 'auto') {
      promotedSubmission = reserves.find((r) => r.id === promotion.submissionId) ?? null;
    }

    const updates: Array<{ id: string; patch: SubmissionUpdatePatch }> = [
      {
        id: target.id,
        patch: {
          r2_status: 'disqualified_overdue',
        },
      },
    ];

    if (promotedSubmission) {
      updates.push({
        id: promotedSubmission.id,
        patch: {
          r2_status: 'finalist',
          supplement_status: 'pending',
          supplement_revision_reason: null,
        },
      });
    }

    await getRepo().updateSubmissionsBulk(contest.id, updates);

    await getRepo().insertAuditLog({
      contest_id: contest.id,
      actor_type: operator.actorType,
      actor_id: operator.actorId,
      actor_label: operator.actorLabel,
      action: 'overdue_disqualified',
      target_submission_id: target.id,
      details_json: {
        disqualifiedCode: target.anonymous_code,
        promotedCode: promotedSubmission?.anonymous_code ?? null,
      },
    });

    await notifyBestEffort(
      buildOverdueDisqualifiedNotification({
        submissionId: target.id,
        recipientMemberId: target.author_member_id,
        submissionTitle: target.title,
        anonymousCode: target.anonymous_code,
      }),
    );
    if (promotedSubmission) {
      await notifyBestEffort(
        buildReservePromotedNotification({
          submissionId: promotedSubmission.id,
          recipientMemberId: promotedSubmission.author_member_id,
          submissionTitle: promotedSubmission.title,
          anonymousCode: promotedSubmission.anonymous_code,
        }),
      );
    }

    return {
      disqualifiedId: target.id,
      promotedId: promotedSubmission?.id ?? null,
    };
  }

  async function upsertBcnScore(
    slug: string,
    viewer: LogoContestViewer,
    input: { submissionId: string; score: number; note?: string | null },
  ): Promise<{ submissionId: string; score: number; note: string | null }> {
    const member = assertCanParticipate(viewer);
    if (!member.isBcn) {
      throw new LogoContestError(
        'Chỉ thành viên Ban Chủ nhiệm mới có quyền chấm điểm chuyên môn',
        403,
        'BCN_REQUIRED',
      );
    }

    const contest = await requireContest(slug);
    assertNotPublished(contest);

    if (contest.phase !== 'r2_voting') {
      throw new LogoContestError(
        'Chỉ có thể chấm điểm Ban Chủ nhiệm trong giai đoạn bình chọn & chấm điểm Vòng 2',
        409,
        'SCORING_CLOSED',
      );
    }

    const submissionId = parseOrThrow(uuidSchema, input?.submissionId);
    const parsedScore = parseOrThrow(bcnScoreSchema, {
      score: input?.score,
      note: input?.note,
    });

    const submission = await requireActiveSubmission(contest.id, submissionId);
    if (submission.r2_status !== 'finalist') {
      throw new LogoContestError(
        'Chỉ được chấm điểm cho các phương án lọt vào Vòng 2',
        400,
        'NOT_FINALIST',
      );
    }

    if (submission.author_member_id === member.userId) {
      throw new LogoContestError(
        'Không thể tự chấm điểm cho bài dự thi của chính bạn',
        403,
        'SELF_SCORE_FORBIDDEN',
      );
    }

    const normalizedNote = parsedScore.note && parsedScore.note.length > 0 ? parsedScore.note : null;
    const saved = await getRepo().upsertBcnScore({
      contest_id: contest.id,
      submission_id: submission.id,
      judge_member_id: member.userId,
      score: parsedScore.score,
      note: normalizedNote,
    });

    return {
      submissionId: saved.submission_id,
      score: saved.score,
      note: saved.note,
    };
  }

  async function handlePhaseAction(
    slug: string,
    viewer: LogoContestViewer,
    input: unknown,
  ): Promise<{ phase: ContestPhase }> {
    const operator = assertCanOperateContest(viewer);
    const contest = await requireContest(slug);
    assertNotPublished(contest);

    const parsed = parseOrThrow(phaseActionSchema, input);
    const repo = getRepo();

    if (parsed.action === 'disqualify_overdue') {
      await disqualifyOverdueFinalist(slug, viewer, parsed.submissionId, {
        promoteSubmissionId: parsed.promoteSubmissionId,
      });
      return { phase: contest.phase };
    }

    if (parsed.action === 'extend_tiebreak') {
      if (contest.phase !== 'final_tiebreak') {
        throw new LogoContestError(
          'Chỉ có thể gia hạn khi cuộc thi đang ở giai đoạn Tie-break chung cuộc',
          409,
          'INVALID_PHASE',
        );
      }
      const tiebreakEndsAt = new Date(getNow().getTime() + TIEBREAK_DURATION_MS).toISOString();
      await repo.updateContest(contest.id, { tiebreak_ends_at: tiebreakEndsAt });
      await repo.insertAuditLog({
        contest_id: contest.id,
        actor_type: operator.actorType,
        actor_id: operator.actorId,
        actor_label: operator.actorLabel,
        action: 'tiebreak_extended',
        target_submission_id: null,
        details_json: { tiebreakEndsAt },
      });
      return { phase: 'final_tiebreak' };
    }

    if (parsed.action === 'close_tiebreak_early') {
      if (contest.phase !== 'final_tiebreak') {
        throw new LogoContestError(
          'Chỉ có thể đóng sớm khi cuộc thi đang ở giai đoạn Tie-break chung cuộc',
          409,
          'INVALID_PHASE',
        );
      }
      const closedAt = getNow().toISOString();
      await repo.updateContest(contest.id, { tiebreak_ends_at: closedAt });
      await repo.insertAuditLog({
        contest_id: contest.id,
        actor_type: operator.actorType,
        actor_id: operator.actorId,
        actor_label: operator.actorLabel,
        action: 'tiebreak_closed_early',
        target_submission_id: null,
        details_json: { closedAt },
      });
      return { phase: 'final_tiebreak' };
    }

    if (parsed.action === 'resolve_r1_tiebreak') {
      if (contest.phase !== 'r1_tiebreak') {
        throw new LogoContestError(
          'Cuộc thi không ở giai đoạn phân xử đồng hạng Vòng 1',
          409,
          'INVALID_PHASE',
        );
      }

      const submissions = await repo.listSubmissions(contest.id);
      const confirmed = submissions.filter((s) => s.r2_status === 'finalist');
      const tiedEntries = submissions.filter((s) => s.r2_status === 'cutoff_tied');
      const existingReserves = submissions.filter((s) => s.r2_status === 'reserve');
      const quota = resolveQuotaFallback(submissions, contest.finalist_quota);
      const remainingSlots = quota - confirmed.length;

      const uniqueSelected = new Set(parsed.selectedSubmissionIds);
      if (uniqueSelected.size !== parsed.selectedSubmissionIds.length) {
        throw new LogoContestError(
          'Danh sách phương án được chọn không được trùng lặp',
          400,
          'DUPLICATE_SELECTION',
        );
      }
      if (parsed.selectedSubmissionIds.length !== remainingSlots) {
        throw new LogoContestError(
          `Vui lòng chọn đúng ${remainingSlots} phương án để đủ ${quota} suất vào Vòng 2`,
          400,
          'INVALID_TIEBREAK_COUNT',
        );
      }

      const tiedById = new Map(tiedEntries.map((entry) => [entry.id, entry]));
      for (const id of parsed.selectedSubmissionIds) {
        if (!tiedById.has(id)) {
          throw new LogoContestError(
            'Phương án được chọn không nằm trong danh sách đồng hạng ranh giới',
            400,
            'INVALID_TIEBREAK_SELECTION',
          );
        }
      }

      assertNoSelfConflict(
        viewer,
        tiedEntries.map((entry) => entry.author_member_id),
        'Không thể phân xử đồng hạng ranh giới khi có bài dự thi của chính bạn trong nhóm đồng hạng',
      );

      const selectedRows = parsed.selectedSubmissionIds.map((id) => tiedById.get(id)!);
      const demotedRows = tiedEntries.filter((entry) => !uniqueSelected.has(entry.id));

      const updates: Array<{ id: string; patch: SubmissionUpdatePatch }> = [];
      selectedRows.forEach((row, index) => {
        updates.push({
          id: row.id,
          patch: {
            r2_status: 'finalist',
            r2_rank_order: confirmed.length + index + 1,
            supplement_status: 'pending',
            supplement_revision_reason: null,
          },
        });
      });

      demotedRows.forEach((row, index) => {
        updates.push({
          id: row.id,
          patch: {
            r2_status: 'reserve',
            r2_rank_order: quota + 1 + index,
          },
        });
      });

      existingReserves
        .sort((a, b) => (a.r2_rank_order ?? 999) - (b.r2_rank_order ?? 999))
        .forEach((row, index) => {
          updates.push({
            id: row.id,
            patch: {
              r2_rank_order: quota + 1 + demotedRows.length + index,
            },
          });
        });

      await repo.updateSubmissionsBulk(contest.id, updates);
      await repo.updateContest(contest.id, {
        phase: 'r2_supplement',
        phase_deadline_at: null,
      });

      await repo.insertAuditLog({
        contest_id: contest.id,
        actor_type: operator.actorType,
        actor_id: operator.actorId,
        actor_label: operator.actorLabel,
        action: 'r1_tiebreak_resolved',
        target_submission_id: null,
        details_json: {
          selectedCodes: formatAnonymousCodes(selectedRows),
          demotedCodes: formatAnonymousCodes(demotedRows),
        },
      });

      await notifyBestEffort(
        buildContestPhaseNotification({
          contestId: contest.id,
          contestTitle: contest.title,
          phase: 'r2_supplement',
        }),
      );
      for (const row of selectedRows) {
        await notifyBestEffort(
          buildFinalistSelectedNotification({
            contestId: contest.id,
            submissionId: row.id,
            recipientMemberId: row.author_member_id,
            submissionTitle: row.title,
            anonymousCode: row.anonymous_code,
          }),
        );
      }

      return { phase: 'r2_supplement' };
    }

    if (parsed.action === 'resolve_final_tiebreak') {
      if (contest.phase !== 'final_tiebreak') {
        throw new LogoContestError(
          'Cuộc thi không ở giai đoạn phân xử Tie-break chung cuộc',
          409,
          'INVALID_PHASE',
        );
      }

      if (
        !contest.tiebreak_ends_at ||
        getNow().getTime() < new Date(contest.tiebreak_ends_at).getTime()
      ) {
        throw new LogoContestError(
          'Chỉ có thể phân xử thủ công sau khi hết thời gian bình chọn tie-break 24h',
          409,
          'TIEBREAK_ACTIVE',
        );
      }

      const [submissions, tbVotes] = await Promise.all([
        repo.listSubmissions(contest.id),
        repo.listVotes(contest.id, 'final_tiebreak'),
      ]);

      const candidates = submissions.filter((s) => s.is_tiebreak_candidate === true);
      const counts = new Map<string, number>();
      for (const vote of tbVotes) {
        counts.set(vote.submission_id, (counts.get(vote.submission_id) ?? 0) + 1);
      }

      const maxVotes = Math.max(0, ...candidates.map((c) => counts.get(c.id) ?? 0));
      const topTiedCandidates = candidates.filter((c) => (counts.get(c.id) ?? 0) === maxVotes);

      if (!topTiedCandidates.some((c) => c.id === parsed.winnerSubmissionId)) {
        throw new LogoContestError(
          'Phương án được chọn không nằm trong nhóm dẫn đầu đồng hạng',
          400,
          'INVALID_WINNER_SELECTION',
        );
      }

      assertNoSelfConflict(
        viewer,
        topTiedCandidates.map((c) => c.author_member_id),
        'Không thể phân xử kết quả chung cuộc khi có bài dự thi của chính bạn trong nhóm đồng hạng',
      );

      await repo.updateSubmissionsBulk(
        contest.id,
        candidates.map((c) => ({
          id: c.id,
          patch: { tiebreak_vote_count: counts.get(c.id) ?? 0 },
        })),
      );

      const refreshedSubmissions = await repo.listSubmissions(contest.id);
      await publishContest({
        contest,
        submissions: refreshedSubmissions,
        winnerSubmissionId: parsed.winnerSubmissionId,
        tiebreakUsed: true,
        resolutionReason: parsed.resolutionReason,
        operator,
      });

      return { phase: 'published' };
    }

    // parsed.action === 'advance_phase'
    const assertTargetPhase = (expected: ContestPhase) => {
      if (parsed.targetPhase !== undefined && parsed.targetPhase !== expected) {
        throw new LogoContestError(
          'Chuyển giai đoạn không hợp lệ theo quy trình một chiều',
          409,
          'INVALID_PHASE_TRANSITION',
        );
      }
    };

    const nextDeadline = parsed.phaseDeadlineAt ?? null;

    if (contest.phase === 'draft') {
      assertTargetPhase('r1_submission');
      await repo.updateContest(contest.id, {
        phase: 'r1_submission',
        phase_deadline_at: nextDeadline,
      });
      await repo.insertAuditLog({
        contest_id: contest.id,
        actor_type: operator.actorType,
        actor_id: operator.actorId,
        actor_label: operator.actorLabel,
        action: 'phase_changed',
        target_submission_id: null,
        details_json: { fromPhase: 'draft', toPhase: 'r1_submission' },
      });
      await notifyBestEffort(
        buildContestPhaseNotification({
          contestId: contest.id,
          contestTitle: contest.title,
          phase: 'r1_submission',
        }),
      );
      return { phase: 'r1_submission' };
    }

    if (contest.phase === 'r1_submission') {
      assertTargetPhase('r1_voting');
      const submissions = await repo.listSubmissions(contest.id);
      const approved = submissions.filter((s) => s.screening_status === 'approved');
      const pending = submissions.filter((s) => s.screening_status === 'pending');

      if (approved.length < 1) {
        throw new LogoContestError(
          'Cần ít nhất 1 bài dự thi đã duyệt sơ loại để mở bình chọn Vòng 1',
          409,
          'NO_APPROVED_SUBMISSIONS',
        );
      }

      if (pending.length > 0 && !parsed.confirmPendingSkip) {
        throw new LogoContestError(
          `Vẫn còn ${pending.length} bài dự thi đang chờ duyệt sơ loại`,
          409,
          'PENDING_SUBMISSIONS_EXIST',
        );
      }

      const codeMap = assignAnonymousCodes(
        approved.map((s) => s.id),
        getRandomInt,
      );
      await repo.updateSubmissionsBulk(
        contest.id,
        approved.map((s) => ({
          id: s.id,
          patch: { anonymous_code: codeMap.get(s.id) ?? null },
        })),
      );

      await repo.updateContest(contest.id, {
        phase: 'r1_voting',
        phase_deadline_at: nextDeadline,
      });
      await repo.insertAuditLog({
        contest_id: contest.id,
        actor_type: operator.actorType,
        actor_id: operator.actorId,
        actor_label: operator.actorLabel,
        action: 'phase_changed',
        target_submission_id: null,
        details_json: {
          fromPhase: 'r1_submission',
          toPhase: 'r1_voting',
          approvedCount: approved.length,
          skippedPendingCount: pending.length,
        },
      });
      await notifyBestEffort(
        buildContestPhaseNotification({
          contestId: contest.id,
          contestTitle: contest.title,
          phase: 'r1_voting',
        }),
      );
      return { phase: 'r1_voting' };
    }

    if (contest.phase === 'r1_voting') {
      const [submissions, r1Votes] = await Promise.all([
        repo.listSubmissions(contest.id),
        repo.listVotes(contest.id, 'r1'),
      ]);
      const approved = submissions.filter((s) => s.screening_status === 'approved');
      const voteCounts = new Map<string, number>();
      for (const v of r1Votes) {
        voteCounts.set(v.submission_id, (voteCounts.get(v.submission_id) ?? 0) + 1);
      }

      const cutoff = computeR1Cutoff(
        approved.map((s) => ({
          id: s.id,
          authorMemberId: s.author_member_id,
          voteCount: voteCounts.get(s.id) ?? 0,
        })),
      );

      const nextPhase: ContestPhase =
        cutoff.cutoffTiedIds.length > 0 ? 'r1_tiebreak' : 'r2_supplement';
      assertTargetPhase(nextPhase);

      const confirmedSet = new Set(cutoff.confirmedFinalistIds);
      const cutoffTiedSet = new Set(cutoff.cutoffTiedIds);
      const confirmedRank = new Map(
        cutoff.confirmedFinalistIds.map((id, idx) => [id, idx + 1]),
      );
      const reserveRank = new Map(
        cutoff.reserveRankedIds.map((id, idx) => [id, cutoff.quota + 1 + idx]),
      );

      await repo.updateSubmissionsBulk(
        contest.id,
        approved.map((s) => {
          const r1VoteCount = voteCounts.get(s.id) ?? 0;
          if (confirmedSet.has(s.id)) {
            return {
              id: s.id,
              patch: {
                r1_vote_count: r1VoteCount,
                r2_status: 'finalist',
                r2_rank_order: confirmedRank.get(s.id) ?? null,
                supplement_status: 'pending',
                supplement_revision_reason: null,
              },
            };
          }
          if (cutoffTiedSet.has(s.id)) {
            return {
              id: s.id,
              patch: {
                r1_vote_count: r1VoteCount,
                r2_status: 'cutoff_tied',
                r2_rank_order: null,
              },
            };
          }
          return {
            id: s.id,
            patch: {
              r1_vote_count: r1VoteCount,
              r2_status: 'reserve',
              r2_rank_order: reserveRank.get(s.id) ?? null,
            },
          };
        }),
      );

      await repo.updateContest(contest.id, {
        phase: nextPhase,
        finalist_quota: cutoff.quota,
        phase_deadline_at: nextDeadline,
      });

      const tiedRows = approved.filter((s) => cutoffTiedSet.has(s.id));
      await repo.insertAuditLog({
        contest_id: contest.id,
        actor_type: operator.actorType,
        actor_id: operator.actorId,
        actor_label: operator.actorLabel,
        action: 'phase_changed',
        target_submission_id: null,
        details_json: {
          fromPhase: 'r1_voting',
          toPhase: nextPhase,
          quota: cutoff.quota,
          confirmedCount: cutoff.confirmedFinalistIds.length,
          cutoffTiedCodes: formatAnonymousCodes(tiedRows),
        },
      });

      if (nextPhase === 'r2_supplement') {
        await notifyBestEffort(
          buildContestPhaseNotification({
            contestId: contest.id,
            contestTitle: contest.title,
            phase: 'r2_supplement',
          }),
        );
      }
      for (const row of approved) {
        if (confirmedSet.has(row.id)) {
          await notifyBestEffort(
            buildFinalistSelectedNotification({
              contestId: contest.id,
              submissionId: row.id,
              recipientMemberId: row.author_member_id,
              submissionTitle: row.title,
              anonymousCode: row.anonymous_code,
            }),
          );
        }
      }

      return { phase: nextPhase };
    }

    if (contest.phase === 'r1_tiebreak') {
      throw new LogoContestError(
        'Vui lòng phân xử đồng hạng ranh giới Vòng 1 trước khi chuyển giai đoạn',
        409,
        'TIEBREAK_RESOLUTION_REQUIRED',
      );
    }

    if (contest.phase === 'r2_supplement') {
      assertTargetPhase('r2_voting');
      const submissions = await repo.listSubmissions(contest.id);
      const finalists = submissions.filter((s) => s.r2_status === 'finalist');
      if (finalists.length < 1) {
        throw new LogoContestError(
          'Cần ít nhất 1 phương án chung kết để mở bình chọn Vòng 2',
          409,
          'NO_FINALISTS',
        );
      }

      const incomplete = finalists.filter(
        (s) =>
          s.supplement_status !== 'submitted' ||
          !s.meaning_text ||
          s.meaning_text.trim().length === 0 ||
          !s.svg_file_ref,
      );
      if (incomplete.length > 0) {
        const codes = formatAnonymousCodes(incomplete).join(', ');
        throw new LogoContestError(
          `Vẫn còn phương án chưa hoàn tất bổ sung ý nghĩa và tệp SVG hợp lệ (${codes})`,
          409,
          'INCOMPLETE_SUPPLEMENTS',
        );
      }

      await repo.updateContest(contest.id, {
        phase: 'r2_voting',
        phase_deadline_at: nextDeadline,
      });
      await repo.insertAuditLog({
        contest_id: contest.id,
        actor_type: operator.actorType,
        actor_id: operator.actorId,
        actor_label: operator.actorLabel,
        action: 'phase_changed',
        target_submission_id: null,
        details_json: {
          fromPhase: 'r2_supplement',
          toPhase: 'r2_voting',
          finalistCount: finalists.length,
        },
      });
      await notifyBestEffort(
        buildContestPhaseNotification({
          contestId: contest.id,
          contestTitle: contest.title,
          phase: 'r2_voting',
        }),
      );
      return { phase: 'r2_voting' };
    }

    if (contest.phase === 'r2_voting') {
      assertTargetPhase('r2_locked');
      const [submissions, r2Votes, bcnScores] = await Promise.all([
        repo.listSubmissions(contest.id),
        repo.listVotes(contest.id, 'r2'),
        repo.listBcnScores(contest.id),
      ]);

      const finalists = submissions.filter((s) => s.r2_status === 'finalist');
      const r2Counts = new Map<string, number>();
      for (const v of r2Votes) {
        r2Counts.set(v.submission_id, (r2Counts.get(v.submission_id) ?? 0) + 1);
      }

      const bcnScoresBySub = new Map<string, number[]>();
      for (const scoreRow of bcnScores) {
        const list = bcnScoresBySub.get(scoreRow.submission_id) ?? [];
        list.push(scoreRow.score);
        bcnScoresBySub.set(scoreRow.submission_id, list);
      }

      const scoring = computeR2Scoring(
        finalists.map((f) => ({
          id: f.id,
          voteCount: r2Counts.get(f.id) ?? 0,
          bcnScores: bcnScoresBySub.get(f.id) ?? [],
        })),
      );

      const leaderSet = new Set(scoring.leaderIds);
      await repo.updateSubmissionsBulk(
        contest.id,
        scoring.results.map((res) => ({
          id: res.id,
          patch: {
            r2_vote_count: res.voteCount,
            r2_vote_score: res.voteScore,
            r2_bcn_count: res.bcnCount,
            r2_bcn_score: res.bcnScore,
            r2_total_score: res.totalScore,
            is_tiebreak_candidate: scoring.hasTieAtFirst && leaderSet.has(res.id),
          },
        })),
      );

      const r2LockedAt = getNow().toISOString();
      await repo.updateContest(contest.id, {
        phase: 'r2_locked',
        r2_locked_at: r2LockedAt,
        phase_deadline_at: nextDeadline,
      });

      const leaderRows = finalists.filter((f) => leaderSet.has(f.id));
      await repo.insertAuditLog({
        contest_id: contest.id,
        actor_type: operator.actorType,
        actor_id: operator.actorId,
        actor_label: operator.actorLabel,
        action: 'phase_changed',
        target_submission_id: null,
        details_json: {
          fromPhase: 'r2_voting',
          toPhase: 'r2_locked',
          hasTieAtFirst: scoring.hasTieAtFirst,
          leaderCodes: formatAnonymousCodes(leaderRows),
        },
      });

      return { phase: 'r2_locked' };
    }

    if (contest.phase === 'r2_locked') {
      const submissions = await repo.listSubmissions(contest.id);
      const finalists = submissions.filter((s) => s.r2_status === 'finalist');
      const tiebreakCandidates = finalists.filter((s) => s.is_tiebreak_candidate === true);
      const hasTieAtFirst = tiebreakCandidates.length > 1;

      if (hasTieAtFirst) {
        assertTargetPhase('final_tiebreak');
        const tiebreakEndsAt = new Date(getNow().getTime() + TIEBREAK_DURATION_MS).toISOString();
        await repo.updateContest(contest.id, {
          phase: 'final_tiebreak',
          tiebreak_ends_at: tiebreakEndsAt,
          phase_deadline_at: nextDeadline,
        });
        await repo.insertAuditLog({
          contest_id: contest.id,
          actor_type: operator.actorType,
          actor_id: operator.actorId,
          actor_label: operator.actorLabel,
          action: 'phase_changed',
          target_submission_id: null,
          details_json: {
            fromPhase: 'r2_locked',
            toPhase: 'final_tiebreak',
            tiebreakEndsAt,
            candidateCodes: formatAnonymousCodes(tiebreakCandidates),
          },
        });
        await notifyBestEffort(
          buildContestPhaseNotification({
            contestId: contest.id,
            contestTitle: contest.title,
            phase: 'final_tiebreak',
          }),
        );
        return { phase: 'final_tiebreak' };
      }

      assertTargetPhase('published');
      const sortedFinalists = [...finalists].sort(
        (a, b) => (b.r2_total_score ?? -1) - (a.r2_total_score ?? -1),
      );
      const winner = sortedFinalists[0];
      if (!winner) {
        throw new LogoContestError(
          'Không tìm thấy bài thắng cuộc để công bố',
          409,
          'NO_FINALISTS',
        );
      }

      await publishContest({
        contest,
        submissions,
        winnerSubmissionId: winner.id,
        tiebreakUsed: false,
        resolutionReason: null,
        operator,
      });
      return { phase: 'published' };
    }

    // contest.phase === 'final_tiebreak'
    assertTargetPhase('published');
    if (
      !contest.tiebreak_ends_at ||
      getNow().getTime() < new Date(contest.tiebreak_ends_at).getTime()
    ) {
      throw new LogoContestError(
        'Phiên bình chọn tie-break 24h vẫn đang diễn ra',
        409,
        'TIEBREAK_ACTIVE',
      );
    }

    const [submissions, tbVotes] = await Promise.all([
      repo.listSubmissions(contest.id),
      repo.listVotes(contest.id, 'final_tiebreak'),
    ]);
    const candidates = submissions.filter((s) => s.is_tiebreak_candidate === true);
    const counts = new Map<string, number>();
    for (const v of tbVotes) {
      counts.set(v.submission_id, (counts.get(v.submission_id) ?? 0) + 1);
    }

    await repo.updateSubmissionsBulk(
      contest.id,
      candidates.map((c) => ({
        id: c.id,
        patch: { tiebreak_vote_count: counts.get(c.id) ?? 0 },
      })),
    );

    const maxVotes = Math.max(0, ...candidates.map((c) => counts.get(c.id) ?? 0));
    const topCandidates = candidates.filter((c) => (counts.get(c.id) ?? 0) === maxVotes);
    if (topCandidates.length !== 1) {
      throw new LogoContestError(
        'Các phương án tie-break vẫn đang hòa phiếu, vui lòng gia hạn thêm 24h hoặc phân xử thủ công kèm lý do',
        409,
        'TIEBREAK_STILL_TIED',
      );
    }

    const refreshedSubmissions = await repo.listSubmissions(contest.id);
    await publishContest({
      contest,
      submissions: refreshedSubmissions,
      winnerSubmissionId: topCandidates[0].id,
      tiebreakUsed: true,
      resolutionReason: null,
      operator,
    });

    return { phase: 'published' };
  }

  return {
    getWorkspace,
    updateConfig,
    createSubmission,
    updateSubmission,
    deleteSubmission,
    screenSubmission,
    castOrToggleVote,
    submitR2Supplement,
    requestSupplementRevision,
    disqualifyOverdueFinalist,
    downloadSubmissionSvg,
    upsertBcnScore,
    handlePhaseAction,
  };
}

export type LogoContestService = ReturnType<typeof createLogoContestService>;

export const logoContestService: LogoContestService = createLogoContestService();
