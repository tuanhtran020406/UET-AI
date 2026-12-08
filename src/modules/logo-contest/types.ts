import { z } from 'zod';

/**
 * Forward-only 9-phase contest state machine.
 */
export const CONTEST_PHASES = [
  'draft',
  'r1_submission',
  'r1_voting',
  'r1_tiebreak',
  'r2_supplement',
  'r2_voting',
  'r2_locked',
  'final_tiebreak',
  'published',
] as const;

export type ContestPhase = (typeof CONTEST_PHASES)[number];
export type ScreeningStatus = 'pending' | 'approved' | 'rejected';
export type R2Status =
  | 'none'
  | 'cutoff_tied'
  | 'finalist'
  | 'reserve'
  | 'disqualified_overdue';
export type SupplementStatus = 'pending' | 'submitted' | 'revision_requested';
export type VoteRound = 'r1' | 'r2' | 'final_tiebreak';

export const DEFAULT_CONTEST_SLUG = 'logo-contest';
export const DEFAULT_SUBMISSION_TITLE = 'Phương án dự thi';
export const MAX_SUBMISSIONS_PER_MEMBER = 3;
export const R1_MEMBER_VOTE_LIMIT = 3;
export const R1_BCN_VOTE_LIMIT = 5;
export const R2_MEMBER_VOTE_LIMIT = 1;
export const TIEBREAK_VOTE_LIMIT = 1;
export const TIEBREAK_DURATION_MS = 24 * 60 * 60 * 1000;

export const SCREENING_HARD_RULES = [
  'Không phải bài rác / meme / phản cảm.',
  'Định dạng PNG hoặc JPG rõ nét, không vỡ hình.',
  'Không lỗi chính tả / lỗi font chữ.',
  'Không dính watermark / logo nền tảng tạo ảnh.',
  'Phù hợp bản sắc & định hướng CLB UET AI.',
] as const;

/**
 * Domain error thrown by Logo Contest guards, validators, and services with HTTP status metadata.
 */
export class LogoContestError extends Error {
  readonly status: 400 | 401 | 403 | 404 | 409;
  readonly code: string;

  constructor(
    message: string,
    status: 400 | 401 | 403 | 404 | 409,
    code: string,
  ) {
    super(message);
    this.name = 'LogoContestError';
    this.status = status;
    this.code = code;
  }
}

export type FinalSnapshotSubmissionEntry = {
  submissionId: string;
  anonymousCode: string | null;
  title: string;
  authorMemberId: string;
  authorName: string;
  imageRef: string;
  meaningText: string | null;
  r1VoteCount: number;
  r2Status: R2Status;
  r2RankOrder: number | null;
  r2VoteCount: number;
  r2VoteScore: number | null;
  r2BcnCount: number;
  r2BcnScore: number | null;
  r2TotalScore: number | null;
  tiebreakVoteCount: number;
  isWinner: boolean;
};

export type FinalSnapshotData = {
  winnerSubmissionId: string;
  publishedAt: string;
  tiebreakUsed: boolean;
  tiebreakResolutionReason: string | null;
  standings: FinalSnapshotSubmissionEntry[];
};

export type ContestRow = {
  id: string;
  slug: string;
  title: string;
  description: string;
  core_event_slug: string | null;
  prize_summary: string;
  phase: ContestPhase;
  phase_deadline_at: string | null;
  r2_locked_at: string | null;
  tiebreak_ends_at: string | null;
  tiebreak_resolution_reason: string | null;
  finalist_quota: number | null;
  winner_submission_id: string | null;
  published_at: string | null;
  final_snapshot_json: FinalSnapshotData | null;
  created_at: string;
  updated_at: string;
};

export type SubmissionRow = {
  id: string;
  contest_id: string;
  author_member_id: string;
  title: string;
  image_ref: string;
  image_width: number;
  image_height: number;
  screening_status: ScreeningStatus;
  rejection_reason: string | null;
  screened_by_label: string | null;
  screened_at: string | null;
  anonymous_code: string | null;
  r1_vote_count: number;
  r2_status: R2Status;
  r2_rank_order: number | null;
  meaning_text: string | null;
  svg_file_ref: string | null;
  svg_uploaded_at: string | null;
  supplement_status: SupplementStatus;
  supplement_revision_reason: string | null;
  is_tiebreak_candidate: boolean;
  r2_vote_count: number;
  r2_vote_score: number | null;
  r2_bcn_count: number;
  r2_bcn_score: number | null;
  r2_total_score: number | null;
  tiebreak_vote_count: number;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
};

export type VoteRow = {
  id: string;
  contest_id: string;
  round: VoteRound;
  voter_member_id: string;
  submission_id: string;
  created_at: string;
};

export type BcnScoreRow = {
  id: string;
  contest_id: string;
  submission_id: string;
  judge_member_id: string;
  score: number;
  note: string | null;
  created_at: string;
  updated_at: string;
};

export type AuditLogRow = {
  id: string;
  contest_id: string;
  actor_type: 'admin' | 'bcn';
  actor_id: string;
  actor_label: string;
  action: string;
  target_submission_id: string | null;
  details_json: Record<string, unknown>;
  created_at: string;
};

/**
 * Strict anonymous submission DTO used for all non-published phases.
 * Never includes author identity fields or raw storage SVG references.
 */
export type AnonymousSubmissionDTO = {
  id: string;
  anonymousCode: string | null;
  title: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  meaningText: string | null;
  screeningStatus: ScreeningStatus;
  rejectionReason: string | null;
  r2Status: R2Status;
  supplementStatus: SupplementStatus;
  supplementRevisionReason: string | null;
  hasSvg: boolean;
  isOwnSubmission: boolean;
  hasVoted: boolean;
  myBcnScore: number | null;
  myBcnNote: string | null;
  isTiebreakCandidate: boolean;
  createdAt: string;
};

/**
 * Published archive submission DTO exposing official author name and frozen scores.
 */
export type PublishedSubmissionDTO = AnonymousSubmissionDTO & {
  authorName: string;
  r1VoteCount: number;
  r2RankOrder: number | null;
  r2VoteCount: number;
  r2VoteScore: number | null;
  r2BcnCount: number;
  r2BcnScore: number | null;
  r2TotalScore: number | null;
  tiebreakVoteCount: number;
  isWinner: boolean;
};

export type AuditLogDTO = {
  id: string;
  actorType: 'admin' | 'bcn';
  actorLabel: string;
  action: string;
  targetSubmissionId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
};

export type ArchivedContestSummary = {
  slug: string;
  title: string;
  publishedAt: string | null;
};

export type LogoContestWorkspaceDTO = {
  contest: {
    id: string;
    slug: string;
    title: string;
    description: string;
    coreEventSlug: string | null;
    prizeSummary: string;
    phase: ContestPhase;
    phaseDeadlineAt: string | null;
    r2LockedAt: string | null;
    tiebreakEndsAt: string | null;
    tiebreakResolutionReason: string | null;
    finalistQuota: number | null;
    winnerSubmissionId: string | null;
    publishedAt: string | null;
    finalSnapshot: FinalSnapshotData | null;
  };
  archivedSeasons: ArchivedContestSummary[];
  viewer: {
    role: 'admin' | 'bcn' | 'member';
    canParticipate: boolean;
    canOperate: boolean;
    canVoteR1: boolean;
    r1VoteLimit: number;
    r1VotesUsed: number;
    canVoteR2: boolean;
    canScoreBcn: boolean;
    canVoteTiebreak: boolean;
  };
  mySubmissions: AnonymousSubmissionDTO[];
  gallerySubmissions: AnonymousSubmissionDTO[] | PublishedSubmissionDTO[];
  ops: {
    pendingScreeningCount: number;
    approvedCount: number;
    screeningQueue: AnonymousSubmissionDTO[];
    tiebreakCutoffRemainingSlots: number;
    r2Progress: {
      totalMemberVoters: number;
      completedBcnJudges: number;
      totalActiveBcnJudges: number;
    } | null;
    r2LockedStandings: Array<{
      submissionId: string;
      anonymousCode: string | null;
      title: string;
      r2VoteCount: number;
      r2VoteScore: number;
      r2BcnCount: number;
      r2BcnScore: number;
      r2TotalScore: number;
      isTiebreakCandidate: boolean;
    }>;
    auditLogs: AuditLogDTO[];
  } | null;
};

export const contestConfigSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Tiêu đề cuộc thi phải có ít nhất 3 ký tự')
    .max(150, 'Tiêu đề cuộc thi tối đa 150 ký tự'),
  description: z
    .string()
    .trim()
    .max(2000, 'Mô tả cuộc thi tối đa 2000 ký tự')
    .default(''),
  coreEventSlug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/, 'Slug sự kiện Core chỉ gồm chữ thường, số và dấu gạch ngang')
    .max(120)
    .nullable()
    .optional()
    .or(z.literal('').transform(() => null)),
  prizeSummary: z
    .string()
    .trim()
    .min(3, 'Thông tin giải thưởng phải có ít nhất 3 ký tự')
    .max(300, 'Thông tin giải thưởng tối đa 300 ký tự'),
  phaseDeadlineAt: z
    .string()
    .datetime({ offset: true, message: 'Thời hạn giai đoạn phải đúng định dạng ISO 8601' })
    .nullable()
    .optional(),
});

export const submissionTitleSchema = z
  .string()
  .trim()
  .min(3, 'Tiêu đề phương án phải có từ 3 đến 100 ký tự')
  .max(100, 'Tiêu đề phương án phải có từ 3 đến 100 ký tự');

export const screeningDecisionSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    rejectionReason: z.string().trim().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.decision === 'rejected') {
      const reason = data.rejectionReason?.trim() ?? '';
      if (reason.length < 5 || reason.length > 500) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['rejectionReason'],
          message: 'Lý do từ chối bắt buộc có từ 5 đến 500 ký tự',
        });
      }
    }
  });

export const supplementMeaningSchema = z
  .string()
  .trim()
  .min(20, 'Giải thích ý nghĩa logo phải có từ 20 đến 3000 ký tự')
  .max(3000, 'Giải thích ý nghĩa logo phải có từ 20 đến 3000 ký tự');

export const supplementRevisionSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Lý do yêu cầu nộp lại phải có từ 5 đến 500 ký tự')
    .max(500, 'Lý do yêu cầu nộp lại phải có từ 5 đến 500 ký tự'),
});

export const bcnScoreSchema = z.object({
  score: z
    .number({ invalid_type_error: 'Điểm BCN phải là số hợp lệ' })
    .finite('Điểm BCN phải là số hữu hạn')
    .min(0, 'Điểm BCN tối thiểu là 0.0')
    .max(10, 'Điểm BCN tối đa là 10.0')
    .refine(
      (val) => Math.abs(val * 10 - Math.round(val * 10)) < 1e-9,
      'Điểm BCN chỉ được phép có tối đa 1 chữ số thập phân',
    ),
  note: z
    .string()
    .trim()
    .max(500, 'Ghi chú giám khảo tối đa 500 ký tự')
    .nullable()
    .optional(),
});

export const voteActionSchema = z.object({
  submissionId: z.string().uuid('Mã bài dự thi không hợp lệ'),
});

export const phaseActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('advance_phase'),
    targetPhase: z.enum(CONTEST_PHASES).optional(),
    confirmPendingSkip: z.boolean().optional(),
    phaseDeadlineAt: z
      .string()
      .datetime({ offset: true, message: 'Thời hạn giai đoạn phải đúng định dạng ISO 8601' })
      .nullable()
      .optional(),
  }),
  z.object({
    action: z.literal('resolve_r1_tiebreak'),
    selectedSubmissionIds: z
      .array(z.string().uuid('Mã bài dự thi không hợp lệ'))
      .min(1, 'Vui lòng chọn ít nhất 1 phương án đi tiếp'),
  }),
  z.object({
    action: z.literal('disqualify_overdue'),
    submissionId: z.string().uuid('Mã bài dự thi không hợp lệ'),
    promoteSubmissionId: z.string().uuid('Mã bài dự bị không hợp lệ').optional(),
  }),
  z.object({
    action: z.literal('extend_tiebreak'),
  }),
  z.object({
    action: z.literal('close_tiebreak_early'),
    confirmEarlyClose: z.literal(true),
  }),
  z.object({
    action: z.literal('resolve_final_tiebreak'),
    winnerSubmissionId: z.string().uuid('Mã bài thắng cuộc không hợp lệ'),
    resolutionReason: z
      .string()
      .trim()
      .min(10, 'Lý do phân xử phải có từ 10 đến 500 ký tự')
      .max(500, 'Lý do phân xử phải có từ 10 đến 500 ký tự'),
  }),
  z.object({
    action: z.literal('archive_and_start_new'),
  }),
]);
