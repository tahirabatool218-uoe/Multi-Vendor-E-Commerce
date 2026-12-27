// Safepay Express Checkout over plain fetch. Request shapes and the webhook
// signature follow Safepay's official SDK (github.com/getsafepay/safepay-python
// 0.1.0) and https://docs.getsafepay.com. The legacy /order/v1/init flow is not
// used.
import crypto from "node:crypto";

const HOSTS = {
  sandbox: { api: "https://sandbox.api.getsafepay.com", checkout: "https://sandbox.api.getsafepay.com" },
  production: { api: "https://api.getsafepay.com", checkout: "https://getsafepay.com" }
};

export const SIGNATURE_HEADER = "x-sfpy-signature";

// Read per call: dotenv loads after the modules are imported.
// Placeholders copied from .env.example count as not set.
const read = (name: string): string => {
  const value = (process.env[name] ?? "").trim();
  return value.startsWith("your_") ? "" : value;
};

export const safepayConfig = () => {
  const environment = read("SAFEPAY_ENVIRONMENT") || "sandbox";
  const apiKey = read("SAFEPAY_API_KEY");
  const secretKey = read("SAFEPAY_SECRET_KEY");
  const known = environment === "sandbox" || environment === "production";
  return {
    enabled: Boolean(apiKey && secretKey && known),
    environment: environment as keyof typeof HOSTS,
    apiKey,
    secretKey,
    webhookSecret: read("SAFEPAY_WEBHOOK_SECRET"),
    currency: (read("SAFEPAY_CURRENCY") || "PKR").toUpperCase(),
    clientUrl: (read("CLIENT_URL") || "http://localhost:5173").replace(/\/+$/, "")
  };
};

export class SafepayError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

// Safepay amounts are integers in the lowest denomination (PKR 1.00 = 100).
export const toMinorUnits = (amount: number): number => Math.round(amount * 100);

const request = async (method: "GET" | "POST", path: string, body?: unknown): Promise<any> => {
  const { environment, secretKey } = safepayConfig();
  let res: Response;
  try {
    res = await fetch(HOSTS[environment].api + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-SFPY-MERCHANT-SECRET": secretKey
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(8000)
    });
  } catch {
    throw new SafepayError("Could not reach Safepay");
  }
  const json: any = await res.json().catch(() => null);
  if (!res.ok || !json || json.data === undefined) {
    const detail = json?.status?.errors?.join("; ") || `HTTP ${res.status}`;
    throw new SafepayError(`Safepay ${method} ${path.split("/track_")[0]} failed: ${detail}`, res.status);
  }
  return json.data;
};

export const createTracker = async (amount: number, orderId: string): Promise<string> => {
  const { apiKey, currency } = safepayConfig();
  const data = await request("POST", "/order/payments/v3/", {
    merchant_api_key: apiKey,
    intent: "CYBERSOURCE",
    mode: "payment",
    currency,
    amount,
    include_fees: false,
    metadata: { source: "hosted", order_id: orderId }
  });
  const token = data?.tracker?.token;
  if (typeof token !== "string" || !token) throw new SafepayError("Safepay returned no tracker");
  return token;
};

export const createAuthToken = async (): Promise<string> => {
  const token = await request("POST", "/client/passport/v1/token");
  if (typeof token !== "string" || !token) throw new SafepayError("Safepay returned no authentication token");
  return token;
};

export interface TrackerStatus {
  token?: string;
  state?: string;
  amount?: number;
  currency?: string;
}

export const fetchTracker = async (tracker: string): Promise<TrackerStatus> => {
  const data = await request("GET", `/reporter/api/v1/payments/${encodeURIComponent(tracker)}`);
  // Safepay's documentation shows both { data: { tracker } } and { data }.
  const found = data?.tracker && typeof data.tracker === "object" ? data.tracker : data;
  const total = found?.purchase_totals?.quote_amount ?? found?.purchase_totals?.base_amount;
  return { token: found?.token, state: found?.state, amount: total?.amount, currency: total?.currency };
};

export const checkoutUrl = (tracker: string, tbt: string, orderId: string): string => {
  const { environment, clientUrl } = safepayConfig();
  const params = new URLSearchParams({
    tbt,
    tracker,
    environment,
    source: "hosted",
    order_id: orderId,
    // The order id is in the path: Safepay appends its own query string.
    redirect_url: `${clientUrl}/payment/return/${orderId}`,
    cancel_url: `${clientUrl}/payment/cancel/${orderId}`
  });
  return `${HOSTS[environment].checkout}/embedded/?${params}`;
};

const matches = (message: Buffer, signature: string, secret: string): boolean => {
  const expected = Buffer.from(crypto.createHmac("sha512", secret).update(message).digest("hex"));
  const given = Buffer.from(signature);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
};

// HMAC-SHA512 (hex). Safepay's official SDKs do not agree on what is signed:
// safepay-python 0.1.0 signs the whole body (raw or compact JSON), while
// @sfpy/node-sdk 3.0.2 signs only the compact JSON of `data`. Both need the
// endpoint's shared secret. "data" means the envelope (type, token) is NOT
// covered by the signature, so the caller must not rely on it.
export type SignatureScope = "body" | "data";

export const signatureScope = (raw: Buffer, signature: unknown, secret: string): SignatureScope | null => {
  if (typeof signature !== "string" || !signature || !secret) return null;
  const given = signature.trim().toLowerCase();
  if (matches(raw, given, secret)) return "body";
  try {
    const parsed = JSON.parse(raw.toString("utf8"));
    if (matches(Buffer.from(JSON.stringify(parsed)), given, secret)) return "body";
    const data = parsed?.data;
    return data && typeof data === "object" && matches(Buffer.from(JSON.stringify(data)), given, secret)
      ? "data"
      : null;
  } catch {
    return null;
  }
};

// Run once at startup. No keys at all is valid: the shop then offers cash on
// delivery only. Messages name variables, never their values.
export const checkSafepayEnv = (): { errors: string[]; warnings: string[] } => {
  const { environment, apiKey, secretKey, webhookSecret, clientUrl } = safepayConfig();
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!apiKey && !secretKey) return { errors, warnings };
  if (!apiKey) errors.push("SAFEPAY_SECRET_KEY is set but SAFEPAY_API_KEY is missing");
  if (!secretKey) errors.push("SAFEPAY_API_KEY is set but SAFEPAY_SECRET_KEY is missing");
  if (!Object.hasOwn(HOSTS, environment)) errors.push('SAFEPAY_ENVIRONMENT must be "sandbox" or "production"');
  if (apiKey && !apiKey.startsWith("sec_")) warnings.push("SAFEPAY_API_KEY usually starts with sec_; check the keys are not swapped");
  if (!webhookSecret) warnings.push("SAFEPAY_WEBHOOK_SECRET is not set, so webhooks are answered with 503");
  else if (webhookSecret === secretKey) warnings.push("SAFEPAY_WEBHOOK_SECRET must be the endpoint's shared secret, not the secret key");
  if (environment === "production" && !clientUrl.startsWith("https://")) errors.push("CLIENT_URL must be https in production");
  return { errors, warnings };
};
