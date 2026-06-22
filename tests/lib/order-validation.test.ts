import { describe, expect, it } from "vitest";
import { checkoutRequestSchema, MAX_CART_LINES } from "@/lib/validations/order";

const validRequest = {
  customer: {
    firstName: "  John ",
    lastName: "Doe",
    email: " JOHN@EXAMPLE.COM ",
    phone: "+62 812 3456 789",
    address: "Jl. Sudirman No. 1",
    city: "Jakarta",
    postalCode: "12345",
  },
  items: [{ productId: "dc3a6644-39cf-44ae-88a1-8834caad486a", quantity: 1 }],
  idempotencyKey: "012ba86f-6bb5-4e0f-8563-3f4021c2ac22",
};

describe("checkout request validation", () => {
  it("normalizes bounded customer fields", () => {
    const result = checkoutRequestSchema.parse(validRequest);
    expect(result.customer.firstName).toBe("John");
    expect(result.customer.email).toBe("john@example.com");
  });

  it.each([0, -1, 0.5, 21, Number.NaN])("rejects unsafe quantity %s", (quantity) => {
    expect(checkoutRequestSchema.safeParse({
      ...validRequest,
      items: [{ ...validRequest.items[0], quantity }],
    }).success).toBe(false);
  });

  it("rejects duplicate product IDs", () => {
    expect(checkoutRequestSchema.safeParse({
      ...validRequest,
      items: [validRequest.items[0], validRequest.items[0]],
    }).success).toBe(false);
  });

  it("rejects oversized carts", () => {
    const items = Array.from({ length: MAX_CART_LINES + 1 }, (_, index) => ({
      productId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
      quantity: 1,
    }));
    expect(checkoutRequestSchema.safeParse({ ...validRequest, items }).success).toBe(false);
  });
});
