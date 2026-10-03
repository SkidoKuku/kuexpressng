import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const networkEnum = z.enum(["mtn", "glo", "airtel", "9mobile"]);
const discoEnum = z.enum([
  "eko",
  "ikeja",
  "abuja",
  "kano",
  "portharcourt",
  "jos",
  "ibadan",
  "kaduna",
  "enugu",
  "benin",
  "yola",
]);

const purchaseSchema = z.discriminatedUnion("service", [
  z.object({
    service: z.literal("airtime"),
    network: networkEnum,
    recipient: z.string().min(10).max(20),
    amount_naira: z.number().int().min(50).max(50_000),
    pricing_id: z.string().uuid(),
    coupon_code: z.string().max(40).optional(),
  }),
  z.object({
    service: z.literal("data"),
    network: networkEnum,
    recipient: z.string().min(10).max(20),
    plan_code: z.string().min(1).max(60),
    amount_naira: z.number().int().min(50).max(200_000),
    pricing_id: z.string().uuid(),
    coupon_code: z.string().max(40).optional(),
  }),
  z.object({
    service: z.literal("electricity"),
    disco: discoEnum,
    meter_type: z.enum(["prepaid", "postpaid"]),
    recipient: z.string().min(6).max(30),
    amount_naira: z.number().int().min(500).max(500_000),
    coupon_code: z.string().max(40).optional(),
  }),
]);

export const purchaseVtu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => purchaseSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { runVtuPurchase } = await import("@/lib/vtu.server");
    return runVtuPurchase(data, context.userId);
  });

const plansSchema = z.object({ network: networkEnum });

export const listVtuDataPlans = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => plansSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("bill_pricing")
      .select("id,plan_code,label,sell_price_kobo,size_label,validity_label,metadata")
      .eq("service", "data").eq("network", data.network).eq("is_active", true)
      .order("sort_order");
    if (error) return { plans: [], error: error.message };
    return {
      plans: (rows ?? []).map((row) => ({
        id: row.id,
        code: row.plan_code ?? "",
        label: row.label,
        amount_naira: row.sell_price_kobo ? row.sell_price_kobo / 100 : null,
        size_label: row.size_label,
        validity_label: row.validity_label,
        plan_type: (row.metadata as Record<string, unknown> | null)?.["plan_type"] as string | undefined,
      })),
      error: null as string | null,
    };
  });

const meterSchema = z.object({ disco: discoEnum, meter_no: z.string().min(6).max(30) });

export const verifyVtuMeter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => meterSchema.parse(d))
  .handler(async ({ data }) => {
    const { getProvider } = await import("@/lib/vtu-provider.server");
    try {
      const res = await getProvider().verifyMeter(data.disco, data.meter_no.trim());
      return { customer_name: res.customerName, error: null as string | null };
    } catch (err) {
      console.error("[vtu] verifyMeter failed", err);
      return {
        customer_name: null,
        error: err instanceof Error ? err.message : "Meter verification failed",
      };
    }
  });

const historySchema = z.object({
  service: z.enum(["airtime", "data", "electricity"]).nullable().optional(),
  limit: z.number().int().min(1).max(200).optional(),
});

export const listMyVtuTransactions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => historySchema.parse(d ?? {}))
  .handler(async ({ data, context }) => {
    let query = context.supabase
      .from("vtu_transactions")
      .select(
        "id, provider, service, network, amount_kobo, charged_amount_kobo, discount_kobo, recipient, reference, provider_reference, status, error_message, created_at",
      )
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(data.limit ?? 50);
    if (data.service) query = query.eq("service", data.service);
    const { data: rows, error } = await query;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

const adminListSchema = z.object({
  search: z.string().max(120).nullable().optional(),
  service: z.enum(["airtime", "data", "electricity"]).nullable().optional(),
  status: z.enum(["pending", "processing", "success", "failed", "refunded"]).nullable().optional(),
  limit: z.number().int().min(1).max(500).optional(),
});

export const adminListVtuTransactions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => adminListSchema.parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const { data: isAdmin, error: roleErr } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleErr) throw new Error(roleErr.message);
    if (!isAdmin) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let query = supabaseAdmin
      .from("vtu_transactions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(data.limit ?? 200);
    if (data.service) query = query.eq("service", data.service);
    if (data.status) query = query.eq("status", data.status);
    const term = data.search?.trim();
    if (term) {
      query = query.or(
        `reference.ilike.%${term}%,provider_reference.ilike.%${term}%,recipient.ilike.%${term}%`,
      );
    }
    const { data: rows, error } = await query;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const getVtuStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { getProvider } = await import("@/lib/vtu-provider.server");
    const provider = getProvider();
    return { provider: provider.id, configured: provider.isConfigured() };
  });

const querySchema = z.object({ reference: z.string().min(6).max(80) });

/**
 * One-shot reconciliation of a pending/processing purchase against the provider.
 * Never polls in a loop — the caller decides when to re-check.
 */
export const queryVtuTransaction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => querySchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("vtu_transactions")
      .select("id, status, reference")
      .eq("user_id", context.userId)
      .eq("reference", data.reference)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Transaction not found");
    if (row.status === "success" || row.status === "failed" || row.status === "refunded") {
      return { status: row.status, provider_reference: null, message: null as string | null };
    }

    const { syncVtuTransactionStatus } = await import("@/lib/vtu.server");
    return syncVtuTransactionStatus(row.id, data.reference, context.userId);
  });

