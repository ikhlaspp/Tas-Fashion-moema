// Run with: pnpm tsx scripts/import-from-sheet.ts --model "Hazel" --images ./Gambar [--execute]
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { parseSheetCsv, filterByFirstWord, type CsvRow } from "@/lib/csv-parse";
import { colorFromFolder, normalizeColor } from "@/lib/color-normalize";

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

  console.log(`\n(execute path not wired yet — Task 5+)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
