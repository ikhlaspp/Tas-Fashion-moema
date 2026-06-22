import { ChangePasswordForm } from "@/components/admin/change-password-form";
import { requireAdmin } from "@/lib/admin-auth";

export default async function SettingsPage() {
  const session = await requireAdmin();

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-neutral-900">Pengaturan Akun</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Login sebagai <span className="font-medium text-neutral-700">{session?.user?.email ?? "—"}</span>
        </p>
      </div>

      <div className="rounded-lg border border-neutral-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-neutral-900">Ganti Password</h2>
        <p className="mt-1 text-sm text-neutral-500">
          Password baru minimal 10 karakter. Setelah berhasil, Anda akan otomatis logout
          dan perlu login ulang dengan password baru.
        </p>
        <div className="mt-6">
          <ChangePasswordForm />
        </div>
      </div>
    </div>
  );
}
