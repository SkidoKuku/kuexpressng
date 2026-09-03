import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { useState } from "react";
import { Smartphone, Wifi, Zap, Tv, Globe, Dice5, ChevronRight, Check, Loader2 } from "lucide-react";
import { formatNaira } from "@/lib/mock-data";
import { useAuth } from "@/hooks/use-auth";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { payBill, getWalletSummary } from "@/lib/wallet.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/bills")({
  head: () => ({ meta: [{ title: "Bills & Recharge — KuExpress" }] }),
  component: BillsPage,
});

const tabs = [
  { id: "airtime", label: "Airtime", icon: Smartphone, providers: ["MTN", "Airtel", "Glo", "9mobile"], recipientLabel: "Phone Number", placeholder: "0801 234 5678" },
  { id: "data", label: "Data", icon: Wifi, providers: ["MTN", "Airtel", "Glo", "9mobile"], recipientLabel: "Phone Number", placeholder: "0801 234 5678" },
  { id: "electricity", label: "Electricity", icon: Zap, providers: ["EKEDC", "IKEDC", "AEDC", "PHED", "KEDCO", "EEDC", "IBEDC", "JED", "KAEDCO", "BEDC", "YEDC"], recipientLabel: "Meter Number", placeholder: "0123456789" },
  { id: "tv", label: "Cable TV", icon: Tv, providers: ["DSTV", "GOtv", "Startimes", "Showmax"], recipientLabel: "Smartcard Number", placeholder: "1234567890" },
  { id: "internet", label: "Internet", icon: Globe, providers: ["Spectranet", "Smile", "Swift", "ipNX"], recipientLabel: "Account / Username", placeholder: "user@example" },
  { id: "betting", label: "Sports Betting", icon: Dice5, providers: ["SportyBet", "Bet9ja", "BetKing", "MSport", "1xBet", "BangBet", "NairaBet", "22Bet", "Betway", "Football.com", "iLOT Bet", "Parimatch"], recipientLabel: "Betting User ID", placeholder: "Your betting account ID" },
];

function BillsPage() {
  const [active, setActive] = useState("airtime");
  const [amount, setAmount] = useState(1000);
  const [provider, setProvider] = useState<string | null>(null);
  const [recipient, setRecipient] = useState("");
  const tab = tabs.find((t) => t.id === active)!;
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const fetchSummary = useServerFn(getWalletSummary);
  const pay = useServerFn(payBill);

  const { data: summary } = useQuery({
    queryKey: ["wallet-summary"],
    queryFn: () => fetchSummary(),
    enabled: !!user,
  });
  const balance = (summary?.balance_kobo ?? 0) / 100;

  const payMut = useMutation({
    mutationFn: () => pay({ data: {
      category: active as "airtime" | "data" | "electricity" | "tv" | "internet" | "betting",
      provider: provider ?? tab.providers[0],
      recipient,
      amount_naira: amount,
    }}),
    onSuccess: () => {
      toast.success("Payment successful");
      setRecipient("");
      qc.invalidateQueries({ queryKey: ["wallet-summary"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const REAL_VTU: string[] = ["airtime", "data", "electricity"];

  function handlePay() {
    if (!user) { navigate({ to: "/auth" }); return; }
    if (REAL_VTU.includes(active)) {
      navigate({ to: "/vtu", search: { service: active as "airtime" | "data" | "electricity" } });
      return;
    }
    if (!recipient.trim()) { toast.error("Enter recipient details"); return; }
    if (amount <= 0) { toast.error("Enter an amount"); return; }
    payMut.mutate();
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 pt-4 md:pt-8">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">Bills & Recharge</h1>
        <Link
          to="/vtu"
          className="mb-4 flex items-center justify-between rounded-2xl bg-primary-soft text-primary px-4 py-3 text-sm font-semibold"
        >
          <span>Instant recharge — airtime, data & electricity</span>
          <ChevronRight size={16} />
        </Link>

        <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0">
          {tabs.map((t) => {
            const a = active === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActive(t.id)}
                className={`shrink-0 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  a ? "bg-primary text-primary-foreground shadow-card" : "bg-card text-foreground shadow-soft"
                }`}
              >
                <t.icon size={15} /> {t.label}
              </button>
            );
          })}
        </div>

        <div className="mt-6 grid md:grid-cols-2 gap-4">
          <div className="bg-card rounded-2xl p-5 shadow-card">
            <h2 className="font-semibold mb-4 flex items-center gap-2">
              <tab.icon size={18} className="text-primary" /> {tab.label}
            </h2>

            <Field label="Provider">
              <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
                {tab.providers.map((p) => {
                  const sel = (provider ?? tab.providers[0]) === p;
                  return (
                    <button key={p} onClick={() => setProvider(p)} className={`rounded-xl border py-2 text-xs font-medium transition-colors ${sel ? "border-primary bg-primary-soft text-primary" : "border-border bg-background hover:border-primary"}`}>
                      {p}
                    </button>
                  );
                })}
              </div>
            </Field>

            <Field label={tab.recipientLabel}>
              <input
                value={recipient} onChange={(e) => setRecipient(e.target.value)}
                placeholder={tab.placeholder}
                className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </Field>

            <Field label="Amount">
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {[500, 1000, 2000, 5000, 10000].map((v) => (
                  <button key={v} onClick={() => setAmount(v)} className="rounded-full bg-muted px-3 py-1 text-xs font-medium hover:bg-primary-soft hover:text-primary">
                    {formatNaira(v)}
                  </button>
                ))}
              </div>
            </Field>

            <Field label="Pay with">
              <div className="rounded-xl border border-border p-3 flex items-center justify-between">
                <div>
                  <div className="text-xs text-muted-foreground">KuExpress Wallet</div>
                  <div className="font-semibold text-sm">{user ? formatNaira(balance) : "Sign in to view"}</div>
                </div>
                <Check size={18} className="text-primary" />
              </div>
            </Field>

            <button
              onClick={handlePay} disabled={payMut.isPending}
              className="mt-2 w-full rounded-full bg-primary text-primary-foreground font-semibold py-3 text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {payMut.isPending && <Loader2 size={14} className="animate-spin" />}
              {user ? `Pay ${formatNaira(amount)}` : "Sign in to pay"}
            </button>
          </div>

          <div className="bg-card rounded-2xl p-5 shadow-card">
            <h3 className="font-semibold mb-3">Recent {tab.label.toLowerCase()} payments</h3>
            <div className="divide-y divide-border">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center justify-between py-3">
                  <div>
                    <div className="text-sm font-medium">{tab.providers[i % tab.providers.length]} · 0801 234 567{i}</div>
                    <div className="text-xs text-muted-foreground">{i} day{i > 1 ? "s" : ""} ago</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold">{formatNaira(1000 * i)}</span>
                    <ChevronRight size={14} className="text-muted-foreground" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-4">
      <label className="block text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">{label}</label>
      {children}
    </div>
  );
}
