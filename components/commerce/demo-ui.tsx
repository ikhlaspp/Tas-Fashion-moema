"use client";
import { displayLabel } from "@/lib/display-labels";

import Link from "next/link";
import Image from "next/image";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDemoCommerce } from "@/context/demo-commerce-context";
import { money, type DemoOrder } from "@/lib/demo-commerce";

export const commerceButton = "h-14 w-full rounded-none text-xs uppercase tracking-widest";
export const commerceHeading = "text-sm font-medium uppercase tracking-widest";

export function CommerceShell({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return <div className="min-h-dvh bg-white"><div className="container max-w-6xl grid lg:grid-cols-2 lg:min-h-[calc(100vh-80px)]">
    <div className="py-10 lg:pr-16 lg:border-r border-border"><div className="max-w-lg mx-auto lg:mx-0 space-y-8">
      <Link href="/catalog" className="text-xs uppercase tracking-widest text-muted-foreground hover:text-foreground">← Lanjut Belanja</Link>
      <h1 className="text-2xl font-medium uppercase tracking-wide">{title}</h1>
      {children}
    </div></div>
    <aside className="bg-muted/20 py-10 px-5 lg:px-0 lg:pl-16"><div className="max-w-md space-y-8">{aside ?? <><h2 className={commerceHeading}>Akun MOEMA Anda</h2><p className="text-sm text-muted-foreground leading-relaxed">Lanjutkan belanja dan lihat riwayat pesanan Anda di sini.</p><div className="border-t border-border pt-6 space-y-4 text-xs uppercase tracking-widest"><p>01 — Data Anda</p><p>02 — Pembayaran</p><p>03 — Pesanan Anda</p></div></>}</div></aside>
  </div></div>;
}

export function DemoGuard({ children }: { children: React.ReactNode }) {
  const { ready, user, enabled } = useDemoCommerce();
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (enabled && ready && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [enabled, ready, user, pathname, router]);
  if (!ready || !user) return <div className="container py-20 text-center text-sm" role="status">Memuat akun Anda…</div>;
  return children;
}

export function OrderSummary({ order }: { order: DemoOrder }) {
  return <><h2 className={commerceHeading}>Ringkasan Pesanan</h2><div className="space-y-6">{order.items.map(item => <div key={item.id} className="flex gap-4">
    <div className="relative w-16 h-16 bg-white border border-border shrink-0"><Image src={item.image} alt={item.name} fill className="object-cover" /></div>
    <div className="flex-1 min-w-0 text-sm"><p className="font-medium break-words">{item.name}</p><p className="text-xs text-muted-foreground mt-1">{displayLabel(item.color)} / Jumlah {item.quantity}</p></div><p className="text-sm shrink-0">{money(item.price * item.quantity)}</p>
  </div>)}</div><div className="border-t border-border pt-6 space-y-3 text-sm"><div className="flex justify-between"><span>Subtotal</span><span>{money(order.total)}</span></div><div className="flex justify-between"><span className="text-muted-foreground">Pengiriman</span><span>Gratis</span></div></div><div className="border-t border-border pt-6 flex justify-between"><span className="uppercase tracking-wide">Total</span><span className="text-xl font-medium">{money(order.total)}</span></div></>;
}

export function MissingOrder() {
  return <CommerceShell title="Pesanan Tidak Ditemukan"><p className="text-sm text-muted-foreground">Pesanan ini tidak ditemukan pada akun Anda.</p><Button asChild className={commerceButton}><Link href="/orders">Pesanan Saya</Link></Button></CommerceShell>;
}
