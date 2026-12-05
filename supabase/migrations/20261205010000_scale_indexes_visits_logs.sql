-- Indexes for the busiest checks (additive; no data changes).
-- Per-visitor rate limit and scan dedupe on the public review page.
create index if not exists idx_analytics_business_session_time on public.analytics_events (business_id, session_id, created_at desc);
-- AI draft usage limits count recent rows by source.
create index if not exists idx_system_logs_source_time on public.system_logs (source, created_at desc);
