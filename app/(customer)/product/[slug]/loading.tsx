import Link from "next/link";
import {
  loadingColorMap,
  productDetailLoadingProduct,
  productDetailLoadingRecommendations,
  productDetailLoadingVariants,
} from "@/components/product/loading-placeholders";
import { ProductDetailClient } from "@/components/product/product-detail-client";
import { PhantomSkeleton } from "@/components/ui/phantom-skeleton";

export default function ProductDetailLoading() {
  return (
    <PhantomSkeleton loading-label="Memuat detail produk">
      <div className="container pt-12 pb-24">
        <div className="mb-12 text-[10px] text-muted-foreground uppercase tracking-[0.3em] flex items-center gap-4 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          <Link href="/" className="hover:text-foreground transition-colors shrink-0">Atelier</Link>
          <span className="text-muted-foreground/30 shrink-0">/</span>
          <Link href="/catalog" className="hover:text-foreground transition-colors shrink-0">Collection</Link>
          <span className="text-muted-foreground/30 shrink-0">/</span>
          <span className="text-foreground font-bold truncate min-w-0">
            {productDetailLoadingProduct.name}
          </span>
        </div>

        <ProductDetailClient
          product={productDetailLoadingProduct}
          recommendedProducts={productDetailLoadingRecommendations}
          allVariants={productDetailLoadingVariants}
          colorMap={loadingColorMap}
        />
      </div>
    </PhantomSkeleton>
  );
}
