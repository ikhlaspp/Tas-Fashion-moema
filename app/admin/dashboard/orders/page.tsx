import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { Order } from "@/lib/types";
import { paymentLabels, shippingLabels, reportDate } from "@/lib/transaction-report";
import { Badge } from "@/components/ui/badge";
import { requireAdmin } from "@/lib/admin-auth";

export default async function AdminOrdersPage() {
  await requireAdmin();
  const { data: orders, error } = await supabaseAdmin
    .from('Order')
    .select('*')
    .order('createdAt', { ascending: false });

  if (error) {
    console.error("Error fetching orders:", error);
    return <div>Pesanan belum dapat dimuat.</div>;
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Kelola Pesanan</h1>
        <p className="text-sm text-muted-foreground">Lihat dan kelola pesanan pelanggan.</p>
      </div>
      <div className="rounded-xl border bg-background shadow-sm overflow-hidden">
        <Table>
          <TableHeader className="bg-muted/50">
            <TableRow>
              <TableHead className="font-medium">Nomor Pesanan</TableHead>
              <TableHead className="font-medium">Pelanggan</TableHead>
              <TableHead className="font-medium">Total</TableHead>
              <TableHead className="font-medium">Pembayaran</TableHead>
              <TableHead className="font-medium">Pengiriman</TableHead>
              <TableHead className="font-medium">Tanggal</TableHead>
              <TableHead className="text-right font-medium">Tindakan</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.map((order: Order) => (
              <TableRow key={order.id} className="hover:bg-muted/30">
                <TableCell className="font-medium text-xs text-muted-foreground">{order.id.slice(0, 8)}...</TableCell>
                <TableCell>
                  <div className="font-medium">{order.customerName}</div>
                  <div className="text-xs text-muted-foreground">{order.customerEmail}</div>
                </TableCell>
                <TableCell className="font-medium">Rp {order.total.toLocaleString("id-ID")}</TableCell>
                <TableCell>
                  <Badge variant={order.paymentStatus === "paid" ? "default" : "secondary"} className="rounded-md font-normal">
                    {paymentLabels[order.paymentStatus]}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="rounded-md font-normal text-muted-foreground">
                    {shippingLabels[order.shippingStatus]}
                  </Badge>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{reportDate(order.createdAt)}</TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" asChild className="h-8">
                    <Link href={`/admin/dashboard/orders/${order.id}`}>Lihat</Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
