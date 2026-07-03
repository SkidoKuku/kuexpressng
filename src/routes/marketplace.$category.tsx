import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { formatNaira } from "@/lib/mock-data";
import { ArrowLeft, Star, Plus, Loader2 } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listCategories, listProducts } from "@/lib/marketplace.functions";
import { addToCart } from "@/lib/cart.functions";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

export const Route = createFileRoute("/marketplace/$category")({
  head: ({ params }) => ({
    meta: [{ title: `${params.category} — KuExpress Marketplace` }],
  }),
  component: CategoryPage,
});

function CategoryPage() {
  const { category } = Route.useParams();
  const fetchCategories = useServerFn(listCategories);
  const fetchProducts = useServerFn(listProducts);
  const add = useServerFn(addToCart);
  const { user } = useAuth();
  const qc = useQueryClient();
  const router = useRouter();

  const { data: categories = [] } = useQuery({ queryKey: ["categories"], queryFn: () => fetchCategories() });
  const { data: products = [], isLoading } = useQuery({
    queryKey: ["products", category],
    queryFn: () => fetchProducts({ data: { category, limit: 40 } }),
  });
  const cat = categories.find((c) => c.slug === category);

  const addMut = useMutation({
    mutationFn: (product_id: string) => add({ data: { product_id, qty: 1 } }),
    onSuccess: () => { toast.success("Added to cart"); qc.invalidateQueries({ queryKey: ["cart"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const handleAdd = (id: string) => {
    if (!user) { router.navigate({ to: "/auth" }); return; }
    addMut.mutate(id);
  };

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

        {isLoading ? (
          <div className="mt-10 text-center text-sm text-muted-foreground">Loading products…</div>
        ) : products.length === 0 ? (
          <div className="mt-10 text-center text-sm text-muted-foreground">No products in this category yet.</div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
            {products.map((p) => {
              const price = p.price_kobo / 100;
              const oldPrice = p.old_price_kobo ? p.old_price_kobo / 100 : null;
              const off = oldPrice ? Math.round(((oldPrice - price) / oldPrice) * 100) : 0;
              const pending = addMut.isPending && addMut.variables === p.id;
              const primaryImg = (p as any).image_url ?? ((p as any).images?.[0] ?? null);
              return (
                <div key={p.id} className="bg-card rounded-2xl p-3 shadow-card">
                  <Link to="/marketplace/product/$slug" params={{ slug: p.slug }} className="block">
                    <div className="aspect-square rounded-xl bg-gradient-to-br from-muted to-secondary grid place-items-center text-5xl mb-3 relative overflow-hidden">
                      {primaryImg ? <img src={primaryImg} alt={p.name} className="h-full w-full object-cover" loading="lazy" /> : p.emoji}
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
                      <Star size={10} className="fill-accent text-accent" /> {p.rating}
                    </div>
                  </Link>
                  <button
                    onClick={() => handleAdd(p.id)}
                    disabled={pending}
                    className="mt-2 w-full inline-flex items-center justify-center gap-1 rounded-full bg-primary text-primary-foreground text-xs font-semibold py-2 disabled:opacity-60"
                  >
                    {pending ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Add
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
