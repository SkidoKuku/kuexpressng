import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getSiteSettings, adminUpdateSetting, DEFAULT_SETTINGS, type SiteSettings, type SettingKey } from "@/lib/settings.functions";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ImageIcon, Loader2, Save, Trash2, Upload } from "lucide-react";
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

const SIGNED_URL_TTL = 60 * 60 * 24 * 365 * 5;

async function uploadSiteAsset(folder: string, file: File): Promise<string> {
  if (!/^image\/(png|jpe?g|webp|svg\+xml)$/i.test(file.type)) throw new Error("PNG, JPG, WebP or SVG only");
  if (file.size > 8 * 1024 * 1024) throw new Error("Image must be under 8MB");
  const ext = file.name.split(".").pop()?.toLowerCase() || "png";
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("site-assets").upload(path, file, {
    cacheControl: "31536000", upsert: false, contentType: file.type,
  });
  if (error) throw error;
  const { data: signed } = await supabase.storage.from("site-assets").createSignedUrl(path, SIGNED_URL_TTL);
  if (!signed?.signedUrl) throw new Error("Could not sign URL");
  return signed.signedUrl;
}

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
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => { setPending(null); }, [value]);
  const preview = pending ?? value;

  async function handleFile(file: File) {
    setUploading(true);
    try {
      const url = await uploadSiteAsset(folder, file);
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
