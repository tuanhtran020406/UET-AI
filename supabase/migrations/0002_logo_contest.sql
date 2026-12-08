-- UET AI Club — Milestone 2 Plugin: Internal Logo Contest (/events/logo-contest)
-- Isolated plugin tables prefixed with logo_contest_. Core schema (0001_core_schema.sql) is untouched.

-- 1. logo_contest_contests
create table if not exists public.logo_contest_contests (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null default '',
  core_event_slug text,
  prize_summary text not null default 'Logo chính thức CLB UET AI, giấy chứng nhận và nhiều phần thưởng hấp dẫn khác',
  phase text not null default 'draft' check (
    phase in (
      'draft',
      'r1_submission',
      'r1_voting',
      'r1_tiebreak',
      'r2_supplement',
      'r2_voting',
      'r2_locked',
      'final_tiebreak',
      'published'
    )
  ),
  phase_deadline_at timestamptz,
  r2_locked_at timestamptz,
  tiebreak_ends_at timestamptz,
  tiebreak_resolution_reason text,
  finalist_quota int,
  winner_submission_id uuid,
  published_at timestamptz,
  final_snapshot_json jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_logo_contest_contests_updated_at on public.logo_contest_contests;
create trigger trg_logo_contest_contests_updated_at
before update on public.logo_contest_contests
for each row execute function public.set_updated_at();

alter table public.logo_contest_contests enable row level security;

-- 2. logo_contest_submissions
create table if not exists public.logo_contest_submissions (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.logo_contest_contests(id) on delete cascade,
  author_member_id uuid not null references public.members(id) on delete restrict,
  title text not null,
  image_ref text not null,
  image_width int not null,
  image_height int not null,
  screening_status text not null default 'pending' check (
    screening_status in ('pending', 'approved', 'rejected')
  ),
  rejection_reason text,
  screened_by_label text,
  screened_at timestamptz,
  anonymous_code text,
  r1_vote_count int not null default 0,
  r2_status text not null default 'none' check (
    r2_status in ('none', 'cutoff_tied', 'finalist', 'reserve', 'disqualified_overdue')
  ),
  r2_rank_order int,
  meaning_text text,
  svg_file_ref text,
  svg_uploaded_at timestamptz,
  supplement_status text not null default 'pending' check (
    supplement_status in ('pending', 'submitted', 'revision_requested')
  ),
  supplement_revision_reason text,
  is_tiebreak_candidate boolean not null default false,
  r2_vote_count int not null default 0,
  r2_vote_score numeric(5,2),
  r2_bcn_count int not null default 0,
  r2_bcn_score numeric(5,2),
  r2_total_score numeric(5,2),
  tiebreak_vote_count int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_logo_contest_submissions_author
  on public.logo_contest_submissions (contest_id, author_member_id);

create index if not exists idx_logo_contest_submissions_screening
  on public.logo_contest_submissions (contest_id, screening_status);

create index if not exists idx_logo_contest_submissions_r2_status
  on public.logo_contest_submissions (contest_id, r2_status);

create unique index if not exists idx_logo_contest_submissions_anon_code
  on public.logo_contest_submissions (contest_id, anonymous_code)
  where anonymous_code is not null;

drop trigger if exists trg_logo_contest_submissions_updated_at on public.logo_contest_submissions;
create trigger trg_logo_contest_submissions_updated_at
before update on public.logo_contest_submissions
for each row execute function public.set_updated_at();

alter table public.logo_contest_submissions enable row level security;

-- Link winner_submission_id back to logo_contest_submissions now that both tables exist
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'fk_logo_contest_winner_submission'
  ) then
    alter table public.logo_contest_contests
      add constraint fk_logo_contest_winner_submission
      foreign key (winner_submission_id)
      references public.logo_contest_submissions(id)
      on delete set null;
  end if;
end $$;

-- 3. logo_contest_votes
create table if not exists public.logo_contest_votes (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.logo_contest_contests(id) on delete cascade,
  round text not null check (round in ('r1', 'r2', 'final_tiebreak')),
  voter_member_id uuid not null references public.members(id) on delete restrict,
  submission_id uuid not null references public.logo_contest_submissions(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (contest_id, round, voter_member_id, submission_id)
);

create index if not exists idx_logo_contest_votes_voter
  on public.logo_contest_votes (contest_id, round, voter_member_id);

create unique index if not exists idx_logo_contest_votes_single_round
  on public.logo_contest_votes (contest_id, round, voter_member_id)
  where round in ('r2', 'final_tiebreak');

alter table public.logo_contest_votes enable row level security;

-- 4. logo_contest_bcn_scores
create table if not exists public.logo_contest_bcn_scores (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.logo_contest_contests(id) on delete cascade,
  submission_id uuid not null references public.logo_contest_submissions(id) on delete cascade,
  judge_member_id uuid not null references public.members(id) on delete restrict,
  score numeric(4,2) not null check (score >= 0 and score <= 10),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (contest_id, submission_id, judge_member_id)
);

drop trigger if exists trg_logo_contest_bcn_scores_updated_at on public.logo_contest_bcn_scores;
create trigger trg_logo_contest_bcn_scores_updated_at
before update on public.logo_contest_bcn_scores
for each row execute function public.set_updated_at();

alter table public.logo_contest_bcn_scores enable row level security;

-- 5. logo_contest_audit_logs
create table if not exists public.logo_contest_audit_logs (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.logo_contest_contests(id) on delete cascade,
  actor_type text not null check (actor_type in ('admin', 'bcn')),
  actor_id uuid not null,
  actor_label text not null,
  action text not null,
  target_submission_id uuid references public.logo_contest_submissions(id) on delete set null,
  details_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_logo_contest_audit_logs_contest_created
  on public.logo_contest_audit_logs (contest_id, created_at desc);

alter table public.logo_contest_audit_logs enable row level security;

-- ============================================================================
-- Row Level Security (RLS) Deny-All Policies & Table Privileges
-- All reads/writes go strictly through server-side Next.js APIs via service_role
-- to enforce strict backend anonymity and self-conflict guards.
-- ============================================================================

drop policy if exists "logo_contest_contests_deny_all" on public.logo_contest_contests;
create policy "logo_contest_contests_deny_all"
  on public.logo_contest_contests
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists "logo_contest_submissions_deny_all" on public.logo_contest_submissions;
create policy "logo_contest_submissions_deny_all"
  on public.logo_contest_submissions
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists "logo_contest_votes_deny_all" on public.logo_contest_votes;
create policy "logo_contest_votes_deny_all"
  on public.logo_contest_votes
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists "logo_contest_bcn_scores_deny_all" on public.logo_contest_bcn_scores;
create policy "logo_contest_bcn_scores_deny_all"
  on public.logo_contest_bcn_scores
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists "logo_contest_audit_logs_deny_all" on public.logo_contest_audit_logs;
create policy "logo_contest_audit_logs_deny_all"
  on public.logo_contest_audit_logs
  for all
  to anon, authenticated
  using (false)
  with check (false);

revoke all on
  public.logo_contest_contests,
  public.logo_contest_submissions,
  public.logo_contest_votes,
  public.logo_contest_bcn_scores,
  public.logo_contest_audit_logs
from anon, authenticated;

grant all on
  public.logo_contest_contests,
  public.logo_contest_submissions,
  public.logo_contest_votes,
  public.logo_contest_bcn_scores,
  public.logo_contest_audit_logs
to service_role;

-- ============================================================================
-- Idempotent Default Contest Seed
-- ============================================================================

alter table public.logo_contest_contests
  alter column prize_summary set default 'Logo chính thức CLB UET AI, giấy chứng nhận và nhiều phần thưởng hấp dẫn khác';

insert into public.logo_contest_contests (slug, title, description, prize_summary, phase)
values (
  'logo-contest',
  'Cuộc thi Thiết kế Logo CLB UET AI',
  'Cuộc thi thiết kế bộ nhận diện logo chính thức cho Câu lạc bộ Trí tuệ Nhân tạo UET AI.',
  'Logo chính thức CLB UET AI, giấy chứng nhận và nhiều phần thưởng hấp dẫn khác',
  'draft'
)
on conflict (slug) do update
  set prize_summary = excluded.prize_summary
  where public.logo_contest_contests.prize_summary in (
    'Logo chính thức CLB UET AI, 100.000đ và Giấy chứng nhận',
    'Logo chính thức, giấy chứng nhận và nhiều phần thưởng hấp dẫn khác'
  );
