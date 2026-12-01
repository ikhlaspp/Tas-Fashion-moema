import { createClient } from "@supabase/supabase-js";
import { hash } from "bcryptjs";
import { randomBytes } from "node:crypto";
import { readFile, writeFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { demoAdmin, demoFixtures } from "./demo-fixtures.mjs";

const args = new Set(process.argv.slice(2));
const credentialFile = new URL("../.env.demo-admin", import.meta.url);
const identity = { Color: "name", Product: "sku", Showcase: "title", Order: "idempotencyKey", OrderItem: "orderId", AdminUser: "email" };

async function main() {
  for (const arg of args) if (!["--dry-run", "--check"].includes(arg)) throw new Error(`Unknown option: ${arg}`);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase configuration is missing in .env.local.");
  const origin = new URL(url).origin;
  const fixtures = demoFixtures(origin);
  console.log(`Demo target: ${origin}`);
  for (const [table, rows] of Object.entries(fixtures)) console.log(`${table}: ${rows.length} demo rows (insert missing IDs only)`);
  console.log("AdminUser: one separate demo account; rate-limit data is not seeded.");
  if (args.has("--dry-run")) { console.log("Dry run: no network requests or changes."); return; }

  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  // Check every required column and every identity before uploading or inserting anything.
  const tables = { ...fixtures, AdminUser: [{ ...demoAdmin, passwordHash: "" }] };
  const existingByTable = {};
  for (const [table, rows] of Object.entries(tables)) {
    const { error } = await client.from(table).select(Object.keys(rows[0]).join(",")).limit(0);
    if (error) throw new Error(`${table}: ${error.message}. Run supabase/bootstrap/new-project.sql first if this project is empty.`);
    const { data, error: readError } = await client.from(table).select(`id,${identity[table]}`).in("id", rows.map(row => row.id));
    if (readError) throw new Error(`${table}: ${readError.message}`);
    for (const found of data) {
      const expected = rows.find(row => row.id === found.id);
      if (found[identity[table]] !== expected[identity[table]]) throw new Error(`ID collision in ${table}; refusing to modify unrelated data.`);
    }
    existingByTable[table] = new Set(data.map(row => row.id));
  }
  // Reuse color names that the user already created; never replace their hex values.
  const { data: existingColors, error: colorError } = await client.from("Color").select("name").in("name", fixtures.Color.map(row => row.name));
  if (colorError) throw new Error(colorError.message);
  const { data: adminByEmail, error: adminError } = await client.from("AdminUser").select("id").eq("email", demoAdmin.email).maybeSingle();
  if (adminError) throw new Error(adminError.message);
  if (adminByEmail && adminByEmail.id !== demoAdmin.id) throw new Error("Demo admin email is already used by another account. No password was reset.");
  const { data: slugRows, error: slugError } = await client.from("Product").select("id,slug").in("slug", fixtures.Product.map(row => row.slug));
  if (slugError) throw new Error(slugError.message);
  for (const row of slugRows) if (!fixtures.Product.some(item => item.id === row.id && item.slug === row.slug)) throw new Error(`Product slug collision: ${row.slug}`);
  if (args.has("--check")) { console.log("Schema and identity checks passed. No changes made."); return; }

  // Keep a reusable local credential before creating a new account. Never print secrets.
  let password;
  if (!existingByTable.AdminUser.has(demoAdmin.id)) {
    try {
      password = (await readFile(credentialFile, "utf8")).match(/^DEMO_ADMIN_PASSWORD=(.+)$/m)?.[1];
      if (!password) throw new Error("Invalid .env.demo-admin file; fix it before retrying.");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      password = randomBytes(18).toString("base64url");
      await writeFile(credentialFile, `# Local demo admin credentials. Do not commit.\nDEMO_ADMIN_EMAIL=${demoAdmin.email}\nDEMO_ADMIN_PASSWORD=${password}\n`, { flag: "wx", mode: 0o600 });
    }
  }

  const storage = spawnSync(process.execPath, [fileURLToPath(new URL("./seed-storage.mjs", import.meta.url)), "--demo-images"], { stdio: "inherit", env: process.env });
  if (storage.error || storage.status !== 0) throw new Error("Storage setup failed; no table records were inserted.");
  for (const [table, rows] of Object.entries(fixtures)) {
    const missing = rows.filter(row => !existingByTable[table].has(row.id) && (table !== "Color" || !existingColors.some(color => color.name === row.name)));
    if (missing.length) {
      const { error } = await client.from(table).insert(missing);
      if (error) throw new Error(`${table}: ${error.message}. Completed inserts are preserved; rerun to fill missing rows.`);
    }
    console.log(`${table}: inserted ${missing.length}; preserved ${rows.length - missing.length}.`);
  }
  if (password) {
    const { error } = await client.from("AdminUser").insert({ ...demoAdmin, passwordHash: await hash(password, 12) });
    if (error) throw new Error(`Cannot create demo admin: ${error.message}`);
  }
  try { await access(credentialFile); console.log("Demo admin credentials: .env.demo-admin (values not printed)."); }
  catch { console.log("Demo admin already exists. Use its existing password; no password was reset."); }
  // Verify the sample data are visible through the same public client as the storefront.
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!anonKey) throw new Error("Seed completed, but the public key is missing; storefront access was not verified.");
  const publicClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  for (const table of ["Product", "Showcase"]) {
    const { data, error } = await publicClient.from(table).select("id").in("id", fixtures[table].map(row => row.id));
    if (error || data.length !== fixtures[table].length) throw new Error(`${table} seed completed but public visibility failed. Check grants and RLS.`);
  }
  console.log("Demo seed complete; public products and showcases verified. Run npm run dev:demo.");
}

main().catch(error => { console.error(error instanceof Error ? error.message : "Demo seed failed."); process.exitCode = 1; });
