# MOEMA Stack, Architecture, Scalability, Maintainability, and Security Audit

Date: 25 June 2026
Scope: local repository review, product/admin flow review, Next.js/Supabase/auth/order/storage/security posture, CI/devops posture, and suitability for a second similar UMKM commerce site.

## Executive Summary

Verdict: the current stack is a good fit for MOEMA Collection's use case. Next.js App Router, TypeScript, Tailwind/shadcn, Supabase Postgres/Storage, NextAuth credentials for admin-only auth, Zod validation, and WhatsApp checkout are appropriate for an UMKM catalog commerce app that does not need a payment gateway yet.

The biggest architectural strength is the secure order pipeline. Public checkout validates a minimal order request, applies shared rate limiting, calls a Postgres RPC, calculates authoritative prices in the database, uses idempotency, creates pending orders, and only applies stock when an admin marks payment as paid. That is the right shape for manual WhatsApp confirmation.

The stack should not be replaced. The more useful move is to harden and productize it: add a baseline schema migration, add `.env.example`, upgrade CI to run `check-all` and `pnpm audit --prod`, move remaining direct Supabase reads out of `app/`, add admin pagination/reporting RPCs, centralize brand/store config, and define a reuse strategy for the second site.

For the second website, avoid jumping straight to a complex multi-tenant SaaS architecture unless you expect many stores. For 2 to 4 similar client sites, the best maintainable path is a shared template or small Turborepo with shared packages and separate deployments/Supabase projects per client. That keeps client data isolated and keeps operational risk low.

## What This Website Is

MOEMA is a premium fashion bag storefront with a custom admin CMS.

Observed customer flow:

1. Homepage editorial showcase and new arrivals.
   Evidence: `app/(customer)/page.tsx:12-22`, `app/(customer)/page.tsx:59-89`, `app/(customer)/page.tsx:156-179`.
2. Catalog with URL-backed filters and sorting.
   Evidence: `app/(customer)/catalog/page.tsx:23-44`, `app/(customer)/catalog/search-params.ts:7-13`, `components/product/catalog-filters.tsx:19-46`.
3. Product detail page with color variants, image gallery, cart add, and recommendations.
   Evidence: `app/(customer)/product/[slug]/page.tsx:52-90`, `components/product/product-detail-client.tsx:21-95`.
4. Cart stored in browser localStorage for UX only.
   Evidence: `context/cart-context.tsx:34-45`, `lib/cart-types.ts:14-28`.
5. Checkout submits customer data plus product IDs/quantities to a Server Action, receives a WhatsApp URL, validates it, clears cart, and redirects to WhatsApp.
   Evidence: `app/(customer)/checkout/page.tsx:18-44`, `lib/actions.ts:47-95`, `services/order.service.ts:4-9`.

Observed admin flow:

1. Admin logs in with credentials.
   Evidence: `app/admin/login/page.tsx:10-84`, `auth.ts:82-110`.
2. `/admin/dashboard/*` is protected by proxy and independently by the server layout.
   Evidence: `auth.config.ts:7-23`, `proxy.ts:27-40`, `app/admin/dashboard/layout.tsx:7-13`.
3. Admin manages products, product variants, colors, showcase banners, order statuses, and password changes.
   Evidence: `lib/admin-actions.ts:87-138`, `lib/admin-actions.ts:165-232`, `lib/admin-actions.ts:398-449`, `lib/admin-actions.ts:470-532`, `lib/admin-actions.ts:542-615`, `lib/admin-actions.ts:634-782`.

## Current Stack Assessment

| Area | Current choice | Fit for MOEMA | Notes |
|---|---|---:|---|
| Frontend/backend framework | Next.js 16 App Router + React 19 + TypeScript | Strong | Good for SEO storefront, server actions, admin pages, and deployment simplicity. |
| Styling/UI | Tailwind CSS v4 + shadcn/ui + lucide | Strong | Suitable for a premium catalog and admin dashboard. |
| Database | Supabase Postgres | Strong | Good for product/order/admin data, transactional RPCs, and quick UMKM delivery. |
| Storage | Supabase Storage | Strong | Good fit for product/showcase images. |
| Auth | NextAuth v5 beta Credentials | Acceptable | Fine for admin-only auth, but beta status should be watched. |
| Checkout | Create pending order + WhatsApp redirect | Strong | Right for clients avoiding payment gateway. |
| Validation | Zod + React Hook Form | Strong | Runtime validation exists on important write paths. |
| Testing | Vitest + Playwright | Strong foundation | Good coverage exists; CI should run more quality gates. |
| State | Server components, React Context cart, nuqs filters | Good | Cart is intentionally client-side; filters in URL are maintainable. |
| Server state | TanStack Query | Underused | Provider is global, but there is little/no `useQuery` usage yet. |

Recommendation: keep the current framework stack. Do not migrate to Laravel, Shopify, Medusa, Prisma, Firebase, or a separate API service for the current scope. Those would add operational load without solving the main risks.

## Major Strengths

### S-001 - Secure order pipeline is well designed for WhatsApp checkout

The current order path avoids trusting browser prices. The public action validates customer and cart DTOs, rate limits by IP/email, and delegates order creation to a database RPC.

Evidence:

- Checkout action validates `checkoutRequestSchema`: `lib/actions.ts:62-73`.
- It rate limits checkout by IP and email: `lib/actions.ts:75-89`.
- Repository calls `place_order_secure`: `services/database/order.repository.ts:43-69`.
- RPC validates IDs, quantities, duplicates, item count, and idempotency key: `supabase/migrations/006_secure_order_pipeline.sql:161-198`.
- RPC computes subtotal from current product rows: `supabase/migrations/006_secure_order_pipeline.sql:244-253`.
- Status update applies/restores stock atomically: `supabase/migrations/006_secure_order_pipeline.sql:288-391`.

This is exactly the kind of backend authority a manual checkout flow needs.

### S-002 - Admin mutation protection is deliberate

Admin write actions call `requireAdminSession()` or `auth()` before mutating data.

Evidence:

- Shared admin action guard: `lib/admin-actions.ts:153-163`.
- Product/variant/order/color/showcase mutations call it: `lib/admin-actions.ts:87-89`, `lib/admin-actions.ts:165-169`, `lib/admin-actions.ts:398-405`, `lib/admin-actions.ts:542-548`, `lib/admin-actions.ts:634-638`.
- Admin layout also requires server session: `app/admin/dashboard/layout.tsx:12`.

### S-003 - Defense-in-depth security exists

Evidence:

- CSP nonce is generated in proxy: `proxy.ts:7-24`, `proxy.ts:27-36`.
- Security headers exist in `next.config.ts`: `next.config.ts:32-51`.
- Service-role Supabase client throws if imported in the browser: `lib/supabase-admin.ts:3-5`.
- RLS/revokes for sensitive tables and rate limit table exist: `supabase/migrations/006_secure_order_pipeline.sql:53-70`.
- JSON-LD is escaped before `dangerouslySetInnerHTML`: `lib/structured-data.ts:27-32`.

### S-004 - Image pipeline is stronger than typical MVPs

Evidence:

- Upload size/type limits: `lib/validations/image.ts:3-18`.
- Server-side Sharp bounds and output normalization: `lib/sharp-compress.ts:3-72`.
- Supabase upload through server service role only: `services/storage.service.ts:20-63`.

## Priority Findings

### P0 - Do Not Replace The Stack

Severity: decision-critical

Finding: the current technical direction is appropriate. The biggest risk is not framework choice. The biggest risk is operational/productization debt before reuse.

Recommendation:

- Keep Next.js + Supabase + Vercel-style deployment.
- Keep WhatsApp checkout until the client asks for payment gateway.
- Do not introduce microservices, a separate Express API, or a headless commerce platform yet.
- Invest in migration baseline, CI, observability, config extraction, admin pagination, and repo structure consistency.

### P1 - Fresh environment cannot be fully rebuilt from migrations

Severity: High maintainability risk

Evidence:

- Existing migrations start by altering already-existing tables rather than creating a full baseline schema: `supabase/migrations/001_add_product_fields.sql:6-19`.
- There is no full initial schema migration for `Product`, `Order`, `OrderItem`, `AdminUser`, and storage buckets in the tracked migration list.
- Deployment SOP still instructs manual SQL Editor execution: `docs/sop/09-security-deployment.md:1-18`.

Impact:

- The second website will be harder to provision cleanly.
- Staging/QA environments can drift from production.
- Future contributors cannot reliably recreate the database from git alone.

Recommendation:

1. Add a baseline migration or `schema.sql` generated from the current production schema.
2. Adopt Supabase CLI migrations for new projects and deployments.
3. Include bucket creation/policies in tracked setup scripts or migration docs.
4. Keep migration 006 as-is for the current production rollout, but make the next environment reproducible from zero.

### P1 - CI does not run the full quality/security gate

Severity: High process risk

Evidence:

- CI runs install, Playwright browser install, Vitest, and smoke e2e only: `.github/workflows/qa.yml:38-48`.
- `package.json` already has `lint`, `typecheck`, `build`, `check-all`, and `audit`-related scripts: `package.json:5-18`.

Impact:

- Type errors, lint regressions, production build failures, or high dependency advisories can reach `main`.

Recommendation:

- Update CI order to run: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:e2e:smoke`.
- Add `pnpm audit --prod --audit-level high` as a non-blocking warning first, then blocking after dependency noise is stable.

Current verification from this audit:

- `pnpm lint`: pass.
- `pnpm typecheck`: pass.
- `pnpm test`: pass, 79 tests across 12 files.
- `pnpm build`: pass.
- `pnpm audit --prod`: 1 low advisory in transitive `@babel/core`; no high/critical advisories.

### P1 - `.env.example` is required by docs but missing

Severity: High maintainability/setup risk

Evidence:

- Master context requires all env vars in `.env.example`: `Prompt/00-master-context.md:165-173`.
- No `.env.example` file was found in the repo.
- `.env*` is correctly ignored: `.gitignore:38-40`.

Impact:

- New deployments and the second website are more error-prone.
- Secrets handling is less auditable.

Recommendation:

Add `.env.example` with non-secret placeholders for:

```bash
AUTH_SECRET=
NEXT_PUBLIC_APP_URL=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
PLAYWRIGHT_ADMIN_EMAIL=
PLAYWRIGHT_ADMIN_PASSWORD=
ADMIN_SEED_EMAIL=
ADMIN_SEED_PASSWORD=
```

### P1 - Admin/order dashboards need pagination and aggregate RPCs before growth

Severity: High scalability risk if order volume grows

Evidence:

- Dashboard loads every order total and reduces in application code: `app/admin/dashboard/page.tsx:17-27`.
- Admin orders page selects all orders without pagination: `app/admin/dashboard/orders/page.tsx:19-22`.

Impact:

- Works for MVP volume.
- Becomes slow and expensive as orders grow.
- Admin pages can time out or become heavy before the storefront itself has any problem.

Recommendation:

1. Add repository functions for admin dashboard stats.
2. Move revenue/count aggregation to Postgres RPC or SQL view.
3. Paginate orders with limit/offset or cursor pagination.
4. Add filters by payment/shipping status/date.

### P1 - Remaining direct Supabase access in `app/` weakens architecture consistency

Severity: Medium to High maintainability risk

Evidence:

- Architecture docs say page reads should go through repositories: `Prompt/02-architecture-context.md:11-14`, `Prompt/02-architecture-context.md:144-148`.
- Some pages still query Supabase directly:
  - Homepage new arrivals: `app/(customer)/page.tsx:5-21`.
  - Admin dashboard stats: `app/admin/dashboard/page.tsx:1-21`.
  - Admin order list/detail: `app/admin/dashboard/orders/page.tsx:11-22`, `app/admin/dashboard/orders/[id]/page.tsx:1-45`.
  - Product edit page: `app/admin/dashboard/products/[id]/edit/page.tsx:4-19`.

Impact:

- Business/data logic gets scattered.
- Reuse for a second site becomes harder.
- Authorization and error handling patterns become harder to audit.

Recommendation:

Move these reads into `services/database/*`, starting with:

- `getHomepageNewArrivals()`
- `getDashboardMetrics()`
- `getAdminOrdersPage({ page, status })`
- `getAdminOrderDetail(id)`
- `getAdminProductForEdit(id)`

### P2 - Public storefront is fully dynamic; caching strategy should be explicit

Severity: Medium scalability/performance risk

Evidence:

- Root layout calls `connection()` so nonce CSP gets a fresh server render: `app/layout.tsx:80-88`.
- Production build shows `/`, `/catalog`, `/product/[slug]`, and most pages as dynamic.

Impact:

- Good security posture.
- Less static/ISR benefit for catalog/product pages.
- More server work under traffic spikes.

Recommendation:

For current MOEMA volume, keep the nonce CSP. Before scaling or cloning:

1. Decide whether public pages need per-request nonce CSP or can use a static-compatible CSP.
2. Add explicit caching/revalidation for public product/showcase/color reads if staying dynamic.
3. Consider caching public catalog data with tags and revalidate on admin product/showcase mutations.
4. Keep admin/checkout dynamic and no-store.

### P2 - Product/variant modeling is acceptable now, but will become awkward

Severity: Medium domain scalability risk

Evidence:

- Variants are grouped by shared `baseName` across `Product` rows: `services/product.service.ts:213-245`, `lib/product-utils.ts` usage in `app/(customer)/catalog/page.tsx:41`.
- Shared model fields are inferred from the first variant: `services/database/product.repository.ts:232-246`.

Impact:

- This is simple and works for a small catalog.
- It becomes harder when model-level fields, variant-level stock, SKU, dimensions, category, discounts, and images diverge.

Recommendation:

Do not refactor immediately. For the second site or next major catalog work, consider:

- `ProductModel`: name/baseName/description/category/dimensions/model-level SEO.
- `ProductVariant`: color/sku/price/stock/images/status.

That would make admin editing and catalog grouping more explicit.

### P2 - Error messages from storage/service layer can leak internal details to admin UI

Severity: Medium hardening

Evidence:

- Storage service wraps Supabase error message into `AppError`: `services/storage.service.ts:46-52`, `services/showcase.service.ts:43-49`.
- Admin actions often return `AppError.message` or generic `Error.message`: `lib/admin-actions.ts:127-131`, `lib/admin-actions.ts:214-225`, `lib/admin-actions.ts:296-307`, `lib/admin-actions.ts:739-750`.

Impact:

- Admin-only, so not critical.
- Still not ideal if Supabase exposes implementation details or path/bucket internals.

Recommendation:

Return fixed user-safe messages from server actions and log raw details server-side only.

### P2 - Storage path generation should use strict slug normalization

Severity: Medium hardening/operability

Evidence:

- Product storage path only lowercases and replaces whitespace: `lib/image-utils.ts:148-170`.
- Showcase filename keeps much of the original filename after replacing spaces: `services/showcase.service.ts:30-34`.

Impact:

- Admin-only input keeps risk low.
- Odd punctuation or slash-like input can create confusing object paths and cleanup issues.

Recommendation:

Centralize a `safeStorageSlug()` helper using strict allowlist normalization, for example lowercase `a-z0-9-`, collapse dashes, and fallback to UUID.

### P2 - Auth session revocation checks hit the database frequently

Severity: Medium performance risk

Evidence:

- JWT callback fetches password hash version by admin ID on token checks: `auth.ts:55-75`, `auth.ts:40-49`.

Impact:

- Fine for one or a few admins.
- Can add DB reads to every authenticated admin request/action.

Recommendation:

Keep for now because immediate password revocation is useful. If admin traffic grows, consider a bounded cache for password version, a session version column, or accepting revocation on `updateAge` boundaries.

### P2 - Hardcoded brand/business configuration limits reuse

Severity: Medium maintainability risk for second site

Evidence:

- WhatsApp number is hardcoded: `services/order.service.ts:43`.
- Default site URL/name/description are MOEMA-specific: `lib/site-config.ts:1-8`.
- Metadata and organization JSON-LD contain MOEMA values directly: `app/layout.tsx:22-77`, `app/(customer)/page.tsx:37-49`.
- Categories are repeated in multiple places, including UI constants: `components/product/catalog-filters.tsx:9-15`, `components/layout/navbar.tsx:17`, `components/admin/showcase-form.tsx:12-20`.

Impact:

- Cloning the site means search-and-replace across many files.
- Brand inconsistencies become likely.

Recommendation:

Create a single store configuration layer:

```ts
type StoreConfig = {
  brandName: string;
  siteName: string;
  domain: string;
  description: string;
  whatsappNumber: string;
  logoPath: string;
  categories: ProductCategory[];
  socialLinks: string[];
};
```

Then consume it from metadata, JSON-LD, WhatsApp checkout, nav, filters, showcase forms, robots/sitemap, and admin copy.

### P2 - Observability and operational recovery are mostly documentation-level

Severity: Medium operational risk

Evidence:

- DevOps context is still a template: `Prompt/08-devops-context-template.md:1-39`.
- No Sentry/error tracking integration was found.
- Deployment SOP includes manual backup/migration steps: `docs/sop/09-security-deployment.md:1-32`.

Impact:

- Production issues depend on manual discovery.
- Scaling to another client/site increases support burden.

Recommendation:

Add:

- Error tracking such as Sentry.
- Deployment checklist per environment.
- Supabase backup/restore drill notes.
- Post-deploy smoke test script.
- Basic uptime monitoring for home/catalog/checkout/admin login.

### P3 - React Query provider is currently unused overhead

Severity: Low maintainability

Evidence:

- Global provider is installed in root layout: `app/layout.tsx:97-101`.
- Search found no meaningful `useQuery` usage.
- Query provider includes React Query Devtools: `components/providers/query-provider.tsx:43-48`.

Recommendation:

Either remove TanStack Query until needed, or intentionally use it for client-side admin list filtering/search where server components are not enough. Avoid keeping architectural placeholders forever.

### P3 - Minor cart UX bug in navbar product reminder

Severity: Low product quality

Evidence:

- One product reminder CTA adds product with correct color: `components/layout/navbar.tsx:185-193`.
- Another CTA adds the same product with `color: ""`: `components/layout/navbar.tsx:411-423`.

Impact:

- Order integrity is still safe because checkout sends only product ID and quantity.
- Cart UI can show a blank color.

Recommendation:

Use `color: productInfo.color` in both CTA paths.

### P3 - HSTS preload should be verified before production commitment

Severity: Low to Medium operational risk

Evidence:

- `Strict-Transport-Security` includes `includeSubDomains; preload`: `next.config.ts:44-47`.

Impact:

- Good if the primary domain and all subdomains are guaranteed HTTPS permanently.
- Risky if there are legacy/non-HTTPS subdomains or domain changes during client handoff.

Recommendation:

Verify domain readiness before keeping `preload`. If unsure, use a staged HSTS policy without preload first.

## Security Assessment

No critical vulnerability was confirmed in the current checked state.

High-confidence positive controls:

- Public checkout does not trust browser price data.
- Quantity, item count, duplicate product IDs, and idempotency are validated in both TypeScript and SQL.
- Admin mutations require server-side auth.
- Service role client is server guarded.
- Sensitive tables/RPCs are service-role only.
- CSP, frame protections, nosniff, referrer policy, and permissions policy are configured.
- LocalStorage is not used for auth/session tokens.
- JSON-LD use of `dangerouslySetInnerHTML` is escaped.
- Dependency audit has no high/critical production advisories as of this audit run.

Residual risks to track:

- NextAuth v5 is beta in `package.json`; acceptable for admin-only MVP but monitor upgrades.
- CSP nonce approach keeps public pages dynamic; balance security/performance explicitly.
- Admin error responses should be sanitized more consistently.
- Storage path normalization should be stricter.
- CI should enforce security/quality gates.

## Scalability Assessment

For current MOEMA scale:

- The stack is more than enough.
- Supabase Postgres and Storage are appropriate.
- Manual WhatsApp checkout is operationally simpler than payment gateway.
- Server actions and RPCs are acceptable.

For moderate growth:

- Add admin pagination.
- Add dashboard aggregate RPCs.
- Add public catalog caching/revalidation.
- Add observability.
- Add database indexes for common search/filter/order columns if catalog grows.
- Consider separating model/variant tables before product complexity grows.

For many client stores:

- Do not keep copying the repo manually.
- Move to either a reusable project template or a Turborepo with shared packages.
- Keep separate Supabase projects per client unless you intentionally build a multi-tenant platform.

## Maintainability Assessment

Good patterns already present:

- Business logic in `services/*`.
- DB access mostly in `services/database/*`.
- Server actions as user input boundary.
- Zod schemas for runtime validation.
- Tests for cart, order validation, services, structured data, image validation, admin actions, and UI button.

Main maintainability gaps:

- Some direct Supabase queries remain in pages.
- No baseline database schema for fresh environments.
- Brand/config values are scattered.
- CI does not run all local quality gates.
- TanStack Query exists but is mostly unused.
- Reports/devops docs mix current facts with templates.

## Recommended Architecture for The Second Similar Website

Recommended path for 2 to 4 similar UMKM stores:

1. Keep separate deployments per client.
2. Keep separate Supabase projects per client.
3. Extract shared code gradually instead of big-bang multi-tenancy.
4. Centralize store config first.
5. Create a reusable "commerce core" only after the second site exposes real duplication.

Possible structure:

```txt
apps/
  moema/
  second-store/
packages/
  commerce-core/      # product/order/cart/domain logic
  ui/                 # shared primitives and admin UI where generic
  store-config/       # typed config contract
  supabase-schema/    # shared migrations/baseline
```

Use this only when duplication is painful enough. If the second website is urgent, first create a clean template branch with config extraction and database baseline, then clone that.

Avoid single-database multi-tenancy for now unless:

- You expect many stores.
- You need central owner dashboards.
- You are ready to design tenant isolation, tenant-aware RLS, tenant-scoped storage paths, tenant-aware admin auth, and support tooling.

For normal client work, separate projects are safer and easier.

## Recommended Roadmap

### Phase 1 - Before cloning to website two

1. Add `.env.example`.
2. Add baseline Supabase schema/setup.
3. Move direct Supabase reads out of `app/` into repositories.
4. Extract `StoreConfig` and remove hardcoded WhatsApp/domain/logo/categories.
5. Update CI to run lint, typecheck, test, build, and high-level audit.
6. Fix navbar cart color bug.

### Phase 2 - Before larger catalog/order volume

1. Add admin order pagination and filters.
2. Add dashboard aggregate RPC/view.
3. Add cache/revalidation strategy for public catalog/product/showcase.
4. Add strict storage slug helper.
5. Sanitize admin action error output.
6. Add monitoring/error tracking.

### Phase 3 - Before many stores or heavier commerce

1. Evaluate ProductModel/ProductVariant schema split.
2. Move shared code into a small monorepo or internal package.
3. Add automated Supabase migrations per environment.
4. Add backup/restore drill and release checklist.
5. Revisit auth provider if admin roles, invitations, or multi-user permissions become real requirements.

## Final Verdict

The current architecture is not overengineered for MOEMA. It is slightly ahead of a typical UMKM site in the right places: typed validation, secure database RPCs, image pipeline, admin auth, and tests.

The stack is suitable for Moma Collection and can support another similar sales site, but only after you reduce cloning friction. The next best engineering work is not a framework rewrite. It is turning the current app into a reproducible, configurable, migration-backed commerce template.
