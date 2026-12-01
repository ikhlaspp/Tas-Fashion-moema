import type { Metadata } from "next";
import { getAllProducts } from "@/services/database/product.repository";
import { getAllColors, colorsToMap } from "@/services/database/color.repository";
import { groupProductsByBaseName } from "@/lib/product-utils";
import { loadSearchParams } from "./search-params";
import { CatalogContent } from "@/components/product/catalog-content";

export const metadata: Metadata = {
  title: "Koleksi",
  description:
    "Jelajahi koleksi tas MOEMA dengan pilihan model dan warna untuk aktivitas Anda.",
  alternates: {
    canonical: "/catalog",
  },
  openGraph: {
    title: "Koleksi MOEMA",
    description:
      "Jelajahi koleksi tas MOEMA dengan pilihan model dan warna untuk aktivitas Anda.",
    url: "/catalog",
  },
};

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { category, sort, search, minPrice, maxPrice } = await loadSearchParams.parse(searchParams);

  const [products, colors] = await Promise.all([
    getAllProducts({
      search: search || undefined,
      category: category || undefined,
      minPrice: minPrice ?? undefined,
      maxPrice: maxPrice ?? undefined,
      sort: (sort === 'price_asc' || sort === 'price_desc' || sort === 'newest') ? sort : undefined,
    }),
    getAllColors(),
  ]);

  const productGroups = groupProductsByBaseName(products);
  const colorMap = colorsToMap(colors);

  return <CatalogContent productGroups={productGroups} colorMap={colorMap} />;
}
