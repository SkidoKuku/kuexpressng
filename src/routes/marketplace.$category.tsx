import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { categories, products, formatNaira } from "@/lib/mock-data";
import { ArrowLeft, Star } from "lucide-react";

export const Route = createFileRoute("/marketplace/$category")({
  head: ({ params }) => ({
    meta: [{ title: `${params.category} — KuExpress Marketplace` }],
  }),
  component: CategoryPage,
});

function CategoryPage() {
  const { category } = Route.useParams();
  const cat = categories.find((c) => c.slug === category);

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8">
        <Link to="/marketplace" className="inline-flex items-center gap-1 text-sm text-muted-foreground mb-3">
          <ArrowLeft size={14} /> Back to marketplace
        </Link>

        <div className={`rounded-3xl bg-gradient-to-br ${cat?.color ?? "from-primary to-primary"} p-6 text-white shadow-elevated`}>
          <div className="text-4xl mb-2">{cat?.emoji ?? "🛍️"}</div>
          <h1 className="text-2xl md:text-3xl font-bold capitalize">{cat?.name ?? category}</h1>
          <p className="text-sm opacity-90">Shop the best {cat?.name?.toLowerCase() ?? category} deals on KuExpress</p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
          {products.map((p) => {
            const off = Math.round(((p.oldPrice - p.price) / p.oldPrice) * 100);
            return (
              <div key={p.id} className="bg-card rounded-2xl p-3 shadow-card">
                <div className="aspect-square rounded-xl bg-gradient-to-br from-muted to-secondary grid place-items-center text-5xl mb-3 relative">
                  {p.emoji}
                  <span className="absolute top-2 left-2 text-[10px] font-bold bg-accent text-accent-foreground px-2 py-0.5 rounded-full">-{off}%</span>
                </div>
                <div className="text-xs font-medium line-clamp-2 min-h-[2.2rem]">{p.name}</div>
                <div className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="font-bold text-sm">{formatNaira(p.price)}</span>
                  <span className="text-[10px] text-muted-foreground line-through">{formatNaira(p.oldPrice)}</span>
                </div>
                <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
                  <Star size={10} className="fill-accent text-accent" /> {p.rating}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
