"use client";

import { displayLabel } from "@/lib/display-labels";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Image from "next/image";
import Link from "next/link";
import { useCart } from "@/context/cart-context";
import { useRef, useState } from "react";
import { toast } from "@/components/ui/goey-toaster";
import { useDemoCommerce } from "@/context/demo-commerce-context";
import { DemoGuard } from "@/components/commerce/demo-ui";
import { useRouter } from "next/navigation";

export default function CheckoutPage() {
  const demo = useDemoCommerce();
  return demo.enabled ? <DemoGuard><CheckoutForm /></DemoGuard> : <CheckoutForm />;
}

function CheckoutForm() {
  const demo = useDemoCommerce();
  const router = useRouter();
  const { items: cartItems, subtotal, clearCart } = useCart();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const submittingRef = useRef(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const formData = new FormData(e.currentTarget);
      if (demo.enabled && !demo.user) { router.replace("/login?next=/checkout"); return; }
      idempotencyKeyRef.current ??= crypto.randomUUID();

      const { createOrder } = await import("@/lib/actions");
      const result = await createOrder(
        formData,
        cartItems.map((item) => ({ productId: item.id, quantity: item.quantity })),
        idempotencyKeyRef.current,
      );

      if (!result.success || !result.url) {
        toast.error(result.error || "Pesanan belum dapat dibuat.");
        return;
      }

      clearCart();
      router.push(result.url);
    } catch {
      toast.error("Pesanan belum dapat dibuat. Silakan coba lagi.");
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  if (cartItems.length === 0) {
    return (
      <div className="container py-20 text-center">
        <h1 className="text-2xl font-medium uppercase tracking-wide mb-4">Keranjang Anda Kosong</h1>
        <p className="text-muted-foreground mb-8">Tambahkan barang ke keranjang sebelum melanjutkan pesanan.</p>
        <Button asChild className="uppercase tracking-widest rounded-none">
          <Link href="/catalog">Lanjut Belanja</Link>
        </Button>
      </div>
    );
  }

  // Reusable order summary items
  const renderOrderSummaryItems = () => (
    <>
      <div className="space-y-6 mb-8">
        {cartItems.map((item) => (
          <div key={item.id + item.color} className="flex gap-4">
            <div className="relative w-16 h-16 bg-white border border-border shrink-0">
              <Image src={item.image} alt={item.name} fill className="object-cover" />
              <span className="absolute -top-2 -right-2 bg-gray-800 text-white text-[10px] w-5 h-5 flex items-center justify-center rounded-full">{item.quantity}</span>
            </div>
            <div className="flex-1 text-sm min-w-0">
              <p className="font-medium truncate">{item.name}</p>
              <p className="text-muted-foreground text-xs mt-1">{displayLabel(item.color)}</p>
            </div>
            <p className="text-sm font-medium shrink-0">Rp {(item.price * item.quantity).toLocaleString("id-ID")}</p>
          </div>
        ))}
      </div>
      <div className="border-t border-border pt-6 space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Subtotal</span>
          <span>Rp {subtotal.toLocaleString("id-ID")}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Pengiriman</span>
          <span>Gratis</span>
        </div>
      </div>
      <div className="border-t border-border mt-6 pt-6 flex justify-between items-center">
        <span className="font-medium uppercase tracking-wide">Total</span>
        <span className="text-xl font-medium">Rp {subtotal.toLocaleString("id-ID")}</span>
      </div>
    </>
  );

  return (
    <div className="min-h-dvh bg-white">
        <div className="container max-w-6xl grid lg:grid-cols-2 gap-0 lg:min-h-[calc(100vh-80px)]">
            {/* LEFT: Form Section */}
            <div className="py-10 pb-36 lg:pb-10 lg:pr-16 lg:border-r border-border">
                {/* Mobile Ringkasan Pesanan — collapsible, semantic HTML */}
                <details className="lg:hidden mb-10 border border-border" id="mobile-order-summary">
                  <summary className="flex items-center justify-between px-5 py-4 cursor-pointer select-none bg-muted/20">
                    <span className="text-sm font-medium uppercase tracking-widest">Ringkasan Pesanan ({cartItems.length})</span>
                    <span className="text-sm font-medium">Rp {subtotal.toLocaleString("id-ID")}</span>
                  </summary>
                  <div className="px-5 py-6">
                    {renderOrderSummaryItems()}
                  </div>
                </details>

                <form id="checkout-form" className="max-w-lg mx-auto lg:mx-0 space-y-10" onSubmit={handleSubmit}>
                    {demo.enabled && <><div className="flex justify-between gap-4 text-xs text-muted-foreground"><span className="break-all">{demo.user?.email}</span><Link href="/orders" className="shrink-0 underline underline-offset-4">Pesanan Saya</Link></div></>}
                    
                    {/* Contact */}
                    <section>
                        <h2 className="text-sm font-medium uppercase tracking-widest mb-6">
                            Informasi Kontak
                        </h2>
                        <div className="space-y-4">
                            <div className="grid gap-2">
                                <Label htmlFor="email">Alamat Email</Label>
                                <Input id="email" name="email" type="email" defaultValue={demo.enabled ? demo.user?.email : undefined} placeholder="you@example.com" required autoComplete="email" inputMode="email" enterKeyHint="next" autoCapitalize="none" autoCorrect="off" />
                            </div>
                        </div>
                    </section>

                    {/* Alamat Pengiriman */}
                    <section>
                         <h2 className="text-sm font-medium uppercase tracking-widest mb-6">Alamat Pengiriman</h2>
                         <div className="space-y-6">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="firstName">Nama Depan</Label>
                                    <Input id="firstName" name="firstName" required autoComplete="given-name" enterKeyHint="next" />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="lastName">Nama Belakang</Label>
                                    <Input id="lastName" name="lastName" required autoComplete="family-name" enterKeyHint="next" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="address">Alamat</Label>
                                <Input id="address" name="address" placeholder="Nama jalan dan nomor rumah" required autoComplete="street-address" enterKeyHint="next" />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="city">Kota / Kabupaten</Label>
                                <Input id="city" name="city" required autoComplete="address-level2" enterKeyHint="next" />
                            </div>
                             <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="postalCode">Kode Pos</Label>
                                    <Input id="postalCode" name="postalCode" required autoComplete="postal-code" inputMode="numeric" enterKeyHint="next" />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="phone">Nomor Telepon</Label>
                                    <Input id="phone" name="phone" type="tel" placeholder="+628123..." required autoComplete="tel" inputMode="tel" enterKeyHint="send" />
                                </div>
                            </div>
                         </div>
                    </section>

                    <p className="text-sm text-muted-foreground">Pembayaran melalui Midtrans Sandbox. Pilih metode pembayaran pada halaman Midtrans.</p>
                    {/* Metode Pengiriman */}
                    <section>
                         <h2 className="text-sm font-medium uppercase tracking-widest mb-4">Metode Pengiriman</h2>
                         <div className="border border-input p-4 flex justify-between items-center text-sm">
                             <span>Pengiriman standar (3-5 hari)</span>
                             <span className="font-medium">Gratis</span>
                         </div>
                    </section>

                    <Button
                      size="lg"
                      className="hidden lg:inline-flex w-full h-14 uppercase tracking-widest text-xs rounded-none"
                      type="submit"
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? "Memproses..." : "Bayar dengan Midtrans"}
                    </Button>
                </form>
            </div>

            {/* RIGHT: Desktop Ringkasan Pesanan */}
            <div className="hidden lg:block bg-muted/20 py-10 pl-16">
                 <div className="max-w-md">
                    <h2 className="text-sm font-medium uppercase tracking-widest mb-8">Ringkasan Pesanan</h2>
                    {renderOrderSummaryItems()}
                 </div>
            </div>
        </div>

        <div
          data-mobile-checkout-footer
          className="fixed inset-x-0 bottom-[var(--mobile-consent-offset,0px)] z-[var(--z-sticky-cta)] border-t border-border bg-background/98 px-4 py-3 backdrop-blur lg:hidden"
          style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))" }}
        >
          <div className="container flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Total</p>
              <p className="text-sm font-medium">Rp {subtotal.toLocaleString("id-ID")}</p>
            </div>
            <Button
              size="lg"
              className="h-12 min-w-[12rem] uppercase tracking-widest text-xs rounded-none"
              type="submit"
              form="checkout-form"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Memproses..." : "Bayar dengan Midtrans"}
            </Button>
          </div>
        </div>
    </div>
  );
}
