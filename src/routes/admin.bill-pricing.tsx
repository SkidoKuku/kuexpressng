import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Plus, RefreshCw, Save } from "lucide-react";
import { AppShell } from "@/components/kx/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { adminListBillPricing, adminSaveBillPricing, adminSyncDataPricing } from "@/lib/bill-pricing.functions";

export const Route = createFileRoute("/admin/bill-pricing")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Admin · Bill Pricing — KuExpress" },
      { name: "description", content: "Edit KuExpress data prices, airtime presets and network discounts." },
      { property: "og:title", content: "Admin · Bill Pricing — KuExpress" },
      { property: "og:description", content: "Edit KuExpress data prices, airtime presets and network discounts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: BillPricingPage,
});

type Row = {
  id: string; service: "airtime" | "data" | "electricity"; network: string; plan_code: string | null;
  label: string; size_label: string | null; validity_label: string | null;
  preset_amount_kobo: number | null; cost_price_kobo: number | null; sell_price_kobo: number | null;
  discount_percent: number; min_amount_kobo: number | null; max_amount_kobo: number | null;
  is_active: boolean; sort_order: number;
};

const NETWORKS = ["mtn", "airtel", "glo", "9mobile"] as const;
const naira = (k: number | null) => (k == null ? "" : String(k / 100));
const kobo = (v: string) => (v.trim() === "" ? null : Math.round(Number(v) * 100));

function BillPricingPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListBillPricing);
  const saveFn = useServerFn(adminSaveBillPricing);
  const syncFn = useServerFn(adminSyncDataPricing);
  const [service, setService] = useState<"data" | "airtime">("data");
  const [network, setNetwork] = useState<(typeof NETWORKS)[number]>("mtn");
  const [search, setSearch] = useState("");
  const [syncing, setSyncing] = useState(false);
  const key = ["admin", "bill-pricing", service, network];

  const { data: rows = [], isLoading } = useQuery({
    queryKey: key,
    queryFn: () => listFn({ data: { service, network } }) as Promise<Row[]>,
  });

  useEffect(() => {
    const ch = supabase
      .channel("admin-bill-pricing")
      .on("postgres_changes", { event: "*", schema: "public", table: "bill_pricing" }, () => {
        qc.invalidateQueries({ queryKey: ["admin", "bill-pricing"] });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);

  const filtered = useMemo(
    () => rows.filter((r) => !search || r.label.toLowerCase().includes(search.toLowerCase())),
    [rows, search],
  );

  async function save(r: Row) {
    try {
      await saveFn({ data: {
        id: r.id, service: r.service, network: r.network, plan_code: r.plan_code, label: r.label,
        size_label: r.size_label, validity_label: r.validity_label, preset_amount_kobo: r.preset_amount_kobo,
        cost_price_kobo: r.cost_price_kobo, sell_price_kobo: r.sell_price_kobo,
        discount_percent: Number(r.discount_percent), min_amount_kobo: r.min_amount_kobo,
        max_amount_kobo: r.max_amount_kobo, is_active: r.is_active, sort_order: r.sort_order,
      } });
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["admin", "bill-pricing"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Save failed"); }
  }

  async function addPreset() {
    const v = prompt("Airtime preset amount (₦)");
    if (!v) return;
    const amt = kobo(v);
    if (!amt || amt <= 0) return toast.error("Invalid amount");
    try {
      await saveFn({ data: { service: "airtime", network, label: `₦${v}`, preset_amount_kobo: amt,
        sell_price_kobo: amt, discount_percent: 0, is_active: true, sort_order: rows.length } });
      toast.success("Preset added");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); }
  }

  async function sync() {
    setSyncing(true);
    try {
      const res = await syncFn({ data: { network } });
      toast.success(`${res.synced} new plan(s) added from ClubKonnect`);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Sync failed"); }
    finally { setSyncing(false); qc.invalidateQueries({ queryKey: ["admin", "bill-pricing"] }); }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8 pb-16">
        <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground mb-3">
          <ArrowLeft className="h-4 w-4" /> Admin
        </Link>
        <h1 className="text-2xl font-bold">Bill pricing</h1>
        <p className="text-sm text-muted-foreground mb-4">Changes go live for customers instantly.</p>

        <div className="flex flex-wrap gap-2 mb-3">
          {(["data", "airtime"] as const).map((s) => (
            <button key={s} onClick={() => setService(s)}
              className={`rounded-full px-4 py-1.5 text-sm capitalize border ${service === s ? "bg-primary text-primary-foreground" : "bg-card"}`}>{s}</button>
          ))}
          <span className="w-px bg-border mx-1" />
          {NETWORKS.map((n) => (
            <button key={n} onClick={() => setNetwork(n)}
              className={`rounded-full px-4 py-1.5 text-sm uppercase border ${network === n ? "bg-secondary text-secondary-foreground" : "bg-card"}`}>{n}</button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search plans"
            className="flex-1 min-w-[180px] rounded-lg border bg-background px-3 py-2 text-sm" />
          {service === "data" ? (
            <button onClick={sync} disabled={syncing} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm">
              <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} /> Sync from ClubKonnect
            </button>
          ) : (
            <button onClick={addPreset} className="inline-flex items-center gap-1 rounded-lg bg-primary text-primary-foreground px-3 py-2 text-sm">
              <Plus className="h-4 w-4" /> Add preset
            </button>
          )}
        </div>

        {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">No entries yet.</p>
        ) : (
          <div className="space-y-2">
            {filtered.map((r) => <PriceRow key={r.id + String(r.sell_price_kobo) + r.is_active + r.discount_percent} row={r} onSave={save} />)}
          </div>
        )}
      </div>
    </AppShell>
  );
}

function PriceRow({ row, onSave }: { row: Row; onSave: (r: Row) => void }) {
  const [r, setR] = useState(row);
  const [sell, setSell] = useState(naira(row.sell_price_kobo));
  const [preset, setPreset] = useState(naira(row.preset_amount_kobo));
  const dirty = sell !== naira(row.sell_price_kobo) || preset !== naira(row.preset_amount_kobo)
    || r.discount_percent !== row.discount_percent || r.is_active !== row.is_active || r.label !== row.label;
  const margin = row.cost_price_kobo && kobo(sell) ? (kobo(sell)! - row.cost_price_kobo) / 100 : null;

  return (
    <div className="rounded-xl border bg-card p-3 grid gap-2 md:grid-cols-[2fr_1fr_1fr_1fr_auto_auto] items-center">
      <div>
        <input value={r.label} onChange={(e) => setR({ ...r, label: e.target.value })}
          className="w-full bg-transparent font-medium text-sm outline-none" />
        <p className="text-xs text-muted-foreground">
          {r.plan_code ? `Code ${r.plan_code}` : "Preset"}
          {row.cost_price_kobo != null && ` · Cost ₦${row.cost_price_kobo / 100}`}
          {margin != null && ` · Margin ₦${margin}`}
        </p>
      </div>
      {r.service === "airtime" ? (
        <label className="text-xs">Amount ₦<input type="number" value={preset} onChange={(e) => { setPreset(e.target.value); setSell(e.target.value); }}
          className="w-full rounded border bg-background px-2 py-1 text-sm" /></label>
      ) : (
        <label className="text-xs">Sell ₦<input type="number" value={sell} onChange={(e) => setSell(e.target.value)}
          className="w-full rounded border bg-background px-2 py-1 text-sm" /></label>
      )}
      <label className="text-xs">Discount %<input type="number" min={0} max={100} value={r.discount_percent}
        onChange={(e) => setR({ ...r, discount_percent: Number(e.target.value) })}
        className="w-full rounded border bg-background px-2 py-1 text-sm" /></label>
      <span className="text-xs text-muted-foreground">
        {r.service === "airtime" && kobo(preset) ? `Pays ₦${((kobo(preset)! * (1 - r.discount_percent / 100)) / 100).toFixed(2)}` : ""}
      </span>
      <label className="inline-flex items-center gap-2 text-xs">
        <input type="checkbox" checked={r.is_active} onChange={(e) => setR({ ...r, is_active: e.target.checked })} /> Active
      </label>
      <button disabled={!dirty}
        onClick={() => onSave({ ...r, sell_price_kobo: kobo(r.service === "airtime" ? preset : sell),
          preset_amount_kobo: r.service === "airtime" ? kobo(preset) : r.preset_amount_kobo })}
        className="inline-flex items-center justify-center gap-1 rounded-lg bg-primary text-primary-foreground px-3 py-1.5 text-sm disabled:opacity-40">
        <Save className="h-4 w-4" /> Save
      </button>
    </div>
  );
}
