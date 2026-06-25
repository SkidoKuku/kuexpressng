import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { products, formatNaira } from "@/lib/mock-data";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/cart")({
  head: () => ({ meta: [{ title: "Cart — KuExpress" }] }),
  component: CartPage,
});

function CartPage() {
  const [items, setItems] = useState(
    products.slice(0, 3).map((p) => ({ ...p, qty: 1 }))
  );

  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  const shipping = subtotal > 25000 ? 0 : 1500;
  const total = subtotal + shipping;

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl px-4 pt-4 md:pt-8">
        <h1 className="text-2xl md:text-3xl font-bold mb-4">Shopping Cart</h1>

        <div className="grid md:grid-cols-3 gap-4">
          <div className="md:col-span-2 space-y-3">
            {items.map((item, idx) => (
              <div key={item.id} className="bg-card rounded-2xl p-4 shadow-card flex gap-3">
                <div className="h-20 w-20 rounded-xl bg-gradient-to-br from-muted to-secondary grid place-items-center text-3xl shrink-0">
                  {item.emoji}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm">{item.name}</div>
                  <div className="text-xs text-muted-foreground">{item.vendor}</div>
                  <div className="mt-1 font-bold">{formatNaira(item.price)}</div>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="inline-flex items-center rounded-full border border-border">
                      <button
                        onClick={() => setItems((arr) => arr.map((x, i) => i === idx ? { ...x, qty: Math.max(1, x.qty - 1) } : x))}
                        className="h-7 w-7 grid place-items-center"
                      ><Minus size={12} /></button>
                      <span className="w-8 text-center text-sm font-medium">{item.qty}</span>
                      <button
                        onClick={() => setItems((arr) => arr.map((x, i) => i === idx ? { ...x, qty: x.qty + 1 } : x))}
                        className="h-7 w-7 grid place-items-center"
                      ><Plus size={12} /></button>
                    </div>
                    <button
                      onClick={() => setItems((arr) => arr.filter((_, i) => i !== idx))}
                      className="text-destructive text-xs inline-flex items-center gap-1"
                    >
                      <Trash2 size={12} /> Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {items.length === 0 && (
              <div className="bg-card rounded-2xl p-10 text-center shadow-card">
                <div className="text-4xl mb-2">🛒</div>
                <p className="text-sm text-muted-foreground">Your cart is empty</p>
                <Link to="/marketplace" className="mt-4 inline-block rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold">
                  Start shopping
                </Link>
              </div>
            )}
          </div>

          <div className="bg-card rounded-2xl p-5 shadow-card h-fit md:sticky md:top-20">
            <h2 className="font-semibold mb-3">Order summary</h2>
            <Row label="Subtotal" value={formatNaira(subtotal)} />
            <Row label="Shipping" value={shipping === 0 ? "Free" : formatNaira(shipping)} />
            <Row label="Tax" value={formatNaira(0)} />
            <div className="border-t border-border my-3" />
            <Row label="Total" value={formatNaira(total)} bold />

            <Link to="/checkout" className="mt-4 block text-center rounded-full bg-primary text-primary-foreground font-semibold py-3 text-sm">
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
