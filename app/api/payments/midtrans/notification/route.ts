import { z } from "zod";
import { syncPayment } from "@/services/payment.service";
import { AppError } from "@/lib/errors";

export async function POST(request: Request) {
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  const parsed = z.object({ order_id: z.string().uuid() }).safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid order" }, { status: 400 });
  try {
    // Never trust notification status, amount, or browser redirects. Authenticate
    // the status by fetching it directly from Midtrans using the server key.
    await syncPayment(parsed.data.order_id);
    return Response.json({ received: true });
  } catch (error) {
    return Response.json({ error: "Notification could not be processed" }, { status: error instanceof AppError ? error.statusCode : 503 });
  }
}
