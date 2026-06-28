import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const getWalletSummary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data: wallet }, { data: txs }, { data: profile }] = await Promise.all([
      supabase.from("wallets").select("balance_kobo, wallet_code").eq("user_id", userId).maybeSingle(),
      supabase.from("wallet_transactions").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(20),
      supabase.from("profiles").select("full_name, phone, referral_code").eq("id", userId).maybeSingle(),
    ]);
    return {
      balance_kobo: wallet?.balance_kobo ?? 0,
      wallet_code: wallet?.wallet_code ?? "",
      transactions: txs ?? [],
      profile: profile ?? null,
    };
  });

const fundSchema = z.object({ amount_naira: z.number().int().positive().max(1_000_000) });

// MOCK funding — Paystack integration comes in phase 3.
export const fundWalletMock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => fundSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: tx, error } = await supabaseAdmin.rpc("wallet_transact", {
      _user_id: context.userId,
      _type: "credit",
      _category: "funding",
      _amount_kobo: data.amount_naira * 100,
      _title: "Wallet funding (test)",
      _description: "Manual top-up — Paystack coming soon",
      _metadata: { source: "mock" },
    });
    if (error) throw new Error(error.message);
    return tx;
  });

const paySchema = z.object({
  category: z.enum(["airtime", "data", "electricity", "tv", "internet", "betting"]),
  provider: z.string().min(1).max(50),
  recipient: z.string().min(3).max(60),
  amount_naira: z.number().int().positive().max(500_000),
});

export const payBill = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => paySchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: tx, error } = await supabaseAdmin.rpc("wallet_transact", {
      _user_id: context.userId,
      _type: "debit",
      _category: data.category,
      _amount_kobo: data.amount_naira * 100,
      _title: `${data.provider} ${data.category}`,
      _description: `To ${data.recipient}`,
      _metadata: { provider: data.provider, recipient: data.recipient },
    });
    if (error) throw new Error(error.message);
    return tx;
  });
