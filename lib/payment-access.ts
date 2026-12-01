import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const paymentCookie = (id: string) => `moema-payment-${id}`;
function signature(id: string) {
  const key = process.env.AUTH_SECRET;
  if (!key) throw new Error("AUTH_SECRET is required");
  return createHmac("sha256", key).update(`midtrans-sandbox:${id}`).digest("hex");
}
export async function grantPaymentAccess(id: string) {
  (await cookies()).set(paymentCookie(id), signature(id), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
}
export async function hasPaymentAccess(id: string) {
  const actual = (await cookies()).get(paymentCookie(id))?.value ?? "";
  const expected = signature(id);
  return /^[a-f0-9]{64}$/.test(actual) && timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
}
