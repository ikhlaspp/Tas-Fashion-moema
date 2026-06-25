import * as orderRepo from "./database/order.repository";
import type { CheckoutOrderInput } from "@/lib/validations/order";
import { STORE_CONFIG } from "@/lib/store-config";

export async function placeOrder(input: CheckoutOrderInput) {
  const result = await orderRepo.placeOrder(input);
  return {
    ...result,
    whatsappUrl: generateWhatsAppLink(result.order, result.items),
  };
}

export async function updateOrderStatus(id: string, data: {
  paymentStatus: "pending" | "paid" | "failed";
  shippingStatus: "idle" | "processing" | "shipped" | "delivered";
  trackingNumber: string | null;
}) {
  return orderRepo.updateOrderStatus(id, data);
}

interface OrderSummary {
  id: string;
  customerName: string;
  total: number;
}

function generateWhatsAppLink(
  order: OrderSummary,
  items: orderRepo.AuthoritativeOrderItem[],
) {
  let message = `${STORE_CONFIG.whatsappWelcomeText}\n`;
  message += `Order ID: #${order.id.slice(0, 8)}\n`;
  message += `Nama: ${order.customerName}\n\n`;
  message += "Item Details:\n";

  items.forEach((item, index) => {
    const lineTotal = item.price * item.quantity;
    message += `${index + 1}. ${item.name} (${item.color}) x${item.quantity} - Rp ${lineTotal.toLocaleString("id-ID")}\n`;
  });

  message += `\nTotal: Rp ${order.total.toLocaleString("id-ID")}\n`;
  message += "Mohon informasi pembayaran. Terima kasih.";

  return `https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${encodeURIComponent(message)}`;
}
