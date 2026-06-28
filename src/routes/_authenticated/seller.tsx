import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { formatNaira, products } from "@/lib/mock-data";
import { TrendingUp, Package, MessageCircle, Plus, Star } from "lucide-react";

export const Route = createFileRoute("/seller")({
  head: () => ({ meta: [{ title: "Seller dashboard — KuExpress" }] }),
  component: SellerPage,
});

function SellerPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Seller dashboard</h1>
            <p className="text-sm text-muted-foreground">SoundHub NG · ⭐ 4.8 · 124 products</p>
          </div>
          <button className="rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold inline-flex items-center gap-1">
            <Plus size={14} /> Add product
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3">
          <KPI label="Today's sales" value={formatNaira(48500)} trend="+12%" />
          <KPI label="Orders" value="18" trend="+4" />
          <KPI label="Wallet earnings" value={formatNaira(286000)} trend="+8%" />
          <KPI label="Store visits" value="1,204" trend="+22%" />
        </div>

        <div className="mt-6 grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-card rounded-2xl p-5 shadow-card">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold">Sales this week</h2>
              <TrendingUp size={16} className="text-success" />
            </div>
            <MiniChart />
          </div>

          <div className="bg-card rounded-2xl p-5 shadow-card">
            <h2 className="font-semibold mb-3">Recent messages</h2>
            <div className="space-y-3">
              {[
                { n: "Tunde A.", t: "Is this in stock?" },
                { n: "Chioma E.", t: "How long is delivery?" },
                { n: "Bola O.", t: "Thanks, received!" },
              ].map((m) => (
                <div key={m.n} className="flex gap-3 items-start">
                  <div className="h-9 w-9 rounded-full bg-primary-soft text-primary grid place-items-center text-xs font-bold">
                    {m.n[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium">{m.n}</div>
                    <div className="text-xs text-muted-foreground truncate">{m.t}</div>
                  </div>
                  <MessageCircle size={14} className="text-muted-foreground" />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 bg-card rounded-2xl shadow-card overflow-hidden">
          <div className="p-5 flex items-center justify-between">
            <h2 className="font-semibold">Your products</h2>
            <button className="text-sm text-primary font-medium">Manage inventory</button>
          </div>
          <div className="divide-y divide-border">
            {products.slice(0, 5).map((p) => (
              <div key={p.id} className="flex items-center gap-3 p-4">
                <div className="h-12 w-12 rounded-xl bg-muted grid place-items-center text-xl">{p.emoji}</div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm truncate">{p.name}</div>
                  <div className="text-xs text-muted-foreground flex items-center gap-2">
                    <span className="flex items-center gap-0.5"><Star size={10} className="fill-accent text-accent" /> {p.rating}</span>
                    · {p.sold} sold · <Package size={10} /> 42 in stock
                  </div>
                </div>
                <div className="text-sm font-semibold">{formatNaira(p.price)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function KPI({ label, value, trend }: { label: string; value: string; trend: string }) {
  return (
    <div className="bg-card rounded-2xl p-4 shadow-card">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-bold mt-1">{value}</div>
      <div className="text-[11px] text-success font-semibold mt-0.5">{trend}</div>
    </div>
  );
}

function MiniChart() {
  const data = [40, 55, 35, 70, 58, 82, 65];
  const max = Math.max(...data);
  return (
    <div className="flex items-end gap-2 h-32">
      {data.map((v, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1">
          <div
            className="w-full rounded-t-lg bg-gradient-brand transition-all"
            style={{ height: `${(v / max) * 100}%` }}
          />
          <span className="text-[10px] text-muted-foreground">{["M","T","W","T","F","S","S"][i]}</span>
        </div>
      ))}
    </div>
  );
}
