-- Owner app: Meta (Facebook/Instagram) connection saved from the Pixora Admin app,
-- so the owner never has to edit hosting settings. One row only (id = 1).
-- Tokens are stored AES-256-GCM encrypted by the server; only the server
-- (service role) can read or write this table.

create table if not exists public.owner_integrations (
  id smallint primary key default 1 check (id = 1),
  meta_token_cipher text,
  meta_token_hint text,
  meta_user_name text,
  meta_ad_account_id text check (meta_ad_account_id is null or meta_ad_account_id ~ '^[0-9]{5,25}$'),
  meta_ad_account_name text,
  meta_currency text,
  meta_pixel_id text check (meta_pixel_id is null or meta_pixel_id ~ '^[0-9]{5,25}$'),
  meta_pixel_name text,
  meta_capi_token_cipher text,
  meta_connected_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.owner_integrations enable row level security;
revoke all on public.owner_integrations from anon, authenticated;
grant select, insert, update, delete on public.owner_integrations to service_role;

comment on table public.owner_integrations is 'Owner app integrations (Meta). Encrypted tokens; service role only.';
