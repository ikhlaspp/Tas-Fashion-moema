"use server";
import { z } from "zod";
import { compare } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { auth, signOut } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
type ProfileState = { success: boolean; error?: string; message?: string };
const schema = z.object({ name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(100), email: z.string().trim().toLowerCase().email("Alamat email tidak valid.").max(254), currentPassword: z.string().min(1, "Masukkan kata sandi saat ini.").max(128) });
export async function updateAdminProfile(_previous: ProfileState | undefined, formData: FormData): Promise<ProfileState> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "Sesi berakhir. Silakan masuk kembali." };
  const limit = await rateLimit(`profile:${session.user.id}:${await getClientIp()}`, { limit: 5, windowMs: 15 * 60 * 1000 });
  if (!limit.ok) return { success: false, error: `Terlalu banyak percobaan. Coba lagi dalam ${limit.retryAfterSec} detik.` };
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message };
  const { data: user, error } = await supabaseAdmin.from("AdminUser").select("id,email,passwordHash").eq("id", session.user.id).single();
  if (error || !user) return { success: false, error: "Profil belum dapat dimuat. Coba lagi." };
  if (!await compare(parsed.data.currentPassword, user.passwordHash)) return { success: false, error: "Kata sandi saat ini tidak sesuai." };
  const { error: updateError } = await supabaseAdmin.from("AdminUser").update({ name: parsed.data.name, email: parsed.data.email, updatedAt: new Date().toISOString() }).eq("id", session.user.id);
  if (updateError) return { success: false, error: updateError.code === "23505" ? "Email sudah digunakan akun lain." : "Profil belum berhasil disimpan. Coba lagi." };
  revalidatePath("/admin/dashboard/settings");
  if (user.email !== parsed.data.email) await signOut({ redirectTo: "/admin/login?updated=1" });
  return { success: true, message: "Profil berhasil disimpan." };
}
