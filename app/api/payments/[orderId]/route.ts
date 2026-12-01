import { z } from "zod";
import { hasPaymentAccess } from "@/lib/payment-access";
import { readPayment, syncPayment, paymentDetails } from "@/services/payment.service";
import { AppError } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";

async function handle(context: { params: Promise<{ orderId: string }> }, sync: boolean) {
  const { orderId } = await context.params;
  if (!z.string().uuid().safeParse(orderId).success || !await hasPaymentAccess(orderId)) return Response.json({ error: "Anda tidak memiliki akses ke pesanan ini." }, { status: 403 });
  try {
    if (sync) {
      const limit = await rateLimit(`payment-status:${orderId}`, { limit: 20, windowMs: 60000 });
      if (!limit.ok) return Response.json({ error: "Tunggu sebentar sebelum memeriksa kembali." }, { status: 429 });
    }
    const payment = await (sync ? syncPayment(orderId) : readPayment(orderId));
    return Response.json({ ...payment, details: await paymentDetails(orderId) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof AppError ? error.message : "Pembayaran belum dapat diakses." }, { status: error instanceof AppError ? error.statusCode : 503 });
  }
}
export async function GET(_request: Request, context: { params: Promise<{ orderId: string }> }) { return handle(context, false); }
export async function POST(_request: Request, context: { params: Promise<{ orderId: string }> }) { return handle(context, true); }
