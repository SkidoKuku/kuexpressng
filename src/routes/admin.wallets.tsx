import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListWallets, adminGetWalletLedger } from "@/lib/admin-panel.functions";
import { formatNaira } from "@/lib/mock-data";
import { ArrowLeft, Search, Eye } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/admin/wallets")({
  ssr: false,
  head: () => ({ meta: [{ title: "Admin · Wallets — KuExpress" }, { name: "robots", content: "noindex,nofollow" }] }),
  beforeLoad: async () => {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw redirect({ to: "/auth" });
    const { data: ok } = await supabase.rpc("has_role", { _user_id: userRes.user.id, _role: "admin" });
    if (!ok) throw redirect({ to: "/" });
  },
  component: WalletsPage,
});

function WalletsPage() {
  const listFn = useServerFn(adminListWallets);
  const ledgerFn = useServerFn(adminGetWalletLedger);
  const [search, setSearch] = useState("");
  const [openUser, setOpenUser] = useState<string | null>(null);
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin","wallets",search],
    queryFn: () => listFn({ data: { search: search || null, limit: 100 } }),
  });
  const { data: ledger = [] } = useQuery({
    queryKey: ["admin","wallet-ledger",openUser],
    queryFn: () => ledgerFn({ data: { user_id: openUser!, limit: 100 } }),
    enabled: !!openUser,
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8 pb-16">
        <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground mb-3"><ArrowLeft size={14} /> Admin</Link>
        <h1 className="text-2xl md:text-3xl font-bold">Wallets</h1>
        <p className="text-sm text-muted-foreground">Read-only balances and ledgers. Manual credit/debit is disabled.</p>

        <div className="mt-4 flex items-center gap-2 rounded-full bg-muted px-4 py-2">
          <Search size={14} className="text-muted-foreground" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, phone or wallet code…" className="bg-transparent outline-none text-sm flex-1" />
        </div>

        <div className="mt-4 grid lg:grid-cols-2 gap-4">
          <div className="bg-card rounded-2xl shadow-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-3">User</th>
                  <th className="text-left px-4 py-3">Wallet</th>
                  <th className="text-right px-4 py-3">Balance</th>
                  <th className="px-2"></th>
                </tr>
              </thead>
              <tbody>
                {isLoading && <tr><td colSpan={4} className="text-center py-10 text-muted-foreground">Loading…</td></tr>}
                {!isLoading && rows.length === 0 && <tr><td colSpan={4} className="text-center py-10 text-muted-foreground">No wallets.</td></tr>}
                {rows.map((w: any) => (
                  <tr key={w.id} className={`border-t border-border ${openUser === w.user_id ? "bg-primary-soft/30" : ""}`}>
                    <td className="px-4 py-3">
                      <div className="font-medium">{w.profile?.full_name || "—"}</div>
                      <div className="text-[10px] text-muted-foreground">{w.profile?.phone || ""}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono">{w.wallet_code}</td>
                    <td className="px-4 py-3 text-right font-semibold">{formatNaira(Math.round(w.balance_kobo / 100))}</td>
                    <td className="px-2">
                      <button onClick={() => setOpenUser(w.user_id)} className="text-xs px-2 py-1 rounded-full bg-primary-soft text-primary inline-flex items-center gap-1"><Eye size={10}/> Ledger</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-card rounded-2xl shadow-card p-4 min-h-[240px]">
            <h2 className="font-semibold mb-2">Ledger</h2>
            {!openUser && <div className="text-sm text-muted-foreground">Select a wallet to view its ledger.</div>}
            {openUser && ledger.length === 0 && <div className="text-sm text-muted-foreground">No transactions.</div>}
            {openUser && ledger.length > 0 && (
              <div className="space-y-2 max-h-[520px] overflow-y-auto">
                {ledger.map((t: any) => (
                  <div key={t.id} className="flex items-start justify-between gap-3 text-sm border-b border-border pb-2">
                    <div>
                      <div className="font-medium">{t.title}</div>
                      <div className="text-[10px] text-muted-foreground">{t.category} · {new Date(t.created_at).toLocaleString("en-NG", { dateStyle: "short", timeStyle: "short" })}</div>
                    </div>
                    <div className={`font-semibold ${t.type === "credit" ? "text-success" : "text-destructive"}`}>
                      {t.type === "credit" ? "+" : "-"}{formatNaira(Math.round(t.amount_kobo / 100))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
