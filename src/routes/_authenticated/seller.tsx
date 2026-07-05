import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { formatNaira } from "@/lib/mock-data";
import { Store, Package, Plus, TrendingUp, Wallet, Receipt, Loader2, Pencil, Trash2, X, Upload, AlertCircle, Landmark, ArrowDownToLine, CheckCircle2, XCircle, Clock, Hourglass, Zap } from "lucide-react";
import { useState, useRef, useMemo, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyVendor, createVendor, listMyProducts, upsertProduct, deleteProduct, getSellerStats } from "@/lib/seller.functions";
import { listCategories } from "@/lib/marketplace.functions";
import { listBanks, resolveAccount, saveBankAccount, listBankAccounts, deleteBankAccount, withdrawToBank, listMyWithdrawals } from "@/lib/bank.functions";
import { listMyPendingPayouts, releaseMyPendingPayout, releaseAllReleasable } from "@/lib/pending-payouts.functions";
import { getWalletSummary } from "@/lib/wallet.functions";
import { useAuth } from "@/hooks/use-auth";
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
  images: string[] | null;
  colors: string[] | null;
  sizes: string[] | null;
  product_type: string | null;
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
  const [showWithdraw, setShowWithdraw] = useState(false);

  const createVendorMut = useMutation({
    mutationFn: (input: { name: string; emoji: string }) => createV({ data: input }),
    onSuccess: () => { toast.success("Store created"); qc.invalidateQueries({ queryKey: ["my-vendor"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const { data: products = [] } = useQuery({
    queryKey: ["my-products"], queryFn: () => fetchProducts() as Promise<Product[]>, enabled: !!vendor,
  });
  const { data: stats } = useQuery({ queryKey: ["seller-stats"], queryFn: () => fetchStats(), enabled: !!vendor });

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
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8 pb-16">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
              <span className="text-2xl">{vendor.emoji}</span> {vendor.name}
            </h1>
            <p className="text-sm text-muted-foreground">Store · /{vendor.slug} · ⭐ {vendor.rating}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setShowWithdraw(true)} className="rounded-full border border-primary text-primary px-4 py-2.5 text-sm font-semibold inline-flex items-center gap-1.5">
              <ArrowDownToLine size={14} /> Withdraw
            </button>
            <button onClick={() => { setEditing(null); setShowForm(true); }} className="rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold inline-flex items-center gap-1">
              <Plus size={14} /> Add product
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3">
          <KPI icon={TrendingUp} label="Gross sales" value={formatNaira(gross)} />
          <KPI icon={Wallet} label="My payout (net)" value={formatNaira(payout)} hint="Released to wallet after 7-day hold" />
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

        <PendingEarnings />

        <WithdrawalHistory />

        <div className="mt-6 bg-accent-soft text-accent-foreground rounded-2xl p-4 flex items-start gap-3 shadow-card">
          <AlertCircle size={18} />
          <div className="text-xs">
            Sale earnings sit in a <strong>7-day hold</strong> to cover buyer refund windows, then release automatically into your KuExpress wallet. You can also release any payout early. KuExpress keeps a flat <strong>5%</strong> platform fee per item — nothing else.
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
      {showWithdraw && <WithdrawModal onClose={() => setShowWithdraw(false)} />}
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

/* ---------------- Product form with multi-image & variants ---------------- */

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
  const [productType, setProductType] = useState(product?.product_type ?? "");
  const [isActive, setIsActive] = useState(product?.is_active ?? true);

  const initialImages = useMemo(() => {
    const list = [product?.image_url, ...(product?.images ?? [])].filter(Boolean) as string[];
    return Array.from(new Set(list));
  }, [product]);
  const [images, setImages] = useState<string[]>(initialImages);
  const [primaryIdx, setPrimaryIdx] = useState(0);

  const [colors, setColors] = useState<string[]>(product?.colors ?? []);
  const [colorInput, setColorInput] = useState("");
  const [sizes, setSizes] = useState<string[]>(product?.sizes ?? []);
  const [sizeInput, setSizeInput] = useState("");

  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleFiles(files: FileList) {
    if (images.length + files.length > 8) return toast.error("Max 8 images per product");
    setUploading(true);
    try {
      const uploads = await Promise.all(Array.from(files).map(async (file) => {
        if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) throw new Error(`${file.name}: only PNG/JPG/WebP allowed`);
        if (file.size > 5 * 1024 * 1024) throw new Error(`${file.name}: must be under 5MB`);
        const ext = file.name.split(".").pop() || "jpg";
        const path = `${vendorId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage.from("product-images").upload(path, file, { contentType: file.type, upsert: false });
        if (upErr) throw upErr;
        const { data: signed } = await supabase.storage.from("product-images").createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
        if (!signed?.signedUrl) throw new Error("Could not create image URL");
        return signed.signedUrl;
      }));
      setImages([...images, ...uploads]);
      toast.success(`Uploaded ${uploads.length} image${uploads.length > 1 ? "s" : ""}`);
    } catch (e: any) {
      toast.error(e.message || "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function removeImage(i: number) {
    setImages(images.filter((_, idx) => idx !== i));
    if (primaryIdx === i) setPrimaryIdx(0);
    else if (primaryIdx > i) setPrimaryIdx(primaryIdx - 1);
  }

  const saveMut = useMutation({
    mutationFn: () => {
      const ordered = images.length > 0 ? [images[primaryIdx], ...images.filter((_, i) => i !== primaryIdx)] : [];
      return save({ data: {
        id: product?.id,
        name: name.trim(),
        description: description.trim() || null,
        category_slug: category,
        price_naira: Math.round(price),
        old_price_naira: oldPrice > price ? Math.round(oldPrice) : null,
        stock: Math.max(0, Math.floor(stock)),
        emoji,
        image_url: ordered[0] ?? null,
        images: ordered,
        colors,
        sizes,
        product_type: productType.trim() || null,
        is_active: isActive,
      }});
    },
    onSuccess: () => { toast.success(product ? "Product updated" : "Product added"); onSaved(); },
    onError: (e: Error) => toast.error(e.message),
  });

  function submit() {
    if (name.trim().length < 2) return toast.error("Name is too short");
    if (!category) return toast.error("Pick a category");
    if (price < 1) return toast.error("Set a price");
    saveMut.mutate();
  }

  function addTag(value: string, list: string[], setter: (v: string[]) => void, clear: () => void) {
    const t = value.trim();
    if (!t) return;
    if (list.includes(t)) return clear();
    setter([...list, t]);
    clear();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm grid place-items-end md:place-items-center p-0 md:p-4" onClick={onClose}>
      <div className="bg-card w-full md:max-w-2xl rounded-t-3xl md:rounded-3xl shadow-elevated max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 bg-card z-10 flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-bold">{product ? "Edit product" : "Add product"}</h2>
          <button onClick={onClose} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted"><X size={16} /></button>
        </div>

        <div className="p-5 space-y-4">
          {/* Multi-image */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Product images (up to 8) — click one to set as front image</label>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {images.map((url, i) => (
                <div key={url} className={`relative aspect-square rounded-xl overflow-hidden border-2 cursor-pointer ${primaryIdx === i ? "border-primary" : "border-transparent"}`} onClick={() => setPrimaryIdx(i)}>
                  <img src={url} alt="" className="h-full w-full object-cover" />
                  {primaryIdx === i && <span className="absolute bottom-1 left-1 text-[9px] font-bold uppercase bg-primary text-primary-foreground rounded px-1.5">Front</span>}
                  <button type="button" onClick={(e) => { e.stopPropagation(); removeImage(i); }} className="absolute top-1 right-1 h-5 w-5 rounded-full bg-black/60 text-white grid place-items-center"><X size={10} /></button>
                </div>
              ))}
              {images.length < 8 && (
                <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="aspect-square rounded-xl border-2 border-dashed grid place-items-center text-muted-foreground hover:border-primary hover:text-primary">
                  {uploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                </button>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple className="hidden" onChange={(e) => { if (e.target.files?.length) handleFiles(e.target.files); }} />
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
            <Row label="Type (e.g. Smartphone, T-shirt)"><input value={productType} onChange={(e) => setProductType(e.target.value)} className={input} placeholder="Optional" /></Row>
            <Row label="Emoji fallback"><input value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={4} className={`${input} text-center text-lg`} /></Row>
          </div>

          <Row label="Available colours">
            <div className="flex flex-wrap gap-1.5 mb-2">
              {colors.map((c) => (
                <span key={c} className="text-xs bg-muted rounded-full px-2 py-0.5 inline-flex items-center gap-1">
                  {c} <button onClick={() => setColors(colors.filter((x) => x !== c))} className="text-muted-foreground"><X size={10} /></button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input value={colorInput} onChange={(e) => setColorInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addTag(colorInput, colors, setColors, () => setColorInput("")))} className={input} placeholder="e.g. Black, then press Enter" />
            </div>
          </Row>

          <Row label="Available sizes">
            <div className="flex flex-wrap gap-1.5 mb-2">
              {sizes.map((s) => (
                <span key={s} className="text-xs bg-muted rounded-full px-2 py-0.5 inline-flex items-center gap-1">
                  {s} <button onClick={() => setSizes(sizes.filter((x) => x !== s))} className="text-muted-foreground"><X size={10} /></button>
                </span>
              ))}
            </div>
            <input value={sizeInput} onChange={(e) => setSizeInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addTag(sizeInput, sizes, setSizes, () => setSizeInput("")))} className={input} placeholder="e.g. XL, then press Enter" />
          </Row>

          <div className="grid grid-cols-3 gap-3">
            <Row label="Price (₦)"><input type="number" value={price || ""} onChange={(e) => setPrice(Number(e.target.value))} className={input} /></Row>
            <Row label="Old price (₦)"><input type="number" value={oldPrice || ""} onChange={(e) => setOldPrice(Number(e.target.value))} className={input} placeholder="optional" /></Row>
            <Row label="Stock"><input type="number" value={stock} onChange={(e) => setStock(Number(e.target.value))} className={input} /></Row>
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

/* ---------------- Withdrawal ---------------- */

function WithdrawModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const banksFn = useServerFn(listBanks);
  const resolveFn = useServerFn(resolveAccount);
  const saveFn = useServerFn(saveBankAccount);
  const acctsFn = useServerFn(listBankAccounts);
  const delFn = useServerFn(deleteBankAccount);
  const withdrawFn = useServerFn(withdrawToBank);
  const walletFn = useServerFn(getWalletSummary);

  const { data: banks = [] } = useQuery({ queryKey: ["ng-banks"], queryFn: () => banksFn(), staleTime: 60 * 60 * 1000 });
  const { data: accounts = [] } = useQuery({ queryKey: ["bank-accounts"], queryFn: () => acctsFn() });
  const { data: wallet } = useQuery({ queryKey: ["wallet-summary"], queryFn: () => walletFn() });

  const balance = (wallet?.balance_kobo ?? 0) / 100;

  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [resolving, setResolving] = useState(false);
  const [amount, setAmount] = useState<number>(0);
  const [selectedAcct, setSelectedAcct] = useState<string>("");

  const bank = banks.find((b) => b.code === bankCode);

  async function tryResolve(nextAcct: string, nextCode: string) {
    if (nextAcct.length === 10 && nextCode) {
      setResolving(true); setAccountName("");
      try {
        const res = await resolveFn({ data: { account_number: nextAcct, bank_code: nextCode } });
        setAccountName(res.account_name);
      } catch (e: any) { toast.error(e.message || "Couldn't verify account"); }
      finally { setResolving(false); }
    }
  }

  const addAcctMut = useMutation({
    mutationFn: () => saveFn({ data: {
      bank_code: bankCode, bank_name: bank!.name, account_number: accountNumber, account_name: accountName, make_default: true,
    }}),
    onSuccess: () => {
      toast.success("Bank added"); qc.invalidateQueries({ queryKey: ["bank-accounts"] });
      setBankCode(""); setAccountNumber(""); setAccountName("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const delAcctMut = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => { toast.success("Removed"); qc.invalidateQueries({ queryKey: ["bank-accounts"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const withdrawMut = useMutation({
    mutationFn: () => withdrawFn({ data: { bank_account_id: selectedAcct, amount_naira: amount } }),
    onSuccess: () => {
      toast.success("Withdrawal submitted — funds are on the way");
      qc.invalidateQueries({ queryKey: ["wallet-summary"] });
      qc.invalidateQueries({ queryKey: ["my-withdrawals"] });
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-end md:place-items-center p-0 md:p-4" onClick={onClose}>
      <div className="bg-card w-full md:max-w-lg rounded-t-3xl md:rounded-3xl shadow-elevated max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 bg-card z-10 flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-bold flex items-center gap-2"><ArrowDownToLine size={18} /> Withdraw to bank</h2>
          <button onClick={onClose} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted"><X size={16} /></button>
        </div>

        <div className="p-5 space-y-4">
          <div className="bg-primary-soft text-primary rounded-2xl p-4">
            <div className="text-xs opacity-80">Available balance</div>
            <div className="text-2xl font-bold">{formatNaira(balance)}</div>
            <div className="text-[11px] opacity-80 mt-1">Your seller payouts sit in your wallet — withdraw them to your bank anytime.</div>
          </div>

          {/* Saved accounts */}
          {accounts.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-muted-foreground mb-2">Your bank accounts</div>
              <div className="space-y-2">
                {accounts.map((a: any) => (
                  <label key={a.id} className={`flex items-center gap-3 rounded-xl border p-3 cursor-pointer ${selectedAcct === a.id ? "border-primary bg-primary-soft/30" : "border-border"}`}>
                    <input type="radio" checked={selectedAcct === a.id} onChange={() => setSelectedAcct(a.id)} />
                    <Landmark size={18} className="text-muted-foreground" />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold truncate">{a.account_name}</div>
                      <div className="text-xs text-muted-foreground">{a.bank_name} · {a.account_number}</div>
                    </div>
                    <button type="button" onClick={(e) => { e.preventDefault(); if (confirm("Remove this bank?")) delAcctMut.mutate(a.id); }} className="text-destructive"><Trash2 size={14} /></button>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Add new bank account */}
          <details className="rounded-xl border border-border p-3" open={accounts.length === 0}>
            <summary className="text-sm font-semibold cursor-pointer">+ Add a new bank account</summary>
            <div className="space-y-3 mt-3">
              <Row label="Select your bank">
                <select value={bankCode} onChange={(e) => { setBankCode(e.target.value); setAccountName(""); tryResolve(accountNumber, e.target.value); }} className={input}>
                  <option value="">Select bank…</option>
                  {banks.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
                </select>
              </Row>
              <Row label="10-digit account number">
                <input value={accountNumber} onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 10); setAccountNumber(v); tryResolve(v, bankCode); }} inputMode="numeric" className={input} placeholder="0123456789" />
              </Row>
              <div className="rounded-xl bg-muted p-3 min-h-[48px] flex items-center gap-2 text-sm">
                {resolving ? <><Loader2 size={14} className="animate-spin" /> Verifying…</>
                  : accountName ? <><CheckCircle2 size={14} className="text-success" /> <span className="font-semibold">{accountName}</span></>
                  : <span className="text-muted-foreground text-xs">Account name will appear here after verification</span>}
              </div>
              <button disabled={!accountName || addAcctMut.isPending} onClick={() => addAcctMut.mutate()} className="w-full rounded-full bg-primary text-primary-foreground py-2.5 text-sm font-semibold disabled:opacity-60 inline-flex items-center justify-center gap-2">
                {addAcctMut.isPending && <Loader2 size={14} className="animate-spin" />} Save bank account
              </button>
            </div>
          </details>

          {/* Amount + withdraw */}
          {accounts.length > 0 && (
            <>
              <Row label="Amount (₦)">
                <input type="number" value={amount || ""} onChange={(e) => setAmount(Number(e.target.value))} className={input} placeholder="Minimum ₦500" />
              </Row>
              <button
                disabled={!selectedAcct || amount < 500 || amount > balance || withdrawMut.isPending}
                onClick={() => withdrawMut.mutate()}
                className="w-full rounded-full bg-primary text-primary-foreground py-3 font-semibold disabled:opacity-60 inline-flex items-center justify-center gap-2"
              >
                {withdrawMut.isPending && <Loader2 size={14} className="animate-spin" />} Withdraw {amount ? formatNaira(amount) : ""}
              </button>
              {amount > balance && <p className="text-xs text-destructive text-center">Amount exceeds your wallet balance</p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function WithdrawalHistory() {
  const fn = useServerFn(listMyWithdrawals);
  const { data = [] } = useQuery({ queryKey: ["my-withdrawals"], queryFn: () => fn() });
  if (data.length === 0) return null;
  return (
    <div className="mt-6 bg-card rounded-2xl shadow-card p-5">
      <h2 className="font-semibold mb-3">Withdrawal history</h2>
      <div className="divide-y divide-border">
        {data.map((w: any) => {
          const Icon = w.status === "success" ? CheckCircle2 : w.status === "failed" ? XCircle : Clock;
          const color = w.status === "success" ? "text-success" : w.status === "failed" ? "text-destructive" : "text-muted-foreground";
          return (
            <div key={w.id} className="flex items-start gap-3 py-3">
              <Icon size={18} className={color} />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium">{formatNaira(Number(w.amount_kobo) / 100)} → {w.bank_account?.bank_name}</div>
                <div className="text-[11px] text-muted-foreground">{w.bank_account?.account_name} · {w.bank_account?.account_number} · {new Date(w.created_at).toLocaleString()}</div>
                {w.failure_reason && <div className="text-[11px] text-destructive mt-0.5">{w.failure_reason}</div>}
              </div>
              <span className={`text-xs font-semibold capitalize ${color}`}>{w.status}</span>
            </div>
          );
        })}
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

function PendingEarnings() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const fetchFn = useServerFn(listMyPendingPayouts);
  const releaseOne = useServerFn(releaseMyPendingPayout);
  const releaseAll = useServerFn(releaseAllReleasable);

  const { data, isLoading } = useQuery({
    queryKey: ["pending-payouts"],
    queryFn: () => fetchFn(),
  });

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`pending-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "pending_payouts", filter: `seller_id=eq.${user.id}` },
        () => {
          qc.invalidateQueries({ queryKey: ["pending-payouts"] });
          qc.invalidateQueries({ queryKey: ["wallet-summary"] });
          qc.invalidateQueries({ queryKey: ["seller-stats"] });
        },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, qc]);

  const releaseMut = useMutation({
    mutationFn: (id: string) => releaseOne({ data: { id } }),
    onSuccess: () => {
      toast.success("Payout released to your wallet");
      qc.invalidateQueries({ queryKey: ["pending-payouts"] });
      qc.invalidateQueries({ queryKey: ["wallet-summary"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const releaseAllMut = useMutation({
    mutationFn: () => releaseAll(),
    onSuccess: (r: any) => {
      toast.success(`${r?.released ?? 0} payout(s) released to your wallet`);
      qc.invalidateQueries({ queryKey: ["pending-payouts"] });
      qc.invalidateQueries({ queryKey: ["wallet-summary"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = data?.rows ?? [];
  const holding = rows.filter((r: any) => r.status === "holding");
  const recentlyReleased = rows.filter((r: any) => r.status === "released").slice(0, 5);

  return (
    <div className="mt-6 bg-card rounded-2xl shadow-card overflow-hidden">
      <div className="p-5 border-b border-border flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h2 className="font-semibold flex items-center gap-2"><Hourglass size={16} /> Pending earnings</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Sale payouts held for 7 days before auto-release to your wallet.</p>
        </div>
        <div className="flex items-center gap-3 text-right">
          <div>
            <div className="text-[10px] text-muted-foreground uppercase tracking-wide">On hold</div>
            <div className="font-bold">{formatNaira((data?.pending_kobo ?? 0) / 100)}</div>
          </div>
          {(data?.releasable_kobo ?? 0) > 0 && (
            <button
              onClick={() => releaseAllMut.mutate()}
              disabled={releaseAllMut.isPending}
              className="rounded-full bg-primary text-primary-foreground px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {releaseAllMut.isPending ? <Loader2 size={12} className="animate-spin" /> : <Zap size={12} />}
              Release {formatNaira((data?.releasable_kobo ?? 0) / 100)} now
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="p-6 text-center text-xs text-muted-foreground"><Loader2 size={14} className="animate-spin inline mr-1" /> Loading…</div>
      ) : holding.length === 0 && recentlyReleased.length === 0 ? (
        <div className="p-8 text-center text-sm text-muted-foreground">
          No pending earnings. New sale payouts will appear here.
        </div>
      ) : (
        <div className="divide-y divide-border">
          {holding.map((p: any) => {
            const due = new Date(p.hold_until);
            const now = new Date();
            const ms = due.getTime() - now.getTime();
            const days = Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
            const readyNow = ms <= 0;
            return (
              <div key={p.id} className="p-4 flex items-center gap-3 flex-wrap">
                <div className="h-9 w-9 rounded-lg bg-primary-soft text-primary grid place-items-center">
                  <Hourglass size={14} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">
                    Order {p.orders?.order_code ?? p.order_id.slice(0, 8)}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {readyNow ? "Ready to release" : `Auto-releases in ${days} day${days === 1 ? "" : "s"} · ${due.toLocaleDateString()}`}
                  </div>
                </div>
                <div className="text-sm font-semibold text-success">+{formatNaira(Number(p.net_kobo) / 100)}</div>
                <button
                  onClick={() => releaseMut.mutate(p.id)}
                  disabled={releaseMut.isPending}
                  className="rounded-full border border-primary text-primary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-60"
                >
                  <Zap size={12} /> Release now
                </button>
              </div>
            );
          })}
          {recentlyReleased.length > 0 && (
            <div className="p-4 bg-muted/30">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-2">Recently released</div>
              <div className="space-y-1.5">
                {recentlyReleased.map((p: any) => (
                  <div key={p.id} className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 size={12} className="text-success" />
                      Order {p.orders?.order_code ?? p.order_id.slice(0, 8)} · {p.released_at ? new Date(p.released_at).toLocaleDateString() : ""}
                    </span>
                    <span className="font-medium text-success">+{formatNaira(Number(p.net_kobo) / 100)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
