// Run with: pnpm exec tsx scripts/backfill-variant-skus.ts
import { createClient } from "@supabase/supabase-js";
import { buildVariantSku } from "@/lib/sku";

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey);
  const { data, error } = await supabase.from("Product").select("id, sku, color");
  if (error) throw error;

  let updated = 0;
  for (const row of data!) {
    if (row.sku.includes("-")) {
      console.log(`Skip ${row.id} (${row.sku}) — already suffixed`);
      continue;
    }
    const next = buildVariantSku(row.sku, row.color);
    const { error: upErr } = await supabase.from("Product").update({ sku: next }).eq("id", row.id);
    if (upErr) {
      console.error(`Failed ${row.id}:`, upErr.message);
      continue;
    }
    updated++;
    console.log(`${row.sku} (${row.color}) → ${next}`);
  }
  console.log(`\nDone. Updated ${updated} rows.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
