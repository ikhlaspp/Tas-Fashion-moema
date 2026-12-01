import Link from "next/link";
import { Banknote, CircleCheck, Clock3, Download, TrendingUp } from "lucide-react";
import { requireAdmin } from "@/lib/admin-auth";
import { currentReportMonth, monthWindow, paymentLabels, reportDate, rupiah, summarizeOrders } from "@/lib/transaction-report";
import { getMonthlyOrders } from "@/services/transaction-report.service";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Laporan Transaksi | Admin MOEMA" };
export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ month?: string; page?: string }> }) {
  await requireAdmin();
  const params = await searchParams;
  const month = typeof params.month === "string" ? params.month : currentReportMonth();
  let period;
  try { period = monthWindow(month); } catch {
    return <div role="alert" className="space-y-4"><h1 className="text-2xl font-semibold">Bulan tidak valid</h1><p>Pilih bulan antara Januari 2000 dan Desember 2199.</p><Button asChild><Link href="/admin/dashboard/reports">Kembali ke laporan</Link></Button></div>;
  }
  let orders;
  try { orders = await getMonthlyOrders(month); } catch {
    return <div role="alert" className="space-y-4"><h1 className="text-2xl font-semibold">Laporan belum dapat dimuat</h1><p>Data transaksi tidak tersedia saat ini. Muat ulang halaman untuk mencoba kembali.</p><Button asChild><Link href={`/admin/dashboard/reports?month=${month}`}>Coba lagi</Link></Button></div>;
  }
  const summary = summarizeOrders(orders);
  const pages = Math.max(1, Math.ceil(orders.length / 20));
  const requestedPage = Number(params.page);
  const page = Math.min(pages, Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1);
  const metrics = [
    { label: "Total omzet pesanan", value: rupiah(summary.turnover), note: "Nilai pesanan lunas dan menunggu", icon: TrendingUp },
    { label: "Penghasilan masuk", value: rupiah(summary.income), note: "Nilai pesanan yang sudah lunas", icon: Banknote },
    { label: "Menunggu pembayaran", value: summary.pending, note: `${rupiah(summary.pendingAmount)} belum dibayar`, icon: Clock3 },
    { label: "Pesanan lunas", value: summary.paid, note: `${summary.failed} pesanan gagal pada periode ini`, icon: CircleCheck },
  ];
  return <div className="mx-auto max-w-7xl space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-xs font-semibold uppercase tracking-[.2em] text-muted-foreground">Keuangan toko</p><h1 className="text-2xl font-semibold">Laporan Transaksi</h1><p className="mt-1 text-sm text-muted-foreground">Rekap bulanan · {period.label}</p></div><Button asChild variant="outline"><a href={`/admin/dashboard/reports/export?month=${month}`}><Download className="h-4 w-4" />Unduh CSV</a></Button></div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{metrics.map(({ label, value, note, icon: Icon }) => <Card key={label} className="rounded-xl shadow-sm"><CardContent className="pt-6"><div className="flex items-center justify-between gap-2"><h2 className="text-sm text-muted-foreground">{label}</h2><Icon className="h-4 w-4 text-moema-dark" /></div><p className="mt-3 break-words text-2xl font-semibold tabular-nums">{value}</p><p className="mt-2 text-xs text-muted-foreground">{note}</p></CardContent></Card>)}</div>
    <div className="rounded-xl border bg-background p-4 sm:p-5"><form className="flex flex-wrap items-end gap-3" method="get"><div className="space-y-2"><label htmlFor="month" className="block text-sm font-medium">Bulan laporan</label><input className="h-10 rounded-md border bg-background px-3 text-sm" id="month" name="month" type="month" min="2000-01" max="2199-12" defaultValue={month} required /></div><Button type="submit">Tampilkan laporan</Button></form><p className="mt-4 max-w-4xl text-xs leading-relaxed text-muted-foreground">Periode mengikuti tanggal pembuatan pesanan dalam WIB dengan status pembayaran terkini. Nilai termasuk ongkir; pesanan gagal tidak masuk omzet. Penghasilan masuk belum dikurangi biaya usaha, sehingga bukan laba bersih.</p></div>
    <div className="overflow-hidden rounded-xl border bg-background"><div className="flex items-center justify-between border-b px-5 py-4"><h2 className="font-semibold">Rincian transaksi</h2><span className="text-sm text-muted-foreground">{orders.length} pesanan</span></div><Table><TableHeader><TableRow><TableHead>Nomor pesanan</TableHead><TableHead>Tanggal (WIB)</TableHead><TableHead>Pelanggan</TableHead><TableHead>Pembayaran</TableHead><TableHead className="text-right">Total</TableHead><TableHead><span className="sr-only">Detail</span></TableHead></TableRow></TableHeader><TableBody>{orders.length === 0 ? <TableRow><TableCell colSpan={6} className="h-40 text-center text-muted-foreground">Belum ada transaksi pada {period.label}. Pilih bulan lain untuk melihat rekap.</TableCell></TableRow> : orders.slice((page - 1) * 20, page * 20).map(order => <TableRow key={order.id}><TableCell className="font-mono text-xs">{order.id.slice(0, 8).toUpperCase()}</TableCell><TableCell className="whitespace-nowrap text-sm">{reportDate(order.createdAt)}</TableCell><TableCell><p className="font-medium">{order.customerName}</p><p className="text-xs text-muted-foreground">{order.customerEmail}</p></TableCell><TableCell><Badge variant={order.paymentStatus === "paid" ? "default" : "secondary"}>{paymentLabels[order.paymentStatus]}</Badge></TableCell><TableCell className="whitespace-nowrap text-right tabular-nums">{rupiah(order.total)}</TableCell><TableCell><Link className="text-sm underline underline-offset-4" href={`/admin/dashboard/orders/${order.id}`}>Detail</Link></TableCell></TableRow>)}</TableBody></Table>
    {pages > 1 && <nav aria-label="Halaman transaksi" className="flex items-center justify-between border-t p-4"><span className="text-sm">Halaman {page} dari {pages}</span><div className="flex gap-4">{page > 1 && <Link href={`?month=${month}&page=${page - 1}`}>Sebelumnya</Link>}{page < pages && <Link href={`?month=${month}&page=${page + 1}`}>Berikutnya</Link>}</div></nav>}</div>
  </div>;
}
