/**
 * Paystack server-only helpers.
 *
 * Single source of truth for verifying a Paystack charge and crediting the
 * KuExpress wallet. Both the browser callback route and the webhook funnel
 * through `settlePaystackReference`, which delegates the money movement to the
 * atomic, idempotent `paystack_credit_wallet` RPC — so a callback, a webhook
 * retry and a manual recovery can all run for the same reference and the
 * wallet is still credited exactly once.
 *
 * Never logs secret keys, card data or full customer payloads.
 */
const PAYSTACK_BASE = "https://api.paystack.co";

export type SettleResult = {
  /** Paystack's own charge status: success | failed | abandoned | reversed | pending … */
  status: string;
  /** True when this call (or an earlier one) resulted in a credited wallet. */
  credited: boolean;
  /** True when the wallet had already been credited before this call. */
  already: boolean;
  amount_kobo: number | null;
  reason: string | null;
  message: string;
};

function secretKey(): string {
  const secret = process.env["PAYSTACK_SECRET_KEY"];
  if (!secret) throw new Error("Payments are not configured yet. Please try again later.");
  return secret;
}

export type PaystackCharge = {
  status: string;
  amount: number;
  reference: string;
  currency: string | null;
  channel: string | null;
  id: number | null;
  gateway_response: string | null;
  /** Paying customer's email as recorded by Paystack. */
  customer_email: string | null;
  /** Metadata we attached at initialization (user_id, purpose). */
  metadata: Record<string, unknown>;
};

function toCharge(d: Record<string, unknown>, reference: string): PaystackCharge {
  const meta = d["metadata"];
  return {
    status: String(d["status"] ?? "unknown"),
    amount: Number(d["amount"] ?? 0),
    reference: String(d["reference"] ?? reference),
    currency: typeof d["currency"] === "string" ? d["currency"] : null,
    channel: typeof d["channel"] === "string" ? d["channel"] : null,
    id: typeof d["id"] === "number" ? d["id"] : null,
    gateway_response:
      typeof d["gateway_response"] === "string" ? d["gateway_response"].slice(0, 300) : null,
    metadata: meta && typeof meta === "object" ? (meta as Record<string, unknown>) : {},
    customer_email: (() => {
      const c = d["customer"];
      const e = c && typeof c === "object" ? (c as Record<string, unknown>)["email"] : null;
      return typeof e === "string" ? e.toLowerCase() : null;
    })(),
  };
}

/**
 * Resolve which KuExpress account a verified charge belongs to.
 * Prefers the user id we attached at initialization; when that id is not an
 * account in this database (e.g. the charge was started from another copy of
 * the site), falls back to the account registered with the paying email.
 */
export async function resolveChargeOwner(charge: PaystackCharge): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const metaUser = typeof charge.metadata["user_id"] === "string" ? (charge.metadata["user_id"] as string) : null;
  if (metaUser && /^[0-9a-f-]{36}$/i.test(metaUser)) {
    const { data } = await supabaseAdmin.auth.admin.getUserById(metaUser);
    if (data?.user) return data.user.id;
  }
  if (!charge.customer_email) return null;
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data?.users?.length) break;
    const hit = data.users.find((u) => (u.email ?? "").toLowerCase() === charge.customer_email);
    if (hit) return hit.id;
    if (data.users.length < 200) break;
  }
  return null;
}

/** GET /transaction/verify/{reference} — returns the charge, never the raw payload. */
export async function fetchPaystackCharge(reference: string): Promise<PaystackCharge> {
  const res = await fetch(
    `${PAYSTACK_BASE}/transaction/verify/${encodeURIComponent(reference)}`,
    { headers: { Authorization: `Bearer ${secretKey()}` } },
  );
  const json = (await res.json().catch(() => null)) as
    | { status?: boolean; message?: string; data?: Record<string, unknown> }
    | null;

  // NOTE: `json.status` only says the API call itself worked. The real charge
  // outcome is `json.data.status`.
  if (!res.ok || !json?.status || !json.data) {
    console.error("[paystack] verify api error", {
      reference,
      http: res.status,
      message: json?.message,
    });
    throw new Error(json?.message || "Could not reach Paystack to verify this payment");
  }

  return toCharge(json.data, reference);
}

/**
 * Recent wallet-funding charges Paystack itself knows about, newest first.
 * Used by reconciliation so a successful payment is still credited even when
 * our own pending record is missing (init crash, dropped write, DB restore).
 */
export async function listRecentPaystackCharges(perPage = 50): Promise<PaystackCharge[]> {
  const res = await fetch(`${PAYSTACK_BASE}/transaction?perPage=${perPage}`, {
    headers: { Authorization: `Bearer ${secretKey()}` },
  });
  const json = (await res.json().catch(() => null)) as
    | { status?: boolean; data?: Record<string, unknown>[] }
    | null;
  if (!res.ok || !json?.status || !Array.isArray(json.data)) return [];
  return json.data.map((d) => toCharge(d, String(d["reference"] ?? "")));
}

type CreditRpcResult = {
  ok: boolean;
  already?: boolean;
  reason?: string;
  amount_kobo?: number;
  user_id?: string;
  wallet_tx_id?: string | null;
};

/**
 * Verify a reference with Paystack and, when genuinely successful, credit the
 * wallet through the atomic RPC. Safe to call repeatedly.
 *
 * @param expectedUserId when provided (browser callback / recovery), the
 *        reference must already belong to that user — a user can never settle
 *        somebody else's reference.
 */
export async function settlePaystackReference(
  reference: string,
  source: "callback" | "webhook" | "recovery",
  expectedUserId?: string,
): Promise<SettleResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const loadIntent = async () =>
    supabaseAdmin
      .from("paystack_transactions")
      .select("id, user_id, amount_kobo, status, wallet_tx_id")
      .eq("reference", reference)
      .maybeSingle();

  let { data: intent, error: intentErr } = await loadIntent();

  if (intentErr) {
    console.error("[paystack] intent lookup failed", { reference, source, error: intentErr.message });
    throw new Error("Could not load this payment. Please contact support.");
  }

  // Self-heal: a genuinely paid wallet-funding charge must never be lost just
  // because our own pending record is missing (init write dropped, restore…).
  if (!intent) {
    const probe = await fetchPaystackCharge(reference);
    const purpose = probe.metadata["purpose"];
    const owner =
      probe.status === "success" && (purpose === undefined || purpose === "wallet_funding")
        ? await resolveChargeOwner(probe)
        : null;
    const eligible = owner !== null && (!expectedUserId || owner === expectedUserId);

    if (!eligible) {
      console.warn("[paystack] unknown reference", { reference, source, charge_status: probe.status });
      return {
        status: probe.status === "success" ? "unknown" : probe.status,
        credited: false,
        already: false,
        amount_kobo: null,
        reason: "unknown_reference",
        message: "We have no record of that payment reference.",
      };
    }

    const { data: wallet } = await supabaseAdmin.from("wallets").select("id").eq("user_id", owner).maybeSingle();
    if (!wallet) {
      console.error("[paystack] verified charge belongs to an unknown wallet", { reference, source });
      throw new Error("This payment cannot be matched to an active wallet. Please contact support.");
    }

    const { error: healErr } = await supabaseAdmin.from("paystack_transactions").insert({
      user_id: owner,
      reference,
      amount_kobo: probe.amount,
      status: "pending",
      metadata: { recovered: true, source, matched_by: probe.metadata["user_id"] === owner ? "user_id" : "email" },
    });
    if (healErr && healErr.code !== "23505") {
      console.error("[paystack] could not rebuild deposit record", { reference, source, error: healErr.message });
      throw new Error("Could not load this payment. Please contact support.");
    }
    ({ data: intent, error: intentErr } = await loadIntent());
    if (intentErr || !intent) throw new Error("Could not load this payment. Please contact support.");
    console.info("[paystack] rebuilt missing deposit record", { reference, source, user_id: owner });
  }

  if (expectedUserId && intent.user_id !== expectedUserId) {
    console.warn("[paystack] reference/user mismatch", { reference, source });
    throw new Error("This payment does not belong to your account.");
  }

  if (intent.status === "success") {
    console.info("[paystack] already credited", { reference, source, user_id: intent.user_id });
    return {
      status: "success",
      credited: true,
      already: true,
      amount_kobo: intent.amount_kobo,
      reason: null,
      message: "Payment already confirmed — your wallet was credited.",
    };
  }

  const charge = await fetchPaystackCharge(reference);
  console.info("[paystack] verified", {
    reference,
    source,
    user_id: intent.user_id,
    charge_status: charge.status,
    expected_amount_kobo: intent.amount_kobo,
    paid_amount_kobo: charge.amount,
    currency: charge.currency,
    channel: charge.channel,
  });

  if (charge.status !== "success") {
    const terminal = ["failed", "abandoned", "reversed"].includes(charge.status);
    if (terminal) {
      await supabaseAdmin
        .from("paystack_transactions")
        .update({
          status: charge.status,
          channel: charge.channel,
          paystack_id: charge.id,
          gateway_response: charge.gateway_response,
          currency: charge.currency,
          verified_at: new Date().toISOString(),
        })
        .eq("id", intent.id)
        .neq("status", "success");
    }
    return {
      status: charge.status,
      credited: false,
      already: false,
      amount_kobo: intent.amount_kobo,
      reason: terminal ? charge.status : "pending",
      message: terminal
        ? `Payment ${charge.status}. Your wallet was not charged.`
        : "Payment is still being confirmed by Paystack.",
    };
  }

  const { data: rpc, error: rpcErr } = await supabaseAdmin.rpc("paystack_credit_wallet", {
    _reference: reference,
    _paid_amount_kobo: charge.amount,
    _currency: charge.currency ?? "NGN",
    _channel: charge.channel ?? "unknown",
    _paystack_id: charge.id ?? 0,
    _gateway_response: charge.gateway_response ?? "",

    _source: source,
  });

  if (rpcErr) {
    console.error("[paystack] wallet credit RPC failed", {
      reference,
      source,
      user_id: intent.user_id,
      error: rpcErr.message,
    });
    throw new Error("We could not credit your wallet yet. Please retry in a moment.");
  }

  const result = (rpc ?? {}) as CreditRpcResult;
  if (!result.ok) {
    console.error("[paystack] credit rejected", { reference, source, reason: result.reason });
    const reason = result.reason ?? "rejected";
    return {
      status: "rejected",
      credited: false,
      already: false,
      amount_kobo: intent.amount_kobo,
      reason,
      message:
        reason === "amount_mismatch"
          ? "The amount paid does not match this deposit. Our team has been notified."
          : reason === "currency_mismatch"
            ? "Only Naira payments can fund your wallet. Our team has been notified."
            : "We could not confirm this payment. Please contact support.",
    };
  }

  console.info("[paystack] wallet credited", {
    reference,
    source,
    user_id: intent.user_id,
    amount_kobo: result.amount_kobo,
    already: Boolean(result.already),
    wallet_tx_id: result.wallet_tx_id ?? null,
  });

  return {
    status: "success",
    credited: true,
    already: Boolean(result.already),
    amount_kobo: result.amount_kobo ?? intent.amount_kobo,
    reason: null,
    message: result.already
      ? "Payment already confirmed — your wallet was credited."
      : "Wallet funded successfully.",
  };
}
