"use client";
import { displayLabel } from "@/lib/display-labels";

import { useState, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Check, Heart, Share2, X, ChevronLeft, ChevronRight } from "lucide-react";
import { useCart } from "@/context/cart-context";
import { useProductNav } from "@/features/products/ProductNavProvider";
import { Product } from "@/lib/types";
import { colorToHex } from "@/lib/color-map";

interface ProductDetailClientProps {
  product: Product;
  allVariants: Product[];
  recommendedProducts: Product[];
  colorMap?: Record<string, string>;
}

export function ProductDetailClient({ product, recommendedProducts, allVariants, colorMap }: ProductDetailClientProps) {
  const [activeVariant, setActiveVariant] = useState<Product>(product);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const { addItem } = useCart();
  const { setProductInfo, setIsInRecommendationSection, isInRecommendationSection } = useProductNav();
  const recommendationRef = useRef<HTMLDivElement>(null);
  const carouselRef = useRef<HTMLDivElement>(null);
  const mainCtaRef = useRef<HTMLButtonElement>(null);
  const [isMainCtaHidden, setIsMainCtaHidden] = useState(false);

  // Register product info in nav context — updates when active variant changes
  useEffect(() => {
    setProductInfo({
      id: activeVariant.id,
      name: activeVariant.name,
      price: activeVariant.price,
      image: activeVariant.images && activeVariant.images.length > 0 ? activeVariant.images[0] : "/placeholder-bag.jpg",
      slug: activeVariant.slug,
      color: activeVariant.color,
    });
    return () => setProductInfo(null);
  }, [activeVariant, setProductInfo]);

  // IntersectionObserver for recommendation section
  useEffect(() => {
    const el = recommendationRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInRecommendationSection(entry.isIntersecting);
      },
      { threshold: 0.1 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      setIsInRecommendationSection(false);
    };
  }, [setIsInRecommendationSection]);

  // Track if main CTA is out of view for sticky mobile bar
  useEffect(() => {
    const el = mainCtaRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsMainCtaHidden(!entry.isIntersecting);
      },
      { threshold: 0 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleColorSwap = useCallback((next: Product) => {
    setActiveVariant(next);
    setSelectedImageIdx(0);
    window.history.replaceState(null, "", `/product/${next.slug}`);
  }, []);

  const handleAddToBag = () => {
    addItem({
      id: activeVariant.id,
      name: activeVariant.name,
      price: activeVariant.price,
      image: activeVariant.images && activeVariant.images.length > 0 ? activeVariant.images[0] : "/placeholder-bag.jpg",
      color: activeVariant.color,
      slug: activeVariant.slug
    });
  };

  const images = activeVariant.images && activeVariant.images.length > 0 ? activeVariant.images : ["/placeholder-bag.jpg"];

  // Carousel scroll helpers
  const scrollCarousel = (direction: "left" | "right") => {
    if (!carouselRef.current) return;
    const scrollAmount = carouselRef.current.clientWidth * 0.7;
    carouselRef.current.scrollBy({
      left: direction === "left" ? -scrollAmount : scrollAmount,
      behavior: "smooth",
    });
  };

  return (
    <>
      {/* Fullscreen Overlay */}
      {isFullscreen && (
        <div
          className="fixed inset-0 z-[var(--z-fullscreen)] bg-black/95 flex items-center justify-center p-4 md:p-12 cursor-zoom-out"
          onClick={() => setIsFullscreen(false)}
        >
          <button
            className="absolute top-4 right-4 md:top-8 md:right-8 text-white/70 hover:text-white transition-colors"
            onClick={() => setIsFullscreen(false)}
            aria-label="Tutup tampilan penuh"
          >
            <X className="w-8 h-8 md:w-10 md:h-10" />
          </button>
          <div className="relative w-full h-full max-w-6xl mx-auto">
            <Image
              src={images[selectedImageIdx]}
              alt={`${activeVariant.name} fullscreen view`}
              fill
              className="object-contain"
            />
          </div>
        </div>
      )}

      {/* Product Detail Section */}
      <div data-product-section className="flex flex-col lg:flex-row gap-12 lg:gap-20">
         {/* Left: Image Gallery */}
        <div className="flex-1 lg:w-[60%] flex flex-col md:flex-row gap-4 h-fit">
           {/* Thumbnails */}
           <div className="order-2 md:order-1 relative">
             <div className="flex md:flex-col gap-3 overflow-x-auto md:overflow-y-auto md:max-h-[80vh] [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] shrink-0 md:w-24 pb-2 md:pb-0">
                {images.map((img, idx) => (
                  <button
                    key={idx}
                    onClick={() => setSelectedImageIdx(idx)}
                    className={`relative shrink-0 w-20 md:w-full border-2 transition-colors overflow-hidden ${selectedImageIdx === idx ? 'border-primary' : 'border-transparent hover:border-gray-300'}`}
                  >
                    <Image
                      src={img}
                      alt={`${activeVariant.name} gambar ${idx + 1}`}
                      width={100}
                      height={125}
                      className="w-full h-auto block"
                    />
                  </button>
                ))}
              </div>
              {/* Scroll fade hint — mobile only, indicates more thumbnails */}
              {images.length > 4 && (
                <div className="md:hidden absolute right-0 top-0 bottom-2 w-8 bg-gradient-to-l from-white to-transparent pointer-events-none" />
              )}
           </div>

           {/* Main Image */}
           <button
              className="order-1 md:order-2 flex-1 cursor-zoom-in group overflow-hidden"
              onClick={() => setIsFullscreen(true)}
              title="Klik untuk melihat gambar penuh"
            >
              <Image
                src={images[selectedImageIdx]}
                alt={`${activeVariant.name} tampilan utama`}
                width={800}
                height={1000}
                priority
                className="w-full h-auto block transition-transform duration-500"
              />
            </button>
         </div>

        {/* Right: Product Info (Sticky) */}
        <div className="lg:w-[35%] lg:sticky lg:top-24 h-fit space-y-8">
          <div>
            <h1 className="text-3xl font-medium uppercase tracking-wide mb-2">{activeVariant.name}</h1>
            <p className="text-xl text-muted-foreground">Rp {activeVariant.price.toLocaleString("id-ID")}</p>
          </div>

          {/* Color Selection — shallow-routed swatches */}
          {allVariants.length > 0 && (
            <div>
              <span className="text-xs font-bold uppercase tracking-widest block mb-3">
                Warna: {displayLabel(activeVariant.color)}
              </span>
              <div className="flex gap-3">
                {allVariants.map((variant) => {
                  const isActive = variant.slug === activeVariant.slug;
                  const hex = colorMap ? (colorMap[variant.color] ?? '#d4c4b7') : colorToHex(variant.color);
                  const isDark = hex < "#888888";
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      title={displayLabel(variant.color)}
                      aria-label={displayLabel(variant.color)}
                      aria-pressed={isActive}
                      onClick={() => handleColorSwap(variant)}
                      className={`h-8 w-8 rounded-full border border-gray-300 flex items-center justify-center transition-all shrink-0 ${
                        isActive ? 'ring-2 ring-offset-2 ring-foreground' : 'hover:scale-110'
                      }`}
                      style={{ backgroundColor: hex }}
                    >
                      {isActive && (
                        <Check className={`w-4 h-4 ${isDark ? 'text-white' : 'text-black'}`} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-3 pt-4" data-main-product-actions>
            <Button size="lg" className="w-full h-12 uppercase tracking-widest text-xs rounded-none" onClick={handleAddToBag} ref={mainCtaRef}>
                Tambah ke Keranjang
            </Button>
            <div className="grid grid-cols-2 gap-3">
               <Button variant="outline" size="lg" className="w-full h-12 uppercase tracking-widest text-xs rounded-none border-gray-300">
                 <Heart className="mr-2 h-4 w-4" /> Favorit
               </Button>
               <Button variant="outline" size="lg" className="w-full h-12 uppercase tracking-widest text-xs rounded-none border-gray-300">
                 <Share2 className="mr-2 h-4 w-4" /> Bagikan
               </Button>
            </div>
          </div>

          {/* Product Details Accordion */}
          <div className="pt-6 border-t border-gray-200">
            <Accordion type="single" collapsible className="w-full" defaultValue="description">
              <AccordionItem value="description">
                <AccordionTrigger>Deskripsi</AccordionTrigger>
                <AccordionContent>
                  {product.description}
                </AccordionContent>
              </AccordionItem>
              <AccordionItem value="shipping">
                <AccordionTrigger>Pengiriman dan Pengembalian</AccordionTrigger>
                <AccordionContent>
                  <p className="mb-2">Hubungi kami untuk informasi biaya dan jangkauan pengiriman.</p>
                  <p>Untuk pertanyaan pengembalian, hubungi kami dengan nomor pesanan dan kondisi barang.</p>
                </AccordionContent>
              </AccordionItem>
              <AccordionItem value="care">
                <AccordionTrigger>Bahan dan Perawatan</AccordionTrigger>
                <AccordionContent>
                  Bersihkan dengan kain lembap. Jangan dicuci. Simpan tas di tempat kering saat tidak digunakan.
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>
        </div>
      </div>

      {/* Recommendation Section */}
      {recommendedProducts.length > 0 && (
        <div ref={recommendationRef} data-recommendation-section className="mt-24 pt-16 border-t border-gray-200">
          <h2 className="text-center text-xs font-bold uppercase tracking-[0.35em] mb-12">
            Anda Mungkin Juga Menyukai
          </h2>

          <div className="relative group/carousel">
            {/* Left Arrow — always visible on mobile, hover-reveal on desktop */}
            <button
              onClick={() => scrollCarousel("left")}
              className="absolute left-0 top-1/2 -translate-y-1/2 z-10 w-10 h-10 bg-white/90 border border-gray-200 rounded-full flex items-center justify-center shadow-sm opacity-100 md:opacity-0 md:group-hover/carousel:opacity-100 transition-opacity hover:bg-white -translate-x-1/2"
              aria-label="Geser ke kiri"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            {/* Carousel */}
            <div
              ref={carouselRef}
              className="flex gap-6 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] snap-x snap-mandatory scroll-smooth pb-4"
            >
              {recommendedProducts.map((rec) => (
                <Link
                  key={rec.id}
                  href={`/product/${rec.slug}`}
                  className="shrink-0 w-[220px] md:w-[260px] snap-start group"
                >
                  <div className="relative aspect-4/5 overflow-hidden bg-gray-50 mb-4">
                    <Image
                      src={rec.images && rec.images.length > 0 ? rec.images[0] : "/placeholder-bag.jpg"}
                      alt={rec.name}
                      fill
                      className="object-contain transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <h3 className="text-xs font-semibold uppercase tracking-widest mb-1 truncate group-hover:text-muted-foreground transition-colors">
                    {rec.name}
                  </h3>
                  <p className="text-xs text-muted-foreground tracking-wide">
                    Rp {rec.price.toLocaleString("id-ID")}
                  </p>
                </Link>
              ))}
            </div>

            {/* Right Arrow — always visible on mobile, hover-reveal on desktop */}
            <button
              onClick={() => scrollCarousel("right")}
              className="absolute right-0 top-1/2 -translate-y-1/2 z-10 w-10 h-10 bg-white/90 border border-gray-200 rounded-full flex items-center justify-center shadow-sm opacity-100 md:opacity-0 md:group-hover/carousel:opacity-100 transition-opacity hover:bg-white translate-x-1/2"
              aria-label="Geser ke kanan"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Mobile Sticky "Add to Bag" Bottom Bar */}
      <div
        data-mobile-sticky-bar
        className={`fixed left-0 right-0 z-[var(--z-sticky-cta)] bg-background/98 backdrop-blur border-t border-border lg:hidden transition-transform duration-300 ${
          isMainCtaHidden && !isInRecommendationSection ? "translate-y-0" : "translate-y-full"
        }`}
        style={{
          bottom: "var(--mobile-consent-offset, 0px)",
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
      >
        <div className="container flex items-center justify-between py-3 gap-4">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-widest truncate">{activeVariant.name}</p>
            <p className="text-xs text-muted-foreground">Rp {activeVariant.price.toLocaleString("id-ID")}</p>
          </div>
          <Button
            size="sm"
            className="h-10 px-6 uppercase tracking-widest text-[10px] rounded-none shrink-0"
            aria-label="Tambahkan ke keranjang"
            onClick={handleAddToBag}
          >
            Tambah ke Keranjang
          </Button>
        </div>
      </div>
    </>
  );
}
