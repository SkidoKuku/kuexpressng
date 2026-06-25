import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { transactions, formatNaira } from "@/lib/mock-data";
import { Plus, ArrowDownLeft, ArrowUpRight, Send, Eye, EyeOff } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/wallet")({
  head: () => ({ meta: [{ title: "Wallet — KuExpress" }] }),
  component: WalletPage,
});

function WalletPage() {
  const [hidden, setHidden] = useState(false);
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl px-4 pt-4 md:pt-8">
        <h1 className="text-2xl md:text-3xl font-bold mb-4">My Wallet</h1>

        {/* Balance card */}
        <div className="rounded-3xl bg-gradient-hero p-6 text-primary-foreground shadow-elevated relative overflow-hidden">
          <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-accent/20 blur-2xl" />
          <div className="flex items-center justify-between text-sm opacity-90">
            <span>Available Balance</span>
            <button onClick={() => setHidden((h) => !h)} className="h-7 w-7 grid place-items-center rounded-full bg-white/10">
              {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          <div className="mt-2 text-4xl font-extrabold tracking-tight">
            {hidden ? "₦ • • • • • •" : formatNaira(184250)}
          </div>
          <div className="mt-1 text-xs opacity-80">Wallet ID: KX-3729-AK</div>

          <div className="mt-6 grid grid-cols-3 gap-2">
            <ActionBtn icon={Plus} label="Add" />
            <ActionBtn icon={Send} label="Send" />
            <ActionBtn icon={ArrowDownLeft} label="Request" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 mt-4">
          <StatCard label="Total Funded" value={formatNaira(420000)} />
          <StatCard label="Total Spent" value={formatNaira(235750)} />
        </div>

        {/* Pay shortcuts */}
        <div className="mt-6">
          <h2 className="font-semibold mb-3">Pay with wallet</h2>
          <div className="grid grid-cols-4 gap-3">
            {[
              { l: "Airtime", e: "📱" }, { l: "Data", e: "📶" },
              { l: "Power", e: "⚡" }, { l: "Cable TV", e: "📺" },
            ].map((s) => (
              <Link key={s.l} to="/bills" className="bg-card rounded-2xl p-3 shadow-card text-center">
                <div className="text-2xl">{s.e}</div>
                <div className="text-xs font-medium mt-1">{s.l}</div>
              </Link>
            ))}
          </div>
        </div>

        {/* Transactions */}
        <div className="mt-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">Recent transactions</h2>
            <button className="text-sm text-primary font-medium">View all</button>
          </div>
          <div className="bg-card rounded-2xl shadow-card divide-y divide-border">
            {transactions.map((t) => (
              <div key={t.id} className="flex items-center gap-3 p-4">
                <div className={`h-10 w-10 rounded-full grid place-items-center ${t.type === "credit" ? "bg-success/15 text-success" : "bg-primary-soft text-primary"}`}>
                  {t.type === "credit" ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm truncate">{t.title}</div>
                  <div className="text-xs text-muted-foreground">{t.date}</div>
                </div>
                <div className={`text-sm font-semibold ${t.type === "credit" ? "text-success" : ""}`}>
                  {t.type === "credit" ? "+" : "-"}{formatNaira(t.amount)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function ActionBtn({ icon: Icon, label }: { icon: React.ComponentType<{ size?: number }>; label: string }) {
  return (
    <button className="flex flex-col items-center gap-1.5 rounded-2xl bg-white/15 backdrop-blur py-3 hover:bg-white/20 transition-colors">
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
