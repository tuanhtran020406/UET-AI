-- 0004_member_onboarding.sql
-- Adds self-onboarding profile columns (`cohort_class_major`, `bio`, `profile_completed_at`) to `public.members`.

alter table public.members
  add column if not exists cohort_class_major text,
  add column if not exists bio text,
  add column if not exists profile_completed_at timestamptz;

create index if not exists idx_members_profile_completed_at
  on public.members (profile_completed_at);
