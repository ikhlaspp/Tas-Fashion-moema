import type { Product, ProductGroup } from "@/lib/types";

const PLACEHOLDER_IMAGE = "/placeholder-bag.jpg";

export const loadingColorMap: Record<string, string> = {
  Black: "#111111",
  Ivory: "#f4efe7",
  Olive: "#89801d",
  Taupe: "#9b9187",
};

export const catalogLoadingProductGroups: ProductGroup[] = Array.from(
  { length: 8 },
  (_, index) => {
    const baseName = `MOEMA Signature ${index + 1}`;

    return {
      baseName,
      category: "Totes",
      variants: [
        {
          id: `catalog-loading-${index}-black`,
          slug: `catalog-loading-${index}-black`,
          color: "Black",
          price: 1290000 + index * 50000,
          images: [PLACEHOLDER_IMAGE, PLACEHOLDER_IMAGE],
          stock: 1,
        },
        {
          id: `catalog-loading-${index}-ivory`,
          slug: `catalog-loading-${index}-ivory`,
          color: "Ivory",
          price: 1290000 + index * 50000,
          images: [PLACEHOLDER_IMAGE, PLACEHOLDER_IMAGE],
          stock: 1,
        },
      ],
    };
  },
);

export const productDetailLoadingProduct: Product = {
  id: "product-detail-loading",
  name: "MOEMA Signature Tote",
  baseName: "MOEMA Signature",
  slug: "product-detail-loading",
  sku: "MOEMA-LOADING",
  color: "Black",
  dimensions: "32 cm x 24 cm x 12 cm",
  description:
    "A refined everyday bag with a structured silhouette, considered proportions, and polished finishing.",
  price: 1890000,
  stock: 1,
  images: [PLACEHOLDER_IMAGE, PLACEHOLDER_IMAGE, PLACEHOLDER_IMAGE],
  category: "Totes",
  is_archived: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

export const productDetailLoadingVariants: Product[] = [
  productDetailLoadingProduct,
  {
    ...productDetailLoadingProduct,
    id: "product-detail-loading-ivory",
    slug: "product-detail-loading-ivory",
    name: "MOEMA Signature Ivory",
    color: "Ivory",
  },
  {
    ...productDetailLoadingProduct,
    id: "product-detail-loading-taupe",
    slug: "product-detail-loading-taupe",
    name: "MOEMA Signature Taupe",
    color: "Taupe",
  },
];

export const productDetailLoadingRecommendations: Product[] = Array.from(
  { length: 6 },
  (_, index) => ({
    ...productDetailLoadingProduct,
    id: `product-recommendation-loading-${index}`,
    slug: `product-recommendation-loading-${index}`,
    name: `MOEMA Edit ${index + 1}`,
    baseName: `MOEMA Edit ${index + 1}`,
    price: 1490000 + index * 75000,
  }),
);
