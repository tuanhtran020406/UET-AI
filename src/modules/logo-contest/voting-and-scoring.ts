import { assertCanParticipate, type LogoContestViewer } from '@/modules/logo-contest/auth';
import {
  LogoContestError,
  R1_BCN_VOTE_LIMIT,
  R1_MEMBER_VOTE_LIMIT,
  R2_MEMBER_VOTE_LIMIT,
  TIEBREAK_VOTE_LIMIT,
  bcnScoreSchema,
  voteActionSchema,
} from '@/modules/logo-contest/types';
import {
  assertNotPublished,
  parseOrThrow,
  uuidSchema,
  type LogoContestServiceContext,
} from './service-shared';

export function createVotingAndScoringOps(ctx: LogoContestServiceContext) {
  async function castSingleRoundVote(params: {
    contestId: string;
    round: 'r2' | 'final_tiebreak';
    voterMemberId: string;
    submissionId: string;
    voteLimit: number;
  }): Promise<{ voted: boolean; votesUsed: number; voteLimit: number }> {
    const repo = ctx.getRepo();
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
    const contest = await ctx.requireContest(slug);
    assertNotPublished(contest);

    const parsed = parseOrThrow(voteActionSchema, input);
    const repo = ctx.getRepo();

    if (contest.phase === 'r1_voting') {
      const submission = await ctx.requireActiveSubmission(contest.id, parsed.submissionId);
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

      const submission = await ctx.requireActiveSubmission(contest.id, parsed.submissionId);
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

      return await castSingleRoundVote({
        contestId: contest.id,
        round: 'r2',
        voterMemberId: member.userId,
        submissionId: submission.id,
        voteLimit: R2_MEMBER_VOTE_LIMIT,
      });
    }

    if (contest.phase === 'final_tiebreak') {
      if (
        !contest.tiebreak_ends_at ||
        ctx.getNow().getTime() > new Date(contest.tiebreak_ends_at).getTime()
      ) {
        throw new LogoContestError(
          'Phiên bình chọn tie-break 24h đã hết thời hạn',
          409,
          'TIEBREAK_EXPIRED',
        );
      }

      const submission = await ctx.requireActiveSubmission(contest.id, parsed.submissionId);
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

      return await castSingleRoundVote({
        contestId: contest.id,
        round: 'final_tiebreak',
        voterMemberId: member.userId,
        submissionId: submission.id,
        voteLimit: TIEBREAK_VOTE_LIMIT,
      });
    }

    throw new LogoContestError(
      'Hiện tại không trong thời gian bình chọn',
      409,
      'VOTING_CLOSED',
    );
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

    const contest = await ctx.requireContest(slug);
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

    const submission = await ctx.requireActiveSubmission(contest.id, submissionId);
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
    const saved = await ctx.getRepo().upsertBcnScore({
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

  return {
    castOrToggleVote,
    upsertBcnScore,
  };
}
