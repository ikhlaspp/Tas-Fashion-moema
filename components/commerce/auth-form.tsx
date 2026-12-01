"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDemoCommerce } from "@/context/demo-commerce-context";
import { demoCustomerSchema } from "@/lib/demo-commerce";
import { CommerceShell, commerceButton } from "./demo-ui";

export function AuthForm({ register = false }: { register?: boolean }) {
  const { update, ready } = useDemoCommerce();
  const router = useRouter();
  const [error, setError] = useState("");
  // Only allow known local destinations; never use an unchecked redirect URL.
  function destination() {
    const next = new URLSearchParams(window.location.search).get("next");
    return next && /^\/(checkout|orders(?:\/DEMO-[a-zA-Z0-9-]+)?|payment\/DEMO-[a-zA-Z0-9-]+)$/.test(next) ? next : "/checkout";
  }
  function enter(name: string, email: string) {
    try {
      const user = demoCustomerSchema.parse({ name: name.trim(), email: email.trim().toLowerCase() });
      update(state => ({ ...state, user }));
      router.replace(destination());
    } catch { setError("Belum berhasil masuk. Periksa data Anda dan coba lagi."); }
  }
  return <CommerceShell title={register ? "Daftar Akun" : "Selamat Datang Kembali"}>
    <p className="text-sm text-muted-foreground">{register ? "Daftar akun untuk melanjutkan belanja di MOEMA." : "Masuk untuk melanjutkan pesanan dan melihat riwayat belanja."}</p>
    <form className="space-y-6" onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      enter(String(form.get("name") || "Tamu MOEMA"), String(form.get("email")));
    }}>
      {register && <div className="space-y-2"><Label htmlFor="name">Nama Lengkap</Label><Input id="name" name="name" required maxLength={100} autoComplete="name" /></div>}
      <div className="space-y-2"><Label htmlFor="email">Alamat Email</Label><Input id="email" name="email" type="email" required maxLength={254} autoComplete="email" placeholder="you@example.com" /></div>
      <div className="space-y-2"><Label htmlFor="password">Kata Sandi</Label><Input id="password" name="password" type="password" required minLength={6} maxLength={128} autoComplete="off" aria-describedby="password-note" /><p id="password-note" className="text-xs text-muted-foreground">Gunakan minimal 6 karakter.</p></div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button disabled={!ready} type="submit" className={commerceButton}>{register ? "Daftar Akun" : "Masuk"}</Button>
      <Button disabled={!ready} type="button" variant="outline" className={commerceButton} onClick={() => enter("Tamu MOEMA", "guest@example.com")}>Lanjut sebagai Tamu</Button>
    </form>
    <p className="text-sm text-center text-muted-foreground">{register ? "Sudah punya akun?" : "Belum punya akun?"} <Link className="text-foreground underline underline-offset-4" href={register ? "/login" : "/register"} onClick={event => { event.preventDefault(); router.push(`${register ? "/login" : "/register"}?next=${encodeURIComponent(destination())}`); }}>{register ? "Masuk" : "Daftar Akun"}</Link></p>
  </CommerceShell>;
}
