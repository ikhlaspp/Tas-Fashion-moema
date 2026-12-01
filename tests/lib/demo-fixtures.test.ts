import { describe, it, expect } from "vitest";
import { demoAdmin, demoFixtures } from "../../scripts/demo-fixtures.mjs";

describe("demo fixture integrity", () => {
  const fixtures = demoFixtures("https://example.supabase.co");
  it("keeps deterministic IDs, unique products and complete foreign keys", () => {
    const ids = [...Object.values(fixtures).flat().map(row => row.id), demoAdmin.id];
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(fixtures.Product.map(row => row.slug)).size).toBe(8);
    expect(demoFixtures("https://example.supabase.co")).toEqual(fixtures);
    for (const item of fixtures.OrderItem) {
      expect(fixtures.Order.some(order => order.id === item.orderId)).toBe(true);
      expect(fixtures.Product.some(product => product.id === item.productId)).toBe(true);
    }
  });
  it("keeps amounts, stock and paid/shipping states consistent", () => {
    for (const order of fixtures.Order) {
      const subtotal = fixtures.OrderItem.filter(item => item.orderId === order.id).reduce((sum, item) => sum + item.price * item.quantity, 0);
      expect(order.subtotal).toBe(subtotal);
      expect(order.total).toBe(subtotal + order.shippingFee);
      expect(order.stockApplied).toBe(order.paymentStatus === "paid");
      if (order.shippingStatus !== "idle") expect(order.paymentStatus).toBe("paid");
    }
    for (const product of fixtures.Product) {
      const applied = fixtures.OrderItem.filter(item => item.productId === product.id && fixtures.Order.some(order => order.id === item.orderId && order.stockApplied)).reduce((sum, item) => sum + item.quantity, 0);
      expect(product.stock + applied).toBe(20);
      expect(product.images[0]).toContain("/product-images/demo/");
    }
  });
});
