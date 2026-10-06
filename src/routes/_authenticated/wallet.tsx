import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { formatNaira } from "@/lib/mock-data";
import { Plus, ArrowDownLeft, ArrowUpRight, Send, Eye, EyeOff, Loader2, Smartphone, Wifi, Zap, Tv, CreditCard, X, Search, Copy, Check } from "lucide-react";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getWalletSummary, transferToWallet, lookupWallet } from "@/lib/wallet.functions";
import { initPaystackFunding, recoverPaystackFunding } from "@/lib/paystack.functions";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/wallet")({
  head: () => ({ meta: [{ title: "Wallet — KuExpress" }] }),
  component: WalletPage,
});


function WalletPage() {
  const [hidden, setHidden] = useState(false);
  const [amount, setAmount] = useState(5000);
  const [showSend, setShowSend] = useState(false);
  const [copied, setCopied] = useState(false);
  const router = useRouter();
  const { user } = useAuth();
  const qc = useQueryClient();
  const fetchSummary = useServerFn(getWalletSummary);
  const initPaystack = useServerFn(initPaystackFunding);
  const recoverFunding = useServerFn(recoverPaystackFunding);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["wallet-summary"],
    queryFn: () => fetchSummary(),
  });

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`wallet-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "wallet_transactions", filter: `user_id=eq.${user.id}` },
        () => qc.invalidateQueries({ queryKey: ["wallet-summary"] }),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "wallets", filter: `user_id=eq.${user.id}` },
        () => qc.invalidateQueries({ queryKey: ["wallet-summary"] }),
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, qc]);

  const fundMut = useMutation({
    mutationFn: (n: number) => initPaystack({ data: { amount_naira: n, callback_url: `${window.location.origin}/wallet/paystack-callback` } }),
    onSuccess: (r) => {
      toast.success("Redirecting to Paystack…");
      window.location.href = r.authorization_url;
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const recoverMut = useMutation({
    mutationFn: () => recoverFunding({}),
    onSuccess: async (r) => {
      if (r.credited > 0) {
        toast.success(`${r.credited} payment(s) confirmed — wallet credited.`);
        await qc.invalidateQueries();
      } else if (r.checked === 0) {
        toast.info("No pending payments to re-check.");
      } else {
        toast.info("No confirmed payments found yet. Try again shortly.");
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Quietly re-check Paystack whenever the wallet opens, so any confirmed
  // deposit that never reached us (closed tab, missed redirect) is credited.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    recoverFunding({})
      .then(async (r) => {
        if (cancelled || r.credited === 0) return;
        toast.success(`${r.credited} confirmed deposit(s) added to your wallet.`);
        await qc.invalidateQueries();
      })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);


  const balance = (data?.balance_kobo ?? 0) / 100;
  const credits = (data?.transactions ?? []).filter((t) => t.type === "credit").reduce((s, t) => s + t.amount_kobo, 0) / 100;
  const debits = (data?.transactions ?? []).filter((t) => t.type === "debit").reduce((s, t) => s + t.amount_kobo, 0) / 100;

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl px-4 pt-4 md:pt-8">
        <h1 className="text-2xl md:text-3xl font-bold mb-4">My Wallet</h1>

        <div className="rounded-3xl bg-gradient-hero p-6 text-primary-foreground shadow-elevated relative overflow-hidden">
          <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-accent/20 blur-2xl" />
          <div className="flex items-center justify-between text-sm opacity-90">
            <span>Available Balance</span>
            <button onClick={() => setHidden((h) => !h)} className="h-7 w-7 grid place-items-center rounded-full bg-white/10">
              {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          <div className="mt-2 text-4xl font-extrabold tracking-tight">
            {isLoading ? "—" : hidden ? "₦ • • • • • •" : formatNaira(balance)}
          </div>
          <button
            onClick={() => {
              if (!data?.wallet_code) return;
              navigator.clipboard.writeText(data.wallet_code);
              setCopied(true); setTimeout(() => setCopied(false), 1500);
              toast.success("Wallet ID copied");
            }}
            className="mt-1 inline-flex items-center gap-1.5 text-xs opacity-90 hover:opacity-100"
          >
            Wallet ID: <span className="font-mono">{data?.wallet_code || "—"}</span>
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>

          <div className="mt-6 grid grid-cols-3 gap-2">
            <ActionBtn icon={Plus} label="Add" onClick={() => document.getElementById("fund-card")?.scrollIntoView({ behavior: "smooth" })} />
            <ActionBtn icon={Send} label="Send" onClick={() => setShowSend(true)} />
            <ActionBtn icon={ArrowDownLeft} label="Receive" onClick={() => {
              if (!data?.wallet_code) return;
              navigator.clipboard.writeText(data.wallet_code);
              toast.success("Share your Wallet ID to receive funds");
            }} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 mt-4">
          <StatCard label="Total Credits" value={formatNaira(credits)} />
          <StatCard label="Total Debits" value={formatNaira(debits)} />
        </div>

        {/* Fund wallet */}
        <div id="fund-card" className="mt-6 bg-card rounded-2xl p-5 shadow-card">
          <h2 className="font-semibold mb-1">Add funds</h2>
          <p className="text-xs text-muted-foreground mb-4">Secure top-up powered by Paystack — card, bank transfer, USSD.</p>
          <input
            type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))}
            className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            {[1000, 2000, 5000, 10000, 20000, 50000].map((v) => (
              <button key={v} onClick={() => setAmount(v)} className="rounded-full bg-muted px-3 py-1 text-xs font-medium hover:bg-primary-soft hover:text-primary">
                {formatNaira(v)}
              </button>
            ))}
          </div>
          <button
            onClick={() => fundMut.mutate(amount)}
            disabled={fundMut.isPending || amount < 100}
            className="mt-3 w-full rounded-full bg-primary text-primary-foreground font-semibold py-3 text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {fundMut.isPending ? <Loader2 size={14} className="animate-spin" /> : <CreditCard size={14} />}
            Pay {formatNaira(amount)} with Paystack
          </button>
          <button
            onClick={() => recoverMut.mutate()}
            disabled={recoverMut.isPending}
            className="mt-2 w-full rounded-full border border-input py-2.5 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            {recoverMut.isPending ? "Checking your payments…" : "Paid but balance not updated? Re-check"}
          </button>
        </div>


        <div className="mt-6">
          <h2 className="font-semibold mb-3">Pay with wallet</h2>
          <div className="grid grid-cols-4 gap-3">
            {[
              { l: "Airtime", Icon: Smartphone },
              { l: "Data", Icon: Wifi },
              { l: "Power", Icon: Zap },
              { l: "Cable TV", Icon: Tv },
            ].map((s) => (
              <Link key={s.l} to="/bills" className="bg-card rounded-2xl p-3 shadow-card text-center">
                <div className="h-10 w-10 mx-auto rounded-xl bg-primary-soft text-primary grid place-items-center">
                  <s.Icon size={18} />
                </div>
                <div className="text-xs font-medium mt-1.5">{s.l}</div>
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">Recent transactions</h2>
          </div>
          <div className="bg-card rounded-2xl shadow-card divide-y divide-border">
            {isLoading && <div className="p-6 text-center text-sm text-muted-foreground">Loading…</div>}
            {!isLoading && (data?.transactions.length ?? 0) === 0 && (
              <div className="p-6 text-center text-sm text-muted-foreground">No transactions yet. Add funds to get started.</div>
            )}
            {data?.transactions.map((t) => (
              <div key={t.id} className="flex items-center gap-3 p-4">
                <div className={`h-10 w-10 rounded-full grid place-items-center ${t.type === "credit" ? "bg-success/15 text-success" : "bg-primary-soft text-primary"}`}>
                  {t.type === "credit" ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm truncate">{t.title}</div>
                  <div className="text-xs text-muted-foreground">{new Date(t.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</div>
                </div>
                <div className={`text-sm font-semibold ${t.type === "credit" ? "text-success" : ""}`}>
                  {t.type === "credit" ? "+" : "-"}{formatNaira(t.amount_kobo / 100)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      {showSend && <SendDialog balance={balance} onClose={() => setShowSend(false)} />}
    </AppShell>
  );
}

function SendDialog({ balance, onClose }: { balance: number; onClose: () => void }) {
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const [amt, setAmt] = useState(1000);
  const [note, setNote] = useState("");
  const [recipient, setRecipient] = useState<{ name: string; wallet_code: string } | null>(null);
  const lookup = useServerFn(lookupWallet);
  const transfer = useServerFn(transferToWallet);

  const lookupMut = useMutation({
    mutationFn: (c: string) => lookup({ data: { recipient_code: c } }),
    onSuccess: (r) => {
      if (!r.found) {
        setRecipient(null);
        toast.error(r.self ? "You can't transfer to your own wallet" : "Wallet ID not found");
      } else {
        setRecipient({ name: r.name, wallet_code: r.wallet_code });
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const sendMut = useMutation({
    mutationFn: () => transfer({ data: { recipient_code: code.trim(), amount_naira: Math.floor(amt), note: note.trim() || null } }),
    onSuccess: (r) => {
      toast.success(`Sent ${formatNaira(amt)} to ${r.recipient_name || "recipient"}`);
      qc.invalidateQueries({ queryKey: ["wallet-summary"] });
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function submit() {
    if (!recipient) return toast.error("Verify the recipient's Wallet ID first");
    if (amt < 100) return toast.error("Minimum transfer is ₦100");
    if (amt > balance) return toast.error("Insufficient wallet balance");
    sendMut.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm grid place-items-end md:place-items-center p-0 md:p-4" onClick={onClose}>
      <div className="bg-card w-full md:max-w-md rounded-t-3xl md:rounded-3xl shadow-elevated" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-bold">Send to wallet</h2>
          <button onClick={onClose} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted"><X size={16} /></button>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Recipient Wallet ID</label>
            <div className="mt-1 flex gap-2">
              <input
                value={code}
                onChange={(e) => { setCode(e.target.value.toUpperCase()); setRecipient(null); }}
                placeholder="e.g. KX-AB12CD"
                className="flex-1 rounded-xl border border-input bg-background px-4 py-2.5 text-sm font-mono uppercase"
              />
              <button
                type="button"
                disabled={code.trim().length < 4 || lookupMut.isPending}
                onClick={() => lookupMut.mutate(code.trim())}
                className="rounded-xl bg-primary-soft text-primary px-4 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
              >
                {lookupMut.isPending ? <Loader2 size={12} className="animate-spin" /> : <Search size={12} />} Verify
              </button>
            </div>
            {recipient && (
              <div className="mt-2 rounded-xl bg-success/10 text-success text-xs px-3 py-2 inline-flex items-center gap-2">
                <Check size={12} /> Sending to <strong>{recipient.name}</strong> ({recipient.wallet_code})
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground">Amount (₦)</label>
            <input
              type="number" value={amt || ""} onChange={(e) => setAmt(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
            />
            <div className="mt-1 text-[11px] text-muted-foreground">Available: {formatNaira(balance)}</div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground">Note (optional)</label>
            <input
              value={note} onChange={(e) => setNote(e.target.value)} maxLength={140}
              placeholder="What's it for?"
              className="mt-1 w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
            />
          </div>

          <button
            onClick={submit}
            disabled={sendMut.isPending || !recipient}
            className="w-full rounded-full bg-primary text-primary-foreground font-semibold py-3 text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {sendMut.isPending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            Send {formatNaira(amt || 0)}
          </button>
        </div>
      </div>
    </div>
  );
}

function ActionBtn({ icon: Icon, label, onClick }: { icon: React.ComponentType<{ size?: number }>; label: string; onClick?: () => void }) {
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-1.5 rounded-2xl bg-white/15 backdrop-blur py-3 hover:bg-white/20 transition-colors">
      <Icon size={18} />
      <span className="text-xs font-medium">{label}</span>
    </button>
  );
}
function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card rounded-2xl p-4 shadow-card">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-bold mt-0.5">{value}</div>
    </div>
  );
}
