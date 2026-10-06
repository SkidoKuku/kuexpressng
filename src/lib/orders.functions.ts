import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const placeSchema = z.object({
  delivery_name: z.string().min(2).max(120),
  delivery_phone: z.string().min(7).max(20),
  delivery_address: z.string().min(4).max(240),
  delivery_city: z.string().min(2).max(80),
  delivery_state: z.string().min(2).max(80),
  notes: z.string().max(500).optional().nullable(),
  payment_method: z.enum(["wallet"]).default("wallet"),
  coupon_code: z.string().trim().max(40).optional(),
});

export const placeOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => placeSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order, error } = await supabaseAdmin.rpc("place_order_from_cart", {
      _user_id: context.userId,
      _delivery_name: data.delivery_name,
      _delivery_phone: data.delivery_phone,
      _delivery_address: data.delivery_address,
      _delivery_city: data.delivery_city,
      _delivery_state: data.delivery_state,
      _notes: data.notes ?? undefined,
      _payment_method: data.payment_method,
      _coupon_code: data.coupon_code || undefined,
    });
    if (error) throw new Error(error.message);
    return order;
  });

export const listMyOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("orders")
      .select("id,order_code,total_kobo,status,created_at,items:order_items(name,emoji,qty,line_total_kobo)")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

/** Checks a coupon against the signed-in user's current cart total (server-priced). */
export const previewCheckoutCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ code: z.string().trim().min(2).max(40) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: items, error } = await supabaseAdmin
      .from("cart_items").select("qty, product:products!inner(price_kobo,is_active)").eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    const subtotal = (items ?? []).reduce((s, it) => {
      const p = it.product as unknown as { price_kobo: number; is_active: boolean } | null;
      return p?.is_active ? s + p.price_kobo * it.qty : s;
    }, 0);
    if (!subtotal) return { ok: false, message: "Your cart is empty" } as const;
    const total = subtotal + (subtotal >= 2_500_000 ? 0 : 150_000);
    const { data: result, error: rpcErr } = await supabaseAdmin.rpc("preview_bill_coupon", {
      _code: data.code, _user_id: context.userId, _service: "marketplace", _network: "", _amount_kobo: total,
    });
    if (rpcErr) throw new Error(rpcErr.message);
    return result as { ok: boolean; message: string; discount_kobo?: number; payable_kobo?: number };
  });
