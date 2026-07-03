import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

function slugify(s: string) {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || `item-${Date.now()}`;
}

export const getMyVendor = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("vendors")
      .select("id,name,slug,emoji,rating,is_active,is_official,is_verified,created_at")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  });

const createVendorSchema = z.object({
  name: z.string().min(2).max(60),
  emoji: z.string().min(1).max(8).default("🏪"),
});

export const createVendor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => createVendorSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: existing } = await context.supabase.from("vendors").select("id").eq("owner_id", context.userId).maybeSingle();
    if (existing) throw new Error("You already have a store");

    const base = slugify(data.name);
    let slug = base;
    for (let i = 0; i < 5; i++) {
      const { data: clash } = await context.supabase.from("vendors").select("id").eq("slug", slug).maybeSingle();
      if (!clash) break;
      slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const { data: vendor, error } = await context.supabase
      .from("vendors")
      .insert({ owner_id: context.userId, name: data.name, slug, emoji: data.emoji })
      .select("*").single();
    if (error) throw new Error(error.message);
    return vendor;
  });

export const listMyProducts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: vendor } = await context.supabase.from("vendors").select("id").eq("owner_id", context.userId).maybeSingle();
    if (!vendor) return [];
    const { data, error } = await context.supabase
      .from("products")
      .select("id,name,slug,description,price_kobo,old_price_kobo,emoji,image_url,images,colors,sizes,product_type,stock,sold,is_active,category_slug,created_at")
      .eq("vendor_id", vendor.id)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

const upsertProductSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(2).max(120),
  description: z.string().max(2000).optional().nullable(),
  category_slug: z.string().min(1).max(60),
  price_naira: z.number().int().positive().max(50_000_000),
  old_price_naira: z.number().int().positive().max(50_000_000).optional().nullable(),
  stock: z.number().int().min(0).max(100_000).default(10),
  emoji: z.string().min(1).max(8).default("📦"),
  image_url: z.string().url().optional().nullable(),
  images: z.array(z.string().url()).max(8).default([]),
  colors: z.array(z.string().min(1).max(30)).max(20).default([]),
  sizes: z.array(z.string().min(1).max(20)).max(20).default([]),
  product_type: z.string().max(60).optional().nullable(),
  is_active: z.boolean().default(true),
});

export const upsertProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => upsertProductSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: vendor } = await context.supabase.from("vendors").select("id").eq("owner_id", context.userId).maybeSingle();
    if (!vendor) throw new Error("Create your store first");

    const payload = {
      vendor_id: vendor.id,
      category_slug: data.category_slug,
      name: data.name,
      description: data.description ?? null,
      price_kobo: data.price_naira * 100,
      old_price_kobo: data.old_price_naira ? data.old_price_naira * 100 : null,
      stock: data.stock,
      emoji: data.emoji,
      image_url: data.image_url ?? (data.images[0] ?? null),
      images: data.images,
      colors: data.colors,
      sizes: data.sizes,
      product_type: data.product_type ?? null,
      is_active: data.is_active,
    };

    if (data.id) {
      const { data: updated, error } = await context.supabase
        .from("products").update(payload).eq("id", data.id).eq("vendor_id", vendor.id)
        .select("*").single();
      if (error) throw new Error(error.message);
      return updated;
    }
    const base = slugify(data.name);
    const slug = `${base}-${Math.random().toString(36).slice(2, 7)}`;
    const { data: created, error } = await context.supabase
      .from("products").insert({ ...payload, slug }).select("*").single();
    if (error) throw new Error(error.message);
    return created;
  });

const deleteSchema = z.object({ id: z.string().uuid() });
export const deleteProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => deleteSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: vendor } = await context.supabase.from("vendors").select("id").eq("owner_id", context.userId).maybeSingle();
    if (!vendor) throw new Error("No store");
    const { error } = await context.supabase.from("products").delete().eq("id", data.id).eq("vendor_id", vendor.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getSellerStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: vendor } = await context.supabase.from("vendors").select("id,name,slug,emoji,rating").eq("owner_id", context.userId).maybeSingle();
    if (!vendor) return null;

    const { data: items } = await context.supabase
      .from("order_items")
      .select("id,name,emoji,qty,line_total_kobo,platform_fee_kobo,vendor_payout_kobo,created_at,order_id,orders:order_id(order_code,status,delivery_name,delivery_city)")
      .eq("vendor_id", vendor.id)
      .order("created_at", { ascending: false })
      .limit(50);

    const all = items ?? [];
    const totalSales = all.reduce((s, i) => s + Number(i.line_total_kobo), 0);
    const totalPayout = all.reduce((s, i) => s + Number(i.vendor_payout_kobo), 0);
    const totalFee = all.reduce((s, i) => s + Number(i.platform_fee_kobo), 0);
    const orderCount = new Set(all.map((i) => i.order_id)).size;

    return {
      vendor,
      totals: {
        gross_kobo: totalSales,
        payout_kobo: totalPayout,
        fee_kobo: totalFee,
        orders: orderCount,
        items_sold: all.reduce((s, i) => s + i.qty, 0),
      },
      recent_items: all.slice(0, 15),
    };
  });
