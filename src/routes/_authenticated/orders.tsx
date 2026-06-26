import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { formatNaira } from "@/lib/mock-data";
import { Package, Truck, CheckCircle2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listMyOrders } from "@/lib/orders.functions";

export const Route = createFileRoute("/_authenticated/orders")({
  head: () => ({ meta: [{ title: "Orders — KuExpress" }] }),
  component: OrdersPage,
});

function statusUI(s: string) {
  if (s === "delivered") return { Icon: CheckCircle2, cls: "bg-success/15 text-success", label: "Delivered" };
  if (s === "shipped") return { Icon: Truck, cls: "bg-accent-soft text-accent-foreground", label: "Out for delivery" };
  return { Icon: Package, cls: "bg-primary-soft text-primary", label: "Processing" };
}

function OrdersPage() {
  const fetchOrders = useServerFn(listMyOrders);
  const { data: orders = [], isLoading } = useQuery({ queryKey: ["my-orders"], queryFn: () => fetchOrders() });

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 pt-4 md:pt-8">
        <h1 className="text-2xl md:text-3xl font-bold mb-4">My Orders</h1>

        {isLoading && <div className="bg-card rounded-2xl p-8 text-center text-sm text-muted-foreground shadow-card">Loading orders…</div>}

        {!isLoading && orders.length === 0 && (
          <div className="bg-card rounded-2xl p-10 text-center shadow-card">
            <div className="text-4xl mb-2">📦</div>
            <p className="text-sm text-muted-foreground">No orders yet</p>
            <Link to="/marketplace" className="mt-4 inline-block rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold">
              Start shopping
            </Link>
          </div>
        )}

        <div className="space-y-3">
          {orders.map((o) => {
            const { Icon, cls, label } = statusUI(o.status);
            const itemCount = (o.items ?? []).reduce((s, i) => s + i.qty, 0);
            const firstEmoji = o.items?.[0]?.emoji ?? "📦";
            return (
              <div key={o.id} className="bg-card rounded-2xl p-4 shadow-card flex items-center gap-3">
                <div className="h-14 w-14 rounded-xl bg-gradient-to-br from-muted to-secondary grid place-items-center text-2xl shrink-0">
                  {firstEmoji}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-sm">Order #{o.order_code}</div>
                    <div className="font-bold text-sm">{formatNaira(o.total_kobo / 100)}</div>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(o.created_at).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })} · {itemCount} item{itemCount > 1 ? "s" : ""}
                  </div>
                  <div className={`mt-2 inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${cls}`}>
                    <Icon size={12} /> {label}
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
