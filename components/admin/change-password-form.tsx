"use client";

import { useActionState, useState } from "react";
import { changePassword } from "@/lib/admin-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff } from "lucide-react";

function PasswordInput({
  id,
  name,
  autoComplete,
  minLength,
  required,
  placeholder,
}: {
  id: string;
  name: string;
  autoComplete: string;
  minLength?: number;
  required?: boolean;
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        minLength={minLength}
        required={required}
        placeholder={placeholder}
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 transition-colors"
        aria-label={visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

const ERROR_MESSAGES: Record<string, string> = {
  "Password lama wajib diisi": "Password lama tidak boleh kosong.",
  "Password baru minimal 10 karakter": "Password baru terlalu pendek — minimal 10 karakter.",
  "Konfirmasi password wajib diisi": "Konfirmasi password tidak boleh kosong.",
  "Konfirmasi password tidak cocok": "Konfirmasi password tidak cocok dengan password baru. Coba ketik ulang.",
  "Password baru harus beda dari password lama": "Password baru harus berbeda dari password lama.",
  "Password lama salah.": "Password lama yang kamu masukkan salah. Periksa lagi, pastikan Caps Lock mati.",
  "Akun tidak ditemukan.": "Akun tidak ditemukan. Coba logout dan login ulang.",
  "Your session has expired. Please sign in again.": "Sesimu sudah habis. Silakan login ulang.",
};

function friendlyError(raw: string): string {
  return ERROR_MESSAGES[raw] ?? raw;
}

export function ChangePasswordForm() {
  const [state, formAction, isPending] = useActionState(changePassword, undefined);

  return (
    <form action={formAction} className="space-y-5">
      <div>
        <Label htmlFor="currentPassword">Kata Sandi Saat Ini</Label>
        <div className="mt-2">
          <PasswordInput
            id="currentPassword"
            name="currentPassword"
            autoComplete="current-password"
            required
            placeholder="Masukkan kata sandi saat ini"
          />
        </div>
      </div>

      <div>
        <Label htmlFor="newPassword">Kata Sandi Baru</Label>
        <div className="mt-2">
          <PasswordInput
            id="newPassword"
            name="newPassword"
            autoComplete="new-password"
            minLength={10}
            required
            placeholder="Minimal 10 karakter"
          />
        </div>
        <p className="mt-1 text-xs text-neutral-500">Minimal 10 karakter. Disarankan gabungkan huruf, angka, dan simbol.</p>
      </div>

      <div>
        <Label htmlFor="confirmPassword">Konfirmasi Kata Sandi Baru</Label>
        <div className="mt-2">
          <PasswordInput
            id="confirmPassword"
            name="confirmPassword"
            autoComplete="new-password"
            minLength={10}
            required
            placeholder="Ketik ulang kata sandi baru"
          />
        </div>
      </div>

      {state?.error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3" aria-live="polite">
          <p className="text-sm font-medium text-red-700">{friendlyError(state.error)}</p>
        </div>
      )}

      <Button
        type="submit"
        disabled={isPending}
        className="rounded-none uppercase tracking-widest"
      >
        {isPending ? "Menyimpan..." : "Simpan Kata Sandi Baru"}
      </Button>
    </form>
  );
}
