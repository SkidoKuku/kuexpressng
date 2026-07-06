import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListTransactions } from "@/lib/admin-panel.functions";
import { formatNaira } from "@/lib/mock-data";
import { ArrowLeft, Search } from "lucide-react";
import { useState } from "react";

const CATEGORIES = ["funding","withdrawal","transfer","marketplace","sale_payout","referral","bills","airtime","data"];

export const Route = createFileRoute("/admin/transactions")({
  ssr: false,
  head: () => ({ meta: [{ title: "Admin · Transactions — KuExpress" }, { name: "robots", content: "noindex,nofollow" }] }),
  beforeLoad: async () => {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw redirect({ to: "/auth" });
    const { data: ok } = await supabase.rpc("has_role", { _user_id: userRes.user.id, _role: "admin" });
    if (!ok) throw redirect({ to: "/" });
  },
  component: TxPage,
});

function TxPage() {
  const listFn = useServerFn(adminListTransactions);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [category, setCategory] = useState("");
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin","tx",search,type,category],
    queryFn: () => listFn({ data: { search: search || null, type: (type || null) as any, category: category || null, limit: 200 } }),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8 pb-16">
        <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground mb-3"><ArrowLeft size={14} /> Admin</Link>
        <h1 className="text-2xl md:text-3xl font-bold">Transactions</h1>
        <p className="text-sm text-muted-foreground">Wallet ledger across every user (topups, orders, withdrawals, bills, transfers).</p>

        <div className="mt-4 grid md:grid-cols-4 gap-2">
          <div className="md:col-span-2 flex items-center gap-2 rounded-full bg-muted px-4 py-2">
            <Search size={14} className="text-muted-foreground" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, reference…" className="bg-transparent outline-none text-sm flex-1" />
          </div>
          <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-full bg-muted px-4 py-2 text-sm">
            <option value="">All types</option><option value="credit">Credit</option><option value="debit">Debit</option>
          </select>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-full bg-muted px-4 py-2 text-sm">
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        <div className="mt-4 bg-card rounded-2xl shadow-card overflow-x-auto">
          <table className="w-full text-sm min-w-[780px]">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3">When</th>
                <th className="text-left px-4 py-3">Title</th>
                <th className="text-left px-4 py-3">Category</th>
                <th className="text-left px-4 py-3">Type</th>
                <th className="text-right px-4 py-3">Amount</th>
                <th className="text-right px-4 py-3">Balance after</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <tr><td colSpan={6} className="text-center py-10 text-muted-foreground">Loading…</td></tr>}
              {!isLoading && rows.length === 0 && <tr><td colSpan={6} className="text-center py-10 text-muted-foreground">No transactions.</td></tr>}
              {rows.map((t: any) => (
                <tr key={t.id} className="border-t border-border">
                  <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">{new Date(t.created_at).toLocaleString("en-NG", { dateStyle: "short", timeStyle: "short" })}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{t.title}</div>
                    {t.reference && <div className="text-[10px] text-muted-foreground font-mono">{t.reference}</div>}
                  </td>
                  <td className="px-4 py-3 text-xs">{t.category}</td>
                  <td className="px-4 py-3">
                    <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${t.type === "credit" ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>{t.type}</span>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">{formatNaira(Math.round(t.amount_kobo / 100))}</td>
                  <td className="px-4 py-3 text-right text-xs text-muted-foreground">{formatNaira(Math.round((t.balance_after_kobo ?? 0) / 100))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
