import { z } from "zod";

export const MAX_CART_LINES = 20;
export const MAX_QUANTITY_PER_ITEM = 20;

export const checkoutSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(80),
  lastName: z.string().trim().min(1, "Last name is required").max(80),
  email: z.string().trim().toLowerCase().email("Alamat email tidak valid").max(254),
  phone: z
    .string()
    .trim()
    .min(10, "Phone number is too short")
    .max(24, "Phone number is too long")
    .regex(/^\+?[0-9\s()-]+$/, "Invalid phone number"),
  address: z.string().trim().min(5, "Address is required").max(300),
  city: z.string().trim().min(1, "City is required").max(100),
  postalCode: z
    .string()
    .trim()
    .min(3, "Postal code is required")
    .max(12, "Postal code is too long")
    .regex(/^[A-Za-z0-9 -]+$/, "Invalid postal code"),
});

export const checkoutCartLineSchema = z.object({
  productId: z.string().uuid("Invalid product ID"),
  quantity: z
    .number()
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .max(MAX_QUANTITY_PER_ITEM, `Maximum quantity is ${MAX_QUANTITY_PER_ITEM}`),
});

export const checkoutRequestSchema = z.object({
  customer: checkoutSchema,
  items: z
    .array(checkoutCartLineSchema)
    .min(1, "Cart is empty")
    .max(MAX_CART_LINES, `Cart cannot contain more than ${MAX_CART_LINES} items`),
  idempotencyKey: z.string().uuid("Invalid checkout request ID"),
}).superRefine((value, ctx) => {
  const uniqueIds = new Set(value.items.map((item) => item.productId));
  if (uniqueIds.size !== value.items.length) {
    ctx.addIssue({
      code: "custom",
      path: ["items"],
      message: "Cart contains duplicate products",
    });
  }
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type CheckoutCartLine = z.infer<typeof checkoutCartLineSchema>;
export type CheckoutOrderInput = z.infer<typeof checkoutRequestSchema>;
