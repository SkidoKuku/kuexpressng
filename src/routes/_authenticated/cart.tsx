import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { formatNaira } from "@/lib/mock-data";
import { Minus, Plus, Trash2, Loader2 } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getCart, setCartQty, removeFromCart } from "@/lib/cart.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/cart")({
  head: () => ({ meta: [{ title: "Cart — KuExpress" }] }),
  component: CartPage,
});

function CartPage() {
  const fetchCart = useServerFn(getCart);
  const setQty = useServerFn(setCartQty);
  const remove = useServerFn(removeFromCart);
  const qc = useQueryClient();
  const router = useRouter();

  const { data: items = [], isLoading } = useQuery({ queryKey: ["cart"], queryFn: () => fetchCart() });

  const qtyMut = useMutation({
    mutationFn: (v: { item_id: string; qty: number }) => setQty({ data: v }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cart"] }); router.invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const rmMut = useMutation({
    mutationFn: (item_id: string) => remove({ data: { item_id } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cart"] }); router.invalidate(); toast.success("Removed from cart"); },
    onError: (e: Error) => toast.error(e.message),
  });

  const subtotal = items.reduce((s, it) => s + (it.product?.price_kobo ?? 0) * it.qty, 0) / 100;
  const shipping = subtotal >= 25000 ? 0 : 1500;
  const total = subtotal + shipping;

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl px-4 pt-4 md:pt-8">
        <h1 className="text-2xl md:text-3xl font-bold mb-4">Shopping Cart</h1>

        <div className="grid md:grid-cols-3 gap-4">
          <div className="md:col-span-2 space-y-3">
            {isLoading && <div className="bg-card rounded-2xl p-8 text-center text-sm text-muted-foreground shadow-card">Loading cart…</div>}

            {!isLoading && items.length === 0 && (
              <div className="bg-card rounded-2xl p-10 text-center shadow-card">
                <div className="text-4xl mb-2">🛒</div>
                <p className="text-sm text-muted-foreground">Your cart is empty</p>
                <Link to="/marketplace" className="mt-4 inline-block rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold">
                  Start shopping
                </Link>
              </div>
            )}

            {items.map((item) => {
              const p = item.product as any;
              if (!p) return null;
              const img = p.image_url ?? (Array.isArray(p.images) ? p.images[0] : null);
              return (
                <div key={item.id} className="bg-card rounded-2xl p-4 shadow-card flex gap-3">
                  <div className="h-20 w-20 rounded-xl bg-gradient-to-br from-muted to-secondary grid place-items-center text-3xl shrink-0 overflow-hidden">
                    {img ? <img src={img} alt={p.name} className="h-full w-full object-cover" /> : p.emoji}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm">{p.name}</div>
                    <div className="text-xs text-muted-foreground">{p.vendor?.name}</div>
                    <div className="mt-1 font-bold">{formatNaira(p.price_kobo / 100)}</div>
                    <div className="mt-2 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-full border border-border">
                        <button
                          disabled={qtyMut.isPending || item.qty <= 1}
                          onClick={() => qtyMut.mutate({ item_id: item.id, qty: item.qty - 1 })}
                          className="h-7 w-7 grid place-items-center disabled:opacity-40"
                        ><Minus size={12} /></button>
                        <span className="w-8 text-center text-sm font-medium">{item.qty}</span>
                        <button
                          disabled={qtyMut.isPending}
                          onClick={() => qtyMut.mutate({ item_id: item.id, qty: item.qty + 1 })}
                          className="h-7 w-7 grid place-items-center disabled:opacity-40"
                        ><Plus size={12} /></button>
                      </div>
                      <button
                        disabled={rmMut.isPending}
                        onClick={() => rmMut.mutate(item.id)}
                        className="text-destructive text-xs inline-flex items-center gap-1"
                      >
                        {rmMut.isPending ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />} Remove
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-card rounded-2xl p-5 shadow-card h-fit md:sticky md:top-20">
            <h2 className="font-semibold mb-3">Order summary</h2>
            <Row label="Subtotal" value={formatNaira(subtotal)} />
            <Row label="Shipping" value={shipping === 0 ? "Free" : formatNaira(shipping)} />
            <Row label="Tax" value={formatNaira(0)} />
            <div className="border-t border-border my-3" />
            <Row label="Total" value={formatNaira(total)} bold />

            <Link
              to="/checkout"
              className={`mt-4 block text-center rounded-full bg-primary text-primary-foreground font-semibold py-3 text-sm ${items.length === 0 ? "opacity-50 pointer-events-none" : ""}`}
            >
              Proceed to checkout
            </Link>
            <Link to="/marketplace" className="mt-2 block text-center text-sm text-muted-foreground">
              Continue shopping
            </Link>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between text-sm py-1 ${bold ? "font-bold text-base" : ""}`}>
      <span className={bold ? "" : "text-muted-foreground"}>{label}</span>
      <span>{value}</span>
    </div>
  );
}
