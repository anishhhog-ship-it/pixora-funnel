-- Fast counts for the owner app (visits can grow large with ads).
-- Server-only: execute is revoked from public, anon and authenticated.

create or replace function public.owner_visit_counts(p_from timestamptz, p_to timestamptz)
returns table (source text, visits bigint, visitors bigint)
language sql stable security definer set search_path = public as $$
  select v.source, count(*)::bigint, count(distinct v.visitor_id)::bigint
  from public.site_visits v
  where v.occurred_at >= p_from and v.occurred_at < p_to
  group by v.source
$$;

create or replace function public.owner_visit_daily(p_from timestamptz, p_to timestamptz)
returns table (day date, visits bigint, meta_visits bigint)
language sql stable security definer set search_path = public as $$
  select (v.occurred_at at time zone 'Asia/Kolkata')::date as day,
         count(*)::bigint,
         count(*) filter (where v.source in ('meta_ads', 'meta'))::bigint
  from public.site_visits v
  where v.occurred_at >= p_from and v.occurred_at < p_to
  group by 1
$$;

create or replace function public.owner_campaign_counts(p_from timestamptz, p_to timestamptz)
returns table (campaign text, source text, visits bigint, visitors bigint)
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(v.utm_campaign, ''), '(no campaign name)'), v.source, count(*)::bigint, count(distinct v.visitor_id)::bigint
  from public.site_visits v
  where v.occurred_at >= p_from and v.occurred_at < p_to and v.source in ('meta_ads', 'meta', 'google_ads')
  group by 1, 2
  order by 3 desc
  limit 50
$$;

create or replace function public.owner_visit_breakdown(p_from timestamptz, p_to timestamptz)
returns table (kind text, label text, visits bigint)
language sql stable security definer set search_path = public as $$
  (select 'device'::text, coalesce(v.device, 'unknown'), count(*)::bigint
   from public.site_visits v where v.occurred_at >= p_from and v.occurred_at < p_to group by 2)
  union all
  (select 'page'::text, coalesce(v.path, '/'), count(*)::bigint
   from public.site_visits v where v.occurred_at >= p_from and v.occurred_at < p_to group by 2 order by 3 desc limit 8)
$$;

revoke execute on function public.owner_visit_counts(timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.owner_visit_daily(timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.owner_campaign_counts(timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.owner_visit_breakdown(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.owner_visit_counts(timestamptz, timestamptz) to service_role;
grant execute on function public.owner_visit_daily(timestamptz, timestamptz) to service_role;
grant execute on function public.owner_campaign_counts(timestamptz, timestamptz) to service_role;
grant execute on function public.owner_visit_breakdown(timestamptz, timestamptz) to service_role;
