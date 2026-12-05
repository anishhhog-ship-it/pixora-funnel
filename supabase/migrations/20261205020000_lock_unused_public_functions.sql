-- These SECURITY DEFINER functions were callable by anyone through the API
-- (e.g. using up lifetime plan slots). Nothing in the app, policies or other
-- functions calls them, so only the server (service role) may run them now.
revoke execute on function public.reserve_lifetime_plan_slot(text) from public, anon, authenticated;
revoke execute on function public.refresh_trial_status(uuid) from public, anon, authenticated;
