import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListSellers, adminToggleVendor } from "@/lib/admin-panel.functions";
import { formatNaira } from "@/lib/mock-data";
import { ArrowLeft, Search, BadgeCheck, Power } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/sellers")({
  ssr: false,
  head: () => ({ meta: [{ title: "Admin · Sellers — KuExpress" }, { name: "robots", content: "noindex,nofollow" }] }),
  beforeLoad: async () => {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw redirect({ to: "/auth" });
    const { data: ok } = await supabase.rpc("has_role", { _user_id: userRes.user.id, _role: "admin" });
    if (!ok) throw redirect({ to: "/" });
  },
  component: SellersPage,
});

function SellersPage() {
  const listFn = useServerFn(adminListSellers);
  const toggleFn = useServerFn(adminToggleVendor);
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin","sellers",search],
    queryFn: () => listFn({ data: { search: search || null, limit: 100 } }),
  });
  const mut = useMutation({
    mutationFn: (vars: { id: string; field: "is_active" | "is_verified"; value: boolean }) => toggleFn({ data: vars }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin","sellers"] }); toast.success("Updated"); },
    onError: (e: any) => toast.error(e.message ?? "Failed"),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8 pb-16">
        <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground mb-3"><ArrowLeft size={14} /> Admin</Link>
        <h1 className="text-2xl md:text-3xl font-bold">Sellers</h1>
        <p className="text-sm text-muted-foreground">Vendors with a linked owner account.</p>

        <div className="mt-4 flex items-center gap-2 rounded-full bg-muted px-4 py-2">
          <Search size={14} className="text-muted-foreground" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search store name or slug…" className="bg-transparent outline-none text-sm flex-1" />
        </div>

        <div className="mt-4 bg-card rounded-2xl shadow-card overflow-x-auto">
          <table className="w-full text-sm min-w-[820px]">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3">Store</th>
                <th className="text-left px-4 py-3">Owner</th>
                <th className="text-left px-4 py-3">Products</th>
                <th className="text-left px-4 py-3">Sales</th>
                <th className="text-left px-4 py-3">Revenue</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <tr><td colSpan={7} className="text-center py-10 text-muted-foreground">Loading…</td></tr>}
              {!isLoading && rows.length === 0 && <tr><td colSpan={7} className="text-center py-10 text-muted-foreground">No sellers.</td></tr>}
              {rows.map((v: any) => (
                <tr key={v.id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <div className="font-medium inline-flex items-center gap-1.5">{v.emoji ?? "🏬"} {v.name}</div>
                    <div className="text-[10px] text-muted-foreground">/{v.slug}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">{v.owner_name || "—"}</td>
                  <td className="px-4 py-3">{v.product_count}</td>
                  <td className="px-4 py-3">{v.sales_count}</td>
                  <td className="px-4 py-3 font-semibold">{formatNaira(Math.round(v.sales_total_kobo / 100))}</td>
                  <td className="px-4 py-3 space-y-1">
                    <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${v.is_active ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>{v.is_active ? "active" : "inactive"}</span>
                    {v.is_verified && <span className="ml-1 text-[11px] px-2 py-0.5 rounded-full bg-primary-soft text-primary inline-flex items-center gap-1"><BadgeCheck size={10}/> verified</span>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1.5 flex-wrap">
                      <button onClick={() => mut.mutate({ id: v.id, field: "is_active", value: !v.is_active })} className="text-[11px] px-2 py-1 rounded-full bg-muted hover:bg-muted/70 inline-flex items-center gap-1"><Power size={10}/> {v.is_active ? "Suspend" : "Activate"}</button>
                      <button onClick={() => mut.mutate({ id: v.id, field: "is_verified", value: !v.is_verified })} className="text-[11px] px-2 py-1 rounded-full bg-primary-soft text-primary inline-flex items-center gap-1"><BadgeCheck size={10}/> {v.is_verified ? "Unverify" : "Verify"}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
