import { supabaseAdmin } from "@/lib/supabase-admin";
import type { CheckoutOrderInput } from "@/lib/validations/order";
import type { Order } from "@/lib/types";
import { AppError } from "@/lib/errors";

export type AuthoritativeOrderItem = {
  productId: string;
  name: string;
  color: string;
  image: string;
  quantity: number;
  price: number;
};

export type PlaceOrderResult = {
  order: Order;
  items: AuthoritativeOrderItem[];
};

function mapOrderError(error: { message?: string; code?: string }): AppError {
  const message = error.message ?? "";
  if (message.includes("insufficient_stock")) {
    return new AppError("One or more products are out of stock.", 409, "OUT_OF_STOCK");
  }
  if (message.includes("product_not_found") || message.includes("invalid_product")) {
    return new AppError("One or more products are unavailable.", 400, "PRODUCT_NOT_FOUND");
  }
  if (message.includes("invalid_quantity") || message.includes("invalid_items")) {
    return new AppError("Invalid cart quantity.", 400, "INVALID_CART");
  }
  if (message.includes("invalid_order_transition")) {
    return new AppError("That order status transition is not allowed.", 409, "INVALID_ORDER_TRANSITION");
  }

  console.error("Order repository error:", { code: error.code });
  return new AppError("Unable to process the order safely.", 500, "DATABASE_ERROR");
}

function secureRpcMissing(error: { code?: string }): boolean {
  return error.code === "PGRST202";
}

export async function placeOrder(input: CheckoutOrderInput): Promise<PlaceOrderResult> {
  const { customer, items, idempotencyKey } = input;
  const { data, error } = await supabaseAdmin.rpc("place_order_secure", {
    p_customer_name: `${customer.firstName} ${customer.lastName}`,
    p_customer_email: customer.email,
    p_customer_phone: customer.phone,
    p_address: `${customer.address}, ${customer.city}, ${customer.postalCode}`,
    p_idempotency_key: idempotencyKey,
    p_items: items,
  });

  if (error) {
    if (secureRpcMissing(error)) {
      throw new AppError(
        "Checkout is temporarily unavailable until the secure database migration is deployed.",
        503,
        "ORDER_MIGRATION_REQUIRED",
      );
    }
    throw mapOrderError(error);
  }
  if (!data || typeof data !== "object") {
    throw new AppError("Order response was invalid.", 500, "INVALID_DATABASE_RESPONSE");
  }

  return data as unknown as PlaceOrderResult;
}

export async function updateOrderStatus(id: string, data: {
  paymentStatus: "pending" | "paid" | "failed";
  shippingStatus: "idle" | "processing" | "shipped" | "delivered";
  trackingNumber: string | null;
}): Promise<Order> {
  const { data: order, error } = await supabaseAdmin.rpc("update_order_status_secure", {
    p_order_id: id,
    p_payment_status: data.paymentStatus,
    p_shipping_status: data.shippingStatus,
    p_tracking_number: data.trackingNumber,
  });

  if (error) {
    if (secureRpcMissing(error)) {
      throw new AppError(
        "Order status updates are temporarily unavailable until the secure database migration is deployed.",
        503,
        "ORDER_MIGRATION_REQUIRED",
      );
    }
    throw mapOrderError(error);
  }
  if (!order || typeof order !== "object") {
    throw new AppError("Order response was invalid.", 500, "INVALID_DATABASE_RESPONSE");
  }

  return order as unknown as Order;
}
