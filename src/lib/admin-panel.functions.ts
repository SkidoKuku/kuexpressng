import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data: ok, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error) throw new Error(error.message);
  if (!ok) throw new Error("Forbidden: admin only");
}
async function getAdmin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

// ============ Dashboard ============
export const adminGetKpis = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    const { data, error } = await admin.rpc("admin_dashboard_kpis" as any);
    if (error) throw new Error(error.message);
    return data as Record<string, number>;
  });

export const adminGetDailySeries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ days: z.number().int().min(7).max(90).default(30) }).parse(d ?? { days: 30 }))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    const { data: rows, error } = await admin.rpc("admin_daily_series" as any, { _days: data.days });
    if (error) throw new Error(error.message);
    return (rows ?? []) as Array<{ date: string; orders: number; revenue_kobo: number; topups: number; signups: number; sellers: number }>;
  });

// ============ Users ============
const listSchema = z.object({
  search: z.string().max(120).optional().nullable(),
  limit: z.number().int().min(1).max(200).default(50),
});

export const adminListUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => listSchema.parse(d ?? {}))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    let q = admin.from("profiles")
      .select("id, full_name, phone, avatar_url, referral_code, created_at")
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (data.search) q = q.or(`full_name.ilike.%${data.search}%,phone.ilike.%${data.search}%,referral_code.ilike.%${data.search}%`);
    const { data: profiles, error } = await q;
    if (error) throw new Error(error.message);
    if (!profiles?.length) return [];

    const ids = profiles.map((p) => p.id);
    const [{ data: wallets }, { data: roles }, { data: orderCounts }, { data: authUsers }] = await Promise.all([
      admin.from("wallets").select("user_id, balance_kobo").in("user_id", ids),
      admin.from("user_roles").select("user_id, role").in("user_id", ids),
      admin.from("orders").select("user_id").in("user_id", ids),
      admin.auth.admin.listUsers({ perPage: 200 }),
    ]);
    const walletMap = new Map(wallets?.map((w: any) => [w.user_id, w.balance_kobo]) ?? []);
    const roleMap = new Map<string, string[]>();
    roles?.forEach((r: any) => {
      const arr = roleMap.get(r.user_id) ?? [];
      arr.push(r.role);
      roleMap.set(r.user_id, arr);
    });
    const orderMap = new Map<string, number>();
    orderCounts?.forEach((o: any) => orderMap.set(o.user_id, (orderMap.get(o.user_id) ?? 0) + 1));
    const emailMap = new Map(authUsers?.users?.map((u: any) => [u.id, u.email]) ?? []);

    return profiles.map((p: any) => ({
      ...p,
      email: emailMap.get(p.id) ?? null,
      balance_kobo: walletMap.get(p.id) ?? 0,
      roles: roleMap.get(p.id) ?? ["user"],
      order_count: orderMap.get(p.id) ?? 0,
    }));
  });

// ============ Sellers (vendors with owner_id) ============
export const adminListSellers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => listSchema.parse(d ?? {}))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    let q = admin.from("vendors")
      .select("id, name, slug, owner_id, is_active, is_verified, is_official, rating, created_at")
      .not("owner_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (data.search) q = q.or(`name.ilike.%${data.search}%,slug.ilike.%${data.search}%`);
    const { data: vendors, error } = await q;
    if (error) throw new Error(error.message);
    if (!vendors?.length) return [];

    const vids = vendors.map((v) => v.id);
    const oids = vendors.map((v) => v.owner_id).filter(Boolean) as string[];
    const [{ data: prods }, { data: items }, { data: profs }] = await Promise.all([
      admin.from("products").select("vendor_id").in("vendor_id", vids),
      admin.from("order_items").select("vendor_id, line_total_kobo").in("vendor_id", vids),
      admin.from("profiles").select("id, full_name").in("id", oids),
    ]);
    const pcount = new Map<string, number>();
    prods?.forEach((p: any) => pcount.set(p.vendor_id, (pcount.get(p.vendor_id) ?? 0) + 1));
    const sales = new Map<string, { count: number; total: number }>();
    items?.forEach((i: any) => {
      const s = sales.get(i.vendor_id) ?? { count: 0, total: 0 };
      s.count += 1; s.total += Number(i.line_total_kobo ?? 0);
      sales.set(i.vendor_id, s);
    });
    const profMap = new Map(profs?.map((p: any) => [p.id, p.full_name]) ?? []);
    return vendors.map((v: any) => ({
      ...v,
      owner_name: profMap.get(v.owner_id) ?? null,
      product_count: pcount.get(v.id) ?? 0,
      sales_count: sales.get(v.id)?.count ?? 0,
      sales_total_kobo: sales.get(v.id)?.total ?? 0,
    }));
  });

export const adminToggleVendor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    id: z.string().uuid(),
    field: z.enum(["is_active", "is_verified"]),
    value: z.boolean(),
  }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    const payload: any = { [data.field]: data.value };
    const { error } = await admin.from("vendors").update(payload).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ Orders ============
const orderFilterSchema = z.object({
  search: z.string().max(120).optional().nullable(),
  status: z.string().max(40).optional().nullable(),
  limit: z.number().int().min(1).max(200).default(50),
});

export const adminListOrders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => orderFilterSchema.parse(d ?? {}))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    let q = admin.from("orders")
      .select("id, order_code, user_id, total_kobo, status, payment_method, delivery_name, delivery_city, delivery_state, created_at")
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (data.status) q = q.eq("status", data.status);
    if (data.search) q = q.or(`order_code.ilike.%${data.search}%,delivery_name.ilike.%${data.search}%,delivery_phone.ilike.%${data.search}%`);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const adminGetOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    const [{ data: order }, { data: items }] = await Promise.all([
      admin.from("orders").select("*").eq("id", data.id).maybeSingle(),
      admin.from("order_items").select("*").eq("order_id", data.id),
    ]);
    return { order, items: items ?? [] };
  });

const ORDER_STATUSES = ["pending","paid","processing","shipped","delivered","completed","cancelled","refunded"] as const;
export const adminUpdateOrderStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), status: z.enum(ORDER_STATUSES) }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    const { error } = await admin.from("orders").update({ status: data.status }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ Transactions ============
const txFilterSchema = z.object({
  search: z.string().max(120).optional().nullable(),
  type: z.enum(["credit","debit"]).optional().nullable(),
  category: z.string().max(40).optional().nullable(),
  limit: z.number().int().min(1).max(300).default(100),
});

export const adminListTransactions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => txFilterSchema.parse(d ?? {}))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    let q = admin.from("wallet_transactions")
      .select("id, user_id, type, category, amount_kobo, balance_after_kobo, title, description, reference, status, created_at")
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (data.type) q = q.eq("type", data.type);
    if (data.category) q = q.eq("category", data.category as any);
    if (data.search) q = q.or(`title.ilike.%${data.search}%,description.ilike.%${data.search}%,reference.ilike.%${data.search}%`);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

// ============ Wallets (read-only) ============
export const adminListWallets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => listSchema.parse(d ?? {}))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    const { data: wallets, error } = await admin.from("wallets")
      .select("id, user_id, wallet_code, balance_kobo, updated_at")
      .order("balance_kobo", { ascending: false })
      .limit(data.limit);
    if (error) throw new Error(error.message);
    if (!wallets?.length) return [];
    const ids = wallets.map((w) => w.user_id);
    const { data: profs } = await admin.from("profiles").select("id, full_name, phone").in("id", ids);
    const pm = new Map(profs?.map((p: any) => [p.id, p]) ?? []);
    const filtered = data.search
      ? wallets.filter((w) => {
          const p: any = pm.get(w.user_id);
          const hay = `${p?.full_name ?? ""} ${p?.phone ?? ""} ${w.wallet_code}`.toLowerCase();
          return hay.includes(data.search!.toLowerCase());
        })
      : wallets;
    return filtered.map((w: any) => ({ ...w, profile: pm.get(w.user_id) ?? null }));
  });

export const adminGetWalletLedger = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ user_id: z.string().uuid(), limit: z.number().int().min(1).max(200).default(50) }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    const { data: rows, error } = await admin.from("wallet_transactions")
      .select("id, type, category, amount_kobo, balance_after_kobo, title, created_at")
      .eq("user_id", data.user_id)
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });
