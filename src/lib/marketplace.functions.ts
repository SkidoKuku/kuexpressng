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
    limit: z.number().int().min(1).max(60).default(24),
  })
  .default({ limit: 24 });

export const listProducts = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => listProductsSchema.parse(d ?? {}))
  .handler(async ({ data }) => {
    const sb = publicClient();
    let q = sb
      .from("products")
      .select("id,name,slug,price_kobo,old_price_kobo,emoji,image_url,rating,sold,category_slug,vendor:vendors(name,slug,emoji,rating)")
      .eq("is_active", true)
      .order("sold", { ascending: false })
      .limit(data.limit);
    if (data.category) q = q.eq("category_slug", data.category);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const listVendors = createServerFn({ method: "GET" }).handler(async () => {
  const sb = publicClient();
  const { data, error } = await sb
    .from("vendors")
    .select("id,name,slug,rating,emoji")
    .eq("is_active", true)
    .order("rating", { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return data ?? [];
});
