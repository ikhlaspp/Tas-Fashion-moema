# CSV + Image Import Pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a CLI tool (`pnpm tsx scripts/import-from-sheet.ts`) that bulk-imports one model at a time from `csv/Data MoeMa - Sheet1.csv` plus a locally staged `Gambar/<color>/` image folder, syncing DB fields from CSV and uploading images through the same Sharp pipeline as the admin form.

**Architecture:** Two small pure libs (`lib/csv-parse.ts`, `lib/color-normalize.ts`) with unit tests, a Node-side image helper inlined in the script (uses `fs.readFile` → `compressWithSharp` → `supabaseAdmin.storage.upload`), and a single CLI entrypoint orchestrating parse → match → dry-run/execute. DB writes reuse `productRepo` directly because `createProductVariants` takes `File[]` (browser primitive); the script builds DB rows the same shape but feeds Node `Buffer`s through a local `uploadImageFromDisk` helper that mirrors `uploadProductImages`.

**Tech Stack:** Node 20+ (ESM via tsx), Supabase JS client (`supabaseAdmin`), Sharp, Vitest for unit tests, `csv-parse/sync` for CSV parsing (already a common pick; add if not present).

---

## Reference — Spec

Full design: [docs/superpowers/specs/2026-04-19-csv-product-image-import-design.md](../specs/2026-04-19-csv-product-image-import-design.md)

Relevant existing code the script consumes:

- `lib/sharp-compress.ts` → `compressWithSharp(input: File | Buffer | ArrayBuffer): Promise<Buffer>`
- `lib/image-utils.ts` → `generateStoragePath(baseName, color, index)`
- `lib/sku.ts` → `buildVariantSku(modelSku, color)`
- `services/database/product.repository.ts` → `getVariantsByBaseName`, `createProduct`, `updateProduct`, `deleteProduct`
- `services/storage.service.ts` → `deleteProductImages` (reuse), `uploadProductImages` (reference — we'll mirror for Buffer)
- `lib/supabase.ts` → `supabaseAdmin`

---

## File Structure

New:
- `scripts/import-from-sheet.ts` — CLI entrypoint
- `lib/csv-parse.ts` — CSV parsing + row grouping (pure)
- `lib/color-normalize.ts` — color alias dictionary + normalizer (pure)
- `tests/lib/csv-parse.test.ts`
- `tests/lib/color-normalize.test.ts`

Modified: none. Service code stays untouched.

---

## Task 1: Install `csv-parse` and set up module skeletons

**Files:**
- Modify: `package.json` (add `csv-parse` dev dep)
- Create: `lib/csv-parse.ts` (stub)
- Create: `lib/color-normalize.ts` (stub)

- [ ] **Step 1: Check if csv-parse is already installed**

Run: `pnpm list csv-parse`
If output shows `(empty)` or the package is missing, continue with Step 2. Otherwise skip to Step 3.

- [ ] **Step 2: Add csv-parse**

Run: `pnpm add -D csv-parse`
Expected: `csv-parse` added under `devDependencies` in `package.json`.

- [ ] **Step 3: Create stub `lib/csv-parse.ts`**

```ts
export type CsvRow = {
  rowNumber: number;
  name: string;
  price: number;
  sku: string;
  color: string;
  dimensions: string;
  stock: number;
  description: string | null;
};

export function parseSheetCsv(_csvText: string): CsvRow[] {
  throw new Error("not implemented");
}

export function filterByFirstWord(_rows: CsvRow[], _firstWord: string): CsvRow[] {
  throw new Error("not implemented");
}
```

- [ ] **Step 4: Create stub `lib/color-normalize.ts`**

```ts
export const COLOR_ALIASES: Record<string, string> = {
  coffe: "Coffee",
  grey: "Gray",
  anggola: "Angola",
  cappucino: "Cappuccino",
  ligth: "Light",
  chocolate: "Chocolate",
};

export function normalizeColor(_raw: string): string {
  throw new Error("not implemented");
}

export function colorFromFolder(_folderName: string, _modelFirstWord: string): string {
  throw new Error("not implemented");
}
```

- [ ] **Step 5: Commit**

```bash
git add package.json pnpm-lock.yaml lib/csv-parse.ts lib/color-normalize.ts
git commit -m "chore(import): scaffold csv-parse and color-normalize modules"
```

---

## Task 2: Implement `color-normalize.ts` via TDD

**Files:**
- Test: `tests/lib/color-normalize.test.ts`
- Modify: `lib/color-normalize.ts`

- [ ] **Step 1: Write failing tests**

```ts
// tests/lib/color-normalize.test.ts
import { describe, it, expect } from "vitest";
import { normalizeColor, colorFromFolder } from "@/lib/color-normalize";

describe("normalizeColor", () => {
  it("title-cases single-word colors", () => {
    expect(normalizeColor("black")).toBe("Black");
    expect(normalizeColor("COFFEE")).toBe("Coffee");
  });

  it("applies alias dictionary", () => {
    expect(normalizeColor("coffe")).toBe("Coffee");
    expect(normalizeColor("Grey")).toBe("Gray");
    expect(normalizeColor("anggola")).toBe("Angola");
    expect(normalizeColor("cappucino")).toBe("Cappuccino");
  });

  it("collapses whitespace and title-cases multi-word", () => {
    expect(normalizeColor("  pine   brown ")).toBe("Pine Brown");
    expect(normalizeColor("red anggola")).toBe("Red Angola");
  });
});

describe("colorFromFolder", () => {
  it("strips model prefix case-insensitively", () => {
    expect(colorFromFolder("Hazel Gold", "Hazel")).toBe("Gold");
    expect(colorFromFolder("hazel black", "Hazel")).toBe("Black");
    expect(colorFromFolder("hazel red anggola", "Hazel")).toBe("Red Angola");
  });

  it("returns normalized color when folder has no prefix", () => {
    expect(colorFromFolder("Gold", "Hazel")).toBe("Gold");
  });

  it("handles extra whitespace", () => {
    expect(colorFromFolder("  Hazel   Ebony  ", "Hazel")).toBe("Ebony");
  });
});
```

- [ ] **Step 2: Run tests — expect failure**

Run: `pnpm vitest run tests/lib/color-normalize.test.ts`
Expected: FAIL with "not implemented" errors.

- [ ] **Step 3: Implement `lib/color-normalize.ts`**

```ts
export const COLOR_ALIASES: Record<string, string> = {
  coffe: "Coffee",
  grey: "Gray",
  anggola: "Angola",
  cappucino: "Cappuccino",
  ligth: "Light",
  chocolate: "Chocolate",
};

function titleCaseWord(word: string): string {
  if (!word) return word;
  return word[0].toUpperCase() + word.slice(1).toLowerCase();
}

function applyAlias(word: string): string {
  const lower = word.toLowerCase();
  return COLOR_ALIASES[lower] ?? titleCaseWord(word);
}

export function normalizeColor(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return "";
  return cleaned
    .split(" ")
    .map(applyAlias)
    .join(" ");
}

export function colorFromFolder(folderName: string, modelFirstWord: string): string {
  const cleaned = folderName.trim().replace(/\s+/g, " ");
  const lowerFolder = cleaned.toLowerCase();
  const lowerModel = modelFirstWord.trim().toLowerCase();
  const stripped = lowerFolder.startsWith(lowerModel + " ")
    ? cleaned.slice(modelFirstWord.length).trim()
    : cleaned;
  return normalizeColor(stripped);
}
```

- [ ] **Step 4: Run tests — expect pass**

Run: `pnpm vitest run tests/lib/color-normalize.test.ts`
Expected: all 6 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/color-normalize.ts tests/lib/color-normalize.test.ts
git commit -m "feat(import): color normalization with alias dictionary"
```

---

## Task 3: Implement `csv-parse.ts` via TDD

**Files:**
- Test: `tests/lib/csv-parse.test.ts`
- Modify: `lib/csv-parse.ts`

The CSV has this shape (first row is a header with blank first-two cells):

```
 , ,Harga,Kode,Warna,Ukuran,Jumlah,,
1,Joanna Gray,"659,900.00",Y1886,Gray,45 cm x 45 cm,3 Pcs,,
2,Joanna Pine brown,"659,900.00",Y1886,Pine Brown,45 cm x 45 cm,3 Pcs,,
...
,,,,,,,,                  <- group separator
4,Althea Brown,"785,900.00",B2039,Brown,45 cm x 30 cm,3 Pcs,,bahan kulit sintetis premium
5,Althea Mustard green,"785,900.00",B2039,Mustard Green,45 cm x 30 cm,3 Pcs,,
```

Columns: `No, Nama, Harga, Kode, Warna, Ukuran, Jumlah, <blank>, Description`. Description only appears on the first row of each group and must be propagated to siblings. Price uses `"659,900.00"` (Indonesian locale with comma-thousands).

- [ ] **Step 1: Write failing tests**

```ts
// tests/lib/csv-parse.test.ts
import { describe, it, expect } from "vitest";
import { parseSheetCsv, filterByFirstWord } from "@/lib/csv-parse";

const SAMPLE = ` , ,Harga,Kode,Warna,Ukuran,Jumlah,,
1,Joanna Gray,"659,900.00",Y1886,Gray,45 cm x 45 cm,3 Pcs,,
2,Joanna Pine brown,"659,900.00",Y1886,Pine Brown,45 cm x 45 cm,3 Pcs,,
,,,,,,,,
4,Althea Brown,"785,900.00",B2039,Brown,45 cm x 30 cm,3 Pcs,,bahan kulit premium
5,Althea Mustard green,"785,900.00",B2039,Mustard Green,45 cm x 30 cm,3 Pcs,,
,,,,,,,,
24,Kalila Zaitun,Barang rusak,8401,Zaitun,35 cm x 38 cm,1 Pcs,,
`;

describe("parseSheetCsv", () => {
  it("parses rows and skips group separators + header", () => {
    const rows = parseSheetCsv(SAMPLE);
    expect(rows).toHaveLength(5);
    expect(rows[0].name).toBe("Joanna Gray");
    expect(rows[0].sku).toBe("Y1886");
  });

  it("parses Indonesian-locale price to integer IDR", () => {
    const rows = parseSheetCsv(SAMPLE);
    expect(rows[0].price).toBe(659900);
    expect(rows[2].price).toBe(785900);
  });

  it("parses stock from 'N Pcs' formats", () => {
    const rows = parseSheetCsv(SAMPLE);
    expect(rows[0].stock).toBe(3);
    expect(rows[4].stock).toBe(1);
  });

  it("propagates description from first row of group to siblings", () => {
    const rows = parseSheetCsv(SAMPLE);
    expect(rows[2].description).toBe("bahan kulit premium");
    expect(rows[3].description).toBe("bahan kulit premium");
  });

  it("leaves description null for groups with no description row", () => {
    const rows = parseSheetCsv(SAMPLE);
    expect(rows[0].description).toBeNull();
    expect(rows[1].description).toBeNull();
  });

  it("treats non-numeric price as 0 (e.g. 'Barang rusak')", () => {
    const rows = parseSheetCsv(SAMPLE);
    expect(rows[4].price).toBe(0);
  });

  it("trims whitespace from sku/color (CSV has trailing spaces)", () => {
    const withSpaces = ` , ,Harga,Kode,Warna,Ukuran,Jumlah,,
1,Foo Red,"100,000.00",B2039 ,Wine Red,30 cm,1 Pcs,,
`;
    const rows = parseSheetCsv(withSpaces);
    expect(rows[0].sku).toBe("B2039");
  });
});

describe("filterByFirstWord", () => {
  it("matches case-insensitively on the first word of Nama", () => {
    const rows = parseSheetCsv(SAMPLE);
    const joanna = filterByFirstWord(rows, "joanna");
    expect(joanna).toHaveLength(2);
    expect(joanna.every((r) => r.name.startsWith("Joanna"))).toBe(true);
  });

  it("returns empty array if no match", () => {
    const rows = parseSheetCsv(SAMPLE);
    expect(filterByFirstWord(rows, "missing")).toEqual([]);
  });
});
```

- [ ] **Step 2: Run tests — expect failure**

Run: `pnpm vitest run tests/lib/csv-parse.test.ts`
Expected: FAIL with "not implemented".

- [ ] **Step 3: Implement `lib/csv-parse.ts`**

```ts
import { parse } from "csv-parse/sync";

export type CsvRow = {
  rowNumber: number;
  name: string;
  price: number;
  sku: string;
  color: string;
  dimensions: string;
  stock: number;
  description: string | null;
};

function parsePriceIdr(raw: string): number {
  // CSV format: "659,900.00" — comma thousands, dot decimals, Indonesian locale.
  // Strip commas, parseFloat, drop decimals. Non-numeric → 0.
  const cleaned = raw.replace(/,/g, "").trim();
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function parseStock(raw: string): number {
  const match = raw.trim().match(/^(\d+)/);
  return match ? parseInt(match[1], 10) : 0;
}

export function parseSheetCsv(csvText: string): CsvRow[] {
  const records = parse(csvText, {
    skip_empty_lines: false,
    relax_column_count: true,
  }) as string[][];

  const rows: CsvRow[] = [];
  let currentDescription: string | null = null;
  let lastRowWasSeparator = true; // start as if before a group
  let headerSkipped = false;

  for (const record of records) {
    const cells = record.map((c) => (c ?? "").trim());
    const isSeparator = cells.every((c) => c === "");
    if (isSeparator) {
      lastRowWasSeparator = true;
      currentDescription = null;
      continue;
    }

    // Skip first non-empty row if it looks like the header (col 3 === 'Harga').
    if (!headerSkipped) {
      headerSkipped = true;
      if (cells[2] === "Harga" || cells[2]?.toLowerCase() === "harga") {
        continue;
      }
    }

    // TOTAL row at bottom (e.g. ",,,,,TOTAL,95 Pcs,,")
    if (cells[5]?.toUpperCase() === "TOTAL") continue;

    const rowNumber = parseInt(cells[0] || "0", 10) || 0;
    const name = cells[1] ?? "";
    if (!name) continue;

    const description = cells[8] || null;
    if (lastRowWasSeparator && description) {
      currentDescription = description;
    }
    lastRowWasSeparator = false;

    rows.push({
      rowNumber,
      name,
      price: parsePriceIdr(cells[2] ?? ""),
      sku: (cells[3] ?? "").trim(),
      color: (cells[4] ?? "").trim(),
      dimensions: (cells[5] ?? "").trim(),
      stock: parseStock(cells[6] ?? ""),
      description: description || currentDescription,
    });
  }

  return rows;
}

export function filterByFirstWord(rows: CsvRow[], firstWord: string): CsvRow[] {
  const needle = firstWord.trim().toLowerCase();
  return rows.filter((r) => {
    const first = r.name.trim().split(/\s+/)[0] ?? "";
    return first.toLowerCase() === needle;
  });
}
```

- [ ] **Step 4: Run tests — expect pass**

Run: `pnpm vitest run tests/lib/csv-parse.test.ts`
Expected: all 9 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/csv-parse.ts tests/lib/csv-parse.test.ts
git commit -m "feat(import): CSV parser with group-aware description propagation"
```

---

## Task 4: Script skeleton — CLI args, CSV load, dry-run preview

**Files:**
- Create: `scripts/import-from-sheet.ts`

Goal: CLI that parses args, loads CSV, filters by `--model`, and prints a dry-run plan (no DB, no Storage). We add the image-folder walk + color matching, but stop before any side effects.

- [ ] **Step 1: Create the script with CLI parsing + CSV load**

```ts
// scripts/import-from-sheet.ts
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

  // Validate same SKU across all rows (after trim, using each row's first-word match)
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
```

- [ ] **Step 2: Run the script against Hazel (dry-run)**

Run: `pnpm tsx scripts/import-from-sheet.ts --model "Hazel" --images ./Gambar`
Expected: Prints 4 matched colors (Black, Ebony, Gold, Red Angola) with their CSV rows and photo counts, no DB or Storage access, exits cleanly. If colors don't match (e.g. "Red Angola" vs CSV "Red Angola" spelled "anggola"), the alias dictionary fixes it.

- [ ] **Step 3: Run with a non-existent model to verify error handling**

Run: `pnpm tsx scripts/import-from-sheet.ts --model "Nonexistent" --images ./Gambar`
Expected: Error "No CSV rows match", exit code 1.

- [ ] **Step 4: Commit**

```bash
git add scripts/import-from-sheet.ts
git commit -m "feat(import): script skeleton with CSV load, folder matching, dry-run plan"
```

---

## Task 5: Node-side image upload helper

Mirror `uploadProductImages` from `services/storage.service.ts` for disk-path input. Keep it inlined in the script per spec (path A).

**Files:**
- Modify: `scripts/import-from-sheet.ts`

- [ ] **Step 1: Add imports and the helper function**

Insert at top of `scripts/import-from-sheet.ts` (after existing imports):

```ts
import { supabaseAdmin } from "@/lib/supabase";
import { compressWithSharp } from "@/lib/sharp-compress";
import { generateStoragePath } from "@/lib/image-utils";
import { AppError } from "@/lib/errors";

const BUCKET_NAME = "product-images";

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
```

- [ ] **Step 2: Verify the script still compiles**

Run: `pnpm tsc --noEmit`
Expected: No type errors in `scripts/import-from-sheet.ts`. Unused-import warnings for `uploadImagesFromDisk` are fine — it's consumed in Task 6/7.

- [ ] **Step 3: Commit**

```bash
git add scripts/import-from-sheet.ts
git commit -m "feat(import): add Node-side image upload helper"
```

---

## Task 6: Execute path — create new variant

**Files:**
- Modify: `scripts/import-from-sheet.ts`

Wire up the `--execute` branch for colors that do NOT yet exist in the DB: upload images, insert a Product row with the variant-suffixed SKU.

- [ ] **Step 1: Add imports for repo + sku helper**

Add near top imports:

```ts
import * as productRepo from "@/services/database/product.repository";
import { buildVariantSku } from "@/lib/sku";
import slugify from "slugify";
```

- [ ] **Step 2: Add the execute function**

Insert above `async function main()`:

```ts
type ExecuteOutcome = "created" | "updated" | "skipped";
type ExecuteResult = { color: string; outcome: ExecuteOutcome; error?: string };

async function executeMatch(model: string, m: FolderMatch): Promise<ExecuteResult> {
  const { canonicalColor, csvRow, imagePaths } = m;
  const baseName = model.trim();
  const existingVariants = await productRepo.getVariantsByBaseName(baseName);
  const existing = existingVariants.find(
    (v) => v.color.trim().toLowerCase() === canonicalColor.toLowerCase()
  );

  if (existing) {
    // Task 7 handles the update path.
    return { color: canonicalColor, outcome: "skipped", error: "update path not implemented yet" };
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
```

- [ ] **Step 3: Wire `main()` to call executeMatch and print summary**

Replace the current `if (!args.execute) { ... } ... console.log('(execute path not wired yet — Task 5+)');` block in `main()` with:

```ts
  if (!args.execute) {
    console.log(`\nDry-run complete. Re-run with --execute to apply.`);
    return;
  }

  const results: ExecuteResult[] = [];
  for (const m of matches) {
    try {
      results.push(await executeMatch(args.model, m));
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
```

- [ ] **Step 4: Smoke test — dry-run first**

Run: `set -a && source .env && set +a && pnpm tsx scripts/import-from-sheet.ts --model "Hazel" --images ./Gambar`
Expected: Dry-run plan printed, no DB writes.

- [ ] **Step 5: Commit (do NOT execute against prod yet — Task 8 does that)**

```bash
git add scripts/import-from-sheet.ts
git commit -m "feat(import): wire create-new-variant execute path"
```

---

## Task 7: Execute path — update existing variant

**Files:**
- Modify: `scripts/import-from-sheet.ts`

Compare CSV fields to DB row; update only if differs. Always replace images when the folder contains photos (delete existing + upload fresh). Idempotent re-runs: unchanged fields + unchanged images → logs "no diff".

- [ ] **Step 1: Add imports + helpers**

Add at top:

```ts
import * as storageService from "@/services/storage.service";
import type { Product } from "@/lib/types";
```

Insert helper above `executeMatch`:

```ts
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
  if (desired.description && existing.description !== desired.description) {
    changed.description = desired.description;
  }
  return changed;
}
```

- [ ] **Step 2: Replace the `existing` branch of `executeMatch`**

Change:

```ts
  if (existing) {
    // Task 7 handles the update path.
    return { color: canonicalColor, outcome: "skipped", error: "update path not implemented yet" };
  }
```

to:

```ts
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
    });
    console.log(`  updated fields: ${Object.keys(fieldDiff).join(", ") || "(none)"}${imageUrls ? " + images" : ""}`);
    return { color: canonicalColor, outcome: "updated" };
  }
```

- [ ] **Step 3: Type-check**

Run: `pnpm tsc --noEmit`
Expected: No errors.

- [ ] **Step 4: Dry-run smoke**

Run: `set -a && source .env && set +a && pnpm tsx scripts/import-from-sheet.ts --model "Hazel" --images ./Gambar`
Expected: Dry-run plan only — update logic is not exercised in dry-run (only under `--execute`).

- [ ] **Step 5: Commit**

```bash
git add scripts/import-from-sheet.ts
git commit -m "feat(import): wire update-existing-variant path with field diff + image replace"
```

---

## Task 8: Manual smoke test against production (Hazel)

Before this task, user has 4 folders ready in `Gambar/`: `Hazel Gold/`, `hazel black/`, `hazel ebony/`, `hazel red anggola/`. CSV rows for Hazel are at row 27–30 (LP19). `Hazel` model should not yet exist in the DB (verified earlier — it's one of the "not yet created" models the user wants to bulk-import).

- [ ] **Step 1: Verify Hazel is not yet in DB**

Run:
```bash
set -a && source .env && set +a && pnpm tsx -e 'import("@/services/database/product.repository").then(async (r) => { console.log(await r.getVariantsByBaseName("Hazel")); process.exit(0); })'
```
Expected: `[]` (empty array). If non-empty, pause and sanity check what's there before running with `--execute`.

- [ ] **Step 2: Dry-run and eyeball the plan**

Run: `pnpm tsx scripts/import-from-sheet.ts --model "Hazel" --images ./Gambar`
Expected:
- 4 CSV rows, 4 matched folders.
- Colors: Black, Ebony, Gold, Red Angola.
- SKU: LP19, Price: 374900, Dims: `14 cm x 20 cm x 6 cm`, Description: `bahan kanvas dan leather premium`.

- [ ] **Step 3: Execute**

Run: `set -a && source .env && set +a && pnpm tsx scripts/import-from-sheet.ts --model "Hazel" --images ./Gambar --execute`
Expected: Per-color `[create]` blocks with upload log lines, final summary listing 4 × `created`.

- [ ] **Step 4: Verify in admin UI**

- Visit `/admin/products` — Hazel should appear in the list.
- Visit `/product/hazel-black` (or whichever color is alphabetically first) — PDP renders with images, swatches show 4 colors.
- Swap through colors — each shows its own photo set.

- [ ] **Step 5: Run a second time to verify idempotency**

Run: `set -a && source .env && set +a && pnpm tsx scripts/import-from-sheet.ts --model "Hazel" --images ./Gambar --execute`
Expected: Each of the 4 variants hits the update path. Because images are replaced whenever the folder has photos, images get re-uploaded (same filenames, `upsert: true`). Fields should report `no changes` unless CSV was edited.

- [ ] **Step 6: Commit any documentation updates and push**

If nothing changed, no commit. Otherwise:
```bash
git add docs/superpowers/plans/2026-04-19-csv-product-image-import.md
git commit -m "docs(import): note Hazel smoke-test outcome"
```

Then push the branch:
```bash
git push
```

---

## Self-Review Notes

**Spec coverage:**
- CLI (dry-run default, `--execute` flag) → Task 4 + Task 6.
- CSV parsing (price, stock, description propagation, typo tolerance) → Tasks 2, 3.
- Color normalization (alias dictionary + folder stripping) → Task 2.
- Folder matching + duplicate-color abort + no-match-error with hint → Task 4.
- DB upsert (compare + update if diff, create if missing) → Tasks 6, 7.
- Image replacement (delete existing + upload new) → Task 7.
- Compression consistency with admin form (Sharp, same storage path) → Task 5.
- Summary print → Task 6.

**Not placeholders:** every step shows the actual code/commands. Types (`CsvRow`, `FolderMatch`, `ExecuteResult`) used in later tasks match their definitions in earlier tasks.

**Intentionally out of scope** (per spec): multi-model batch mode, auto color classification, reverse sync, DB→CSV delete.
