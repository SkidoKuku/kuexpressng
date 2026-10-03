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
  id?: string;
  /** Provider plan code — opaque to the frontend, passed straight back to the server. */
  code: string;
  label: string;
  amount_naira: number | null;
  size_label?: string | null;
  validity_label?: string | null;
  plan_type?: string;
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

/** Data plan parsed for display: size in GB/MB, validity and duration bucket. */
export type ParsedDataPlan = VtuDataPlan & {
  sizeLabel: string;
  validityLabel: string;
  days: number | null;
  bucket: "daily" | "weekly" | "monthly" | "other";
};

export const DATA_BUCKETS: { id: ParsedDataPlan["bucket"]; label: string }[] = [
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "other", label: "Extra" },
];

/**
 * Turn a provider plan label ("MTN 1.5GB 30 days", "500MB - 1 Day") into the
 * size / validity pieces the UI shows, Opay-style.
 */
export function parseDataPlan(plan: VtuDataPlan): ParsedDataPlan {
  const label = plan.label.replace(/\s+/g, " ").trim();

  const size = label.match(/(\d+(?:\.\d+)?)\s*(TB|GB|MB)/i);
  const sizeLabel =
    plan.size_label || (size ? `${Number(size[1])}${size[2]!.toUpperCase()}` : label.slice(0, 14));

  let days: number | null = null;
  const dayMatch = label.match(/(\d+)\s*(day|days|d)\b/i);
  const weekMatch = label.match(/(\d+)\s*(week|weeks)\b/i);
  const monthMatch = label.match(/(\d+)\s*(month|months|mth)\b/i);
  const yearMatch = label.match(/(\d+)\s*(year|years|yr)\b/i);
  if (dayMatch) days = Number(dayMatch[1]);
  else if (weekMatch) days = Number(weekMatch[1]) * 7;
  else if (monthMatch) days = Number(monthMatch[1]) * 30;
  else if (yearMatch) days = Number(yearMatch[1]) * 365;
  else if (/weekly/i.test(label)) days = 7;
  else if (/monthly/i.test(label)) days = 30;
  else if (/daily/i.test(label)) days = 1;

  const computedValidity =
    days === null
      ? "Validity varies"
      : days === 1
        ? "1 day"
        : days % 365 === 0
          ? `${days / 365} year${days > 365 ? "s" : ""}`
          : days % 30 === 0
            ? `${days / 30} month${days > 30 ? "s" : ""}`
            : `${days} days`;
  const validityLabel = plan.validity_label || computedValidity;

  const bucket: ParsedDataPlan["bucket"] =
    days === null ? "other" : days <= 3 ? "daily" : days <= 14 ? "weekly" : days <= 60 ? "monthly" : "other";

  return { ...plan, sizeLabel, validityLabel, days, bucket };
}
