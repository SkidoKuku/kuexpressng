import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Eye, Plus, RefreshCw, Rocket, Save, Undo2 } from "lucide-react";
import { AppShell } from "@/components/kx/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { parseDataPlan } from "@/lib/vtu.shared";
import {
  adminApplyMarkup, adminDiscardDrafts, adminListBillPricing, adminPublishPricing,
  adminSaveBillPricing, adminSetDraftPrice, adminSyncDataPricing,
} from "@/lib/bill-pricing.functions";

export const Route = createFileRoute("/admin/bill-pricing")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Admin · Bill Pricing — KuExpress" },
      { name: "description", content: "Set data plan markups and customer prices, preview them, then publish to the Bills page." },
      { property: "og:title", content: "Admin · Bill Pricing — KuExpress" },
      { property: "og:description", content: "Set data plan markups and customer prices, preview them, then publish to the Bills page." },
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
  draft_sell_price_kobo: number | null; markup_type: "percent" | "fixed"; markup_value: number;
  discount_percent: number; min_amount_kobo: number | null; max_amount_kobo: number | null;
  is_active: boolean; sort_order: number;
};

const NETWORKS = ["mtn", "airtel", "glo", "9mobile"] as const;
const naira = (k: number | null) => (k == null ? "" : String(k / 100));
const kobo = (v: string) => (v.trim() === "" ? null : Math.round(Number(v) * 100));
const fmt = (k: number | null) => (k == null ? "—" : `₦${(k / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`);

function BillPricingPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListBillPricing);
  const saveFn = useServerFn(adminSaveBillPricing);
  const syncFn = useServerFn(adminSyncDataPricing);
  const markupFn = useServerFn(adminApplyMarkup);
  const draftFn = useServerFn(adminSetDraftPrice);
  const publishFn = useServerFn(adminPublishPricing);
  const discardFn = useServerFn(adminDiscardDrafts);

  const [service, setService] = useState<"data" | "airtime">("data");
  const [network, setNetwork] = useState<(typeof NETWORKS)[number]>("mtn");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [markupType, setMarkupType] = useState<"percent" | "fixed">("percent");
  const [markupValue, setMarkupValue] = useState("10");
  const [showPreview, setShowPreview] = useState(false);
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

  useEffect(() => { setSelected(new Set()); }, [service, network]);

  const filtered = useMemo(
    () => rows.filter((r) => !search || r.label.toLowerCase().includes(search.toLowerCase())),
    [rows, search],
  );
  const drafts = rows.filter((r) => r.draft_sell_price_kobo != null && r.draft_sell_price_kobo !== r.sell_price_kobo);
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "bill-pricing"] });

  async function run(label: string, fn: () => Promise<unknown>, ok?: string) {
    setBusy(label);
    try { await fn(); if (ok) toast.success(ok); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Something went wrong"); }
    finally { setBusy(null); refresh(); }
  }

  async function saveRow(r: Row) {
    await run("row", () => saveFn({ data: {
      id: r.id, service: r.service, network: r.network, plan_code: r.plan_code, label: r.label,
      size_label: r.size_label, validity_label: r.validity_label, preset_amount_kobo: r.preset_amount_kobo,
      cost_price_kobo: r.cost_price_kobo, sell_price_kobo: r.sell_price_kobo,
      discount_percent: Number(r.discount_percent), min_amount_kobo: r.min_amount_kobo,
      max_amount_kobo: r.max_amount_kobo, is_active: r.is_active, sort_order: r.sort_order,
    } }), "Saved");
  }

  function applyMarkup(onlySelected: boolean) {
    const v = Number(markupValue);
    if (!Number.isFinite(v) || v < 0) return toast.error("Enter a valid markup");
    const ids = onlySelected ? [...selected] : undefined;
    if (onlySelected && !ids?.length) return toast.error("Tick the plans to apply the markup to");
    run("markup", async () => {
      const r = await markupFn({ data: { service, network, markup_type: markupType, markup_value: v, ids } });
      toast.success(`${r.updated} draft price(s) calculated — review then publish`);
    });
  }

  async function addPreset() {
    const v = prompt("Airtime preset amount (₦)");
    if (!v) return;
    const amt = kobo(v);
    if (!amt || amt <= 0) return toast.error("Invalid amount");
    await run("preset", () => saveFn({ data: { service: "airtime", network, label: `₦${v}`, preset_amount_kobo: amt,
      sell_price_kobo: amt, discount_percent: 0, is_active: true, sort_order: rows.length } }), "Preset added");
  }

  const previewPlans = useMemo(() => rows
    .filter((r) => r.is_active)
    .map((r) => {
      const price = r.draft_sell_price_kobo ?? r.sell_price_kobo;
      return { row: r, plan: parseDataPlan({ code: r.plan_code ?? r.id, label: r.label, amount_naira: price ? price / 100 : null, size_label: r.size_label, validity_label: r.validity_label }) };
    })
    .sort((a, b) => (a.plan.amount_naira ?? 0) - (b.plan.amount_naira ?? 0)), [rows]);

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8 pb-32">
        <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground mb-3">
          <ArrowLeft className="h-4 w-4" /> Admin
        </Link>
        <h1 className="text-2xl font-bold">Bill pricing</h1>
        <p className="text-sm text-muted-foreground mb-4">
          {service === "data"
            ? "Set a markup or type a customer price. Changes stay as drafts until you publish them."
            : "Airtime amounts and discounts go live as soon as you save."}
        </p>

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

        {service === "data" && (
          <div className="rounded-2xl border bg-card p-4 mb-4 grid gap-3 md:grid-cols-[auto_1fr_auto] items-end">
            <label className="text-xs font-medium">Markup type
              <select value={markupType} onChange={(e) => setMarkupType(e.target.value as "percent" | "fixed")}
                className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 text-sm">
                <option value="percent">Percent of cost (%)</option>
                <option value="fixed">Fixed amount (₦)</option>
              </select>
            </label>
            <label className="text-xs font-medium">Markup {markupType === "percent" ? "%" : "₦"}
              <input type="number" min={0} value={markupValue} onChange={(e) => setMarkupValue(e.target.value)} aria-label="Markup value"
                className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 text-sm" />
            </label>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => applyMarkup(false)} disabled={!!busy} className="rounded-lg bg-primary text-primary-foreground px-3 py-2 text-sm disabled:opacity-50">
                Apply to all {network.toUpperCase()} plans
              </button>
              <button onClick={() => applyMarkup(true)} disabled={!!busy || selected.size === 0} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40">
                Apply to {selected.size} selected
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2 mb-4">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search plans"
            className="flex-1 min-w-[180px] rounded-lg border bg-background px-3 py-2 text-sm" />
          {service === "data" ? (
            <>
              <button onClick={() => setShowPreview((v) => !v)} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm">
                <Eye className="h-4 w-4" /> {showPreview ? "Hide" : "Customer"} preview
              </button>
              <button onClick={() => run("sync", async () => { const r = await syncFn({ data: { network } }); toast.success(`${r.synced} new plan(s) added from ClubKonnect`); })}
                disabled={!!busy} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm">
                <RefreshCw className={`h-4 w-4 ${busy === "sync" ? "animate-spin" : ""}`} /> Sync from ClubKonnect
              </button>
            </>
          ) : (
            <button onClick={addPreset} className="inline-flex items-center gap-1 rounded-lg bg-primary text-primary-foreground px-3 py-2 text-sm">
              <Plus className="h-4 w-4" /> Add preset
            </button>
          )}
        </div>

        {service === "data" && showPreview && (
          <div className="rounded-2xl border bg-muted/40 p-4 mb-4">
            <p className="text-sm font-semibold mb-1">What customers will see after publishing</p>
            <p className="text-xs text-muted-foreground mb-3">Highlighted tiles have unpublished price changes.</p>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
              {previewPlans.map(({ row, plan }) => {
                const changed = row.draft_sell_price_kobo != null && row.draft_sell_price_kobo !== row.sell_price_kobo;
                return (
                  <div key={row.id} className={`rounded-xl border bg-card p-2 text-center ${changed ? "border-primary ring-2 ring-primary/30" : ""}`}>
                    <div className="text-base font-bold">{plan.sizeLabel}</div>
                    <div className="text-[11px] text-muted-foreground">{plan.validityLabel}</div>
                    <div className="text-sm font-semibold text-primary mt-1">{plan.amount_naira ? `₦${plan.amount_naira.toLocaleString()}` : "—"}</div>
                    {changed && <div className="text-[10px] text-muted-foreground line-through">{fmt(row.sell_price_kobo)}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">No entries yet.</p>
        ) : service === "data" ? (
          <div className="rounded-2xl border bg-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground border-b">
                <tr>
                  <th className="p-2 w-8"><input type="checkbox" aria-label="Select all"
                    checked={selected.size > 0 && selected.size === filtered.length}
                    onChange={(e) => setSelected(e.target.checked ? new Set(filtered.map((r) => r.id)) : new Set())} /></th>
                  <th className="p-2 text-left">Plan</th>
                  <th className="p-2 text-right">Cost</th>
                  <th className="p-2 text-right">Live price</th>
                  <th className="p-2 text-right">New customer price</th>
                  <th className="p-2 text-right">Profit</th>
                  <th className="p-2 text-center">Shown</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <DataRow key={`${r.id}-${r.draft_sell_price_kobo}-${r.is_active}`} row={r}
                    checked={selected.has(r.id)}
                    onCheck={(c) => setSelected((s) => { const n = new Set(s); if (c) n.add(r.id); else n.delete(r.id); return n; })}
                    onDraft={(v) => run("draft", () => draftFn({ data: { id: r.id, draft_sell_price_kobo: v } }))}
                    onToggle={(active) => saveRow({ ...r, is_active: active })} />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((r) => <AirtimeRow key={r.id + String(r.preset_amount_kobo) + r.is_active + r.discount_percent} row={r} onSave={saveRow} />)}
          </div>
        )}
      </div>

      {service === "data" && drafts.length > 0 && (
        <div className="fixed bottom-20 md:bottom-4 inset-x-0 z-40 px-4">
          <div className="mx-auto max-w-3xl rounded-2xl border bg-card shadow-card p-3 flex flex-wrap items-center gap-3">
            <p className="flex-1 text-sm"><strong>{drafts.length}</strong> unpublished price change{drafts.length > 1 ? "s" : ""} for {network.toUpperCase()}</p>
            <button onClick={() => setShowPreview(true)} className="rounded-lg border px-3 py-2 text-sm inline-flex items-center gap-1"><Eye className="h-4 w-4" /> Preview</button>
            <button disabled={!!busy} onClick={() => run("discard", () => discardFn({ data: { service, network } }), "Drafts discarded")}
              className="rounded-lg border px-3 py-2 text-sm inline-flex items-center gap-1"><Undo2 className="h-4 w-4" /> Discard</button>
            <button disabled={!!busy} onClick={() => run("publish", async () => { const r = await publishFn({ data: { service, network } }); toast.success(`${r.published} price(s) are now live on the Bills page`); })}
              className="rounded-lg bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold inline-flex items-center gap-1 disabled:opacity-50">
              <Rocket className="h-4 w-4" /> Publish
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function DataRow({ row, checked, onCheck, onDraft, onToggle }: {
  row: Row; checked: boolean; onCheck: (c: boolean) => void;
  onDraft: (kobo: number | null) => void; onToggle: (active: boolean) => void;
}) {
  const [value, setValue] = useState(naira(row.draft_sell_price_kobo ?? row.sell_price_kobo));
  const plan = parseDataPlan({ code: row.plan_code ?? row.id, label: row.label, amount_naira: null, size_label: row.size_label, validity_label: row.validity_label });
  const next = kobo(value);
  const changed = row.draft_sell_price_kobo != null && row.draft_sell_price_kobo !== row.sell_price_kobo;
  const profit = row.cost_price_kobo && next ? next - row.cost_price_kobo : null;

  function commit() {
    if (next === (row.draft_sell_price_kobo ?? row.sell_price_kobo)) return;
    if (next !== null && next <= 0) return toast.error("Price must be above ₦0");
    onDraft(next === row.sell_price_kobo ? null : next);
  }

  return (
    <tr className={`border-b last:border-0 ${changed ? "bg-primary-soft/40" : ""}`}>
      <td className="p-2"><input type="checkbox" checked={checked} onChange={(e) => onCheck(e.target.checked)} aria-label={`Select ${row.label}`} /></td>
      <td className="p-2">
        <div className="font-medium">{plan.sizeLabel} · {plan.validityLabel}</div>
        <div className="text-xs text-muted-foreground truncate max-w-[260px]">{row.label}</div>
      </td>
      <td className="p-2 text-right text-muted-foreground">{fmt(row.cost_price_kobo)}</td>
      <td className="p-2 text-right">{fmt(row.sell_price_kobo)}</td>
      <td className="p-2 text-right">
        <input type="number" min={1} value={value} onChange={(e) => setValue(e.target.value)} onBlur={commit}
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          aria-label={`Customer price for ${row.label}`}
          className={`w-28 rounded border bg-background px-2 py-1 text-right ${changed ? "border-primary font-semibold" : ""}`} />
      </td>
      <td className={`p-2 text-right ${profit != null && profit < 0 ? "text-destructive" : "text-muted-foreground"}`}>{profit == null ? "—" : fmt(profit)}</td>
      <td className="p-2 text-center"><input type="checkbox" checked={row.is_active} onChange={(e) => onToggle(e.target.checked)} aria-label="Shown to customers" /></td>
    </tr>
  );
}

function AirtimeRow({ row, onSave }: { row: Row; onSave: (r: Row) => void }) {
  const [r, setR] = useState(row);
  const [preset, setPreset] = useState(naira(row.preset_amount_kobo));
  const dirty = preset !== naira(row.preset_amount_kobo) || r.discount_percent !== row.discount_percent || r.is_active !== row.is_active || r.label !== row.label;

  return (
    <div className="rounded-xl border bg-card p-3 grid gap-2 md:grid-cols-[2fr_1fr_1fr_1fr_auto_auto] items-center">
      <input value={r.label} onChange={(e) => setR({ ...r, label: e.target.value })} className="w-full bg-transparent font-medium text-sm outline-none" />
      <label className="text-xs">Amount ₦<input type="number" value={preset} onChange={(e) => setPreset(e.target.value)}
        className="w-full rounded border bg-background px-2 py-1 text-sm" /></label>
      <label className="text-xs">Discount %<input type="number" min={0} max={100} value={r.discount_percent}
        onChange={(e) => setR({ ...r, discount_percent: Number(e.target.value) })}
        className="w-full rounded border bg-background px-2 py-1 text-sm" /></label>
      <span className="text-xs text-muted-foreground">
        {kobo(preset) ? `Customer pays ₦${((kobo(preset)! * (1 - r.discount_percent / 100)) / 100).toFixed(2)}` : ""}
      </span>
      <label className="inline-flex items-center gap-2 text-xs">
        <input type="checkbox" checked={r.is_active} onChange={(e) => setR({ ...r, is_active: e.target.checked })} /> Active
      </label>
      <button disabled={!dirty} onClick={() => onSave({ ...r, sell_price_kobo: kobo(preset), preset_amount_kobo: kobo(preset) })}
        className="inline-flex items-center justify-center gap-1 rounded-lg bg-primary text-primary-foreground px-3 py-1.5 text-sm disabled:opacity-40">
        <Save className="h-4 w-4" /> Save
      </button>
    </div>
  );
}
