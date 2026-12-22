"use client";

import { useState, useEffect, use } from "react";
import Image from "next/image";
import Link from "next/link";
import EmptyToteState from "../../../components/EmptyToteState";
import { isInWishlist, toggleWishlistItem } from "@/lib/wishlist";
import "../../page.css";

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

export default function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const resolvedParams = use(params);
  const rawSlug = decodeURIComponent(resolvedParams.slug || "All");

  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [wishlistIds, setWishlistIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetch("/api/products")
      .then((r) => r.json())
      .then((prods) => {
        const list = Array.isArray(prods) ? prods : [];
        setProducts(list);
        const map: Record<string, boolean> = {};
        list.forEach((p: any) => {
          map[String(p.id)] = isInWishlist(p.id);
        });
        setWishlistIds(map);
        setLoading(false);
      })
      .catch(() => {
        setProducts([]);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    const sync = () => {
      const map: Record<string, boolean> = {};
      products.forEach((p: any) => {
        map[String(p.id)] = isInWishlist(p.id);
      });
      setWishlistIds(map);
    };
    window.addEventListener("wishlist-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("wishlist-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, [products]);

  const activeProducts = products.filter((p) => !p.description?.includes("[HIDDEN]"));

  const categoryProducts = activeProducts.filter((p) => {
    const matchesCategory =
      rawSlug.toLowerCase() === "all" ||
      (p.category || "").toLowerCase() === rawSlug.toLowerCase();
    const matchesSearch = (p.name || "").toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const handleToggleWishlist = (e: React.MouseEvent, product: any) => {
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
    setWishlistIds((prev) => ({ ...prev, [String(product.id)]: saved }));
  };

  const handleQuickAdd = (e: React.MouseEvent, product: any) => {
    if (["Meat", "Frozen", "Bulk", "Dairy"].includes(product.category) && product.sizes && product.sizes.trim() !== "") {
      return;
    }
    e.preventDefault();
    e.stopPropagation();

    let currentCart: any[] = [];
    try {
      const saved = localStorage.getItem("lyka_cart");
      currentCart = saved ? JSON.parse(saved) : [];
    } catch {
      currentCart = [];
    }

    const updatedCart = [...currentCart, { ...product, selectedSize: null }];
    localStorage.setItem("lyka_cart", JSON.stringify(updatedCart));
    window.dispatchEvent(new CustomEvent("cart-updated", { detail: { count: updatedCart.length } }));
    window.dispatchEvent(new CustomEvent("open-cart"));

    fetch("/api/notifications", {
      method: "POST",
      body: JSON.stringify({
        type: "CART_ADD",
        message: `Customer added ${product.name} to their cart from ${rawSlug} page.`,
      }),
    }).catch(() => {});
  };

  return (
    <main className="container" style={{ paddingTop: "2rem", paddingBottom: "4rem", minHeight: "75vh" }}>
      {/* Breadcrumb */}
      <div style={{ fontSize: "0.75rem", letterSpacing: "0.12em", textTransform: "uppercase", color: "#64748b", marginBottom: "1.25rem" }}>
        <Link href="/" style={{ color: "inherit", textDecoration: "none" }}>Home</Link>
        <span style={{ margin: "0 0.5rem" }}>/</span>
        <span style={{ color: "#0f172a", fontWeight: "700" }}>{rawSlug}</span>
      </div>

      {/* Category Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "1rem", marginBottom: "2.25rem", borderBottom: "1px solid rgba(0,0,0,0.08)", paddingBottom: "1.25rem" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "2rem", fontWeight: "700", letterSpacing: "0.08em", textTransform: "uppercase" }}>
            {rawSlug}
          </h1>
          <p style={{ margin: "0.35rem 0 0 0", fontSize: "0.85rem", color: "#64748b" }}>
            {loading ? "Loading..." : `${categoryProducts.length} ${categoryProducts.length === 1 ? "item" : "items"} available`}
          </p>
        </div>

        <input
          type="search"
          placeholder={`Search in ${rawSlug}...`}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="search-input"
          style={{ minWidth: "240px" }}
        />
      </div>

      {/* Products Grid */}
      <div className="product-grid product-grid-regular">
        {loading ? (
          <div style={{ gridColumn: "1 / -1", minHeight: "400px", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ color: "#999", fontSize: "0.85rem", letterSpacing: "0.1em", textTransform: "uppercase" }}>
              Loading {rawSlug}...
            </span>
          </div>
        ) : categoryProducts.length === 0 ? (
          <EmptyToteState
            title={searchTerm ? `No matches for "${searchTerm}"` : `Restocking ${rawSlug} Soon`}
            subtitle={
              searchTerm
                ? `We couldn't find anything matching "${searchTerm}" in ${rawSlug}. Try clearing your search or browse all items.`
                : `Our ${rawSlug.toLowerCase()} section is currently being restocked. Check out our other available fresh items!`
            }
            primaryHref="/category/All"
            primaryLabel="Explore All Items"
            secondaryHref="/"
            secondaryLabel="Back to Home"
          />
        ) : (
          categoryProducts.map((product) => {
            const hasValidImage =
              product.image &&
              product.image.trim() !== "" &&
              !product.image.includes("placeholder") &&
              !product.image.includes("dummyimage.com");
            const wishlisted = Boolean(wishlistIds[String(product.id)]);

            return (
              <div key={product.id} className="product-card">
                <Link href={`/product/${product.id}`} style={{ textDecoration: "none", color: "inherit", display: "flex", flexDirection: "column", height: "100%" }}>
                  <div className="product-image" style={{ position: "relative" }}>
                    {hasValidImage ? (
                      <Image
                        src={product.image}
                        alt={product.name}
                        fill
                        sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
                        style={{ objectFit: "cover" }}
                        className="loaded"
                      />
                    ) : (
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
                        }}
                      >
                        <span style={{ fontSize: "2.2rem", marginBottom: "0.2rem" }}>
                          {product.category === "Meat" ? "🥩" : product.category === "Frozen" ? "❄️" : product.category === "Bakery" ? "🥖" : product.category === "Dairy" ? "🥛" : "✨"}
                        </span>
                        <strong style={{ fontSize: "0.9rem", letterSpacing: "0.05em", marginBottom: "0.4rem" }}>The Meatly</strong>
                        <span style={{ fontSize: "0.6rem", fontWeight: "700", textTransform: "uppercase", background: "rgba(0,0,0,0.32)", padding: "0.2rem 0.55rem", borderRadius: "10px" }}>
                          Image Soon
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={(e) => handleToggleWishlist(e, product)}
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
                      >
                        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
                      </svg>
                    </button>

                    {product.stock === 0 && (
                      <div
                        style={{
                          position: "absolute",
                          top: "0.75rem",
                          left: "0.75rem",
                          background: "rgba(255, 255, 255, 0.92)",
                          backdropFilter: "blur(4px)",
                          color: "#111",
                          fontSize: "0.68rem",
                          fontWeight: "700",
                          letterSpacing: "0.1em",
                          textTransform: "uppercase",
                          padding: "0.3rem 0.75rem",
                          borderRadius: "999px",
                          boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                        }}
                      >
                        Sold Out
                      </div>
                    )}
                    {product.stock === 0 && (
                      <div className="hover-wishlist-overlay">♡ Add to Wishlist</div>
                    )}
                    {product.stock > 0 && (
                      <div className="hover-order-overlay" onClick={(e) => handleQuickAdd(e, product)}>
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
          })
        )}
      </div>
    </main>
  );
}
