import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const OFFICIAL_SLUG = "kuexpress-official";

function slugify(s: string) {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || `item-${Date.now()}`;
}

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data: ok, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (error) throw new Error(error.message);
  if (!ok) throw new Error("Forbidden: admin only");
}

async function getAdmin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const adminGetOfficialVendor = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    const { data, error } = await admin.from("vendors").select("*").eq("slug", OFFICIAL_SLUG).maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  });

export const adminListProducts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    const { data: vendor } = await admin.from("vendors").select("id").eq("slug", OFFICIAL_SLUG).maybeSingle();
    if (!vendor) return [];
    const { data, error } = await admin
      .from("products")
      .select("id,name,slug,description,price_kobo,old_price_kobo,emoji,image_url,stock,sold,is_active,category_slug,created_at")
      .eq("vendor_id", vendor.id)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

const upsertSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(2).max(120),
  description: z.string().max(2000).optional().nullable(),
  category_slug: z.string().min(1).max(60),
  price_naira: z.number().int().positive().max(50_000_000),
  old_price_naira: z.number().int().positive().max(50_000_000).optional().nullable(),
  stock: z.number().int().min(0).max(100_000).default(10),
  emoji: z.string().min(1).max(8).default("📦"),
  image_url: z.string().url().optional().nullable(),
  is_active: z.boolean().default(true),
});

export const adminUpsertProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => upsertSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    const { data: vendor } = await admin.from("vendors").select("id").eq("slug", OFFICIAL_SLUG).maybeSingle();
    if (!vendor) throw new Error("Official store missing");

    const payload = {
      vendor_id: vendor.id,
      category_slug: data.category_slug,
      name: data.name,
      description: data.description ?? null,
      price_kobo: data.price_naira * 100,
      old_price_kobo: data.old_price_naira ? data.old_price_naira * 100 : null,
      stock: data.stock,
      emoji: data.emoji,
      image_url: data.image_url ?? null,
      is_active: data.is_active,
    };

    if (data.id) {
      const { data: updated, error } = await admin.from("products").update(payload).eq("id", data.id).select("*").single();
      if (error) throw new Error(error.message);
      return updated;
    }
    const slug = `${slugify(data.name)}-${Math.random().toString(36).slice(2, 7)}`;
    const { data: created, error } = await admin.from("products").insert({ ...payload, slug }).select("*").single();
    if (error) throw new Error(error.message);
    return created;
  });

export const adminDeleteProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    const { error } = await admin.from("products").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminListCategories = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    const { data, error } = await admin.from("categories").select("slug,name,emoji").order("sort_order");
    if (error) throw new Error(error.message);
    return data ?? [];
  });
