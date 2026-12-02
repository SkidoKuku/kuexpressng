import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { formatNaira } from "@/lib/mock-data";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminGetKpis, adminGetDailySeries } from "@/lib/admin-panel.functions";
import {
  Users, Store, ShoppingBag, DollarSign, TrendingUp, Package, ScrollText, Image as ImageIcon,
  Wallet, ArrowLeftRight, UserCog, ClipboardList, Settings, Smartphone, ShieldCheck,

} from "lucide-react";

export const Route = createFileRoute("/admin/")({
  head: () => ({ meta: [{ title: "Admin — KuExpress" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: AdminPage,
});

function AdminPage() {
  const kpisFn = useServerFn(adminGetKpis);
  const seriesFn = useServerFn(adminGetDailySeries);
  const { data: k } = useQuery({ queryKey: ["admin","kpis"], queryFn: () => kpisFn() });
  const { data: series } = useQuery({ queryKey: ["admin","series",30], queryFn: () => seriesFn({ data: { days: 30 } }) });

  const kpis = [
    { label: "Total users", value: k?.total_users ?? "—", sub: `+${k?.new_users_today ?? 0} today`, icon: Users },
    { label: "Sellers", value: k?.total_sellers ?? "—", sub: `+${k?.new_sellers_today ?? 0} today`, icon: Store },
    { label: "Orders", value: k?.total_orders ?? "—", sub: `${k?.completed_orders ?? 0} completed`, icon: ShoppingBag },
    { label: "Revenue (MTD)", value: k ? formatNaira(Math.round((k.revenue_month_kobo ?? 0) / 100)) : "—", sub: `total ${k ? formatNaira(Math.round((k.revenue_total_kobo ?? 0) / 100)) : "—"}`, icon: DollarSign },
    { label: "Wallet balances", value: k ? formatNaira(Math.round((k.wallet_balances_kobo ?? 0) / 100)) : "—", sub: `topups ${k ? formatNaira(Math.round((k.topups_success_kobo ?? 0) / 100)) : "—"}`, icon: Wallet },
    { label: "Pending payouts", value: k ? formatNaira(Math.round((k.pending_payouts_kobo ?? 0) / 100)) : "—", sub: `${k?.withdrawals_pending ?? 0} withdrawals`, icon: ArrowLeftRight },
    { label: "Products", value: k?.total_products ?? "—", sub: `${k?.active_products ?? 0} active`, icon: Package },
    { label: "New (7d)", value: (k?.new_users_week ?? 0) as any, sub: `${k?.new_sellers_week ?? 0} sellers`, icon: TrendingUp },
  ];

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8 pb-16">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Admin overview</h1>
            <p className="text-sm text-muted-foreground">Live platform metrics from the database</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3">
          {kpis.map((kp) => (
            <div key={kp.label} className="bg-card rounded-2xl p-4 shadow-card">
              <div className="h-9 w-9 rounded-xl bg-primary-soft text-primary grid place-items-center"><kp.icon size={16} /></div>
              <div className="mt-3 text-[11px] text-muted-foreground">{kp.label}</div>
              <div className="text-lg font-bold truncate">{kp.value}</div>
              <div className="text-[10px] text-muted-foreground truncate">{kp.sub}</div>
            </div>
          ))}
        </div>

        <div className="mt-6 grid lg:grid-cols-2 gap-4">
          <ChartCard title="Revenue · last 30 days" data={series ?? []} valueKey="revenue_kobo" formatter={(v) => formatNaira(Math.round(v / 100))} />
          <ChartCard title="Orders · last 30 days" data={series ?? []} valueKey="orders" />
          <ChartCard title="Wallet topups · last 30 days" data={series ?? []} valueKey="topups" />
          <ChartCard title="New signups · last 30 days" data={series ?? []} valueKey="signups" />
        </div>

        <div className="mt-6 grid grid-cols-2 md:grid-cols-3 gap-3">
          <NavCard to="/admin/users" icon={Users} title="Users" desc="Search, filter, view accounts" />
          <NavCard to="/admin/sellers" icon={Store} title="Sellers" desc="Verify, activate, review stores" />
          <NavCard to="/admin/orders" icon={ShoppingBag} title="Orders" desc="Update status, inspect items" />
          <NavCard to="/admin/transactions" icon={ArrowLeftRight} title="Transactions" desc="Wallet ledger + payments" />
          <NavCard to="/admin/transaction-analysis" icon={ShieldCheck} title="Transaction review" desc="AI checks for payment and wallet inconsistencies" />
          <NavCard to="/admin/wallets" icon={Wallet} title="Wallets" desc="Read-only balances & ledgers" />
          <NavCard to="/admin/products" icon={Package} title="Official products" desc="KuExpress store CRUD" />
          <NavCard to="/admin/vtu" icon={Smartphone} title="VTU" desc="Airtime, data & electricity purchases" />
          <NavCard to="/admin/bill-pricing" icon={Smartphone} title="Bill pricing" desc="Markups, customer prices, preview & publish" />
          <NavCard to="/admin/coupons" icon={Smartphone} title="Coupons" desc="Codes, discounts, expiry & pop-up announcements" />
          <NavCard to="/admin/audit-logs" icon={ScrollText} title="Audit logs" desc="Every admin & system event" />
          <NavCard to="/admin/website-settings" icon={Settings} title="Website settings" desc="Logo, hero, promo banners, contact, socials" />

        </div>
      </div>
    </AppShell>
  );
}

function NavCard({ to, icon: Icon, title, desc, muted }: any) {
  const cls = "bg-card rounded-2xl p-4 shadow-card hover:shadow-elevated transition-shadow";
  const inner = (
    <>
      <div className={`h-10 w-10 rounded-xl grid place-items-center ${muted ? "bg-muted text-muted-foreground" : "bg-primary-soft text-primary"}`}><Icon size={18} /></div>
      <div className="mt-3 font-semibold">{title}</div>
      <div className="text-xs text-muted-foreground">{desc}</div>
    </>
  );
  return muted ? <div className={cls + " opacity-70"}>{inner}</div> : <Link to={to} className={cls}>{inner}</Link>;
}

function ChartCard({ title, data, valueKey, formatter }: { title: string; data: any[]; valueKey: string; formatter?: (v: number) => string }) {
  const vals = data.map((d) => Number(d[valueKey] ?? 0));
  const max = Math.max(1, ...vals);
  const min = Math.min(0, ...vals);
  const w = 600, h = 140;
  const pts = vals.length ? vals.map((v, i) => {
    const x = (i / Math.max(1, vals.length - 1)) * w;
    const y = h - ((v - min) / (max - min || 1)) * h;
    return `${x},${y}`;
  }).join(" ") : "";
  const area = pts ? `0,${h} ${pts} ${w},${h}` : "";
  const last = vals[vals.length - 1] ?? 0;
  return (
    <div className="bg-card rounded-2xl p-5 shadow-card">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        <span className="text-xs text-muted-foreground">latest: {formatter ? formatter(last) : last}</span>
      </div>
      {pts ? (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-32 mt-2">
          <defs>
            <linearGradient id={`g-${valueKey}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.35" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points={area} fill={`url(#g-${valueKey})`} />
          <polyline points={pts} fill="none" stroke="var(--primary)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      ) : <div className="h-32 grid place-items-center text-xs text-muted-foreground">No data yet</div>}
    </div>
  );
}
