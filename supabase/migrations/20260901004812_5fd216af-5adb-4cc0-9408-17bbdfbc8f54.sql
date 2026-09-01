REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM anon;
REVOKE ALL ON FUNCTION public.admin_dashboard_kpis() FROM anon;
REVOKE ALL ON FUNCTION public.admin_daily_series(integer) FROM anon;
REVOKE ALL ON FUNCTION public.admin_dashboard_kpis() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_daily_series(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_dashboard_kpis() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_daily_series(integer) TO authenticated, service_role;