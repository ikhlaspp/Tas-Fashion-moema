"use client";
import { useActionState } from "react";
import { updateAdminProfile } from "@/lib/account-actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
export function ProfileForm({ name, email }: { name: string; email: string }) {
  const [state, action, pending] = useActionState(updateAdminProfile, undefined);
  return <form action={action} className="space-y-5">
    <div className="space-y-2"><Label htmlFor="profile-name">Nama admin</Label><Input id="profile-name" name="name" defaultValue={name} autoComplete="name" minLength={2} maxLength={100} required /></div>
    <div className="space-y-2"><Label htmlFor="profile-email">Alamat email</Label><Input id="profile-email" name="email" type="email" defaultValue={email} autoComplete="email" maxLength={254} required /><p className="text-xs text-muted-foreground">Jika email diganti, Anda perlu masuk kembali menggunakan email baru.</p></div>
    <div className="space-y-2"><Label htmlFor="profile-password">Konfirmasi kata sandi saat ini</Label><Input id="profile-password" name="currentPassword" type="password" autoComplete="current-password" maxLength={128} required /></div>
    {state && <p role="status" className={state.success ? "text-sm text-green-700" : "text-sm text-destructive"}>{state.message || state.error}</p>}
    <Button disabled={pending} type="submit">{pending ? "Menyimpan…" : "Simpan profil"}</Button>
  </form>;
}
