import { supabaseAdmin } from "@/lib/supabase-admin";
import { AppError } from "@/lib/errors";
import { createSnap, getMidtransStatus, midtransKey, paymentState } from "@/lib/midtrans";
import * as orderRepo from "@/services/database/order.repository";
import type { CheckoutOrderInput } from "@/lib/validations/order";

export async function startPayment(input: CheckoutOrderInput) {
  midtransKey();
  const origin = new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3001").origin;
  const { error: schemaError } = await supabaseAdmin.from("MidtransPayment").select("orderId").limit(0);
  if (schemaError) throw new AppError("Jalankan migrasi Midtrans pada database terlebih dahulu.", 503, "PAYMENT_MIGRATION_REQUIRED");
  const result = await orderRepo.placeOrder(input);
  if (result.order.customerEmail !== input.customer.email || result.items.length !== input.items.length || result.items.some(item => !input.items.some(line => line.productId === item.productId && line.quantity === item.quantity))) {
    throw new AppError("Isi pesanan berubah. Muat ulang checkout sebelum melanjutkan.", 409, "CHECKOUT_CHANGED");
  }
  const id = result.order.id;
  // Insert once; retries reuse the authoritative order and payment identifier.
  const { error: insertError } = await supabaseAdmin.from("MidtransPayment").upsert({ orderId: id, amount: result.order.total }, { onConflict: "orderId", ignoreDuplicates: true });
  if (insertError) throw new Error("Unable to persist payment");
  const payment = await readPayment(id);
  if (!payment.redirectUrl && payment.status === "pending") {
    const snap = await createSnap({ id, total: result.order.total, name: result.order.customerName, email: result.order.customerEmail, phone: result.order.customerPhone, finish: `${origin}/payment/${id}` });
    const { error } = await supabaseAdmin.from("MidtransPayment").update({ redirectUrl: snap.redirectUrl }).eq("orderId", id).is("redirectUrl", null);
    if (error) throw new Error("Unable to persist Snap session");
  }
  return { id };
}

export async function readPayment(id: string) {
  const { data, error } = await supabaseAdmin.from("MidtransPayment").select("orderId,amount,status,gatewayStatus,redirectUrl,createdAt").eq("orderId", id).maybeSingle();
  if (error) throw new Error("Unable to read payment");
  if (!data) throw new AppError("Pembayaran tidak ditemukan.", 404, "PAYMENT_NOT_FOUND");
  return data as { orderId: string; amount: number; status: "pending" | "paid" | "failed"; gatewayStatus: string; redirectUrl: string | null; createdAt: string };
}

export async function syncPayment(id: string) {
  const payment = await readPayment(id);
  const status = await getMidtransStatus(id);
  // Snap tokens that have not selected a payment method return 404.
  if (!status) return payment;
  if (status.order_id !== id || !Number.isFinite(Number(status.gross_amount)) || Number(status.gross_amount) !== payment.amount) {
    throw new AppError("Nominal pembayaran tidak sesuai pesanan.", 409, "PAYMENT_MISMATCH");
  }
  const { error } = await supabaseAdmin.rpc("apply_midtrans_status", { p_order_id: id, p_status: paymentState(status), p_gateway_status: status.transaction_status });
  if (error) throw new AppError("Status pembayaran belum dapat disimpan. Coba periksa kembali.", 503, "PAYMENT_SYNC_FAILED");
  return readPayment(id);
}

export async function paymentDetails(id: string) {
  const { data, error } = await supabaseAdmin.rpc("order_checkout_payload", { p_order_id: id });
  if (error || !data) throw new Error("Unable to read order details");
  const result = data as orderRepo.PlaceOrderResult;
  // Do not expose idempotency keys or the internal order row to the browser.
  return { customerName: result.order.customerName, address: result.order.address, shippingFee: result.order.shippingFee, items: result.items };
}
