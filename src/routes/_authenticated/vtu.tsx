import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Smartphone, Wifi, Zap, Loader2, Check, Search } from "lucide-react";
import { toast } from "sonner";
import { formatNaira } from "@/lib/mock-data";
import { getWalletSummary } from "@/lib/wallet.functions";
import {
  purchaseVtu,
  listVtuDataPlans,
  verifyVtuMeter,
  listMyVtuTransactions,
} from "@/lib/vtu.functions";
import {
  VTU_NETWORKS,
  VTU_DISCOS,
  isValidPhone,
  parseDataPlan,
  DATA_BUCKETS,
  type ParsedDataPlan,
  type VtuDisco,
  type VtuNetwork,
  type VtuService,
} from "@/lib/vtu.shared";

export const Route = createFileRoute("/_authenticated/vtu")({
  validateSearch: (search: Record<string, unknown>): { service?: VtuService } => {
    const s = search["service"];
    return s === "airtime" || s === "data" || s === "electricity" ? { service: s } : {};
  },
  head: () => ({
    meta: [
      { title: "Instant Recharge — Airtime, Data & Electricity | KuExpress" },
      {
        name: "description",
        content:
          "Buy airtime and data, and pay electricity bills instantly from your KuExpress wallet with automatic refunds on failure.",
      },
      { property: "og:title", content: "Instant Recharge — KuExpress" },
      {
        property: "og:description",
        content: "Airtime, data and electricity paid straight from your KuExpress wallet.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VtuPage,
});

const SERVICE_TABS: { id: VtuService; label: string; icon: typeof Smartphone }[] = [
  { id: "airtime", label: "Airtime", icon: Smartphone },
  { id: "data", label: "Data", icon: Wifi },
  { id: "electricity", label: "Electricity", icon: Zap },
];

function VtuPage() {
  const qc = useQueryClient();
  const { service: initialService } = Route.useSearch();
  const [service, setService] = useState<VtuService>(initialService ?? "airtime");
  const [network, setNetwork] = useState<VtuNetwork>("mtn");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState(1000);
  const [planCode, setPlanCode] = useState("");
  const [bucket, setBucket] = useState<ParsedDataPlan["bucket"]>("monthly");
  const [disco, setDisco] = useState<VtuDisco>("eko");
  const [meterType, setMeterType] = useState<"prepaid" | "postpaid">("prepaid");
  const [meterNo, setMeterNo] = useState("");
  const [customerName, setCustomerName] = useState<string | null>(null);

  const fetchSummary = useServerFn(getWalletSummary);
  const fetchPlans = useServerFn(listVtuDataPlans);
  const verifyMeter = useServerFn(verifyVtuMeter);
  const buy = useServerFn(purchaseVtu);
  const fetchHistory = useServerFn(listMyVtuTransactions);

  const { data: summary } = useQuery({
    queryKey: ["wallet-summary"],
    queryFn: () => fetchSummary(),
  });
  const balance = (summary?.balance_kobo ?? 0) / 100;

  const { data: plansRes, isLoading: plansLoading } = useQuery({
    queryKey: ["vtu-plans", network],
    queryFn: () => fetchPlans({ data: { network } }),
    enabled: service === "data",
  });
  const plans = useMemo(
    () => (plansRes?.plans ?? []).map(parseDataPlan),
    [plansRes],
  );

  const availableBuckets = useMemo(
    () => DATA_BUCKETS.filter((b) => plans.some((p) => p.bucket === b.id)),
    [plans],
  );
  const activeBucket = availableBuckets.some((b) => b.id === bucket)
    ? bucket
    : (availableBuckets[0]?.id ?? "daily");
  const bucketPlans = useMemo(
    () =>
      plans
        .filter((p) => p.bucket === activeBucket)
        .sort((a, b) => (a.amount_naira ?? 0) - (b.amount_naira ?? 0)),
    [plans, activeBucket],
  );

  const { data: history = [], isLoading: historyLoading } = useQuery({
    queryKey: ["vtu-history"],
    queryFn: () => fetchHistory({ data: {} }),
  });

  const selectedPlan = useMemo(
    () => plans.find((p) => p.code === planCode) ?? null,
    [plans, planCode],
  );
  const payable = service === "data" ? (selectedPlan?.amount_naira ?? amount) : amount;

  const meterMut = useMutation({
    mutationFn: () => verifyMeter({ data: { disco, meter_no: meterNo.trim() } }),
    onSuccess: (r) => {
      if (r.customer_name) {
        setCustomerName(r.customer_name);
        toast.success(`Meter verified: ${r.customer_name}`);
      } else {
        setCustomerName(null);
        toast.error(r.error ?? "Could not verify this meter number");
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const buyMut = useMutation({
    mutationFn: () => {
      if (service === "electricity") {
        return buy({
          data: {
            service: "electricity" as const,
            disco,
            meter_type: meterType,
            recipient: meterNo.trim(),
            amount_naira: Math.floor(payable),
          },
        });
      }
      if (service === "data") {
        return buy({
          data: {
            service: "data" as const,
            network,
            recipient: phone.trim(),
            plan_code: planCode,
            amount_naira: Math.floor(payable),
          },
        });
      }
      return buy({
        data: {
          service: "airtime" as const,
          network,
          recipient: phone.trim(),
          amount_naira: Math.floor(payable),
        },
      });
    },
    onSuccess: (r) => {
      if (r.status === "failed") toast.error(r.message);
      else toast.success(r.message);
      qc.invalidateQueries({ queryKey: ["wallet-summary"] });
      qc.invalidateQueries({ queryKey: ["vtu-history"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function submit() {
    if (service === "electricity") {
      if (meterNo.trim().length < 6) return toast.error("Enter a valid meter number");
      if (payable < 500) return toast.error("Minimum electricity payment is ₦500");
    } else {
      if (!isValidPhone(phone)) return toast.error("Enter a valid Nigerian phone number");
      if (service === "data" && !planCode) return toast.error("Select a data plan");
      if (payable < 50) return toast.error("Minimum amount is ₦50");
    }
    if (payable > balance) return toast.error("Insufficient wallet balance");
    buyMut.mutate();
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl px-4 pt-4 md:pt-8 pb-16">
        <h1 className="text-2xl md:text-3xl font-bold">Instant Recharge</h1>
        <p className="text-sm text-muted-foreground">
          Airtime, data and electricity paid straight from your wallet. Balance:{" "}
          {formatNaira(balance)}
        </p>

        <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
          {SERVICE_TABS.map((t) => {
            const active = service === t.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setService(t.id);
                  setCustomerName(null);
                }}
                className={`shrink-0 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-primary text-primary-foreground shadow-card"
                    : "bg-card text-foreground shadow-soft"
                }`}
              >
                <t.icon size={14} /> {t.label}
              </button>
            );
          })}
        </div>

        <div className="mt-4 bg-card rounded-2xl p-5 shadow-card space-y-4">
          {service !== "electricity" && (
            <>
              <div>
                <label className="text-xs font-semibold text-muted-foreground">Network</label>
                <div className="mt-1 flex flex-wrap gap-2">
                  {VTU_NETWORKS.map((n) => (
                    <button
                      key={n.id}
                      onClick={() => {
                        setNetwork(n.id);
                        setPlanCode("");
                      }}
                      className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
                        network === n.id ? "bg-primary text-primary-foreground" : "bg-muted"
                      }`}
                    >
                      {n.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">Phone number</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  inputMode="tel"
                  placeholder="0801 234 5678"
                  className="mt-1 w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                />
              </div>
            </>
          )}

          {service === "data" && (
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Data plan</label>

              <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                {availableBuckets.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => setBucket(b.id)}
                    className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold ${
                      activeBucket === b.id ? "bg-primary text-primary-foreground" : "bg-muted"
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              {plansLoading && (
                <div className="mt-3 grid grid-cols-2 md:grid-cols-3 gap-2">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-20 rounded-2xl bg-muted animate-pulse" />
                  ))}
                </div>
              )}

              {!plansLoading && (
                <div className="mt-3 grid grid-cols-2 md:grid-cols-3 gap-2">
                  {bucketPlans.map((p) => {
                    const sel = planCode === p.code;
                    return (
                      <button
                        key={p.code}
                        onClick={() => setPlanCode(p.code)}
                        className={`rounded-2xl border p-3 text-left transition-colors ${
                          sel
                            ? "border-primary bg-primary-soft"
                            : "border-border bg-background hover:border-primary"
                        }`}
                      >
                        <div className={`text-base font-bold ${sel ? "text-primary" : ""}`}>
                          {p.sizeLabel}
                        </div>
                        <div className="text-[11px] text-muted-foreground">{p.validityLabel}</div>
                        <div className="mt-1 text-sm font-semibold">
                          {p.amount_naira ? formatNaira(p.amount_naira) : "—"}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {!plansLoading && bucketPlans.length === 0 && (
                <p className="mt-3 text-xs text-muted-foreground">
                  No {network.toUpperCase()} plans available in this category right now.
                </p>
              )}
              {selectedPlan && (
                <p className="mt-2 text-[11px] text-muted-foreground">{selectedPlan.label}</p>
              )}
              {plansRes?.error && <p className="mt-1 text-xs text-destructive">{plansRes.error}</p>}
            </div>
          )}

          {service === "electricity" && (
            <>
              <div>
                <label className="text-xs font-semibold text-muted-foreground">
                  Distribution company
                </label>
                <select
                  value={disco}
                  onChange={(e) => {
                    setDisco(e.target.value as VtuDisco);
                    setCustomerName(null);
                  }}
                  className="mt-1 w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                >
                  {VTU_DISCOS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                {(["prepaid", "postpaid"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMeterType(m)}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize ${
                      meterType === m ? "bg-primary text-primary-foreground" : "bg-muted"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground">Meter number</label>
                <div className="mt-1 flex gap-2">
                  <input
                    value={meterNo}
                    onChange={(e) => {
                      setMeterNo(e.target.value);
                      setCustomerName(null);
                    }}
                    inputMode="numeric"
                    placeholder="0123456789"
                    className="flex-1 rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  />
                  <button
                    type="button"
                    disabled={meterNo.trim().length < 6 || meterMut.isPending}
                    onClick={() => meterMut.mutate()}
                    className="rounded-xl bg-primary-soft text-primary px-4 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                  >
                    {meterMut.isPending ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <Search size={12} />
                    )}
                    Verify
                  </button>
                </div>
                {customerName && (
                  <div className="mt-2 inline-flex items-center gap-2 rounded-xl bg-success/10 text-success text-xs px-3 py-2">
                    <Check size={12} /> {customerName}
                  </div>
                )}
              </div>
            </>
          )}

          {service !== "data" && (
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Amount (₦)</label>
              <input
                type="number"
                value={amount || ""}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {(service === "electricity"
                  ? [1000, 2000, 5000, 10000, 20000]
                  : [100, 200, 500, 1000, 2000]
                ).map((v) => (
                  <button
                    key={v}
                    onClick={() => setAmount(v)}
                    className="rounded-full bg-muted px-3 py-1 text-xs font-medium hover:bg-primary-soft hover:text-primary"
                  >
                    {formatNaira(v)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            onClick={submit}
            disabled={buyMut.isPending}
            className="w-full rounded-full bg-primary text-primary-foreground font-semibold py-3 text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {buyMut.isPending ? <Loader2 size={14} className="animate-spin" /> : null}
            Pay {formatNaira(payable || 0)}
          </button>
          <p className="text-[11px] text-muted-foreground text-center">
            If a purchase fails, your wallet is refunded automatically.
          </p>
        </div>

        <h2 className="mt-8 font-semibold">Recharge history</h2>
        <div className="mt-3 bg-card rounded-2xl shadow-card divide-y divide-border">
          {historyLoading && (
            <div className="p-6 text-center text-sm text-muted-foreground">Loading…</div>
          )}
          {!historyLoading && history.length === 0 && (
            <div className="p-6 text-center text-sm text-muted-foreground">No recharges yet.</div>
          )}
          {history.map((t) => (
            <div key={t.id} className="flex items-center gap-3 p-4">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate capitalize">
                  {t.network ? `${t.network.toUpperCase()} ` : ""}
                  {t.service} · {t.recipient}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {new Date(t.created_at).toLocaleString("en-NG", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                  {" · "}
                  <span className="font-mono">{t.reference}</span>
                </div>
                {t.error_message && (
                  <div className="text-[11px] text-destructive mt-0.5">{t.error_message}</div>
                )}
              </div>
              <div className="text-right">
                <div className="text-sm font-semibold">{formatNaira(t.amount_kobo / 100)}</div>
                <StatusChip status={t.status} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}

function StatusChip({ status }: { status: string }) {
  const cls =
    status === "success"
      ? "bg-success/10 text-success"
      : status === "failed" || status === "refunded"
        ? "bg-destructive/10 text-destructive"
        : "bg-muted text-muted-foreground";
  return (
    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${cls}`}>{status}</span>
  );
}
