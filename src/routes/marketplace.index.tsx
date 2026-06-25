import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { categories, products, formatNaira } from "@/lib/mock-data";
import { Star, SlidersHorizontal } from "lucide-react";

export const Route = createFileRoute("/marketplace/")({
  head: () => ({ meta: [{ title: "Marketplace — KuExpress" }, { name: "description", content: "Shop fashion, phones, electronics, beauty and more on KuExpress." }] }),
  component: Marketplace,
});

function Marketplace() {
  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Marketplace</h1>
            <p className="text-sm text-muted-foreground">Discover thousands of products from trusted vendors</p>
          </div>
          <button className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium">
            <SlidersHorizontal size={14} /> Filters
          </button>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-3 -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap">
          {categories.map((c) => (
            <Link
              key={c.slug}
              to="/marketplace/$category"
              params={{ category: c.slug }}
              className="shrink-0 bg-card rounded-full pl-1 pr-4 py-1 shadow-card flex items-center gap-2"
            >
              <span className={`h-8 w-8 rounded-full bg-gradient-to-br ${c.color} grid place-items-center text-base`}>{c.emoji}</span>
              <span className="text-sm font-medium">{c.name}</span>
            </Link>
          ))}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
          {[...products, ...products].map((p, idx) => {
            const off = Math.round(((p.oldPrice - p.price) / p.oldPrice) * 100);
            return (
              <div key={p.id + idx} className="bg-card rounded-2xl p-3 shadow-card">
                <div className="aspect-square rounded-xl bg-gradient-to-br from-muted to-secondary grid place-items-center text-5xl mb-3 relative">
                  {p.emoji}
                  <span className="absolute top-2 left-2 text-[10px] font-bold bg-accent text-accent-foreground px-2 py-0.5 rounded-full">-{off}%</span>
                </div>
                <div className="text-xs font-medium line-clamp-2 min-h-[2.2rem]">{p.name}</div>
                <div className="text-[10px] text-muted-foreground">{p.vendor}</div>
                <div className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="font-bold text-sm">{formatNaira(p.price)}</span>
                  <span className="text-[10px] text-muted-foreground line-through">{formatNaira(p.oldPrice)}</span>
                </div>
                <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
                  <Star size={10} className="fill-accent text-accent" /> {p.rating} · {p.sold} sold
                </div>
                <Link to="/cart" className="mt-2 block w-full text-center rounded-full bg-primary text-primary-foreground text-xs font-semibold py-2">
                  Add to cart
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
