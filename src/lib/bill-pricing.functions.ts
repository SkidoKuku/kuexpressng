import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const serviceSchema = z.enum(["airtime", "data", "electricity"]);
const networkSchema = z.enum(["mtn", "airtel", "glo", "9mobile"]);
const couponScopeSchema = z.enum(["airtime", "data", "electricity", "tv", "internet", "betting", "marketplace"]);

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden");
}

export const listBillPricing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => z.object({ service: serviceSchema, network: z.string().min(1) }).parse(value))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("bill_pricing")
      .select("id,service,network,plan_code,label,size_label,validity_label,preset_amount_kobo,sell_price_kobo,discount_percent,min_amount_kobo,max_amount_kobo,sort_order")
      .eq("service", data.service)
      .eq("network", data.network)
      .eq("is_active", true)
      .order("sort_order")
      .order("sell_price_kobo");
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const previewBillCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => z.object({
    code: z.string().trim().min(2).max(40),
    service: couponScopeSchema,
    network: z.string().max(40),
    amount_kobo: z.number().int().positive(),
  }).parse(value))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: result, error } = await supabaseAdmin.rpc("preview_bill_coupon", {
      _code: data.code,
      _user_id: context.userId,
      _service: data.service,
      _network: data.network,
      _amount_kobo: data.amount_kobo,
    });
    if (error) throw new Error(error.message);
    return result as { ok: boolean; message: string; discount_kobo?: number; payable_kobo?: number; code?: string };
  });

const pricingRow = z.object({
  id: z.string().uuid().optional(),
  service: serviceSchema,
  network: z.string().min(1).max(40),
  plan_code: z.string().max(100).nullable().optional(),
  label: z.string().min(1).max(160),
  size_label: z.string().max(60).nullable().optional(),
  validity_label: z.string().max(60).nullable().optional(),
  preset_amount_kobo: z.number().int().positive().nullable().optional(),
  cost_price_kobo: z.number().int().positive().nullable().optional(),
  sell_price_kobo: z.number().int().positive().nullable().optional(),
  discount_percent: z.number().min(0).max(100),
  min_amount_kobo: z.number().int().positive().nullable().optional(),
  max_amount_kobo: z.number().int().positive().nullable().optional(),
  is_active: z.boolean(),
  sort_order: z.number().int(),
});

export const adminListBillPricing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => z.object({ service: serviceSchema.optional(), network: z.string().optional() }).parse(value ?? {}))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let query = supabaseAdmin.from("bill_pricing").select("*").order("service").order("network").order("sort_order");
    if (data.service) query = query.eq("service", data.service);
    if (data.network) query = query.eq("network", data.network);
    const { data: rows, error } = await query;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const adminSaveBillPricing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => pricingRow.parse(value))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const payload = { ...data, provider: "clubkonnect" };
    const query = data.id
      ? supabaseAdmin.from("bill_pricing").update(payload).eq("id", data.id)
      : supabaseAdmin.from("bill_pricing").insert(payload);
    const { data: row, error } = await query.select("*").single();
    if (error) throw new Error(error.message);
    return row;
  });

export const adminSyncDataPricing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => z.object({ network: networkSchema }).parse(value))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { getProvider } = await import("@/lib/vtu-provider.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const plans = await getProvider("data").listDataPlans(data.network);
    const { data: existing, error: exErr } = await supabaseAdmin
      .from("bill_pricing").select("plan_code").eq("service", "data").eq("network", data.network);
    if (exErr) throw new Error(exErr.message);
    const known = new Set((existing ?? []).map((r) => r.plan_code));
    const rows = plans
      .filter((p) => p.code && !known.has(p.code))
      .map((plan, index) => {
        const amount = plan.amount_naira ? Math.round(plan.amount_naira * 100) : null;
        return {
          service: "data", network: data.network, provider: "clubkonnect",
          plan_code: plan.code, label: plan.label,
          cost_price_kobo: amount, sell_price_kobo: amount,
          sort_order: known.size + index, is_active: amount != null,
        };
      });
    if (rows.length) {
      const { error } = await supabaseAdmin.from("bill_pricing").insert(rows);
      if (error) throw new Error(error.message);
    }
    return { synced: rows.length, total: plans.length };
  });

const couponRow = z.object({
  id: z.string().uuid().optional(), code: z.string().min(2).max(40), description: z.string().max(200).nullable().optional(),
  discount_type: z.enum(["percent", "fixed"]), discount_value: z.number().positive(),
  service_scope: couponScopeSchema.nullable().optional(), network_scope: z.string().max(40).nullable().optional(),
  min_spend_kobo: z.number().int().min(0), max_discount_kobo: z.number().int().positive().nullable().optional(),
  usage_limit: z.number().int().positive().nullable().optional(), per_user_limit: z.number().int().positive(),
  starts_at: z.string(), expires_at: z.string().nullable().optional(), is_active: z.boolean(),
  announce: z.boolean().default(false), notify_users: z.boolean().default(false),
  banner_title: z.string().max(120).nullable().optional(), banner_message: z.string().max(400).nullable().optional(),
  banner_image_url: z.string().url().max(1000).nullable().optional().or(z.literal("")),
});

export const adminListCoupons = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("bill_coupons").select("*").order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const adminSaveCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator((value: unknown) => couponRow.parse(value))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const payload = { ...data, code: data.code.trim().toUpperCase(), banner_image_url: data.banner_image_url || null };
    const query = data.id ? supabaseAdmin.from("bill_coupons").update(payload).eq("id", data.id) : supabaseAdmin.from("bill_coupons").insert(payload);
    const { data: row, error } = await query.select("*").single();
    if (error) throw new Error(error.message.includes("bill_coupons_code_key") ? "That coupon code already exists" : error.message);

    // Broadcast an in-app notification once per coupon (kept in sync with edits).
    if (row.notify_users && row.is_active) {
      const off = row.discount_type === "percent" ? `${Number(row.discount_value)}% off` : `₦${Number(row.discount_value) / 100} off`;
      const note = {
        kind: "coupon", coupon_id: row.id, user_id: null,
        title: row.banner_title || `New coupon: ${row.code}`,
        body: row.banner_message || `Use code ${row.code} for ${off}.`,
        link: row.service_scope === "marketplace" ? "/marketplace" : row.service_scope ? `/bills?service=${row.service_scope}` : "/bills",
      };
      const { data: existing } = await supabaseAdmin.from("notifications").select("id").eq("coupon_id", row.id).is("user_id", null).maybeSingle();
      const res = existing
        ? await supabaseAdmin.from("notifications").update(note).eq("id", existing.id)
        : await supabaseAdmin.from("notifications").insert(note);
      if (res.error) console.error("[coupons] notification failed", res.error.message);
    } else {
      await supabaseAdmin.from("notifications").delete().eq("coupon_id", row.id).is("user_id", null);
    }
    return row;
  });

export const adminDeleteCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator((value: unknown) => z.object({ id: z.string().uuid() }).parse(value))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count } = await supabaseAdmin.from("bill_coupon_redemptions").select("id", { count: "exact", head: true }).eq("coupon_id", data.id);
    // Used coupons are deactivated (history kept); unused ones are removed.
    const { error } = count
      ? await supabaseAdmin.from("bill_coupons").update({ is_active: false, announce: false }).eq("id", data.id)
      : await supabaseAdmin.from("bill_coupons").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { deleted: !count };
  });

export const adminCouponUsage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("bill_coupon_redemptions").select("coupon_id,discount_kobo").eq("status", "applied");
    if (error) throw new Error(error.message);
    const usage: Record<string, { uses: number; discount_kobo: number }> = {};
    for (const r of data ?? []) {
      const u = (usage[r.coupon_id] ??= { uses: 0, discount_kobo: 0 });
      u.uses += 1; u.discount_kobo += Number(r.discount_kobo);
    }
    return usage;
  });

/* ---------- Draft pricing: markups, customer price overrides, publish ---------- */

export const adminApplyMarkup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => z.object({
    service: serviceSchema, network: z.string().min(1).max(40),
    markup_type: z.enum(["percent", "fixed"]), markup_value: z.number().min(0).max(100000),
    ids: z.array(z.string().uuid()).max(500).optional(),
  }).parse(value))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: n, error } = await supabaseAdmin.rpc("apply_bill_markup", {
      _service: data.service, _network: data.network, _markup_type: data.markup_type,
      _markup_value: data.markup_value, _ids: data.ids && data.ids.length ? data.ids : undefined,
    });
    if (error) throw new Error(error.message);
    return { updated: n as number };
  });

export const adminSetDraftPrice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => z.object({
    id: z.string().uuid(), draft_sell_price_kobo: z.number().int().positive().nullable(),
  }).parse(value))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("bill_pricing").update({ draft_sell_price_kobo: data.draft_sell_price_kobo }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminPublishPricing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => z.object({ service: serviceSchema, network: z.string().min(1).max(40) }).parse(value))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: n, error } = await supabaseAdmin.rpc("publish_bill_pricing", { _service: data.service, _network: data.network });
    if (error) throw new Error(error.message);
    return { published: n as number };
  });

export const adminDiscardDrafts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => z.object({ service: serviceSchema, network: z.string().min(1).max(40) }).parse(value))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("bill_pricing").update({ draft_sell_price_kobo: null })
      .eq("service", data.service).eq("network", data.network).not("draft_sell_price_kobo", "is", null);
    if (error) throw new Error(error.message);
    return { ok: true };
  });