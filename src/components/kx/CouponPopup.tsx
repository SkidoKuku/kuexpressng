import { useEffect, useMemo, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, TicketPercent, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { COUPON_SCOPES, describeCouponDiscount, rememberCoupon } from "@/lib/coupons.shared";

type Announced = {
  id: string; code: string; discount_type: string; discount_value: number; max_discount_kobo: number | null;
  min_spend_kobo: number; service_scope: string | null; expires_at: string | null; starts_at: string;
  banner_title: string | null; banner_message: string | null; banner_image_url: string | null; updated_at: string;
};

const DISMISSED = "kx-dismissed-coupons";
const readDismissed = (): string[] => { try { return JSON.parse(localStorage.getItem(DISMISSED) ?? "[]"); } catch { return []; } };

/** Closable ad-style pop-up announcing live coupons; updates in real time. */
export function CouponPopup() {
  const qc = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [dismissed, setDismissed] = useState<string[] | null>(null);

  useEffect(() => { setDismissed(readDismissed()); }, []);

  const { data: coupons = [] } = useQuery({
    queryKey: ["announced-coupons"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bill_coupons")
        .select("id,code,discount_type,discount_value,max_discount_kobo,min_spend_kobo,service_scope,expires_at,starts_at,banner_title,banner_message,banner_image_url,updated_at")
        .eq("announce", true).eq("is_active", true)
        .order("created_at", { ascending: false }).limit(5);
      if (error) throw error;
      return (data ?? []) as Announced[];
    },
    staleTime: 60_000,
  });

  useEffect(() => {
    const ch = supabase.channel("coupon-announcements")
      .on("postgres_changes", { event: "*", schema: "public", table: "bill_coupons" }, () => {
        qc.invalidateQueries({ queryKey: ["announced-coupons"] });
      }).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);

  const current = useMemo(() => {
    if (!dismissed) return null;
    const now = Date.now();
    // Dismissal is per coupon version, so an edited announcement shows again.
    return coupons.find((c) =>
      new Date(c.starts_at).getTime() <= now &&
      (!c.expires_at || new Date(c.expires_at).getTime() > now) &&
      !dismissed.includes(`${c.id}:${c.updated_at}`)) ?? null;
  }, [coupons, dismissed]);

  if (!current || pathname.startsWith("/admin") || pathname.startsWith("/auth")) return null;

  const close = () => {
    const next = [...(dismissed ?? []), `${current.id}:${current.updated_at}`].slice(-50);
    localStorage.setItem(DISMISSED, JSON.stringify(next));
    setDismissed(next);
  };
  const places = current.service_scope ? COUPON_SCOPES.filter((s) => s.id === current.service_scope) : COUPON_SCOPES;
  const use = () => { rememberCoupon(current.code); close(); };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/50 p-4 animate-in fade-in" role="dialog" aria-modal="true" aria-label="Coupon announcement">
      <div className="relative w-full max-w-sm overflow-hidden rounded-3xl bg-card shadow-card">
        <button onClick={close} aria-label="Close coupon announcement"
          className="absolute right-3 top-3 z-10 h-8 w-8 grid place-items-center rounded-full bg-background/90 shadow-soft">
          <X size={16} />
        </button>
        {current.banner_image_url ? (
          <img src={current.banner_image_url} alt="" className="w-full max-h-48 object-contain bg-muted" />
        ) : (
          <div className="h-28 bg-primary grid place-items-center text-primary-foreground"><TicketPercent size={48} /></div>
        )}
        <div className="p-5 text-center">
          <h2 className="text-lg font-bold">{current.banner_title || `${describeCouponDiscount(current)} with ${current.code}`}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {current.banner_message || `Use this code when you pay.`}
            {current.min_spend_kobo > 0 && ` Min. spend ₦${(current.min_spend_kobo / 100).toLocaleString()}.`}
            {current.expires_at && ` Ends ${new Date(current.expires_at).toLocaleDateString()}.`}
          </p>
          <button
            onClick={() => { navigator.clipboard?.writeText(current.code); toast.success("Coupon code copied"); }}
            className="mt-3 inline-flex items-center gap-2 rounded-xl border-2 border-dashed border-primary px-4 py-2 font-mono text-lg font-bold text-primary">
            {current.code} <Copy size={14} />
          </button>
          <p className="mt-4 mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Use it on</p>
          <div className="flex flex-wrap justify-center gap-2">
            {places.map((p) => (
              <Link key={p.id} to={p.to} search={p.service ? { service: p.service } : undefined} onClick={use}
                className="rounded-full bg-primary-soft text-primary px-3 py-1.5 text-xs font-semibold">
                {p.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
