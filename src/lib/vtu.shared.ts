/**
 * Client-safe VTU constants and types.
 * Provider-agnostic on purpose: future providers (VTpass, Quickteller, Reloadly)
 * plug in behind the same service/network/disco identifiers, so the frontend
 * never changes when a provider is added.
 */

export type VtuService = "airtime" | "data" | "electricity";

export const VTU_SERVICES: { id: VtuService; label: string }[] = [
  { id: "airtime", label: "Airtime" },
  { id: "data", label: "Data" },
  { id: "electricity", label: "Electricity" },
];

/** Canonical network ids used across the app (provider codes are mapped server-side). */
export type VtuNetwork = "mtn" | "glo" | "airtel" | "9mobile";

export const VTU_NETWORKS: { id: VtuNetwork; label: string }[] = [
  { id: "mtn", label: "MTN" },
  { id: "glo", label: "Glo" },
  { id: "airtel", label: "Airtel" },
  { id: "9mobile", label: "9mobile" },
];

/** Canonical electricity distribution companies. */
export type VtuDisco =
  | "eko"
  | "ikeja"
  | "abuja"
  | "kano"
  | "portharcourt"
  | "jos"
  | "ibadan"
  | "kaduna"
  | "enugu"
  | "benin"
  | "yola";

export const VTU_DISCOS: { id: VtuDisco; label: string }[] = [
  { id: "eko", label: "Eko Electric (EKEDC)" },
  { id: "ikeja", label: "Ikeja Electric (IKEDC)" },
  { id: "abuja", label: "Abuja Electric (AEDC)" },
  { id: "kano", label: "Kano Electric (KEDCO)" },
  { id: "portharcourt", label: "Port Harcourt Electric (PHED)" },
  { id: "jos", label: "Jos Electric (JED)" },
  { id: "ibadan", label: "Ibadan Electric (IBEDC)" },
  { id: "kaduna", label: "Kaduna Electric (KAEDCO)" },
  { id: "enugu", label: "Enugu Electric (EEDC)" },
  { id: "benin", label: "Benin Electric (BEDC)" },
  { id: "yola", label: "Yola Electric (YEDC)" },
];

export type MeterType = "prepaid" | "postpaid";

export type VtuStatus = "pending" | "processing" | "success" | "failed" | "refunded";

export type VtuDataPlan = {
  /** Provider plan code — opaque to the frontend, passed straight back to the server. */
  code: string;
  label: string;
  amount_naira: number | null;
};

export type VtuTransactionRow = {
  id: string;
  provider: string;
  service: string;
  network: string | null;
  amount_kobo: number;
  recipient: string;
  reference: string;
  provider_reference: string | null;
  status: string;
  error_message: string | null;
  created_at: string;
};

export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (digits.startsWith("234") && digits.length === 13) return `0${digits.slice(3)}`;
  return digits;
}

export function isValidPhone(input: string): boolean {
  return /^0[789][01]\d{8}$/.test(normalizePhone(input));
}
