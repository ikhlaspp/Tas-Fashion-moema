import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSnap, getMidtransStatus, midtransKey, paymentState, sandboxRedirect } from "@/lib/midtrans";

describe("Midtrans sandbox", () => {
  beforeEach(() => { vi.stubEnv("MIDTRANS_SERVER_KEY", "SB-Mid-server-test"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it("rejects missing and production credentials", () => {
    vi.stubEnv("MIDTRANS_SERVER_KEY", "Mid-server-production");
    expect(midtransKey).toThrow(/Sandbox/);
    vi.stubEnv("MIDTRANS_SERVER_KEY", "");
    expect(midtransKey).toThrow(/Sandbox/);
  });
  it("only accepts redirects to the sandbox Snap origin", () => {
    expect(sandboxRedirect("https://app.sandbox.midtrans.com/snap/v2/test")).toContain("/snap/v2/test");
    for (const url of ["https://app.midtrans.com/snap/test", "https://app.sandbox.midtrans.com.evil.test/snap/test", "javascript:alert(1)"]) expect(() => sandboxRedirect(url)).toThrow();
  });
  it("creates the Snap transaction server-side with the exact authoritative total", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, status: 201, json: async () => ({ token: "token", redirect_url: "https://app.sandbox.midtrans.com/snap/v2/token" }) });
    vi.stubGlobal("fetch", fetcher);
    await createSnap({ id: "order-1", total: 349000, name: "Pembeli", email: "buyer@example.com", phone: "08123456789", finish: "http://localhost:3000/payment/order-1" });
    expect(fetcher.mock.calls[0][0]).toBe("https://app.sandbox.midtrans.com/snap/v1/transactions");
    const options = fetcher.mock.calls[0][1];
    expect(JSON.parse(options.body).transaction_details).toEqual({ order_id: "order-1", gross_amount: 349000 });
    expect(options.headers.Authorization).toBe(`Basic ${Buffer.from("SB-Mid-server-test:").toString("base64")}`);
  });
  it("does not treat capture with fraud challenge or a pending status as paid", () => {
    const base = { order_id: "x", gross_amount: "349000.00" };
    expect(paymentState({ ...base, transaction_status: "settlement" })).toBe("paid");
    expect(paymentState({ ...base, transaction_status: "capture", fraud_status: "accept" })).toBe("paid");
    expect(paymentState({ ...base, transaction_status: "capture", fraud_status: "challenge" })).toBe("pending");
    expect(paymentState({ ...base, transaction_status: "pending" })).toBe("pending");
    for (const state of ["expire", "deny", "cancel", "failure"]) expect(paymentState({ ...base, transaction_status: state })).toBe("failed");
  });
  it("treats an unselected Snap payment as pending and propagates gateway failures", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({ status_code: "404" }) }).mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({ status_code: "401" }) });
    vi.stubGlobal("fetch", fetcher);
    expect(await getMidtransStatus("x")).toBeNull();
    await expect(getMidtransStatus("x")).rejects.toMatchObject({ code: "MIDTRANS_ERROR" });
  });
});
