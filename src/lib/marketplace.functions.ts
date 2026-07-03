import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

function publicClient() {
  return createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
}

export const listCategories = createServerFn({ method: "GET" }).handler(async () => {
  const sb = publicClient();
  const { data, error } = await sb
    .from("categories")
    .select("slug,name,emoji,color,sort_order")
    .order("sort_order");
  if (error) throw new Error(error.message);
  return data ?? [];
});

const listProductsSchema = z
  .object({
    category: z.string().optional(),
    q: z.string().trim().max(80).optional(),
    limit: z.number().int().min(1).max(60).default(24),
  })
  .default({ limit: 24 });

export const listProducts = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => listProductsSchema.parse(d ?? {}))
  .handler(async ({ data }) => {
    const sb = publicClient();
    let q = sb
      .from("products")
      .select("id,name,slug,price_kobo,old_price_kobo,emoji,image_url,images,rating,sold,category_slug,vendor:vendors(name,slug,emoji,rating,is_official,is_verified)")
      .eq("is_active", true)
      .order("sold", { ascending: false })
      .limit(data.limit);
    if (data.category) q = q.eq("category_slug", data.category);
    if (data.q) q = q.ilike("name", `%${data.q}%`);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const getProductBySlug = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ slug: z.string().min(1).max(120) }).parse(d))
  .handler(async ({ data }) => {
    const sb = publicClient();
    const { data: p, error } = await sb
      .from("products")
      .select("id,name,slug,description,price_kobo,old_price_kobo,emoji,image_url,images,colors,sizes,product_type,rating,sold,stock,category_slug,vendor:vendors(id,name,slug,emoji,rating,is_official,is_verified)")
      .eq("slug", data.slug)
      .eq("is_active", true)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return p;
  });

export const globalSearch = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ q: z.string().trim().min(1).max(80) }).parse(d))
  .handler(async ({ data }) => {
    const sb = publicClient();
    const [productsRes, vendorsRes, categoriesRes] = await Promise.all([
      sb.from("products").select("id,name,slug,price_kobo,image_url,emoji,category_slug").eq("is_active", true).ilike("name", `%${data.q}%`).limit(8),
      sb.from("vendors").select("id,name,slug,emoji,rating").eq("is_active", true).ilike("name", `%${data.q}%`).limit(5),
      sb.from("categories").select("slug,name,emoji").ilike("name", `%${data.q}%`).limit(5),
    ]);
    return {
      products: productsRes.data ?? [],
      vendors: vendorsRes.data ?? [],
      categories: categoriesRes.data ?? [],
    };
  });

export const listVendors = createServerFn({ method: "GET" }).handler(async () => {
  const sb = publicClient();
  const { data, error } = await sb
    .from("vendors")
    .select("id,name,slug,rating,emoji,is_official,is_verified")
    .eq("is_active", true)
    .order("rating", { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return data ?? [];
});
