/**
 * VTU purchase orchestration (server-only).
 * Reuses the existing wallet RPCs — no separate wallet implementation.
 */
import type { Json, TablesUpdate } from "@/integrations/supabase/types";
import type { MeterType, VtuDisco, VtuNetwork } from "@/lib/vtu.shared";
import { normalizePhone, isValidPhone } from "@/lib/vtu.shared";
import { getProvider, type PurchaseInput } from "@/lib/vtu-provider.server";

export type PurchaseRequest =
  | { service: "airtime"; network: VtuNetwork; recipient: string; amount_naira: number }
  | {
      service: "data";
      network: VtuNetwork;
      recipient: string;
      plan_code: string;
      amount_naira: number;
    }
  | {
      service: "electricity";
      disco: VtuDisco;
      meter_type: MeterType;
      recipient: string;
      amount_naira: number;
    };

export type PurchaseOutcome = {
  status: "success" | "processing" | "failed";
  reference: string;
  provider_reference: string | null;
  amount_kobo: number;
  refunded: boolean;
  message: string;
};

function genReference() {
  return `kxvtu${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`.toUpperCase();
}

const CATEGORY = {
  airtime: "airtime",
  data: "data",
  electricity: "electricity",
} as const;

export async function runVtuPurchase(
  req: PurchaseRequest,
  userId: string,
): Promise<PurchaseOutcome> {
  const provider = getProvider(req.service);
  if (!provider.isConfigured()) {
    throw new Error("VTU service is not configured yet. Please try again later.");
  }

  const recipient =
    req.service === "electricity"
      ? req.recipient.replace(/\s+/g, "")
      : normalizePhone(req.recipient);
  if (req.service !== "electricity" && !isValidPhone(recipient)) {
    throw new Error("Enter a valid Nigerian phone number");
  }
  if (req.service === "electricity" && recipient.length < 6) {
    throw new Error("Enter a valid meter number");
  }

  const amount_kobo = req.amount_naira * 100;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  // Duplicate request protection: identical in-flight/completed purchase in the last 90 seconds.
  const since = new Date(Date.now() - 90_000).toISOString();
  const { data: dupes } = await supabaseAdmin
    .from("vtu_transactions")
    .select("id, status, reference")
    .eq("user_id", userId)
    .eq("service", req.service)
    .eq("recipient", recipient)
    .eq("amount_kobo", amount_kobo)
    .in("status", ["pending", "processing", "success"])
    .gte("created_at", since)
    .limit(1);
  if (dupes && dupes.length > 0) {
    throw new Error("Looks like a duplicate — please wait a moment before retrying.");
  }

  const reference = genReference();
  const network = req.service === "electricity" ? null : req.network;
  const requestPayload = {
    service: req.service,
    recipient,
    amount_naira: req.amount_naira,
    ...(req.service === "electricity"
      ? { disco: req.disco, meter_type: req.meter_type }
      : { network: req.network }),
    ...(req.service === "data" ? { plan_code: req.plan_code } : {}),
  };

  // 1. Debit the wallet through the existing ledger RPC (throws on insufficient balance).
  const { data: debitTx, error: debitErr } = await supabaseAdmin.rpc("wallet_transact", {
    _user_id: userId,
    _type: "debit",
    _category: CATEGORY[req.service],
    _amount_kobo: amount_kobo,
    _title:
      req.service === "electricity"
        ? `Electricity — ${req.disco.toUpperCase()}`
        : `${req.network.toUpperCase()} ${req.service}`,
    _description: `To ${recipient}`,
    _metadata: { provider: provider.id, reference, ...requestPayload } as unknown as Json,
  });
  if (debitErr) {
    const msg = debitErr.message.includes("insufficient")
      ? "Insufficient wallet balance"
      : debitErr.message;
    throw new Error(msg);
  }
  const walletTxId = (debitTx as { id?: string } | null)?.id ?? null;

  // 2. Record the attempt.
  const { data: txRow, error: insertErr } = await supabaseAdmin
    .from("vtu_transactions")
    .insert({
      user_id: userId,
      provider: provider.id,
      service: req.service,
      network,
      amount_kobo,
      recipient,
      reference,
      status: "pending",
      request_payload: requestPayload as unknown as Json,
      wallet_tx_id: walletTxId,
    })
    .select("id")
    .single();
  if (insertErr) console.error("[vtu] failed to record transaction", insertErr);

  const txId = txRow?.id ?? null;

  const providerInput = {
    ...(req.service === "electricity"
      ? { service: "electricity" as const, disco: req.disco, meterType: req.meter_type }
      : req.service === "data"
        ? { service: "data" as const, network: req.network, planCode: req.plan_code }
        : { service: "airtime" as const, network: req.network }),
    recipient,
    amountNaira: req.amount_naira,
    reference,
  } as PurchaseInput;

  // 3. Call the provider; refund automatically on any failure.
  try {
    const result = await provider.purchase(providerInput);

    if (result.status === "failed") {
      const refund = await refundWallet(userId, amount_kobo, reference, req.service);
      await updateTx(txId, {
        status: "refunded",
        provider_reference: result.providerReference,
        response_payload: safeJson(result.raw),
        error_message: result.errorMessage,
        refund_tx_id: refund,
      });
      return {
        status: "failed",
        reference,
        provider_reference: result.providerReference,
        amount_kobo,
        refunded: true,
        message: result.errorMessage ?? "Purchase failed — your wallet was refunded.",
      };
    }

    await updateTx(txId, {
      status: result.status === "success" ? "success" : "processing",
      provider_reference: result.providerReference,
      response_payload: safeJson(result.raw),
      error_message: null,
    });
    return {
      status: result.status,
      reference,
      provider_reference: result.providerReference,
      amount_kobo,
      refunded: false,
      message:
        result.status === "success"
          ? "Purchase successful"
          : "Purchase accepted and is being processed by the provider.",
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Provider request failed";
    console.error("[vtu] provider error", { reference, service: req.service, message });
    const refund = await refundWallet(userId, amount_kobo, reference, req.service);
    await updateTx(txId, {
      status: "refunded",
      response_payload: {},
      error_message: message,
      refund_tx_id: refund,
    });
    return {
      status: "failed",
      reference,
      provider_reference: null,
      amount_kobo,
      refunded: true,
      message: `${message} Your wallet has been refunded.`,
    };
  }
}

function safeJson(raw: unknown): Json {
  if (raw !== null && typeof raw === "object" && !Array.isArray(raw)) return raw as Json;
  return { raw: typeof raw === "string" ? raw.slice(0, 2000) : String(raw) };
}

async function updateTx(id: string | null, patch: TablesUpdate<"vtu_transactions">) {
  if (!id) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("vtu_transactions").update(patch).eq("id", id);
  if (error) console.error("[vtu] failed to update transaction", error);
}

async function refundWallet(
  userId: string,
  amount_kobo: number,
  reference: string,
  service: string,
): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("wallet_transact", {
    _user_id: userId,
    _type: "credit",
    _category: "refund",
    _amount_kobo: amount_kobo,
    _title: `Refund — ${service}`,
    _description: `Failed VTU purchase ${reference}`,
    _metadata: { reference, reason: "vtu_failed" } as unknown as Json,
  });
  if (error) {
    console.error("[vtu] REFUND FAILED — manual action required", {
      reference,
      error: error.message,
    });
    return null;
  }
  return (data as { id?: string } | null)?.id ?? null;
}

/**
 * One-shot status reconciliation for a pending/processing purchase.
 * Refunds the wallet if the provider reports a terminal failure.
 */
export async function syncVtuTransactionStatus(
  txId: string,
  reference: string,
  userId: string,
): Promise<{ status: string; provider_reference: string | null; message: string | null }> {
  const provider = getProvider();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row } = await supabaseAdmin
    .from("vtu_transactions")
    .select("amount_kobo, service, status, refund_tx_id")
    .eq("id", txId)
    .single();

  let result;
  try {
    result = await provider.queryByReference(reference);
  } catch (err) {
    return {
      status: row?.status ?? "processing",
      provider_reference: null,
      message: err instanceof Error ? err.message : "Could not reach the provider",
    };
  }

  if (result.status === "failed") {
    const refund =
      row && !row.refund_tx_id
        ? await refundWallet(userId, row.amount_kobo, reference, row.service)
        : (row?.refund_tx_id ?? null);
    await updateTx(txId, {
      status: "refunded",
      provider_reference: result.providerReference,
      response_payload: safeJson(result.raw),
      error_message: result.errorMessage,
      refund_tx_id: refund,
    });
    return {
      status: "refunded",
      provider_reference: result.providerReference,
      message: result.errorMessage ?? "Purchase failed — your wallet was refunded.",
    };
  }

  const status = result.status === "success" ? "success" : "processing";
  await updateTx(txId, {
    status,
    provider_reference: result.providerReference,
    response_payload: safeJson(result.raw),
  });
  return {
    status,
    provider_reference: result.providerReference,
    message: status === "success" ? "Purchase successful" : "Still processing with the provider.",
  };
}
