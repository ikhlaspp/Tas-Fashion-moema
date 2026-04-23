-- =====================================================
-- Atomic stock decrement for order placement
-- Run this ENTIRE file in Supabase SQL Editor (Cmd+A → Run).
-- =====================================================
--
-- Accepts a JSONB array of { id: uuid, quantity: int } and
-- decrements each product's stock inside a single transaction.
-- Uses conditional UPDATE + GET DIAGNOSTICS so insufficient
-- stock simply "doesn't match" and we raise — the transaction
-- then rolls back any prior decrements.
--
-- Returns nothing on success.
-- Raises on insufficient_stock / product_not_found / invalid_quantity.

CREATE OR REPLACE FUNCTION decrement_product_stocks(items jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_qty int;
  v_row_count int;
BEGIN
  -- Lock rows in a deterministic order (sorted by id) to reduce deadlock
  -- risk across concurrent orders that share products.
  FOR v_id, v_qty IN
    SELECT (e.value->>'id')::uuid, (e.value->>'quantity')::int
    FROM jsonb_array_elements(items) AS e
    ORDER BY (e.value->>'id')::uuid
  LOOP
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'invalid_quantity: %', v_id;
    END IF;

    -- Conditional decrement: only succeeds if stock is sufficient.
    UPDATE "Product"
    SET stock = stock - v_qty
    WHERE id = v_id
      AND stock >= v_qty;

    GET DIAGNOSTICS v_row_count = ROW_COUNT;

    IF v_row_count = 0 THEN
      -- Either the product doesn't exist, or stock was insufficient.
      IF EXISTS (SELECT 1 FROM "Product" WHERE id = v_id) THEN
        RAISE EXCEPTION 'insufficient_stock: %', v_id;
      ELSE
        RAISE EXCEPTION 'product_not_found: %', v_id;
      END IF;
    END IF;
  END LOOP;
END;
$$;

-- Only the service role should call this (writes, bypasses RLS).
REVOKE ALL ON FUNCTION decrement_product_stocks(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION decrement_product_stocks(jsonb) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION decrement_product_stocks(jsonb) TO service_role;
