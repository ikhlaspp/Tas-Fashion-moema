"use client";
import { displayLabel } from "@/lib/display-labels";
import { STORE_CONTACT } from "@/lib/store-contact";


import Link from "next/link";
import Image from "next/image";
import { Search, ShoppingBag, Menu, X, ChevronUp, UserRound } from "lucide-react";
import { useDemoCommerce } from "@/context/demo-commerce-context";
import { Button } from "@/components/ui/button";
import { useCart } from "@/context/cart-context";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetHeader } from "@/components/ui/sheet";
import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useDebounce } from "@/lib/hooks/use-debounce";
import { useProductNav } from "@/features/products/ProductNavProvider";
import { STORE_CONFIG } from "@/lib/store-config";

const SCROLL_THRESHOLD = 30;
type SearchMode = "closed" | "mobile" | "desktop";

const navItems = ["New Arrivals", ...STORE_CONFIG.categories, "Sale"];

export default function Navbar() {
  const demo = useDemoCommerce();
  const { cartCount, setIsCartOpen, addItem } = useCart();
  const { productInfo, isInRecommendationSection } = useProductNav();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [searchMode, setSearchMode] = useState<SearchMode>("closed");
  const [searchQuery, setSearchQuery] = useState("");
  const [isNavHidden, setIsNavHidden] = useState(false);
  const lastScrollY = useRef(0);
  const headerRef = useRef<HTMLElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const hasMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const isCatalogPage = pathname === "/catalog" || pathname.startsWith("/catalog?");

  const debouncedSearch = useDebounce(searchQuery, 500);
  const hasSubmitted = useRef(false);

  const accumulatedDelta = useRef(0);
  const rafId = useRef<number>(0);

  const handleScroll = useCallback(() => {
    if (rafId.current) cancelAnimationFrame(rafId.current);

    rafId.current = requestAnimationFrame(() => {
      const currentScrollY = window.scrollY;
      const delta = currentScrollY - lastScrollY.current;

      if ((accumulatedDelta.current > 0 && delta > 0) || (accumulatedDelta.current < 0 && delta < 0)) {
        accumulatedDelta.current += delta;
      } else {
        accumulatedDelta.current = delta;
      }

      if (currentScrollY <= 5) {
        setIsNavHidden(false);
        accumulatedDelta.current = 0;
      } else if (accumulatedDelta.current > SCROLL_THRESHOLD) {
        setIsNavHidden(true);
        accumulatedDelta.current = 0;
      } else if (accumulatedDelta.current < -SCROLL_THRESHOLD) {
        setIsNavHidden(false);
        accumulatedDelta.current = 0;
      }

      lastScrollY.current = currentScrollY;
    });
  }, []);

  useEffect(() => {
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (rafId.current) cancelAnimationFrame(rafId.current);
    };
  }, [handleScroll]);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const observer = new ResizeObserver(() => {
      const height = header.getBoundingClientRect().height;
      document.documentElement.style.setProperty('--header-height', height + 'px');
      if (isCatalogPage) document.documentElement.style.setProperty('--nav-offset', isNavHidden ? '0px' : height + 'px');
    });
    observer.observe(header);
    return () => observer.disconnect();
  }, [isCatalogPage, isNavHidden]);

  // Set CSS variable for catalog sticky offset
  useEffect(() => {
    if (isCatalogPage) {
      document.documentElement.style.setProperty(
        "--nav-offset",
        isNavHidden ? "0px" : `${headerRef.current?.getBoundingClientRect().height ?? 80}px`
      );
    }
    return () => {
      document.documentElement.style.removeProperty("--nav-offset");
    };
  }, [isNavHidden, isCatalogPage]);

  useEffect(() => {
    if (debouncedSearch.trim() && searchMode === "desktop" && !hasSubmitted.current) {
      router.push(`/catalog?search=${encodeURIComponent(debouncedSearch.trim())}`);
    }
    hasSubmitted.current = false;
  }, [debouncedSearch, searchMode, router]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      hasSubmitted.current = true;
      router.push(`/catalog?search=${encodeURIComponent(searchQuery.trim())}`);
      setSearchMode("closed");
      setSearchQuery("");
    }
  };

  const showProductBar = isInRecommendationSection && !!productInfo;
  const closeSearch = useCallback(() => {
    setSearchMode("closed");
    setSearchQuery("");
  }, []);

  const closeMobileMenu = useCallback(() => {
    setIsMobileMenuOpen(false);
  }, []);

  const openDesktopSearch = useCallback(() => {
    setIsMobileMenuOpen(false);
    setSearchMode("desktop");
  }, []);

  const toggleMobileSearch = useCallback(() => {
    setIsMobileMenuOpen(false);
    setSearchMode((prev) => (prev === "mobile" ? "closed" : "mobile"));
  }, []);

  const openCart = useCallback(() => {
    setIsMobileMenuOpen(false);
    setSearchMode("closed");
    setSearchQuery("");
    setIsCartOpen(true);
  }, [setIsCartOpen]);

  const isSearchOpen = searchMode !== "closed";
  const isMobileSearchOpen = searchMode === "mobile";
  const isDesktopSearchOpen = searchMode === "desktop";

  // Category nav element
  const categoryNavElement = (
    <nav className="hidden md:flex justify-center border-t border-border py-3 bg-background">
      <div className="flex gap-8">
        {navItems.map((item) => (
          <Link
            key={displayLabel(item)}
            href={`/catalog?category=${item.toLowerCase().replace(" ", "-")}`}
            className="text-xs font-semibold uppercase tracking-widest hover:text-muted-foreground transition-colors"
          >
            {displayLabel(item)}
          </Link>
        ))}
      </div>
    </nav>
  );

  return (
    <>
      {/* Product Reminder Bar — fixed at top, visible in recommendation section when nav is hidden */}
      <div
        className={`fixed top-0 left-0 right-0 z-[var(--z-sticky-cta)] border-b border-border bg-background/98 backdrop-blur transition-all duration-300 overflow-hidden ${
          showProductBar && isNavHidden ? "max-h-20 opacity-100" : "max-h-0 opacity-0 border-b-0"
        }`}
      >
        {productInfo && (
          <div className="container flex items-center justify-between py-2.5">
            <div className="flex items-center gap-3">
              <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
              <div className="relative h-10 w-8 shrink-0 overflow-hidden">
                <Image src={productInfo.image} alt={productInfo.name} fill className="object-contain" />
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] font-bold uppercase tracking-widest leading-tight">
                  {productInfo.name}
                </span>
                <span className="text-[10px] text-muted-foreground tracking-wide">
                  Rp {productInfo.price.toLocaleString("id-ID")}
                </span>
              </div>
            </div>
            <Button
              size="sm"
              className="h-8 text-[10px] uppercase tracking-widest rounded-none px-4"
              onClick={() => {
                addItem({
                  id: productInfo.id,
                  name: productInfo.name,
                  price: productInfo.price,
                  image: productInfo.image,
                  color: productInfo.color,
                  slug: productInfo.slug,
                });
              }}
            >
              <ShoppingBag className="h-3 w-3 mr-1.5" />
              Masukkan Keranjang
            </Button>
          </div>
        )}
      </div>

      {/* Main Navbar — hides on scroll down */}
      <header
        ref={headerRef}
        className={`sticky top-0 z-[var(--z-navbar)] w-full transition-transform duration-300 ease-in-out ${
          isNavHidden ? "-translate-y-full" : "translate-y-0"
        }`}
      >
        <div className="border-b border-border bg-primary text-primary-foreground">
          <div className="container flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1.5 text-[11px]">
            <span>Tas pilihan untuk setiap hari</span>
            <nav aria-label="Informasi toko" className="flex items-center gap-4">
              <Link href="/tentang" className="hidden underline-offset-4 hover:underline sm:inline">Tentang MOEMA</Link>
              <Link href="/bantuan" className="underline-offset-4 hover:underline">Panduan belanja</Link>
              <a href={STORE_CONTACT.whatsappUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">Hubungi kami</a>
            </nav>
          </div>
        </div>
        <div className="border-b border-border bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/60">
          <div className="container grid grid-cols-3 h-20 items-center">
            {/* Mobile Menu & Search (Left) */}
            <div className="flex items-center gap-4 md:hidden">
              {hasMounted ? (
                <Sheet
                  open={isMobileMenuOpen}
                  onOpenChange={(open) => {
                    setIsMobileMenuOpen(open);
                    if (open) {
                      closeSearch();
                    }
                  }}
                >
                  <SheetTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="-ml-2"
                      aria-label={isMobileMenuOpen ? "Tutup menu" : "Buka menu"}
                      onClick={() => {
                        if (isSearchOpen) {
                          closeSearch();
                        }
                      }}
                    >
                      <Menu className="h-5 w-5" strokeWidth={1.5} />
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="left" className="w-[300px] sm:w-[400px] p-0">
                    <SheetHeader className="p-6 border-b border-border text-left">
                      <SheetTitle className="text-xl font-bold tracking-[0.15em] uppercase text-[#111111]">MOEMA</SheetTitle>
                    </SheetHeader>
                    <div className="flex flex-col">
                      {/* Home link */}
                      <Link
                        href="/"
                        className="px-6 py-4 text-sm font-medium uppercase tracking-wide hover:bg-muted transition-colors border-b border-border/50"
                        onClick={closeMobileMenu}
                      >
                        Beranda
                      </Link>

                      {/* Collapsible Categories */}
                      <details className="group" open>
                        <summary className="px-6 py-4 text-sm font-medium uppercase tracking-wide cursor-pointer select-none hover:bg-muted transition-colors border-b border-border/50 flex items-center justify-between list-none [&::-webkit-details-marker]:hidden">
                          Kategori
                          <ChevronUp className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
                        </summary>
                        <div className="flex flex-col bg-muted/20">
                          {navItems.map((item) => (
                            <Link
                              key={displayLabel(item)}
                              href={`/catalog?category=${item.toLowerCase().replace(" ", "-")}`}
                              className="px-8 py-3.5 text-sm font-medium uppercase tracking-wide hover:bg-muted transition-colors border-b border-border/30 last:border-0"
                              onClick={closeMobileMenu}
                            >
                              {displayLabel(item)}
                            </Link>
                          ))}
                        </div>
                      </details>

                      {/* All Products */}
                      <Link
                        href="/catalog"
                        className="px-6 py-4 text-sm font-medium uppercase tracking-wide hover:bg-muted transition-colors border-b border-border/50"
                        onClick={closeMobileMenu}
                      >
                        Semua Produk
                      </Link>
                    </div>
                  </SheetContent>
                </Sheet>
              ) : (
                <Button
                  variant="ghost"
                  size="icon"
                  className="-ml-2"
                  aria-label="Buka menu"
                  disabled
                >
                  <Menu className="h-5 w-5" strokeWidth={1.5} />
                </Button>
              )}

              <Button
                variant="ghost"
                size="icon"
                aria-label={isMobileSearchOpen ? "Tutup pencarian" : "Buka pencarian"}
                onClick={toggleMobileSearch}
              >
                <Search className="h-5 w-5" strokeWidth={1.5} />
              </Button>
            </div>

            {/* Desktop Search (Left) */}
            <div className="hidden md:flex items-center">
              {isDesktopSearchOpen ? (
                <form
                  role="search"
                  onSubmit={handleSearch}
                  className="flex items-center gap-2 animate-in fade-in slide-in-from-left-2 duration-300"
                >
                  <input
                    type="text"
                    placeholder="CARI PRODUK…"
                    autoFocus
                    inputMode="search"
                    enterKeyHint="search"
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="bg-transparent border-b border-primary text-xs uppercase tracking-widest focus:outline-none w-48 py-1"
                  />
                  <Button type="button" variant="ghost" size="icon" aria-label="Tutup pencarian" onClick={closeSearch}>
                    <X className="h-4 w-4" strokeWidth={1.5} />
                  </Button>
                </form>
              ) : (
                <div className="flex items-center gap-6">
                  <Button variant="ghost" size="sm" className="text-xs font-medium uppercase tracking-widest gap-2 hover:bg-transparent px-0" onClick={openDesktopSearch}>
                    <Search className="h-4 w-4" strokeWidth={1.5} />
                    Cari
                  </Button>
                  <Link href="/" className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground transition-colors">
                    Beranda
                  </Link>
                </div>
              )}
            </div>

            {/* Logo (Center) */}
            <Link href="/" className="flex justify-center">
              <Image src="/MOEMA-Logo.png" alt="MOEMA" width={140} height={40} className="h-11 w-auto object-contain" priority />
            </Link>

            {/* User Actions (Right) */}
            <div className="flex items-center gap-2 justify-end">
              {demo.enabled && <Button asChild variant="ghost" size="icon"><Link href={demo.user ? "/orders" : "/login"} aria-label={demo.user ? "Pesanan Saya" : "Masuk"}><UserRound className="h-5 w-5" strokeWidth={1.5} /></Link></Button>}
              <Button variant="ghost" size="icon" className="relative" aria-label="Buka keranjang" onClick={openCart}>
                <ShoppingBag className="h-5 w-5" strokeWidth={1.5} />
                {cartCount > 0 && (
                  <span className="absolute top-1 right-1 flex h-3 w-3 items-center justify-center rounded-full bg-primary text-[9px] text-primary-foreground">
                    {cartCount}
                  </span>
                )}
              </Button>
            </div>
          </div>

          {/* Mobile Search Input */}
          {isMobileMenuOpen === false && isMobileSearchOpen && (
            <div className="md:hidden border-t border-border bg-background p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] animate-in slide-in-from-top duration-300 z-[var(--z-mobile-search)] relative">
              <form role="search" onSubmit={handleSearch} className="flex items-center gap-2">
                <Search className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} />
                <input
                  type="text"
                  placeholder="CARI PRODUK…"
                  autoFocus
                  inputMode="search"
                  enterKeyHint="search"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="flex-1 bg-transparent text-xs uppercase tracking-widest focus:outline-none"
                />
                <Button type="button" variant="ghost" size="icon" aria-label="Tutup pencarian" onClick={closeSearch}>
                  <X className="h-4 w-4" strokeWidth={1.5} />
                </Button>
              </form>
            </div>
          )}

          {/* Category Nav — inside main navbar (NOT on catalog page) */}
          {!isCatalogPage && categoryNavElement}
        </div>

        {/* Product Reminder Bar — attached to navbar, visible when navbar & recommendation section */}
        <div
          className={`border-b border-border bg-background/98 backdrop-blur transition-all duration-300 overflow-hidden ${
            showProductBar && !isNavHidden ? "max-h-20 opacity-100" : "max-h-0 opacity-0 border-b-0"
          }`}
        >
          {productInfo && (
            <div className="container flex items-center justify-between py-2.5">
              <div className="flex items-center gap-3">
                <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
                <div className="relative h-10 w-8 shrink-0 overflow-hidden">
                  <Image src={productInfo.image} alt={productInfo.name} fill className="object-contain" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold uppercase tracking-widest leading-tight">
                    {productInfo.name}
                  </span>
                  <span className="text-[10px] text-muted-foreground tracking-wide">
                    Rp {productInfo.price.toLocaleString("id-ID")}
                  </span>
                </div>
              </div>
              <Button
                size="sm"
                className="h-8 text-[10px] uppercase tracking-widest rounded-none px-4"
                onClick={() => {
                  addItem({
                    id: productInfo.id,
                    name: productInfo.name,
                    price: productInfo.price,
                    image: productInfo.image,
                    color: productInfo.color,
                    slug: productInfo.slug,
                  });
                }}
              >
                <ShoppingBag className="h-3 w-3 mr-1.5" />
                Masukkan Keranjang
              </Button>
            </div>
          )}
        </div>
      </header>
    </>
  );
}
