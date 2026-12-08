import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  LogoContestError,
  type AuditLogRow,
  type BcnScoreRow,
  type ContestPhase,
  type ContestRow,
  type FinalSnapshotData,
  type SubmissionRow,
  type VoteRound,
  type VoteRow,
} from '@/modules/logo-contest/types';

export type PublishedContestSummaryRow = {
  id: string;
  slug: string;
  title: string;
  description?: string;
  prize_summary?: string;
  published_at: string | null;
  finalist_quota?: number | null;
  winner_submission_id?: string | null;
  final_snapshot_json?: FinalSnapshotData | null;
  created_at?: string;
};

export type ContestUpdatePatch = Partial<
  Omit<ContestRow, 'id' | 'slug' | 'created_at' | 'updated_at'>
>;

export type CreateSubmissionRecordInput = {
  contest_id: string;
  author_member_id: string;
  title: string;
  image_ref: string;
  image_width: number;
  image_height: number;
};

export type SubmissionUpdatePatch = Partial<
  Omit<SubmissionRow, 'id' | 'contest_id' | 'author_member_id' | 'created_at' | 'updated_at'>
>;

export type InsertVoteInput = {
  contest_id: string;
  round: VoteRound;
  voter_member_id: string;
  submission_id: string;
};

export type UpsertBcnScoreInput = {
  contest_id: string;
  submission_id: string;
  judge_member_id: string;
  score: number;
  note: string | null;
};

export type InsertAuditLogInput = {
  contest_id: string;
  actor_type: 'admin' | 'bcn';
  actor_id: string;
  actor_label: string;
  action: string;
  target_submission_id?: string | null;
  details_json: Record<string, unknown>;
};

export type CreateContestInput = {
  slug: string;
  title: string;
  description: string;
  prize_summary: string;
  phase: ContestPhase;
};

export interface LogoContestRepo {
  findContestBySlug(slug: string): Promise<ContestRow | null>;
  listPublishedContests?(): Promise<PublishedContestSummaryRow[]>;
  createContest?(input: CreateContestInput): Promise<ContestRow>;
  updateContestSlug?(contestId: string, newSlug: string): Promise<ContestRow>;
  updateContest(contestId: string, patch: ContestUpdatePatch): Promise<ContestRow>;
  updateContestIfPhase?(
    contestId: string,
    expectedPhase: ContestPhase,
    patch: ContestUpdatePatch,
  ): Promise<ContestRow | null>;
  listSubmissions(contestId: string, opts?: { includeDeleted?: boolean }): Promise<SubmissionRow[]>;
  findSubmissionById(contestId: string, submissionId: string): Promise<SubmissionRow | null>;
  countMemberSubmissions(contestId: string, authorMemberId: string): Promise<number>;
  createSubmission(input: CreateSubmissionRecordInput): Promise<SubmissionRow>;
  updateSubmission(
    contestId: string,
    submissionId: string,
    patch: SubmissionUpdatePatch,
  ): Promise<SubmissionRow>;
  updateSubmissionsBulk(
    contestId: string,
    updates: Array<{ id: string; patch: SubmissionUpdatePatch }>,
  ): Promise<void>;
  listVotes(contestId: string, round: VoteRound, voterMemberId?: string): Promise<VoteRow[]>;
  countSubmissionVotes?(
    contestId: string,
    round: VoteRound,
    submissionId: string,
  ): Promise<number>;
  insertVote(input: InsertVoteInput): Promise<VoteRow>;
  deleteVote(contestId: string, voteId: string): Promise<void>;
  listBcnScores(contestId: string): Promise<BcnScoreRow[]>;
  upsertBcnScore(input: UpsertBcnScoreInput): Promise<BcnScoreRow>;
  listAuditLogs(contestId: string, limit?: number): Promise<AuditLogRow[]>;
  insertAuditLog(input: InsertAuditLogInput): Promise<AuditLogRow>;
  countActiveBcnJudges(): Promise<number>;
  findMemberNamesByIds(memberIds: string[]): Promise<Map<string, string>>;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : null;
}

function toNumber(value: unknown, fallback = 0): number {
  const num = toNullableNumber(value);
  return num === null ? fallback : num;
}

function normalizeSubmissionRow(raw: Record<string, unknown>): SubmissionRow {
  const row = raw as SubmissionRow;
  return {
    ...row,
    image_width: toNumber(row.image_width),
    image_height: toNumber(row.image_height),
    r1_vote_count: toNumber(row.r1_vote_count),
    r2_rank_order: toNullableNumber(row.r2_rank_order),
    r2_vote_count: toNumber(row.r2_vote_count),
    r2_vote_score: toNullableNumber(row.r2_vote_score),
    r2_bcn_count: toNumber(row.r2_bcn_count),
    r2_bcn_score: toNullableNumber(row.r2_bcn_score),
    r2_total_score: toNullableNumber(row.r2_total_score),
    tiebreak_vote_count: toNumber(row.tiebreak_vote_count),
  };
}

function normalizeBcnScoreRow(raw: Record<string, unknown>): BcnScoreRow {
  const row = raw as BcnScoreRow;
  return {
    ...row,
    score: toNumber(row.score),
  };
}

const SUPABASE_PAGE_SIZE = 1000;

async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>,
  errorPrefix: string,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += SUPABASE_PAGE_SIZE) {
    const { data, error } = await fetchPage(from, from + SUPABASE_PAGE_SIZE - 1);
    if (error) {
      throw new Error(`${errorPrefix}: ${error.message}`);
    }
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < SUPABASE_PAGE_SIZE) {
      return rows;
    }
  }
}

/**
 * Creates a server-side Supabase repository for Logo Contest plugin tables using `service_role`.
 */
export function createSupabaseLogoContestRepo(): LogoContestRepo {
  return {
    async findContestBySlug(slug: string): Promise<ContestRow | null> {
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('logo_contest_contests')
        .select('*')
        .eq('slug', slug)
        .maybeSingle();

      if (error) {
        throw new Error(`Không thể đọc dữ liệu cuộc thi: ${error.message}`);
      }
      return (data as ContestRow | null) ?? null;
    },

    async listPublishedContests(): Promise<PublishedContestSummaryRow[]> {
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('logo_contest_contests')
        .select(
          'id, slug, title, description, prize_summary, published_at, finalist_quota, winner_submission_id, final_snapshot_json, created_at',
        )
        .eq('phase', 'published')
        .order('published_at', { ascending: false });

      if (error) {
        throw new Error(`Không thể tải danh sách mùa giải đã công bố: ${error.message}`);
      }
      return (data ?? []) as PublishedContestSummaryRow[];
    },

    async createContest(input: CreateContestInput): Promise<ContestRow> {
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('logo_contest_contests')
        .insert({
          slug: input.slug,
          title: input.title,
          description: input.description,
          prize_summary: input.prize_summary,
          phase: input.phase,
        })
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(`Không thể tạo mùa cuộc thi mới: ${error?.message ?? 'missing data'}`);
      }
      return data as ContestRow;
    },

    async updateContestSlug(contestId: string, newSlug: string): Promise<ContestRow> {
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('logo_contest_contests')
        .update({ slug: newSlug })
        .eq('id', contestId)
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(`Không thể lưu trữ slug cuộc thi cũ: ${error?.message ?? 'missing data'}`);
      }
      return data as ContestRow;
    },

    async updateContest(contestId: string, patch: ContestUpdatePatch): Promise<ContestRow> {
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('logo_contest_contests')
        .update(patch)
        .eq('id', contestId)
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(`Không thể cập nhật cuộc thi: ${error?.message ?? 'missing data'}`);
      }
      return data as ContestRow;
    },

    async updateContestIfPhase(
      contestId: string,
      expectedPhase: ContestPhase,
      patch: ContestUpdatePatch,
    ): Promise<ContestRow | null> {
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('logo_contest_contests')
        .update(patch)
        .eq('id', contestId)
        .eq('phase', expectedPhase)
        .select('*')
        .maybeSingle();

      if (error) {
        throw new Error(`Không thể cập nhật giai đoạn cuộc thi: ${error.message}`);
      }
      return (data as ContestRow | null) ?? null;
    },

    async listSubmissions(
      contestId: string,
      opts?: { includeDeleted?: boolean },
    ): Promise<SubmissionRow[]> {
      const supabase = createSupabaseAdminClient();
      const rows = await fetchAllPages<Record<string, unknown>>(
        (from, to) => {
          let query = supabase
            .from('logo_contest_submissions')
            .select('*')
            .eq('contest_id', contestId);
          if (!opts?.includeDeleted) {
            query = query.is('deleted_at', null);
          }
          return query.order('created_at', { ascending: true }).order('id', { ascending: true }).range(from, to);
        },
        'Không thể tải danh sách bài dự thi',
      );
      return rows.map((row) => normalizeSubmissionRow(row));
    },

    async findSubmissionById(
      contestId: string,
      submissionId: string,
    ): Promise<SubmissionRow | null> {
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('logo_contest_submissions')
        .select('*')
        .eq('contest_id', contestId)
        .eq('id', submissionId)
        .is('deleted_at', null)
        .maybeSingle();

      if (error) {
        if (error.code === '22P02') {
          return null;
        }
        throw new Error(`Không thể tìm bài dự thi: ${error.message}`);
      }
      return data ? normalizeSubmissionRow(data as Record<string, unknown>) : null;
    },

    async countMemberSubmissions(contestId: string, authorMemberId: string): Promise<number> {
      const supabase = createSupabaseAdminClient();
      const { count, error } = await supabase
        .from('logo_contest_submissions')
        .select('id', { count: 'exact', head: true })
        .eq('contest_id', contestId)
        .eq('author_member_id', authorMemberId)
        .is('deleted_at', null);

      if (error) {
        throw new Error(`Không thể đếm số bài dự thi của thành viên: ${error.message}`);
      }
      return count ?? 0;
    },

    async createSubmission(input: CreateSubmissionRecordInput): Promise<SubmissionRow> {
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('logo_contest_submissions')
        .insert({
          contest_id: input.contest_id,
          author_member_id: input.author_member_id,
          title: input.title,
          image_ref: input.image_ref,
          image_width: input.image_width,
          image_height: input.image_height,
          screening_status: 'pending',
        })
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(`Không thể tạo bài dự thi: ${error?.message ?? 'missing data'}`);
      }
      return normalizeSubmissionRow(data as Record<string, unknown>);
    },

    async updateSubmission(
      contestId: string,
      submissionId: string,
      patch: SubmissionUpdatePatch,
    ): Promise<SubmissionRow> {
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('logo_contest_submissions')
        .update(patch)
        .eq('contest_id', contestId)
        .eq('id', submissionId)
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(`Không thể cập nhật bài dự thi: ${error?.message ?? 'missing data'}`);
      }
      return normalizeSubmissionRow(data as Record<string, unknown>);
    },

    async updateSubmissionsBulk(
      contestId: string,
      updates: Array<{ id: string; patch: SubmissionUpdatePatch }>,
    ): Promise<void> {
      if (updates.length === 0) {
        return;
      }
      const supabase = createSupabaseAdminClient();
      await Promise.all(
        updates.map(async ({ id, patch }) => {
          const { error } = await supabase
            .from('logo_contest_submissions')
            .update(patch)
            .eq('contest_id', contestId)
            .eq('id', id);

          if (error) {
            throw new Error(`Không thể cập nhật hàng loạt bài dự thi (${id}): ${error.message}`);
          }
        }),
      );
    },

    async listVotes(
      contestId: string,
      round: VoteRound,
      voterMemberId?: string,
    ): Promise<VoteRow[]> {
      const supabase = createSupabaseAdminClient();
      return fetchAllPages<VoteRow>(
        (from, to) => {
          let query = supabase
            .from('logo_contest_votes')
            .select('*')
            .eq('contest_id', contestId)
            .eq('round', round);

          if (voterMemberId !== undefined) {
            query = query.eq('voter_member_id', voterMemberId);
          }

          return query
            .order('created_at', { ascending: true })
            .order('id', { ascending: true })
            .range(from, to);
        },
        'Không thể tải danh sách bình chọn',
      );
    },

    async countSubmissionVotes(
      contestId: string,
      round: VoteRound,
      submissionId: string,
    ): Promise<number> {
      const supabase = createSupabaseAdminClient();
      const { count, error } = await supabase
        .from('logo_contest_votes')
        .select('id', { count: 'exact', head: true })
        .eq('contest_id', contestId)
        .eq('round', round)
        .eq('submission_id', submissionId);

      if (error) {
        throw new Error(`Không thể đếm lượt bình chọn: ${error.message}`);
      }
      return count ?? 0;
    },

    async insertVote(input: InsertVoteInput): Promise<VoteRow> {
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('logo_contest_votes')
        .insert(input)
        .select('*')
        .single();

      if (error || !data) {
        if (error?.code === '23505') {
          throw new LogoContestError(
            'Lượt bình chọn đã tồn tại hoặc đang được xử lý đồng thời',
            409,
            'VOTE_CONFLICT',
          );
        }
        throw new Error(`Không thể lưu lượt bình chọn: ${error?.message ?? 'missing data'}`);
      }
      return data as VoteRow;
    },

    async deleteVote(contestId: string, voteId: string): Promise<void> {
      const supabase = createSupabaseAdminClient();
      const { error } = await supabase
        .from('logo_contest_votes')
        .delete()
        .eq('contest_id', contestId)
        .eq('id', voteId);

      if (error) {
        throw new Error(`Không thể hủy lượt bình chọn: ${error.message}`);
      }
    },

    async listBcnScores(contestId: string): Promise<BcnScoreRow[]> {
      const supabase = createSupabaseAdminClient();
      const rows = await fetchAllPages<Record<string, unknown>>(
        (from, to) =>
          supabase
            .from('logo_contest_bcn_scores')
            .select('*')
            .eq('contest_id', contestId)
            .order('created_at', { ascending: true })
            .order('id', { ascending: true })
            .range(from, to),
        'Không thể tải điểm chấm BCN',
      );
      return rows.map((row) => normalizeBcnScoreRow(row));
    },

    async upsertBcnScore(input: UpsertBcnScoreInput): Promise<BcnScoreRow> {
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('logo_contest_bcn_scores')
        .upsert(
          {
            contest_id: input.contest_id,
            submission_id: input.submission_id,
            judge_member_id: input.judge_member_id,
            score: input.score,
            note: input.note,
          },
          { onConflict: 'contest_id,submission_id,judge_member_id' },
        )
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(`Không thể lưu điểm chấm BCN: ${error?.message ?? 'missing data'}`);
      }
      return normalizeBcnScoreRow(data as Record<string, unknown>);
    },

    async listAuditLogs(contestId: string, limit = 50): Promise<AuditLogRow[]> {
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('logo_contest_audit_logs')
        .select('*')
        .eq('contest_id', contestId)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) {
        throw new Error(`Không thể tải nhật ký điều hành: ${error.message}`);
      }
      return (data ?? []) as AuditLogRow[];
    },

    async insertAuditLog(input: InsertAuditLogInput): Promise<AuditLogRow> {
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('logo_contest_audit_logs')
        .insert({
          contest_id: input.contest_id,
          actor_type: input.actor_type,
          actor_id: input.actor_id,
          actor_label: input.actor_label,
          action: input.action,
          target_submission_id: input.target_submission_id ?? null,
          details_json: input.details_json,
        })
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(`Không thể ghi nhật ký điều hành: ${error?.message ?? 'missing data'}`);
      }
      return data as AuditLogRow;
    },

    async countActiveBcnJudges(): Promise<number> {
      const supabase = createSupabaseAdminClient();
      const { count, error } = await supabase
        .from('members')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'active')
        .eq('is_bcn', true);

      if (error) {
        throw new Error(`Không thể đếm số thành viên BCN: ${error.message}`);
      }
      return count ?? 0;
    },

    async findMemberNamesByIds(memberIds: string[]): Promise<Map<string, string>> {
      const uniqueIds = Array.from(new Set(memberIds.filter(Boolean)));
      const map = new Map<string, string>();
      if (uniqueIds.length === 0) {
        return map;
      }

      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('members')
        .select('id, full_name, email')
        .in('id', uniqueIds);

      if (error) {
        throw new Error(`Không thể tải thông tin tên tác giả: ${error.message}`);
      }

      for (const row of (data ?? []) as Array<{
        id: string;
        full_name: string | null;
        email: string | null;
      }>) {
        const displayName = row.full_name?.trim() || row.email?.trim() || 'Thành viên';
        map.set(row.id, displayName);
      }
      return map;
    },
  };
}
