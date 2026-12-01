-- Run after 006_secure_order_pipeline.sql. No existing orders are deleted.
CREATE TABLE IF NOT EXISTS public."MidtransPayment" (
  "orderId" TEXT PRIMARY KEY,
  amount BIGINT NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed')),
  "gatewayStatus" TEXT NOT NULL DEFAULT 'pending',
  "redirectUrl" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public."MidtransPayment" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."MidtransPayment" FROM PUBLIC, anon, authenticated;
GRANT ALL ON public."MidtransPayment" TO service_role;

CREATE OR REPLACE FUNCTION public.apply_midtrans_status(p_order_id TEXT, p_status TEXT, p_gateway_status TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_payment "MidtransPayment"%ROWTYPE; v_order "Order"%ROWTYPE;
BEGIN
  IF p_status NOT IN ('pending','paid','failed') THEN RAISE EXCEPTION 'invalid_payment_status'; END IF;
  SELECT * INTO v_payment FROM "MidtransPayment" WHERE "orderId" = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'payment_not_found'; END IF;
  SELECT * INTO v_order FROM "Order" WHERE id::text = p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.total <> v_payment.amount THEN RAISE EXCEPTION 'payment_amount_mismatch'; END IF;
  -- Duplicate or delayed notifications cannot regress a settled/terminal payment.
  IF v_payment.status = 'paid' OR (v_payment.status = 'failed' AND p_status = 'pending') THEN RETURN; END IF;
  PERFORM update_order_status_secure(p_order_id, p_status, v_order."shippingStatus", v_order."trackingNumber");
  UPDATE "MidtransPayment" SET status=p_status, "gatewayStatus"=p_gateway_status WHERE "orderId"=p_order_id;
END; $$;
REVOKE ALL ON FUNCTION public.apply_midtrans_status(TEXT,TEXT,TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_midtrans_status(TEXT,TEXT,TEXT) TO service_role;

-- Admin shipping updates read payment status under the same row lock, so a
-- stale admin form cannot overwrite a concurrent Midtrans confirmation.
CREATE OR REPLACE FUNCTION public.update_order_shipping_secure(p_order_id TEXT, p_shipping_status TEXT, p_tracking_number TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_order "Order"%ROWTYPE;
BEGIN
  SELECT * INTO v_order FROM "Order" WHERE id::text=p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'order_not_found'; END IF;
  RETURN update_order_status_secure(p_order_id, v_order."paymentStatus", p_shipping_status, p_tracking_number);
END; $$;
REVOKE ALL ON FUNCTION public.update_order_shipping_secure(TEXT,TEXT,TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_order_shipping_secure(TEXT,TEXT,TEXT) TO service_role;
