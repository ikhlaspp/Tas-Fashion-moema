"use client";

import { displayLabel } from "@/lib/display-labels";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useDemoCommerce } from "@/context/demo-commerce-context";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/demo-commerce";
import { CommerceShell, commerceButton } from "./demo-ui";

type Payment = { orderId: string; amount: number; status: "pending" | "paid" | "failed"; gatewayStatus: string; redirectUrl: string | null; createdAt: string; details?: { customerName: string; address: string; shippingFee: number; items: { productId: string; name: string; color: string; price: number; quantity: number }[] } };
const labels = { pending: "Menunggu pembayaran", paid: "Pembayaran berhasil", failed: "Pembayaran tidak berhasil" };

async function loadPayment(id: string, sync: boolean): Promise<Payment> {
  const response = await fetch(`/api/payments/${encodeURIComponent(id)}`, { method: sync ? "POST" : "GET", cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Pembayaran belum dapat dimuat.");
  return data;
}

export function OrderPage({ id }: { id: string; payment?: boolean }) {
  const [order, setOrder] = useState<Payment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    setBusy(true); setError("");
    try { setOrder(await loadPayment(id, true)); }
    catch (e) { setError(e instanceof Error ? e.message : "Status belum dapat diperiksa."); }
    finally { setBusy(false); }
  }, [id]);
  useEffect(() => {
    let active = true;
    async function initialize() {
      try {
        const saved = await loadPayment(id, false);
        if (!active) return;
        setOrder(saved);
        const latest = await loadPayment(id, true);
        if (active) setOrder(latest);
      } catch (e) { if (active) setError(e instanceof Error ? e.message : "Pesanan belum dapat dimuat."); }
    }
    void initialize();
    return () => { active = false; };
  }, [id]);
  return <CommerceShell title="Pembayaran Midtrans" aside={<><h2 className="text-sm uppercase tracking-widest">Ringkasan pembayaran</h2><p className="text-xs break-all">Nomor pesanan: {id}</p>{order?.details && <div className="space-y-4">{order.details.items.map(item => <div key={item.productId} className="flex justify-between gap-4 text-sm"><span>{item.name} ({displayLabel(item.color)}) x {item.quantity}</span><span className="shrink-0">{money(item.price * item.quantity)}</span></div>)}<p className="text-sm">Ongkir: {money(order.details.shippingFee)}</p></div>}{order && <p className="text-2xl">{money(order.amount)}</p>}<p className="text-sm text-muted-foreground">Transaksi menggunakan Midtrans Sandbox untuk pengujian, tanpa pembayaran uang sungguhan.</p></>}>
    {order ? <>
      <div className="border border-border bg-muted/20 p-8 text-center space-y-4" role="status"><h2>{labels[order.status]}</h2><p className="text-sm text-muted-foreground">{order.status === "paid" ? "Terima kasih. Midtrans telah mengonfirmasi pembayaran Anda." : order.status === "pending" ? "Lanjutkan ke Midtrans untuk memilih metode dan menyelesaikan pembayaran." : "Transaksi berakhir atau ditolak. Silakan buat pesanan baru dari katalog."}</p></div>
      {order.status === "pending" && order.redirectUrl && <Button className={commerceButton} onClick={() => {
        const url = new URL(order.redirectUrl!);
        if (url.origin === "https://app.sandbox.midtrans.com" && url.pathname.startsWith("/snap/")) window.location.assign(url.toString());
      }}>Bayar dengan Midtrans</Button>}
      <Button variant="outline" className={commerceButton} disabled={busy} onClick={refresh}>{busy ? "Memeriksa..." : "Periksa status pembayaran"}</Button>
      {order.details && <section className="space-y-3 text-sm"><h2 className="uppercase tracking-widest">Alamat pengiriman</h2><p>{order.details.customerName}</p><p className="text-muted-foreground break-words">{order.details.address}</p></section>}
      <Button asChild variant="ghost" className={commerceButton}><Link href="/orders">Pesanan saya</Link></Button>
    </> : !error && <p role="status">Memuat pembayaran...</p>}
    {error && <div role="alert" className="space-y-4"><p className="text-sm text-destructive">{error}</p>{!order && <Button variant="outline" onClick={refresh} disabled={busy}>Coba lagi</Button>}</div>}
  </CommerceShell>;
}

export function OrdersPage() {
  const account = useDemoCommerce();
  const router = useRouter();
  const [orders, setOrders] = useState<Payment[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/payments", { cache: "no-store" }).then(async r => { if (!r.ok) throw new Error(); return r.json(); }).then(setOrders).catch(() => setError("Pesanan belum dapat dimuat. Silakan muat ulang halaman.")).finally(() => setReady(true));
  }, []);
  return <CommerceShell title="Pesanan saya" aside={<><p className="text-sm text-muted-foreground">Pesanan Midtrans yang dibuat pada browser ini tersedia selama 30 hari. Buka detail untuk memeriksa status terbaru.</p>{account.user && <><p className="text-sm break-all">{account.user.email}</p><Button variant="outline" className={commerceButton} onClick={async () => {
    try {
      const response = await fetch("/api/payments", { method: "DELETE" });
      if (!response.ok) throw new Error();
      account.update(state => ({ ...state, user: null }));
      router.replace("/login");
    } catch { setError("Belum dapat keluar. Silakan coba lagi."); }
  }}>Keluar</Button></>}</>}>
    {!ready ? <p role="status">Memuat pesanan...</p> : error ? <p role="alert">{error}</p> : orders.length ? <div className="divide-y border-y">{orders.map(order => <Link key={order.orderId} href={`/orders/${order.orderId}`} className="block py-6 space-y-3"><div className="flex justify-between gap-3 text-xs"><span>#{order.orderId.slice(0, 8)}</span><span>{labels[order.status]}</span></div><p>{money(order.amount)}</p><p className="text-xs underline">Lihat pesanan</p></Link>)}</div> : <p>Belum ada pesanan Midtrans.</p>}
  </CommerceShell>;
}
