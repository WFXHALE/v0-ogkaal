-- Phase 1 follow-up: move admin submissions and notification access behind
-- signed server APIs before removing browser Data API access.
--
-- The current application writes public submissions through
-- /api/admin/submissions (which forces status='pending' and derives ownership
-- from the signed dashboard session) and reads/writes admin notifications
-- through /api/admin/notifications (which requires the signed admin session).
-- Server-side PostgreSQL connections are not affected by these Data API grants.
--
-- Review the deployed client code and test the admin inbox before applying.
-- This script is additive/reversible: restore access only by deliberately
-- recreating the policies and grants that are removed below.

BEGIN;

ALTER TABLE public.admin_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE
  public.admin_submissions,
  public.admin_notifications
FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS anon_insert_submissions ON public.admin_submissions;
DROP POLICY IF EXISTS anon_select_submissions ON public.admin_submissions;
DROP POLICY IF EXISTS anon_update_submissions ON public.admin_submissions;

DROP POLICY IF EXISTS anon_select_admin_notifs ON public.admin_notifications;
DROP POLICY IF EXISTS anon_insert_admin_notifs ON public.admin_notifications;
DROP POLICY IF EXISTS anon_update_admin_notifs ON public.admin_notifications;
DROP POLICY IF EXISTS anon_delete_admin_notifs ON public.admin_notifications;

COMMIT;
