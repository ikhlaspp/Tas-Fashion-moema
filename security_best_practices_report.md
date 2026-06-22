# Security & Business-Logic Audit — MOEMA E-Commerce

Date: 22 June 2026
Scope: Next.js/React application code, Supabase access patterns and migrations, order/stock flow, authentication, production dependency advisories, and limited read-only production checks.

## Remediation update — 22 June 2026

All application-side remediations in this report have been implemented. Full
transactional enforcement requires deploying
`supabase/migrations/006_secure_order_pipeline.sql` before the new application
release. Until then, checkout and status updates fail closed rather than creating
partial orders or guessing whether stock was already applied.

| Finding | Status |
|---|---|
| SEC-001 client-controlled price | Fixed: client sends only product ID + bounded integer quantity; DB is authoritative |
| SEC-002 unpaid inventory exhaustion | Fixed: new pending orders do not decrement stock; paid transition is atomic |
| SEC-003 vulnerable dependencies | Fixed: Next 16.2.9/Supabase 2.108.2; 0 High and 0 Moderate advisories |
| SEC-004 Proxy-only admin auth | Fixed: admin server layout independently requires a valid session |
| SEC-005 non-atomic order workflow | Fixed by migration 006 secure RPC + idempotency |
| SEC-006 schema/constraints drift | Improved by committed migrations 005/006 and deployment SOP |
| SEC-007 instance-local rate limit | Fixed by shared PostgreSQL limiter; local fallback only before migration 006 |
| SEC-008 CSP/JSON-LD | Fixed with nonce CSP and script-safe JSON-LD serializer |
| SEC-009 JWT revocation | Fixed with password-hash-derived session version checks |
| SEC-010 loose limits | Fixed with bounded checkout/admin/upload schemas and Sharp limits |
| SEC-011 verification gaps | Fixed: typecheck script + adversarial tests; lint/typecheck/build green |

## Executive summary

The exact `quantity = 0` / fractional-quantity case in the supplied screenshot is partially protected: the UI clamps quantities to at least 1, and the repository contains a PostgreSQL RPC that casts quantity to an integer and rejects `<= 0`. A read-only production data check found no order/order-item/product rows with non-positive totals, prices, quantities, or stock, and no order item with quantity over 20.

However, the checkout is not yet secure enough to trust financially. The server accepts the complete cart from browser `localStorage`, including `price`, and saves totals calculated from those client-provided values. A customer can therefore submit a valid positive quantity while changing the price. In addition, an unpaid WhatsApp order immediately reduces real stock and has no expiry or idempotency key, so one anonymous request can reserve all available stock.

There are four urgent/high-risk workstreams:

1. Rebuild checkout so the browser sends only product IDs and quantities; the server/database must load authoritative products and prices.
2. Redesign stock reservation with a transaction, idempotency, quantity limits, and either payment-time decrement or expiring reservations.
3. Upgrade Next.js from resolved version `16.1.3` to at least `16.2.9`; the current dependency audit reports known High-severity issues, including Proxy/Middleware bypasses relevant to this admin area.
4. Enforce admin authentication inside server layouts/pages/data-access functions, not only in `proxy.ts`.

No Critical finding was confirmed. There are four High, five Medium, and two Low findings below.

## Confirmed safeguards

- Production RLS read check: `AdminUser`, `Order`, and `OrderItem` contain rows for the service role but expose no rows to the anon key. Public `Product` and `Color` reads work as intended.
- Production anomaly check: no non-positive order totals, order-item quantities/prices, negative product stock, non-positive product price, or order-item quantity over 20 was found.
- Stock decrement RPC rejects non-positive quantities in repository migrations (`supabase/migrations/004_decrement_stock_rpc.sql:28-35` and `005_fix_decrement_stock_rpc_id_cast.sql:16-27`). A live write-RPC probe was intentionally not performed.
- Product and color writes use the service role, while public RLS policies are read-only (`supabase/migrations/001_add_product_fields.sql:25-39`, `003_create_color_table.sql:20-31`).
- Admin mutation Server Actions call `requireAdminSession()` before writes (`lib/admin-actions.ts:70-72`, `143-147`, `380-387`, `608-612`).
- Runtime auth cookies observed on the public deployment were `HttpOnly`, `Secure`, and `SameSite=Lax`.
- Current tracked tree does not contain `.env` files; `.env*` is ignored.
- Unit/component suite passes: 79 tests across 12 files.

## High findings

### SEC-001 — Client-controlled price and product metadata are trusted

- **Rule ID:** NEXT-INPUT-001 / NEXT-ACTION-001
- **Severity:** High
- **Location:** `context/cart-context.tsx:35-52`; `app/(customer)/checkout/page.tsx:17-27`; `lib/actions.ts:40-72`; `services/order.service.ts:15-19, 39-48, 83-90`
- **Evidence:** The cart is restored directly with `JSON.parse(localStorage.getItem("cart"))`; checkout passes the entire `cartItems` array to a public Server Action. `placeOrder()` calculates `subtotal` using `item.price * item.quantity` and writes `item.price` to `OrderItem`. Only customer fields are checked by `checkoutSchema`; the cart has no runtime schema and no authoritative product reload.
- **Impact:** A customer can alter browser storage or the Server Action request and submit a positive quantity with a zero, negative, or arbitrarily low price. They can also change names/colors shown in the WhatsApp message. Because payment is manually confirmed through WhatsApp, exploitation still needs an operational mistake; with automated payment this would become Critical.
- **Fix:** Define a strict checkout DTO containing only `{ productId, quantity }`. Validate with Zod (`id`, integer quantity, minimum, business maximum, item-count maximum), aggregate duplicate IDs, load active products by ID on the server, and calculate names, prices, colors, subtotal, shipping, and total only from database rows. Represent IDR as bounded integers.
- **Mitigation:** Until fixed, staff must verify every order item and price against the product database before accepting payment.
- **False-positive notes:** TypeScript's `CartItem` type and the UI clamp are not runtime trust boundaries. The finding remains exploitable even though the stock RPC rejects quantity 0.

### SEC-002 — Anonymous pending orders can exhaust inventory; no expiry or idempotency

- **Rule ID:** Business logic / NEXT-DOS-001 / NEXT-ACTION-001
- **Severity:** High
- **Location:** `lib/actions.ts:40-49`; `services/order.service.ts:13-17, 23-37, 65-72`; `services/database/product.repository.ts:212-235`
- **Evidence:** Stock is decremented before an order with `paymentStatus: "pending"` is created. Checkout is intentionally anonymous. There is no per-line quantity maximum, reservation expiry, cancellation release, or idempotency key. Updating an order to `failed` does not restore stock.
- **Impact:** One request can reserve all stock for an item without payment. Replays, double submissions, or distributed requests can create duplicate orders and permanently make inventory unavailable, causing lost sales.
- **Fix:** Choose one explicit stock policy:
  - for WhatsApp/manual sales, decrement only when an admin accepts payment; or
  - create a soft reservation with `reserved_until`, release it automatically after a short TTL, and convert it to a sale when paid.
  Add a server-generated/idempotency key, per-line and cart limits, duplicate-ID aggregation, and a unique database constraint on the idempotency key.
- **Mitigation:** Add an admin queue for expiring/cancelling stale pending orders and restoring stock, plus alerts for unusual reservation volume.
- **False-positive notes:** The in-memory rate limiter slows casual repeated clicks but does not prevent a single all-stock order or distributed abuse.

### SEC-003 — Production dependencies contain known High-severity advisories

- **Rule ID:** NEXT-SUPPLY-001 / REACT-SUPPLY-001
- **Severity:** High
- **Location:** `package.json:27-38`, `pnpm-lock.yaml`
- **Evidence:** The installed lock resolves Next.js `16.1.3`. `pnpm audit --prod` on 22 June 2026 reported 10 High, 12 Moderate, and 4 Low advisories. Relevant Next.js findings include Server Component DoS and Proxy/Middleware bypasses; patched versions for the current set require at least `16.2.6`. The official npm registry reports `16.2.9` as latest. Transitive `ws@8.19.0` also has a High memory-exhaustion advisory, and `postcss@8.4.31` has a Moderate XSS advisory.
- **Impact:** The application may be vulnerable to framework-level authorization bypass and denial of service independently of application logic. Proxy bypass is especially relevant because admin data pages use `supabaseAdmin` behind Proxy-based route protection.
- **Fix:** Upgrade and pin Next.js and `eslint-config-next` to `16.2.9` or a newer tested patched release. Upgrade Supabase packages so `ws` resolves to a patched version, refresh the lockfile, rerun `pnpm audit --prod`, unit tests, build, and admin/browser regression tests, then redeploy.
- **Mitigation:** Keep Vercel protections enabled and add server-side authorization inside every admin data access path (SEC-004). These do not replace the upgrade.
- **False-positive notes:** Not every registry advisory is reachable in this configuration; for example, `images.unoptimized: true` reduces Image Optimizer exposure. Proxy and RSC advisories are still directly relevant enough to require patching.

### SEC-004 — Admin reads rely on Proxy as the main authorization boundary

- **Rule ID:** NEXT-AUTH-001 / NEXT-AUTH-002 / NEXT-SECRETS-002
- **Severity:** High
- **Location:** `proxy.ts:4-8`; `auth.config.ts:8-22`; `app/admin/dashboard/orders/page.tsx:16-20`; `app/admin/dashboard/orders/[id]/page.tsx:19-39`; `lib/supabase.ts:11-18`
- **Evidence:** Proxy redirects unauthenticated `/admin/dashboard` requests, but server pages query customer/order data directly with the service-role client and do not call `auth()` themselves. The service-role module is not guarded by `server-only`. Current Next.js advisories include Proxy bypasses.
- **Impact:** A Proxy coverage bug, framework bypass, future route outside the matcher, or accidental import can expose customer PII or privileged database access.
- **Fix:** Create a server-only DAL (`lib/server/*`) with `import "server-only"` and a `requireAdmin()` function. Call it in the admin layout and again in sensitive DAL methods/actions. Split public and service-role Supabase clients into separate modules; never export the admin client from a shared module.
- **Mitigation:** Add integration tests that request every admin page/action without a session and assert denial, including RSC/prefetch-style requests after upgrading Next.js.
- **False-positive notes:** Normal unauthenticated navigation is currently redirected, and admin mutation actions independently check sessions. This finding concerns privileged reads and defense against route/proxy bypass.

## Medium findings

### SEC-005 — Order, items, and stock are not one database transaction

- **Rule ID:** Business logic / data integrity
- **Severity:** Medium
- **Location:** `services/order.service.ts:13-58`; `services/database/order.repository.ts:8-31`; `services/database/product.repository.ts:242-263`
- **Evidence:** Stock reservation, order insert, and order-item insert are separate operations. On failure, compensation restores stock through a read-then-write loop. An order created before an item-insert failure is not deleted, and concurrent changes can race with compensation.
- **Impact:** Failures can leave orphan orders, missing items, or incorrect stock. Retrying after uncertain network failures can duplicate the operation.
- **Fix:** Move authoritative product lookup, price calculation, stock/reservation update, order insert, and item insert into one PostgreSQL transaction—most naturally a single Supabase RPC for the current stack. Add an idempotency constraint and return the committed order snapshot.
- **Mitigation:** Add reconciliation jobs/queries for orders without items and mismatches between reservation/order state.
- **False-positive notes:** `decrement_product_stocks` itself is atomic; the entire order workflow is not.

### SEC-006 — Database schema and constraints are not reproducible from migrations

- **Rule ID:** NEXT-INPUT-001 / defense in depth
- **Severity:** Medium
- **Location:** `supabase/migrations/001_add_product_fields.sql:1-39`; `scripts/seed-admin.ts:25-44`; `supabase/migrations/004_decrement_stock_rpc.sql:15-60`; `supabase/migrations/005_fix_decrement_stock_rpc_id_cast.sql:1-49`
- **Evidence:** The repo has no baseline migrations for `Product`, `Order`, `OrderItem`, or `AdminUser`. `seed-admin.ts` prints manual `CREATE TABLE` SQL without RLS/grant statements. Migration 005 is currently untracked. Existing migrations say to run SQL manually. Price/stock/quantity/order-total check constraints cannot be verified from source control.
- **Impact:** Production can drift from development, a fresh environment can be deployed insecurely, and application validation may be the only guard if database constraints are absent.
- **Fix:** Commit a complete, ordered Supabase migration baseline. Include RLS and grants plus constraints such as positive product/order-item prices, non-negative stock/totals, bounded positive integer quantity, valid statuses, foreign keys, `total = subtotal + shippingFee`, and unique idempotency keys. Make migrations the only deployment path.
- **Mitigation:** Export and review the current live schema before baselining it.
- **False-positive notes:** Read-only production checks confirmed that current RLS hides sensitive rows from anon. This finding is about missing source-of-truth and unverified write/constraint posture, not a confirmed live RLS data leak.

### SEC-007 — Rate limiting is instance-local and not a reliable abuse control

- **Rule ID:** NEXT-DOS-001
- **Severity:** Medium
- **Location:** `lib/rate-limit.ts:3-13, 17-35, 37-48`; `lib/actions.ts:15-18, 41-49`; `lib/admin-actions.ts:461-470`
- **Evidence:** Counters live in a process-local `Map`; comments acknowledge that each Vercel instance has a separate counter. Client identity trusts the first `x-forwarded-for` value. The same mechanism protects admin login, password change, and checkout.
- **Impact:** Distributed/serverless requests can bypass limits, weakening brute-force and order-spam protection. Header trust can also be unsafe outside a verified proxy chain.
- **Fix:** Use a shared atomic limiter (a Supabase table/RPC is sufficient and avoids a new vendor; Redis is also suitable). Define trusted Vercel proxy/IP semantics explicitly and rate-limit by multiple keys: IP, account/email, cart fingerprint, and idempotency key as appropriate.
- **Mitigation:** Add Vercel Firewall/rate-limit rules in front of application-level checks.
- **False-positive notes:** The current limiter is still useful against accidental double clicks on one warm instance.

### SEC-008 — CSP is absent and dynamic JSON-LD is inserted without script-safe escaping

- **Rule ID:** NEXT-CSP-001 / NEXT-XSS-001 / REACT-XSS-001
- **Severity:** Medium
- **Location:** `next.config.ts:31-49`; `app/(customer)/product/[slug]/page.tsx:70-78`; `lib/structured-data.ts:27-57`
- **Evidence:** Security headers omit `Content-Security-Policy`; a runtime HEAD request to the public deployment also returned no CSP. Product JSON-LD contains database-derived product strings and is inserted with `dangerouslySetInnerHTML({ __html: JSON.stringify(jsonLd) })`. Plain `JSON.stringify` does not make `<` safe inside an HTML script element.
- **Impact:** If a product field is ever poisoned (compromised admin/import/upstream), a crafted script-closing sequence can become stored XSS. Without CSP, the blast radius is larger.
- **Fix:** Serialize JSON-LD with a centralized script-safe serializer that escapes `<` (for example as `\u003c`) and other relevant separators. Deploy a tested nonce/hash-based CSP, initially report-only and then enforced.
- **Mitigation:** Continue restricting product writes to authenticated server paths and validate/import-normalize product text.
- **False-positive notes:** The organization JSON-LD on the home page is static; the dynamic product JSON-LD is the relevant sink.

### SEC-009 — Password change does not revoke other JWT sessions

- **Rule ID:** NEXT-SESS-002
- **Severity:** Medium
- **Location:** `auth.config.ts:39-43`; `lib/admin-actions.ts:482-513`
- **Evidence:** Sessions are stateless JWTs valid for up to seven days. Password change updates the bcrypt hash and calls `signOut()` only for the current session. The comment that this invalidates other active sessions is inaccurate.
- **Impact:** If an admin changes the password after account compromise, an attacker with an existing session can remain authenticated until JWT expiry.
- **Fix:** Add a server-checked session version/password-changed timestamp to every admin authorization decision, or move privileged admin auth to revocable database sessions/managed auth with MFA.
- **Mitigation:** Shorten privileged session lifetime and rotate `AUTH_SECRET` during an active compromise (with an understood forced-logout impact).
- **False-positive notes:** Changing `AUTH_SECRET` revokes all JWTs, but it is an emergency operation rather than normal password-change behavior.

## Low findings

### SEC-010 — Several input and resource limits are too loose

- **Rule ID:** NEXT-INPUT-001 / NEXT-FILES-001
- **Severity:** Low
- **Location:** `lib/validations/order.ts:3-11`; `next.config.ts:4-7`; `lib/admin-actions.ts:18-68, 599-605`; `services/storage.service.ts:20-44`; `services/showcase.service.ts:30-41`
- **Evidence:** Customer strings have minimums but no trim/maximum/character normalization. Server Action body size is globally raised to 10 MB. Authenticated image uploads have no explicit count, MIME, file-size, or pixel-dimension limits before Sharp decoding. Showcase `link_url` is any non-empty string.
- **Impact:** Oversized/hostile input can create operational failures, excessive resource use, or unsafe outbound links. Admin authentication lowers exploitability but does not eliminate compromised-session risk.
- **Fix:** Add bounded shared schemas, strict URL rules (same-site paths or approved HTTPS origins), upload count/size/type/dimension limits, and image decode limits. Apply the 10 MB allowance only where needed if framework routing permits.
- **Mitigation:** Enforce request limits at Vercel/edge and Supabase Storage policies.
- **False-positive notes:** Sharp re-encodes images as WebP, reducing active-content risk after successful decoding.

### SEC-011 — Security regressions are not covered and repository type-check is red

- **Rule ID:** Verification quality
- **Severity:** Low
- **Location:** `tests/services/order.service.test.ts:37-96`; `tests/e2e/guest-checkout.spec.ts:4-32`; `tests/lib/admin-actions.test.ts:31-99`; `package.json:5-18`
- **Evidence:** Tests cover empty cart, missing product, stock shortage, and happy checkout, but not client price tampering, zero/fractional/negative/huge quantities, duplicate IDs, archived products, idempotency, stale reservations, or compensation failure. `tsc --noEmit` fails in `tests/lib/admin-actions.test.ts` because mocked `auth()` values do not match current NextAuth types. There is no `typecheck` script. ESLint passes with four warnings.
- **Impact:** The current 57 passing tests can remain green while the financial trust-boundary bugs above exist.
- **Fix:** Add a `typecheck` script and CI gate (`lint`, `typecheck`, unit/integration tests, `pnpm audit --prod`). Add adversarial order tests at the Server Action/service/RPC boundaries and one end-to-end tampered-cart test against an isolated test database.
- **Mitigation:** Keep production-data E2E tests disabled; use seeded isolated environments with cleanup.
- **False-positive notes:** Unit tests themselves pass; this finding concerns missing negative/security assertions and separate TypeScript errors.

## Recommended maintainable architecture

Do not rewrite the application. Next.js + React + Supabase/PostgreSQL remains a suitable stack for this shop after patching.

Recommended request flow:

1. Client sends customer fields plus only `{ productId, quantity }[]` and an idempotency token.
2. A thin Next.js Server Action validates the payload and calls a server-only order service.
3. One PostgreSQL/Supabase RPC locks the selected active products, validates bounded quantities, reads authoritative prices, calculates totals, creates the order/items, and applies the chosen stock reservation policy in one transaction.
4. Pending reservations have `reserved_until`; a Supabase scheduled job or Vercel Cron releases expired reservations.
5. Admin pages and DAL methods call `requireAdmin()` themselves; Proxy remains an optimization/early redirect, not the security boundary.
6. A shared database-backed rate limiter and idempotency constraint protect checkout and auth flows.

This is simpler and safer than introducing a new commerce framework. A full platform such as Shopify would only be justified if the client wants hosted payments, fulfilment, tax, inventory synchronization, and operational tooling—not merely to fix this repository's trust boundaries.

## Remediation order

### P0 — before trusting new orders

1. Upgrade Next.js to a patched version and redeploy.
2. Add server-side authorization to admin layouts/pages/DAL.
3. Stop trusting client prices/metadata; validate and reprice the cart on the server.
4. Prevent unpaid permanent stock depletion; add quantity/cart bounds and idempotency.

### P1 — data integrity and scaling

5. Replace the multi-step order flow with one database transaction/RPC.
6. Baseline the complete database schema, RLS, grants, and constraints in migrations.
7. Replace in-memory rate limiting with a shared atomic limiter.

### P2 — hardening and regression prevention

8. Add CSP and script-safe JSON-LD serialization.
9. Implement real JWT session revocation/versioning.
10. Tighten upload/customer/link validation and add adversarial tests/CI gates.

## Verification performed

- `pnpm test`: passed, 79/79 tests across 12 files.
- `pnpm lint`: passed with 0 warnings and 0 errors.
- `pnpm typecheck`: passed.
- `pnpm build`: passed on Next.js 16.2.9; nonce-protected routes are dynamically rendered.
- `pnpm audit --prod --json`: 0 Critical, 0 High, 0 Moderate, 1 Low optional advisory. The remaining Babel advisory names a patched 7.x version that is not published; forcing Babel 8 would be an unsafe major override.
- Official npm registry version check: Next.js `16.2.9` on 22 June 2026.
- Public deployment header check: secure cookie attributes and existing baseline headers confirmed; CSP absent.
- Production Supabase read-only checks: sensitive tables hidden from anon; no obvious non-positive/extreme commerce anomalies found.
- E2E checkout was not run because it creates orders and mutates live stock in the configured database.
