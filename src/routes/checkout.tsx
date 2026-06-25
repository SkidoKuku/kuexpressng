import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { formatNaira } from "@/lib/mock-data";
import { Wallet, CreditCard, Building2, Check } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/checkout")({
  head: () => ({ meta: [{ title: "Checkout — KuExpress" }] }),
  component: CheckoutPage,
});

function CheckoutPage() {
  const [method, setMethod] = useState("wallet");
  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 pt-4 md:pt-8">
        <h1 className="text-2xl md:text-3xl font-bold mb-4">Checkout</h1>

        <div className="grid md:grid-cols-3 gap-4">
          <div className="md:col-span-2 space-y-4">
            <Panel title="Customer information">
              <div className="grid grid-cols-2 gap-3">
                <Input label="Full name" placeholder="Amaka Okeke" />
                <Input label="Phone" placeholder="0801 234 5678" />
                <Input label="Email" placeholder="amaka@email.com" className="col-span-2" />
              </div>
            </Panel>

            <Panel title="Delivery address">
              <div className="grid grid-cols-2 gap-3">
                <Input label="Address" placeholder="12 Allen Avenue" className="col-span-2" />
                <Input label="City" placeholder="Ikeja" />
                <Input label="State" placeholder="Lagos" />
                <Input label="Order notes (optional)" placeholder="Leave at gate" className="col-span-2" />
              </div>
            </Panel>

            <Panel title="Payment method">
              <div className="space-y-2">
                {[
                  { id: "wallet", label: "KuExpress Wallet", sub: formatNaira(184250) + " available", icon: Wallet },
                  { id: "paystack", label: "Card via Paystack", sub: "Visa, Mastercard, Verve", icon: CreditCard },
                  { id: "bank", label: "Bank Transfer", sub: "Manual confirmation", icon: Building2 },
                ].map((m) => {
                  const a = method === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setMethod(m.id)}
                      className={`w-full flex items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${
                        a ? "border-primary bg-primary-soft" : "border-border bg-background"
                      }`}
                    >
                      <div className={`h-10 w-10 rounded-xl grid place-items-center ${a ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                        <m.icon size={16} />
                      </div>
                      <div className="flex-1">
                        <div className="text-sm font-semibold">{m.label}</div>
                        <div className="text-xs text-muted-foreground">{m.sub}</div>
                      </div>
                      {a && <Check size={16} className="text-primary" />}
                    </button>
                  );
                })}
              </div>
            </Panel>
          </div>

          <div className="bg-card rounded-2xl p-5 shadow-card h-fit md:sticky md:top-20">
            <h2 className="font-semibold mb-3">Order summary</h2>
            <div className="space-y-1 text-sm">
              <Row label="Items (3)" value={formatNaira(91900)} />
              <Row label="Shipping" value="Free" />
              <Row label="Tax" value={formatNaira(0)} />
              <div className="border-t border-border my-3" />
              <Row label="Total" value={formatNaira(91900)} bold />
            </div>
            <Link to="/orders" className="mt-4 block text-center rounded-full bg-primary text-primary-foreground font-semibold py-3 text-sm">
              Place order
            </Link>
            <p className="mt-2 text-[11px] text-center text-muted-foreground">
              You'll receive an email receipt and order confirmation.
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-card rounded-2xl p-5 shadow-card">
      <h2 className="font-semibold mb-4">{title}</h2>
      {children}
    </div>
  );
}
function Input({ label, className = "", ...props }: { label: string; className?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={className}>
      <label className="block text-xs font-semibold text-muted-foreground mb-1.5 uppercase tracking-wide">{label}</label>
      <input {...props} className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring" />
    </div>
  );
}
function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between py-1 ${bold ? "font-bold text-base" : ""}`}>
      <span className={bold ? "" : "text-muted-foreground"}>{label}</span>
      <span>{value}</span>
    </div>
  );
}
