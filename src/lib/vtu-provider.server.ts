/**
 * VTU provider layer (server-only).
 *
 * A provider's ONLY responsibility is talking to its upstream API and
 * returning normalized results. Providers never touch wallets, Supabase,
 * users or auth — that lives in `vtu.server.ts`.
 *
 * Adding VTpass / Reloadly / Quickteller later means writing another class
 * that implements `VtuProvider` and registering it in `PROVIDERS`.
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

type BaseInput = {
  recipient: string;
  amountNaira: number;
  reference: string;
  /** Optional per-request override of the provider callback URL. */
  callbackUrl?: string;
};

export type PurchaseInput =
  | (BaseInput & { service: "airtime"; network: VtuNetwork })
  | (BaseInput & { service: "data"; network: VtuNetwork; planCode: string })
  | (BaseInput & { service: "electricity"; disco: VtuDisco; meterType: MeterType })
  | (BaseInput & { service: "cable"; cableCode: string; variationCode: string })
  | (BaseInput & { service: "betting"; platformCode: string; customerId: string });

export type VtuProvider = {
  id: string;
  isConfigured: () => boolean;
  purchase: (input: PurchaseInput) => Promise<ProviderResult>;
  /** Ask the provider for the current state of a previously submitted RequestID. */
  queryByReference: (reference: string) => Promise<ProviderResult>;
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

/** Provider status/error codes mapped to messages safe to show a customer. */
const CK_ERROR_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: "VTU service credentials are invalid. Please contact support.",
  MISSING_APIKEY: "VTU service is not configured yet. Please try again later.",
  MISSING_USERID: "VTU service is not configured yet. Please try again later.",
  INVALID_AMOUNT: "That amount is not allowed for this service.",
  MINIMUM_100: "The minimum amount for this service is ₦100.",
  INVALID_RECIPIENT: "The recipient number is not valid for this network.",
  INVALID_MOBILENETWORK: "Please select a valid network.",
  INVALID_MOBILENUMBER: "The phone number is not valid.",
  INVALID_METERNO: "The meter number is not valid.",
  INVALID_SMARTCARDNO: "The smartcard number is not valid.",
  INVALID_REQUESTID: "Duplicate request — please start a new purchase.",
  ORDER_CANCELLED: "The provider cancelled this order.",
  ORDER_FAILED: "The provider could not complete this order.",
  INSUFFICIENT_BALANCE: "VTU service is temporarily unavailable. Please try again later.",
};

type CkResponse = Record<string, unknown>;

function asRecord(raw: unknown): CkResponse {
  return raw !== null && typeof raw === "object" ? (raw as CkResponse) : {};
}

function str(value: unknown): string {
  return typeof value === "string" ? value : typeof value === "number" ? String(value) : "";
}

function ckCredentials() {
  const userId = process.env["CLUBKONNECT_USER_ID"];
  const apiKey = process.env["CLUBKONNECT_API_KEY"];
  const callbackUrl = process.env["CLUBKONNECT_CALLBACK_URL"];
  return { userId, apiKey, callbackUrl };
}

/** Map a ClubKonnect response onto our normalized shape. */
function interpret(raw: unknown): ProviderResult {
  const rec = asRecord(raw);
  const statusText = str(rec["status"] ?? rec["Status"]).toUpperCase();
  const code = str(rec["statuscode"] ?? rec["StatusCode"]);
  const orderId = str(rec["orderid"] ?? rec["OrderID"]) || null;
  const errorText = str(
    rec["errorMessage"] ?? rec["error"] ?? (typeof raw === "string" ? raw : ""),
  );
  const errorKey = (errorText || statusText).toUpperCase().replace(/[^A-Z0-9_]/g, "_");

  if (statusText === "ORDER_COMPLETED") {
    return { providerReference: orderId, status: "success", raw, errorMessage: null };
  }
  if (
    statusText === "ORDER_RECEIVED" ||
    statusText === "ORDER_ONHOLD" ||
    statusText === "ORDER_PROCESSING" ||
    code === "100" ||
    code === "199"
  ) {
    return { providerReference: orderId, status: "processing", raw, errorMessage: null };
  }
  return {
    providerReference: orderId,
    status: "failed",
    raw,
    errorMessage:
      CK_ERROR_MESSAGES[errorKey] ??
      CK_ERROR_MESSAGES[statusText] ??
      (errorText || statusText || "Provider rejected the request"),
  };
}

class ClubKonnectProvider implements VtuProvider {
  readonly id = "clubkonnect";

  isConfigured() {
    const { userId, apiKey } = ckCredentials();
    return Boolean(userId && apiKey);
  }

  async purchase(input: PurchaseInput): Promise<ProviderResult> {
    switch (input.service) {
      case "airtime":
        return this.purchaseAirtime(input);
      case "data":
        return this.purchaseData(input);
      case "electricity":
        return this.purchaseElectricity(input);
      case "cable":
        return this.purchaseCable(input);
      case "betting":
        return this.purchaseBetting(input);
    }
  }

  async queryByReference(reference: string): Promise<ProviderResult> {
    const raw = await this.request("APIQueryV1.asp", { OrderID: reference });
    return interpret(raw);
  }

  async listDataPlans(network: VtuNetwork): Promise<VtuDataPlan[]> {
    // The plan catalogue is public, so it loads even before API credentials exist.
    const res = await fetch(`${CK_BASE}/APIDatabundlePlansV2.asp`);
    if (!res.ok) throw new Error("Could not load data plans from the provider.");
    const rec = asRecord(JSON.parse(await res.text()));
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
          // ClubKonnect's DataPlan parameter is the PRODUCT_ID (PRODUCT_CODE repeats).
          const code = str(p["PRODUCT_ID"]) || str(p["PRODUCT_CODE"]);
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
  }

  async verifyMeter(disco: VtuDisco, meterNo: string) {
    const raw = await this.request("APIVerifyElectricityV1.asp", {
      ElectricCompany: CK_DISCOS[disco],
      meterno: meterNo,
    });
    const rec = asRecord(raw);
    const name = str(rec["customer_name"] ?? rec["customerName"] ?? rec["Customer_Name"]);
    return { customerName: name || null, raw };
  }

  // ── per-service handlers ────────────────────────────────────────────────

  private async purchaseAirtime(
    input: Extract<PurchaseInput, { service: "airtime" }>,
  ): Promise<ProviderResult> {
    const raw = await this.request(
      "APIAirtimeV1.asp",
      {
        MobileNetwork: CK_NETWORKS[input.network],
        Amount: String(input.amountNaira),
        MobileNumber: input.recipient,
        RequestID: input.reference,
      },
      input.callbackUrl,
    );
    return interpret(raw);
  }

  private async purchaseData(
    input: Extract<PurchaseInput, { service: "data" }>,
  ): Promise<ProviderResult> {
    const raw = await this.request(
      "APIDatabundleV1.asp",
      {
        MobileNetwork: CK_NETWORKS[input.network],
        DataPlan: input.planCode,
        MobileNumber: input.recipient,
        RequestID: input.reference,
      },
      input.callbackUrl,
    );
    return interpret(raw);
  }

  private async purchaseElectricity(
    input: Extract<PurchaseInput, { service: "electricity" }>,
  ): Promise<ProviderResult> {
    const raw = await this.request(
      "APIElectricityV1.asp",
      {
        ElectricCompany: CK_DISCOS[input.disco],
        MeterType: CK_METER[input.meterType],
        MeterNo: input.recipient,
        Amount: String(input.amountNaira),
        RequestID: input.reference,
      },
      input.callbackUrl,
    );
    return interpret(raw);
  }

  private async purchaseCable(
    input: Extract<PurchaseInput, { service: "cable" }>,
  ): Promise<ProviderResult> {
    const raw = await this.request(
      "APICableTVV1.asp",
      {
        CableTV: input.cableCode,
        Package: input.variationCode,
        SmartCardNo: input.recipient,
        RequestID: input.reference,
      },
      input.callbackUrl,
    );
    return interpret(raw);
  }

  private async purchaseBetting(
    input: Extract<PurchaseInput, { service: "betting" }>,
  ): Promise<ProviderResult> {
    const raw = await this.request(
      "APIBettingV1.asp",
      {
        BettingCompany: input.platformCode,
        CustomerID: input.customerId,
        Amount: String(input.amountNaira),
        RequestID: input.reference,
      },
      input.callbackUrl,
    );
    return interpret(raw);
  }

  // ── transport ───────────────────────────────────────────────────────────

  private async request(
    path: string,
    params: Record<string, string | undefined>,
    callbackOverride?: string,
  ): Promise<unknown> {
    const { userId, apiKey, callbackUrl } = ckCredentials();
    if (!userId || !apiKey)
      throw new Error("VTU provider is not configured yet. Please try again later.");

    const url = new URL(`${CK_BASE}/${path}`);
    url.searchParams.set("UserID", userId);
    url.searchParams.set("APIKey", apiKey);
    const callback = callbackOverride ?? callbackUrl;
    if (callback) url.searchParams.set("CallBackURL", callback);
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
}

const clubkonnect = new ClubKonnectProvider();

const PROVIDERS: Record<string, VtuProvider> = {
  clubkonnect,
};

/** Active provider for a service. Future providers register in PROVIDERS and can be routed here. */
export function getProvider(_service?: "airtime" | "data" | "electricity" | "cable" | "betting"): VtuProvider {
  // Service is accepted so future providers can be routed per-service without call-site changes.
  const preferred = process.env["VTU_PROVIDER"] ?? "clubkonnect";
  return PROVIDERS[preferred] ?? clubkonnect;
}
