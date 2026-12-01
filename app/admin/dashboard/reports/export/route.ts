import { auth } from "@/auth";
import { currentReportMonth, monthWindow, reportCsv } from "@/lib/transaction-report";
import { getMonthlyOrders } from "@/services/transaction-report.service";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) return Response.json({ error: "Silakan masuk sebagai admin." }, { status: 401 });
  const month = new URL(request.url).searchParams.get("month") ?? currentReportMonth();
  try { monthWindow(month); } catch { return Response.json({ error: "Bulan tidak valid." }, { status: 400 }); }
  try {
    const orders = await getMonthlyOrders(month);
    return new Response(reportCsv(month, orders), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="laporan-moema-${month}.csv"`, "Cache-Control": "private, no-store" } });
  } catch { return Response.json({ error: "Ekspor gagal. Silakan coba lagi." }, { status: 503 }); }
}
