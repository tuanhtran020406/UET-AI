import {
  assertCanOperateContest,
  assertNoSelfConflict,
  type LogoContestViewer,
} from '@/modules/logo-contest/auth';
import type { SubmissionUpdatePatch } from '@/modules/logo-contest/repository';
import {
  assignAnonymousCodes,
  computeR1Cutoff,
  computeR2Scoring,
} from '@/modules/logo-contest/rules';
import {
  DEFAULT_CONTEST_SLUG,
  LogoContestError,
  TIEBREAK_DURATION_MS,
  phaseActionSchema,
  type ContestPhase,
  type ContestRow,
} from '@/modules/logo-contest/types';
import {
  buildContestPhaseNotification,
  buildFinalistSelectedNotification,
} from '@/modules/notifications/copy';
import {
  assertNotPublished,
  formatAnonymousCodes,
  parseOrThrow,
  resolveQuotaFallback,
  type LogoContestServiceContext,
} from './service-shared';

export function createPhaseTransitionOps(
  ctx: LogoContestServiceContext,
  helpers: {
    disqualifyOverdueFinalist: (
      slug: string,
      viewer: LogoContestViewer,
      submissionId: string,
      input?: { promoteSubmissionId?: string },
    ) => Promise<{ disqualifiedId: string; promotedId: string | null }>;
  },
) {
  async function handlePhaseAction(
    slug: string,
    viewer: LogoContestViewer,
    input: unknown,
  ): Promise<{ phase: ContestPhase; archivedSlug?: string }> {
    const operator = assertCanOperateContest(viewer);
    const contest = await ctx.requireContest(slug);
    const parsed = parseOrThrow(phaseActionSchema, input);
    const repo = ctx.getRepo();

    if (parsed.action === 'archive_and_start_new') {
      if (contest.slug !== DEFAULT_CONTEST_SLUG) {
        throw new LogoContestError(
          'Chỉ có thể lưu trữ và mở mùa mới từ cuộc thi hiện tại',
          409,
          'NOT_ACTIVE_CONTEST',
        );
      }
      if (contest.phase !== 'published' || !contest.winner_submission_id) {
        throw new LogoContestError(
          'Chỉ có thể lưu trữ mùa cũ và mở mùa mới sau khi đã hoàn tất và công bố người thắng giải',
          409,
          'CONTEST_NOT_PUBLISHED',
        );
      }
      if (!repo.updateContestSlug || !repo.createContest) {
        throw new Error('Kho lưu trữ chưa hỗ trợ lưu trữ mùa giải mới');
      }

      const dateTag = (contest.published_at ?? ctx.getNow().toISOString()).slice(0, 10);
      let archiveSlug = `logo-contest-${dateTag}`;
      const existingArchive = await repo.findContestBySlug(archiveSlug);
      if (existingArchive) {
        archiveSlug = `logo-contest-${dateTag}-${contest.id.slice(0, 6)}`;
      }

      await repo.updateContestSlug(contest.id, archiveSlug);

      let newContest: ContestRow;
      try {
        newContest = await repo.createContest({
          slug: DEFAULT_CONTEST_SLUG,
          title: 'Cuộc thi Thiết kế Logo CLB UET AI',
          description:
            'Cuộc thi thiết kế bộ nhận diện logo chính thức cho Câu lạc bộ Trí tuệ Nhân tạo UET AI.',
          prize_summary:
            'Logo chính thức CLB UET AI, giấy chứng nhận và nhiều phần thưởng hấp dẫn khác',
          phase: 'draft',
        });
      } catch (error) {
        await repo.updateContestSlug(contest.id, DEFAULT_CONTEST_SLUG).catch(() => undefined);
        throw error;
      }

      await repo.insertAuditLog({
        contest_id: newContest.id,
        actor_type: operator.actorType,
        actor_id: operator.actorId,
        actor_label: operator.actorLabel,
        action: 'contest_archived_new_season',
        target_submission_id: null,
        details_json: {
          archivedContestId: contest.id,
          archivedSlug: archiveSlug,
        },
      });

      return { phase: 'draft', archivedSlug: archiveSlug };
    }

    assertNotPublished(contest);

    if (parsed.action === 'disqualify_overdue') {
      await helpers.disqualifyOverdueFinalist(slug, viewer, parsed.submissionId, {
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
      const tiebreakEndsAt = new Date(ctx.getNow().getTime() + TIEBREAK_DURATION_MS).toISOString();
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
      const closedAt = ctx.getNow().toISOString();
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
      await ctx.transitionContestPhase(contest, {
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

      await ctx.notifyBestEffort(
        buildContestPhaseNotification({
          contestId: contest.id,
          contestTitle: contest.title,
          phase: 'r2_supplement',
        }),
      );
      for (const row of selectedRows) {
        await ctx.notifyBestEffort(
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
        ctx.getNow().getTime() < new Date(contest.tiebreak_ends_at).getTime()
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
      await ctx.publishContest({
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
      await ctx.transitionContestPhase(contest, {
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
      await ctx.notifyBestEffort(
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
        ctx.getRandomInt,
      );
      await repo.updateSubmissionsBulk(
        contest.id,
        approved.map((s) => ({
          id: s.id,
          patch: { anonymous_code: codeMap.get(s.id) ?? null },
        })),
      );

      await ctx.transitionContestPhase(contest, {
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
      await ctx.notifyBestEffort(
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

      await ctx.transitionContestPhase(contest, {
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
        await ctx.notifyBestEffort(
          buildContestPhaseNotification({
            contestId: contest.id,
            contestTitle: contest.title,
            phase: 'r2_supplement',
          }),
        );
      }
      for (const row of approved) {
        if (confirmedSet.has(row.id)) {
          await ctx.notifyBestEffort(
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
          s.meaning_text.trim().length === 0,
      );
      if (incomplete.length > 0) {
        const codes = formatAnonymousCodes(incomplete).join(', ');
        throw new LogoContestError(
          `Vẫn còn phương án chưa hoàn tất bổ sung mô tả ý nghĩa logo (${codes})`,
          409,
          'INCOMPLETE_SUPPLEMENTS',
        );
      }

      await ctx.transitionContestPhase(contest, {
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
      await ctx.notifyBestEffort(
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

      const r2LockedAt = ctx.getNow().toISOString();
      await ctx.transitionContestPhase(contest, {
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
        const tiebreakEndsAt = new Date(ctx.getNow().getTime() + TIEBREAK_DURATION_MS).toISOString();
        await ctx.transitionContestPhase(contest, {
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
        await ctx.notifyBestEffort(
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

      await ctx.publishContest({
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
      ctx.getNow().getTime() < new Date(contest.tiebreak_ends_at).getTime()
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
    await ctx.publishContest({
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
    handlePhaseAction,
  };
}
