import { appendFileSync, readFileSync, readdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { hash } from "bcryptjs";
import { setTimeout } from "node:timers/promises";
import { assertLocalTargets } from "../tests/qa/local-target";

async function main() {
  if (process.env.MOEMA_QA_LOCAL !== "1") throw new Error("Explicit local QA mode required.");
  if (process.argv[2] === "--check-local") {
    assertLocalTargets(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", process.env.QA_DB_URL ?? "");
    if (!["NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "AUTH_SECRET",
      "PLAYWRIGHT_ADMIN_EMAIL", "PLAYWRIGHT_ADMIN_PASSWORD"].every((key) => process.env[key])) {
      throw new Error("Disposable QA credentials are incomplete.");
    }
    if (process.env.NEXT_PUBLIC_APP_URL !== "http://127.0.0.1:3000") {
      throw new Error("QA app must use the local server.");
    }
    return;
  }
  if (process.env.GITHUB_ACTIONS !== "true" || !process.env.GITHUB_ENV || !process.argv[2]) {
    throw new Error("Prepare QA only runs inside its disposable GitHub Actions job.");
  }
  const status = JSON.parse(readFileSync(process.argv[2], "utf8"));
  // Before any SQL, HTTP call or environment export. Never accept a hosted backend.
  assertLocalTargets(status.API_URL, status.DB_URL);
  if (!status.ANON_KEY || !status.SERVICE_ROLE_KEY) throw new Error("Local API keys missing.");
  const migrationDir = "supabase/migrations";
  const migrations = readdirSync(migrationDir).filter((name) => /^\d+.*\.sql$/.test(name)).sort();
  if (migrations.length < 6) throw new Error("Original application migrations missing.");
  const sql = [
    readFileSync("tests/qa/base-schema.sql", "utf8"),
    ...migrations.map((name) => readFileSync(`${migrationDir}/${name}`, "utf8")),
    `GRANT SELECT ON "Product", "Color", "Showcase" TO anon, authenticated;
     GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
     INSERT INTO storage.buckets (id, name, public) VALUES
       ('product-images', 'product-images', true), ('showcase-images', 'showcase-images', true);
     NOTIFY pgrst, 'reload schema';`,
  ].join("\n");
  execFileSync("psql", [status.DB_URL, "--no-psqlrc", "--set", "ON_ERROR_STOP=1", "--single-transaction"], {
    input: sql, stdio: ["pipe", "ignore", "pipe"],
  });
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, options);
  const anon = createClient(status.API_URL, status.ANON_KEY, options);
  for (let attempt = 0; ; attempt++) {
    const ready = await admin.from("Product").select("id").limit(1);
    if (!ready.error) break;
    if (attempt >= 30 || ready.error.code !== "PGRST205") throw new Error("Local schema API unavailable.");
    await setTimeout(500);
  }
  const password = randomBytes(24).toString("base64url");
  const email = "ci-admin@example.test";
  const passwordHash = await hash(password, 10);
  const products = ["Amber", "Birch", "Cedar", "Dahlia"].map((model, index) => ({
    name: `${model} Black`, baseName: model, slug: `${model.toLowerCase()}-black`,
    sku: `QA-${index}`, color: "Black", dimensions: "25 cm x 20 cm",
    description: "Disposable QA fixture", price: 100000 + index * 10000,
    stock: 100, images: ["/placeholder-bag.jpg"], category: "Totes", is_archived: false,
  }));
  for (const [table, rows] of [
    ["Product", products], ["AdminUser", [{ email, passwordHash }]],
  ] as const) {
    const result = await admin.from(table).insert(rows);
    if (result.error) throw new Error(`Unable to seed local ${table}: ${result.error.code}`);
  }
  const colors = await admin.from("Color").select("id").limit(1);
  if (colors.error) throw new Error("Color migration unavailable.");
  if (!colors.data.length) {
    const result = await admin.from("Color").insert({ name: "Black", hex: "#000000" });
    if (result.error) throw new Error("Unable to seed local color.");
  }
  const catalog = await anon.from("Product").select("id");
  if (catalog.error || catalog.data?.length !== 4) throw new Error("Public catalog read failed.");
  for (const table of ["AdminUser", "Order", "OrderItem", "rate_limit_buckets"]) {
    const denied = await anon.from(table).select("*").limit(1);
    if (denied.error?.code !== "42501") throw new Error(`Anonymous ${table} access was not denied.`);
  }
  const denied = await anon.rpc("decrement_product_stocks", { items: [] });
  if (!["42501", "PGRST202"].includes(denied.error?.code ?? "")) throw new Error("Anonymous stock mutation was not denied.");
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: status.API_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY: status.ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY, QA_DB_URL: status.DB_URL,
    AUTH_SECRET: randomBytes(32).toString("hex"), AUTH_TRUST_HOST: "true",
    PLAYWRIGHT_ADMIN_EMAIL: email, PLAYWRIGHT_ADMIN_PASSWORD: password,
  };
  for (const value of [status.ANON_KEY, status.SERVICE_ROLE_KEY, status.DB_URL, env.AUTH_SECRET, password]) {
    console.log(`::add-mask::${value}`);
  }
  appendFileSync(process.env.GITHUB_ENV, Object.entries(env).map(([key, value]) => `${key}=${value}`).join("\n") + "\n");
  console.log("Disposable QA schema, fixtures and access checks ready.");
}
main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Local QA preparation failed.");
  process.exitCode = 1;
});
