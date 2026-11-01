/** Client-safe coupon helpers shared by admin, pop-up, checkout and Bills. */

export const COUPON_SCOPES = [
  { id: "marketplace", label: "Shop checkout", to: "/marketplace" as const, service: undefined },
  { id: "airtime", label: "Airtime", to: "/bills" as const, service: "airtime" as const },
  { id: "data", label: "Data", to: "/bills" as const, service: "data" as const },
  { id: "electricity", label: "Electricity", to: "/bills" as const, service: "electricity" as const },
  { id: "internet", label: "Internet", to: "/bills" as const, service: "internet" as const },
  { id: "betting", label: "Betting", to: "/bills" as const, service: "betting" as const },
  { id: "tv", label: "TV", to: "/bills" as const, service: "tv" as const },
];

/** Fixed discounts are stored in kobo, percent discounts as a percentage. */
export function describeCouponDiscount(c: { discount_type: string; discount_value: number; max_discount_kobo?: number | null }) {
  if (c.discount_type === "percent") {
    return `${Number(c.discount_value)}% off${c.max_discount_kobo ? ` (up to ₦${(c.max_discount_kobo / 100).toLocaleString()})` : ""}`;
  }
  return `₦${(Number(c.discount_value) / 100).toLocaleString()} off`;
}

export function generateCouponCode(prefix = "KX") {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `${prefix}${s}`;
}

const KEY = "kx-coupon";
/** Remember the coupon a customer picked from an announcement so checkout/Bills can prefill it. */
export function rememberCoupon(code: string) {
  try { sessionStorage.setItem(KEY, code); } catch { /* ignore */ }
}
export function readRememberedCoupon(): string {
  try { return sessionStorage.getItem(KEY) ?? ""; } catch { return ""; }
}
