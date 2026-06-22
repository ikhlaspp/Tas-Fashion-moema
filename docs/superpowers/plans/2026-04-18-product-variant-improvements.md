# Product & Variant System Improvements — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Improve the product/variant system so admin can upload all colors of a model in one submit, enforce consistency across variants of the same model, give shoppers smooth in-place color switching on the PDP, and strengthen SEO + SKU semantics.

**Architecture:** Keep the existing flat-row-per-color schema. Add a multi-variant `createProductVariants` server action for bulk create. Pre-load shared model fields into the admin form so new variants inherit `dimensions/category/description`. On the PDP, fetch all full variants upfront, swap product data client-side with `history.replaceState` instead of full navigation. Extend JSON-LD to `ProductGroup` + `hasVariant`. Make SKU unique per variant by auto-suffixing with color code.

**Tech Stack:** Next.js 16 App Router, React 19, React Hook Form + Zod, Supabase Postgres + Storage, Vitest + Testing Library, Playwright e2e. IMPORTANT: All new client code stays `"use client"` scoped narrowly; server actions via `/lib/admin-actions.ts`.

---

## Phase Overview

| Phase | Priority | Scope | Ships Independently |
|---|---|---|---|
| 1 | HIGH | Multi-color admin form + backend bulk create | ✅ |
| 2 | MEDIUM | Auto-sync shared `baseName` fields | ✅ (depends on P1 for best UX, but works on single-variant form too) |
| 3 | MEDIUM | Shallow routing for PDP color swap | ✅ |
| 4 | LOW | JSON-LD ProductGroup + hasVariant | ✅ |
| 5 | LOW | SKU per variant (suffix by color code) | ✅ (depends on P1 for form UX) |

Each phase = its own PR. Commit after every task.

---

# PHASE 1 — Multi-Color Admin Form (HIGH)

**Outcome:** Admin fills model-level info once, adds N color variants (each with its own color/price/stock/images), single submit creates all rows in one transaction.

**Key decision:** Create flow gets a new multi-variant form. Edit flow keeps the existing single-variant form (editing one variant at a time is still the common case).

## Task 1.1: Create the variant schema + bulk service function

**Files:**
- Modify: `services/product.service.ts`
- Test: `services/product.service.test.ts` (create if missing)

- [ ] **Step 1: Write the failing test**

```ts
// services/product.service.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import * as productRepo from "./database/product.repository";
import * as storageService from "./storage.service";
import { createProductVariants } from "./product.service";

vi.mock("./database/product.repository");
vi.mock("./storage.service");

describe("createProductVariants", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(storageService.uploadProductImages).mockResolvedValue(["https://x/1.webp"]);
    vi.mocked(productRepo.createProduct).mockImplementation(async (p) => ({
      ...p, id: "id", createdAt: "", updatedAt: "",
    } as never));
  });

  it("creates one DB row per variant sharing model-level fields", async () => {
    const fakeFile = new File(["x"], "x.webp", { type: "image/webp" });
    await createProductVariants({
      baseName: "Athena",
      sku: "Y2001",
      dimensions: "30 cm x 20 cm",
      category: "Totes",
      description: "A premium tote.",
      variants: [
        { color: "Gray",  price: 1500000, stock: 5, images: [fakeFile] },
        { color: "Black", price: 1500000, stock: 3, images: [fakeFile] },
      ],
    });
    expect(productRepo.createProduct).toHaveBeenCalledTimes(2);
    const firstArg = vi.mocked(productRepo.createProduct).mock.calls[0][0];
    const secondArg = vi.mocked(productRepo.createProduct).mock.calls[1][0];
    expect(firstArg.baseName).toBe("Athena");
    expect(firstArg.color).toBe("Gray");
    expect(secondArg.color).toBe("Black");
    expect(firstArg.dimensions).toBe(secondArg.dimensions);
  });

  it("rejects if variants array is empty", async () => {
    await expect(
      createProductVariants({
        baseName: "Athena", sku: "Y2001", dimensions: "x", category: null,
        description: "d", variants: [],
      })
    ).rejects.toThrow(/at least one variant/i);
  });

  it("rejects duplicate colors in the same submit", async () => {
    const f = new File(["x"], "x.webp");
    await expect(
      createProductVariants({
        baseName: "Athena", sku: "Y2001", dimensions: "x", category: null,
        description: "d",
        variants: [
          { color: "Gray", price: 1, stock: 1, images: [f] },
          { color: "Gray", price: 1, stock: 1, images: [f] },
        ],
      })
    ).rejects.toThrow(/duplicate color/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test services/product.service.test.ts`
Expected: FAIL — `createProductVariants is not a function`.

- [ ] **Step 3: Implement `createProductVariants` in `services/product.service.ts`**

Append to `services/product.service.ts`:

```ts
export interface CreateProductVariantsInput {
  baseName: string;
  sku: string;
  dimensions: string;
  category: string | null;
  description: string;
  variants: Array<{
    color: string;
    price: number;
    stock: number;
    images: File[];
  }>;
}

export async function createProductVariants(input: CreateProductVariantsInput) {
  if (input.variants.length === 0) {
    throw new AppError("At least one variant is required", 400, "VALIDATION_ERROR");
  }

  const seenColors = new Set<string>();
  for (const v of input.variants) {
    const key = v.color.trim().toLowerCase();
    if (seenColors.has(key)) {
      throw new AppError(`Duplicate color in submission: ${v.color}`, 400, "VALIDATION_ERROR");
    }
    seenColors.add(key);
  }

  const created = [];
  for (const v of input.variants) {
    if (v.images.length === 0) {
      throw new AppError(`Variant "${v.color}" needs at least one image`, 400, "VALIDATION_ERROR");
    }
    const normalized = ensurePublicProductShape({
      name: `${input.baseName} ${v.color}`,
      baseName: input.baseName,
      sku: input.sku,
      color: v.color,
      dimensions: input.dimensions,
      description: input.description,
      category: input.category,
    });
    const imageUrls = await storageService.uploadProductImages(
      v.images,
      normalized.baseName,
      normalized.color
    );
    const row = await productRepo.createProduct({
      name: normalized.name,
      baseName: normalized.baseName,
      slug: normalized.slug,
      sku: normalized.sku,
      color: normalized.color,
      dimensions: normalized.dimensions,
      description: normalized.description,
      category: normalized.category,
      price: v.price,
      stock: v.stock,
      images: imageUrls,
      is_archived: false,
    });
    created.push(row);
  }
  return created;
}
```

- [ ] **Step 4: Run tests, verify pass**

Run: `pnpm test services/product.service.test.ts`
Expected: PASS all three cases.

- [ ] **Step 5: Commit**

```bash
git add services/product.service.ts services/product.service.test.ts
git commit -m "feat(product): add createProductVariants service for bulk variant creation"
```

---

## Task 1.2: Add `createProductVariants` server action

**Files:**
- Modify: `lib/admin-actions.ts`

- [ ] **Step 1: Add the Zod schema and action. Append to `lib/admin-actions.ts` after `createProductSchema`:**

```ts
const variantItemSchema = z.object({
  color: trimmedString("Color is required for each variant"),
  price: z.preprocess((a) => parseInt(z.string().parse(a), 10), z.number().int().positive("Price must be positive")),
  stock: z.preprocess((a) => parseInt(z.string().parse(a), 10), z.number().int().nonnegative("Stock cannot be negative")),
  images: z.array(z.instanceof(File)).min(1, "Each variant needs at least one image"),
});

const createProductVariantsSchema = z.object({
  baseName: trimmedString("Model name is required"),
  sku: trimmedString("SKU is required"),
  dimensions: trimmedString("Dimensions are required"),
  category: z.preprocess((value) => {
    if (typeof value !== "string") return null;
    const n = value.trim();
    return n === "" ? null : n;
  }, productCategorySchema.nullable().default(null)),
  description: trimmedString("Description is required"),
  variants: z.array(variantItemSchema).min(1, "Add at least one color variant"),
});

export async function createProductVariantsAction(formData: FormData) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  const baseName = formData.get("baseName") as string;
  const sku = formData.get("sku") as string;
  const dimensions = formData.get("dimensions") as string;
  const category = (formData.get("category") as string) || null;
  const description = formData.get("description") as string;
  const variantsJson = formData.get("variantsMeta") as string;

  let variantsMeta: Array<{ color: string; price: string; stock: string; imageCount: number }> = [];
  try {
    variantsMeta = JSON.parse(variantsJson);
  } catch {
    return { success: false, error: "Invalid variant data." };
  }

  const variants = variantsMeta.map((meta, i) => ({
    color: meta.color,
    price: meta.price,
    stock: meta.stock,
    images: (formData.getAll(`variant-${i}-images`) as File[]).filter(f => f.size > 0),
  }));

  const parsed = createProductVariantsSchema.safeParse({
    baseName, sku, dimensions, category, description, variants,
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message };
  }

  try {
    await productService.createProductVariants(parsed.data);
  } catch (error: unknown) {
    console.error(error);
    if (error instanceof AppError) return { success: false, error: error.message };
    if (error instanceof Error) return { success: false, error: error.message || "Failed to create variants." };
    return { success: false, error: "Failed to create variants." };
  }

  revalidatePath("/admin/dashboard/products");
  revalidatePath("/catalog");
  revalidatePath("/");
  return { success: true };
}
```

- [ ] **Step 2: Typecheck**

Run: `pnpm exec tsc --noEmit`
Expected: no new errors from admin-actions.ts.

- [ ] **Step 3: Commit**

```bash
git add lib/admin-actions.ts
git commit -m "feat(product): add createProductVariantsAction server action"
```

---

## Task 1.3: Build the multi-variant form component

**Files:**
- Create: `components/admin/product-multi-variant-form.tsx`

The form splits into two sections:
1. **Model Info** (top): `baseName`, `sku`, `dimensions`, `category`, `description`.
2. **Variants** (repeatable): `color`, `price`, `stock`, `images[]`. One "+ Add another color" button at the bottom. Each variant row has a collapse header (color name + price preview) and a remove button.

- [ ] **Step 1: Create the file with the full component skeleton**

```tsx
// components/admin/product-multi-variant-form.tsx
"use client";

import { useState, useCallback } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PRODUCT_CATEGORIES } from "@/lib/product-categories";
import { createProductVariantsAction } from "@/lib/admin-actions";
import type { ColorEntry } from "@/services/database/color.repository";
import { resizeImagesForUpload } from "@/lib/image-utils";
import { Trash2, Plus, Loader2 } from "lucide-react";
import Image from "next/image";

const variantSchema = z.object({
  color: z.string().min(1, "Color required"),
  price: z.number().int().positive("Price must be positive"),
  stock: z.number().int().nonnegative("Stock cannot be negative"),
});

const formSchema = z.object({
  baseName: z.string().min(1, "Model name required"),
  sku: z.string().min(1, "SKU required"),
  dimensions: z.string().min(1, "Dimensions required"),
  category: z.string().nullable(),
  description: z.string().min(1, "Description required"),
  variants: z.array(variantSchema).min(1, "Add at least one color"),
});

type FormData = z.infer<typeof formSchema>;

type VariantImages = Record<number, File[]>; // keyed by variant index

type Props = {
  existingBaseNames?: string[];
  colors?: ColorEntry[];
};

export function ProductMultiVariantForm({ existingBaseNames = [], colors = [] }: Props) {
  const [variantImages, setVariantImages] = useState<VariantImages>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);

  const { register, control, handleSubmit, setValue, watch, formState: { errors, isSubmitting } } =
    useForm<FormData>({
      resolver: zodResolver(formSchema),
      defaultValues: {
        baseName: "",
        sku: "",
        dimensions: "",
        category: null,
        description: "",
        variants: [{ color: "", price: 0, stock: 0 }],
      },
    });

  const { fields, append, remove } = useFieldArray({ control, name: "variants" });

  const handleVariantImageChange = useCallback(async (
    idx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (!e.target.files || e.target.files.length === 0) return;
    setIsCompressing(true);
    const arr = Array.from(e.target.files);
    const results = await resizeImagesForUpload(arr);
    setVariantImages(prev => ({
      ...prev,
      [idx]: [...(prev[idx] ?? []), ...results.map(r => r.file)],
    }));
    setIsCompressing(false);
    e.target.value = "";
  }, []);

  const removeVariantImage = (idx: number, imgIdx: number) => {
    setVariantImages(prev => ({
      ...prev,
      [idx]: (prev[idx] ?? []).filter((_, i) => i !== imgIdx),
    }));
  };

  const onSubmit = async (data: FormData) => {
    setErrorMsg(null);

    // Validate every variant has images
    for (let i = 0; i < data.variants.length; i++) {
      if (!variantImages[i] || variantImages[i].length === 0) {
        setErrorMsg(`Variant "${data.variants[i].color || `#${i+1}`}" needs at least one image.`);
        return;
      }
    }

    const fd = new FormData();
    fd.append("baseName", data.baseName);
    fd.append("sku", data.sku);
    fd.append("dimensions", data.dimensions);
    fd.append("category", data.category || "");
    fd.append("description", data.description);

    const meta = data.variants.map(v => ({
      color: v.color,
      price: String(v.price),
      stock: String(v.stock),
      imageCount: 0,
    }));
    fd.append("variantsMeta", JSON.stringify(meta));

    data.variants.forEach((_, i) => {
      (variantImages[i] ?? []).forEach(file => {
        fd.append(`variant-${i}-images`, file);
      });
    });

    const result = await createProductVariantsAction(fd);
    if (result.success) {
      window.location.href = "/admin/dashboard/products";
    } else {
      setErrorMsg(result.error || "Failed to save variants.");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-12 pb-20">
      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700 font-medium">
          {errorMsg}
        </div>
      )}

      {/* MODEL INFO */}
      <section className="space-y-6">
        <div className="border-b pb-2">
          <h2 className="text-lg font-semibold">Model Information</h2>
          <p className="text-sm text-muted-foreground">Shared across every color variant below.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <Label htmlFor="baseName">Model Name</Label>
            <Input
              id="baseName"
              {...register("baseName")}
              list="basename-suggestions"
              placeholder="e.g. Athena"
            />
            {existingBaseNames.length > 0 && (
              <datalist id="basename-suggestions">
                {existingBaseNames.map(n => <option key={n} value={n} />)}
              </datalist>
            )}
            {errors.baseName && <p className="text-red-500 text-xs">{errors.baseName.message}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="sku">SKU / Product Code</Label>
            <Input id="sku" {...register("sku")} placeholder="e.g. Y2001" />
            {errors.sku && <p className="text-red-500 text-xs">{errors.sku.message}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="dimensions">Dimensions</Label>
            <Input id="dimensions" {...register("dimensions")} placeholder="e.g. 45 cm x 45 cm" />
            {errors.dimensions && <p className="text-red-500 text-xs">{errors.dimensions.message}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="category">Category</Label>
            <select
              id="category"
              {...register("category")}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">— Select Category —</option>
              {PRODUCT_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="description">Description</Label>
          <Textarea id="description" {...register("description")} className="min-h-[120px]" />
          {errors.description && <p className="text-red-500 text-xs">{errors.description.message}</p>}
        </div>
      </section>

      {/* VARIANTS */}
      <section className="space-y-6">
        <div className="border-b pb-2 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Color Variants</h2>
            <p className="text-sm text-muted-foreground">Each color creates its own product row.</p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => append({ color: "", price: 0, stock: 0 })}
          >
            <Plus className="w-4 h-4 mr-2" /> Add color
          </Button>
        </div>

        <div className="space-y-6">
          {fields.map((field, idx) => {
            const watchedColor = watch(`variants.${idx}.color`);
            return (
              <div key={field.id} className="border rounded-lg p-6 space-y-4 bg-muted/20">
                <div className="flex items-center justify-between">
                  <h3 className="font-medium">
                    Variant {idx + 1}{watchedColor ? ` — ${watchedColor}` : ""}
                  </h3>
                  {fields.length > 1 && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => remove(idx)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>

                <div className="space-y-2">
                  <Label>Color</Label>
                  <input type="hidden" {...register(`variants.${idx}.color`)} />
                  <div className="flex flex-wrap gap-2">
                    {colors.map(({ name, hex }) => {
                      const isSelected = watchedColor === name;
                      return (
                        <button
                          key={name}
                          type="button"
                          title={name}
                          onClick={() => setValue(`variants.${idx}.color`, name, { shouldValidate: true })}
                          className={`h-8 w-8 rounded-full border-2 transition-all ${
                            isSelected ? "border-foreground ring-2 ring-offset-2 ring-foreground scale-110" : "border-gray-300 hover:scale-110"
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      );
                    })}
                  </div>
                  {errors.variants?.[idx]?.color && (
                    <p className="text-red-500 text-xs">{errors.variants[idx]?.color?.message}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Price (IDR)</Label>
                    <Input
                      type="number"
                      {...register(`variants.${idx}.price`, { valueAsNumber: true })}
                    />
                    {errors.variants?.[idx]?.price && (
                      <p className="text-red-500 text-xs">{errors.variants[idx]?.price?.message}</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>Stock</Label>
                    <Input
                      type="number"
                      {...register(`variants.${idx}.stock`, { valueAsNumber: true })}
                    />
                    {errors.variants?.[idx]?.stock && (
                      <p className="text-red-500 text-xs">{errors.variants[idx]?.stock?.message}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Images</Label>
                  <div className="grid grid-cols-4 gap-2">
                    {(variantImages[idx] ?? []).map((f, i) => (
                      <div key={i} className="relative aspect-3/4 bg-muted rounded-md overflow-hidden group">
                        <Image
                          src={URL.createObjectURL(f)}
                          alt={`v${idx}-img${i}`}
                          fill
                          className="object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeVariantImage(idx, i)}
                          className="absolute top-1 right-1 bg-white/90 rounded-full p-1 opacity-0 group-hover:opacity-100 transition"
                          aria-label="Remove image"
                        >
                          <Trash2 className="w-3 h-3 text-red-500" />
                        </button>
                      </div>
                    ))}
                    <label className="flex items-center justify-center aspect-3/4 border-2 border-dashed border-muted-foreground/25 rounded-md cursor-pointer hover:bg-muted/50">
                      {isCompressing ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <Plus className="w-5 h-5 text-muted-foreground" />
                      )}
                      <input
                        type="file"
                        multiple
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleVariantImageChange(idx, e)}
                      />
                    </label>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="pt-6 border-t flex justify-end">
        <Button type="submit" disabled={isSubmitting || isCompressing} className="h-10 px-8">
          {isSubmitting ? "Saving..." : `Create ${fields.length} Variant${fields.length > 1 ? "s" : ""}`}
        </Button>
      </div>
    </form>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `pnpm exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add components/admin/product-multi-variant-form.tsx
git commit -m "feat(admin): add ProductMultiVariantForm component"
```

---

## Task 1.4: Wire the new form into `/admin/dashboard/products/new`

**Files:**
- Modify: `app/admin/dashboard/products/new/page.tsx`

- [ ] **Step 1: Read the existing file to preserve imports/data fetching**

Run: `cat app/admin/dashboard/products/new/page.tsx`

- [ ] **Step 2: Replace the form import and usage**

Change the rendered component from `<ProductForm ... />` to `<ProductMultiVariantForm ... />`:

```tsx
import { ProductMultiVariantForm } from "@/components/admin/product-multi-variant-form";
// ...
<ProductMultiVariantForm existingBaseNames={baseNames} colors={colors} />
```

Keep the same data fetching (baseNames, colors). Delete the `<ProductForm ...>` import from this file only (keep `product-form.tsx` — it's still used by edit page).

- [ ] **Step 3: Smoke test in dev**

Run: `pnpm dev`
Open: `http://localhost:3000/admin/dashboard/products/new`
Verify:
- Form loads without errors.
- Add model info, add 2 color variants with images, submit.
- Check product list — 2 new rows with same baseName.

- [ ] **Step 4: Commit**

```bash
git add app/admin/dashboard/products/new/page.tsx
git commit -m "feat(admin): use multi-variant form on create page"
```

---

## Task 1.5: Playwright e2e — admin multi-variant upload

**Files:**
- Create: `tests/e2e/admin-multi-variant.spec.ts`

- [ ] **Step 1: Write the test (follow existing `admin-product-smoke.spec.ts` patterns for login + cleanup)**

```ts
// tests/e2e/admin-multi-variant.spec.ts
import { test, expect } from "@playwright/test";
import path from "node:path";

test("admin can upload a model with two color variants in one submit", async ({ page }) => {
  // Assume existing login helper — match patterns used in admin-product-smoke.spec.ts
  await page.goto("/admin/login");
  // ... fill credentials using env (see existing spec for exact pattern)

  await page.goto("/admin/dashboard/products/new");

  await page.fill('input[id="baseName"]', `QA-Athena-${Date.now()}`);
  await page.fill('input[id="sku"]', "QA-Y9999");
  await page.fill('input[id="dimensions"]', "30 cm x 20 cm");
  await page.fill('textarea[id="description"]', "E2E test bag.");

  // variant 1 — pick first color swatch
  await page.locator('button[title]').first().click();
  await page.fill('input[name="variants.0.price"]', "1500000");
  await page.fill('input[name="variants.0.stock"]', "5");
  const fixture = path.join(__dirname, "fixtures", "sample.webp");
  await page.locator('input[type="file"]').first().setInputFiles(fixture);

  // add variant 2
  await page.click('button:has-text("Add color")');
  await page.locator('button[title]').nth(1).click();
  await page.fill('input[name="variants.1.price"]', "1500000");
  await page.fill('input[name="variants.1.stock"]', "3");
  await page.locator('input[type="file"]').nth(1).setInputFiles(fixture);

  await page.click('button:has-text("Create 2 Variants")');
  await expect(page).toHaveURL(/\/admin\/dashboard\/products$/);
});
```

- [ ] **Step 2: Run the test**

Run: `pnpm exec playwright test tests/e2e/admin-multi-variant.spec.ts`
Expected: PASS. If fixture image missing, add one from an existing spec.

- [ ] **Step 3: Commit**

```bash
git add tests/e2e/admin-multi-variant.spec.ts
git commit -m "test(e2e): admin multi-variant upload flow"
```

---

# PHASE 2 — Auto-Sync Shared baseName Fields (MEDIUM)

**Outcome:** When admin picks an existing `baseName`, the form pre-fills `dimensions`, `category`, `description`, `sku` from the existing model and marks those fields as locked (with an "Unlock to override" escape hatch). Server also validates that any write with an existing baseName matches the stored shared fields.

## Task 2.1: Add repository function to fetch shared model data

**Files:**
- Modify: `services/database/product.repository.ts`
- Test: `services/database/product.repository.test.ts`

- [ ] **Step 1: Write the failing test (mock Supabase)**

```ts
import { describe, it, expect } from "vitest";
import { extractSharedModelFields } from "./product.repository";
import type { Product } from "@/lib/types";

describe("extractSharedModelFields", () => {
  it("returns the first variant's shared fields", () => {
    const variants = [
      { baseName: "Athena", sku: "Y1", dimensions: "30", category: "Totes", description: "d" },
      { baseName: "Athena", sku: "Y1", dimensions: "30", category: "Totes", description: "d" },
    ] as Product[];
    expect(extractSharedModelFields(variants)).toEqual({
      sku: "Y1", dimensions: "30", category: "Totes", description: "d",
    });
  });

  it("returns null if no variants", () => {
    expect(extractSharedModelFields([])).toBeNull();
  });
});
```

- [ ] **Step 2: Run test — expect FAIL**

Run: `pnpm test services/database/product.repository.test.ts`

- [ ] **Step 3: Implement `extractSharedModelFields` and exported loader**

Append to `services/database/product.repository.ts`:

```ts
export function extractSharedModelFields(variants: Product[]) {
  if (variants.length === 0) return null;
  const first = variants[0];
  return {
    sku: first.sku,
    dimensions: first.dimensions,
    category: first.category,
    description: first.description,
  };
}

export async function getSharedModelFieldsByBaseName(baseName: string) {
  const variants = await getVariantsByBaseName(baseName);
  return extractSharedModelFields(variants);
}
```

- [ ] **Step 4: Run test — PASS**

- [ ] **Step 5: Commit**

```bash
git add services/database/product.repository.ts services/database/product.repository.test.ts
git commit -m "feat(product): add getSharedModelFieldsByBaseName helper"
```

---

## Task 2.2: Pre-load shared fields map on new product page

**Files:**
- Modify: `app/admin/dashboard/products/new/page.tsx`

- [ ] **Step 1: Fetch all existing products once, build a baseName → shared-fields map**

Add to the server component at the top of the page:

```tsx
import { getAdminProducts } from "@/services/database/product.repository";
// ...
const allProducts = await getAdminProducts();
const sharedByBaseName: Record<string, { sku: string; dimensions: string; category: string | null; description: string }> = {};
for (const p of allProducts) {
  if (!sharedByBaseName[p.baseName]) {
    sharedByBaseName[p.baseName] = {
      sku: p.sku, dimensions: p.dimensions, category: p.category, description: p.description,
    };
  }
}
// ...
<ProductMultiVariantForm
  existingBaseNames={baseNames}
  colors={colors}
  sharedByBaseName={sharedByBaseName}
/>
```

- [ ] **Step 2: Extend the form props to accept and apply the map**

In `components/admin/product-multi-variant-form.tsx`:

```tsx
type Props = {
  existingBaseNames?: string[];
  colors?: ColorEntry[];
  sharedByBaseName?: Record<string, { sku: string; dimensions: string; category: string | null; description: string }>;
};

export function ProductMultiVariantForm({ existingBaseNames = [], colors = [], sharedByBaseName = {} }: Props) {
  // ... existing state
  const [isLocked, setIsLocked] = useState(false);
  const watchedBaseName = watch("baseName");

  useEffect(() => {
    const shared = sharedByBaseName[watchedBaseName?.trim() ?? ""];
    if (shared) {
      setValue("sku", shared.sku);
      setValue("dimensions", shared.dimensions);
      setValue("category", shared.category);
      setValue("description", shared.description);
      setIsLocked(true);
    } else {
      setIsLocked(false);
    }
  }, [watchedBaseName, sharedByBaseName, setValue]);
```

Add a notice and the `readOnly` prop to the four fields when `isLocked`:

```tsx
{isLocked && (
  <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex items-center justify-between gap-4">
    <span>
      Using shared model data from existing variants. To edit, unlock — but changes won't propagate to other variants.
    </span>
    <button type="button" className="underline font-medium" onClick={() => setIsLocked(false)}>
      Unlock
    </button>
  </div>
)}
```

Pass `readOnly={isLocked}` (and visual `bg-muted cursor-not-allowed`) to `sku`, `dimensions`, `description`, `category` inputs.

- [ ] **Step 3: Smoke test in dev**

Run: `pnpm dev`
1. Open `/admin/dashboard/products/new`.
2. Type an existing model name (datalist suggestion). Observe SKU/dimensions/category/description auto-fill and lock.
3. Type a brand-new model name. Observe fields stay empty and unlocked.

- [ ] **Step 4: Commit**

```bash
git add app/admin/dashboard/products/new/page.tsx components/admin/product-multi-variant-form.tsx
git commit -m "feat(admin): auto-sync shared model fields when baseName matches existing"
```

---

## Task 2.3: Server-side consistency guard in `createProductVariants`

**Files:**
- Modify: `services/product.service.ts`
- Modify: `services/product.service.test.ts`

- [ ] **Step 1: Add failing test**

```ts
it("rejects when baseName exists with different sku/dimensions", async () => {
  vi.mocked(productRepo.getVariantsByBaseName).mockResolvedValue([
    { baseName: "Athena", sku: "ORIG", dimensions: "30", category: "Totes", description: "d" } as never,
  ]);
  const f = new File(["x"], "x.webp");
  await expect(
    createProductVariants({
      baseName: "Athena", sku: "DIFFERENT", dimensions: "999", category: "Totes", description: "d",
      variants: [{ color: "Gray", price: 1, stock: 1, images: [f] }],
    })
  ).rejects.toThrow(/does not match existing/i);
});
```

- [ ] **Step 2: Add the guard in `createProductVariants` before the variants loop**

```ts
const existing = await productRepo.getVariantsByBaseName(input.baseName.trim());
if (existing.length > 0) {
  const first = existing[0];
  const mismatch: string[] = [];
  if (first.sku !== input.sku) mismatch.push("sku");
  if (first.dimensions !== input.dimensions) mismatch.push("dimensions");
  if ((first.category ?? null) !== (input.category ?? null)) mismatch.push("category");
  if (first.description !== input.description) mismatch.push("description");
  if (mismatch.length > 0) {
    throw new AppError(
      `Submitted model data does not match existing variants of "${input.baseName}" (${mismatch.join(", ")}).`,
      400,
      "VALIDATION_ERROR"
    );
  }
  // Also block duplicate colors against existing
  for (const v of input.variants) {
    if (existing.some(e => e.color.toLowerCase() === v.color.trim().toLowerCase())) {
      throw new AppError(`Color "${v.color}" already exists for model "${input.baseName}".`, 400, "VALIDATION_ERROR");
    }
  }
}
```

- [ ] **Step 3: Verify tests PASS**

Run: `pnpm test services/product.service.test.ts`

- [ ] **Step 4: Commit**

```bash
git add services/product.service.ts services/product.service.test.ts
git commit -m "feat(product): guard consistency when baseName already exists"
```

---

# PHASE 3 — Shallow Routing for PDP Color Swap (MEDIUM)

**Outcome:** Clicking a color swatch on `/product/[slug]` swaps the product data in place (images, price, stock, description) and updates the URL via `history.replaceState`, no full page reload.

## Task 3.1: Pre-fetch full Product[] for every variant of the model

**Files:**
- Modify: `app/(customer)/product/[slug]/page.tsx`
- Modify: `components/product/product-detail-client.tsx`

- [ ] **Step 1: Change server page to pass the full variant Product array**

Replace the current `getVariantsByBaseName` + `groupProductsByBaseName` pattern. The repo function `getVariantsByBaseName` already returns `Product[]` (full rows); the stripping happens in `groupProductsByBaseName`. Just pass the raw array:

```tsx
const allVariants = await getVariantsByBaseName(product.baseName);
// ...
<ProductDetailClient
  product={product}
  allVariants={allVariants}
  recommendedProducts={recommendedProducts}
  colorMap={colorMap}
/>
```

Drop the `colorVariants` prop in favor of `allVariants` (full Product objects).

- [ ] **Step 2: Update the client component props + state**

In `components/product/product-detail-client.tsx`:

```tsx
interface ProductDetailClientProps {
  product: Product;
  allVariants: Product[];
  recommendedProducts: Product[];
  colorMap?: Record<string, string>;
}

export function ProductDetailClient({ product, allVariants, recommendedProducts, colorMap }: ProductDetailClientProps) {
  const [activeVariant, setActiveVariant] = useState<Product>(product);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  // ... other state
```

Replace every usage of `product.X` inside the render with `activeVariant.X`. Keep the initial `product` only to seed state.

- [ ] **Step 3: Swap variant handler with `history.replaceState`**

Replace the `<Link>` swatch with a `<button>`:

```tsx
const handleColorSwap = useCallback((next: Product) => {
  setActiveVariant(next);
  setSelectedImageIdx(0);
  window.history.replaceState(null, "", `/product/${next.slug}`);
}, []);
```

Swatch markup:

```tsx
{allVariants.map((v) => {
  const isActive = v.slug === activeVariant.slug;
  const hex = colorMap ? (colorMap[v.color] ?? "#d4c4b7") : colorToHex(v.color);
  const isDark = hex < "#888888";
  return (
    <button
      key={v.id}
      type="button"
      title={v.color}
      aria-label={v.color}
      aria-pressed={isActive}
      onClick={() => handleColorSwap(v)}
      className={`h-8 w-8 rounded-full border border-gray-300 flex items-center justify-center transition-all shrink-0 ${
        isActive ? "ring-2 ring-offset-2 ring-foreground" : "hover:scale-110"
      }`}
      style={{ backgroundColor: hex }}
    >
      {isActive && <Check className={`w-4 h-4 ${isDark ? "text-white" : "text-black"}`} />}
    </button>
  );
})}
```

Also update `handleAddToBag`, cart context nav (`setProductInfo`), and JSON-LD metadata to use `activeVariant`.

- [ ] **Step 4: Smoke test**

Run: `pnpm dev`
1. Open `/product/<any-slug>`.
2. Click different color swatches. Images, price, URL update without reload.
3. Reload page mid-swap — lands on the new slug fine.
4. Use browser back button — navigates away (expected; we use replaceState, so color swaps don't add history entries).

- [ ] **Step 5: Commit**

```bash
git add app/(customer)/product/[slug]/page.tsx components/product/product-detail-client.tsx
git commit -m "feat(pdp): swap color variants in place without full navigation"
```

---

## Task 3.2: Update Playwright test for new color swap behavior

**Files:**
- Modify: `tests/e2e/storefront-smoke.spec.ts` (or whichever existing PDP spec covers this)

- [ ] **Step 1: Grep for existing assertion about color variant navigation**

Run: `grep -rn "color" tests/e2e/ | grep -i variant`
Identify the spec that asserts clicking swatch navigates to a new URL.

- [ ] **Step 2: Update the assertion**

If a spec currently does `expect(page).toHaveURL(/new-slug/)` after click with full navigation, change to:

```ts
await page.locator('button[aria-label="Black"]').click();
await expect(page).toHaveURL(/\/product\/.*-black/);
// no full reload: heading is already mounted
await expect(page.locator("h1")).toContainText("Black");
```

- [ ] **Step 3: Run the affected spec**

Run: `pnpm exec playwright test tests/e2e/<spec>.spec.ts`

- [ ] **Step 4: Commit**

```bash
git add tests/e2e/<spec>.spec.ts
git commit -m "test(e2e): update PDP color swap assertions for shallow routing"
```

---

# PHASE 4 — JSON-LD ProductGroup + hasVariant (LOW)

**Outcome:** PDP emits `ProductGroup` structured data that includes every color variant, so Google understands the variant relationship and the duplicate-content risk drops.

## Task 4.1: Build structured-data helper

**Files:**
- Create: `lib/structured-data.ts`
- Test: `lib/structured-data.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { buildProductGroupJsonLd } from "./structured-data";
import type { Product } from "@/lib/types";

const mk = (over: Partial<Product>): Product => ({
  id: "id", name: "Athena Gray", baseName: "Athena", slug: "athena-gray",
  sku: "Y2001", color: "Gray", dimensions: "30", description: "d", price: 100,
  stock: 5, images: ["https://x/1.webp"], category: "Totes", is_archived: false,
  createdAt: "", updatedAt: "", ...over,
});

describe("buildProductGroupJsonLd", () => {
  it("produces ProductGroup with one hasVariant per product", () => {
    const variants = [mk({}), mk({ name: "Athena Black", slug: "athena-black", color: "Black" })];
    const ld = buildProductGroupJsonLd(variants, "https://example.com");
    expect(ld["@type"]).toBe("ProductGroup");
    expect(ld.productGroupID).toBe("Y2001");
    expect(ld.variesBy).toEqual(["color"]);
    expect(ld.hasVariant).toHaveLength(2);
    expect(ld.hasVariant[0]["@type"]).toBe("Product");
    expect(ld.hasVariant[0].color).toBe("Gray");
    expect(ld.hasVariant[0].offers.url).toBe("https://example.com/product/athena-gray");
  });
});
```

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement the helper**

```ts
// lib/structured-data.ts
import type { Product } from "./types";

export function buildProductGroupJsonLd(variants: Product[], siteUrl: string) {
  if (variants.length === 0) return null;
  const first = variants[0];
  return {
    "@context": "https://schema.org",
    "@type": "ProductGroup",
    "name": first.baseName,
    "productGroupID": first.sku,
    "description": first.description,
    "brand": { "@type": "Brand", "name": "MOEMA" },
    "variesBy": ["color"],
    "hasVariant": variants.map((v) => ({
      "@type": "Product",
      "name": v.name,
      "sku": v.sku,
      "color": v.color,
      "image": v.images,
      "offers": {
        "@type": "Offer",
        "priceCurrency": "IDR",
        "price": v.price,
        "availability": v.stock > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
        "url": `${siteUrl}/product/${v.slug}`,
      },
    })),
  };
}
```

- [ ] **Step 4: Tests PASS. Commit.**

```bash
git add lib/structured-data.ts lib/structured-data.test.ts
git commit -m "feat(seo): structured data helper for ProductGroup with variants"
```

---

## Task 4.2: Swap PDP JSON-LD to ProductGroup

**Files:**
- Modify: `app/(customer)/product/[slug]/page.tsx`

- [ ] **Step 1: Replace the inline `jsonLd` object with the helper**

```tsx
import { buildProductGroupJsonLd } from "@/lib/structured-data";
// ...
const jsonLd = buildProductGroupJsonLd(allVariants, siteConfig.url);
```

Keep the `<script type="application/ld+json">` tag as-is.

- [ ] **Step 2: Validate output manually**

Run: `pnpm dev` and open a PDP. View source, copy the JSON-LD, paste into https://validator.schema.org — confirm no errors.

- [ ] **Step 3: Commit**

```bash
git add app/(customer)/product/[slug]/page.tsx
git commit -m "feat(seo): emit ProductGroup JSON-LD with variant relationships"
```

---

# PHASE 5 — SKU Per Variant (LOW)

**Outcome:** Each DB row has a unique SKU like `Y2001-GRY`, derived from model SKU + color code. Existing rows are migrated via a one-shot script.

## Task 5.1: Color-to-SKU-suffix helper

**Files:**
- Create: `lib/sku.ts`
- Test: `lib/sku.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { buildVariantSku, colorToSkuSuffix } from "./sku";

describe("colorToSkuSuffix", () => {
  it("uppercases and takes first 3 letters of single word", () => {
    expect(colorToSkuSuffix("Gray")).toBe("GRY");
    expect(colorToSkuSuffix("Black")).toBe("BLK");
  });
  it("takes initials of multi-word colors", () => {
    expect(colorToSkuSuffix("Pine Brown")).toBe("PB");
    expect(colorToSkuSuffix("Dark Olive Green")).toBe("DOG");
  });
  it("strips non-letters", () => {
    expect(colorToSkuSuffix("Rose #1")).toBe("ROS");
  });
});

describe("buildVariantSku", () => {
  it("joins modelSku and suffix with a hyphen", () => {
    expect(buildVariantSku("Y2001", "Gray")).toBe("Y2001-GRY");
  });
});
```

- [ ] **Step 2: Implement**

```ts
// lib/sku.ts
export function colorToSkuSuffix(color: string): string {
  const cleaned = color.replace(/[^a-zA-Z\s]/g, "").trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return "XXX";
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words.map(w => w[0]).join("").toUpperCase();
}

export function buildVariantSku(modelSku: string, color: string): string {
  return `${modelSku}-${colorToSkuSuffix(color)}`;
}
```

- [ ] **Step 3: Tests PASS. Commit.**

```bash
git add lib/sku.ts lib/sku.test.ts
git commit -m "feat(sku): helpers for deriving per-variant SKU suffix from color"
```

---

## Task 5.2: Apply `buildVariantSku` in `createProductVariants`

**Files:**
- Modify: `services/product.service.ts`
- Modify: `services/product.service.test.ts`

- [ ] **Step 1: Write failing test**

```ts
it("suffixes sku with color code for each variant", async () => {
  const f = new File(["x"], "x.webp");
  vi.mocked(productRepo.getVariantsByBaseName).mockResolvedValue([]);
  await createProductVariants({
    baseName: "Athena", sku: "Y2001", dimensions: "x", category: null, description: "d",
    variants: [
      { color: "Gray", price: 1, stock: 1, images: [f] },
      { color: "Black", price: 1, stock: 1, images: [f] },
    ],
  });
  const calls = vi.mocked(productRepo.createProduct).mock.calls;
  expect(calls[0][0].sku).toBe("Y2001-GRY");
  expect(calls[1][0].sku).toBe("Y2001-BLK");
});
```

- [ ] **Step 2: Update `createProductVariants` to pass the per-variant sku**

```ts
import { buildVariantSku } from "@/lib/sku";
// ... inside the variants loop, right before normalized = ensurePublicProductShape(...)
const variantSku = buildVariantSku(input.sku, v.color);
// ... then pass variantSku instead of input.sku:
const normalized = ensurePublicProductShape({
  name: `${input.baseName} ${v.color}`,
  baseName: input.baseName,
  sku: variantSku,
  // ...
});
```

And propagate to the `productRepo.createProduct` call so `sku: normalized.sku` uses the suffixed value.

Also update the consistency guard in Task 2.3 — the "model SKU" for comparison is still `input.sku` (the root). Easiest path: store the root on the first existing variant as the prefix. Given existing variant SKUs will be `Y2001-GRY`, strip the suffix:

```ts
const modelSkuFromExisting = first.sku.split("-")[0];
if (modelSkuFromExisting !== input.sku) mismatch.push("sku");
```

- [ ] **Step 3: Tests PASS. Commit.**

```bash
git add services/product.service.ts services/product.service.test.ts
git commit -m "feat(sku): auto-suffix variant SKU with color code"
```

---

## Task 5.3: Migration script for existing rows

**Files:**
- Create: `scripts/backfill-variant-skus.ts`

- [ ] **Step 1: Write the script**

```ts
// scripts/backfill-variant-skus.ts
// Run with: pnpm exec tsx scripts/backfill-variant-skus.ts
import { createClient } from "@supabase/supabase-js";
import { buildVariantSku } from "@/lib/sku";

async function main() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
  const { data, error } = await supabase.from("Product").select("id, sku, color");
  if (error) throw error;

  let updated = 0;
  for (const row of data!) {
    if (row.sku.includes("-")) continue; // already suffixed
    const next = buildVariantSku(row.sku, row.color);
    const { error: upErr } = await supabase.from("Product").update({ sku: next }).eq("id", row.id);
    if (upErr) {
      console.error(`Failed ${row.id}:`, upErr.message);
      continue;
    }
    updated++;
    console.log(`${row.sku} → ${next}`);
  }
  console.log(`\nDone. Updated ${updated} rows.`);
}

main().catch(e => { console.error(e); process.exit(1); });
```

- [ ] **Step 2: Dry-run locally against staging**

Run: `pnpm exec tsx scripts/backfill-variant-skus.ts`
Review console output. Spot check a few rows in Supabase dashboard.

- [ ] **Step 3: Commit**

```bash
git add scripts/backfill-variant-skus.ts
git commit -m "chore(sku): backfill script for existing variant SKUs"
```

- [ ] **Step 4 (manual): Run on production**

After PR merges and deploy, run the same script against the production `SUPABASE_SERVICE_ROLE_KEY`. This is a destructive-ish write — run once, verify, document in release notes.

---

# Final self-review (run by the author)

- [ ] Every task has concrete code, no placeholders.
- [ ] Types match across tasks (`CreateProductVariantsInput` fields consistent everywhere).
- [ ] Each phase ships independently (Phase 3 can go out before Phase 2 if needed).
- [ ] Existing `ProductForm` (single-variant) stays untouched — edit page still works.
- [ ] Both vitest unit and playwright e2e coverage added for Phase 1.

---

# Out of scope (deferred)

- Per-variant description overrides (currently shared).
- Bulk edit of all variants of a model in one view.
- Variant-level archive (only whole-row archive exists).
- Image reordering UX (inherits current form behavior).
