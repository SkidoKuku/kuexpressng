import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListVtuTransactions } from "@/lib/vtu.functions";
import { formatNaira } from "@/lib/mock-data";
import { ArrowLeft, Search } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/admin/vtu")({
  ssr: false,
  head: () => ({
    meta: [{ title: "Admin · VTU — KuExpress" }, { name: "robots", content: "noindex,nofollow" }],
  }),
  beforeLoad: async () => {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw redirect({ to: "/auth" });
    const { data: ok } = await supabase.rpc("has_role", {
      _user_id: userRes.user.id,
      _role: "admin",
    });
    if (!ok) throw redirect({ to: "/" });
  },
  component: AdminVtuPage,
});

type Row = {
  id: string;
  created_at: string;
  service: string;
  network: string | null;
  provider: string;
  recipient: string;
  amount_kobo: number;
  reference: string;
  provider_reference: string | null;
  status: string;
  error_message: string | null;
  request_payload: unknown;
  response_payload: unknown;
};

function AdminVtuPage() {
  const listFn = useServerFn(adminListVtuTransactions);
  const [search, setSearch] = useState("");
  const [service, setService] = useState("");
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState<Row | null>(null);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin", "vtu", search, service, status],
    queryFn: () =>
      listFn({
        data: {
          search: search || null,
          service: (service || null) as "airtime" | "data" | "electricity" | null,
          status: (status || null) as
            | "pending"
            | "processing"
            | "success"
            | "failed"
            | "refunded"
            | null,
          limit: 200,
        },
      }),
  });

  const list = rows as Row[];
  const succeeded = list.filter((r) => r.status === "success").length;
  const failed = list.filter((r) => r.status === "failed" || r.status === "refunded").length;

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8 pb-16">
        <Link
          to="/admin"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground mb-3"
        >
          <ArrowLeft size={14} /> Admin
        </Link>
        <h1 className="text-2xl md:text-3xl font-bold">VTU management</h1>
        <p className="text-sm text-muted-foreground">
          Airtime, data and electricity purchases with full provider responses.
        </p>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <Kpi label="Shown" value={String(list.length)} />
          <Kpi label="Successful" value={String(succeeded)} />
          <Kpi label="Failed / refunded" value={String(failed)} />
        </div>

        <div className="mt-4 grid md:grid-cols-4 gap-2">
          <div className="md:col-span-2 flex items-center gap-2 rounded-full bg-muted px-4 py-2">
            <Search size={14} className="text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reference, provider ref, recipient…"
              className="bg-transparent outline-none text-sm flex-1"
            />
          </div>
          <select
            value={service}
            onChange={(e) => setService(e.target.value)}
            className="rounded-full bg-muted px-4 py-2 text-sm"
          >
            <option value="">All services</option>
            <option value="airtime">Airtime</option>
            <option value="data">Data</option>
            <option value="electricity">Electricity</option>
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-full bg-muted px-4 py-2 text-sm"
          >
            <option value="">All statuses</option>
            {["pending", "processing", "success", "failed", "refunded"].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 bg-card rounded-2xl shadow-card overflow-x-auto">
          <table className="w-full text-sm min-w-[860px]">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3">When</th>
                <th className="text-left px-4 py-3">Service</th>
                <th className="text-left px-4 py-3">Recipient</th>
                <th className="text-left px-4 py-3">Reference</th>
                <th className="text-right px-4 py-3">Amount</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-muted-foreground">
                    Loading…
                  </td>
                </tr>
              )}
              {!isLoading && list.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-muted-foreground">
                    No VTU transactions.
                  </td>
                </tr>
              )}
              {list.map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(r.created_at).toLocaleString("en-NG", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </td>
                  <td className="px-4 py-3 capitalize">
                    {r.service}
                    {r.network ? (
                      <span className="text-xs text-muted-foreground"> · {r.network}</span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{r.recipient}</td>
                  <td className="px-4 py-3 font-mono text-[10px]">
                    <div>{r.reference}</div>
                    {r.provider_reference && (
                      <div className="text-muted-foreground">{r.provider_reference}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {formatNaira(r.amount_kobo / 100)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
                        r.status === "success"
                          ? "bg-success/10 text-success"
                          : r.status === "failed" || r.status === "refunded"
                            ? "bg-destructive/10 text-destructive"
                            : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => setOpen(r)}
                      className="text-xs font-semibold text-primary"
                    >
                      Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm grid place-items-center p-4"
          onClick={() => setOpen(null)}
        >
          <div
            className="bg-card w-full max-w-2xl rounded-3xl shadow-elevated max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-border">
              <h2 className="font-bold">Transaction details</h2>
              <p className="text-xs text-muted-foreground font-mono">{open.reference}</p>
            </div>
            <div className="p-5 space-y-4 text-xs">
              {open.error_message && (
                <div className="rounded-xl bg-destructive/10 text-destructive px-3 py-2">
                  {open.error_message}
                </div>
              )}
              <div>
                <div className="font-semibold mb-1">Request</div>
                <pre className="bg-muted rounded-xl p-3 overflow-x-auto">
                  {JSON.stringify(open.request_payload, null, 2)}
                </pre>
              </div>
              <div>
                <div className="font-semibold mb-1">Provider response ({open.provider})</div>
                <pre className="bg-muted rounded-xl p-3 overflow-x-auto">
                  {JSON.stringify(open.response_payload, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card rounded-2xl p-4 shadow-card">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-bold mt-0.5">{value}</div>
    </div>
  );
}
