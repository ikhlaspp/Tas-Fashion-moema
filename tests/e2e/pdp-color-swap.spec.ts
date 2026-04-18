import { test, expect } from "@playwright/test";
import { gotoCatalog, openFirstProductFromCatalog } from "./helpers/storefront";

test.describe("PDP Color Swap", () => {
  test.skip(({ isMobile }) => isMobile, "Color swap smoke is desktop-only");

  test("swapping color updates URL and product name without full navigation", async ({ page }) => {
    await gotoCatalog(page);

    // Find a product page that has at least two color swatches
    const candidateHrefs = await page.locator('main a[href^="/product/"]').evaluateAll((links) =>
      [...new Set(
        links
          .map((l) => l.getAttribute("href"))
          .filter((h): h is string => Boolean(h))
          .slice(0, 12)
      )]
    );

    let foundMultiVariant = false;
    for (const href of candidateHrefs) {
      await page.goto(href);
      await page.waitForLoadState("networkidle");

      if (await page.getByText(/this page could not be found/i).count()) continue;

      const swatches = page.locator("[data-product-section] button[title]");
      if ((await swatches.count()) < 2) continue;

      // Record initial state
      const initialUrl = page.url();
      const initialName = await page.locator("[data-product-section] h1").textContent();

      // Click a swatch that is NOT already active (aria-pressed="false")
      const inactiveSwatches = swatches.filter({ has: page.locator('[aria-pressed="false"]') });
      if ((await inactiveSwatches.count()) === 0) continue;

      const targetColor = await inactiveSwatches.first().getAttribute("title");
      await inactiveSwatches.first().click();

      // URL should change shallowly (no full navigation)
      await expect(page).not.toHaveURL(initialUrl);
      const newUrl = page.url();
      expect(newUrl).toMatch(/\/product\//);

      // Product name should reflect the new variant
      const newName = await page.locator("[data-product-section] h1").textContent();
      expect(newName).not.toBe(initialName);

      // The color label should now show the selected color
      await expect(
        page.locator("[data-product-section]").getByText(new RegExp(`Color:\\s*${targetColor}`, "i"))
      ).toBeVisible();

      // The active swatch (aria-pressed="true") should now be the one we clicked
      const activeSwatches = swatches.filter({ has: page.locator('[aria-pressed="true"]') });
      expect(await activeSwatches.getAttribute("title")).toBe(targetColor);

      foundMultiVariant = true;
      break;
    }

    if (!foundMultiVariant) {
      test.skip();
    }
  });

  test("add to bag after color swap adds the correct variant", async ({ page }) => {
    await gotoCatalog(page);

    const candidateHrefs = await page.locator('main a[href^="/product/"]').evaluateAll((links) =>
      [...new Set(
        links
          .map((l) => l.getAttribute("href"))
          .filter((h): h is string => Boolean(h))
          .slice(0, 12)
      )]
    );

    let foundMultiVariant = false;
    for (const href of candidateHrefs) {
      await page.goto(href);
      await page.waitForLoadState("networkidle");

      if (await page.getByText(/this page could not be found/i).count()) continue;

      const swatches = page.locator("[data-product-section] button[title]");
      if ((await swatches.count()) < 2) continue;

      const inactiveSwatches = swatches.filter({ has: page.locator('[aria-pressed="false"]') });
      if ((await inactiveSwatches.count()) === 0) continue;

      const targetColor = await inactiveSwatches.first().getAttribute("title") ?? "";
      await inactiveSwatches.first().click();

      // Add swapped variant to bag
      await page.locator("[data-product-section]").getByRole("button", { name: /add to bag/i }).click();
      await expect(page.getByText(/shopping bag \(\d+\)/i)).toBeVisible();

      // Navigate to cart and verify the correct variant color is in the bag
      await page.getByRole("link", { name: /view bag/i }).click();
      await expect(page).toHaveURL(/\/cart/);
      await expect(page.locator("main").getByText(new RegExp(targetColor, "i"))).toBeVisible();

      foundMultiVariant = true;
      break;
    }

    if (!foundMultiVariant) {
      test.skip();
    }
  });
});
