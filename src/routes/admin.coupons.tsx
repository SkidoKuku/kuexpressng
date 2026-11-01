import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Dices, ImagePlus, Loader2, Megaphone, Pencil, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/kx/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { adminCouponUsage, adminDeleteCoupon, adminListCoupons, adminSaveCoupon } from "@/lib/bill-pricing.functions";
import { useBrandingUpload } from "@/hooks/use-branding-upload";
import { COUPON_SCOPES, describeCouponDiscount, generateCouponCode } from "@/lib/coupons.shared";

export const Route = createFileRoute("/admin/coupons")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Admin · Coupons — KuExpress" },
      { name: "description", content: "Create KuExpress coupon codes, set discounts, limits and expiry, and announce them with a pop-up." },
      { property: "og:title", content: "Admin · Coupons — KuExpress" },
      { property: "og:description", content: "Create KuExpress coupon codes, set discounts, limits and expiry, and announce them with a pop-up." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: CouponsPage,
});

type Coupon = {
  id: string; code: string; description: string | null; discount_type: "percent" | "fixed"; discount_value: number;
  service_scope: string | null; network_scope: string | null; min_spend_kobo: number; max_discount_kobo: number | null;
  usage_limit: number | null; per_user_limit: number; starts_at: string; expires_at: string | null; is_active: boolean;
  announce: boolean; notify_users: boolean; banner_title: string | null; banner_message: string | null; banner_image_url: string | null;
};

type Form = {
  id?: string; code: string; description: string; discount_type: "percent" | "fixed"; discount_value: string;
  service_scope: string; network_scope: string; min_spend: string; max_discount: string; usage_limit: string; per_user_limit: string;
  starts_at: string; expires_at: string; is_active: boolean; announce: boolean; notify_users: boolean;
  banner_title: string; banner_message: string; banner_image_url: string;
};

const toLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
const blank = (): Form => ({
  code: generateCouponCode(), description: "", discount_type: "percent", discount_value: "10", service_scope: "", network_scope: "",
  min_spend: "", max_discount: "", usage_limit: "", per_user_limit: "1",
  starts_at: toLocal(new Date().toISOString()), expires_at: toLocal(new Date(Date.now() + 7 * 864e5).toISOString()),
  is_active: true, announce: true, notify_users: true, banner_title: "", banner_message: "", banner_image_url: "",
});
const fromCoupon = (c: Coupon): Form => ({
  id: c.id, code: c.code, description: c.description ?? "", discount_type: c.discount_type,
  discount_value: String(c.discount_type === "fixed" ? Number(c.discount_value) / 100 : Number(c.discount_value)),
  service_scope: c.service_scope ?? "", network_scope: c.network_scope ?? "",
  min_spend: c.min_spend_kobo ? String(c.min_spend_kobo / 100) : "", max_discount: c.max_discount_kobo ? String(c.max_discount_kobo / 100) : "",
  usage_limit: c.usage_limit ? String(c.usage_limit) : "", per_user_limit: String(c.per_user_limit),
  starts_at: toLocal(c.starts_at), expires_at: toLocal(c.expires_at), is_active: c.is_active, announce: c.announce,
  notify_users: c.notify_users, banner_title: c.banner_title ?? "", banner_message: c.banner_message ?? "", banner_image_url: c.banner_image_url ?? "",
});

function CouponsPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListCoupons);
  const usageFn = useServerFn(adminCouponUsage);
  const saveFn = useServerFn(adminSaveCoupon);
  const deleteFn = useServerFn(adminDeleteCoupon);
  const upload = useBrandingUpload();
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const { data: coupons = [], isLoading } = useQuery({ queryKey: ["admin", "coupons"], queryFn: () => listFn() as Promise<Coupon[]> });
  const { data: usage = {} } = useQuery({ queryKey: ["admin", "coupon-usage"], queryFn: () => usageFn() });

  useEffect(() => {
    const ch = supabase.channel("admin-coupons")
      .on("postgres_changes", { event: "*", schema: "public", table: "bill_coupons" }, () => {
        qc.invalidateQueries({ queryKey: ["admin", "coupons"] });
      }).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const num = (v: string) => (v.trim() === "" ? null : Number(v));

  async function save() {
    if (!form) return;
    const value = Number(form.discount_value);
    if (!form.code.trim() || form.code.trim().length < 3) return toast.error("Enter a coupon code");
    if (!value || value <= 0) return toast.error("Enter the discount");
    if (form.discount_type === "percent" && value > 100) return toast.error("Percent discount can't exceed 100");
    if (form.expires_at && new Date(form.expires_at) <= new Date(form.starts_at)) return toast.error("Expiry must be after the start date");
    setSaving(true);
    try {
      await saveFn({ data: {
        id: form.id, code: form.code.trim().toUpperCase(), description: form.description || null,
        discount_type: form.discount_type, discount_value: form.discount_type === "fixed" ? Math.round(value * 100) : value,
        service_scope: (form.service_scope || null) as never, network_scope: form.network_scope || null,
        min_spend_kobo: Math.round((num(form.min_spend) ?? 0) * 100),
        max_discount_kobo: num(form.max_discount) ? Math.round(num(form.max_discount)! * 100) : null,
        usage_limit: num(form.usage_limit), per_user_limit: num(form.per_user_limit) ?? 1,
        starts_at: new Date(form.starts_at).toISOString(), expires_at: form.expires_at ? new Date(form.expires_at).toISOString() : null,
        is_active: form.is_active, announce: form.announce, notify_users: form.notify_users,
        banner_title: form.banner_title || null, banner_message: form.banner_message || null, banner_image_url: form.banner_image_url || null,
      } });
      toast.success(form.id ? "Coupon updated" : "Coupon created");
      setForm(null);
      qc.invalidateQueries({ queryKey: ["admin", "coupons"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Save failed"); }
    finally { setSaving(false); }
  }

  async function remove(c: Coupon) {
    if (!confirm(`Remove coupon ${c.code}?`)) return;
    try {
      const r = await deleteFn({ data: { id: c.id } });
      toast.success(r.deleted ? "Coupon deleted" : "Coupon has been used, so it was switched off instead");
      qc.invalidateQueries({ queryKey: ["admin", "coupons"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); }
  }

  async function onImage(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try { set("banner_image_url", await upload("banners", "coupons", file)); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Upload failed"); }
    finally { setUploading(false); }
  }

  const now = Date.now();
  return (
    <AppShell>
      <div className="mx-auto max-w-5xl px-4 pt-4 md:pt-8 pb-16">
        <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground mb-3"><ArrowLeft className="h-4 w-4" /> Admin</Link>
        <div className="flex items-end justify-between gap-3 mb-4">
          <div>
            <h1 className="text-2xl font-bold">Coupons</h1>
            <p className="text-sm text-muted-foreground">Discounts apply at payment only — coupon value can never be withdrawn as cash.</p>
          </div>
          <button onClick={() => setForm(blank())} className="inline-flex items-center gap-1 rounded-lg bg-primary text-primary-foreground px-3 py-2 text-sm font-semibold">
            <Plus className="h-4 w-4" /> New coupon
          </button>
        </div>

        {form && (
          <div className="rounded-2xl border bg-card p-4 mb-6 space-y-4">
            <h2 className="font-semibold">{form.id ? `Edit ${form.code}` : "New coupon"}</h2>
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Code">
                <div className="flex gap-2">
                  <input value={form.code} onChange={(e) => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))} className="inp flex-1 font-mono" aria-label="Coupon code" />
                  <button type="button" onClick={() => set("code", generateCouponCode())} className="rounded-lg border px-2" aria-label="Generate code"><Dices className="h-4 w-4" /></button>
                </div>
              </Field>
              <Field label="Discount type">
                <select value={form.discount_type} onChange={(e) => set("discount_type", e.target.value as "percent" | "fixed")} className="inp">
                  <option value="percent">Percent (%)</option><option value="fixed">Fixed amount (₦)</option>
                </select>
              </Field>
              <Field label={form.discount_type === "percent" ? "Discount %" : "Discount ₦"}>
                <input type="number" min={0} value={form.discount_value} onChange={(e) => set("discount_value", e.target.value)} className="inp" aria-label="Discount value" />
              </Field>
              <Field label="Works on">
                <select value={form.service_scope} onChange={(e) => set("service_scope", e.target.value)} className="inp">
                  <option value="">Everywhere</option>
                  {COUPON_SCOPES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </Field>
              <Field label="Only for provider (optional)">
                <input value={form.network_scope} onChange={(e) => set("network_scope", e.target.value)} placeholder="e.g. mtn, SportyBet" className="inp" />
              </Field>
              <Field label="Minimum spend ₦"><input type="number" min={0} value={form.min_spend} onChange={(e) => set("min_spend", e.target.value)} className="inp" /></Field>
              <Field label="Max discount ₦ (for %)"><input type="number" min={0} value={form.max_discount} onChange={(e) => set("max_discount", e.target.value)} className="inp" /></Field>
              <Field label="Total uses (blank = unlimited)"><input type="number" min={1} value={form.usage_limit} onChange={(e) => set("usage_limit", e.target.value)} className="inp" /></Field>
              <Field label="Uses per customer"><input type="number" min={1} value={form.per_user_limit} onChange={(e) => set("per_user_limit", e.target.value)} className="inp" /></Field>
              <Field label="Starts"><input type="datetime-local" value={form.starts_at} onChange={(e) => set("starts_at", e.target.value)} className="inp" /></Field>
              <Field label="Expires"><input type="datetime-local" value={form.expires_at} onChange={(e) => set("expires_at", e.target.value)} className="inp" /></Field>
              <Field label="Internal note"><input value={form.description} onChange={(e) => set("description", e.target.value)} className="inp" /></Field>
            </div>

            <div className="rounded-xl border p-3 space-y-3">
              <div className="flex flex-wrap gap-4 text-sm">
                <Toggle label="Active" checked={form.is_active} onChange={(v) => set("is_active", v)} />
                <Toggle label="Show pop-up announcement" checked={form.announce} onChange={(v) => set("announce", v)} />
                <Toggle label="Send notification to all users" checked={form.notify_users} onChange={(v) => set("notify_users", v)} />
              </div>
              {(form.announce || form.notify_users) && (
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label="Announcement title"><input value={form.banner_title} onChange={(e) => set("banner_title", e.target.value)} placeholder={`Save with ${form.code}`} className="inp" /></Field>
                  <Field label="Announcement message"><input value={form.banner_message} onChange={(e) => set("banner_message", e.target.value)} placeholder="Limited time only!" className="inp" /></Field>
                  <Field label="Banner image (optional)">
                    <label className="inp inline-flex items-center gap-2 cursor-pointer">
                      {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                      {form.banner_image_url ? "Replace image" : "Upload image"}
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => onImage(e.target.files?.[0])} />
                    </label>
                  </Field>
                  {form.banner_image_url && (
                    <div className="flex items-center gap-2">
                      <img src={form.banner_image_url} alt="" className="h-16 rounded-lg object-contain border" />
                      <button onClick={() => set("banner_image_url", "")} className="text-xs text-destructive">Remove</button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex gap-2 justify-end">
              <button onClick={() => setForm(null)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
              <button onClick={save} disabled={saving} className="rounded-lg bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold inline-flex items-center gap-1 disabled:opacity-50">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} {form.id ? "Save changes" : "Create coupon"}
              </button>
            </div>
          </div>
        )}

        {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : coupons.length === 0 ? (
          <p className="text-sm text-muted-foreground">No coupons yet. Create your first one.</p>
        ) : (
          <div className="space-y-2">
            {coupons.map((c) => {
              const expired = c.expires_at && new Date(c.expires_at).getTime() <= now;
              const u = usage[c.id];
              return (
                <div key={c.id} className="rounded-xl border bg-card p-3 flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-[200px]">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold">{c.code}</span>
                      <span className={`text-[10px] rounded-full px-2 py-0.5 ${!c.is_active ? "bg-muted text-muted-foreground" : expired ? "bg-destructive/10 text-destructive" : "bg-primary-soft text-primary"}`}>
                        {!c.is_active ? "Off" : expired ? "Expired" : "Live"}
                      </span>
                      {c.announce && <Megaphone className="h-3.5 w-3.5 text-accent" aria-label="Announced" />}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {describeCouponDiscount(c)} · {COUPON_SCOPES.find((s) => s.id === c.service_scope)?.label ?? "Everywhere"}
                      {c.expires_at && ` · until ${new Date(c.expires_at).toLocaleString()}`}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Used {u?.uses ?? 0}{c.usage_limit ? `/${c.usage_limit}` : ""} times · ₦{((u?.discount_kobo ?? 0) / 100).toLocaleString()} given
                    </p>
                  </div>
                  <button onClick={() => setForm(fromCoupon(c))} className="rounded-lg border px-3 py-1.5 text-sm inline-flex items-center gap-1"><Pencil className="h-3.5 w-3.5" /> Edit</button>
                  <button onClick={() => remove(c)} className="rounded-lg border px-3 py-1.5 text-sm text-destructive inline-flex items-center gap-1"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <style>{`.inp{width:100%;border-radius:.5rem;border:1px solid var(--border);background:var(--background);padding:.5rem .75rem;font-size:.875rem}`}</style>
    </AppShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-xs font-medium text-muted-foreground space-y-1"><span>{label}</span>{children}</label>;
}
function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="inline-flex items-center gap-2"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}</label>;
}
