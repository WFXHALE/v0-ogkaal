-- Phase 1 follow-up: move admin submissions, notifications, memberships, VIP signals, performance,
-- dashboard users, push notifications, FCM tokens and calendar-alert ownership.
--
-- The current application serves these datasets through server routes:
-- - admin_submissions: public pending-only POST; admin-only GET/PATCH/DELETE
-- - admin_notifications: signed-admin GET/POST/PATCH/DELETE
-- - memberships: signed-dashboard membership check; signed-admin management
-- - vip_signals: active-VIP read; signed-admin management
-- - performance_stats: public read-only API; signed-admin writes
-- - dashboard_users: login, registration, profile and KYC use signed server APIs
-- - push_notifications/fcm_tokens: signed-dashboard and signed-admin server APIs
-- - calendar_alerts: Supabase Auth user-owned RLS; the API ignores client user_id
-- Server-side PostgreSQL connections are not affected by these Data API grants.
--
-- APPLY ONLY AFTER the server-API code in this PR (or an equivalent release)
-- is deployed and authenticated dashboard, admin, push and calendar tests pass.
-- Applying this before that rollout will break older clients that use the anon key.
-- This script is additive/reversible: restore access only by deliberately
-- recreating the policies and grants that are removed below.

BEGIN;

ALTER TABLE public.admin_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vip_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.performance_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fcm_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dashboard_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_alerts ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE
  public.admin_submissions,
  public.admin_notifications,
  public.memberships,
  public.vip_signals,
  public.performance_stats,
  public.push_notifications,
  public.fcm_tokens,
  public.dashboard_users
FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS anon_all_dashboard_users ON public.dashboard_users;

-- Calendar alerts remain available to authenticated Supabase users, but only
-- for rows whose user_id matches auth.uid(). The server route never accepts a
-- client-supplied owner id.
REVOKE ALL PRIVILEGES ON TABLE public.calendar_alerts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.calendar_alerts TO authenticated;

DROP POLICY IF EXISTS users_select_own_alerts ON public.calendar_alerts;
DROP POLICY IF EXISTS users_insert_own_alerts ON public.calendar_alerts;
DROP POLICY IF EXISTS users_update_own_alerts ON public.calendar_alerts;
DROP POLICY IF EXISTS users_delete_own_alerts ON public.calendar_alerts;

CREATE POLICY users_select_own_alerts ON public.calendar_alerts
  FOR SELECT TO authenticated USING ((select auth.uid())::text = user_id);
CREATE POLICY users_insert_own_alerts ON public.calendar_alerts
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid())::text = user_id);
CREATE POLICY users_update_own_alerts ON public.calendar_alerts
  FOR UPDATE TO authenticated
  USING ((select auth.uid())::text = user_id)
  WITH CHECK ((select auth.uid())::text = user_id);
CREATE POLICY users_delete_own_alerts ON public.calendar_alerts
  FOR DELETE TO authenticated USING ((select auth.uid())::text = user_id);

DROP POLICY IF EXISTS anon_insert_submissions ON public.admin_submissions;
DROP POLICY IF EXISTS anon_select_submissions ON public.admin_submissions;
DROP POLICY IF EXISTS anon_update_submissions ON public.admin_submissions;

DROP POLICY IF EXISTS anon_select_admin_notifs ON public.admin_notifications;
DROP POLICY IF EXISTS anon_insert_admin_notifs ON public.admin_notifications;
DROP POLICY IF EXISTS anon_update_admin_notifs ON public.admin_notifications;
DROP POLICY IF EXISTS anon_delete_admin_notifs ON public.admin_notifications;

DROP POLICY IF EXISTS anon_all_push ON public.push_notifications;

COMMIT;
