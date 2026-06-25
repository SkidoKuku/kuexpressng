import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { useState } from "react";
import { Smartphone, Wifi, Zap, Tv, Globe, ChevronRight, Check } from "lucide-react";
import { formatNaira } from "@/lib/mock-data";

export const Route = createFileRoute("/bills")({
  head: () => ({ meta: [{ title: "Bills & Recharge — KuExpress" }] }),
  component: BillsPage,
});

const tabs = [
  { id: "airtime", label: "Airtime", icon: Smartphone, providers: ["MTN", "Airtel", "Glo", "9mobile"] },
  { id: "data", label: "Data", icon: Wifi, providers: ["MTN", "Airtel", "Glo", "9mobile"] },
  { id: "electricity", label: "Electricity", icon: Zap, providers: ["EKEDC", "IKEDC", "AEDC", "PHED", "KEDCO"] },
  { id: "tv", label: "Cable TV", icon: Tv, providers: ["DSTV", "GOtv", "Startimes", "Showmax"] },
  { id: "internet", label: "Internet", icon: Globe, providers: ["Spectranet", "Smile", "Swift", "ipNX"] },
];

function BillsPage() {
  const [active, setActive] = useState("airtime");
  const [amount, setAmount] = useState(1000);
  const tab = tabs.find((t) => t.id === active)!;

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 pt-4 md:pt-8">
        <h1 className="text-2xl md:text-3xl font-bold mb-4">Bills & Recharge</h1>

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
              <div className="grid grid-cols-4 gap-2">
                {tab.providers.map((p) => (
                  <button key={p} className="rounded-xl border border-border bg-background py-2 text-xs font-medium hover:border-primary hover:bg-primary-soft">
                    {p}
                  </button>
                ))}
              </div>
            </Field>

            <Field label={active === "electricity" ? "Meter Number" : active === "tv" ? "Smartcard Number" : "Phone Number"}>
              <input
                placeholder={active === "electricity" ? "0123456789" : "0801 234 5678"}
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
                  <div className="font-semibold text-sm">{formatNaira(184250)}</div>
                </div>
                <Check size={18} className="text-primary" />
              </div>
            </Field>

            <button className="mt-2 w-full rounded-full bg-primary text-primary-foreground font-semibold py-3 text-sm">
              Pay {formatNaira(amount)}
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
