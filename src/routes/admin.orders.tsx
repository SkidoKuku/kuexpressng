import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListOrders, adminUpdateOrderStatus } from "@/lib/admin-panel.functions";
import { formatNaira } from "@/lib/mock-data";
import { ArrowLeft, Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const STATUSES = ["pending","paid","processing","shipped","delivered","completed","cancelled","refunded"];

export const Route = createFileRoute("/admin/orders")({
  ssr: false,
  head: () => ({ meta: [{ title: "Admin · Orders — KuExpress" }, { name: "robots", content: "noindex,nofollow" }] }),
  beforeLoad: async () => {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw redirect({ to: "/auth" });
    const { data: ok } = await supabase.rpc("has_role", { _user_id: userRes.user.id, _role: "admin" });
    if (!ok) throw redirect({ to: "/" });
  },
  component: OrdersPage,
});

function OrdersPage() {
  const listFn = useServerFn(adminListOrders);
  const updFn = useServerFn(adminUpdateOrderStatus);
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin","orders",search,status],
    queryFn: () => listFn({ data: { search: search || null, status: status || null, limit: 100 } }),
  });
  const mut = useMutation({
    mutationFn: (vars: { id: string; status: any }) => updFn({ data: vars }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin","orders"] }); toast.success("Order status updated"); },
    onError: (e: any) => toast.error(e.message ?? "Failed"),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8 pb-16">
        <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground mb-3"><ArrowLeft size={14} /> Admin</Link>
        <h1 className="text-2xl md:text-3xl font-bold">Orders</h1>

        <div className="mt-4 grid md:grid-cols-3 gap-2">
          <div className="md:col-span-2 flex items-center gap-2 rounded-full bg-muted px-4 py-2">
            <Search size={14} className="text-muted-foreground" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search order code, name, phone…" className="bg-transparent outline-none text-sm flex-1" />
          </div>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-full bg-muted px-4 py-2 text-sm">
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        <div className="mt-4 bg-card rounded-2xl shadow-card overflow-x-auto">
          <table className="w-full text-sm min-w-[820px]">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3">Order</th>
                <th className="text-left px-4 py-3">Delivery</th>
                <th className="text-left px-4 py-3">Total</th>
                <th className="text-left px-4 py-3">Payment</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <tr><td colSpan={6} className="text-center py-10 text-muted-foreground">Loading…</td></tr>}
              {!isLoading && rows.length === 0 && <tr><td colSpan={6} className="text-center py-10 text-muted-foreground">No orders.</td></tr>}
              {rows.map((o: any) => (
                <tr key={o.id} className="border-t border-border">
                  <td className="px-4 py-3 font-medium">{o.order_code}</td>
                  <td className="px-4 py-3 text-xs">
                    <div>{o.delivery_name}</div>
                    <div className="text-muted-foreground">{o.delivery_city}, {o.delivery_state}</div>
                  </td>
                  <td className="px-4 py-3 font-semibold">{formatNaira(Math.round(o.total_kobo / 100))}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{o.payment_method}</td>
                  <td className="px-4 py-3">
                    <select
                      value={o.status}
                      onChange={(e) => mut.mutate({ id: o.id, status: e.target.value })}
                      className="text-xs bg-muted rounded-full px-2 py-1"
                    >
                      {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(o.created_at).toLocaleString("en-NG", { dateStyle: "short", timeStyle: "short" })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
