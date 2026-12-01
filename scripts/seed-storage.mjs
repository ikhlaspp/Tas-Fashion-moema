import { createClient } from "@supabase/supabase-js";
import { access } from "node:fs/promises";
import sharp from "sharp";

const buckets = ["product-images", "showcase-images"];
const args = new Set(process.argv.slice(2));
const assets = args.has("--demo-images") ? [
  ...Array.from({ length: 8 }, (_, index) => ({
    bucket: "product-images", source: `bag-${index + 1}.jpg`, name: `bag-${index + 1}.webp`,
  })),
  { bucket: "showcase-images", source: "hero-banner.jpg", name: "hero-banner.webp" },
] : [];

async function main() {
  for (const arg of args) {
    if (!["--demo-images", "--dry-run"].includes(arg)) throw new Error(`Unknown option: ${arg}`);
  }
  // Check local files before making any remote changes.
  for (const asset of assets) await access(new URL(`../public/${asset.source}`, import.meta.url));
  if (args.has("--dry-run")) {
    console.log("DRY RUN: no network calls or changes.");
    for (const bucket of buckets) console.log(`Ensure public bucket: ${bucket}`);
    for (const asset of assets) console.log(`Upload compressed image: ${asset.source} -> ${asset.bucket}/demo/${asset.name}`);
    return;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Fill NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.");
  console.log(`Storage target: ${new URL(url).origin}`);
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: existing, error: listError } = await client.storage.listBuckets();
  if (listError) throw new Error(`Cannot list buckets: ${listError.message}`);
  for (const bucket of buckets) {
    const found = existing.find(item => item.id === bucket);
    if (found && !found.public) throw new Error(`${bucket} already exists but is private. Review its contents and set it to Public in Storage before retrying.`);
  }
  for (const bucket of buckets) {
    if (existing.some(item => item.id === bucket)) { console.log(`Bucket already exists: ${bucket}`); continue; }
    const { error } = await client.storage.createBucket(bucket, { public: true });
    if (error) throw new Error(`Cannot create ${bucket}: ${error.message}`);
    console.log(`Created public bucket: ${bucket}`);
  }

  for (const asset of assets) {
    const storage = client.storage.from(asset.bucket);
    const path = `demo/${asset.name}`;
    const { data: files, error: searchError } = await storage.list("demo", { search: asset.name, limit: 100 });
    if (searchError) throw new Error(`Cannot inspect ${asset.bucket}: ${searchError.message}`);
    if (files.some(file => file.name === asset.name)) {
      console.log(`Skipped existing image: ${asset.bucket}/${path}`);
    } else {
      const source = new URL(`../public/${asset.source}`, import.meta.url);
      const { fileURLToPath } = await import("node:url");
      const image = await sharp(fileURLToPath(source)).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
      const { error } = await storage.upload(path, image, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
      if (error) throw new Error(`Cannot upload ${asset.bucket}/${path}: ${error.message}`);
      console.log(`Uploaded: ${asset.bucket}/${path} (${Math.round(image.length / 1024)} KB)`);
    }
    console.log(storage.getPublicUrl(path).data.publicUrl);
  }
  console.log("Storage setup complete. No Product or Showcase records were created.");
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "Storage setup failed.");
  process.exitCode = 1;
});
