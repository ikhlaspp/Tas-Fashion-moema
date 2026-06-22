import { describe, expect, it } from "vitest";
import { parseStoredCart, serializeCart, type CartItem } from "@/lib/cart-types";

const item: CartItem = {
  id: "dc3a6644-39cf-44ae-88a1-8834caad486a",
  name: "Joanna Gray",
  price: 659_900,
  image: "/bag.jpg",
  color: "Gray",
  quantity: 1,
  slug: "joanna-gray",
};

describe("cart storage", () => {
  it("round-trips the versioned cart format", () => {
    expect(parseStoredCart(serializeCart([item]))).toEqual([item]);
  });

  it("migrates the legacy array format", () => {
    expect(parseStoredCart(JSON.stringify([item]))).toEqual([item]);
  });

  it.each([
    "not-json",
    JSON.stringify([{ ...item, quantity: 0 }]),
    JSON.stringify([{ ...item, quantity: 0.5 }]),
    JSON.stringify([{ ...item, price: -1 }]),
  ])("fails closed for tampered storage", (raw) => {
    expect(parseStoredCart(raw)).toEqual([]);
  });
});
