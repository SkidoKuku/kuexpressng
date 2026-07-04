import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListBanners, adminUpsertBanner, adminDeleteBanner } from "@/lib/banners.functions";
import { useRef, useState } from "react";
import { ArrowLeft, Loader2, Plus, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/banners")({
  ssr: false,
  head: () => ({ meta: [{ title: "Admin · Banners — KuExpress", name: "robots", content: "noindex,nofollow" }] }),
  beforeLoad: async () => {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw redirect({ to: "/auth" });
    const { data: ok } = await supabase.rpc("has_role", { _user_id: userRes.user.id, _role: "admin" });
    if (!ok) throw redirect({ to: "/" });
  },
  component: AdminBannersPage,
});

const SLOTS: { key: "home_promo" | "home_partners" | "shop_promo"; label: string; hint: string; max: number }[] = [
  { key: "home_promo", label: "Home · Promotions", hint: "Between Shop by categories and Featured products", max: 8 },
  { key: "home_partners", label: "Home · Partners", hint: "Between Popular services and Top vendors", max: 5 },
  { key: "shop_promo", label: "Shop · Promotions", hint: "Under categories on the marketplace page", max: 8 },
];

type Row = {
  id: string; slot: string; image_url: string; link_url: string | null;
  sort_order: number; is_active: boolean; created_at: string;
};

function AdminBannersPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListBanners);
  const upsertFn = useServerFn(adminUpsertBanner);
  const delFn = useServerFn(adminDeleteBanner);
  const { data: banners = [], isLoading } = useQuery({ queryKey: ["admin", "banners"], queryFn: () => listFn() });

  const upsert = useMutation({
    mutationFn: (data: any) => upsertFn({ data }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "banners"] });
      qc.invalidateQueries({ queryKey: ["banners"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "banners"] });
      qc.invalidateQueries({ queryKey: ["banners"] });
      toast.success("Banner deleted");
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8 pb-16">
        <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
          <ArrowLeft size={14} /> Admin overview
        </Link>
        <h1 className="text-2xl md:text-3xl font-bold">Promotional Banners</h1>
        <p className="text-sm text-muted-foreground mt-1">Upload images for the auto-swiping carousels. Use consistent aspect ratios for a uniform look.</p>

        {isLoading && <div className="mt-10 text-center text-sm text-muted-foreground">Loading…</div>}

        <div className="mt-6 space-y-8">
          {SLOTS.map((s) => {
            const rows = (banners as Row[]).filter((b) => b.slot === s.key);
            return (
              <section key={s.key} className="bg-card rounded-2xl p-5 shadow-card">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                  <div>
                    <h2 className="font-semibold text-lg">{s.label}</h2>
                    <p className="text-xs text-muted-foreground">{s.hint} · up to {s.max} images</p>
                  </div>
                  <AddBanner
                    slot={s.key}
                    disabled={rows.length >= s.max}
                    onCreate={(payload) => upsert.mutate({ ...payload, sort_order: rows.length })}
                    submitting={upsert.isPending}
                  />
                </div>

                {rows.length === 0 ? (
                  <div className="text-center py-8 text-sm text-muted-foreground border border-dashed rounded-xl">
                    No banners yet. Upload one to activate this carousel.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {rows.map((b, idx) => (
                      <div key={b.id} className="rounded-xl overflow-hidden border">
                        <div className="aspect-[16/6] bg-muted">
                          <img src={b.image_url} alt="" className="w-full h-full object-cover" />
                        </div>
                        <div className="p-3 space-y-2 text-xs">
                          <input
                            type="url"
                            placeholder="Optional click-through URL"
                            defaultValue={b.link_url ?? ""}
                            onBlur={(e) => {
                              const v = e.target.value.trim();
                              if ((b.link_url ?? "") !== v) upsert.mutate({ id: b.id, slot: b.slot, image_url: b.image_url, link_url: v || null, sort_order: b.sort_order, is_active: b.is_active });
                            }}
                            className="w-full border rounded px-2 py-1"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <div className="inline-flex items-center gap-1">
                              <button
                                disabled={idx === 0}
                                onClick={() => {
                                  const prev = rows[idx - 1];
                                  upsert.mutate({ id: b.id, slot: b.slot, image_url: b.image_url, link_url: b.link_url, sort_order: prev.sort_order, is_active: b.is_active });
                                  upsert.mutate({ id: prev.id, slot: prev.slot, image_url: prev.image_url, link_url: prev.link_url, sort_order: b.sort_order, is_active: prev.is_active });
                                }}
                                className="px-2 py-1 rounded bg-muted disabled:opacity-40"
                              >↑</button>
                              <button
                                disabled={idx === rows.length - 1}
                                onClick={() => {
                                  const next = rows[idx + 1];
                                  upsert.mutate({ id: b.id, slot: b.slot, image_url: b.image_url, link_url: b.link_url, sort_order: next.sort_order, is_active: b.is_active });
                                  upsert.mutate({ id: next.id, slot: next.slot, image_url: next.image_url, link_url: next.link_url, sort_order: b.sort_order, is_active: next.is_active });
                                }}
                                className="px-2 py-1 rounded bg-muted disabled:opacity-40"
                              >↓</button>
                            </div>
                            <label className="inline-flex items-center gap-1">
                              <input
                                type="checkbox"
                                checked={b.is_active}
                                onChange={(e) => upsert.mutate({ id: b.id, slot: b.slot, image_url: b.image_url, link_url: b.link_url, sort_order: b.sort_order, is_active: e.target.checked })}
                              />
                              <span>Active</span>
                            </label>
                            <button
                              onClick={() => confirm("Delete this banner?") && del.mutate(b.id)}
                              className="text-destructive inline-flex items-center gap-1"
                            ><Trash2 size={12} /> Delete</button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}

function AddBanner({ slot, disabled, onCreate, submitting }: {
  slot: "home_promo" | "home_partners" | "shop_promo";
  disabled: boolean;
  onCreate: (p: { slot: string; image_url: string; link_url: string | null; is_active: boolean }) => void;
  submitting: boolean;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  async function handleFile(file: File) {
    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) return toast.error("PNG, JPG or WebP only");
    if (file.size > 8 * 1024 * 1024) return toast.error("Image must be under 8MB");
    setUploading(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${slot}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("banners").upload(path, file, {
        cacheControl: "31536000", upsert: false, contentType: file.type,
      });
      if (error) throw error;
      const { data: signed } = await supabase.storage.from("banners").createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
      if (!signed?.signedUrl) throw new Error("Could not sign URL");
      onCreate({ slot, image_url: signed.signedUrl, link_url: null, is_active: true });
      toast.success("Banner uploaded");
    } catch (e: any) {
      toast.error(e.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }} />
      <button
        disabled={disabled || uploading || submitting}
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold disabled:opacity-50"
      >
        {uploading ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
        {uploading ? "Uploading…" : "Add banner"}
      </button>
    </div>
  );
}
