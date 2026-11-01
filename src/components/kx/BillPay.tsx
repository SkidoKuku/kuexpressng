import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Smartphone, Wifi, Zap, Tv, Globe, Dice5, Loader2, Check, Search, TicketPercent,
  ChevronDown, Wallet, ShieldCheck, Flame,
} from "lucide-react";
import { toast } from "sonner";
import { formatNaira } from "@/lib/mock-data";
import { useAuth } from "@/hooks/use-auth";
import { getWalletSummary, payBill } from "@/lib/wallet.functions";
import { purchaseVtu, listVtuDataPlans, verifyVtuMeter, listMyVtuTransactions } from "@/lib/vtu.functions";
import { listBillPricing, previewBillCoupon } from "@/lib/bill-pricing.functions";
import { readRememberedCoupon } from "@/lib/coupons.shared";
import {
  VTU_NETWORKS, VTU_DISCOS, isValidPhone, parseDataPlan,
  type ParsedDataPlan, type VtuDisco, type VtuNetwork,
} from "@/lib/vtu.shared";
import { Button } from "@/components/ui/button";

export type BillService = "airtime" | "data" | "electricity" | "tv" | "internet" | "betting";

const SERVICES: { id: BillService; label: string; icon: typeof Smartphone }[] = [
  { id: "airtime", label: "Airtime", icon: Smartphone },
  { id: "data", label: "Data", icon: Wifi },
  { id: "electricity", label: "Electricity", icon: Zap },
  { id: "tv", label: "TV", icon: Tv },
  { id: "internet", label: "Internet", icon: Globe },
  { id: "betting", label: "Betting", icon: Dice5 },
];

const OTHER_PROVIDERS: Record<"tv" | "internet" | "betting", { providers: string[]; label: string; placeholder: string; amounts: number[] }> = {
  tv: { providers: ["DSTV", "GOtv", "Startimes", "Showmax"], label: "Smartcard Number", placeholder: "Enter your smartcard number", amounts: [2500, 4400, 6000, 11000, 19000, 30000] },
  internet: { providers: ["Spectranet", "Smile", "Swift", "ipNX"], label: "Account / Username", placeholder: "Enter your account ID", amounts: [1000, 2000, 5000, 10000, 15000, 20000] },
  betting: { providers: ["SportyBet", "Bet9ja", "BetKing", "MSport", "1xBet", "BangBet", "NairaBet", "22Bet", "Betway", "Football.com", "iLOT Bet", "Parimatch"], label: "User ID", placeholder: "Your betting account ID", amounts: [100, 500, 1000, 2000, 5000, 10000] },
};

type DataTab = "hot" | ParsedDataPlan["bucket"];
const DATA_TABS: { id: DataTab; label: string }[] = [
  { id: "hot", label: "HOT" },
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "other", label: "XtraValue" },
];

function sizeInMb(p: ParsedDataPlan) {
  const m = p.sizeLabel.match(/([\d.]+)(TB|GB|MB)/);
  if (!m) return 0;
  const n = Number(m[1]);
  return m[2] === "TB" ? n * 1_000_000 : m[2] === "GB" ? n * 1000 : n;
}

export function BillPay({ initial = "airtime" }: { initial?: BillService }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [service, setService] = useState<BillService>(initial);
  const [network, setNetwork] = useState<VtuNetwork>("mtn");
  const [netOpen, setNetOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [airtimeId, setAirtimeId] = useState("");
  const [planCode, setPlanCode] = useState("");
  const [dataTab, setDataTab] = useState<DataTab>("hot");
  const [disco, setDisco] = useState<VtuDisco>("enugu");
  const [meterType, setMeterType] = useState<"prepaid" | "postpaid">("prepaid");
  const [meterNo, setMeterNo] = useState("");
  const [customerName, setCustomerName] = useState<string | null>(null);
  const [amount, setAmount] = useState(0);
  const [otherProvider, setOtherProvider] = useState<string>("");
  const [recipient, setRecipient] = useState("");
  const [coupon, setCoupon] = useState("");
  useEffect(() => { const c = readRememberedCoupon(); if (c) setCoupon(c); }, []);
  const [couponDiscount, setCouponDiscount] = useState(0);

  const fetchSummary = useServerFn(getWalletSummary);
  const fetchPlans = useServerFn(listVtuDataPlans);
  const fetchPricing = useServerFn(listBillPricing);
  const verifyMeter = useServerFn(verifyVtuMeter);
  const buy = useServerFn(purchaseVtu);
  const payOther = useServerFn(payBill);
  const fetchHistory = useServerFn(listMyVtuTransactions);
  const checkCoupon = useServerFn(previewBillCoupon);

  useEffect(() => {
    const ch = supabase
      .channel("bill-pricing-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "bill_pricing" }, () => {
        qc.invalidateQueries({ queryKey: ["vtu-plans"] });
        qc.invalidateQueries({ queryKey: ["bill-pricing"] });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);


  const { data: summary } = useQuery({ queryKey: ["wallet-summary"], queryFn: () => fetchSummary(), enabled: !!user });
  const balance = (summary?.balance_kobo ?? 0) / 100;

  const { data: plansRes, isLoading: plansLoading } = useQuery({
    queryKey: ["vtu-plans", network],
    queryFn: () => fetchPlans({ data: { network } }),
    enabled: !!user && service === "data",
  });
  const plans = useMemo(() => (plansRes?.plans ?? []).map(parseDataPlan), [plansRes]);
  const tabPlans = useMemo(() => {
    const sorted = [...plans].sort((a, b) => (a.amount_naira ?? 0) - (b.amount_naira ?? 0));
    if (dataTab === "hot") {
      return sorted.filter((p) => p.days !== null && p.days >= 1 && p.days <= 30 && sizeInMb(p) >= 500 && sizeInMb(p) <= 12500).slice(0, 12);
    }
    return sorted.filter((p) => p.bucket === dataTab);
  }, [plans, dataTab]);
  const selectedPlan = plans.find((p) => p.code === planCode) ?? null;

  const { data: airtimePrices = [] } = useQuery({
    queryKey: ["bill-pricing", "airtime", network],
    queryFn: () => fetchPricing({ data: { service: "airtime", network } }),
    enabled: !!user && service === "airtime",
  });
  const selectedAirtime = airtimePrices.find((r) => r.id === airtimeId) ?? null;

  const { data: history = [] } = useQuery({
    queryKey: ["vtu-history"],
    queryFn: () => fetchHistory({ data: {} }),
    enabled: !!user,
  });

  const isVtu = service === "airtime" || service === "data" || service === "electricity";
  const baseAmount =
    service === "data" ? (selectedPlan?.amount_naira ?? 0)
      : service === "airtime" ? (selectedAirtime ? (selectedAirtime.preset_amount_kobo ?? 0) / 100 : 0)
        : amount;
  const airtimeDiscount = service === "airtime" && selectedAirtime
    ? Math.round(baseAmount * Number(selectedAirtime.discount_percent) / 100) : 0;
  const afterPricing = baseAmount - airtimeDiscount;
  const payable = Math.max(0, afterPricing - couponDiscount / 100);

  function resetSelection() {
    setPlanCode(""); setAirtimeId(""); setAmount(0); setCouponDiscount(0);
  }

  const couponMut = useMutation({
    mutationFn: () => checkCoupon({ data: {
      code: coupon.trim(),
      service,
      network: service === "electricity" ? disco : isVtu ? network : activeOtherProvider,
      amount_kobo: Math.round(afterPricing * 100),
    } }),
    onSuccess: (r) => {
      if (!r.ok) { setCouponDiscount(0); toast.error(r.message); return; }
      setCouponDiscount(r.discount_kobo ?? 0);
      toast.success(`Coupon applied — you save ${formatNaira((r.discount_kobo ?? 0) / 100)}`);
    },
    onError: (e: Error) => { setCouponDiscount(0); toast.error(e.message); },
  });

  const meterMut = useMutation({
    mutationFn: () => verifyMeter({ data: { disco, meter_no: meterNo.trim() } }),
    onSuccess: (r) => {
      if (r.customer_name) { setCustomerName(r.customer_name); toast.success(`Meter verified: ${r.customer_name}`); }
      else { setCustomerName(null); toast.error(r.error ?? "Could not verify this meter number"); }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const refreshWallet = () => {
    for (const key of [["wallet-summary"], ["wallet-transactions"], ["vtu-history"]]) {
      qc.invalidateQueries({ queryKey: key });
    }
  };

  const buyMut = useMutation({
    mutationFn: async (): Promise<{ status: string; message: string }> => {
      const code = coupon.trim() && couponDiscount > 0 ? coupon.trim() : undefined;
      if (service === "electricity") {
        return buy({ data: { service: "electricity", disco, meter_type: meterType, recipient: meterNo.trim(), amount_naira: Math.floor(baseAmount), coupon_code: code } });
      }
      if (service === "data") {
        return buy({ data: { service: "data", network, recipient: phone.trim(), plan_code: planCode, amount_naira: Math.ceil(baseAmount), pricing_id: selectedPlan?.id ?? "", coupon_code: code } });
      }
      if (service === "airtime") {
        return buy({ data: { service: "airtime", network, recipient: phone.trim(), amount_naira: Math.floor(baseAmount), pricing_id: airtimeId, coupon_code: code } });
      }
      const cfg = OTHER_PROVIDERS[service];
      const r = await payOther({ data: { category: service, provider: otherProvider || cfg.providers[0]!, recipient: recipient.trim(), amount_naira: Math.floor(amount), coupon_code: code } });
      return { status: "success", message: r.discount_kobo ? `Payment successful — you saved ${formatNaira(r.discount_kobo / 100)}` : "Payment successful" };
    },
    onSuccess: (r) => {
      if (r.status === "failed" || r.status === "refunded") toast.error(`${r.message} Your wallet has been refunded.`);
      else toast.success(r.message);
      refreshWallet();
      setCouponDiscount(0); setCoupon("");
    },
    onError: (e: Error) => { toast.error(e.message); refreshWallet(); },
  });

  function submit() {
    if (!user) return;
    if (service === "electricity") {
      if (meterNo.trim().length < 6) return toast.error("Enter a valid meter number");
      if (baseAmount < 500) return toast.error("Minimum electricity payment is ₦500");
    } else if (service === "airtime" || service === "data") {
      if (!isValidPhone(phone)) return toast.error("Enter a valid Nigerian phone number");
      if (service === "data" && !selectedPlan) return toast.error("Select a data plan");
      if (service === "airtime" && !selectedAirtime) return toast.error("Select an airtime amount");
    } else {
      if (!recipient.trim()) return toast.error(`Enter your ${OTHER_PROVIDERS[service].label.toLowerCase()}`);
      if (amount < 100) return toast.error("Enter an amount");
    }
    if (payable > balance) return toast.error("Insufficient wallet balance. Fund your wallet to continue.");
    buyMut.mutate();
  }

  const net = VTU_NETWORKS.find((n) => n.id === network)!;
  const other = !isVtu ? OTHER_PROVIDERS[service as "tv" | "internet" | "betting"] : null;
  const activeOtherProvider = otherProvider || other?.providers[0] || "";

  return (
    <div className="mx-auto max-w-3xl px-4 pt-4 md:pt-8 pb-16">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Bills & Recharge</h1>
          <p className="text-sm text-muted-foreground">Pay instantly from your KuExpress wallet.</p>
        </div>
        {user ? (
          <Link to="/wallet" className="inline-flex items-center gap-2 rounded-full bg-card px-3 py-2 text-xs font-semibold shadow-soft">
            <Wallet size={14} className="text-primary" /> {formatNaira(balance)}
          </Link>
        ) : null}
      </div>

      {/* Service switcher */}
      <div className="mt-4 grid grid-cols-6 gap-2">
        {SERVICES.map((s) => {
          const active = service === s.id;
          return (
            <button
              key={s.id}
              onClick={() => { setService(s.id); resetSelection(); setCustomerName(null); setRecipient(""); setOtherProvider(""); }}
              className={`flex flex-col items-center gap-1 rounded-2xl py-3 text-[11px] font-semibold transition-colors ${active ? "bg-primary text-primary-foreground shadow-card" : "bg-card text-foreground shadow-soft"}`}
            >
              <s.icon size={18} /> {s.label}
            </button>
          );
        })}
      </div>

      {/* Recipient card */}
      <div className="mt-4 rounded-2xl bg-card p-4 shadow-card">
        {(service === "airtime" || service === "data") && (
          <div className="relative">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setNetOpen((o) => !o)}
                className="inline-flex items-center gap-1 rounded-full bg-primary-soft pl-1 pr-2 py-1"
                aria-label="Choose network"
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">{net.label.slice(0, 3).toUpperCase()}</span>
                <ChevronDown size={14} className="text-primary" />
              </button>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="tel"
                placeholder="0801 234 5678"
                className="flex-1 bg-transparent text-lg font-semibold tracking-wide outline-none"
              />
              {isValidPhone(phone) && <Check size={18} className="text-success" />}
            </div>
            {netOpen && (
              <div className="absolute left-0 right-0 top-12 z-20 rounded-2xl border border-border bg-card p-2 shadow-elevated">
                {VTU_NETWORKS.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => { setNetwork(n.id); setNetOpen(false); resetSelection(); }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-muted"
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-primary-soft text-[10px] font-bold text-primary">{n.label.slice(0, 3).toUpperCase()}</span>
                    <span className="flex-1 text-left font-medium">{n.label}</span>
                    <span className={`h-4 w-4 rounded-full border-2 ${network === n.id ? "border-primary bg-primary" : "border-muted-foreground/40"}`} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {service === "electricity" && (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-primary-soft text-primary"><Zap size={16} /></span>
              <select
                value={disco}
                onChange={(e) => { setDisco(e.target.value as VtuDisco); setCustomerName(null); setCouponDiscount(0); }}
                className="flex-1 bg-transparent text-sm font-semibold outline-none"
              >
                {VTU_DISCOS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["prepaid", "postpaid"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setMeterType(m)}
                  className={`relative rounded-xl border py-2.5 text-sm font-semibold capitalize ${meterType === m ? "border-primary bg-primary-soft text-primary" : "border-border bg-background text-muted-foreground"}`}
                >
                  {m}
                  {meterType === m && <Check size={12} className="absolute bottom-1 right-1" />}
                </button>
              ))}
            </div>
            <div>
              <div className="text-[11px] font-semibold text-muted-foreground">Meter / Account Number</div>
              <div className="mt-1 flex items-center gap-2 border-b border-border pb-2">
                <input
                  value={meterNo}
                  onChange={(e) => { setMeterNo(e.target.value); setCustomerName(null); }}
                  inputMode="numeric"
                  placeholder="0123456789"
                  className="flex-1 bg-transparent text-lg font-semibold outline-none"
                />
                <button
                  disabled={!user || meterNo.trim().length < 6 || meterMut.isPending}
                  onClick={() => meterMut.mutate()}
                  className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary disabled:opacity-50"
                >
                  {meterMut.isPending ? <Loader2 size={12} className="animate-spin" /> : <Search size={12} />} Verify
                </button>
              </div>
              {customerName && (
                <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-success">
                  <ShieldCheck size={13} /> {customerName}
                </div>
              )}
            </div>
          </div>
        )}

        {other && (
          <div className="space-y-3">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {other.providers.map((p) => (
                <button
                  key={p}
                  onClick={() => setOtherProvider(p)}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${activeOtherProvider === p ? "border-primary bg-primary-soft text-primary" : "border-border bg-background"}`}
                >
                  {p}
                </button>
              ))}
            </div>
            <div>
              <div className="text-[11px] font-semibold text-muted-foreground">{other.label}</div>
              <input
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder={other.placeholder}
                className="mt-1 w-full border-b border-border bg-transparent pb-2 text-lg font-semibold outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {/* Selection grid */}
      <div className="mt-4 rounded-2xl bg-card p-4 shadow-card">
        {service === "data" && (
          <>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Data Plans</h2>
              <span className="text-[11px] text-muted-foreground">{net.label}</span>
            </div>
            <div className="mt-2 flex gap-4 overflow-x-auto border-b border-border">
              {DATA_TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setDataTab(t.id)}
                  className={`shrink-0 pb-2 text-sm font-semibold ${dataTab === t.id ? "border-b-2 border-primary text-primary" : "text-muted-foreground"}`}
                >
                  {t.id === "hot" ? <span className="inline-flex items-center gap-1"><Flame size={13} />{t.label}</span> : t.label}
                </button>
              ))}
            </div>
            {!user ? (
              <SignInPrompt what="see data plans" />
            ) : plansLoading ? (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {Array.from({ length: 9 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" />)}
              </div>
            ) : tabPlans.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No {net.label} plans in this category yet.</p>
            ) : (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {tabPlans.map((p) => {
                  const sel = planCode === p.code;
                  return (
                    <button
                      key={p.code}
                      onClick={() => { setPlanCode(p.code); setCouponDiscount(0); }}
                      className={`relative rounded-xl border p-2.5 text-center transition-colors ${sel ? "border-primary bg-primary-soft" : "border-border bg-background hover:border-primary"}`}
                    >
                      {p.plan_type && p.plan_type !== "Direct" && (
                        <span className="absolute right-1 top-1 rounded bg-accent px-1 text-[8px] font-bold uppercase text-accent-foreground">{p.plan_type}</span>
                      )}
                      <div className={`text-lg font-extrabold leading-tight ${sel ? "text-primary" : ""}`}>{p.sizeLabel}</div>
                      <div className="text-[11px] text-muted-foreground">{p.validityLabel}</div>
                      <div className="mt-1 text-sm font-bold">{p.amount_naira ? formatNaira(p.amount_naira) : "—"}</div>
                    </button>
                  );
                })}
              </div>
            )}
            {selectedPlan && <p className="mt-3 text-xs text-muted-foreground">{selectedPlan.label}</p>}
          </>
        )}

        {service === "airtime" && (
          <>
            <h2 className="font-semibold">Top up</h2>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {airtimePrices.map((row) => {
                const amt = (row.preset_amount_kobo ?? 0) / 100;
                const pct = Number(row.discount_percent);
                const pay = amt - Math.round(amt * pct / 100);
                const sel = airtimeId === row.id;
                return (
                  <button
                    key={row.id}
                    onClick={() => { setAirtimeId(row.id); setCouponDiscount(0); }}
                    className={`rounded-xl border p-3 text-center ${sel ? "border-primary bg-primary-soft" : "border-border bg-background hover:border-primary"}`}
                  >
                    <div className={`text-lg font-extrabold ${sel ? "text-primary" : ""}`}>{formatNaira(amt)}</div>
                    <div className="text-[11px] text-muted-foreground">{pct > 0 ? `Pay ${formatNaira(pay)}` : "Instant"}</div>
                  </button>
                );
              })}
              {airtimePrices.length === 0 && (user ? <p className="col-span-3 py-6 text-center text-sm text-muted-foreground">Loading amounts…</p> : <div className="col-span-3"><SignInPrompt what="see airtime amounts" /></div>)}
            </div>
          </>
        )}

        {(service === "electricity" || other) && (
          <>
            <h2 className="font-semibold">Select Amount</h2>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {(service === "electricity" ? [1000, 2000, 3000, 5000, 10000, 20000] : other!.amounts).map((v) => {
                const sel = amount === v;
                return (
                  <button
                    key={v}
                    onClick={() => { setAmount(v); setCouponDiscount(0); }}
                    className={`rounded-xl border p-3 text-center ${sel ? "border-primary bg-primary-soft" : "border-border bg-background hover:border-primary"}`}
                  >
                    <div className={`text-base font-extrabold ${sel ? "text-primary" : ""}`}>{formatNaira(v)}</div>
                    <div className="text-[11px] text-muted-foreground">Pay {formatNaira(v)}</div>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex items-center gap-2 border-b border-border pb-2">
              <span className="text-muted-foreground">₦</span>
              <input
                type="number"
                inputMode="numeric"
                value={amount || ""}
                onChange={(e) => { setAmount(Number(e.target.value)); setCouponDiscount(0); }}
                placeholder={service === "electricity" ? "Enter amount (min ₦500)" : "Enter amount"}
                className="flex-1 bg-transparent text-sm outline-none"
              />
            </div>
          </>
        )}

        {isVtu && (
          <div className="mt-4 flex gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-input bg-background px-3">
              <TicketPercent size={15} className="text-muted-foreground" />
              <input
                value={coupon}
                onChange={(e) => { setCoupon(e.target.value.toUpperCase()); setCouponDiscount(0); }}
                placeholder="Coupon code"
                className="w-full bg-transparent py-2.5 text-sm outline-none"
              />
            </div>
            <Button variant="secondary" disabled={!user || !coupon.trim() || couponMut.isPending || !afterPricing} onClick={() => couponMut.mutate()}>
              {couponMut.isPending ? <Loader2 className="animate-spin" /> : "Apply"}
            </Button>
          </div>
        )}

        {baseAmount > 0 && (
          <div className="mt-4 space-y-1 rounded-xl bg-muted p-3 text-sm">
            <Row label="Amount" value={formatNaira(baseAmount)} />
            {airtimeDiscount > 0 && <Row label="Discount" value={`- ${formatNaira(airtimeDiscount)}`} accent />}
            {couponDiscount > 0 && <Row label="Coupon" value={`- ${formatNaira(couponDiscount / 100)}`} accent />}
            <Row label="You pay" value={formatNaira(payable)} bold />
          </div>
        )}

        {user ? (
          <Button onClick={submit} disabled={buyMut.isPending || payable <= 0} className="mt-4 h-12 w-full rounded-full text-base">
            {buyMut.isPending && <Loader2 className="animate-spin" />} Pay {formatNaira(payable)}
          </Button>
        ) : (
          <Button asChild className="mt-4 h-12 w-full rounded-full text-base">
            <Link to="/auth">Sign in to pay</Link>
          </Button>
        )}
        {isVtu && <p className="mt-2 text-center text-[11px] text-muted-foreground">Failed purchases are refunded to your wallet automatically.</p>}
      </div>

      {user && isVtu && (
        <>
          <h2 className="mt-8 font-semibold">Recent payments</h2>
          <div className="mt-3 divide-y divide-border rounded-2xl bg-card shadow-card">
            {history.length === 0 && <div className="p-6 text-center text-sm text-muted-foreground">No payments yet.</div>}
            {history.slice(0, 10).map((t) => (
              <div key={t.id} className="flex items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium capitalize">{t.network ? `${t.network.toUpperCase()} ` : ""}{t.service} · {t.recipient}</div>
                  <div className="text-[11px] text-muted-foreground">{new Date(t.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</div>
                  {t.error_message && <div className="mt-0.5 text-[11px] text-destructive">{t.error_message}</div>}
                </div>
                <div className="text-right">
                  <div className="text-sm font-semibold">{formatNaira((t.charged_amount_kobo ?? t.amount_kobo) / 100)}</div>
                  <StatusChip status={t.status} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Row({ label, value, bold, accent }: { label: string; value: string; bold?: boolean; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className={`${bold ? "font-bold" : "font-medium"} ${accent ? "text-success" : ""}`}>{value}</span>
    </div>
  );
}

function SignInPrompt({ what }: { what: string }) {
  return (
    <div className="py-8 text-center text-sm text-muted-foreground">
      <Link to="/auth" className="font-semibold text-primary">Sign in</Link> to {what}.
    </div>
  );
}

function StatusChip({ status }: { status: string }) {
  const cls = status === "success" ? "bg-success/10 text-success"
    : status === "failed" || status === "refunded" ? "bg-destructive/10 text-destructive"
      : "bg-muted text-muted-foreground";
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${cls}`}>{status}</span>;
}
