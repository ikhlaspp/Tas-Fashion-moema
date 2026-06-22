import { describe, it, expect } from "vitest";
import { buildProductGroupJsonLd, serializeJsonLd } from "@/lib/structured-data";
import { Product } from "@/lib/types";

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: "1",
    name: "Joanna Gray",
    baseName: "Joanna",
    slug: "joanna-gray",
    sku: "Y1886-GRY",
    color: "Gray",
    dimensions: "30 cm x 20 cm",
    description: "A premium tote bag.",
    price: 1500000,
    stock: 3,
    images: ["https://example.com/gray.jpg"],
    category: "Totes",
    is_archived: false,
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("buildProductGroupJsonLd", () => {
  it("returns a ProductGroup with the correct @type and name", () => {
    const canonical = makeProduct();
    const result = buildProductGroupJsonLd(canonical, [canonical]);

    expect(result["@type"]).toBe("ProductGroup");
    expect(result.name).toBe("Joanna");
    expect(result.description).toBe("A premium tote bag.");
    expect(result.brand).toEqual({ "@type": "Brand", name: "MOEMA" });
  });

  it("includes one hasVariant entry per variant", () => {
    const v1 = makeProduct({ id: "1", name: "Joanna Gray", slug: "joanna-gray", color: "Gray", sku: "Y1886-GRY" });
    const v2 = makeProduct({ id: "2", name: "Joanna Black", slug: "joanna-black", color: "Black", sku: "Y1886-BLK" });

    const result = buildProductGroupJsonLd(v1, [v1, v2]);

    expect(result.hasVariant).toHaveLength(2);
    expect(result.hasVariant[0].color).toBe("Gray");
    expect(result.hasVariant[1].color).toBe("Black");
  });

  it("marks out-of-stock variants correctly", () => {
    const inStock = makeProduct({ stock: 5 });
    const outOfStock = makeProduct({ id: "2", slug: "joanna-black", stock: 0, color: "Black" });

    const result = buildProductGroupJsonLd(inStock, [inStock, outOfStock]);

    expect(result.hasVariant[0].offers.availability).toBe("https://schema.org/InStock");
    expect(result.hasVariant[1].offers.availability).toBe("https://schema.org/OutOfStock");
  });

  it("falls back to [canonical] when allVariants is empty", () => {
    const canonical = makeProduct();
    const result = buildProductGroupJsonLd(canonical, []);

    expect(result.hasVariant).toHaveLength(1);
    expect(result.hasVariant[0].color).toBe("Gray");
  });

  it("sets the canonical URL from the canonical product slug", () => {
    const canonical = makeProduct({ slug: "joanna-gray" });
    const result = buildProductGroupJsonLd(canonical, [canonical]);

    expect(result.url).toMatch(/\/product\/joanna-gray$/);
  });

  it("includes priceCurrency IDR and correct price on each variant offer", () => {
    const v = makeProduct({ price: 1800000 });
    const result = buildProductGroupJsonLd(v, [v]);

    expect(result.hasVariant[0].offers.priceCurrency).toBe("IDR");
    expect(result.hasVariant[0].offers.price).toBe(1800000);
  });
});

describe("serializeJsonLd", () => {
  it("escapes script-closing markup from database content", () => {
    const serialized = serializeJsonLd({ name: "</script><script>alert(1)</script>" });

    expect(serialized).not.toContain("<");
    expect(serialized).toContain("\\u003c/script>");
  });
});
