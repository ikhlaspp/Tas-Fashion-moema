import type { Order } from "@/lib/types";

export type ReportOrder = Pick<Order, "id" | "customerName" | "customerEmail" | "subtotal" | "shippingFee" | "total" | "paymentStatus" | "createdAt">;
export const paymentLabels = { pending: "Menunggu pembayaran", paid: "Lunas", failed: "Gagal" } as const;
export const shippingLabels = { idle: "Belum diproses", processing: "Diproses", shipped: "Dikirim", delivered: "Diterima" } as const;
export const rupiah = (amount: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount);
export const reportDate = (value: string) => new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
export function currentReportMonth(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" }).formatToParts(now);
  return `${parts.find(p => p.type === "year")!.value}-${parts.find(p => p.type === "month")!.value}`;
}
export function monthWindow(month: string) {
  if (!/^(20\d{2}|21\d{2})-(0[1-9]|1[0-2])$/.test(month)) throw new Error("Bulan harus berformat TTTT-BB, antara tahun 2000 dan 2199.");
  const [year, number] = month.split("-").map(Number);
  return {
    start: new Date(Date.UTC(year, number - 1, 1, -7)).toISOString(),
    end: new Date(Date.UTC(year, number, 1, -7)).toISOString(),
    label: new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(`${month}-15T12:00:00+07:00`)),
  };
}
export function summarizeOrders(orders: ReportOrder[]) {
  return orders.reduce((sum, order) => {
    if (order.paymentStatus !== "failed") sum.turnover += Number(order.total);
    if (order.paymentStatus === "paid") { sum.income += Number(order.total); sum.paid++; }
    if (order.paymentStatus === "pending") { sum.pending++; sum.pendingAmount += Number(order.total); }
    if (order.paymentStatus === "failed") sum.failed++;
    return sum;
  }, { turnover: 0, income: 0, pending: 0, paid: 0, failed: 0, pendingAmount: 0 });
}
function csvCell(value: string | number) {
  const text = String(value);
  const safe = /^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}
export function reportCsv(month: string, orders: ReportOrder[]) {
  const summary = summarizeOrders(orders);
  const rows: (string | number)[][] = [
    ["Laporan transaksi MOEMA", monthWindow(month).label],
    ["Periode", "Tanggal pembuatan pesanan (WIB); status pembayaran terkini"],
    ["Total omzet pesanan (lunas + menunggu, termasuk ongkir)", summary.turnover],
    ["Penghasilan masuk (lunas, termasuk ongkir; bukan laba)", summary.income],
    ["Jumlah menunggu pembayaran", summary.pending], ["Jumlah lunas", summary.paid], ["Jumlah gagal", summary.failed], [],
    ["Nomor pesanan", "Tanggal (WIB)", "Pelanggan", "Email", "Subtotal", "Ongkir", "Total", "Pembayaran"],
    ...orders.map(order => [order.id, reportDate(order.createdAt), order.customerName, order.customerEmail, order.subtotal, order.shippingFee, order.total, paymentLabels[order.paymentStatus]]),
  ];
  return "\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n");
}
