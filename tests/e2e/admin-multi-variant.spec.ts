import { expect, test } from "@playwright/test";
import path from "node:path";
import { createQaSuffix, goToAdminSection, loginAsAdmin, productRow } from "./helpers/admin";
import { cleanupQaProductByBaseName } from "./helpers/qa-cleanup";

const placeholderImagePath = path.resolve(process.cwd(), "public/placeholder-bag.jpg");

test.describe("Admin Multi-Variant Product Upload", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(({ isMobile }) => isMobile, "Admin multi-variant smoke is desktop-only");

  test("admin can create a model with two color variants in one submit", async ({ page }) => {
    test.slow();

    const suffix = createQaSuffix();
    const baseName = `QA Product ${suffix}`;
    const sku = `QA-MV-${suffix}`;

    try {
      await loginAsAdmin(page);
      await goToAdminSection(page, "Products");

      await page.getByRole("link", { name: /add product/i }).click();
      await expect(page.getByRole("heading", { name: /create new product/i })).toBeVisible();

      // --- Fill shared model info ---
      await page.getByLabel(/model name/i).fill(baseName);
      await page.getByLabel(/sku/i).fill(sku);
      await page.getByLabel(/dimensions/i).fill("30 cm x 20 cm");
      await page.getByLabel(/category/i).selectOption("Totes");
      await page.getByLabel(/product description/i).fill(`QA multi-variant product ${suffix}`);

      // --- Variant 1: first available color ---
      const firstColorButton = page.locator("button[title]").first();
      const color1 = await firstColorButton.getAttribute("title");
      if (!color1) throw new Error("No color options found for variant 1");
      await firstColorButton.click();

      await page.locator('input[name="variants.0.price"]').fill("1500000");
      await page.locator('input[name="variants.0.stock"]').fill("5");

      // Upload image for variant 1
      await page.locator('input[type="file"]').first().setInputFiles(placeholderImagePath);
      // Wait for compression to finish (spinner disappears, image thumb appears)
      await expect(page.locator(`img[alt="Variant 1 image 1"]`)).toBeVisible({ timeout: 15000 });

      // --- Add variant 2 ---
      await page.getByRole("button", { name: /add color/i }).click();
      await expect(page.getByText(/variant 2/i)).toBeVisible();

      // Pick a different color for variant 2 (second color button in the second variant row)
      // The second variant's color swatches are inside a container with "Variant 2" heading
      const variant2Section = page.locator("section").last();
      // The second set of color buttons appears after "Add color" — pick one that isn't color1
      const allColorButtons = page.locator("button[title]");
      const count = await allColorButtons.count();
      let color2: string | null = null;
      for (let i = 0; i < count; i++) {
        const title = await allColorButtons.nth(i).getAttribute("title");
        if (title && title !== color1) {
          color2 = title;
          await allColorButtons.nth(i).click();
          break;
        }
      }
      if (!color2) throw new Error("No second color available for variant 2");

      await page.locator('input[name="variants.1.price"]').fill("1500000");
      await page.locator('input[name="variants.1.stock"]').fill("3");

      // Upload image for variant 2
      await page.locator('input[type="file"]').nth(1).setInputFiles(placeholderImagePath);
      await expect(page.locator(`img[alt="Variant 2 image 1"]`)).toBeVisible({ timeout: 15000 });

      // --- Submit ---
      await page.getByRole("button", { name: /create 2 variants/i }).click();
      await expect(page).toHaveURL(/\/admin\/dashboard\/products$/, { timeout: 30000 });

      // --- Verify both variants appear in the product list ---
      const productName1 = `${baseName} ${color1}`;
      const productName2 = `${baseName} ${color2}`;

      await page.getByPlaceholder(/search products/i).fill(baseName);

      await expect(productRow(page, productName1)).toBeVisible({ timeout: 20000 });
      await expect(productRow(page, productName2)).toBeVisible({ timeout: 20000 });
    } finally {
      await cleanupQaProductByBaseName(baseName);
    }
  });

  test("form shows validation error when no images uploaded for a variant", async ({ page }) => {
    const suffix = createQaSuffix();
    const baseName = `QA Product ${suffix}`;

    try {
      await loginAsAdmin(page);
      await goToAdminSection(page, "Products");
      await page.getByRole("link", { name: /add product/i }).click();

      await page.getByLabel(/model name/i).fill(baseName);
      await page.getByLabel(/sku/i).fill(`QA-${suffix}`);
      await page.getByLabel(/dimensions/i).fill("30 cm x 20 cm");
      await page.getByLabel(/product description/i).fill("Test");

      // Select a color but skip image upload
      await page.locator("button[title]").first().click();
      await page.locator('input[name="variants.0.price"]').fill("1500000");
      await page.locator('input[name="variants.0.stock"]').fill("1");

      await page.getByRole("button", { name: /create 1 variant/i }).click();

      // Expect a client-side error message about missing images
      await expect(page.getByText(/needs at least one image/i)).toBeVisible({ timeout: 5000 });
    } finally {
      await cleanupQaProductByBaseName(baseName);
    }
  });
});
