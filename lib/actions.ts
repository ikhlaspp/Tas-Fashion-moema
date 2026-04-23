"use server";

import { CartItem } from "@/context/cart-context";
import { signIn, signOut } from "../auth";
import { AuthError } from "next-auth";
import * as orderService from "@/services/order.service";
import { checkoutSchema } from "@/lib/validations/order";
import { AppError } from "@/lib/errors";
import { rateLimit, getClientIp } from "@/lib/rate-limit";

export async function authenticate(
  prevState: string | undefined,
  formData: FormData,
) {
  const ip = await getClientIp();
  const rl = rateLimit(`login:${ip}`, { limit: 5, windowMs: 15 * 60 * 1000 });
  if (!rl.ok) {
    return `Terlalu banyak percobaan. Coba lagi dalam ${rl.retryAfterSec} detik.`;
  }

  try {
    await signIn('credentials', formData);
  } catch (error) {
    if (error instanceof AuthError) {
      switch (error.type) {
        case 'CredentialsSignin':
          return 'Invalid credentials.';
        default:
          return 'Something went wrong.';
      }
    }
    throw error;
  }
}

export async function handleSignOut() {
  await signOut();
}

export async function createOrder(formData: FormData, cartItems: CartItem[]) {
  // Rate limit: 5 order attempts per 10 minutes per IP.
  const ip = await getClientIp();
  const rl = rateLimit(`createOrder:${ip}`, { limit: 5, windowMs: 10 * 60 * 1000 });
  if (!rl.ok) {
    return {
      success: false,
      error: `Too many attempts. Please try again in ${rl.retryAfterSec}s.`,
    };
  }

  const rawData = {
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    address: formData.get("address"),
    city: formData.get("city"),
    postalCode: formData.get("postalCode"),
  };

  // 1. Validate Input with Zod
  const validated = checkoutSchema.safeParse(rawData);
  if (!validated.success) {
    return { 
      success: false, 
      error: validated.error.issues[0].message || "Invalid input data." 
    };
  }

  try {
    // 2. Delegate to Service Layer
    const { whatsappUrl } = await orderService.placeOrder(validated.data, cartItems);

    return { success: true, url: whatsappUrl };

  } catch (error) {
    console.error("Action Error [createOrder]:", error);
    
    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }
    
    return { success: false, error: "Failed to place order. Please try again." };
  }
}
