
REVOKE EXECUTE ON FUNCTION public.release_pending_payout(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.release_due_pending_payouts() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_seller_pending_totals(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_pending_payout(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_due_pending_payouts() TO service_role;
GRANT EXECUTE ON FUNCTION public.get_seller_pending_totals(uuid) TO service_role;
