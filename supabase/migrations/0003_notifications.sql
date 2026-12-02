-- UET AI Club — Portal-Wide Notification Center & Logo Contest Alerts
-- Isolated tables without altering 0001_core_schema.sql or 0002_logo_contest.sql.

-- 1. public.portal_notifications
create table if not exists public.portal_notifications (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('public', 'members', 'active_members', 'personal')),
  recipient_member_id uuid references public.members(id) on delete cascade,
  category text not null check (
    category in ('event', 'project', 'partner', 'club_intro', 'logo_contest', 'system')
  ),
  title text not null,
  body text not null,
  href text,
  dedupe_key text unique,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_portal_notifications_personal_recipient check (
    (scope = 'personal' and recipient_member_id is not null)
    or (scope <> 'personal' and recipient_member_id is null)
  )
);

create index if not exists idx_portal_notifications_updated_at
  on public.portal_notifications (updated_at desc);

create index if not exists idx_portal_notifications_scope_updated
  on public.portal_notifications (scope, updated_at desc);

create index if not exists idx_portal_notifications_recipient
  on public.portal_notifications (recipient_member_id, updated_at desc)
  where recipient_member_id is not null;

create trigger trg_portal_notifications_updated_at
before update on public.portal_notifications
for each row execute function public.set_updated_at();

alter table public.portal_notifications enable row level security;

-- 2. public.portal_notification_reads
create table if not exists public.portal_notification_reads (
  notification_id uuid not null references public.portal_notifications(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notification_id, member_id)
);

create index if not exists idx_portal_notification_reads_member
  on public.portal_notification_reads (member_id, notification_id);

alter table public.portal_notification_reads enable row level security;

-- ============================================================================
-- Row Level Security (RLS) Deny-All Policies & Table Privileges
-- All reads/writes go strictly through server-side Next.js APIs via service_role.
-- ============================================================================

create policy "portal_notifications_deny_all"
  on public.portal_notifications
  for all
  to anon, authenticated
  using (false)
  with check (false);

create policy "portal_notification_reads_deny_all"
  on public.portal_notification_reads
  for all
  to anon, authenticated
  using (false)
  with check (false);

revoke all on
  public.portal_notifications,
  public.portal_notification_reads
from anon, authenticated;

grant all on
  public.portal_notifications,
  public.portal_notification_reads
to service_role;
