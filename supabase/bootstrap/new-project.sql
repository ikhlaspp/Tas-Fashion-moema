-- MOEMA: initialize a NEW, EMPTY Supabase project.
-- Run this ENTIRE file in SQL Editor as postgres, once.
-- Baseline schema reviewed against repositories; followed by migrations 001-006.
-- After this transaction succeeds, apply supabase/migrations/007_midtrans_sandbox.sql.
-- This is an initialization snapshot, not an incremental migration.
-- No admin credentials, sample orders, products, or storage objects are inserted.
BEGIN;
SET LOCAL search_path = public;

-- Refuse to alter an already initialized or partially initialized MOEMA schema.
DO $$
DECLARE
  table_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['Product', 'AdminUser', 'Order', 'OrderItem', 'Showcase', 'Color', 'rate_limit_buckets']
  LOOP
    IF to_regclass(format('public.%I', table_name)) IS NOT NULL THEN
      RAISE EXCEPTION 'MOEMA table % already exists. Stop: this file is only for a new database.', table_name;
    END IF;
  END LOOP;
END;
$$;


-- INITIAL TABLES

CREATE TABLE "Product" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL, description TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL, stock INTEGER NOT NULL DEFAULT 0,
  images TEXT[] NOT NULL DEFAULT '{}', category TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE "AdminUser" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), email TEXT UNIQUE NOT NULL,
  name TEXT, "passwordHash" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE "Order" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "customerName" TEXT NOT NULL, "customerEmail" TEXT NOT NULL,
  "customerPhone" TEXT NOT NULL, address TEXT NOT NULL,
  subtotal INTEGER NOT NULL, "shippingFee" INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL, "paymentStatus" TEXT NOT NULL DEFAULT 'pending',
  "shippingStatus" TEXT NOT NULL DEFAULT 'idle', "trackingNumber" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE "OrderItem" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "orderId" UUID NOT NULL REFERENCES "Order"(id) ON DELETE CASCADE,
  "productId" UUID NOT NULL REFERENCES "Product"(id),
  quantity INTEGER NOT NULL, price INTEGER NOT NULL
);
CREATE TABLE "Showcase" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), title TEXT NOT NULL,
  subtitle TEXT, image_url TEXT NOT NULL, link_url TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0, is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE "Showcase" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public active showcases" ON "Showcase" FOR SELECT
  TO anon, authenticated USING (is_active = true);
CREATE POLICY "Service manages showcases" ON "Showcase" FOR ALL
  TO service_role USING (true) WITH CHECK (true);



-- INCLUDED MIGRATION: 001_add_product_fields.sql

-- =====================================================
-- MOEMA Product Table Migration
-- Run this in Supabase SQL Editor
-- =====================================================

-- 1. Add new columns to existing Product table
ALTER TABLE "Product"
ADD COLUMN IF NOT EXISTS "baseName" TEXT,
ADD COLUMN IF NOT EXISTS "sku" TEXT,
ADD COLUMN IF NOT EXISTS "color" TEXT,
ADD COLUMN IF NOT EXISTS "dimensions" TEXT;

-- 2. Add index for common queries (performance)
CREATE INDEX IF NOT EXISTS idx_product_base_name ON "Product" ("baseName");
CREATE INDEX IF NOT EXISTS idx_product_sku ON "Product" ("sku");
CREATE INDEX IF NOT EXISTS idx_product_color ON "Product" ("color");

-- 3. Enable RLS
ALTER TABLE "Product" ENABLE ROW LEVEL SECURITY;

-- 4. Drop existing policies (if any) then recreate
DROP POLICY IF EXISTS "Public can read products" ON "Product";
DROP POLICY IF EXISTS "Admin can manage products" ON "Product";

-- 5. Create RLS Policies
-- Public can read all products
CREATE POLICY "Public can read products"
  ON "Product"
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- Only service_role (admin) can insert/update/delete
CREATE POLICY "Admin can manage products"
  ON "Product"
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);


-- INCLUDED MIGRATION: 002_add_archived_column.sql

-- =====================================================
-- Add is_archived column to Product table
-- Run this in Supabase SQL Editor
-- =====================================================

-- 1. Add is_archived column (default false = active product)
ALTER TABLE "Product"
ADD COLUMN IF NOT EXISTS "is_archived" BOOLEAN NOT NULL DEFAULT false;

-- 2. Add index for filtering archived products (performance)
CREATE INDEX IF NOT EXISTS idx_product_is_archived ON "Product" ("is_archived");

-- 3. Update RLS policies to exclude archived products from public view
-- Drop old public policy first
DROP POLICY IF EXISTS "Public can read products" ON "Product";

-- Recreate: Public can only read NON-archived products
CREATE POLICY "Public can read products"
  ON "Product"
  FOR SELECT
  TO anon, authenticated
  USING ("is_archived" = false);

-- Admin policy stays the same (can see everything via service_role)


-- INCLUDED MIGRATION: 003_create_color_table.sql

-- =====================================================
-- MOEMA Color Table Migration
-- Run this in Supabase SQL Editor
-- =====================================================

CREATE TABLE IF NOT EXISTS "Color" (
  id        UUID          DEFAULT gen_random_uuid() PRIMARY KEY,
  name      TEXT          UNIQUE NOT NULL,
  hex       TEXT          NOT NULL,
  "createdAt" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_color_name ON "Color" (name);

ALTER TABLE "Color" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read colors"  ON "Color";
DROP POLICY IF EXISTS "Admin can manage colors" ON "Color";

-- Anyone can read colors (needed by storefront)
CREATE POLICY "Public can read colors"
  ON "Color" FOR SELECT
  TO anon, authenticated
  USING (true);

-- Only service_role (admin) can write
CREATE POLICY "Admin can manage colors"
  ON "Color" FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);


-- INCLUDED MIGRATION: 004_decrement_stock_rpc.sql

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


-- INCLUDED MIGRATION: 005_fix_decrement_stock_rpc_id_cast.sql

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


-- INCLUDED MIGRATION: 006_secure_order_pipeline.sql

-- Secure, authoritative order placement and stock transitions.
-- Deploy this migration before the application code that calls these RPCs.

ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT,
  ADD COLUMN IF NOT EXISTS "stockApplied" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "OrderItem"
  ADD COLUMN IF NOT EXISTS "productName" TEXT,
  ADD COLUMN IF NOT EXISTS "productColor" TEXT,
  ADD COLUMN IF NOT EXISTS "productImage" TEXT;

-- Orders created by the previous implementation already decremented stock at
-- pending-order time. Mark them so a later paid transition does not double-charge stock.
UPDATE "Order"
SET "stockApplied" = true
WHERE "idempotencyKey" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_order_idempotency_key
  ON "Order" ("idempotencyKey")
  WHERE "idempotencyKey" IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_price_positive') THEN
    ALTER TABLE "Product" ADD CONSTRAINT product_price_positive CHECK (price > 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_stock_nonnegative') THEN
    ALTER TABLE "Product" ADD CONSTRAINT product_stock_nonnegative CHECK (stock >= 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_amounts_valid') THEN
    ALTER TABLE "Order" ADD CONSTRAINT order_amounts_valid
      CHECK (subtotal >= 0 AND "shippingFee" >= 0 AND total = subtotal + "shippingFee") NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_payment_status_valid') THEN
    ALTER TABLE "Order" ADD CONSTRAINT order_payment_status_valid
      CHECK ("paymentStatus" IN ('pending', 'paid', 'failed')) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_shipping_status_valid') THEN
    ALTER TABLE "Order" ADD CONSTRAINT order_shipping_status_valid
      CHECK ("shippingStatus" IN ('idle', 'processing', 'shipped', 'delivered')) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_item_quantity_valid') THEN
    ALTER TABLE "OrderItem" ADD CONSTRAINT order_item_quantity_valid
      CHECK (quantity BETWEEN 1 AND 20) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_item_price_positive') THEN
    ALTER TABLE "OrderItem" ADD CONSTRAINT order_item_price_positive CHECK (price > 0) NOT VALID;
  END IF;
END
$$;

-- Sensitive tables are service-role only. RLS remains an additional fail-safe.
ALTER TABLE "AdminUser" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Order" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrderItem" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "AdminUser", "Order", "OrderItem" FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  key_hash TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_buckets_reset_at
  ON rate_limit_buckets (reset_at);

ALTER TABLE rate_limit_buckets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE rate_limit_buckets FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE rate_limit_buckets TO service_role;

CREATE OR REPLACE FUNCTION consume_rate_limit(
  p_key_hash TEXT,
  p_limit INTEGER,
  p_window_seconds INTEGER
)
RETURNS TABLE (allowed BOOLEAN, retry_after_seconds INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
  v_reset_at TIMESTAMPTZ;
BEGIN
  IF p_key_hash !~ '^[0-9a-f]{64}$'
    OR p_limit < 1 OR p_limit > 1000
    OR p_window_seconds < 1 OR p_window_seconds > 86400 THEN
    RAISE EXCEPTION 'invalid_rate_limit_input';
  END IF;

  INSERT INTO rate_limit_buckets AS bucket (key_hash, count, reset_at)
  VALUES (p_key_hash, 1, now() + make_interval(secs => p_window_seconds))
  ON CONFLICT (key_hash) DO UPDATE
  SET count = CASE
        WHEN bucket.reset_at <= now() THEN 1
        ELSE LEAST(bucket.count + 1, p_limit + 1)
      END,
      reset_at = CASE
        WHEN bucket.reset_at <= now() THEN now() + make_interval(secs => p_window_seconds)
        ELSE bucket.reset_at
      END
  RETURNING count, reset_at INTO v_count, v_reset_at;

  RETURN QUERY SELECT
    v_count <= p_limit,
    GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_reset_at - now())))::INTEGER);
END;
$$;

CREATE OR REPLACE FUNCTION order_checkout_payload(p_order_id TEXT)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'order', to_jsonb(o),
    'items', COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'productId', oi."productId",
          'name', COALESCE(oi."productName", p.name, 'Product'),
          'color', COALESCE(oi."productColor", p.color, '-'),
          'image', COALESCE(oi."productImage", p.images[1], ''),
          'quantity', oi.quantity,
          'price', oi.price
        ) ORDER BY oi.id
      ) FILTER (WHERE oi.id IS NOT NULL),
      '[]'::jsonb
    )
  )
  FROM "Order" o
  LEFT JOIN "OrderItem" oi ON oi."orderId" = o.id
  LEFT JOIN "Product" p ON p.id::text = oi."productId"::text
  WHERE o.id::text = p_order_id
  GROUP BY o.id;
$$;

CREATE OR REPLACE FUNCTION place_order_secure(
  p_customer_name TEXT,
  p_customer_email TEXT,
  p_customer_phone TEXT,
  p_address TEXT,
  p_idempotency_key TEXT,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order "Order"%ROWTYPE;
  v_existing_id TEXT;
  v_item_count INTEGER;
  v_matched_count INTEGER;
  v_subtotal BIGINT;
BEGIN
  IF char_length(btrim(p_customer_name)) NOT BETWEEN 3 AND 161
    OR char_length(btrim(p_customer_email)) NOT BETWEEN 3 AND 254
    OR char_length(btrim(p_customer_phone)) NOT BETWEEN 10 AND 24
    OR char_length(btrim(p_address)) NOT BETWEEN 5 AND 520 THEN
    RAISE EXCEPTION 'invalid_customer';
  END IF;

  IF p_idempotency_key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
    RAISE EXCEPTION 'invalid_idempotency_key';
  END IF;

  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'invalid_items';
  END IF;

  v_item_count := jsonb_array_length(p_items);
  IF v_item_count NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'invalid_items';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_items) AS item
    WHERE jsonb_typeof(item->'productId') IS DISTINCT FROM 'string'
       OR (item->>'productId') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
       OR jsonb_typeof(item->'quantity') IS DISTINCT FROM 'number'
       OR (item->>'quantity')::numeric <> trunc((item->>'quantity')::numeric)
       OR (item->>'quantity')::numeric NOT BETWEEN 1 AND 20
  ) THEN
    RAISE EXCEPTION 'invalid_quantity';
  END IF;

  IF (
    SELECT count(*) <> count(DISTINCT item->>'productId')
    FROM jsonb_array_elements(p_items) AS item
  ) THEN
    RAISE EXCEPTION 'duplicate_product';
  END IF;

  -- Serialize concurrent retries carrying the same idempotency token.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_idempotency_key, 0));
  SELECT id::text INTO v_existing_id
  FROM "Order"
  WHERE "idempotencyKey" = p_idempotency_key;

  IF v_existing_id IS NOT NULL THEN
    RETURN order_checkout_payload(v_existing_id);
  END IF;

  -- Lock authoritative product rows so prices/availability cannot change mid-order.
  PERFORM product.id
  FROM "Product" AS product
  JOIN (
    SELECT item->>'productId' AS product_id
    FROM jsonb_array_elements(p_items) AS item
  ) AS requested ON requested.product_id = product.id::text
  ORDER BY product.id::text
  FOR SHARE OF product;

  SELECT count(*) INTO v_matched_count
  FROM "Product" AS product
  JOIN (
    SELECT item->>'productId' AS product_id
    FROM jsonb_array_elements(p_items) AS item
  ) AS requested ON requested.product_id = product.id::text
  WHERE product.is_archived = false;

  IF v_matched_count <> v_item_count THEN
    RAISE EXCEPTION 'product_not_found';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "Product" AS product
    JOIN (
      SELECT item->>'productId' AS product_id, (item->>'quantity')::integer AS quantity
      FROM jsonb_array_elements(p_items) AS item
    ) AS requested ON requested.product_id = product.id::text
    WHERE product.stock < requested.quantity
  ) THEN
    RAISE EXCEPTION 'insufficient_stock';
  END IF;

  SELECT sum(product.price::bigint * requested.quantity)::bigint INTO v_subtotal
  FROM "Product" AS product
  JOIN (
    SELECT item->>'productId' AS product_id, (item->>'quantity')::integer AS quantity
    FROM jsonb_array_elements(p_items) AS item
  ) AS requested ON requested.product_id = product.id::text;

  IF v_subtotal IS NULL OR v_subtotal <= 0 OR v_subtotal > 2147483647 THEN
    RAISE EXCEPTION 'invalid_order_total';
  END IF;

  INSERT INTO "Order" (
    "customerName", "customerEmail", "customerPhone", address,
    subtotal, "shippingFee", total, "paymentStatus", "shippingStatus",
    "trackingNumber", "idempotencyKey", "stockApplied"
  ) VALUES (
    btrim(p_customer_name), lower(btrim(p_customer_email)), btrim(p_customer_phone), btrim(p_address),
    v_subtotal::integer, 0, v_subtotal::integer, 'pending', 'idle',
    NULL, p_idempotency_key, false
  )
  RETURNING * INTO v_order;

  INSERT INTO "OrderItem" (
    "orderId", "productId", quantity, price,
    "productName", "productColor", "productImage"
  )
  SELECT
    v_order.id,
    product.id,
    requested.quantity,
    product.price,
    product.name,
    product.color,
    COALESCE(product.images[1], '')
  FROM "Product" AS product
  JOIN (
    SELECT item->>'productId' AS product_id, (item->>'quantity')::integer AS quantity
    FROM jsonb_array_elements(p_items) AS item
  ) AS requested ON requested.product_id = product.id::text;

  RETURN order_checkout_payload(v_order.id::text);
END;
$$;

CREATE OR REPLACE FUNCTION update_order_status_secure(
  p_order_id TEXT,
  p_payment_status TEXT,
  p_shipping_status TEXT,
  p_tracking_number TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order "Order"%ROWTYPE;
  v_updated "Order"%ROWTYPE;
BEGIN
  IF p_order_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    OR p_payment_status NOT IN ('pending', 'paid', 'failed')
    OR p_shipping_status NOT IN ('idle', 'processing', 'shipped', 'delivered')
    OR char_length(COALESCE(p_tracking_number, '')) > 100 THEN
    RAISE EXCEPTION 'invalid_order_status';
  END IF;

  SELECT * INTO v_order
  FROM "Order"
  WHERE id::text = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'order_not_found'; END IF;

  IF p_shipping_status <> 'idle' AND p_payment_status <> 'paid' THEN
    RAISE EXCEPTION 'invalid_order_transition';
  END IF;

  IF v_order."paymentStatus" = 'paid' AND p_payment_status = 'pending' THEN
    RAISE EXCEPTION 'invalid_order_transition';
  END IF;

  IF p_payment_status = 'paid' AND v_order."stockApplied" = false THEN
    PERFORM product.id
    FROM "Product" AS product
    JOIN (
      SELECT "productId"::text AS product_id, sum(quantity)::integer AS quantity
      FROM "OrderItem"
      WHERE "orderId"::text = p_order_id
      GROUP BY "productId"::text
    ) AS ordered ON ordered.product_id = product.id::text
    ORDER BY product.id::text
    FOR UPDATE OF product;

    IF EXISTS (
      SELECT 1
      FROM (
        SELECT "productId"::text AS product_id, sum(quantity)::integer AS quantity
        FROM "OrderItem"
        WHERE "orderId"::text = p_order_id
        GROUP BY "productId"::text
      ) AS ordered
      LEFT JOIN "Product" AS product ON product.id::text = ordered.product_id
      WHERE product.id IS NULL
        OR product.is_archived
        OR product.stock < ordered.quantity
    ) THEN
      RAISE EXCEPTION 'insufficient_stock';
    END IF;

    UPDATE "Product" AS product
    SET stock = product.stock - ordered.quantity
    FROM (
      SELECT "productId"::text AS product_id, sum(quantity)::integer AS quantity
      FROM "OrderItem"
      WHERE "orderId"::text = p_order_id
      GROUP BY "productId"::text
    ) AS ordered
    WHERE product.id::text = ordered.product_id;

    v_order."stockApplied" := true;
  ELSIF p_payment_status = 'failed' AND v_order."stockApplied" = true THEN
    IF v_order."shippingStatus" <> 'idle' THEN
      RAISE EXCEPTION 'invalid_order_transition';
    END IF;

    UPDATE "Product" AS product
    SET stock = product.stock + ordered.quantity
    FROM (
      SELECT "productId"::text AS product_id, sum(quantity)::integer AS quantity
      FROM "OrderItem"
      WHERE "orderId"::text = p_order_id
      GROUP BY "productId"::text
    ) AS ordered
    WHERE product.id::text = ordered.product_id;

    v_order."stockApplied" := false;
  END IF;

  UPDATE "Order"
  SET "paymentStatus" = p_payment_status,
      "shippingStatus" = p_shipping_status,
      "trackingNumber" = NULLIF(btrim(COALESCE(p_tracking_number, '')), ''),
      "stockApplied" = v_order."stockApplied"
  WHERE id::text = p_order_id
  RETURNING * INTO v_updated;

  RETURN to_jsonb(v_updated);
END;
$$;

REVOKE ALL ON FUNCTION consume_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION order_checkout_payload(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION place_order_secure(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION update_order_status_secure(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION consume_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION order_checkout_payload(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION place_order_secure(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION update_order_status_secure(TEXT, TEXT, TEXT, TEXT) TO service_role;


-- Explicit grants: do not rely on Supabase's project creation defaults.
REVOKE ALL ON TABLE "Product", "Color", "Showcase", "AdminUser", "Order", "OrderItem", rate_limit_buckets
  FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON TABLE "Product", "Color", "Showcase" TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "Product", "Color", "Showcase", "AdminUser", "Order", "OrderItem", rate_limit_buckets
  TO service_role;

-- All rows are new: validate the constraints introduced by migration 006.
ALTER TABLE "Product" VALIDATE CONSTRAINT product_price_positive;
ALTER TABLE "Product" VALIDATE CONSTRAINT product_stock_nonnegative;
ALTER TABLE "Order" VALIDATE CONSTRAINT order_amounts_valid;
ALTER TABLE "Order" VALIDATE CONSTRAINT order_payment_status_valid;
ALTER TABLE "Order" VALIDATE CONSTRAINT order_shipping_status_valid;
ALTER TABLE "OrderItem" VALIDATE CONSTRAINT order_item_quantity_valid;
ALTER TABLE "OrderItem" VALIDATE CONSTRAINT order_item_price_positive;

NOTIFY pgrst, 'reload schema';
COMMIT;

-- Expected result: seven tables, all with row security enabled.
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('Product', 'Color', 'Showcase', 'AdminUser', 'Order', 'OrderItem', 'rate_limit_buckets')
ORDER BY tablename;
