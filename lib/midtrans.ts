import { AppError } from "@/lib/errors";

// Intentionally sandbox-only. No environment switch can enable real charges.
const SNAP_URL = "https://app.sandbox.midtrans.com/snap/v1/transactions";
const API_URL = "https://api.sandbox.midtrans.com/v2";

export function midtransKey() {
  if (typeof window !== "undefined" && process.env.NODE_ENV !== "test") throw new Error("Server only");
  const key = process.env.MIDTRANS_SERVER_KEY;
  if (!key?.startsWith("SB-Mid-server-")) {
    throw new AppError("Isi MIDTRANS_SERVER_KEY Sandbox di .env.local terlebih dahulu.", 503, "MIDTRANS_CONFIG");
  }
  return key;
}

async function request(url: string, body?: unknown) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Basic ${Buffer.from(`${midtransKey()}:`).toString("base64")}`, "Content-Type": "application/json", Accept: "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json();
  if (response.status === 404 || data.status_code === "404") return null;
  if (!response.ok || (data.status_code && !["200", "201", "202"].includes(data.status_code))) {
    throw new AppError("Midtrans belum dapat memproses pembayaran. Silakan coba lagi.", 502, "MIDTRANS_ERROR");
  }
  return data;
}

export function sandboxRedirect(value: string): string {
  const url = new URL(value);
  if (url.origin !== "https://app.sandbox.midtrans.com" || !url.pathname.startsWith("/snap/")) throw new Error("Invalid Midtrans redirect");
  return url.toString();
}

export async function createSnap(input: { id: string; total: number; name: string; email: string; phone: string; finish: string }) {
  const data = await request(SNAP_URL, {
    transaction_details: { order_id: input.id, gross_amount: input.total },
    customer_details: { first_name: input.name, email: input.email, phone: input.phone },
    callbacks: { finish: input.finish },
    expiry: { unit: "hours", duration: 24 },
  });
  if (!data?.token || !data?.redirect_url) throw new Error("Invalid Snap response");
  return { token: String(data.token), redirectUrl: sandboxRedirect(data.redirect_url) };
}

export type GatewayStatus = { order_id: string; gross_amount: string; transaction_status: string; fraud_status?: string };
export async function getMidtransStatus(id: string): Promise<GatewayStatus | null> {
  return request(`${API_URL}/${encodeURIComponent(id)}/status`);
}

export function paymentState(status: GatewayStatus): "pending" | "paid" | "failed" {
  if (status.transaction_status === "settlement" || (status.transaction_status === "capture" && status.fraud_status === "accept")) return "paid";
  if (["deny", "cancel", "expire", "failure"].includes(status.transaction_status)) return "failed";
  return "pending";
}
