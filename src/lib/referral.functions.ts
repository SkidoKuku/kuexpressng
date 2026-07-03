import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getReferralSummary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: profile } = await context.supabase
      .from("profiles").select("referral_code,full_name").eq("id", context.userId).maybeSingle();

    // Count invites (users who signed up with your code)
    const { data: invites } = await supabaseAdmin
      .from("profiles").select("id,full_name,created_at,referral_bonus_paid_at").eq("referred_by", context.userId);

    // Sum referral bonuses earned
    const { data: bonuses } = await context.supabase
      .from("wallet_transactions")
      .select("amount_kobo,created_at,title,description")
      .eq("user_id", context.userId)
      .eq("category", "referral")
      .order("created_at", { ascending: false });

    const totalEarnedKobo = (bonuses ?? []).reduce((s, r) => s + Number(r.amount_kobo), 0);

    return {
      code: profile?.referral_code ?? "",
      full_name: profile?.full_name ?? "",
      invites_count: invites?.length ?? 0,
      qualified_count: (invites ?? []).filter((i) => i.referral_bonus_paid_at).length,
      total_earned_kobo: totalEarnedKobo,
      recent_bonuses: (bonuses ?? []).slice(0, 10),
      invites: (invites ?? []).slice(0, 20),
    };
  });
