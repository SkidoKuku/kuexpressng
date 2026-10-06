import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getRequestHeader, getRequestHost } from "@tanstack/react-start/server";
import { z } from "zod";

const PAYSTACK_BASE = "https://api.paystack.co";

function genRef() {
  return `kx_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

const CALLBACK_PATH = "/wallet/paystack-callback";

/**
 * Paystack must send the customer back to the exact site they paid from.
 * Order: browser-supplied origin (validated) -> SITE_URL -> forwarded/Origin
 * headers -> request host. Never guesses "localhost" for a real site.
 */
function resolveCallbackUrl(fromClient?: string): string {
  const isLocal = (h: string) => /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(h);
  if (fromClient) {
    try {
      const u = new URL(fromClient);
      if (u.pathname === CALLBACK_PATH && (u.protocol === "https:" || isLocal(u.host))) return `${u.origin}${CALLBACK_PATH}`;
    } catch { /* fall through */ }
  }
  const site = process.env.SITE_URL;
  if (site) return `${site.replace(/\/+$/, "")}${CALLBACK_PATH}`;
  const safe = (fn: () => string | undefined) => { try { return fn() ?? undefined; } catch { return undefined; } };
  const origin = safe(() => getRequestHeader("origin"));
  if (origin && !isLocal(new URL(origin).host)) return `${origin}${CALLBACK_PATH}`;
  const host = safe(() => getRequestHeader("x-forwarded-host")) || safe(() => getRequestHost());
  if (host && !isLocal(host)) return `https://${host}${CALLBACK_PATH}`;
  return `${origin || "http://localhost:8080"}${CALLBACK_PATH}`;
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

    const callback = resolveCallbackUrl(data.callback_url);

    // Record the intent BEFORE the charge exists. If this write fails we must
    // not send the user to Paystack, otherwise a real payment would arrive with
    // no deposit record to credit against.
    const { error: intentErr } = await supabaseAdmin.from("paystack_transactions").insert({
      user_id: context.userId,
      reference,
      amount_kobo,
      status: "pending",
      metadata: { purpose: "wallet_funding" },
    });
    if (intentErr) {
      console.error("[paystack] could not record deposit intent", { reference, error: intentErr.message });
      throw new Error("Could not start this deposit. Please try again.");
    }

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
    if (!res.ok || !json.status) {
      await supabaseAdmin
        .from("paystack_transactions")
        .update({ status: "failed", gateway_response: String(json?.message ?? "init failed").slice(0, 300) })
        .eq("reference", reference);
      throw new Error(json.message || "Paystack init failed");
    }

    await supabaseAdmin
      .from("paystack_transactions")
      .update({ metadata: { purpose: "wallet_funding", access_code: json.data.access_code } })
      .eq("reference", reference);

    return { authorization_url: json.data.authorization_url as string, reference };
  });

const verifySchema = z.object({ reference: z.string().min(4).max(120) });

/**
 * Verify + credit a funding reference. Idempotent: safe to call repeatedly
 * (callback retries, manual "I paid but no balance" recovery).
 */
export const verifyPaystackFunding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => verifySchema.parse(d))
  .handler(async ({ data, context }) => {
    const { settlePaystackReference } = await import("@/lib/paystack.server");
    const r = await settlePaystackReference(data.reference, "callback", context.userId);
    return {
      status: r.status,
      credited: r.credited,
      already: r.already,
      amount_kobo: r.amount_kobo,
      message: r.message,
    };
  });

/**
 * Reconciliation: re-check every non-final funding attempt for the caller and
 * credit any that Paystack confirms as paid.
 */
export const recoverPaystackFunding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { settlePaystackReference, listRecentPaystackCharges } = await import("@/lib/paystack.server");

    const { data: rows, error } = await supabaseAdmin
      .from("paystack_transactions")
      .select("reference")
      .eq("user_id", context.userId)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(10);
    if (error) throw new Error("Could not load your pending payments.");

    const references = new Set<string>((rows ?? []).map((r) => r.reference));

    // Also sweep Paystack's own recent history for this user's paid deposits,
    // covering charges we never managed to record locally.
    try {
      const { data: me } = await supabaseAdmin.auth.admin.getUserById(context.userId);
      const myEmail = (me?.user?.email ?? "").toLowerCase();
      for (const charge of await listRecentPaystackCharges(100)) {
        if (charge.status !== "success" || !charge.reference) continue;
        const purpose = charge.metadata["purpose"];
        if (purpose !== undefined && purpose !== "wallet_funding") continue;
        const mine =
          charge.metadata["user_id"] === context.userId ||
          (myEmail !== "" && charge.customer_email === myEmail);
        if (!mine) continue;
        references.add(charge.reference);
      }
    } catch (e) {
      console.error("[paystack] history sweep failed", { error: (e as Error).message });
    }

    let credited = 0;
    for (const reference of references) {
      try {
        const r = await settlePaystackReference(reference, "recovery", context.userId);
        if (r.credited && !r.already) credited += 1;
      } catch (e) {
        console.error("[paystack] recovery failed", { reference, error: (e as Error).message });
      }
    }
    return { checked: references.size, credited };
  });

