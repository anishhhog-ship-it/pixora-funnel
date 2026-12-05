-- Targeted notifications (admin broadcasts) and app push tokens.
-- Additive only: one new column and two new tables. No existing rows change.

-- Owners' inbox items can carry a link (the client code already sends one).
alter table public.notifications add column if not exists link text;
create index if not exists notifications_business_created_idx on public.notifications (business_id, created_at desc);

-- One row per phone that installed the Pixora app and allowed notifications.
create table if not exists public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users (id) on delete cascade,
  token text not null unique,
  platform text not null default 'android' check (platform in ('android', 'ios', 'web')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (auth_user_id);
alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;

-- What admins sent, to whom (filters), and how delivery went.
create table if not exists public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  created_by uuid,
  created_by_email text,
  title text not null,
  message text not null,
  link text,
  audience jsonb not null default '{}'::jsonb,
  business_count integer not null default 0,
  push_sent integer not null default 0,
  push_failed integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists broadcasts_created_idx on public.broadcasts (created_at desc);
alter table public.broadcasts enable row level security;
revoke all on public.broadcasts from anon, authenticated;
