-- Preserve the target route entered by administrators for dashboard notifications.
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS link TEXT;
