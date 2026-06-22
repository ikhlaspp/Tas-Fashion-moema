import { Product } from "@/lib/types";
import { siteConfig } from "@/lib/site-config";

interface ProductGroupJsonLd {
  "@context": "https://schema.org";
  "@type": "ProductGroup";
  name: string;
  description: string;
  brand: { "@type": "Brand"; name: string };
  url: string;
  hasVariant: {
    "@type": "Product";
    name: string;
    sku: string;
    color: string;
    image: string[];
    offers: {
      "@type": "Offer";
      priceCurrency: "IDR";
      price: number;
      availability: string;
      url: string;
    };
  }[];
}

export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function buildProductGroupJsonLd(
  canonical: Product,
  allVariants: Product[]
): ProductGroupJsonLd {
  const variants = allVariants.length > 0 ? allVariants : [canonical];

  return {
    "@context": "https://schema.org",
    "@type": "ProductGroup",
    name: canonical.baseName,
    description: canonical.description,
    brand: { "@type": "Brand", name: "MOEMA" },
    url: `${siteConfig.url}/product/${canonical.slug}`,
    hasVariant: variants.map((v) => ({
      "@type": "Product",
      name: v.name,
      sku: v.sku,
      color: v.color,
      image: v.images,
      offers: {
        "@type": "Offer",
        priceCurrency: "IDR",
        price: v.price,
        availability:
          v.stock > 0
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
        url: `${siteConfig.url}/product/${v.slug}`,
      },
    })),
  };
}
