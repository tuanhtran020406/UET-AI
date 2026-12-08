-- 0005_member_sheet_and_approval.sql
-- Adds school, position_override, and member profile review workflow columns to `public.members`.

alter table public.members
  add column if not exists school text,
  add column if not exists position_override boolean not null default false,
  add column if not exists pending_profile_json jsonb,
  add column if not exists profile_review_status text not null default 'none'
    check (profile_review_status in ('none', 'pending', 'approved', 'rejected')),
  add column if not exists profile_review_note text;

create index if not exists idx_members_profile_review_status
  on public.members (profile_review_status);
