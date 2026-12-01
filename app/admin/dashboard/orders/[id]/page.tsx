import { displayLabel } from "@/lib/display-labels";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { Order, OrderItem, Product } from "@/lib/types";
import { paymentLabels, shippingLabels, reportDate } from "@/lib/transaction-report";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { OrderStatusForm } from "@/components/admin/order-status-form";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { requireAdmin } from "@/lib/admin-auth";

export default async function AdminOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;

  // Fetch order details including order items and associated product info
  const { data: order, error: orderError } = await supabaseAdmin
    .from('Order')
    .select(`
      *,
      OrderItem (
        id,
        productId,
        quantity,
        price,
        productName,
        productColor,
        productImage,
        Product (
          name,
          color,
          images
        )
      )
    `)
    .eq('id', id)
    .single();

  if (orderError || !order) {
    console.error("Error fetching order:", orderError);
    return <div className="text-center py-10 text-muted-foreground">Pesanan tidak ditemukan atau belum dapat dimuat.</div>;
  }

  // Cast types for clarity
  const typedOrder = order as unknown as Order & { OrderItem: (OrderItem & { Product: Product })[] };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild className="h-8 w-8 rounded-md">
          <Link href="/admin/dashboard/orders">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Detail Pesanan</h1>
          <p className="text-sm text-muted-foreground font-mono">{typedOrder.id}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Order Summary */}
        <div className="bg-background rounded-xl border shadow-sm p-6 space-y-4">
          <h2 className="text-lg font-semibold">Informasi Pelanggan</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Nama:</span> <span className="font-medium">{typedOrder.customerName}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Email:</span> <span>{typedOrder.customerEmail}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Telepon:</span> <span>{typedOrder.customerPhone}</span></div>
            <div className="flex justify-between border-t pt-2 mt-2">
              <span className="text-muted-foreground">Alamat:</span>
              <span className="text-right max-w-[60%]">{typedOrder.address}</span>
            </div>
            <div className="flex justify-between text-xs text-muted-foreground mt-4 pt-4 border-t">
              <span>Tanggal pesanan:</span>
              <span>{reportDate(typedOrder.createdAt)}</span>
            </div>
          </div>
        </div>

        <div className="bg-background rounded-xl border shadow-sm p-6 space-y-4">
          <h2 className="text-lg font-semibold">Ringkasan Pesanan</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Subtotal:</span> <span>Rp {typedOrder.subtotal.toLocaleString("id-ID")}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Pengiriman:</span> <span>Rp {typedOrder.shippingFee.toLocaleString("id-ID")} (Gratis)</span></div>
            <div className="flex justify-between font-bold text-lg pt-2 border-t mt-2">
              <span>Total:</span> <span>Rp {typedOrder.total.toLocaleString("id-ID")}</span>
            </div>
          </div>
          
          <div className="space-y-3 pt-4 border-t">
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Status pembayaran:</span>
              <Badge variant={typedOrder.paymentStatus === "paid" ? "default" : "secondary"} className="rounded-md font-normal">
                {paymentLabels[typedOrder.paymentStatus]}
              </Badge>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Status pengiriman:</span>
              <Badge variant="outline" className="rounded-md font-normal">
                {shippingLabels[typedOrder.shippingStatus]}
              </Badge>
            </div>
            {typedOrder.trackingNumber && (
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Nomor resi:</span>
                <span className="font-mono text-xs bg-muted px-2 py-1 rounded-md">{typedOrder.trackingNumber}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Order Items */}
      <div className="bg-background rounded-xl border shadow-sm overflow-hidden">
        <div className="p-6 border-b">
          <h2 className="text-lg font-semibold">Barang yang Dipesan</h2>
        </div>
        <Table>
          <TableHeader className="bg-muted/30">
            <TableRow>
              <TableHead className="w-[80px] pl-6">Gambar</TableHead>
              <TableHead>Produk</TableHead>
              <TableHead className="text-center">Jumlah</TableHead>
              <TableHead className="text-right">Harga</TableHead>
              <TableHead className="text-right pr-6">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {typedOrder.OrderItem.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="pl-6">
                  <div className="relative w-12 h-12 rounded-md bg-muted overflow-hidden border border-border/50">
                    <Image
                      src={item.productImage || item.Product?.images[0] || "/placeholder-bag.jpg"}
                      alt={item.productName || item.Product?.name || "Product image"}
                      fill
                      className="object-cover"
                    />
                  </div>
                </TableCell>
                <TableCell className="font-medium">
                  {item.productName || item.Product?.name || "N/A"}
                  {(item.productColor || item.Product?.color) ? (
                    <span className="block text-xs font-normal text-muted-foreground">
                      {displayLabel(item.productColor || item.Product?.color)}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="text-center">{item.quantity}</TableCell>
                <TableCell className="text-right">Rp {item.price.toLocaleString("id-ID")}</TableCell>
                <TableCell className="text-right font-medium pr-6">Rp {(item.quantity * item.price).toLocaleString("id-ID")}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Update Status Form */}
      <div className="bg-background rounded-xl border shadow-sm p-6">
        <h2 className="text-lg font-semibold mb-6">Perbarui Status Pesanan</h2>
        <OrderStatusForm order={typedOrder} />
      </div>
    </div>
  );
}
