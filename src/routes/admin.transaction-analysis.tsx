import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { ArrowLeft, CircleCheck, LoaderCircle, Search, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import { AppShell } from "@/components/kx/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { adminAnalyzeTransaction, type AdminTransactionAnalysis } from "@/lib/admin-transaction-analysis.functions";
import { formatNaira } from "@/lib/mock-data";

const RISK_CLASS: Record<AdminTransactionAnalysis["analysis"]["risk_level"], string> = {
  low: "bg-success/10 text-success",
  medium: "bg-accent-soft text-accent-foreground",
  high: "bg-destructive/10 text-destructive",
  critical: "bg-destructive/10 text-destructive",
  inconclusive: "bg-muted text-muted-foreground",
};

export const Route = createFileRoute("/admin/transaction-analysis")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Admin · AI Transaction Review — KuExpress" },
      { name: "description", content: "Review a payment record alongside related KuExpress wallet activity." },
      { property: "og:title", content: "KuExpress Admin AI Transaction Review" },
      { property: "og:description", content: "Inspect payment and wallet ledger consistency for a transaction." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  beforeLoad: async () => {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw redirect({ to: "/auth" });
    const { data: isAdmin } = await supabase.rpc("has_role", {
      _user_id: userRes.user.id,
      _role: "admin",
    });
    if (!isAdmin) throw redirect({ to: "/" });
  },
  component: TransactionAnalysisPage,
});

function TransactionAnalysisPage() {
  const analyze = useServerFn(adminAnalyzeTransaction);
  const [transactionId, setTransactionId] = useState("");
  const [result, setResult] = useState<AdminTransactionAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isAnalyzing || !transactionId.trim()) return;
    setIsAnalyzing(true);
    setError(null);
    setResult(null);
    try {
      const analysis = await analyze({ data: { transaction_id: transactionId.trim() } });
      setResult(analysis);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not review this transaction.");
    } finally {
      setIsAnalyzing(false);
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-4 md:pt-8">
        <Link to="/admin" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft size={14} /> Admin overview
        </Link>

        <div className="flex items-start gap-3 border-b border-border pb-5">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary">
            <ShieldCheck size={22} />
          </div>
          <div>
            <h1 className="text-2xl font-bold md:text-3xl">AI transaction review</h1>
            <p className="mt-1 text-sm text-muted-foreground">Compare a stored Paystack payment with the matching wallet entry and nearby activity.</p>
          </div>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-3 border-b border-border py-5 sm:flex-row">
          <Input
            value={transactionId}
            onChange={(event) => setTransactionId(event.target.value)}
            placeholder="Paystack reference, Paystack ID, or wallet transaction ID"
            aria-label="Transaction ID"
            autoComplete="off"
            maxLength={120}
            required
            disabled={isAnalyzing}
            className="min-w-0 flex-1"
          />
          <Button type="submit" disabled={isAnalyzing || !transactionId.trim()}>
            {isAnalyzing ? <LoaderCircle className="animate-spin" /> : <Search />}
            {isAnalyzing ? "Reviewing" : "Review transaction"}
          </Button>
        </form>

        <p className="flex items-start gap-2 py-3 text-xs text-muted-foreground">
          <ShieldCheck size={14} className="mt-0.5 shrink-0 text-primary" />
          The AI receives only payment status, amounts, dates and wallet ledger fields. Account identifiers, names, email addresses and raw payment payloads are excluded. This review is advisory and never changes balances.
        </p>

        {error && (
          <div role="alert" className="mt-3 border-l-2 border-destructive pl-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {result && (
          <div className="mt-6">
            <section className="border-b border-border pb-5">
              <div className="flex flex-wrap items-center gap-3">
                <ShieldAlert size={20} className="text-primary" />
                <h2 className="text-lg font-semibold">Model assessment</h2>
                <span className={`rounded-md px-2.5 py-1 text-xs font-semibold uppercase ${RISK_CLASS[result.analysis.risk_level]}`}>
                  {result.analysis.risk_level}
                </span>
              </div>
              <p className="mt-3 max-w-4xl text-sm leading-6">{result.analysis.summary}</p>
              <p className="mt-2 text-xs text-muted-foreground">Matched as: {result.matched_as}</p>
            </section>

            <section className="grid gap-6 border-b border-border py-5 md:grid-cols-2">
              <div>
                <h2 className="mb-3 font-semibold">Stored payment</h2>
                {result.payment ? (
                  <dl className="grid grid-cols-[minmax(110px,auto)_1fr] gap-x-4 gap-y-2 text-sm">
                    <dt className="text-muted-foreground">Reference</dt><dd className="break-all font-mono text-xs">{result.payment.reference}</dd>
                    <dt className="text-muted-foreground">Status</dt><dd>{result.payment.status}</dd>
                    <dt className="text-muted-foreground">Amount</dt><dd>{formatNaira(Math.round(result.payment.amount_kobo / 100))}</dd>
                    <dt className="text-muted-foreground">Currency</dt><dd>{result.payment.currency ?? "Not recorded"}</dd>
                    <dt className="text-muted-foreground">Channel</dt><dd>{result.payment.channel ?? "Not recorded"}</dd>
                    <dt className="text-muted-foreground">Paystack ID</dt><dd>{result.payment.paystack_id ?? "Not recorded"}</dd>
                    <dt className="text-muted-foreground">Created</dt><dd>{formatDate(result.payment.created_at)}</dd>
                    <dt className="text-muted-foreground">Verified</dt><dd>{formatDate(result.payment.verified_at)}</dd>
                  </dl>
                ) : (
                  <p className="text-sm text-muted-foreground">No matching Paystack record was found in the connected database.</p>
                )}
              </div>

              <div>
                <h2 className="mb-3 font-semibold">Record checks</h2>
                {result.integrity_checks.length ? (
                  <ul className="space-y-3">
                    {result.integrity_checks.map((check) => (
                      <li key={check.code} className="flex gap-2 text-sm">
                        <TriangleAlert size={16} className="mt-0.5 shrink-0 text-destructive" />
                        <div>
                          <div className="font-medium">{check.title}</div>
                          <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{check.detail}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="flex items-center gap-2 text-sm text-success"><CircleCheck size={16} /> No predefined inconsistencies were found in the stored fields.</p>
                )}
              </div>
            </section>

            <section className="border-b border-border py-5">
              <h2 className="mb-3 font-semibold">AI findings</h2>
              {result.analysis.findings.length ? (
                <ul className="space-y-4">
                  {result.analysis.findings.map((finding, index) => (
                    <li key={`${finding.title}-${index}`} className="border-l-2 border-border pl-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold">{finding.title}</h3>
                        <span className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${RISK_CLASS[finding.severity]}`}>{finding.severity}</span>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{finding.evidence}</p>
                      <p className="mt-1 text-sm"><span className="font-medium">Suggested review:</span> {finding.recommendation}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">The model found no additional issues beyond the record checks.</p>
              )}
            </section>

            <section className="py-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">Wallet activity around this transaction</h2>
                <span className="text-xs text-muted-foreground">{result.wallet_activity.length} records · within 24 hours</span>
              </div>
              {result.wallet_activity.length ? (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2">When</th>
                        <th className="px-3 py-2">Title / reference</th>
                        <th className="px-3 py-2">Category</th>
                        <th className="px-3 py-2">Type</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                        <th className="px-3 py-2 text-right">Balance after</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.wallet_activity.map((entry) => (
                        <tr key={entry.id} className={`border-t border-border ${entry.is_focus ? "bg-primary-soft/50" : ""}`}>
                          <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{formatDate(entry.created_at)}</td>
                          <td className="px-3 py-2">
                            <div className="font-medium">{entry.title}</div>
                            <div className="font-mono text-[10px] text-muted-foreground">{entry.reference}</div>
                          </td>
                          <td className="px-3 py-2 text-xs">{entry.category}</td>
                          <td className="px-3 py-2 text-xs">{entry.type} · {entry.status}</td>
                          <td className="px-3 py-2 text-right font-medium">{formatNaira(Math.round(entry.amount_kobo / 100))}</td>
                          <td className="px-3 py-2 text-right text-xs text-muted-foreground">{formatNaira(Math.round(entry.balance_after_kobo / 100))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">No wallet activity was recorded in the surrounding 24-hour window.</p>
              )}
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}

function formatDate(value: string | null): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not recorded" : date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
}