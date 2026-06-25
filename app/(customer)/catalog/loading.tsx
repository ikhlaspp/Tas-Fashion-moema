import { catalogLoadingProductGroups, loadingColorMap } from "@/components/product/loading-placeholders";
import { CatalogContent } from "@/components/product/catalog-content";
import { PhantomSkeleton } from "@/components/ui/phantom-skeleton";

export default function CatalogLoading() {
  return (
    <PhantomSkeleton loading-label="Memuat katalog produk">
      <CatalogContent
        productGroups={catalogLoadingProductGroups}
        colorMap={loadingColorMap}
      />
    </PhantomSkeleton>
  );
}
