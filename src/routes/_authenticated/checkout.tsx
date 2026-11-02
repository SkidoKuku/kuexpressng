import { createFileRoute, useRouter } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { formatNaira } from "@/lib/mock-data";
import { Wallet, CreditCard, Building2, Check, Loader2, TicketPercent } from "lucide-react";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getCart } from "@/lib/cart.functions";
import { placeOrder, previewCheckoutCoupon } from "@/lib/orders.functions";
import { readRememberedCoupon } from "@/lib/coupons.shared";
import { getWalletSummary } from "@/lib/wallet.functions";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/checkout")({
  head: () => ({ meta: [
    { title: "Checkout — KuExpress" },
    { name: "description", content: "Review your cart, apply a coupon and pay from your KuExpress wallet." },
    { property: "og:title", content: "Checkout — KuExpress" },
    { property: "og:description", content: "Review your cart, apply a coupon and pay from your KuExpress wallet." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: CheckoutPage,
});

function CheckoutPage() {
  const router = useRouter();
  const { user } = useAuth();
  const fetchCart = useServerFn(getCart);
  const fetchWallet = useServerFn(getWalletSummary);
  const place = useServerFn(placeOrder);
  const checkCoupon = useServerFn(previewCheckoutCoupon);
  const [coupon, setCoupon] = useState("");
  const [discount, setDiscount] = useState(0);
  useEffect(() => { const c = readRememberedCoupon(); if (c) setCoupon(c); }, []);

  const { data: items = [] } = useQuery({ queryKey: ["cart"], queryFn: () => fetchCart() });
  const { data: wallet } = useQuery({ queryKey: ["wallet-summary"], queryFn: () => fetchWallet() });

  const subtotal = items.reduce((s, it) => s + (it.product?.price_kobo ?? 0) * it.qty, 0) / 100;
  const shipping = subtotal >= 25000 ? 0 : 1500;
  const total = Math.max(0, subtotal + shipping - discount / 100);
  const walletBalance = (wallet?.balance_kobo ?? 0) / 100;
  const insufficient = total > walletBalance;

  const [method, setMethod] = useState("wallet");
  const [form, setForm] = useState({
    delivery_name: user?.user_metadata?.full_name ?? "",
    delivery_phone: user?.user_metadata?.phone ?? "",
    delivery_address: "",
    delivery_city: "",
    delivery_state: "",
    notes: "",
  });

  // Cart changes invalidate an applied coupon so the shown total always matches the charge.
  const cartKey = items.map((it) => `${it.product?.id}:${it.qty}`).join(",");
  useEffect(() => { setDiscount(0); }, [cartKey]);

  const couponMut = useMutation({
    mutationFn: () => checkCoupon({ data: { code: coupon.trim() } }),
    onSuccess: (r) => {
      if (!r.ok) { setDiscount(0); toast.error(r.message); return; }
      setDiscount(r.discount_kobo ?? 0);
      toast.success(`Coupon applied — you save ${formatNaira((r.discount_kobo ?? 0) / 100)}`);
    },
    onError: (e: Error) => { setDiscount(0); toast.error(e.message); },
  });

  const orderMut = useMutation({
    mutationFn: () => place({
      data: {
        delivery_name: form.delivery_name,
        delivery_phone: form.delivery_phone,
        delivery_address: form.delivery_address,
        delivery_city: form.delivery_city,
        delivery_state: form.delivery_state,
        notes: form.notes || undefined,
        payment_method: "wallet",
        coupon_code: discount > 0 ? coupon.trim() : undefined,
      },
    }),
    onSuccess: (order: { order_code?: string } | null) => {
      toast.success(`Order ${order?.order_code ?? ""} placed!`);
      router.navigate({ to: "/orders" });
      router.invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const canSubmit = items.length > 0 && !insufficient && form.delivery_name && form.delivery_phone && form.delivery_address && form.delivery_city && form.delivery_state;

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 pt-4 md:pt-8">
        <h1 className="text-2xl md:text-3xl font-bold mb-4">Checkout</h1>

        <div className="grid md:grid-cols-3 gap-4">
          <div className="md:col-span-2 space-y-4">
            <Panel title="Customer information">
              <div className="grid grid-cols-2 gap-3">
                <Input label="Full name" value={form.delivery_name} onChange={(e) => setForm((f) => ({ ...f, delivery_name: e.target.value }))} placeholder="Amaka Okeke" />
                <Input label="Phone" value={form.delivery_phone} onChange={(e) => setForm((f) => ({ ...f, delivery_phone: e.target.value }))} placeholder="0801 234 5678" />
              </div>
            </Panel>

            <Panel title="Delivery address">
              <div className="grid grid-cols-2 gap-3">
                <Input label="Address" value={form.delivery_address} onChange={(e) => setForm((f) => ({ ...f, delivery_address: e.target.value }))} placeholder="12 Allen Avenue" className="col-span-2" />
                <Input label="City" value={form.delivery_city} onChange={(e) => setForm((f) => ({ ...f, delivery_city: e.target.value }))} placeholder="Ikeja" />
                <Input label="State" value={form.delivery_state} onChange={(e) => setForm((f) => ({ ...f, delivery_state: e.target.value }))} placeholder="Lagos" />
                <Input label="Order notes (optional)" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Leave at gate" className="col-span-2" />
              </div>
            </Panel>

            <Panel title="Payment method">
              <div className="space-y-2">
                {[
                  { id: "wallet", label: "KuExpress Wallet", sub: `${formatNaira(walletBalance)} available`, icon: Wallet, disabled: false },
                  { id: "paystack", label: "Card via Paystack", sub: "Coming soon", icon: CreditCard, disabled: true },
                  { id: "bank", label: "Bank Transfer", sub: "Coming soon", icon: Building2, disabled: true },
                ].map((m) => {
                  const a = method === m.id;
                  return (
                    <button
                      key={m.id}
                      disabled={m.disabled}
                      onClick={() => setMethod(m.id)}
                      className={`w-full flex items-center gap-3 rounded-2xl border p-3 text-left transition-colors disabled:opacity-50 ${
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
              {insufficient && method === "wallet" && (
                <p className="mt-3 text-xs text-destructive">Insufficient wallet balance. Please add funds.</p>
              )}
            </Panel>
          </div>

          <div className="bg-card rounded-2xl p-5 shadow-card h-fit md:sticky md:top-20">
            <h2 className="font-semibold mb-3">Order summary</h2>
            <div className="mb-3 flex gap-2">
              <div className="flex flex-1 items-center gap-2 rounded-xl border border-input bg-background px-3">
                <TicketPercent size={15} className="text-muted-foreground" />
                <input value={coupon} onChange={(e) => { setCoupon(e.target.value.toUpperCase()); setDiscount(0); }}
                  placeholder="Coupon code" aria-label="Coupon code" className="w-full bg-transparent py-2 text-sm outline-none" />
              </div>
              <button disabled={!coupon.trim() || couponMut.isPending || items.length === 0} onClick={() => couponMut.mutate()}
                className="rounded-xl bg-secondary text-secondary-foreground px-3 text-sm font-semibold disabled:opacity-50">
                {couponMut.isPending ? <Loader2 size={14} className="animate-spin" /> : "Apply"}
              </button>
            </div>
            <div className="space-y-1 text-sm">
              <Row label={`Items (${items.length})`} value={formatNaira(subtotal)} />
              <Row label="Shipping" value={shipping === 0 ? "Free" : formatNaira(shipping)} />
              <Row label="Tax" value={formatNaira(0)} />
              {discount > 0 && <Row label={`Coupon ${coupon}`} value={`- ${formatNaira(discount / 100)}`} />}
              <div className="border-t border-border my-3" />
              <Row label="Total" value={formatNaira(total)} bold />
            </div>
            <button
              disabled={!canSubmit || orderMut.isPending}
              onClick={() => orderMut.mutate()}
              className="mt-4 w-full rounded-full bg-primary text-primary-foreground font-semibold py-3 text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {orderMut.isPending && <Loader2 size={14} className="animate-spin" />} Place order
            </button>
            <p className="mt-2 text-[11px] text-center text-muted-foreground">
              Wallet will be debited on confirmation.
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
