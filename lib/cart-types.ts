import { z } from "zod";
import { MAX_CART_LINES, MAX_QUANTITY_PER_ITEM } from "@/lib/validations/order";

export type CartItem = {
  id: string;
  name: string;
  price: number;
  image: string;
  color: string;
  quantity: number;
  slug: string;
};

const cartItemSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(200),
  price: z.number().int().positive(),
  image: z.string().min(1).max(2_000),
  color: z.string().trim().min(1).max(100),
  quantity: z.number().int().min(1).max(MAX_QUANTITY_PER_ITEM),
  slug: z.string().trim().min(1).max(200),
});

const cartItemsSchema = z.array(cartItemSchema).max(MAX_CART_LINES);
const versionedCartSchema = z.object({
  version: z.literal(1),
  items: cartItemsSchema,
});

export const CART_STORAGE_KEY = "cart";

export function parseStoredCart(raw: string | null): CartItem[] {
  if (!raw) return [];

  try {
    const decoded: unknown = JSON.parse(raw);
    // Keep compatibility with the original array-only storage format.
    if (Array.isArray(decoded)) {
      const legacy = cartItemsSchema.safeParse(decoded);
      return legacy.success ? legacy.data : [];
    }

    const versioned = versionedCartSchema.safeParse(decoded);
    return versioned.success ? versioned.data.items : [];
  } catch {
    return [];
  }
}

export function serializeCart(items: CartItem[]): string {
  return JSON.stringify({ version: 1, items });
}
