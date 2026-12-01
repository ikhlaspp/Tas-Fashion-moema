"use client";

import { useActionState } from "react";
import type { Order } from "@/lib/types";
import { updateOrderStatus } from "@/lib/admin-actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { OrderSubmitButton } from "@/components/admin/order-submit-button";

interface OrderStatusFormProps {
  order: Order;
}

export function OrderStatusForm({ order }: OrderStatusFormProps) {
  const [state, formAction] = useActionState(updateOrderStatus, undefined);

  return (
    <form action={formAction} className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <input type="hidden" name="orderId" value={order.id} />

      <div className="space-y-2">
        <Label htmlFor="paymentStatus">Status Pembayaran</Label>
        <input type="hidden" name="paymentStatus" value={order.paymentStatus} />
        <p className="text-sm py-2">{order.paymentStatus === "paid" ? "Lunas" : order.paymentStatus === "pending" ? "Menunggu pembayaran" : "Gagal"}</p>
        <p className="text-xs text-muted-foreground">Status pembayaran diperbarui oleh Midtrans.</p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="shippingStatus">Status Pengiriman</Label>
        <Select name="shippingStatus" defaultValue={order.shippingStatus}>
          <SelectTrigger aria-label="Status Pengiriman" className="w-full">
            <SelectValue placeholder="Pilih status pengiriman" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="idle">Belum diproses</SelectItem>
            <SelectItem value="processing">Diproses</SelectItem>
            <SelectItem value="shipped">Dikirim</SelectItem>
            <SelectItem value="delivered">Diterima</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2 md:col-span-2">
        <Label htmlFor="trackingNumber">Nomor Resi</Label>
        <Input
          id="trackingNumber"
          name="trackingNumber"
          type="text"
          defaultValue={order.trackingNumber || ""}
          placeholder="Masukkan nomor resi"
          className="font-mono text-sm"
        />
      </div>

      <div className="md:col-span-2 space-y-3">
        <p className="text-xs text-muted-foreground">
          Stok diperbarui saat pembayaran dikonfirmasi oleh Midtrans. Gunakan formulir ini untuk mengubah status pengiriman.
        </p>
        {state?.error ? (
          <p className="text-sm text-red-600">{state.error}</p>
        ) : null}
        {state?.success ? (
          <p className="text-sm text-emerald-700">Status pesanan diperbarui.</p>
        ) : null}
        <div className="flex justify-end">
          <OrderSubmitButton />
        </div>
      </div>
    </form>
  );
}
