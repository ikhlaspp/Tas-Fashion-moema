# CSV + Image Import Pipeline — Design

## Context

Admin has a growing catalog of products (88 rows in `csv/Data MoeMa - Sheet1.csv`, 21 distinct models) and a Google Drive folder containing model photos. Entering products one by one through the admin form is slow and error-prone. A CLI import tool is needed to bulk-create/update products from the CSV, using locally staged image folders that the admin groups by color manually.

## Goals

1. Let admin import one model at a time by: (a) downloading that model's photos into `Gambar/<color-name>/`, (b) running a CLI script, (c) getting the model populated in the DB with photos uploaded to Supabase Storage.
2. Use the CSV as source of truth for price, dimensions, description, category, stock.
3. Stay consistent with admin-form behavior (same compression, same storage paths).
4. Be idempotent — safe to re-run. Update only what differs.

## Non-Goals

- Batch-importing all 21 models in one run (deferred; single-model-per-run keeps iteration tight).
- Auto color classification from photos (deferred; admin groups manually for now).
- Google Drive API integration (admin downloads photos manually).

## Inputs

- `csv/Data MoeMa - Sheet1.csv` — columns: `No`, `Nama`, `Harga`, `Kode`, `Warna`, `Ukuran`, `Jumlah`, blank, `Description` (only on first row of each group)
- `Gambar/<color-folder>/*.jpg` — admin-staged folder with one subfolder per color variant of the current model

## CLI

```bash
pnpm tsx scripts/import-from-sheet.ts --model "Hazel" --images ./Gambar         # dry-run
pnpm tsx scripts/import-from-sheet.ts --model "Hazel" --images ./Gambar --execute # apply
```

Dry-run is the default — prints what would happen without touching Storage or DB. `--execute` commits.

## Flow

```
1. Load & parse CSV
   └─ Filter rows where first word of Nama (case-insensitive) === --model
   └─ Validate: all rows share same Kode (SKU), else abort
   └─ Propagate description from first row to siblings
   └─ Normalize: trim, canonical color (Coffe→Coffee, Grey→Gray)

2. Walk --images directory
   └─ For each subfolder:
       ├─ Extract color from folder name (strip model prefix)
       ├─ Match to CSV row (case/space-insensitive)
       └─ Error with hint if no match

3. Per matched (CSV row + photo folder):
   ├─ Query DB: findProduct(baseName, color)
   ├─ If exists:
   │   ├─ Compare (price, description, dimensions, category, stock) vs CSV → update DB if diff
   │   └─ Replace images: deleteProductImages(existing URLs) → upload new → update DB.images
   └─ If not exists:
       └─ createProductVariants({ baseName, sku, ...csvFields, variants: [{color, price, stock, images}] })

4. Print summary: created / updated / skipped / errors
```

## Color Normalization

Small dictionary in `lib/color-normalize.ts`:
```ts
const aliases: Record<string, string> = {
  "coffe": "Coffee",
  "grey": "Gray",
  "anggola": "Angola",
  "cappucino": "Cappuccino",
  // ... extended as CSV typos are discovered
};
```

Folder-name-to-color parsing: strip model prefix, normalize whitespace, apply aliases, title-case.

Example: `"hazel red anggola"` with `--model Hazel` → strip `"hazel "` → `"red anggola"` → normalize alias `anggola→Angola` → `"Red Angola"`.

## Reused Code

- `lib/sharp-compress.ts` — server-side WebP conversion (already exists, used by `storage.service.ts`)
- `services/storage.service.ts` → `uploadProductImages` / `deleteProductImages` / `listProductImages`
- `services/product.service.ts` → `createProductVariants`
- `services/database/product.repository.ts` → `getProductBySlug`, `getVariantsByBaseName`, `updateProduct`
- `lib/sku.ts` → `buildVariantSku` (for new variants; existing rows already suffixed by backfill)

`uploadProductImages` currently expects browser `File[]`. Two paths:
- **A.** Replicate its small upload loop in the script with Node `Buffer` + `supabaseAdmin.storage` directly.
- **B.** Refactor `uploadProductImages` to accept `{ buffer, name }[]` so both browser and Node call sites use it.

Chosen: **A** initially (keeps the refactor out of scope); a thin helper `uploadImageFromDisk(path, baseName, color, idx)` lives in the script file. If a second import script needs the same logic later, promote it to a shared util.

## Files

| File | Purpose |
|------|---------|
| `scripts/import-from-sheet.ts` | Main CLI entrypoint |
| `lib/csv-parse.ts` | CSV parsing + row grouping (new, small, pure) |
| `lib/color-normalize.ts` | Color alias map + normalization (new) |
| `tests/lib/csv-parse.test.ts` | Unit tests for parser edge cases |
| `tests/lib/color-normalize.test.ts` | Unit tests for normalization |

Service code stays unchanged.

## Error Handling

- **CSV row without Kode or Warna** → log row number, skip, continue.
- **Folder name cannot map to any CSV color** → list available colors in CSV, abort (don't do partial import).
- **Two folders resolve to the same canonical color** → abort before any upload, list the conflicting folder names.
- **CSV color has no matching photo folder** → skip that color's image update (only fields synced), log "no images provided".
- **DB has product but CSV doesn't** → log warning, skip (this is an import-only tool, not a sync/delete tool).
- **Upload failure mid-batch** → log which file failed, continue other colors, print summary at end.

## Testing

- **Unit tests** for `csv-parse.ts` and `color-normalize.ts` — pure logic, easy to cover.
- **Manual smoke test** — run against Hazel locally with `--execute`, verify in admin UI that images appear on 4 variants.
- **No e2e test** — script is one-off admin tooling, not user-facing.

## Out of scope (may revisit)

- Multi-model batch mode (`--model all`).
- Automatic color classification (vision API / histogram).
- Reverse sync (DB → CSV).
- Image ordering UX beyond filename-sort (existing pattern).
