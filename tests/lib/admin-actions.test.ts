import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "next-auth";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/auth", () => ({
  auth: vi.fn(),
}));

vi.mock("@/services/product.service", () => ({
  createProduct: vi.fn(),
  createProductVariants: vi.fn(),
}));

vi.mock("@/services/order.service", () => ({
  updateOrderStatus: vi.fn(),
}));

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import * as productService from "@/services/product.service";
import * as orderService from "@/services/order.service";
import {
  createProduct,
  createProductVariantsAction,
  updateOrderStatus,
} from "@/lib/admin-actions";

const mockAuth = vi.mocked(auth as unknown as () => Promise<Session | null>);
const adminSession: Session = {
  user: { id: "8d1033a1-303e-4169-8ef9-a98ca906b244" },
  expires: "2099-01-01T00:00:00.000Z",
};

describe("admin actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects admin product creation when session is missing", async () => {
    mockAuth.mockResolvedValue(null);

    const formData = new FormData();
    formData.append("name", "Joanna Gray");
    formData.append("baseName", "Joanna");
    formData.append("sku", "Y1886");
    formData.append("color", "Gray");
    formData.append("dimensions", "45x45cm");
    formData.append("category", "Totes");
    formData.append("description", "Luxury tote");
    formData.append("price", "1500000");
    formData.append("stock", "10");

    const result = await createProduct(formData);

    expect(result).toEqual({
      success: false,
      error: "Your session has expired. Please sign in again.",
    });
    expect(productService.createProduct).not.toHaveBeenCalled();
  });

  it("returns validation error for invalid order status payload", async () => {
    mockAuth.mockResolvedValue(adminSession);

    const formData = new FormData();
    formData.append("orderId", "1d586643-1f47-4dc6-93d9-f911f6a6c55a");
    formData.append("paymentStatus", "paid");
    formData.append("shippingStatus", "unknown-status");

    const result = await updateOrderStatus(undefined, formData);

    expect(result.success).toBe(false);
    expect(result.error).toBeTruthy();
    expect(orderService.updateOrderStatus).not.toHaveBeenCalled();
  });

  it("returns validation error for product creation without images", async () => {
    mockAuth.mockResolvedValue(adminSession);

    const formData = new FormData();
    formData.append("name", "Joanna Gray");
    formData.append("baseName", "Joanna");
    formData.append("sku", "Y1886");
    formData.append("color", "Gray");
    formData.append("dimensions", "45x45cm");
    formData.append("category", "Totes");
    formData.append("description", "Luxury tote");
    formData.append("price", "1500000");
    formData.append("stock", "10");

    const result = await createProduct(formData);

    expect(result).toEqual({
      success: false,
      error: "At least one product image is required",
    });
    expect(productService.createProduct).not.toHaveBeenCalled();
  });

  it("rejects malformed variant metadata before reading nested fields", async () => {
    mockAuth.mockResolvedValue(adminSession);
    const formData = new FormData();
    formData.append("baseName", "Joanna");
    formData.append("sku", "Y1886");
    formData.append("dimensions", "45x45cm");
    formData.append("category", "Totes");
    formData.append("description", "Luxury tote");
    formData.append("variantsMeta", JSON.stringify([null]));

    const result = await createProductVariantsAction(formData);

    expect(result).toEqual({ success: false, error: "Invalid variant data." });
    expect(productService.createProductVariants).not.toHaveBeenCalled();
  });

  it("updates order status and revalidates affected routes", async () => {
    mockAuth.mockResolvedValue(adminSession);

    const formData = new FormData();
    const orderId = "697b446e-7d1a-44ba-b68f-dcf30eb0373a";
    formData.append("orderId", orderId);
    formData.append("paymentStatus", "paid");
    formData.append("shippingStatus", "shipped");
    formData.append("trackingNumber", "RESI-001");

    const result = await updateOrderStatus(undefined, formData);

    expect(result).toEqual({ success: true });
    expect(orderService.updateOrderStatus).toHaveBeenCalledWith(orderId, {
      paymentStatus: "paid",
      shippingStatus: "shipped",
      trackingNumber: "RESI-001",
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/admin/dashboard/orders/${orderId}`);
    expect(revalidatePath).toHaveBeenCalledWith("/admin/dashboard/orders");
  });
});
