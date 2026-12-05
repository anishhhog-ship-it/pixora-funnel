-- Owner (admin) app: ad traffic, preview WhatsApp leads, cart recovery,
-- profit tracking and the website chatbot.
--
-- Additive only: new tables plus one new column on push_tokens. No existing
-- rows change. Every new table has RLS on and no policies, so only the server
-- (service role) can read or write them.

-- 1. Website visits (one row per visit session), with ad parameters.
create table if not exists public.site_visits (
  id uuid primary key default gen_random_uuid(),
  visitor_id text not null,
  occurred_at timestamptz not null default now(),
  path text,
  referrer_host text,
  -- meta_ads | meta | google_ads | google | partner | whatsapp | other | direct
  source text not null default 'direct',
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  meta_campaign_id text,
  meta_adset_id text,
  meta_ad_id text,
  fbclid text,
  device text
);
create index if not exists site_visits_occurred_idx on public.site_visits (occurred_at desc);
create index if not exists site_visits_visitor_idx on public.site_visits (visitor_id, occurred_at desc);
create index if not exists site_visits_source_idx on public.site_visits (source, occurred_at desc);

-- 2. Where each account came from (locked once, at sign-up).
create table if not exists public.marketing_attributions (
  auth_user_id uuid primary key references auth.users (id) on delete cascade,
  visitor_id text,
  source text not null default 'direct',
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  meta_campaign_id text,
  meta_adset_id text,
  meta_ad_id text,
  fbclid text,
  first_visit_at timestamptz,
  signed_up_at timestamptz not null default now()
);
create index if not exists marketing_attributions_source_idx on public.marketing_attributions (source, signed_up_at desc);

-- 3. People to win back: preview owners and chatbot visitors with WhatsApp.
create table if not exists public.recovery_leads (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.businesses (id) on delete cascade,
  auth_user_id uuid references auth.users (id) on delete set null,
  name text,
  whatsapp text,
  -- preview | onboarding | chatbot | checkout
  source text not null default 'preview',
  stage text not null default 'new' check (stage in ('new', 'contacted', 'replied', 'won', 'lost')),
  contact_count integer not null default 0,
  last_contacted_at timestamptz,
  last_template text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists recovery_leads_business_uidx on public.recovery_leads (business_id) where business_id is not null;
create index if not exists recovery_leads_whatsapp_idx on public.recovery_leads (whatsapp);
create index if not exists recovery_leads_created_idx on public.recovery_leads (created_at desc);

-- 4. Ad spend per day (synced from Meta, or typed in by the owner).
create table if not exists public.ad_spend_daily (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  -- meta (synced from the Meta Marketing API) | manual
  source text not null default 'meta' check (source in ('meta', 'manual')),
  spend_inr numeric(12, 2) not null default 0 check (spend_inr >= 0),
  impressions bigint not null default 0,
  clicks bigint not null default 0,
  link_clicks bigint not null default 0,
  note text,
  synced_at timestamptz not null default now(),
  unique (day, source)
);

-- 5. Other business costs the owner types in (tools, printing, salaries...).
create table if not exists public.owner_expenses (
  id uuid primary key default gen_random_uuid(),
  spent_on date not null default current_date,
  category text not null default 'other',
  amount_inr numeric(12, 2) not null check (amount_inr >= 0),
  note text,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists owner_expenses_spent_idx on public.owner_expenses (spent_on desc);

-- 6. Cost settings used to work out margin per sale (single row).
create table if not exists public.owner_finance_settings (
  id smallint primary key default 1 check (id = 1),
  gateway_fee_percent numeric(5, 2) not null default 2.36,
  prices_include_gst boolean not null default false,
  gst_percent numeric(5, 2) not null default 18,
  nfc_card_cost_inr numeric(10, 2) not null default 150,
  nfc_shipping_cost_inr numeric(10, 2) not null default 80,
  monthly_fixed_cost_inr numeric(10, 2) not null default 0,
  sales_commission_percent numeric(5, 2) not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.owner_finance_settings (id) values (1) on conflict (id) do nothing;

-- 7. Website chatbot conversations (so the owner can see what people ask).
create table if not exists public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  visitor_id text not null,
  page text,
  started_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  message_count integer not null default 0,
  whatsapp text,
  -- true when the bot's last answer was "I'm not sure" (owner should follow up)
  needs_reply boolean not null default false
);
create index if not exists chat_conversations_last_idx on public.chat_conversations (last_message_at desc);
create index if not exists chat_conversations_visitor_idx on public.chat_conversations (visitor_id);

create table if not exists public.chat_messages (
  id bigserial primary key,
  conversation_id uuid not null references public.chat_conversations (id) on delete cascade,
  role text not null check (role in ('user', 'bot')),
  content text not null,
  -- kb | ai | fallback
  answer_source text,
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_conversation_idx on public.chat_messages (conversation_id, id);
create index if not exists chat_messages_created_idx on public.chat_messages (created_at desc);

-- 8. Push tokens: tell the client app apart from the owner app.
alter table public.push_tokens add column if not exists app text not null default 'client';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'push_tokens_app_check') then
    alter table public.push_tokens add constraint push_tokens_app_check check (app in ('client', 'admin'));
  end if;
end $$;

-- Server-only access.
alter table public.site_visits enable row level security;
alter table public.marketing_attributions enable row level security;
alter table public.recovery_leads enable row level security;
alter table public.ad_spend_daily enable row level security;
alter table public.owner_expenses enable row level security;
alter table public.owner_finance_settings enable row level security;
alter table public.chat_conversations enable row level security;
alter table public.chat_messages enable row level security;

revoke all on public.site_visits, public.marketing_attributions, public.recovery_leads, public.ad_spend_daily,
  public.owner_expenses, public.owner_finance_settings, public.chat_conversations, public.chat_messages
  from anon, authenticated;
revoke all on sequence public.chat_messages_id_seq from anon, authenticated;
