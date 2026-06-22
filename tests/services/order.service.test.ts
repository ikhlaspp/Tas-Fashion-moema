import { beforeEach, describe, expect, it, vi } from "vitest";
import * as orderService from "@/services/order.service";
import * as orderRepo from "@/services/database/order.repository";
import { AppError } from "@/lib/errors";
import type { CheckoutOrderInput } from "@/lib/validations/order";

vi.mock("@/services/database/order.repository");

describe("order service", () => {
  const input: CheckoutOrderInput = {
    customer: {
      firstName: "John",
      lastName: "Doe",
      email: "john@example.com",
      phone: "08123456789",
      address: "Jl. Sudirman No. 1",
      city: "Jakarta",
      postalCode: "12345",
    },
    items: [{ productId: "dc3a6644-39cf-44ae-88a1-8834caad486a", quantity: 2 }],
    idempotencyKey: "012ba86f-6bb5-4e0f-8563-3f4021c2ac22",
  };

  const authoritativeResult: orderRepo.PlaceOrderResult = {
    order: {
      id: "4d1e2be0-532c-49fd-8710-4d5d8d9ba26b",
      customerName: "John Doe",
      customerEmail: "john@example.com",
      customerPhone: "08123456789",
      address: "Jl. Sudirman No. 1, Jakarta, 12345",
      subtotal: 2_000_000,
      shippingFee: 0,
      total: 2_000_000,
      paymentStatus: "pending",
      shippingStatus: "idle",
      trackingNumber: null,
      createdAt: new Date().toISOString(),
    },
    items: [{
      productId: input.items[0].productId,
      name: "Luxury Tote",
      color: "Black",
      image: "/img.jpg",
      price: 1_000_000,
      quantity: 2,
    }],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("delegates the validated checkout request to the transactional repository", async () => {
    vi.mocked(orderRepo.placeOrder).mockResolvedValue(authoritativeResult);

    await orderService.placeOrder(input);

    expect(orderRepo.placeOrder).toHaveBeenCalledWith(input);
  });

  it("builds WhatsApp totals only from the authoritative database result", async () => {
    vi.mocked(orderRepo.placeOrder).mockResolvedValue(authoritativeResult);

    const result = await orderService.placeOrder(input);

    expect(result.whatsappUrl).toContain("https://wa.me/6285156482279");
    const message = new URL(result.whatsappUrl).searchParams.get("text");
    expect(message).toContain("Luxury Tote (Black) x2");
    expect(message).toContain("2.000.000");
  });

  it("propagates safe operational errors", async () => {
    vi.mocked(orderRepo.placeOrder).mockRejectedValue(
      new AppError("One or more products are out of stock.", 409, "OUT_OF_STOCK"),
    );

    await expect(orderService.placeOrder(input)).rejects.toMatchObject({ code: "OUT_OF_STOCK" });
  });
});
