-- Browser clients use Supabase Auth. All application data stays behind Next.js
-- server routes using a server-only secret key, except the one-row healthcheck.
create table public.archive_modules (
  id uuid primary key default gen_random_uuid(),
  legacy_firebase_id text unique,
  system text not null check (system in ('LMD', 'ING')),
  academic_year text not null,
  semester text not null,
  name text not null,
  created_at timestamptz not null default now(),
  unique (system, academic_year, semester, name)
);

create table public.archive_exams (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.archive_modules(id) on delete cascade,
  exam_year text not null,
  university text not null,
  drive_id text not null,
  contributor_user_id uuid references auth.users(id) on delete set null,
  contributor_name text,
  legacy_contributor_uid text,
  created_at timestamptz not null default now(),
  unique (module_id, drive_id)
);
create index archive_exams_module_idx on public.archive_exams (module_id);

create table public.contributor_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  submitted_count integer not null default 0 check (submitted_count >= 0),
  approved_count integer not null default 0 check (approved_count >= 0),
  rejected_count integer not null default 0 check (rejected_count >= 0),
  last_submitted_at timestamptz,
  updated_at timestamptz not null default now()
);
create index contributor_profiles_rank_idx on public.contributor_profiles (approved_count desc, updated_at asc);

create table public.legacy_contributor_stats (
  firebase_uid text primary key,
  display_name text not null,
  submitted_count integer not null default 0,
  approved_count integer not null default 0,
  rejected_count integer not null default 0,
  last_submitted_at timestamptz,
  updated_at timestamptz
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  legacy_firebase_id text unique,
  contributor_user_id uuid references auth.users(id) on delete set null,
  legacy_contributor_uid text,
  contributor_name text not null,
  contributor_email text,
  module_id uuid references public.archive_modules(id) on delete set null,
  system text not null check (system in ('LMD', 'ING')),
  academic_year text not null,
  semester text not null,
  module_name text not null,
  exam_year text not null,
  university text not null,
  drive_id text not null unique,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  reviewed_by_user_id uuid references auth.users(id) on delete set null,
  legacy_reviewer_uid text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check (status <> 'rejected' or length(trim(coalesce(rejection_reason, ''))) >= 5)
);
create index submissions_status_created_idx on public.submissions (status, created_at desc);
create index submissions_contributor_created_idx on public.submissions (contributor_user_id, created_at desc);

create table public.staff_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null,
  role text not null check (role in ('admin', 'reviewer', 'operations')),
  active boolean not null default true,
  created_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_login_at timestamptz
);
create index staff_accounts_active_role_idx on public.staff_accounts (active, role);

create table public.owner_plans (
  id uuid primary key default gen_random_uuid(),
  legacy_firebase_id text unique,
  title text not null,
  description text not null default '',
  assignee_user_id uuid references auth.users(id) on delete set null,
  legacy_assignee_uid text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'done', 'cancelled')),
  created_by_user_id uuid references auth.users(id) on delete set null,
  legacy_creator_uid text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at >= starts_at)
);
create index owner_plans_starts_idx on public.owner_plans (starts_at);

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  legacy_actor_uid text,
  actor_email text,
  action text not null,
  target_type text not null,
  target_id text not null default '',
  result text not null default 'success' check (result in ('success', 'denied', 'failure')),
  metadata jsonb not null default '{}'::jsonb,
  ip_hash text,
  user_agent text,
  request_id text,
  created_at timestamptz not null default now()
);
create index audit_events_created_idx on public.audit_events (created_at desc);
create index audit_events_actor_created_idx on public.audit_events (actor_user_id, created_at desc);

create table public.page_views (
  pathname text primary key,
  view_count bigint not null default 0 check (view_count >= 0),
  updated_at timestamptz not null default now()
);

create table public.healthcheck (
  id integer primary key check (id = 1)
);
insert into public.healthcheck (id) values (1);

alter table public.archive_modules enable row level security;
alter table public.archive_exams enable row level security;
alter table public.contributor_profiles enable row level security;
alter table public.legacy_contributor_stats enable row level security;
alter table public.submissions enable row level security;
alter table public.staff_accounts enable row level security;
alter table public.owner_plans enable row level security;
alter table public.audit_events enable row level security;
alter table public.page_views enable row level security;
alter table public.healthcheck enable row level security;

revoke all on public.archive_modules, public.archive_exams, public.contributor_profiles,
  public.legacy_contributor_stats, public.submissions, public.staff_accounts,
  public.owner_plans, public.audit_events, public.page_views, public.healthcheck from anon, authenticated;
grant all on public.archive_modules, public.archive_exams, public.contributor_profiles,
  public.legacy_contributor_stats, public.submissions, public.staff_accounts,
  public.owner_plans, public.audit_events, public.page_views, public.healthcheck to service_role;
grant select on public.healthcheck to anon, authenticated;
create policy healthcheck_select on public.healthcheck for select to anon, authenticated using (id = 1);
