-- UET AI Core Portal (Milestone 1 MVP) — Core PostgreSQL Schema, Triggers, Indexes, RLS & Storage Policies

create extension if not exists pgcrypto;

-- Helper trigger function to maintain updated_at timestamps
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. members (Google OAuth + Google Sheets Private Whitelist)
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  email text not null unique,
  full_name text not null default '',
  role text not null default 'member' check (role in ('editor', 'member')),
  role_override boolean not null default false,
  status text not null default 'active' check (status in ('active', 'alumni', 'locked')),
  status_override boolean not null default false,
  is_bcn boolean not null default false,
  position_label text,
  department text,
  generation text,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_members_email on public.members (email);
create index if not exists idx_members_status on public.members (status);

create trigger trg_members_updated_at
before update on public.members
for each row execute function public.set_updated_at();

alter table public.members enable row level security;

-- 2. admin_accounts (Hidden Admin Gate — isolated from Supabase Auth)
create table if not exists public.admin_accounts (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  password_hash text not null,
  is_root boolean not null default false,
  is_active boolean not null default true,
  totp_secret_encrypted text,
  totp_enabled boolean not null default false,
  security_questions_json jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_admin_accounts_single_root
  on public.admin_accounts (is_root)
  where is_root = true;

create trigger trg_admin_accounts_updated_at
before update on public.admin_accounts
for each row execute function public.set_updated_at();

-- Immutable Root Admin guard: prevents deleting Root Admin or changing username / is_root / active state
create or replace function public.prevent_root_admin_mutation()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    if old.is_root = true then
      raise exception 'Root admin account cannot be deleted';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and old.is_root = true then
    if new.username is distinct from old.username
       or new.is_root is distinct from old.is_root
       or new.is_active is distinct from true then
      raise exception 'Root admin username, is_root flag, and active status cannot be mutated';
    end if;
  end if;

  return new;
end;
$$;

create trigger trg_prevent_root_admin_mutation
before update or delete on public.admin_accounts
for each row execute function public.prevent_root_admin_mutation();

alter table public.admin_accounts enable row level security;

-- 3. admin_recovery_codes (One-time recovery codes for Root Admin)
create table if not exists public.admin_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.admin_accounts(id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.admin_recovery_codes enable row level security;

-- 4. whitelist_sync_logs (Google Sheets sync audit logs)
create table if not exists public.whitelist_sync_logs (
  id uuid primary key default gen_random_uuid(),
  triggered_by text not null check (triggered_by in ('manual', 'cron')),
  admin_id uuid references public.admin_accounts(id) on delete set null,
  status text not null check (status in ('success', 'failed')),
  added_count integer not null default 0,
  updated_count integer not null default 0,
  moved_to_alumni_count integer not null default 0,
  error_message text,
  created_at timestamptz not null default now()
);

alter table public.whitelist_sync_logs enable row level security;

-- 5. events (Public & Internal Event Hub)
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  summary text not null default '',
  content_md text not null default '',
  cover_image_url text,
  visibility text not null default 'public' check (visibility in ('public', 'internal')),
  lifecycle_status text not null default 'draft' check (lifecycle_status in ('draft', 'open', 'ended')),
  event_type text not null default 'workshop',
  tags text[] not null default '{}',
  start_at timestamptz,
  end_at timestamptz,
  format text not null default 'offline' check (format in ('online', 'offline', 'hybrid')),
  location text,
  registration_url text,
  registration_clicks integer not null default 0,
  speakers_json jsonb not null default '[]'::jsonb,
  timeline_json jsonb not null default '[]'::jsonb,
  recap_md text,
  recap_gallery_json jsonb not null default '[]'::jsonb,
  is_featured boolean not null default false,
  created_by_member_id uuid references public.members(id) on delete set null,
  updated_by_label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_events_slug on public.events (slug);
create index if not exists idx_events_visibility on public.events (visibility);
create index if not exists idx_events_lifecycle_status on public.events (lifecycle_status);

create trigger trg_events_updated_at
before update on public.events
for each row execute function public.set_updated_at();

alter table public.events enable row level security;

-- 6. event_resources (Google Drive / external resources attached to events)
create table if not exists public.event_resources (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  title text not null,
  resource_type text not null default 'document' check (resource_type in ('slides', 'photos', 'video', 'document', 'dataset', 'other')),
  url text not null,
  visibility text not null default 'public' check (visibility in ('public', 'internal')),
  sort_order integer not null default 0
);

alter table public.event_resources enable row level security;

-- 7. projects (AI Projects, Research, Awards & Games)
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  category text not null check (category in ('ai_project', 'research', 'award', 'game')),
  title text not null,
  summary text not null default '',
  content_md text not null default '',
  cover_image_url text,
  domain_tags text[] not null default '{}',
  year integer not null,
  authors_text text,
  venue_or_competition text,
  award_rank text,
  repo_url text,
  demo_or_play_url text,
  paper_url text,
  is_featured boolean not null default false,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_slug on public.projects (slug);
create index if not exists idx_projects_category on public.projects (category);
create index if not exists idx_projects_year on public.projects (year);

create trigger trg_projects_updated_at
before update on public.projects
for each row execute function public.set_updated_at();

alter table public.projects enable row level security;

-- 8. club_settings (Singleton id = 1)
create table if not exists public.club_settings (
  id integer primary key default 1 check (id = 1),
  hero_tagline text not null default '',
  mission_text text not null default '',
  pillars_json jsonb not null default '[]'::jsonb,
  stats_json jsonb not null default '[]'::jsonb,
  recruitment_enabled boolean not null default false,
  recruitment_title text,
  recruitment_url text,
  contact_email text,
  facebook_url text,
  github_url text,
  linkedin_url text,
  youtube_url text,
  address_text text,
  governing_unit_text text,
  partnership_models_json jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create trigger trg_club_settings_updated_at
before update on public.club_settings
for each row execute function public.set_updated_at();

alter table public.club_settings enable row level security;

-- 9. club_org_members (Public org chart on /gioi-thieu)
create table if not exists public.club_org_members (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  role_title text not null,
  group_type text not null check (group_type in ('bcn', 'department', 'advisor')),
  department_name text,
  avatar_url text,
  bio text,
  sort_order integer not null default 0,
  is_active boolean not null default true
);

alter table public.club_org_members enable row level security;

-- 10. club_faqs (Published FAQs on /gioi-thieu)
create table if not exists public.club_faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer_md text not null,
  sort_order integer not null default 0,
  is_published boolean not null default true
);

alter table public.club_faqs enable row level security;

-- 11. partners (Active partners on /doi-tac)
create table if not exists public.partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  partner_type text not null default 'enterprise',
  logo_url text,
  website_url text,
  description text,
  sort_order integer not null default 0,
  is_active boolean not null default true
);

alter table public.partners enable row level security;

-- ============================================================================
-- Row Level Security (RLS) Policies
-- All writes are performed strictly by server-side RBAC using service_role.
-- ============================================================================

-- Admin-only tables: explicitly deny anon and authenticated clients
create policy "admin_accounts_deny_all"
  on public.admin_accounts
  for all
  to anon, authenticated
  using (false)
  with check (false);

create policy "admin_recovery_codes_deny_all"
  on public.admin_recovery_codes
  for all
  to anon, authenticated
  using (false)
  with check (false);

create policy "whitelist_sync_logs_deny_all"
  on public.whitelist_sync_logs
  for all
  to anon, authenticated
  using (false)
  with check (false);

-- Members: authenticated users may read only their own linked record; anon has no access
create policy "members_select_self"
  on public.members
  for select
  to authenticated
  using (auth.uid() = auth_user_id);

-- Events: anon sees only public open/ended events; active/alumni members also see internal open/ended events
create policy "events_anon_select_public"
  on public.events
  for select
  to anon
  using (
    visibility = 'public'
    and lifecycle_status in ('open', 'ended')
  );

create policy "events_member_select_allowed"
  on public.events
  for select
  to authenticated
  using (
    lifecycle_status in ('open', 'ended')
    and (
      visibility = 'public'
      or (
        visibility = 'internal'
        and exists (
          select 1
          from public.members m
          where m.auth_user_id = auth.uid()
            and m.status in ('active', 'alumni')
        )
      )
    )
  );

-- Event resources: match parent event visibility and resource visibility
create policy "event_resources_anon_select_public"
  on public.event_resources
  for select
  to anon
  using (
    visibility = 'public'
    and exists (
      select 1
      from public.events e
      where e.id = event_resources.event_id
        and e.visibility = 'public'
        and e.lifecycle_status in ('open', 'ended')
    )
  );

create policy "event_resources_member_select_allowed"
  on public.event_resources
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.events e
      where e.id = event_resources.event_id
        and e.lifecycle_status in ('open', 'ended')
        and (
          (e.visibility = 'public' and event_resources.visibility = 'public')
          or exists (
            select 1
            from public.members m
            where m.auth_user_id = auth.uid()
              and m.status in ('active', 'alumni')
          )
        )
    )
  );

-- Projects: published records readable by anon and authenticated
create policy "projects_select_published"
  on public.projects
  for select
  to anon, authenticated
  using (is_published = true);

-- Club settings: public read-only
create policy "club_settings_select_public"
  on public.club_settings
  for select
  to anon, authenticated
  using (true);

-- Club org members: active records readable publicly
create policy "club_org_members_select_active"
  on public.club_org_members
  for select
  to anon, authenticated
  using (is_active = true);

-- Club FAQs: published records readable publicly
create policy "club_faqs_select_published"
  on public.club_faqs
  for select
  to anon, authenticated
  using (is_published = true);

-- Partners: active records readable publicly
create policy "partners_select_active"
  on public.partners
  for select
  to anon, authenticated
  using (is_active = true);

-- ============================================================================
-- Storage Buckets & RLS Policies
-- ============================================================================

insert into storage.buckets (id, name, public)
values
  ('public-media', 'public-media', true),
  ('internal-media', 'internal-media', false)
on conflict (id) do nothing;

create policy "public_media_read"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'public-media');

create policy "internal_media_deny_direct_access"
  on storage.objects
  as restrictive
  for all
  to anon, authenticated
  using (bucket_id <> 'internal-media')
  with check (bucket_id <> 'internal-media');

-- ============================================================================
-- Schema & Table Privileges (required alongside RLS on strict Postgres setups)
-- ============================================================================

grant usage on schema public to anon, authenticated, service_role;

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant all privileges on all routines in schema public to service_role;

grant select on
  public.events,
  public.event_resources,
  public.projects,
  public.club_settings,
  public.club_org_members,
  public.club_faqs,
  public.partners
to anon, authenticated;

grant select on public.members to authenticated;

revoke all on public.admin_accounts, public.admin_recovery_codes, public.whitelist_sync_logs from anon, authenticated;

