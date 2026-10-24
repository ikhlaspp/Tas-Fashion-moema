-- Test-only baseline for tables that predate the repository's migrations.
-- Applied only by prepare-qa.ts after checking BOTH exact loopback endpoints.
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

-- Model original cloud grants before application migrations tighten access.
GRANT ALL ON "Product", "AdminUser", "Order", "OrderItem", "Showcase"
  TO anon, authenticated, service_role;
