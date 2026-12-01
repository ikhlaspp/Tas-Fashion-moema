import "server-only";
import { requireAdmin } from "@/lib/admin-auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { monthWindow, type ReportOrder } from "@/lib/transaction-report";

export async function getMonthlyOrders(month: string): Promise<ReportOrder[]> {
  await requireAdmin();
  const { start, end } = monthWindow(month);
  const rows: ReportOrder[] = [];
  // Explicit pagination avoids Supabase's default row cap silently truncating totals.
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabaseAdmin.from("Order")
      .select("id,customerName,customerEmail,subtotal,shippingFee,total,paymentStatus,createdAt")
      .gte("createdAt", start).lt("createdAt", end)
      .order("createdAt", { ascending: false }).order("id", { ascending: false })
      .range(offset, offset + 499);
    if (error) throw new Error("Laporan belum dapat dimuat. Silakan coba lagi.");
    rows.push(...(data ?? []) as ReportOrder[]);
    if (!data || data.length < 500) break;
  }
  return rows;
}
