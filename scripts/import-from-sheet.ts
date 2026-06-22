// Run with: pnpm tsx scripts/import-from-sheet.ts --model "Hazel" --images ./Gambar [--execute]
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { parseSheetCsv, filterByFirstWord, type CsvRow } from "@/lib/csv-parse";
import { colorFromFolder, normalizeColor } from "@/lib/color-normalize";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { compressWithSharp } from "@/lib/sharp-compress";
import { generateStoragePath } from "@/lib/image-utils";
import { AppError } from "@/lib/errors";
import * as productRepo from "@/services/database/product.repository";
import { buildVariantSku } from "@/lib/sku";
import slugify from "slugify";
import * as storageService from "@/services/storage.service";
import type { Product } from "@/lib/types";

const BUCKET_NAME = "product-images";

type Args = { model: string; imagesDir: string; execute: boolean; csv: string };

function parseArgs(argv: string[]): Args {
  const args: Partial<Args> = { execute: false, csv: "csv/Data MoeMa - Sheet1.csv" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--model") args.model = argv[++i];
    else if (a === "--images") args.imagesDir = argv[++i];
    else if (a === "--csv") args.csv = argv[++i];
    else if (a === "--execute") args.execute = true;
  }
  if (!args.model || !args.imagesDir) {
    console.error("Usage: --model <Name> --images <dir> [--csv <path>] [--execute]");
    process.exit(1);
  }
  return args as Args;
}

type FolderMatch = {
  folderPath: string;
  folderName: string;
  canonicalColor: string;
  csvRow: CsvRow;
  imagePaths: string[];
};

async function listImageFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir);
  const out: string[] = [];
  for (const name of entries) {
    if (name.startsWith(".")) continue;
    const full = path.join(dir, name);
    const s = await stat(full);
    if (s.isFile() && /\.(jpe?g|png|webp|heic)$/i.test(name)) out.push(full);
  }
  out.sort();
  return out;
}

async function matchFolders(imagesDir: string, model: string, csvRows: CsvRow[]): Promise<FolderMatch[]> {
  const entries = await readdir(imagesDir);
  const csvByColor = new Map<string, CsvRow>();
  for (const r of csvRows) csvByColor.set(normalizeColor(r.color).toLowerCase(), r);

  const matches: FolderMatch[] = [];
  const seenColors = new Set<string>();

  for (const name of entries) {
    if (name.startsWith(".")) continue;
    if (name.includes("(")) { console.log(`  skipping "${name}" (contains skip marker)`); continue; }
    const full = path.join(imagesDir, name);
    const s = await stat(full);
    if (!s.isDirectory()) continue;

    const canonicalColor = colorFromFolder(name, model);
    const key = canonicalColor.toLowerCase();
    if (seenColors.has(key)) {
      throw new Error(
        `Two folders resolve to the same color "${canonicalColor}". Rename one of them: ${name}`
      );
    }
    seenColors.add(key);

    const csvRow = csvByColor.get(key);
    if (!csvRow) {
      const availableColors = csvRows.map((r) => normalizeColor(r.color)).join(", ");
      throw new Error(
        `Folder "${name}" maps to "${canonicalColor}" which is not in the CSV. Available: ${availableColors}`
      );
    }

    const imagePaths = await listImageFiles(full);
    matches.push({ folderPath: full, folderName: name, canonicalColor, csvRow, imagePaths });
  }

  return matches;
}

function printPlan(model: string, csvRows: CsvRow[], matches: FolderMatch[], execute: boolean) {
  console.log(`\nModel: ${model}`);
  console.log(`CSV rows: ${csvRows.length}`);
  console.log(`Image folders matched: ${matches.length}`);
  console.log(`Mode: ${execute ? "EXECUTE" : "DRY-RUN"}\n`);

  for (const m of matches) {
    console.log(`- ${m.canonicalColor} (${m.imagePaths.length} photos)`);
    console.log(`    SKU: ${m.csvRow.sku}  Price: ${m.csvRow.price}  Stock: ${m.csvRow.stock}`);
    console.log(`    Dims: ${m.csvRow.dimensions}`);
    console.log(`    Desc: ${m.csvRow.description ?? "(none)"}`);
  }

  const matchedColorKeys = new Set(matches.map((m) => m.canonicalColor.toLowerCase()));
  const unmatched = csvRows.filter((r) => !matchedColorKeys.has(normalizeColor(r.color).toLowerCase()));
  if (unmatched.length > 0) {
    console.log(`\nCSV colors with no image folder (fields will sync, images untouched):`);
    for (const r of unmatched) console.log(`  - ${normalizeColor(r.color)}`);
  }
}

async function uploadImagesFromDisk(
  filePaths: string[],
  baseName: string,
  color: string,
  startIndex = 0
): Promise<string[]> {
  const urls: string[] = [];
  for (let i = 0; i < filePaths.length; i++) {
    const abs = filePaths[i];
    const buffer = await readFile(abs);
    const compressed = await compressWithSharp(buffer);
    const storagePath = generateStoragePath(baseName, color, startIndex + i);

    const { data, error } = await supabaseAdmin.storage
      .from(BUCKET_NAME)
      .upload(storagePath, compressed, {
        cacheControl: "31536000",
        contentType: "image/webp",
        upsert: true,
      });
    if (error) {
      throw new AppError(`Upload failed for ${abs}: ${error.message}`, 500, "STORAGE_ERROR");
    }
    const { data: pub } = supabaseAdmin.storage.from(BUCKET_NAME).getPublicUrl(data.path);
    urls.push(pub.publicUrl);
    console.log(`  uploaded ${path.basename(abs)} → ${storagePath}`);
  }
  return urls;
}

type ExecuteOutcome = "created" | "updated" | "skipped";
type ExecuteResult = { color: string; outcome: ExecuteOutcome; error?: string };

function diffFields(existing: Product, csvRow: CsvRow) {
  const desired = {
    price: csvRow.price,
    stock: csvRow.stock,
    dimensions: csvRow.dimensions,
    description: csvRow.description ?? existing.description,
  };
  const changed: Partial<typeof desired> = {};
  if (existing.price !== desired.price) changed.price = desired.price;
  if (existing.stock !== desired.stock) changed.stock = desired.stock;
  if (existing.dimensions !== desired.dimensions) changed.dimensions = desired.dimensions;
  if (csvRow.description !== null && existing.description !== desired.description) {
    changed.description = desired.description;
  }
  return changed;
}

async function executeMatch(
  model: string,
  m: FolderMatch,
  existingVariants: Product[]
): Promise<ExecuteResult> {
  const { canonicalColor, csvRow, imagePaths } = m;
  const baseName = model.trim();
  const existing = existingVariants.find(
    (v) => v.color.trim().toLowerCase() === canonicalColor.toLowerCase()
  );

  if (existing) {
    console.log(`\n[update] ${canonicalColor} (id: ${existing.id})`);
    const fieldDiff = diffFields(existing, csvRow);
    let imageUrls: string[] | undefined;

    if (imagePaths.length > 0) {
      console.log(`  replacing ${existing.images.length} image(s) with ${imagePaths.length} new`);
      await storageService.deleteProductImages(existing.images);
      imageUrls = await uploadImagesFromDisk(imagePaths, baseName, canonicalColor);
    } else {
      console.log(`  no images in folder — keeping existing ${existing.images.length}`);
    }

    if (Object.keys(fieldDiff).length === 0 && !imageUrls) {
      console.log(`  no changes`);
      return { color: canonicalColor, outcome: "skipped", error: "no diff" };
    }

    await productRepo.updateProduct(existing.id, {
      ...fieldDiff,
      ...(imageUrls ? { images: imageUrls } : {}),
      is_archived: false,
    });
    console.log(`  updated fields: ${Object.keys(fieldDiff).join(", ") || "(none)"}${imageUrls ? " + images" : ""}`);
    return { color: canonicalColor, outcome: "updated" };
  }

  console.log(`\n[create] ${canonicalColor}`);
  if (imagePaths.length === 0) {
    return { color: canonicalColor, outcome: "skipped", error: "no images in folder" };
  }

  const imageUrls = await uploadImagesFromDisk(imagePaths, baseName, canonicalColor);
  const name = `${baseName} ${canonicalColor}`;
  const slug = slugify(name, { lower: true, strict: true });
  const sku = buildVariantSku(csvRow.sku, canonicalColor);

  await productRepo.createProduct({
    name,
    baseName,
    slug,
    sku,
    color: canonicalColor,
    dimensions: csvRow.dimensions,
    description: csvRow.description ?? "",
    category: null,
    price: csvRow.price,
    stock: csvRow.stock,
    images: imageUrls,
    is_archived: false,
  });

  return { color: canonicalColor, outcome: "created" };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const csvText = await readFile(args.csv, "utf8");
  const all = parseSheetCsv(csvText);
  const csvRows = filterByFirstWord(all, args.model);
  if (csvRows.length === 0) {
    console.error(`No CSV rows match --model "${args.model}"`);
    process.exit(1);
  }

  const uniqueSkus = new Set(csvRows.map((r) => r.sku));
  if (uniqueSkus.size > 1) {
    console.error(`Rows for "${args.model}" have different SKUs: ${[...uniqueSkus].join(", ")}`);
    process.exit(1);
  }

  const matches = await matchFolders(args.imagesDir, args.model, csvRows);
  printPlan(args.model, csvRows, matches, args.execute);

  if (!args.execute) {
    console.log(`\nDry-run complete. Re-run with --execute to apply.`);
    return;
  }

  // Use supabaseAdmin directly — public client blocked by RLS in CLI context.
  // Include archived variants so we unarchive instead of creating duplicates.
  const { data: existingData } = await supabaseAdmin
    .from("Product")
    .select("*")
    .eq("baseName", args.model.trim());
  const existingVariants = (existingData ?? []) as Product[];

  const results: ExecuteResult[] = [];
  for (const m of matches) {
    try {
      results.push(await executeMatch(args.model, m, existingVariants));
    } catch (e) {
      const err = e instanceof Error ? e.message : String(e);
      results.push({ color: m.canonicalColor, outcome: "skipped", error: err });
      console.error(`  ERROR on ${m.canonicalColor}: ${err}`);
    }
  }

  console.log(`\nSummary:`);
  for (const r of results) {
    console.log(`  ${r.color}: ${r.outcome}${r.error ? ` (${r.error})` : ""}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
