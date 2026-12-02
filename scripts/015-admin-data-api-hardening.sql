-- Phase 1 follow-up: move admin submissions, notifications, memberships, VIP signals and performance
-- access behind server APIs before removing browser Data API access.
--
-- The current application serves these datasets through server routes:
-- - admin_submissions: public pending-only POST; admin-only GET/PATCH/DELETE
-- - admin_notifications: signed-admin GET/POST/PATCH/DELETE
-- - memberships: signed-dashboard membership check; signed-admin management
-- - vip_signals: active-VIP read; signed-admin management
-- - performance_stats: public read-only API; signed-admin writes
-- Server-side PostgreSQL connections are not affected by these Data API grants.
--
-- Review the deployed client code and test the admin inbox before applying.
-- This script is additive/reversible: restore access only by deliberately
-- recreating the policies and grants that are removed below.

BEGIN;

ALTER TABLE public.admin_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vip_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.performance_stats ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE
  public.admin_submissions,
  public.admin_notifications,
  public.memberships,
  public.vip_signals,
  public.performance_stats
FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS anon_insert_submissions ON public.admin_submissions;
DROP POLICY IF EXISTS anon_select_submissions ON public.admin_submissions;
DROP POLICY IF EXISTS anon_update_submissions ON public.admin_submissions;

DROP POLICY IF EXISTS anon_select_admin_notifs ON public.admin_notifications;
DROP POLICY IF EXISTS anon_insert_admin_notifs ON public.admin_notifications;
DROP POLICY IF EXISTS anon_update_admin_notifs ON public.admin_notifications;
DROP POLICY IF EXISTS anon_delete_admin_notifs ON public.admin_notifications;

COMMIT;
