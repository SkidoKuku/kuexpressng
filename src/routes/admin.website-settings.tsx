import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getSiteSettings, adminUpdateSetting, DEFAULT_SETTINGS, type SiteSettings, type SettingKey } from "@/lib/settings.functions";
import { adminListBanners, adminUpsertBanner, adminDeleteBanner } from "@/lib/banners.functions";
import { useBrandingUpload } from "@/hooks/use-branding-upload";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ImageIcon, Loader2, Plus, Save, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/website-settings")({
  ssr: false,
  head: () => ({ meta: [{ title: "Admin · Website Settings — KuExpress" }, { name: "robots", content: "noindex,nofollow" }] }),
  beforeLoad: async () => {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw redirect({ to: "/auth" });
    const { data: ok } = await supabase.rpc("has_role", { _user_id: userRes.user.id, _role: "admin" });
    if (!ok) throw redirect({ to: "/" });
  },
  component: WebsiteSettingsPage,
});

function WebsiteSettingsPage() {
  const qc = useQueryClient();
  const getFn = useServerFn(getSiteSettings);
  const saveFn = useServerFn(adminUpdateSetting);
  const { data: settings, isLoading } = useQuery({ queryKey: ["site-settings"], queryFn: () => getFn() });

  const save = useMutation({
    mutationFn: (p: { key: SettingKey; value: Record<string, any> }) => saveFn({ data: p }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["site-settings"] });
      toast.success("Settings saved");
    },
    onError: (e: any) => toast.error(e.message || "Could not save"),
  });

  const s: SiteSettings = settings ?? DEFAULT_SETTINGS;

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 pt-4 md:pt-8 pb-16">
        <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
          <ArrowLeft size={14} /> Admin overview
        </Link>
        <h1 className="text-2xl md:text-3xl font-bold">Website Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Central place for branding, homepage assets, contact details, social links and general site options.
        </p>

        {isLoading ? (
          <div className="mt-10 text-center text-sm text-muted-foreground">Loading…</div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* BRANDING */}
            <Card title="Branding" desc="The logo used in the header across the whole platform.">
              <ImageField
                label="Website logo"
                folder="logo"
                value={s.branding.logo_url}
                previewClass="h-20 w-auto object-contain"
                onSave={(url) => save.mutate({ key: "branding", value: { logo_url: url } })}
                saving={save.isPending}
              />
            </Card>

            {/* HOMEPAGE */}
            <Card title="Homepage" desc="Hero banner shown at the top of the homepage, under the search bar.">
              <ImageField
                label="Hero banner"
                folder="hero"
                value={s.homepage.hero_banner_url}
                previewClass="w-full h-auto rounded-2xl"
                onSave={(url) => save.mutate({ key: "homepage", value: { hero_banner_url: url } })}
                saving={save.isPending}
              />
              <FieldGroup
                fields={[{ name: "hero_banner_link", label: "Hero click-through URL (optional)", placeholder: "https://…" }]}
                values={s.homepage as any}
                onSubmit={(v) => save.mutate({ key: "homepage", value: v })}
                saving={save.isPending}
              />
            </Card>

            {/* PROMOTIONAL BANNERS */}
            <Card title="Promotional Banners" desc="Auto-swiping carousels on the homepage and shop page. Whole images are shown without cropping.">
              <BannerManager />
            </Card>

            {/* CAROUSEL BEHAVIOUR */}
            <Card title="Carousel Settings" desc="Autoplay, timing, manual swipe and how banner images fit their frame.">
              <FieldGroup
                fields={[
                  { name: "autoplay", label: "Autoplay banners", checkbox: true },
                  { name: "interval_ms", label: "Slide interval (milliseconds)", type: "number", placeholder: "4000" },
                  { name: "manual_swipe", label: "Allow manual swipe / drag", checkbox: true },
                  { name: "fit", label: "Image fit — 'contain' (full image, no cropping) or 'cover' (fill frame)", placeholder: "contain" },
                ]}
                values={s.carousel as any}
                onSubmit={(v) =>
                  save.mutate({
                    key: "carousel",
                    value: {
                      autoplay: !!v.autoplay,
                      manual_swipe: !!v.manual_swipe,
                      interval_ms: Math.max(1500, Number(v.interval_ms) || 4000),
                      fit: String(v.fit).trim().toLowerCase() === "cover" ? "cover" : "contain",
                    },
                  })
                }
                saving={save.isPending}
              />
            </Card>


            {/* CONTACT */}
            <Card title="Contact Information" desc="Shown in the footer and anywhere contact details appear.">
              <FieldGroup
                fields={[
                  { name: "business_name", label: "Business name" },
                  { name: "support_email", label: "Support email", type: "email" },
                  { name: "phone", label: "Phone number" },
                  { name: "address", label: "Office address", textarea: true },
                ]}
                values={s.contact as any}
                onSubmit={(v) => save.mutate({ key: "contact", value: v })}
                saving={save.isPending}
              />
            </Card>

            {/* SOCIAL */}
            <Card title="Social Media" desc="Leave a field empty to hide that network across the website.">
              <FieldGroup
                fields={[
                  { name: "facebook", label: "Facebook", placeholder: "https://facebook.com/…" },
                  { name: "instagram", label: "Instagram", placeholder: "https://instagram.com/…" },
                  { name: "x", label: "X (Twitter)", placeholder: "https://x.com/…" },
                  { name: "tiktok", label: "TikTok", placeholder: "https://tiktok.com/@…" },
                  { name: "linkedin", label: "LinkedIn", placeholder: "https://linkedin.com/company/…" },
                  { name: "youtube", label: "YouTube", placeholder: "https://youtube.com/@…" },
                  { name: "whatsapp", label: "WhatsApp", placeholder: "https://wa.me/234…" },
                ]}
                values={s.social as any}
                onSubmit={(v) => save.mutate({ key: "social", value: v })}
                saving={save.isPending}
              />
            </Card>

            {/* GENERAL */}
            <Card title="General Settings" desc="Site-wide text and options. New settings can be added here over time.">
              <FieldGroup
                fields={[
                  { name: "website_name", label: "Website name" },
                  { name: "website_description", label: "Website description", textarea: true },
                  { name: "copyright_text", label: "Copyright text", placeholder: "© KuExpress. All rights reserved." },
                  { name: "footer_text", label: "Footer text", textarea: true },
                  { name: "default_currency", label: "Default currency", placeholder: "NGN" },
                  { name: "maintenance_mode", label: "Maintenance mode (reserved for future use)", checkbox: true },
                ]}
                values={s.general as any}
                onSubmit={(v) => save.mutate({ key: "general", value: v })}
                saving={save.isPending}
              />
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}

function Card({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <section className="bg-card rounded-2xl p-5 shadow-card">
      <h2 className="font-semibold text-lg">{title}</h2>
      <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
      <div className="mt-4 space-y-5">{children}</div>
    </section>
  );
}

function ImageField({
  label, folder, value, previewClass, onSave, saving,
}: {
  label: string;
  folder: string;
  value: string | null;
  previewClass: string;
  onSave: (url: string | null) => void;
  saving: boolean;
}) {
  const uploadImage = useBrandingUpload();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => { setPending(null); }, [value]);
  const preview = pending ?? value;

  async function handleFile(file: File) {
    setUploading(true);
    try {
      const url = await uploadImage("site-assets", folder, file);
      setPending(url);
      toast.success("Uploaded — preview below, then Save to publish");
    } catch (e: any) {
      toast.error(e.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      <div className="text-sm font-medium">{label}</div>
      <div className="mt-2 rounded-xl border border-dashed p-4 bg-muted/40">
        {preview ? (
          <div className="bg-white rounded-xl p-3 grid place-items-center overflow-hidden">
            <img src={preview} alt={`${label} preview`} className={previewClass} />
          </div>
        ) : (
          <div className="h-24 grid place-items-center text-xs text-muted-foreground gap-1">
            <ImageIcon size={18} /> No image set — the built-in default is used
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }}
      />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-full bg-muted px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
          {uploading ? "Uploading…" : value ? "Replace image" : "Upload image"}
        </button>
        {pending && (
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave(pending)}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            <Save size={14} /> Save
          </button>
        )}
        {pending && (
          <button type="button" onClick={() => setPending(null)} className="text-xs text-muted-foreground underline">
            Discard
          </button>
        )}
        {value && !pending && (
          <button
            type="button"
            disabled={saving}
            onClick={() => { if (confirm(`Delete the current ${label.toLowerCase()}?`)) onSave(null); }}
            className="inline-flex items-center gap-1.5 rounded-full bg-destructive/10 text-destructive px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            <Trash2 size={14} /> Delete
          </button>
        )}
      </div>
    </div>
  );
}

type Field = {
  name: string; label: string; type?: string; placeholder?: string;
  textarea?: boolean; checkbox?: boolean;
};

function FieldGroup({
  fields, values, onSubmit, saving,
}: {
  fields: Field[];
  values: Record<string, any>;
  onSubmit: (v: Record<string, any>) => void;
  saving: boolean;
}) {
  const [form, setForm] = useState<Record<string, any>>(values);
  useEffect(() => { setForm(values); }, [JSON.stringify(values)]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const payload: Record<string, any> = {};
        for (const f of fields) payload[f.name] = f.checkbox ? !!form[f.name] : (form[f.name] ?? "");
        onSubmit(payload);
      }}
      className="space-y-3"
    >
      <div className="grid sm:grid-cols-2 gap-3">
        {fields.map((f) => (
          <label key={f.name} className={`block text-xs ${f.textarea ? "sm:col-span-2" : ""}`}>
            <span className="font-medium">{f.label}</span>
            {f.checkbox ? (
              <div className="mt-1.5">
                <input
                  type="checkbox"
                  checked={!!form[f.name]}
                  onChange={(e) => setForm((p) => ({ ...p, [f.name]: e.target.checked }))}
                  className="h-4 w-4 align-middle"
                />
              </div>
            ) : f.textarea ? (
              <textarea
                rows={3}
                value={form[f.name] ?? ""}
                placeholder={f.placeholder}
                onChange={(e) => setForm((p) => ({ ...p, [f.name]: e.target.value }))}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm bg-background"
              />
            ) : (
              <input
                type={f.type ?? "text"}
                value={form[f.name] ?? ""}
                placeholder={f.placeholder}
                onChange={(e) => setForm((p) => ({ ...p, [f.name]: e.target.value }))}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm bg-background"
              />
            )}
          </label>
        ))}
      </div>
      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold disabled:opacity-50"
      >
        {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save changes
      </button>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Promotional banners — relocated here from the old /admin/banners page */
/* ------------------------------------------------------------------ */

const BANNER_SLOTS: { key: "home_promo" | "home_partners" | "shop_promo"; label: string; hint: string; max: number }[] = [
  { key: "home_promo", label: "Home · Promotions", hint: "Between Shop by categories and Featured products", max: 8 },
  { key: "home_partners", label: "Home · Partners", hint: "Between Popular services and Top vendors", max: 5 },
  { key: "shop_promo", label: "Shop · Promotions", hint: "Under categories on the marketplace page", max: 8 },
];

type BannerRow = {
  id: string; slot: string; image_url: string; link_url: string | null;
  sort_order: number; is_active: boolean; created_at: string;
};

function BannerManager() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListBanners);
  const upsertFn = useServerFn(adminUpsertBanner);
  const delFn = useServerFn(adminDeleteBanner);
  const { data: banners = [], isLoading } = useQuery({ queryKey: ["admin", "banners"], queryFn: () => listFn() });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["admin", "banners"] });
    qc.invalidateQueries({ queryKey: ["banners"] });
  };

  const upsert = useMutation({
    mutationFn: (data: any) => upsertFn({ data }),
    onSuccess: invalidate,
    onError: (e: any) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => { invalidate(); toast.success("Banner deleted"); },
    onError: (e: any) => toast.error(e.message),
  });

  if (isLoading) return <div className="text-sm text-muted-foreground">Loading banners…</div>;

  return (
    <div className="space-y-7">
      {BANNER_SLOTS.map((s) => {
        const rows = (banners as BannerRow[]).filter((b) => b.slot === s.key);
        return (
          <div key={s.key}>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
              <div>
                <h3 className="font-semibold">{s.label}</h3>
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {rows.map((b, idx) => (
                  <div key={b.id} className="rounded-xl overflow-hidden border bg-card">
                    <div className="aspect-[16/6] w-full overflow-hidden bg-muted grid place-items-center">
                      <img src={b.image_url} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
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
                        className="w-full border rounded px-2 py-1 bg-background"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1">
                          <button
                            disabled={idx === 0}
                            aria-label="Move banner up"
                            onClick={() => {
                              const prev = rows[idx - 1];
                              upsert.mutate({ id: b.id, slot: b.slot, image_url: b.image_url, link_url: b.link_url, sort_order: prev.sort_order, is_active: b.is_active });
                              upsert.mutate({ id: prev.id, slot: prev.slot, image_url: prev.image_url, link_url: prev.link_url, sort_order: b.sort_order, is_active: prev.is_active });
                            }}
                            className="px-2 py-1 rounded bg-muted disabled:opacity-40"
                          >↑</button>
                          <button
                            disabled={idx === rows.length - 1}
                            aria-label="Move banner down"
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
                          onClick={() => { if (confirm("Delete this banner?")) del.mutate(b.id); }}
                          className="text-destructive inline-flex items-center gap-1"
                        ><Trash2 size={12} /> Delete</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function AddBanner({ slot, disabled, onCreate, submitting }: {
  slot: "home_promo" | "home_partners" | "shop_promo";
  disabled: boolean;
  onCreate: (p: { slot: string; image_url: string; link_url: string | null; is_active: boolean }) => void;
  submitting: boolean;
}) {
  const uploadImage = useBrandingUpload();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  async function handleFile(file: File) {
    setUploading(true);
    try {
      const url = await uploadImage("banners", slot, file);
      onCreate({ slot, image_url: url, link_url: null, is_active: true });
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
        type="button"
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
