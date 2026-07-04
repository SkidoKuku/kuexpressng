import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { AppShell } from "@/components/kx/AppShell";
import { BannerCarousel } from "@/components/kx/BannerCarousel";
import { formatNaira } from "@/lib/mock-data";
import { Star, SlidersHorizontal, Loader2, Plus, ShoppingBasket, X } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listCategories, listProducts } from "@/lib/marketplace.functions";
import { addToCart } from "@/lib/cart.functions";
import { useAuth } from "@/hooks/use-auth";
import { categoryIcons, iconForProduct } from "@/lib/icon-maps";
import { toast } from "sonner";

const marketplaceSearchSchema = z.object({
  q: fallback(z.string(), "").default(""),
});

export const Route = createFileRoute("/marketplace/")({
  validateSearch: zodValidator(marketplaceSearchSchema),
  head: () => ({
    meta: [
      { title: "Marketplace — KuExpress" },
      { name: "description", content: "Shop fashion, phones, electronics, beauty and more on KuExpress." },
    ],
  }),
  component: Marketplace,
});

function Marketplace() {
  const fetchCategories = useServerFn(listCategories);
  const fetchProducts = useServerFn(listProducts);
  const add = useServerFn(addToCart);
  const { user } = useAuth();
  const qc = useQueryClient();
  const router = useRouter();
  const { q } = Route.useSearch();

  const { data: categories = [] } = useQuery({ queryKey: ["categories"], queryFn: () => fetchCategories() });
  const { data: products = [], isLoading } = useQuery({
    queryKey: ["products", { q }],
    queryFn: () => fetchProducts({ data: { limit: 24, q: q || undefined } }),
  });

  const addMut = useMutation({
    mutationFn: (product_id: string) => add({ data: { product_id, qty: 1 } }),
    onSuccess: () => {
      toast.success("Added to cart");
      qc.invalidateQueries({ queryKey: ["cart"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleAdd = (id: string) => {
    if (!user) { router.navigate({ to: "/auth" }); return; }
    addMut.mutate(id);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Marketplace</h1>
            <p className="text-sm text-muted-foreground">
              {q ? <>Showing results for <span className="font-semibold text-foreground">"{q}"</span></> : "Discover thousands of products from trusted vendors"}
            </p>
          </div>
          {q ? (
            <Link to="/marketplace" search={{ q: "" }} className="inline-flex items-center gap-1 rounded-full border border-border px-4 py-2 text-sm font-medium">
              <X size={14} /> Clear search
            </Link>
          ) : (
            <button className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium">
              <SlidersHorizontal size={14} /> Filters
            </button>
          )}
        </div>

        <div className="flex gap-3 overflow-x-auto pb-3 -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap">
          {categories.map((c) => {
            const Icon = categoryIcons[c.slug] ?? ShoppingBasket;
            return (
              <Link
                key={c.slug}
                to="/marketplace/$category"
                params={{ category: c.slug }}
                className="shrink-0 bg-card rounded-full pl-1 pr-4 py-1 shadow-card flex items-center gap-2"
              >
                <span className={`h-8 w-8 rounded-full bg-gradient-to-br ${c.color} text-white grid place-items-center`}>
                  <Icon size={16} />
                </span>
                <span className="text-sm font-medium">{c.name}</span>
              </Link>
            );
          })}
        </div>

        <div className="mt-4">
          <BannerCarousel slot="shop_promo" aspectClass="aspect-[16/6]" />
        </div>

        {isLoading ? (
          <div className="mt-10 text-center text-sm text-muted-foreground">Loading products…</div>

        ) : products.length === 0 ? (
          <div className="mt-10 text-center">
            <div className="text-base font-semibold">No products found</div>
            <p className="text-sm text-muted-foreground mt-1">{q ? `Try a different search term.` : "Check back soon."}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
            {products.map((p) => {
              const price = p.price_kobo / 100;
              const oldPrice = p.old_price_kobo ? p.old_price_kobo / 100 : null;
              const off = oldPrice ? Math.round(((oldPrice - price) / oldPrice) * 100) : 0;
              const pending = addMut.isPending && addMut.variables === p.id;
              const Icon = iconForProduct(p.name);
              const primaryImg = (p as any).image_url ?? ((p as any).images?.[0] ?? null);
              return (
                <div key={p.id} className="bg-card rounded-2xl p-3 shadow-card">
                  <Link to="/marketplace/product/$slug" params={{ slug: p.slug }} className="block">
                    <div className="aspect-square rounded-xl bg-gradient-to-br from-primary-soft to-secondary text-primary grid place-items-center mb-3 relative overflow-hidden">
                      {primaryImg
                        ? <img src={primaryImg} alt={p.name} className="h-full w-full object-cover" loading="lazy" />
                        : <Icon size={48} />}
                      {off > 0 && (
                        <span className="absolute top-2 left-2 text-[10px] font-bold bg-accent text-accent-foreground px-2 py-0.5 rounded-full">-{off}%</span>
                      )}
                    </div>
                    <div className="text-xs font-medium line-clamp-2 min-h-[2.2rem]">{p.name}</div>
                    <div className="text-[10px] text-muted-foreground">{p.vendor?.name}</div>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="font-bold text-sm">{formatNaira(price)}</span>
                      {oldPrice && <span className="text-[10px] text-muted-foreground line-through">{formatNaira(oldPrice)}</span>}
                    </div>
                    <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
                      <Star size={10} className="fill-accent text-accent" /> {p.rating} · {p.sold} sold
                    </div>
                  </Link>
                  <button
                    onClick={() => handleAdd(p.id)}
                    disabled={pending}
                    className="mt-2 w-full inline-flex items-center justify-center gap-1 rounded-full bg-primary text-primary-foreground text-xs font-semibold py-2 disabled:opacity-60"
                  >
                    {pending ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Add to cart
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
