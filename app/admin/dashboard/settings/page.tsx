import { ChangePasswordForm } from "@/components/admin/change-password-form";
import { ProfileForm } from "@/components/admin/profile-form";
import { requireAdmin } from "@/lib/admin-auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { UserRound, LockKeyhole } from "lucide-react";
export default async function SettingsPage() {
  const session = await requireAdmin();
  const { data: profile, error } = await supabaseAdmin.from("AdminUser").select("name,email").eq("id", session.user.id).single();
  return <div className="mx-auto max-w-5xl space-y-6">
    <div><p className="mb-2 text-xs font-semibold uppercase tracking-[.2em] text-muted-foreground">Akun administrator</p><h1 className="text-2xl font-semibold">Pengaturan Akun</h1><p className="mt-1 text-sm text-muted-foreground">Kelola identitas akun dan keamanan akses toko.</p></div>
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section className="rounded-xl border bg-background p-6 shadow-sm"><div className="mb-6 flex items-center gap-3"><UserRound className="h-5 w-5 text-moema-dark" /><h2 className="text-lg font-semibold">Profil admin</h2></div>{error || !profile ? <p role="alert">Profil belum dapat dimuat. Silakan muat ulang halaman.</p> : <ProfileForm name={profile.name ?? ""} email={profile.email} />}</section>
      <section className="rounded-xl border bg-background p-6 shadow-sm"><div className="flex items-center gap-3"><LockKeyhole className="h-5 w-5 text-moema-dark" /><h2 className="text-lg font-semibold">Ganti kata sandi</h2></div><p className="mt-3 mb-6 text-sm leading-relaxed text-muted-foreground">Gunakan minimal 10 karakter. Setelah berhasil, Anda perlu masuk kembali dengan kata sandi baru.</p><ChangePasswordForm /></section>
    </div>
  </div>;
}
