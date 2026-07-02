import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListAuditLogs, adminAuditFacets } from "@/lib/admin.functions";
import { useState } from "react";
import { ArrowLeft, Search, RotateCw, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/admin/audit-logs")({
  ssr: false,
  head: () => ({ meta: [{ title: "Admin · Audit Logs — KuExpress", name: "robots", content: "noindex,nofollow" }] }),
  beforeLoad: async () => {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw redirect({ to: "/auth" });
    const { data: ok } = await supabase.rpc("has_role", { _user_id: userRes.user.id, _role: "admin" });
    if (!ok) throw redirect({ to: "/" });
  },
  component: AuditLogsPage,
});

const ACTION_COLORS: Record<string, string> = {
  insert: "bg-success/10 text-success",
  update: "bg-primary-soft text-primary",
  delete: "bg-destructive/10 text-destructive",
  toggle: "bg-accent-soft text-accent-foreground",
  credit: "bg-success/10 text-success",
  debit: "bg-destructive/10 text-destructive",
  status_change: "bg-primary-soft text-primary",
};

function AuditLogsPage() {
  const listFn = useServerFn(adminListAuditLogs);
  const facetsFn = useServerFn(adminAuditFacets);

  const [entityType, setEntityType] = useState("");
  const [action, setAction] = useState("");
  const [search, setSearch] = useState("");

  const { data: facets } = useQuery({ queryKey: ["admin", "audit-facets"], queryFn: () => facetsFn() });
  const { data: rows = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ["admin", "audit-logs", entityType, action, search],
    queryFn: () => listFn({ data: { entity_type: entityType || null, action: action || null, search: search || null, limit: 300 } }),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8 pb-16">
        <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
          <ArrowLeft size={14} /> Admin overview
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold inline-flex items-center gap-2">
              <ShieldCheck size={22} className="text-primary" /> Audit Logs
            </h1>
            <p className="text-sm text-muted-foreground">Every product change, toggle, wallet movement and order event.</p>
          </div>
          <button onClick={() => refetch()} className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft text-primary px-3 py-2 text-xs font-semibold">
            <RotateCw size={12} className={isFetching ? "animate-spin" : ""} /> Refresh
          </button>
        </div>

        <div className="mt-5 grid md:grid-cols-4 gap-2">
          <div className="md:col-span-2 flex items-center gap-2 rounded-full bg-muted px-4 py-2">
            <Search size={14} className="text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search summary, actor, or entity id…"
              className="bg-transparent outline-none text-sm flex-1"
            />
          </div>
          <select value={entityType} onChange={(e) => setEntityType(e.target.value)} className="rounded-full bg-muted px-4 py-2 text-sm">
            <option value="">All entities</option>
            {facets?.types.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={action} onChange={(e) => setAction(e.target.value)} className="rounded-full bg-muted px-4 py-2 text-sm">
            <option value="">All actions</option>
            {facets?.actions.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>

        <div className="mt-4 bg-card rounded-2xl shadow-card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3 whitespace-nowrap">When</th>
                <th className="text-left px-4 py-3">Actor</th>
                <th className="text-left px-4 py-3">Action</th>
                <th className="text-left px-4 py-3">Entity</th>
                <th className="text-left px-4 py-3">Summary</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <tr><td colSpan={5} className="text-center py-10 text-muted-foreground">Loading…</td></tr>}
              {!isLoading && rows.length === 0 && <tr><td colSpan={5} className="text-center py-10 text-muted-foreground">No matching audit records.</td></tr>}
              {rows.map((r: any) => (
                <tr key={r.id} className="border-t border-border align-top">
                  <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                    {new Date(r.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
                  </td>
                  <td className="px-4 py-3 text-xs">{r.actor_label || "system"}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-block text-[11px] px-2 py-0.5 rounded-full font-semibold ${ACTION_COLORS[r.action] || "bg-muted text-muted-foreground"}`}>{r.action}</span>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="font-medium">{r.entity_type}</div>
                    <div className="text-muted-foreground font-mono text-[10px] truncate max-w-[160px]">{r.entity_id}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-sm">{r.summary}</div>
                    {r.details && Object.keys(r.details).length > 0 && (
                      <details className="mt-1 text-[11px] text-muted-foreground">
                        <summary className="cursor-pointer hover:text-foreground">details</summary>
                        <pre className="mt-1 whitespace-pre-wrap break-all">{JSON.stringify(r.details, null, 2)}</pre>
                      </details>
                    )}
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
