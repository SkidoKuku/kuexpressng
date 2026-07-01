import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import {
  adminListProducts,
  adminUpsertProduct,
  adminDeleteProduct,
  adminListCategories,
  adminGetOfficialVendor,
} from "@/lib/admin.functions";
import { formatNaira } from "@/lib/mock-data";
import { useState } from "react";
import { BadgeCheck, Plus, Pencil, Trash2, ShieldCheck, ArrowLeft } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/products")({
  ssr: false,
  head: () => ({ meta: [{ title: "Admin · Products — KuExpress", name: "robots", content: "noindex,nofollow" }] }),
  beforeLoad: async () => {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw redirect({ to: "/auth" });
    const { data: ok } = await supabase.rpc("has_role", { _user_id: userRes.user.id, _role: "admin" });
    if (!ok) throw redirect({ to: "/" });
  },
  component: AdminProductsPage,
});

type ProductRow = {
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

function AdminProductsPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListProducts);
  const catsFn = useServerFn(adminListCategories);
  const vendorFn = useServerFn(adminGetOfficialVendor);
  const upsertFn = useServerFn(adminUpsertProduct);
  const deleteFn = useServerFn(adminDeleteProduct);

  const { data: vendor } = useQuery({ queryKey: ["admin", "official-vendor"], queryFn: () => vendorFn() });
  const { data: products = [], isLoading } = useQuery({ queryKey: ["admin", "products"], queryFn: () => listFn() });
  const { data: categories = [] } = useQuery({ queryKey: ["admin", "categories"], queryFn: () => catsFn() });

  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [open, setOpen] = useState(false);

  const upsert = useMutation({
    mutationFn: (data: any) => upsertFn({ data }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "products"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      toast.success(editing ? "Product updated" : "Product created");
      setOpen(false); setEditing(null);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "products"] });
      toast.success("Product deleted");
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8 pb-16">
        <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
          <ArrowLeft size={14} /> Admin overview
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
              Official Store Products
            </h1>
            {vendor && (
              <div className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                <ShieldCheck size={16} className="text-primary" />
                {vendor.name}
                <BadgeCheck size={16} className="text-blue-600 fill-blue-100" />
                <span className="text-xs font-normal text-muted-foreground">· verified</span>
              </div>
            )}
          </div>
          <button
            onClick={() => { setEditing(null); setOpen(true); }}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold"
          >
            <Plus size={16} /> New product
          </button>
        </div>

        <div className="mt-6 bg-card rounded-2xl shadow-card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3">Product</th>
                <th className="text-left px-4 py-3">Category</th>
                <th className="text-right px-4 py-3">Price</th>
                <th className="text-right px-4 py-3">Stock</th>
                <th className="text-right px-4 py-3">Sold</th>
                <th className="text-center px-4 py-3">Active</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <tr><td colSpan={7} className="text-center py-10 text-muted-foreground">Loading…</td></tr>}
              {!isLoading && products.length === 0 && (
                <tr><td colSpan={7} className="text-center py-10 text-muted-foreground">No products yet. Click "New product" to add one.</td></tr>
              )}
              {products.map((p: any) => (
                <tr key={p.id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{p.emoji}</span>
                      <div>
                        <div className="font-medium">{p.name}</div>
                        <div className="text-xs text-muted-foreground line-clamp-1">{p.description}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{p.category_slug}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatNaira(p.price_kobo / 100)}</td>
                  <td className="px-4 py-3 text-right">{p.stock}</td>
                  <td className="px-4 py-3 text-right">{p.sold}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${p.is_active ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>
                      {p.is_active ? "Live" : "Off"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1">
                      <button onClick={() => { setEditing(p); setOpen(true); }} className="p-2 rounded-lg hover:bg-muted"><Pencil size={14} /></button>
                      <button
                        onClick={() => confirm(`Delete "${p.name}"?`) && del.mutate(p.id)}
                        className="p-2 rounded-lg hover:bg-destructive/10 text-destructive"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {open && (
        <ProductDialog
          initial={editing}
          categories={categories}
          onClose={() => { setOpen(false); setEditing(null); }}
          onSubmit={(payload) => upsert.mutate(payload)}
          submitting={upsert.isPending}
        />
      )}
    </AppShell>
  );
}

function ProductDialog({
  initial, categories, onClose, onSubmit, submitting,
}: {
  initial: ProductRow | null;
  categories: { slug: string; name: string; emoji: string }[];
  onClose: () => void;
  onSubmit: (p: any) => void;
  submitting: boolean;
}) {
  const [form, setForm] = useState({
    id: initial?.id,
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    category_slug: initial?.category_slug ?? categories[0]?.slug ?? "",
    price_naira: initial ? Math.round(initial.price_kobo / 100) : 0,
    old_price_naira: initial?.old_price_kobo ? Math.round(initial.old_price_kobo / 100) : "",
    stock: initial?.stock ?? 10,
    emoji: initial?.emoji ?? "📦",
    image_url: initial?.image_url ?? "",
    is_active: initial?.is_active ?? true,
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-elevated w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold mb-4">{initial ? "Edit product" : "New product"}</h2>
        <div className="grid gap-3 text-sm">
          <label className="grid gap-1">
            <span className="text-xs font-semibold text-muted-foreground">Name</span>
            <input className="border rounded-lg px-3 py-2" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label className="grid gap-1">
            <span className="text-xs font-semibold text-muted-foreground">Description</span>
            <textarea rows={3} className="border rounded-lg px-3 py-2" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1">
              <span className="text-xs font-semibold text-muted-foreground">Category</span>
              <select className="border rounded-lg px-3 py-2 bg-background" value={form.category_slug} onChange={(e) => setForm({ ...form, category_slug: e.target.value })}>
                {categories.map((c) => <option key={c.slug} value={c.slug}>{c.emoji} {c.name}</option>)}
              </select>
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold text-muted-foreground">Emoji</span>
              <input className="border rounded-lg px-3 py-2" value={form.emoji} onChange={(e) => setForm({ ...form, emoji: e.target.value })} />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="grid gap-1">
              <span className="text-xs font-semibold text-muted-foreground">Price (₦)</span>
              <input type="number" className="border rounded-lg px-3 py-2" value={form.price_naira} onChange={(e) => setForm({ ...form, price_naira: Number(e.target.value) })} />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold text-muted-foreground">Old price (₦)</span>
              <input type="number" className="border rounded-lg px-3 py-2" value={form.old_price_naira} onChange={(e) => setForm({ ...form, old_price_naira: e.target.value as any })} />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold text-muted-foreground">Stock</span>
              <input type="number" className="border rounded-lg px-3 py-2" value={form.stock} onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })} />
            </label>
          </div>
          <label className="grid gap-1">
            <span className="text-xs font-semibold text-muted-foreground">Image URL (optional)</span>
            <input className="border rounded-lg px-3 py-2" value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} placeholder="https://…" />
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
            <span>Active (visible in marketplace)</span>
          </label>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button className="px-4 py-2 rounded-lg text-sm" onClick={onClose}>Cancel</button>
          <button
            disabled={submitting}
            className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50"
            onClick={() => {
              const payload: any = {
                ...form,
                old_price_naira: form.old_price_naira ? Number(form.old_price_naira) : null,
                image_url: form.image_url || null,
                description: form.description || null,
              };
              if (!payload.id) delete payload.id;
              onSubmit(payload);
            }}
          >
            {submitting ? "Saving…" : initial ? "Save changes" : "Create product"}
          </button>
        </div>
      </div>
    </div>
  );
}
