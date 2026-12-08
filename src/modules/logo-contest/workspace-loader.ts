import { canJoinInternalEvent, canScoreAsBcn } from '@/modules/plugins';
import {
  assertCanOperateContest,
  assertCanViewContest,
  type LogoContestViewer,
} from '@/modules/logo-contest/auth';
import {
  sortSubmissionsForViewer,
  toAnonymousSubmissionDTO,
  toPublishedSubmissionDTO,
} from '@/modules/logo-contest/rules';
import {
  DEFAULT_CONTEST_SLUG,
  R1_BCN_VOTE_LIMIT,
  R1_MEMBER_VOTE_LIMIT,
  contestConfigSchema,
  type AnonymousSubmissionDTO,
  type ArchivedContestSummary,
  type LogoContestWorkspaceDTO,
  type PublishedSubmissionDTO,
  type SubmissionRow,
} from '@/modules/logo-contest/types';
import { resolveMediaUrls } from '@/modules/media/storage';
import {
  assertNotPublished,
  buildBcnScoreLookup,
  compareStandingsRows,
  isCompletedBcnJudge,
  normalizeConfigInput,
  parseOrThrow,
  resolveQuotaFallback,
  toAuditLogDTO,
  toContestDTO,
  type LogoContestServiceContext,
} from './service-shared';

export function createWorkspaceOps(ctx: LogoContestServiceContext) {
  async function getWorkspace(
    slug: string,
    viewer: LogoContestViewer,
  ): Promise<LogoContestWorkspaceDTO> {
    const repo = ctx.getRepo();
    const contest = await ctx.requireContest(slug);
    assertCanViewContest(viewer, contest.phase);

    const viewerMemberId = viewer.member?.userId ?? null;
    const isBcn = canScoreAsBcn(viewer.member);
    const canParticipate = canJoinInternalEvent(viewer.member);
    const canOperate = Boolean(viewer.admin);
    const viewerRole: 'admin' | 'bcn' | 'member' = viewer.admin
      ? 'admin'
      : isBcn
        ? 'bcn'
        : 'member';

    const [submissions, publishedContests] = await Promise.all([
      repo.listSubmissions(contest.id),
      repo.listPublishedContests ? repo.listPublishedContests() : Promise.resolve([]),
    ]);
    const archivedSeasons: ArchivedContestSummary[] = publishedContests
      .filter((row) => row.slug !== DEFAULT_CONTEST_SLUG)
      .map((row) => ({
        slug: row.slug,
        title: row.title,
        publishedAt: row.published_at,
      }));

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
        ? await resolveMediaUrls(uniqueRefs, { allowInternal: true }, ctx.getStorage())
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
        ctx.getNow().getTime() <= new Date(contest.tiebreak_ends_at).getTime(),
    );

    return {
      contest: toContestDTO(contest),
      archivedSeasons,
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
    const contest = await ctx.requireContest(slug);
    assertNotPublished(contest);

    const parsed = parseOrThrow(contestConfigSchema, normalizeConfigInput(input));
    const coreEventSlug =
      parsed.coreEventSlug !== undefined ? parsed.coreEventSlug : contest.core_event_slug;
    const phaseDeadlineAt =
      parsed.phaseDeadlineAt !== undefined ? parsed.phaseDeadlineAt : contest.phase_deadline_at;

    const updated = await ctx.getRepo().updateContest(contest.id, {
      title: parsed.title,
      description: parsed.description,
      core_event_slug: coreEventSlug,
      prize_summary: parsed.prizeSummary,
      phase_deadline_at: phaseDeadlineAt,
    });

    await ctx.getRepo().insertAuditLog({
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

  return {
    getWorkspace,
    updateConfig,
  };
}
