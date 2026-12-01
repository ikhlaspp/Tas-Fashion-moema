"use server";

import { signIn, signOut } from "../auth";
import { AuthError } from "next-auth";
import { startPayment } from "@/services/payment.service";
import { grantPaymentAccess } from "@/lib/payment-access";
import { midtransKey } from "@/lib/midtrans";
import {
  checkoutRequestSchema,
  type CheckoutCartLine,
} from "@/lib/validations/order";
import { AppError } from "@/lib/errors";
import { rateLimit, getClientIp } from "@/lib/rate-limit";

export async function authenticate(
  prevState: string | undefined,
  formData: FormData,
) {
  const ip = await getClientIp();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const [ipLimit, accountLimit] = await Promise.all([
    rateLimit(`login:ip:${ip}`, { limit: 10, windowMs: 15 * 60 * 1000 }),
    rateLimit(`login:account:${email}`, { limit: 5, windowMs: 15 * 60 * 1000 }),
  ]);
  const blocked = !ipLimit.ok ? ipLimit : !accountLimit.ok ? accountLimit : null;
  if (blocked) {
    return `Terlalu banyak percobaan. Coba lagi dalam ${blocked.retryAfterSec} detik.`;
  }

  try {
    await signIn('credentials', formData);
  } catch (error) {
    if (error instanceof AuthError) {
      switch (error.type) {
        case 'CredentialsSignin':
          return 'Email atau kata sandi salah.';
        default:
          return 'Terjadi kesalahan. Silakan coba lagi.';
      }
    }
    throw error;
  }
}

export async function handleSignOut() {
  await signOut();
}

export async function createOrder(
  formData: FormData,
  items: CheckoutCartLine[],
  idempotencyKey: string,
) {
  const rawData = {
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    address: formData.get("address"),
    city: formData.get("city"),
    postalCode: formData.get("postalCode"),
  };

  // Server Actions are public endpoints: validate every client-controlled value.
  const validated = checkoutRequestSchema.safeParse({
    customer: rawData,
    items,
    idempotencyKey,
  });
  if (!validated.success) {
    return { 
      success: false, 
      error: validated.error.issues[0].message || "Data masukan tidak valid."
    };
  }

  try { midtransKey(); }
  catch (error) { return { success: false, error: error instanceof AppError ? error.message : "Konfigurasi pembayaran belum tersedia." }; }

  const ip = await getClientIp();
  const [ipLimit, emailLimit] = await Promise.all([
    rateLimit(`createOrder:ip:${ip}`, { limit: 10, windowMs: 10 * 60 * 1000 }),
    rateLimit(`createOrder:email:${validated.data.customer.email}`, {
      limit: 5,
      windowMs: 10 * 60 * 1000,
    }),
  ]);
  const blocked = !ipLimit.ok ? ipLimit : !emailLimit.ok ? emailLimit : null;
  if (blocked) {
    return {
      success: false,
      error: `Terlalu banyak percobaan. Coba lagi dalam ${blocked.retryAfterSec}s.`,
    };
  }

  try {
    const { id } = await startPayment(validated.data);
    await grantPaymentAccess(id);
    return { success: true, url: `/payment/${id}` };

  } catch (error) {
    console.error("Action Error [createOrder]:", error instanceof AppError ? error.code : "CHECKOUT_FAILED");
    
    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }
    
    return { success: false, error: "Pesanan belum dapat dibuat. Silakan coba lagi." };
  }
}
