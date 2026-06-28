import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getRequestHost } from "@tanstack/react-start/server";
import { z } from "zod";

const PAYSTACK_BASE = "https://api.paystack.co";

function genRef() {
  return `kx_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

const initSchema = z.object({
  amount_naira: z.number().int().positive().max(2_000_000),
  callback_url: z.string().url().optional(),
});

export const initPaystackFunding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => initSchema.parse(d))
  .handler(async ({ data, context }) => {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) throw new Error("Paystack is not configured");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const reference = genRef();
    const amount_kobo = data.amount_naira * 100;

    // Get user email
    const { data: userRes } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    const email = userRes?.user?.email;
    if (!email) throw new Error("User email missing");

    let host: string;
    try { host = getRequestHost(); } catch { host = "localhost:8080"; }
    const proto = host.includes("localhost") ? "http" : "https";
    const callback = data.callback_url || `${proto}://${host}/wallet/paystack-callback`;

    const res = await fetch(`${PAYSTACK_BASE}/transaction/initialize`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        amount: amount_kobo,
        reference,
        callback_url: callback,
        metadata: { user_id: context.userId, purpose: "wallet_funding" },
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.status) throw new Error(json.message || "Paystack init failed");

    await supabaseAdmin.from("paystack_transactions").insert({
      user_id: context.userId,
      reference,
      amount_kobo,
      status: "pending",
      metadata: { access_code: json.data.access_code },
    });

    return { authorization_url: json.data.authorization_url as string, reference };
  });

const verifySchema = z.object({ reference: z.string().min(4).max(120) });

export const verifyPaystackFunding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => verifySchema.parse(d))
  .handler(async ({ data, context }) => {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) throw new Error("Paystack is not configured");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Load intent
    const { data: intent, error: intentErr } = await supabaseAdmin
      .from("paystack_transactions").select("*").eq("reference", data.reference).maybeSingle();
    if (intentErr) throw new Error(intentErr.message);
    if (!intent) throw new Error("Unknown reference");
    if (intent.user_id !== context.userId) throw new Error("Forbidden");
    if (intent.status === "success") {
      return { status: "success", already: true, amount_kobo: intent.amount_kobo };
    }

    const res = await fetch(`${PAYSTACK_BASE}/transaction/verify/${encodeURIComponent(data.reference)}`, {
      headers: { Authorization: `Bearer ${secret}` },
    });
    const json = await res.json();
    if (!res.ok || !json.status) throw new Error(json.message || "Verification failed");
    const tx = json.data;

    if (tx.status !== "success") {
      await supabaseAdmin.from("paystack_transactions")
        .update({ status: tx.status || "failed", channel: tx.channel, paystack_id: tx.id })
        .eq("reference", data.reference);
      return { status: tx.status, already: false };
    }

    if (Number(tx.amount) !== Number(intent.amount_kobo)) {
      const meta = (intent.metadata && typeof intent.metadata === "object" ? intent.metadata : {}) as Record<string, unknown>;
      await supabaseAdmin.from("paystack_transactions")
        .update({ status: "failed", metadata: { ...meta, reason: "amount_mismatch" } })
        .eq("reference", data.reference);
      throw new Error("Amount mismatch");
    }

    // Credit wallet atomically
    const { data: wtx, error: wErr } = await supabaseAdmin.rpc("wallet_transact", {
      _user_id: context.userId,
      _type: "credit",
      _category: "funding",
      _amount_kobo: intent.amount_kobo,
      _title: "Wallet funding (Paystack)",
      _description: `Paystack ref ${data.reference}`,
      _metadata: { provider: "paystack", reference: data.reference, channel: tx.channel },
    });
    if (wErr) throw new Error(wErr.message);

    await supabaseAdmin.from("paystack_transactions")
      .update({ status: "success", channel: tx.channel, paystack_id: tx.id, wallet_tx_id: (wtx as any)?.id })
      .eq("reference", data.reference);

    return { status: "success", already: false, amount_kobo: intent.amount_kobo };
  });
