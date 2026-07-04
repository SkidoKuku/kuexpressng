import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { formatNaira } from "@/lib/mock-data";
import {
  Users, Store, ShoppingBag, DollarSign, TrendingUp, AlertCircle, Package, ScrollText, Image as ImageIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";


export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({ meta: [{ title: "Admin — KuExpress", name: "robots", content: "noindex,nofollow" }] }),
  beforeLoad: async () => {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw redirect({ to: "/auth" });
    const { data: ok } = await supabase.rpc("has_role", { _user_id: userRes.user.id, _role: "admin" });
    if (!ok) throw redirect({ to: "/" });
  },
  component: AdminPage,
});

const kpis = [
  { label: "Total Users", value: "48,219", trend: "+8.2%", icon: Users },
  { label: "Total Sellers", value: "1,284", trend: "+12%", icon: Store },
  { label: "Total Orders", value: "12,948", trend: "+5.1%", icon: ShoppingBag },
  { label: "Revenue (MTD)", value: formatNaira(28450000), trend: "+18%", icon: DollarSign },
];

const modules = [
  "Users management", "Wallet management", "Transactions", "Marketplace",
  "Product approval", "Orders", "Sellers", "Service bookings",
  "Referrals", "Coupons", "Notifications", "Reports", "Audit logs", "Settings",
];

function AdminPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Admin overview</h1>
            <p className="text-sm text-muted-foreground">Platform health and operational metrics</p>
          </div>
          <div className="inline-flex items-center gap-2 bg-accent-soft text-accent-foreground px-3 py-1.5 rounded-full text-xs font-semibold">
            <AlertCircle size={12} /> 3 pending withdrawals
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3">
          {kpis.map((k) => (
            <div key={k.label} className="bg-card rounded-2xl p-4 shadow-card">
              <div className="flex items-center justify-between">
                <div className="h-9 w-9 rounded-xl bg-primary-soft text-primary grid place-items-center">
                  <k.icon size={16} />
                </div>
                <span className="text-[11px] text-success font-semibold inline-flex items-center gap-0.5">
                  <TrendingUp size={10} /> {k.trend}
                </span>
              </div>
              <div className="mt-3 text-xs text-muted-foreground">{k.label}</div>
              <div className="text-xl font-bold">{k.value}</div>
            </div>
          ))}
        </div>

        <div className="mt-6 grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-card rounded-2xl p-5 shadow-card">
            <h2 className="font-semibold mb-4">Revenue · last 30 days</h2>
            <RevenueChart />
          </div>
          <div className="bg-card rounded-2xl p-5 shadow-card">
            <h2 className="font-semibold mb-3">Today</h2>
            <div className="space-y-3 text-sm">
              <Stat label="Wallet balances" value={formatNaira(124800000)} />
              <Stat label="Completed txns" value="3,182" />
              <Stat label="Service bookings" value="248" />
              <Stat label="New sellers" value="14" />
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 md:grid-cols-3 gap-3">
          <Link to="/admin/products" className="bg-card rounded-2xl p-4 shadow-card hover:shadow-elevated transition-shadow">
            <div className="h-10 w-10 rounded-xl bg-primary-soft text-primary grid place-items-center"><Package size={18} /></div>
            <div className="mt-3 font-semibold">Official Products</div>
            <div className="text-xs text-muted-foreground">Create, edit and delete KuExpress-owned products.</div>
          </Link>
          <Link to="/admin/audit-logs" className="bg-card rounded-2xl p-4 shadow-card hover:shadow-elevated transition-shadow">
            <div className="h-10 w-10 rounded-xl bg-primary-soft text-primary grid place-items-center"><ScrollText size={18} /></div>
            <div className="mt-3 font-semibold">Audit Logs</div>
            <div className="text-xs text-muted-foreground">Monitor product changes, wallet activity and orders.</div>
          </Link>
          <Link to="/admin/banners" className="bg-card rounded-2xl p-4 shadow-card hover:shadow-elevated transition-shadow">
            <div className="h-10 w-10 rounded-xl bg-primary-soft text-primary grid place-items-center"><ImageIcon size={18} /></div>
            <div className="mt-3 font-semibold">Promo Banners</div>
            <div className="text-xs text-muted-foreground">Upload home & shop carousel images.</div>
          </Link>
        </div>

        <div className="mt-6">
          <h2 className="font-semibold mb-3">Other modules</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {modules.map((m) => (
              <button key={m} className="bg-card rounded-2xl p-4 text-left shadow-card hover:shadow-elevated transition-shadow">
                <div className="text-sm font-semibold">{m}</div>
                <div className="text-xs text-muted-foreground">Manage →</div>
              </button>
            ))}
          </div>
        </div>

      </div>
    </AppShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

function RevenueChart() {
  const data = Array.from({ length: 30 }, (_, i) => 40 + Math.sin(i / 3) * 20 + (i * 1.2));
  const max = Math.max(...data);
  const min = Math.min(...data);
  const w = 600, h = 160;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - ((v - min) / (max - min)) * h;
    return `${x},${y}`;
  }).join(" ");
  const area = `0,${h} ${pts} ${w},${h}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-40">
      <defs>
        <linearGradient id="g" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.4" />
          <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill="url(#g)" />
      <polyline points={pts} fill="none" stroke="var(--primary)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
