import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { formatNaira } from "@/lib/mock-data";
import { Store, Package, Plus, TrendingUp, Wallet, Receipt, Loader2, Pencil, Trash2, X, Upload, AlertCircle } from "lucide-react";
import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyVendor, createVendor, listMyProducts, upsertProduct, deleteProduct, getSellerStats } from "@/lib/seller.functions";
import { listCategories } from "@/lib/marketplace.functions";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/seller")({
  head: () => ({ meta: [{ title: "Seller dashboard — KuExpress" }] }),
  component: SellerPage,
});

type Product = {
  id: string;
  name: string;
  description: string | null;
  category_slug: string;
  price_kobo: number;
  old_price_kobo: number | null;
  stock: number;
  emoji: string;
  image_url: string | null;
  is_active: boolean;
  sold: number;
};

function SellerPage() {
  const qc = useQueryClient();
  const fetchVendor = useServerFn(getMyVendor);
  const createV = useServerFn(createVendor);
  const fetchProducts = useServerFn(listMyProducts);
  const fetchStats = useServerFn(getSellerStats);
  const remove = useServerFn(deleteProduct);

  const { data: vendor, isLoading } = useQuery({ queryKey: ["my-vendor"], queryFn: () => fetchVendor() });

  const [editing, setEditing] = useState<Product | null>(null);
  const [showForm, setShowForm] = useState(false);

  const createVendorMut = useMutation({
    mutationFn: (input: { name: string; emoji: string }) => createV({ data: input }),
    onSuccess: () => { toast.success("Store created"); qc.invalidateQueries({ queryKey: ["my-vendor"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const { data: products = [] } = useQuery({
    queryKey: ["my-products"], queryFn: () => fetchProducts() as Promise<Product[]>, enabled: !!vendor,
  });
  const { data: stats } = useQuery({
    queryKey: ["seller-stats"], queryFn: () => fetchStats(), enabled: !!vendor,
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => { toast.success("Product deleted"); qc.invalidateQueries({ queryKey: ["my-products"] }); qc.invalidateQueries({ queryKey: ["seller-stats"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) {
    return <AppShell><div className="mx-auto max-w-md px-4 pt-16 text-center text-sm text-muted-foreground"><Loader2 className="animate-spin mx-auto mb-2" /> Loading…</div></AppShell>;
  }

  if (!vendor) {
    return (
      <AppShell>
        <div className="mx-auto max-w-md px-4 pt-10">
          <div className="bg-card rounded-3xl p-6 shadow-elevated text-center">
            <div className="h-16 w-16 rounded-2xl bg-primary-soft text-primary grid place-items-center mx-auto"><Store size={28} /></div>
            <h1 className="mt-3 text-2xl font-bold">Become a seller</h1>
            <p className="text-sm text-muted-foreground mt-1">Open your KuExpress store, upload products, and start earning. We take a flat 5% on each sale — the rest goes straight to your wallet.</p>
            <CreateStoreForm onSubmit={(d) => createVendorMut.mutate(d)} pending={createVendorMut.isPending} />
          </div>
        </div>
      </AppShell>
    );
  }

  const gross = (stats?.totals.gross_kobo ?? 0) / 100;
  const payout = (stats?.totals.payout_kobo ?? 0) / 100;
  const fee = (stats?.totals.fee_kobo ?? 0) / 100;

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
              <span className="text-2xl">{vendor.emoji}</span> {vendor.name}
            </h1>
            <p className="text-sm text-muted-foreground">Store · /{vendor.slug} · ⭐ {vendor.rating}</p>
          </div>
          <button onClick={() => { setEditing(null); setShowForm(true); }} className="rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold inline-flex items-center gap-1">
            <Plus size={14} /> Add product
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3">
          <KPI icon={TrendingUp} label="Gross sales" value={formatNaira(gross)} />
          <KPI icon={Wallet} label="My payout (net)" value={formatNaira(payout)} hint="Already in your wallet" />
          <KPI icon={Receipt} label="Platform fee (5%)" value={formatNaira(fee)} />
          <KPI icon={Package} label="Orders" value={String(stats?.totals.orders ?? 0)} hint={`${stats?.totals.items_sold ?? 0} items sold`} />
        </div>

        <div className="mt-6 grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-card rounded-2xl shadow-card overflow-hidden">
            <div className="p-5 flex items-center justify-between border-b border-border">
              <h2 className="font-semibold">Your products</h2>
              <span className="text-xs text-muted-foreground">{products.length} total</span>
            </div>
            {products.length === 0 ? (
              <div className="p-10 text-center text-sm text-muted-foreground">
                <Package className="mx-auto mb-2 opacity-40" />
                No products yet. Click "Add product" to list your first item.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {products.map((p) => (
                  <div key={p.id} className="flex items-center gap-3 p-4">
                    <div className="h-14 w-14 rounded-xl bg-muted grid place-items-center overflow-hidden text-2xl">
                      {p.image_url ? <img src={p.image_url} alt={p.name} className="h-full w-full object-cover" /> : p.emoji}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm truncate">{p.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {p.stock} in stock · {p.sold} sold · {p.is_active ? <span className="text-success">Live</span> : <span className="text-muted-foreground">Hidden</span>}
                      </div>
                    </div>
                    <div className="text-sm font-semibold">{formatNaira(p.price_kobo / 100)}</div>
                    <button onClick={() => { setEditing(p); setShowForm(true); }} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted" aria-label="Edit"><Pencil size={14} /></button>
                    <button onClick={() => { if (confirm(`Delete "${p.name}"?`)) deleteMut.mutate(p.id); }} className="h-8 w-8 grid place-items-center rounded-full hover:bg-destructive/10 text-destructive" aria-label="Delete"><Trash2 size={14} /></button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-card rounded-2xl p-5 shadow-card">
            <h2 className="font-semibold mb-3">Recent orders</h2>
            {(stats?.recent_items?.length ?? 0) === 0 ? (
              <div className="text-xs text-muted-foreground py-6 text-center">No orders yet.</div>
            ) : (
              <div className="space-y-3">
                {stats!.recent_items.map((it: any) => (
                  <div key={it.id} className="flex items-start gap-3">
                    <div className="h-9 w-9 rounded-lg bg-primary-soft text-primary grid place-items-center text-base">{it.emoji}</div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{it.name} × {it.qty}</div>
                      <div className="text-[11px] text-muted-foreground truncate">{it.orders?.order_code} · {it.orders?.delivery_city}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-semibold text-success">+{formatNaira(Number(it.vendor_payout_kobo) / 100)}</div>
                      <div className="text-[10px] text-muted-foreground">fee {formatNaira(Number(it.platform_fee_kobo) / 100)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 bg-accent-soft text-accent-foreground rounded-2xl p-4 flex items-start gap-3 shadow-card">
          <AlertCircle size={18} />
          <div className="text-xs">
            Payouts are credited automatically to your KuExpress wallet the moment a customer's payment clears. KuExpress retains a flat <strong>5%</strong> platform fee per item.
          </div>
        </div>
      </div>

      {showForm && (
        <ProductForm
          vendorId={vendor.id}
          product={editing}
          onClose={() => setShowForm(false)}
          onSaved={() => {
            setShowForm(false);
            qc.invalidateQueries({ queryKey: ["my-products"] });
            qc.invalidateQueries({ queryKey: ["seller-stats"] });
            qc.invalidateQueries({ queryKey: ["products"] });
          }}
        />
      )}
    </AppShell>
  );
}

function KPI({ icon: Icon, label, value, hint }: { icon: React.ComponentType<{ size?: number }>; label: string; value: string; hint?: string }) {
  return (
    <div className="bg-card rounded-2xl p-4 shadow-card">
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon size={14} /> {label}</div>
      <div className="text-xl font-bold mt-1">{value}</div>
      {hint && <div className="text-[11px] text-muted-foreground mt-0.5">{hint}</div>}
    </div>
  );
}

function CreateStoreForm({ onSubmit, pending }: { onSubmit: (d: { name: string; emoji: string }) => void; pending: boolean }) {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🏪");
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (name.trim().length < 2) return toast.error("Store name too short"); onSubmit({ name: name.trim(), emoji }); }} className="mt-5 space-y-3 text-left">
      <div>
        <label className="text-xs font-semibold text-muted-foreground">Store name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tunde's Tech Hub" className="mt-1 w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm" />
      </div>
      <div>
        <label className="text-xs font-semibold text-muted-foreground">Emoji / icon</label>
        <input value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={4} className="mt-1 w-24 rounded-xl border border-input bg-background px-4 py-2.5 text-sm text-center text-lg" />
      </div>
      <button disabled={pending} className="w-full rounded-full bg-primary text-primary-foreground font-semibold py-3 text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60">
        {pending && <Loader2 size={14} className="animate-spin" />} Open my store
      </button>
    </form>
  );
}

function ProductForm({ vendorId, product, onClose, onSaved }: { vendorId: string; product: Product | null; onClose: () => void; onSaved: () => void }) {
  const fetchCategories = useServerFn(listCategories);
  const save = useServerFn(upsertProduct);
  const { data: categories = [] } = useQuery({ queryKey: ["categories"], queryFn: () => fetchCategories() });

  const [name, setName] = useState(product?.name ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [category, setCategory] = useState(product?.category_slug ?? "");
  const [price, setPrice] = useState(product ? product.price_kobo / 100 : 0);
  const [oldPrice, setOldPrice] = useState(product?.old_price_kobo ? product.old_price_kobo / 100 : 0);
  const [stock, setStock] = useState(product?.stock ?? 10);
  const [emoji, setEmoji] = useState(product?.emoji ?? "📦");
  const [imageUrl, setImageUrl] = useState<string | null>(product?.image_url ?? null);
  const [isActive, setIsActive] = useState(product?.is_active ?? true);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    if (file.size > 5 * 1024 * 1024) return toast.error("Image must be under 5MB");
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${vendorId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await supabase.storage.from("product-images").upload(path, file, { contentType: file.type, upsert: false });
      if (upErr) throw upErr;
      const { data: signed } = await supabase.storage.from("product-images").createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
      if (!signed?.signedUrl) throw new Error("Could not create image URL");
      setImageUrl(signed.signedUrl);
      toast.success("Image uploaded");
    } catch (e: any) {
      toast.error(e.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  const saveMut = useMutation({
    mutationFn: () => save({ data: {
      id: product?.id,
      name: name.trim(),
      description: description.trim() || null,
      category_slug: category,
      price_naira: Math.round(price),
      old_price_naira: oldPrice > price ? Math.round(oldPrice) : null,
      stock: Math.max(0, Math.floor(stock)),
      emoji,
      image_url: imageUrl,
      is_active: isActive,
    }}),
    onSuccess: () => { toast.success(product ? "Product updated" : "Product added"); onSaved(); },
    onError: (e: Error) => toast.error(e.message),
  });

  function submit() {
    if (name.trim().length < 2) return toast.error("Name is too short");
    if (!category) return toast.error("Pick a category");
    if (price < 1) return toast.error("Set a price");
    saveMut.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm grid place-items-end md:place-items-center p-0 md:p-4" onClick={onClose}>
      <div className="bg-card w-full md:max-w-lg rounded-t-3xl md:rounded-3xl shadow-elevated max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 bg-card z-10 flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-bold">{product ? "Edit product" : "Add product"}</h2>
          <button onClick={onClose} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted"><X size={16} /></button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Product image</label>
            <div className="mt-1 flex items-center gap-3">
              <div className="h-20 w-20 rounded-xl bg-muted grid place-items-center text-3xl overflow-hidden">
                {imageUrl ? <img src={imageUrl} alt="" className="h-full w-full object-cover" /> : emoji}
              </div>
              <div className="flex-1">
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
                <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="inline-flex items-center gap-2 rounded-full bg-primary-soft text-primary px-4 py-2 text-xs font-semibold">
                  {uploading ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />} {imageUrl ? "Replace image" : "Upload image"}
                </button>
                {imageUrl && <button type="button" onClick={() => setImageUrl(null)} className="ml-2 text-xs text-destructive">Remove</button>}
              </div>
            </div>
          </div>

          <Row label="Product name"><input value={name} onChange={(e) => setName(e.target.value)} className={input} placeholder="e.g. Wireless Earbuds Pro" /></Row>
          <Row label="Category">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={input}>
              <option value="">Select category…</option>
              {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
          </Row>
          <Row label="Description"><textarea value={description ?? ""} onChange={(e) => setDescription(e.target.value)} rows={3} className={input} placeholder="What makes this product great?" /></Row>
          <div className="grid grid-cols-2 gap-3">
            <Row label="Price (₦)"><input type="number" value={price || ""} onChange={(e) => setPrice(Number(e.target.value))} className={input} /></Row>
            <Row label="Old price (₦)"><input type="number" value={oldPrice || ""} onChange={(e) => setOldPrice(Number(e.target.value))} className={input} placeholder="optional" /></Row>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Row label="Stock"><input type="number" value={stock} onChange={(e) => setStock(Number(e.target.value))} className={input} /></Row>
            <Row label="Emoji"><input value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={4} className={`${input} text-center text-lg`} /></Row>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4" />
            Live (visible in marketplace)
          </label>

          {price > 0 && (
            <div className="text-xs bg-muted rounded-xl p-3 space-y-1">
              <div className="flex justify-between"><span>Sale price</span><span className="font-semibold">{formatNaira(price)}</span></div>
              <div className="flex justify-between text-muted-foreground"><span>KuExpress fee (5%)</span><span>− {formatNaira(price * 0.05)}</span></div>
              <div className="flex justify-between font-semibold text-success"><span>You receive</span><span>{formatNaira(price * 0.95)}</span></div>
            </div>
          )}
        </div>

        <div className="sticky bottom-0 bg-card border-t border-border p-4 flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-full border border-border py-3 text-sm font-semibold">Cancel</button>
          <button onClick={submit} disabled={saveMut.isPending} className="flex-1 rounded-full bg-primary text-primary-foreground py-3 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60">
            {saveMut.isPending && <Loader2 size={14} className="animate-spin" />} {product ? "Save changes" : "Publish product"}
          </button>
        </div>
      </div>
    </div>
  );
}

const input = "w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring";
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-xs font-semibold text-muted-foreground block mb-1">{label}</label>
      {children}
    </div>
  );
}
