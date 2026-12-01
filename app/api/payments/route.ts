import { cookies } from "next/headers";
import { hasPaymentAccess } from "@/lib/payment-access";
import { readPayment } from "@/services/payment.service";
import { z } from "zod";

export async function GET() {
  const ids = (await cookies()).getAll().filter(c => c.name.startsWith("moema-payment-")).map(c => c.name.slice(14)).filter(id => z.string().uuid().safeParse(id).success).slice(-30);
  try {
  const payments = await Promise.all(ids.map(async id => {
    if (!await hasPaymentAccess(id)) return null;
    return readPayment(id);
  }));
  return Response.json(payments.filter(Boolean), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Pesanan belum dapat dimuat." }, { status: 503 });
  }
}

export async function DELETE() {
  const jar = await cookies();
  for (const cookie of jar.getAll()) if (cookie.name.startsWith("moema-payment-")) jar.delete(cookie.name);
  return Response.json({ success: true });
}
