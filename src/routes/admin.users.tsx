import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListUsers } from "@/lib/admin-panel.functions";
import { formatNaira } from "@/lib/mock-data";
import { ArrowLeft, Search, ShieldCheck } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/admin/users")({
  ssr: false,
  head: () => ({ meta: [{ title: "Admin · Users — KuExpress" }, { name: "robots", content: "noindex,nofollow" }] }),
  beforeLoad: async () => {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw redirect({ to: "/auth" });
    const { data: ok } = await supabase.rpc("has_role", { _user_id: userRes.user.id, _role: "admin" });
    if (!ok) throw redirect({ to: "/" });
  },
  component: UsersPage,
});

function UsersPage() {
  const listFn = useServerFn(adminListUsers);
  const [search, setSearch] = useState("");
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin","users",search],
    queryFn: () => listFn({ data: { search: search || null, limit: 100 } }),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8 pb-16">
        <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground mb-3"><ArrowLeft size={14} /> Admin</Link>
        <h1 className="text-2xl md:text-3xl font-bold">Users</h1>
        <p className="text-sm text-muted-foreground">All KuExpress accounts, with wallet balance and order count.</p>

        <div className="mt-4 flex items-center gap-2 rounded-full bg-muted px-4 py-2">
          <Search size={14} className="text-muted-foreground" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, phone or referral code…" className="bg-transparent outline-none text-sm flex-1" />
        </div>

        <div className="mt-4 bg-card rounded-2xl shadow-card overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3">User</th>
                <th className="text-left px-4 py-3">Contact</th>
                <th className="text-left px-4 py-3">Wallet</th>
                <th className="text-left px-4 py-3">Orders</th>
                <th className="text-left px-4 py-3">Role</th>
                <th className="text-left px-4 py-3">Joined</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <tr><td colSpan={6} className="text-center py-10 text-muted-foreground">Loading…</td></tr>}
              {!isLoading && rows.length === 0 && <tr><td colSpan={6} className="text-center py-10 text-muted-foreground">No users.</td></tr>}
              {rows.map((u: any) => (
                <tr key={u.id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <div className="font-medium">{u.full_name || "—"}</div>
                    <div className="text-[10px] text-muted-foreground font-mono truncate max-w-[160px]">{u.id}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div>{u.email || "—"}</div>
                    <div className="text-muted-foreground">{u.phone || "—"}</div>
                  </td>
                  <td className="px-4 py-3 font-semibold">{formatNaira(Math.round((u.balance_kobo ?? 0) / 100))}</td>
                  <td className="px-4 py-3">{u.order_count}</td>
                  <td className="px-4 py-3">
                    {u.roles.includes("admin") ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-primary-soft text-primary px-2 py-0.5 rounded-full"><ShieldCheck size={10} /> admin</span>
                    ) : <span className="text-xs text-muted-foreground">{u.roles.join(", ")}</span>}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(u.created_at).toLocaleDateString("en-NG")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
