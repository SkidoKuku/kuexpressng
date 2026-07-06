-- Grant EXECUTE on has_role to authenticated/anon so client-side rpc works
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, anon;

-- ============ Admin analytics RPCs (SECURITY DEFINER, admin-gated) ============

CREATE OR REPLACE FUNCTION public.admin_dashboard_kpis()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller uuid;
  result jsonb;
  month_start timestamptz := date_trunc('month', now());
  today_start timestamptz := date_trunc('day', now());
  week_start  timestamptz := date_trunc('week', now());
BEGIN
  BEGIN caller := auth.uid(); EXCEPTION WHEN OTHERS THEN caller := NULL; END;
  IF caller IS NULL OR NOT public.has_role(caller, 'admin'::app_role) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  SELECT jsonb_build_object(
    'total_users',           (SELECT count(*) FROM public.profiles),
    'new_users_today',       (SELECT count(*) FROM public.profiles WHERE created_at >= today_start),
    'new_users_week',        (SELECT count(*) FROM public.profiles WHERE created_at >= week_start),
    'total_sellers',         (SELECT count(*) FROM public.vendors WHERE owner_id IS NOT NULL),
    'new_sellers_today',     (SELECT count(*) FROM public.vendors WHERE owner_id IS NOT NULL AND created_at >= today_start),
    'new_sellers_week',      (SELECT count(*) FROM public.vendors WHERE owner_id IS NOT NULL AND created_at >= week_start),
    'total_products',        (SELECT count(*) FROM public.products),
    'active_products',       (SELECT count(*) FROM public.products WHERE is_active = true),
    'total_orders',          (SELECT count(*) FROM public.orders),
    'completed_orders',      (SELECT count(*) FROM public.orders WHERE status IN ('delivered','completed','paid')),
    'revenue_total_kobo',    (SELECT COALESCE(SUM(total_kobo),0) FROM public.orders WHERE status <> 'cancelled'),
    'revenue_month_kobo',    (SELECT COALESCE(SUM(total_kobo),0) FROM public.orders WHERE status <> 'cancelled' AND created_at >= month_start),
    'wallet_balances_kobo',  (SELECT COALESCE(SUM(balance_kobo),0) FROM public.wallets),
    'topups_success_kobo',   (SELECT COALESCE(SUM(amount_kobo),0) FROM public.wallet_transactions WHERE type='credit' AND category='funding'),
    'withdrawals_pending',   (SELECT count(*) FROM public.withdrawals WHERE status IN ('pending','processing')),
    'pending_payouts_kobo',  (SELECT COALESCE(SUM(net_kobo),0) FROM public.pending_payouts WHERE status='holding')
  ) INTO result;

  RETURN result;
END $$;

GRANT EXECUTE ON FUNCTION public.admin_dashboard_kpis() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_daily_series(_days int DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller uuid;
  start_day date;
  result jsonb;
BEGIN
  BEGIN caller := auth.uid(); EXCEPTION WHEN OTHERS THEN caller := NULL; END;
  IF caller IS NULL OR NOT public.has_role(caller, 'admin'::app_role) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  start_day := (current_date - (_days - 1));

  WITH days AS (
    SELECT generate_series(start_day, current_date, interval '1 day')::date AS d
  ),
  ord AS (
    SELECT date_trunc('day', created_at)::date AS d,
           count(*) AS cnt, COALESCE(SUM(total_kobo),0) AS revenue
    FROM public.orders
    WHERE created_at >= start_day AND status <> 'cancelled'
    GROUP BY 1
  ),
  top AS (
    SELECT date_trunc('day', created_at)::date AS d, count(*) AS cnt
    FROM public.wallet_transactions
    WHERE created_at >= start_day AND type='credit' AND category='funding'
    GROUP BY 1
  ),
  usr AS (
    SELECT date_trunc('day', created_at)::date AS d, count(*) AS cnt
    FROM public.profiles WHERE created_at >= start_day GROUP BY 1
  ),
  sel AS (
    SELECT date_trunc('day', created_at)::date AS d, count(*) AS cnt
    FROM public.vendors WHERE owner_id IS NOT NULL AND created_at >= start_day GROUP BY 1
  )
  SELECT jsonb_agg(jsonb_build_object(
    'date', to_char(days.d,'YYYY-MM-DD'),
    'orders', COALESCE(ord.cnt,0),
    'revenue_kobo', COALESCE(ord.revenue,0),
    'topups', COALESCE(top.cnt,0),
    'signups', COALESCE(usr.cnt,0),
    'sellers', COALESCE(sel.cnt,0)
  ) ORDER BY days.d)
  INTO result
  FROM days
  LEFT JOIN ord ON ord.d = days.d
  LEFT JOIN top ON top.d = days.d
  LEFT JOIN usr ON usr.d = days.d
  LEFT JOIN sel ON sel.d = days.d;

  RETURN COALESCE(result, '[]'::jsonb);
END $$;

GRANT EXECUTE ON FUNCTION public.admin_daily_series(int) TO authenticated;