"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import EmptyToteState from "../components/EmptyToteState";
import { isInWishlist, toggleWishlistItem } from "@/lib/wishlist";
import "./page.css";

function getCategoryGradient(category?: string) {
  switch (category) {
    case "Meat":
      return "linear-gradient(135deg, #3a1c71 0%, #d76d77 50%, #ffaf7b 100%)";
    case "Frozen":
      return "linear-gradient(135deg, #00c6ff 0%, #0072ff 100%)";
    case "Bakery":
      return "linear-gradient(135deg, #f12711 0%, #f5af19 100%)";
    case "Dairy":
      return "linear-gradient(135deg, #8E2DE2 0%, #4A00E0 100%)";
    default:
      return "linear-gradient(135deg, #1f4037 0%, #99f2c8 100%)";
  }
}

const RevealWrapper = ({ children, className = "", ...props }: any) => {
  const [isVisible, setIsVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.01, rootMargin: "50px 0px" }
    );

    observer.observe(ref.current);

    const rect = ref.current.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) {
      setIsVisible(true);
    }

    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`${className} reveal ${isVisible ? "active" : ""}`} {...props}>
      {children}
    </div>
  );
};

const ProductCard = ({ product, addToCart }: any) => {
  const [imgLoaded, setImgLoaded] = useState(false);
  const [wishlisted, setWishlisted] = useState(false);

  useEffect(() => {
    setWishlisted(isInWishlist(product.id));
    const sync = () => setWishlisted(isInWishlist(product.id));
    window.addEventListener("wishlist-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("wishlist-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, [product.id]);

  const handleWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const { saved } = toggleWishlistItem({
      id: String(product.id),
      name: product.name,
      price: Number(product.price || 0),
      image: product.image,
      category: product.category,
      stock: product.stock,
      sizes: product.sizes,
      cost: product.cost,
    });
    setWishlisted(saved);
  };

  const handleQuickAdd = (e: React.MouseEvent) => {
    if (["Meat", "Frozen", "Bulk", "Dairy"].includes(product.category) && product.sizes && product.sizes.trim() !== "") {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (addToCart) addToCart(product);
  };

  const hasValidImage =
    product.image &&
    product.image.trim() !== "" &&
    !product.image.includes("placeholder") &&
    !product.image.includes("dummyimage.com");

  return (
    <div className="product-card">
      <Link href={`/product/${product.id}`} style={{ textDecoration: "none", color: "inherit", display: "flex", flexDirection: "column", height: "100%" }}>
        <div className="product-image" style={{ position: "relative" }}>
          {!hasValidImage ? (
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: getCategoryGradient(product.category),
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                color: "white",
                padding: "0.8rem",
                textAlign: "center",
                boxSizing: "border-box",
              }}
            >
              <span style={{ fontSize: "2.2rem", filter: "drop-shadow(0 4px 12px rgba(0,0,0,0.3))", marginBottom: "0.2rem" }}>
                {product.category === "Meat" ? "🥩" : product.category === "Frozen" ? "❄️" : product.category === "Bakery" ? "🥖" : product.category === "Dairy" ? "🥛" : "✨"}
              </span>
              <strong style={{ fontSize: "0.95rem", fontFamily: "Playfair Display, serif", letterSpacing: "0.05em", lineHeight: 1.1, textShadow: "0 2px 4px rgba(0,0,0,0.3)", marginBottom: "0.5rem" }}>
                The Meatly
              </strong>
              <span style={{ fontSize: "0.62rem", fontWeight: "800", letterSpacing: "0.05em", textTransform: "uppercase", background: "rgba(0,0,0,0.35)", padding: "0.25rem 0.6rem", borderRadius: "12px", backdropFilter: "blur(4px)" }}>
                Image Uploading Soon
              </span>
            </div>
          ) : (
            <Image
              src={product.image}
              alt={product.name}
              fill
              sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
              style={{ objectFit: "cover" }}
              priority={false}
              onLoad={() => setImgLoaded(true)}
              className={imgLoaded ? "loaded" : ""}
            />
          )}

          <button
            type="button"
            onClick={handleWishlist}
            aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
            title={wishlisted ? "Saved in Wishlist" : "Save to Wishlist"}
            style={{
              position: "absolute",
              top: "0.65rem",
              right: "0.65rem",
              zIndex: 4,
              padding: "4px",
              border: "none",
              background: "transparent",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              transition: "transform 0.15s ease",
            }}
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill={wishlisted ? "#e11d48" : "none"}
              stroke={wishlisted ? "#e11d48" : "rgba(17, 17, 17, 0.48)"}
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ transition: "all 0.2s ease" }}
            >
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
            </svg>
          </button>

          {product.stock === 0 && (
            <div
              style={{
                position: "absolute", top: "0.75rem", left: "0.75rem",
                background: "rgba(255, 255, 255, 0.92)", backdropFilter: "blur(4px)",
                color: "#111", fontSize: "0.68rem",
                fontWeight: "700", letterSpacing: "0.1em", textTransform: "uppercase",
                padding: "0.3rem 0.75rem", borderRadius: "999px",
                boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
              }}
            >
              Sold Out
            </div>
          )}
          {product.stock === 0 && <div className="hover-wishlist-overlay">♡ Add to Wishlist</div>}
          {product.stock > 0 && (
            <div className="hover-order-overlay" onClick={handleQuickAdd}>
              ORDER NOW
            </div>
          )}
        </div>

        <div className="product-info">
          <div>
            <h3>{product.name}</h3>
            <p className="price">Rs.{Number(product.price || 0).toLocaleString()}</p>
          </div>
        </div>
      </Link>
    </div>
  );
};

const CategoryScroll = ({ products, category, addToCart }: any) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const handleScroll = (dir: "left" | "right") => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({ left: dir === "left" ? -350 : 350, behavior: "smooth" });
    }
  };

  return (
    <div className="slider-wrapper">
      <button className="slider-arrow left" onClick={() => handleScroll("left")} aria-label="Previous">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round"><line x1="20" y1="12" x2="4" y2="12"></line><polyline points="10 18 4 12 10 6"></polyline></svg>
      </button>
      <div className="product-grid horizontal-scroll" ref={scrollRef}>
        {products.map((product: any) => (
          <ProductCard key={`slider-${category}-${product.id}`} product={product} addToCart={addToCart} />
        ))}
      </div>
      <button className="slider-arrow right" onClick={() => handleScroll("right")} aria-label="Next">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round"><line x1="4" y1="12" x2="20" y2="12"></line><polyline points="14 6 20 12 14 18"></polyline></svg>
      </button>
    </div>
  );
};

function HomeContent() {
  const [products, setProducts] = useState<any[]>([]);
  const [cart, setCart] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [showAll, setShowAll] = useState(false);
  const [categories, setCategories] = useState<any[]>([]);
  const [isMobile, setIsMobile] = useState(false);
  const [heroLoaded, setHeroLoaded] = useState(false);

  const searchParams = useSearchParams();
  const sliderRef = useRef<HTMLDivElement>(null);
  const heroBg = "/hero-bg.png";

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  useEffect(() => {
    const category = searchParams.get("category");
    setCategoryFilter(category || "All");

    if (searchParams.get("cart") === "open") {
      window.dispatchEvent(new CustomEvent("open-cart"));
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [searchParams]);

  const scrollLeft = () => {
    if (sliderRef.current) {
      sliderRef.current.scrollBy({ left: -350, behavior: "smooth" });
    }
  };

  const scrollRight = () => {
    if (sliderRef.current) {
      sliderRef.current.scrollBy({ left: 350, behavior: "smooth" });
    }
  };

  useEffect(() => {
    Promise.all([
      fetch("/api/products").then((res) => res.json()),
      fetch("/api/categories").then((res) => res.json()),
    ])
      .then(([productData, categoryData]) => {
        setProducts(Array.isArray(productData) ? productData : []);
        if (Array.isArray(categoryData)) setCategories(categoryData);
        setLoading(false);
      })
      .catch(() => {
        setProducts([]);
        setLoading(false);
      });

    const savedCart = localStorage.getItem("lyka_cart");
    if (savedCart) {
      try {
        const parsed = JSON.parse(savedCart);
        setCart(parsed);
        window.dispatchEvent(new CustomEvent("cart-updated", { detail: { count: parsed.length } }));
      } catch {}
    }

    const handleHashChange = () => {
      const hash = decodeURIComponent(window.location.hash.replace("#", ""));
      if (["Meat", "Frozen", "Bakery", "Dairy", "Bulk"].includes(hash)) {
        setCategoryFilter(hash);
        document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
      }
    };

    window.addEventListener("hashchange", handleHashChange);
    handleHashChange();
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  useEffect(() => {
    if (loading) return;
    localStorage.setItem("lyka_cart", JSON.stringify(cart));
    window.dispatchEvent(new CustomEvent("cart-updated", { detail: { count: cart.length } }));
  }, [cart, loading]);

  const addToCart = (product: any, overrideSize?: string) => {
    const itemToAdd = {
      ...product,
      selectedSize: overrideSize || null,
    };

    const updatedCart = [...cart, itemToAdd];
    setCart(updatedCart);
    localStorage.setItem("lyka_cart", JSON.stringify(updatedCart));
    window.dispatchEvent(new CustomEvent("cart-updated", { detail: { count: updatedCart.length } }));

    fetch("/api/notifications", {
      method: "POST",
      body: JSON.stringify({
        type: "CART_ADD",
        message: `Customer added ${product.name} ${itemToAdd.selectedSize ? `(${itemToAdd.selectedSize})` : ""} to their cart.`,
      }),
    }).catch(() => {});

    window.dispatchEvent(new CustomEvent("open-cart"));
  };

  const activeProducts = products.filter((p) => !p.description?.includes("[HIDDEN]"));

  const filteredProducts = activeProducts
    .filter((p) => {
      const matchesSearch = (p.name || "").toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory = categoryFilter === "All" || p.category === categoryFilter;
      return matchesSearch && matchesCategory;
    })
    .sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0));

  return (
    <>
      {/* Hero */}
      <img
        src={heroBg}
        onLoad={() => setHeroLoaded(true)}
        onError={() => setHeroLoaded(true)}
        style={{ display: "none" }}
        alt=""
      />
      <section
        className={`hero luxury-fade-in ${heroLoaded ? "active" : ""}`}
        style={{
          backgroundImage: `url(${heroBg})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="hero-overlay">
          <div className="container">
            <h1>Fresh from the Coldstore</h1>
            <a href="#catalog" className="hero-cta">Shop now</a>
          </div>
        </div>
      </section>

      {/* Catalog */}
      <section className="catalog container" id="catalog">
        <RevealWrapper className="section-header" style={{ marginBottom: "1rem" }}>
          <h2>Today&apos;s Specials</h2>
        </RevealWrapper>

        {/* Top Section: Specials Slider */}
        <RevealWrapper style={{ marginBottom: "1rem" }}>
          <div className="slider-wrapper">
            <button className="slider-arrow left" onClick={scrollLeft} aria-label="Previous">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round"><line x1="20" y1="12" x2="4" y2="12"></line><polyline points="10 18 4 12 10 6"></polyline></svg>
            </button>
            <div className="product-grid horizontal-scroll" ref={sliderRef}>
              {loading ? (
                <div style={{ minHeight: "400px", width: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <span style={{ color: "#999", fontSize: "0.85rem", letterSpacing: "0.1em", textTransform: "uppercase" }}>Loading Specials...</span>
                </div>
              ) : activeProducts.length === 0 ? (
                <p style={{ gridColumn: "1 / -1", textAlign: "center", color: "#999", padding: "4rem 0", fontStyle: "italic" }}>
                  No products found.
                </p>
              ) : (
                activeProducts.map((product) => (
                  <ProductCard key={`slider-${product.id}`} product={product} addToCart={addToCart} />
                ))
              )}
            </div>
            <button className="slider-arrow right" onClick={scrollRight} aria-label="Next">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round"><line x1="4" y1="12" x2="20" y2="12"></line><polyline points="14 6 20 12 14 18"></polyline></svg>
            </button>
          </div>

          <div className="view-all-container">
            <button
              onClick={() => {
                document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="view-all-btn"
            >
              VIEW ALL
            </button>
          </div>
        </RevealWrapper>

        {/* Bottom Section: Collection Grid */}
        <div id="collection" style={{ paddingTop: "2rem" }}>
          <RevealWrapper className="section-header" style={{ marginBottom: "3rem" }}>
            <h2>Our Selection</h2>
            <p style={{ fontSize: "0.82rem", color: "#888", marginTop: "0.5rem", letterSpacing: "0.1em", textTransform: "uppercase" }}>
              {categories.map((c) => c.name).join(" · ")}
            </p>
          </RevealWrapper>

          <div className="catalog-filters" style={{ marginBottom: "2rem" }}>
            <div className="filter-group">
              {["All", ...categories.map((c) => c.name)].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`filter-btn ${categoryFilter === cat ? "active" : ""}`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <label htmlFor="product-search" className="visually-hidden">Search products</label>
            <input
              id="product-search"
              type="search"
              placeholder="Search products..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="search-input"
            />
          </div>

          <div className="product-grid product-grid-regular">
            {loading ? (
              <div style={{ gridColumn: "1 / -1", minHeight: "800px", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <span style={{ color: "#999", fontSize: "0.85rem", letterSpacing: "0.1em", textTransform: "uppercase" }}>Loading Selection...</span>
              </div>
            ) : filteredProducts.length === 0 ? (
              <EmptyToteState
                title={searchTerm ? `No matches for "${searchTerm}"` : `Restocking ${categoryFilter} Soon`}
                subtitle="Our cold store team is restocking this section. Explore our full selection in the meantime!"
                primaryLabel="Show All Items"
                onPrimaryClick={() => {
                  setSearchTerm("");
                  setCategoryFilter("All");
                }}
                secondaryHref="/category/All"
                secondaryLabel="Browse Catalog"
              />
            ) : (
              filteredProducts.slice(0, showAll ? undefined : isMobile ? 8 : 12).map((product) => (
                <ProductCard key={`grid-${product.id}`} product={product} addToCart={addToCart} />
              ))
            )}
          </div>

          {!showAll && filteredProducts.length > (isMobile ? 8 : 12) && (
            <div className="view-all-container">
              <button onClick={() => setShowAll(true)} className="view-all-btn">
                VIEW ALL
              </button>
            </div>
          )}
        </div>

        {/* Individual Category Sliders */}
        <div className="container" style={{ marginTop: "2rem" }}>
          {categories.map((item) => {
            const catProducts = activeProducts.filter((p) => p.category === item.name);
            if (catProducts.length === 0) return null;

            return (
              <RevealWrapper key={item.name} style={{ marginTop: "5rem", marginBottom: "4rem" }}>
                <RevealWrapper className="section-header" style={{ marginBottom: "1.5rem" }}>
                  <h2>{item.name}</h2>
                </RevealWrapper>
                <CategoryScroll products={catProducts} category={item.name} addToCart={addToCart} />

                <div className="view-all-container">
                  <Link href={`/category/${encodeURIComponent(item.name)}`} className="view-all-btn">
                    VIEW ALL
                  </Link>
                </div>
              </RevealWrapper>
            );
          })}
        </div>

        {/* Promotional Sale Banners */}
        <div className="promo-section">
          <RevealWrapper className="promo-banner" style={{ backgroundImage: "url('/promo-season-sale.png')" }}>
            <span className="promo-side-text left">30%</span>
            <div className="promo-content">
              <h3>SALE</h3>
              <p>#WEEKEND BBQ SPECIAL</p>
              <Link href="/category/Meat" className="promo-btn">VIEW</Link>
            </div>
          </RevealWrapper>

          <RevealWrapper className="promo-banner" style={{ backgroundImage: "url('/promo-half-price.png')" }}>
            <span className="promo-side-text right">50%</span>
            <div className="promo-content">
              <h3>NEW</h3>
              <p>#FROZEN FOOD SPECIALS</p>
              <Link href="/category/Frozen" className="promo-btn">VIEW</Link>
            </div>
          </RevealWrapper>
        </div>
      </section>

      {/* Features Section */}
      <section className="features-section">
        <div className="container">
          <div className="features-grid">
            <Link href="/payment-methods" className="feature-item feature-item-payment" style={{ textDecoration: "none", cursor: "pointer" }}>
              <div className="feature-icon feature-icon-payment">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect><line x1="1" y1="10" x2="23" y2="10"></line></svg>
              </div>
              <h3>PAYMENT</h3>
              <p>We accept all Mobile Banking, eSewa, and Khalti for your convenience.</p>
            </Link>

            <Link href="/request-return" className="feature-item feature-item-return" style={{ textDecoration: "none", cursor: "pointer" }}>
              <div className="feature-icon feature-icon-return">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>
              </div>
              <h3>RETURN</h3>
              <p>Return your order easily with just one click.</p>
            </Link>

            <Link href="/shipping" className="feature-item feature-item-delivery" style={{ textDecoration: "none", cursor: "pointer" }}>
              <div className="feature-icon feature-icon-delivery">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="3" width="15" height="13"></rect><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon><circle cx="5.5" cy="18.5" r="2.5"></circle><circle cx="18.5" cy="18.5" r="2.5"></circle></svg>
              </div>
              <h3>DELIVERY</h3>
              <p>Delivery available across Kathmandu Valley with cold-chain care.</p>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<div className="loading">Loading...</div>}>
      <HomeContent />
    </Suspense>
  );
}
