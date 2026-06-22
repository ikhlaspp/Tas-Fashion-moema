-- =====================================================
-- Make stock reservation RPC work with Product.id stored as text or uuid.
-- =====================================================

CREATE OR REPLACE FUNCTION decrement_product_stocks(items jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id text;
  v_qty int;
  v_row_count int;
BEGIN
  FOR v_id, v_qty IN
    SELECT e.value->>'id', (e.value->>'quantity')::int
    FROM jsonb_array_elements(items) AS e
    ORDER BY e.value->>'id'
  LOOP
    IF v_id IS NULL OR btrim(v_id) = '' THEN
      RAISE EXCEPTION 'invalid_product_id';
    END IF;

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'invalid_quantity: %', v_id;
    END IF;

    UPDATE "Product"
    SET stock = stock - v_qty
    WHERE id::text = v_id
      AND stock >= v_qty;

    GET DIAGNOSTICS v_row_count = ROW_COUNT;

    IF v_row_count = 0 THEN
      IF EXISTS (SELECT 1 FROM "Product" WHERE id::text = v_id) THEN
        RAISE EXCEPTION 'insufficient_stock: %', v_id;
      ELSE
        RAISE EXCEPTION 'product_not_found: %', v_id;
      END IF;
    END IF;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION decrement_product_stocks(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION decrement_product_stocks(jsonb) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION decrement_product_stocks(jsonb) TO service_role;
