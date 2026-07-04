import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const getCart = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("cart_items")
      .select("id,qty,product:products(id,name,slug,price_kobo,old_price_kobo,emoji,image_url,images,vendor:vendors(name))")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

const addSchema = z.object({ product_id: z.string().uuid(), qty: z.number().int().min(1).max(99).default(1) });

export const addToCart = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => addSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: existing } = await supabase
      .from("cart_items").select("id,qty").eq("user_id", userId).eq("product_id", data.product_id).maybeSingle();
    if (existing) {
      const { error } = await supabase.from("cart_items").update({ qty: existing.qty + data.qty }).eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase.from("cart_items").insert({ user_id: userId, product_id: data.product_id, qty: data.qty });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

const qtySchema = z.object({ item_id: z.string().uuid(), qty: z.number().int().min(1).max(99) });
export const setCartQty = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => qtySchema.parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("cart_items").update({ qty: data.qty }).eq("id", data.item_id).eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const removeSchema = z.object({ item_id: z.string().uuid() });
export const removeFromCart = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => removeSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("cart_items").delete().eq("id", data.item_id).eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
