/**
 * VTU provider layer (server-only).
 *
 * Stage 1 ships a single provider: ClubKonnect. Additional providers
 * (VTpass, Quickteller, Reloadly) implement `VtuProvider` and register
 * themselves in `PROVIDERS` — no frontend change required.
 */
import type { MeterType, VtuDisco, VtuNetwork, VtuDataPlan } from "./vtu.shared";

const CK_BASE = "https://www.nellobytesystems.com";
const TIMEOUT_MS = 45_000;

export type ProviderResult = {
  /** Provider-side order/transaction id, when returned. */
  providerReference: string | null;
  /** Normalized outcome. `processing` means accepted but not yet final. */
  status: "success" | "processing" | "failed";
  raw: unknown;
  errorMessage: string | null;
};

export type PurchaseInput =
  | {
      service: "airtime";
      network: VtuNetwork;
      recipient: string;
      amountNaira: number;
      reference: string;
    }
  | {
      service: "data";
      network: VtuNetwork;
      recipient: string;
      planCode: string;
      amountNaira: number;
      reference: string;
    }
  | {
      service: "electricity";
      disco: VtuDisco;
      meterType: MeterType;
      recipient: string;
      amountNaira: number;
      reference: string;
    };

export type VtuProvider = {
  id: string;
  isConfigured: () => boolean;
  purchase: (input: PurchaseInput) => Promise<ProviderResult>;
  listDataPlans: (network: VtuNetwork) => Promise<VtuDataPlan[]>;
  verifyMeter: (
    disco: VtuDisco,
    meterNo: string,
  ) => Promise<{ customerName: string | null; raw: unknown }>;
};

const CK_NETWORKS: Record<VtuNetwork, string> = {
  mtn: "01",
  glo: "02",
  "9mobile": "03",
  airtel: "04",
};

const CK_DISCOS: Record<VtuDisco, string> = {
  eko: "01",
  ikeja: "02",
  abuja: "03",
  kano: "04",
  portharcourt: "05",
  jos: "06",
  ibadan: "07",
  kaduna: "08",
  enugu: "09",
  benin: "10",
  yola: "11",
};

const CK_METER: Record<MeterType, string> = { prepaid: "01", postpaid: "02" };

function ckCredentials() {
  const userId = process.env["CLUBKONNECT_USER_ID"];
  const apiKey = process.env["CLUBKONNECT_API_KEY"];
  const callbackUrl = process.env["CLUBKONNECT_CALLBACK_URL"];
  return { userId, apiKey, callbackUrl };
}

async function ckRequest(
  path: string,
  params: Record<string, string | undefined>,
): Promise<unknown> {
  const { userId, apiKey, callbackUrl } = ckCredentials();
  if (!userId || !apiKey)
    throw new Error("VTU provider is not configured yet. Please try again later.");

  const url = new URL(`${CK_BASE}/${path}`);
  url.searchParams.set("UserID", userId);
  url.searchParams.set("APIKey", apiKey);
  if (callbackUrl) url.searchParams.set("CallBackURL", callbackUrl);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") url.searchParams.set(k, v);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url.toString(), { signal: controller.signal });
    const text = await res.text();
    let parsed: unknown = text;
    try {
      parsed = JSON.parse(text);
    } catch {
      /* ClubKonnect can answer with plain text on errors */
    }
    if (!res.ok) {
      throw new Error(
        `Provider HTTP ${res.status}: ${typeof parsed === "string" ? parsed.slice(0, 180) : "error"}`,
      );
    }
    return parsed;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Provider timed out. Your wallet was not charged.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

type CkResponse = Record<string, unknown>;

function asRecord(raw: unknown): CkResponse {
  return raw !== null && typeof raw === "object" ? (raw as CkResponse) : {};
}

function str(value: unknown): string {
  return typeof value === "string" ? value : typeof value === "number" ? String(value) : "";
}

/** Map a ClubKonnect order response onto our normalized shape. */
function interpret(raw: unknown): ProviderResult {
  const rec = asRecord(raw);
  const statusText = str(rec["status"] ?? rec["Status"]).toUpperCase();
  const code = str(rec["statuscode"] ?? rec["StatusCode"]);
  const orderId = str(rec["orderid"] ?? rec["OrderID"]) || null;
  const errorText = str(
    rec["errorMessage"] ?? rec["error"] ?? (typeof raw === "string" ? raw : ""),
  );

  if (statusText === "ORDER_COMPLETED") {
    return { providerReference: orderId, status: "success", raw, errorMessage: null };
  }
  if (
    statusText === "ORDER_RECEIVED" ||
    statusText === "ORDER_ONHOLD" ||
    code === "100" ||
    code === "199"
  ) {
    return { providerReference: orderId, status: "processing", raw, errorMessage: null };
  }
  return {
    providerReference: orderId,
    status: "failed",
    raw,
    errorMessage: errorText || statusText || "Provider rejected the request",
  };
}

const clubkonnect: VtuProvider = {
  id: "clubkonnect",
  isConfigured: () => {
    const { userId, apiKey } = ckCredentials();
    return Boolean(userId && apiKey);
  },

  purchase: async (input) => {
    if (input.service === "airtime") {
      const raw = await ckRequest("APIAirtimeV1.asp", {
        MobileNetwork: CK_NETWORKS[input.network],
        Amount: String(input.amountNaira),
        MobileNumber: input.recipient,
        RequestID: input.reference,
      });
      return interpret(raw);
    }
    if (input.service === "data") {
      const raw = await ckRequest("APIDatabundleV1.asp", {
        MobileNetwork: CK_NETWORKS[input.network],
        DataPlan: input.planCode,
        MobileNumber: input.recipient,
        RequestID: input.reference,
      });
      return interpret(raw);
    }
    const raw = await ckRequest("APIElectricityV1.asp", {
      ElectricCompany: CK_DISCOS[input.disco],
      MeterType: CK_METER[input.meterType],
      MeterNo: input.recipient,
      Amount: String(input.amountNaira),
      RequestID: input.reference,
    });
    return interpret(raw);
  },

  listDataPlans: async (network) => {
    const raw = await ckRequest("APIDatabundlePlansV2.asp", {});
    const rec = asRecord(raw);
    const mobileNetworks = asRecord(rec["MOBILE_NETWORK"]);
    const wantedCode = CK_NETWORKS[network];
    const nameByCode: Record<string, string> = {
      "01": "MTN",
      "02": "Glo",
      "03": "9mobile",
      "04": "Airtel",
    };
    const plans: VtuDataPlan[] = [];
    for (const [key, value] of Object.entries(mobileNetworks)) {
      const entries = Array.isArray(value) ? value : [];
      for (const entry of entries) {
        const group = asRecord(entry);
        const groupId = str(group["ID"]);
        const matches =
          groupId === wantedCode || key.toUpperCase() === nameByCode[wantedCode]?.toUpperCase();
        if (!matches) continue;
        const productList = Array.isArray(group["PRODUCT"]) ? group["PRODUCT"] : [];
        for (const product of productList) {
          const p = asRecord(product);
          const code = str(p["PRODUCT_CODE"]);
          if (!code) continue;
          const amount = Number(str(p["PRODUCT_AMOUNT"]));
          plans.push({
            code,
            label: str(p["PRODUCT_NAME"]) || code,
            amount_naira: Number.isFinite(amount) && amount > 0 ? Math.ceil(amount) : null,
          });
        }
      }
    }
    return plans;
  },

  verifyMeter: async (disco, meterNo) => {
    const raw = await ckRequest("APIVerifyElectricityV1.asp", {
      ElectricCompany: CK_DISCOS[disco],
      meterno: meterNo,
    });
    const rec = asRecord(raw);
    const name = str(rec["customer_name"] ?? rec["customerName"] ?? rec["Customer_Name"]);
    return { customerName: name || null, raw };
  },
};

const PROVIDERS: Record<string, VtuProvider> = {
  clubkonnect,
};

/** Active provider for a service. Future providers register in PROVIDERS and can be routed here. */
export function getProvider(): VtuProvider {
  const preferred = process.env["VTU_PROVIDER"] ?? "clubkonnect";
  return PROVIDERS[preferred] ?? clubkonnect;
}
