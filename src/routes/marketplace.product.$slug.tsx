import { createFileRoute, Link, useRouter, notFound } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { formatNaira } from "@/lib/mock-data";
import { getProductBySlug } from "@/lib/marketplace.functions";
import { addToCart } from "@/lib/cart.functions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { useState } from "react";
import { ArrowLeft, BadgeCheck, ShieldCheck, ShoppingBag, Star, Loader2, Package } from "lucide-react";
import { iconForProduct } from "@/lib/icon-maps";

export const Route = createFileRoute("/marketplace/product/$slug")({
  head: ({ params }) => ({ meta: [{ title: `${params.slug} — KuExpress` }] }),
  component: ProductPage,
  errorComponent: () => <AppShell><div className="p-10 text-center text-sm text-muted-foreground">Product not found.</div></AppShell>,
  notFoundComponent: () => <AppShell><div className="p-10 text-center text-sm text-muted-foreground">Product not found.</div></AppShell>,
});

function ProductPage() {
  const { slug } = Route.useParams();
  const fetchProduct = useServerFn(getProductBySlug);
  const add = useServerFn(addToCart);
  const { user } = useAuth();
  const qc = useQueryClient();
  const router = useRouter();
  const [selectedImage, setSelectedImage] = useState(0);
  const [color, setColor] = useState<string>("");
  const [size, setSize] = useState<string>("");
  const [qty, setQty] = useState(1);

  const { data: product, isLoading } = useQuery({
    queryKey: ["product", slug],
    queryFn: () => fetchProduct({ data: { slug } }),
  });

  const addMut = useMutation({
    mutationFn: () => add({ data: { product_id: product!.id, qty } }),
    onSuccess: () => { toast.success("Added to cart"); qc.invalidateQueries({ queryKey: ["cart"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <AppShell><div className="p-10 text-center text-sm text-muted-foreground">Loading…</div></AppShell>;
  if (!product) throw notFound();

  const price = product.price_kobo / 100;
  const oldPrice = product.old_price_kobo ? product.old_price_kobo / 100 : null;
  const off = oldPrice ? Math.round(((oldPrice - price) / oldPrice) * 100) : 0;
  const gallery = [product.image_url, ...(product.images ?? [])].filter(Boolean) as string[];
  const Icon = iconForProduct(product.name);

  function handleAdd() {
    if (!user) { router.navigate({ to: "/auth" }); return; }
    if ((product!.colors?.length ?? 0) > 0 && !color) return toast.error("Choose a color");
    if ((product!.sizes?.length ?? 0) > 0 && !size) return toast.error("Choose a size");
    addMut.mutate();
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8 pb-16">
        <Link to="/marketplace" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
          <ArrowLeft size={14} /> Back to marketplace
        </Link>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Gallery */}
          <div>
            <div className="aspect-square rounded-3xl bg-gradient-to-br from-primary-soft to-secondary overflow-hidden grid place-items-center relative shadow-card">
              {gallery.length > 0 ? (
                <img src={gallery[selectedImage] ?? gallery[0]} alt={product.name} className="h-full w-full object-cover" />
              ) : (
                <div className="text-primary"><Icon size={96} /></div>
              )}
              {off > 0 && <span className="absolute top-3 left-3 text-xs font-bold bg-accent text-accent-foreground px-2.5 py-1 rounded-full">-{off}%</span>}
            </div>
            {gallery.length > 1 && (
              <div className="mt-3 grid grid-cols-5 gap-2">
                {gallery.map((url, i) => (
                  <button
                    key={i}
                    onClick={() => setSelectedImage(i)}
                    className={`aspect-square rounded-xl overflow-hidden border-2 ${selectedImage === i ? "border-primary" : "border-transparent"}`}
                  >
                    <img src={url} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Details */}
          <div>
            <Link to="/marketplace/$category" params={{ category: product.category_slug }} className="text-xs font-medium text-primary uppercase">
              {product.category_slug}
            </Link>
            <h1 className="mt-1 text-2xl md:text-3xl font-bold">{product.name}</h1>

            {product.vendor && (
              <div className="mt-2 flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">Sold by</span>
                <span className="font-semibold">{product.vendor.emoji} {product.vendor.name}</span>
                {product.vendor.is_verified && <BadgeCheck size={14} className="text-blue-600" />}
                {product.vendor.is_official && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase bg-primary-soft text-primary px-2 py-0.5 rounded-full">
                    <ShieldCheck size={10} /> Official
                  </span>
                )}
              </div>
            )}

            <div className="mt-4 flex items-baseline gap-3">
              <span className="text-3xl font-extrabold">{formatNaira(price)}</span>
              {oldPrice && <span className="text-sm text-muted-foreground line-through">{formatNaira(oldPrice)}</span>}
            </div>
            <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1"><Star size={12} className="fill-accent text-accent" /> {product.rating}</span>
              <span>· {product.sold} sold</span>
              <span className="inline-flex items-center gap-1"><Package size={12} /> {product.stock} in stock</span>
            </div>

            {product.product_type && (
              <div className="mt-4 text-sm"><span className="text-muted-foreground">Type: </span><span className="font-medium">{product.product_type}</span></div>
            )}

            {product.colors && product.colors.length > 0 && (
              <div className="mt-4">
                <div className="text-xs font-semibold text-muted-foreground mb-1.5">Colour</div>
                <div className="flex flex-wrap gap-2">
                  {product.colors.map((c) => (
                    <button key={c} onClick={() => setColor(c)} className={`px-3 py-1.5 rounded-full border text-xs font-medium ${color === c ? "border-primary bg-primary-soft text-primary" : "border-border"}`}>{c}</button>
                  ))}
                </div>
              </div>
            )}

            {product.sizes && product.sizes.length > 0 && (
              <div className="mt-4">
                <div className="text-xs font-semibold text-muted-foreground mb-1.5">Size</div>
                <div className="flex flex-wrap gap-2">
                  {product.sizes.map((s) => (
                    <button key={s} onClick={() => setSize(s)} className={`px-3 py-1.5 rounded-full border text-xs font-medium ${size === s ? "border-primary bg-primary-soft text-primary" : "border-border"}`}>{s}</button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4 inline-flex items-center gap-2">
              <button onClick={() => setQty(Math.max(1, qty - 1))} className="h-9 w-9 rounded-full border grid place-items-center">−</button>
              <span className="w-8 text-center font-semibold">{qty}</span>
              <button onClick={() => setQty(Math.min(product.stock, qty + 1))} className="h-9 w-9 rounded-full border grid place-items-center">+</button>
            </div>

            <button
              disabled={addMut.isPending || product.stock < 1}
              onClick={handleAdd}
              className="mt-5 w-full md:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground px-8 py-3 font-semibold disabled:opacity-60"
            >
              {addMut.isPending ? <Loader2 size={16} className="animate-spin" /> : <ShoppingBag size={16} />}
              {product.stock < 1 ? "Out of stock" : "Add to cart"}
            </button>

            {product.description && (
              <div className="mt-6 bg-card rounded-2xl p-5 shadow-card">
                <h2 className="font-semibold mb-2">About this product</h2>
                <p className="text-sm text-muted-foreground whitespace-pre-line">{product.description}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
