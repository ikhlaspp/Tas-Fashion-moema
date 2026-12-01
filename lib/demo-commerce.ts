import { z } from "zod";
import type { CartItem } from "@/lib/cart-types";
import { checkoutSchema } from "@/lib/validations/order";

export const DEMO_STORAGE_KEY = "moema-commerce-demo-v1";
export const demoCustomerSchema = z.object({ name: z.string().trim().min(1).max(100), email: z.email().max(254) });
export const demoOrderSchema = z.object({
  id: z.string(), owner: z.string(), createdAt: z.string(),
  status: z.enum(["pending", "paid", "failed", "expired"]),
  method: z.enum(["qris", "va"]),
  customer: checkoutSchema,
  items: z.array(z.object({ id: z.string(), name: z.string(), price: z.number().positive(), image: z.string(), color: z.string(), quantity: z.number().int().positive(), slug: z.string() })),
  total: z.number().nonnegative(),
});
export const demoStateSchema = z.object({ user: demoCustomerSchema.nullable(), orders: z.array(demoOrderSchema) });
export type DemoOrder = z.infer<typeof demoOrderSchema>;
export type DemoState = z.infer<typeof demoStateSchema>;
export type DemoCustomer = z.infer<typeof demoCustomerSchema>;
export const emptyDemoState: DemoState = { user: null, orders: [] };

export function parseDemoState(raw: string | null): DemoState {
  try { return demoStateSchema.parse(JSON.parse(raw ?? "null")); }
  catch { return emptyDemoState; }
}

export function makeDemoOrder(items: CartItem[], customer: DemoOrder["customer"], owner: string): DemoOrder {
  if (!items.length) throw new Error("Keranjang Anda kosong.");
  return demoOrderSchema.parse({
    id: `DEMO-${crypto.randomUUID()}`, owner, customer, items,
    createdAt: new Date().toISOString(), status: "pending", method: "qris",
    total: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
  });
}

export const money = (value: number) => `Rp ${value.toLocaleString("id-ID")}`;
export const paymentLabels: Record<DemoOrder["status"], string> = {
  pending: "Menunggu Pembayaran", paid: "Pembayaran Berhasil", failed: "Pembayaran Gagal", expired: "Pembayaran Kedaluwarsa",
};
