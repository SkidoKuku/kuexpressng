import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./use-auth";

/**
 * App-wide wallet realtime sync. Any wallet balance change or new transaction
 * (deposits, transfers, bills, VTU, sale payouts, withdrawals) instantly
 * refreshes every wallet/transaction-derived query, on every page.
 */
export function useWalletSync() {
  const { user } = useAuth();
  const qc = useQueryClient();

  useEffect(() => {
    if (!user) return;

    const refresh = () => {
      for (const key of [
        ["wallet-summary"],
        ["wallet-transactions"],
        ["profile"],
        ["orders"],
        ["vtu-history"],
        ["seller-stats"],
        ["pending-payouts"],
        ["withdrawals"],
      ]) {
        qc.invalidateQueries({ queryKey: key });
      }
    };

    const channel = supabase
      .channel(`wallet-sync-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "wallet_transactions", filter: `user_id=eq.${user.id}` },
        refresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "wallets", filter: `user_id=eq.${user.id}` },
        refresh,
      )
      .subscribe();

    // Safety net: if realtime is blocked (offline, proxy, tab restored), poll.
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);

    return () => {
      supabase.removeChannel(channel);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [user, qc]);
}
