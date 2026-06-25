import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { formatNaira } from "@/lib/mock-data";
import { Package, Truck, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/orders")({
  head: () => ({ meta: [{ title: "Orders — KuExpress" }] }),
  component: OrdersPage,
});

const orders = [
  { id: "KX-2918", date: "Jun 24, 2026", items: 3, total: 91900, status: "Delivered", emoji: "🎧" },
  { id: "KX-2902", date: "Jun 22, 2026", items: 1, total: 38900, status: "Out for delivery", emoji: "👟" },
  { id: "KX-2871", date: "Jun 20, 2026", items: 2, total: 64500, status: "Processing", emoji: "📺" },
];

function statusUI(s: string) {
  if (s === "Delivered") return { Icon: CheckCircle2, cls: "bg-success/15 text-success" };
  if (s === "Out for delivery") return { Icon: Truck, cls: "bg-accent-soft text-accent-foreground" };
  return { Icon: Package, cls: "bg-primary-soft text-primary" };
}

function OrdersPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 pt-4 md:pt-8">
        <h1 className="text-2xl md:text-3xl font-bold mb-4">My Orders</h1>
        <div className="space-y-3">
          {orders.map((o) => {
            const { Icon, cls } = statusUI(o.status);
            return (
              <div key={o.id} className="bg-card rounded-2xl p-4 shadow-card flex items-center gap-3">
                <div className="h-14 w-14 rounded-xl bg-gradient-to-br from-muted to-secondary grid place-items-center text-2xl shrink-0">
                  {o.emoji}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-sm">Order #{o.id}</div>
                    <div className="font-bold text-sm">{formatNaira(o.total)}</div>
                  </div>
                  <div className="text-xs text-muted-foreground">{o.date} · {o.items} item{o.items > 1 ? "s" : ""}</div>
                  <div className={`mt-2 inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${cls}`}>
                    <Icon size={12} /> {o.status}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
