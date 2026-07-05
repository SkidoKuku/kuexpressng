import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const listMyPendingPayouts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: rows, error } = await supabaseAdmin
      .from("pending_payouts")
      .select("id,order_id,gross_kobo,fee_kobo,net_kobo,hold_until,status,released_at,released_reason,created_at,orders:order_id(order_code,status)")
      .eq("seller_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);

    const { data: totals, error: tErr } = await supabaseAdmin
      .rpc("get_seller_pending_totals", { _seller_id: context.userId });
    if (tErr) throw new Error(tErr.message);

    const t = Array.isArray(totals) ? totals[0] : totals;
    return {
      rows: rows ?? [],
      pending_kobo: Number(t?.pending_kobo ?? 0),
      releasable_kobo: Number(t?.releasable_kobo ?? 0),
      pending_count: Number(t?.pending_count ?? 0),
    };
  });

const releaseSchema = z.object({ id: z.string().uuid() });

export const releaseMyPendingPayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => releaseSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Ownership check — service role bypasses RLS, so we verify manually.
    const { data: pp, error: fErr } = await supabaseAdmin
      .from("pending_payouts")
      .select("id,seller_id,status")
      .eq("id", data.id)
      .maybeSingle();
    if (fErr) throw new Error(fErr.message);
    if (!pp) throw new Error("Payout not found");
    if (pp.seller_id !== context.userId) throw new Error("Not your payout");
    if (pp.status !== "holding") throw new Error(`Payout is ${pp.status}`);

    const { error } = await supabaseAdmin.rpc("release_pending_payout", {
      _payout_id: data.id,
      _reason: "Early release by seller",
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const releaseAllReleasable = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ids, error } = await supabaseAdmin
      .from("pending_payouts")
      .select("id")
      .eq("seller_id", context.userId)
      .eq("status", "holding");
    if (error) throw new Error(error.message);

    let released = 0;
    for (const row of ids ?? []) {
      const { error: rErr } = await supabaseAdmin.rpc("release_pending_payout", {
        _payout_id: row.id,
        _reason: "Bulk early release by seller",
      });
      if (!rErr) released += 1;
    }
    return { released };
  });
