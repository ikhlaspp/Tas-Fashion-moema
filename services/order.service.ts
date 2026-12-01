import * as orderRepo from "./database/order.repository";
import type { CheckoutOrderInput } from "@/lib/validations/order";

export async function placeOrder(input: CheckoutOrderInput) {
  return orderRepo.placeOrder(input);
}

export async function updateOrderStatus(id: string, data: {
  paymentStatus: "pending" | "paid" | "failed";
  shippingStatus: "idle" | "processing" | "shipped" | "delivered";
  trackingNumber: string | null;
}) {
  return orderRepo.updateOrderStatus(id, data);
}
