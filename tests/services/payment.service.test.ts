import { beforeEach, describe, expect, it, vi } from "vitest";
import { syncPayment } from "@/services/payment.service";
import { getMidtransStatus } from "@/lib/midtrans";
import { supabaseAdmin } from "@/lib/supabase-admin";

vi.mock("@/lib/supabase-admin", () => ({ supabaseAdmin: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock("@/lib/midtrans", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/midtrans")>(), getMidtransStatus: vi.fn() }));

describe("payment reconciliation", () => {
  const payment = { orderId: "order-1", amount: 349000, status: "pending", redirectUrl: "https://app.sandbox.midtrans.com/snap/v2/token" };
  beforeEach(() => {
    vi.clearAllMocks();
    const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue({ data: payment, error: null }) };
    vi.mocked(supabaseAdmin.from).mockReturnValue(query as never);
    vi.mocked(supabaseAdmin.rpc).mockResolvedValue({ error: null } as never);
  });
  it("does not mark an unselected transaction paid", async () => {
    vi.mocked(getMidtransStatus).mockResolvedValue(null);
    expect(await syncPayment("order-1")).toEqual(payment);
    expect(supabaseAdmin.rpc).not.toHaveBeenCalled();
  });
  it("uses verified gateway state, never a client-supplied paid flag", async () => {
    vi.mocked(getMidtransStatus).mockResolvedValue({ order_id: "order-1", gross_amount: "349000.00", transaction_status: "pending" });
    await syncPayment("order-1");
    expect(supabaseAdmin.rpc).toHaveBeenCalledWith("apply_midtrans_status", { p_order_id: "order-1", p_status: "pending", p_gateway_status: "pending" });
  });
  it.each([
    { order_id: "other-order", gross_amount: "349000.00" },
    { order_id: "order-1", gross_amount: "1.00" },
    { order_id: "order-1", gross_amount: "invalid" },
  ])("rejects mismatched order or amount: %j", async value => {
    vi.mocked(getMidtransStatus).mockResolvedValue({ ...value, transaction_status: "settlement" });
    await expect(syncPayment("order-1")).rejects.toMatchObject({ code: "PAYMENT_MISMATCH" });
    expect(supabaseAdmin.rpc).not.toHaveBeenCalled();
  });
  it("applies settlement through the atomic stock/status RPC", async () => {
    vi.mocked(getMidtransStatus).mockResolvedValue({ order_id: "order-1", gross_amount: "349000.00", transaction_status: "settlement" });
    await syncPayment("order-1");
    expect(supabaseAdmin.rpc).toHaveBeenCalledWith("apply_midtrans_status", { p_order_id: "order-1", p_status: "paid", p_gateway_status: "settlement" });
  });
  it("reports persistence errors instead of claiming a payment was saved", async () => {
    vi.mocked(getMidtransStatus).mockResolvedValue({ order_id: "order-1", gross_amount: "349000.00", transaction_status: "settlement" });
    vi.mocked(supabaseAdmin.rpc).mockResolvedValue({ error: { message: "insufficient_stock" } } as never);
    await expect(syncPayment("order-1")).rejects.toMatchObject({ code: "PAYMENT_SYNC_FAILED" });
  });
});
