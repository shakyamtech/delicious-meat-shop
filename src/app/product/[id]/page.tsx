"use client";

import { useState, useEffect, use, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { extractGalleryFromProduct } from "@/lib/productGallery";
import { isInWishlist, toggleWishlistItem } from "@/lib/wishlist";
import "./product.css";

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

export default function ProductDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const productId = resolvedParams.id;

  const [product, setProduct] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [sizeError, setSizeError] = useState(false);
  const [quantity, setQuantity] = useState<number>(1);
  const [cart, setCart] = useState<any[]>([]);
  const [activeImageIdx, setActiveImageIdx] = useState<number>(0);

  // Wishlist States
  const [showWishlistModal, setShowWishlistModal] = useState(false);
  const [wishlistSize, setWishlistSize] = useState<string | null>(null);
  const [wishlistPhone, setWishlistPhone] = useState("");
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [wishlistSuccess, setWishlistSuccess] = useState(false);
  const [isSavedFavorite, setIsSavedFavorite] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    setIsSavedFavorite(isInWishlist(productId));
    const sync = () => setIsSavedFavorite(isInWishlist(productId));
    window.addEventListener("wishlist-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("wishlist-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, [productId]);

  const initAudio = () => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    return audioCtxRef.current;
  };

  const playSweetDing = () => {
    try {
      const ctx = initAudio();
      const playNote = (freq: number, startTime: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        osc.connect(gain);
        gain.connect(ctx.destination);
        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(0.3, startTime + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
        osc.start(startTime);
        osc.stop(startTime + duration);
      };
      const now = ctx.currentTime;
      if (ctx.state === "suspended") ctx.resume();
      playNote(523.25, now, 0.4);
      playNote(659.25, now + 0.15, 0.4);
      playNote(783.99, now + 0.3, 0.6);
    } catch {}
  };

  useEffect(() => {
    const saved = localStorage.getItem("lyka_cart");
    if (saved) {
      try {
        setCart(JSON.parse(saved));
      } catch {}
    }

    fetch("/api/products")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          const found = data.find((p: any) => p.id === productId || p.id.toString() === productId);
          setProduct(found || null);
        } else {
          setProduct(null);
        }
        setLoading(false);
      })
      .catch(() => {
        setProduct(null);
        setLoading(false);
      });
  }, [productId]);

  useEffect(() => {
    if (!loading) {
      localStorage.setItem("lyka_cart", JSON.stringify(cart));
      window.dispatchEvent(new CustomEvent("cart-updated", { detail: { count: cart.length } }));
    }
  }, [cart, loading]);

  const getAdjustedPrice = (basePrice: number, size: string | null) => {
    if (!size) return basePrice;
    const s = size.toLowerCase();
    if (s.includes("500gm") || s.includes("500ml") || s.includes("half")) return basePrice * 0.5;
    if (s.includes("250gm")) return basePrice * 0.25;
    if (s.includes("1.5kg")) return basePrice * 1.5;
    if (s.includes("2kg")) return basePrice * 2.0;
    if (s.includes("1kg") || s.includes("1 litre") || s.includes("whole")) return basePrice;
    if (s.includes("2 litre")) return basePrice * 2.0;
    if (s.includes("100gm")) return basePrice * 0.1;
    return basePrice;
  };

  const handleAddToCart = () => {
    if (["Meat", "Frozen", "Bulk", "Dairy"].includes(product.category) && product.sizes && !selectedSize) {
      setSizeError(true);
      setTimeout(() => setSizeError(false), 2500);
      return;
    }

    const finalPrice = getAdjustedPrice(Number(product.price || 0), selectedSize);

    const itemToAdd = {
      ...product,
      price: finalPrice,
      selectedSize: selectedSize || null,
    };

    const newItems = Array(quantity).fill(itemToAdd);
    const updatedCart = [...cart, ...newItems];
    setCart(updatedCart);
    localStorage.setItem("lyka_cart", JSON.stringify(updatedCart));
    window.dispatchEvent(new CustomEvent("cart-updated", { detail: { count: updatedCart.length } }));

    fetch("/api/notifications", {
      method: "POST",
      body: JSON.stringify({
        type: "CART_ADD",
        message: `Customer added ${product.name} ${itemToAdd.selectedSize ? `(Variant: ${itemToAdd.selectedSize})` : ""} to their cart from Product Page.`,
      }),
    }).catch(() => {});

    window.dispatchEvent(new CustomEvent("open-cart"));
  };

  const handleJoinWishlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wishlistPhone || wishlistPhone.trim().length < 7) {
      return;
    }
    setWishlistLoading(true);
    try {
      const res = await fetch("/api/wishlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          phone: wishlistPhone,
          size: wishlistSize,
        }),
      });
      if (res.ok) {
        playSweetDing();
        setWishlistSuccess(true);
      } else {
        alert("Unable to register notification right now. Please try again.");
      }
    } catch {
      alert("Network error. Please check your connection.");
    }
    setWishlistLoading(false);
  };

  if (loading) {
    return (
      <div style={{ minHeight: "60vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <p>Loading...</p>
      </div>
    );
  }

  if (!product) {
    return (
      <div style={{ minHeight: "60vh", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column" }}>
        <h2>Product not found</h2>
        <Link href="/" style={{ marginTop: "1rem", textDecoration: "underline" }}>Return to Home</Link>
      </div>
    );
  }

  const sizes = product.sizes ? product.sizes.split(",").filter(Boolean) : [];
  const { cleanDescription, gallery } = extractGalleryFromProduct(product);
  const hasRealGalleryImage = gallery.length > 0 && !gallery[0].includes("placeholder") && !gallery[0].includes("dummyimage.com");
  const safeImageIdx = activeImageIdx < gallery.length ? activeImageIdx : 0;
  const displayPrice = getAdjustedPrice(Number(product.price || 0), selectedSize);

  return (
    <div className="pdp-container">
      <div className="pdp-breadcrumbs">
        <Link href="/">Home</Link> / <Link href={`/category/${encodeURIComponent(product.category)}`}>{product.category}</Link> / <span>{product.name}</span>
      </div>

      <div className="pdp-grid">
        {/* Left: Image & Multi-View Gallery */}
        <div className="pdp-image-col">
          <div className="pdp-image-wrapper" style={{ position: "relative", borderRadius: "12px", overflow: "hidden" }}>
            {!hasRealGalleryImage ? (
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
                  padding: "2rem",
                  textAlign: "center",
                }}
              >
                <span style={{ fontSize: "4rem", filter: "drop-shadow(0 8px 24px rgba(0,0,0,0.3))", marginBottom: "0.5rem" }}>
                  {product.category === "Meat" ? "🥩" : product.category === "Frozen" ? "❄️" : product.category === "Bakery" ? "🥖" : product.category === "Dairy" ? "🥛" : "✨"}
                </span>
                <strong style={{ fontSize: "1.8rem", fontFamily: "Playfair Display, serif", letterSpacing: "0.05em", lineHeight: 1.1, textShadow: "0 4px 8px rgba(0,0,0,0.3)", marginBottom: "1rem" }}>
                  The Meatly
                </strong>
                <span style={{ fontSize: "0.85rem", fontWeight: "800", letterSpacing: "0.1em", textTransform: "uppercase", background: "rgba(0,0,0,0.35)", padding: "0.4rem 1.2rem", borderRadius: "30px", backdropFilter: "blur(8px)" }}>
                  Image Uploading Soon
                </span>
              </div>
            ) : (
              <>
                <Image
                  src={gallery[safeImageIdx]}
                  alt={`${product.name} - View ${safeImageIdx + 1}`}
                  fill
                  style={{ objectFit: "cover" }}
                  priority
                />
                {gallery.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous image"
                      onClick={() => setActiveImageIdx((safeImageIdx - 1 + gallery.length) % gallery.length)}
                      style={{
                        position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)",
                        width: "36px", height: "36px", borderRadius: "50%", border: "none",
                        background: "rgba(255,255,255,0.88)", color: "#111", cursor: "pointer",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        boxShadow: "0 4px 12px rgba(0,0,0,0.15)", fontSize: "1rem", fontWeight: "700",
                      }}
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      aria-label="Next image"
                      onClick={() => setActiveImageIdx((safeImageIdx + 1) % gallery.length)}
                      style={{
                        position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)",
                        width: "36px", height: "36px", borderRadius: "50%", border: "none",
                        background: "rgba(255,255,255,0.88)", color: "#111", cursor: "pointer",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        boxShadow: "0 4px 12px rgba(0,0,0,0.15)", fontSize: "1rem", fontWeight: "700",
                      }}
                    >
                      ›
                    </button>
                  </>
                )}
              </>
            )}
          </div>

          {hasRealGalleryImage && gallery.length > 1 && (
            <div style={{ display: "flex", gap: "0.65rem", marginTop: "0.85rem", overflowX: "auto", paddingBottom: "4px" }}>
              {gallery.map((imgUrl, idx) => {
                const isActive = idx === safeImageIdx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    style={{
                      width: "68px",
                      aspectRatio: "3 / 4",
                      padding: 0,
                      borderRadius: "8px",
                      overflow: "hidden",
                      border: isActive ? "2px solid #0f172a" : "1px solid #cbd5e1",
                      opacity: isActive ? 1 : 0.68,
                      cursor: "pointer",
                      flexShrink: 0,
                      position: "relative",
                      background: "#f4f1ec",
                      transition: "all 0.2s ease",
                    }}
                  >
                    <Image src={imgUrl} alt={`${product.name} view ${idx + 1}`} fill style={{ objectFit: "cover" }} />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Details */}
        <div className="pdp-info-col">
          <h1 className="pdp-title">{product.name}</h1>
          <p className="pdp-price">
            Rs. {displayPrice.toLocaleString()}
            {selectedSize && <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: 500, marginLeft: "0.5rem" }}>({selectedSize})</span>}
          </p>

          <div className="pdp-description">{cleanDescription || "Freshly prepared and hygienically packed at The Meatly."}</div>

          {sizes.length > 0 && (
            <div className={`pdp-sizes ${sizeError ? "size-error" : ""}`}>
              <div style={{ display: "flex", alignItems: "center", marginBottom: "0.8rem" }}>
                <h4 style={{ margin: 0 }}>Weight / Portion</h4>
                {sizeError && <span className="pdp-size-error-badge">Please select a weight / portion first!</span>}
              </div>
              <div className="pdp-size-buttons">
                {sizes.map((sStr: string) => {
                  const parts = sStr.split(":");
                  const szName = parts[0].trim();
                  const szQty = parts.length > 1 ? Number(parts[1].trim()) : 1;

                  return (
                    <button
                      key={szName}
                      onClick={() => {
                        setSizeError(false);
                        if (szQty > 0) {
                          setSelectedSize(szName);
                        } else {
                          setWishlistSize(szName);
                          setWishlistSuccess(false);
                          setShowWishlistModal(true);
                        }
                      }}
                      className={`pdp-size-btn ${selectedSize === szName ? "selected" : ""} ${szQty <= 0 ? "out-of-stock" : ""}`}
                      title={szQty <= 0 ? "Out of Stock - Click to be notified" : ""}
                    >
                      {szName}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity & Actions */}
          <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem", marginTop: "1.5rem" }}>
            {product.stock > 0 ? (
              <div style={{ display: "flex", gap: "0.75rem", alignItems: "stretch" }}>
                <div style={{ display: "flex", alignItems: "center", border: "1px solid #cbd5e1", borderRadius: "8px", overflow: "hidden" }}>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    style={{ width: "40px", height: "100%", background: "#f8fafc", border: "none", cursor: "pointer", fontSize: "1.1rem", fontWeight: "700" }}
                  >
                    −
                  </button>
                  <span style={{ padding: "0 0.9rem", fontWeight: "700", fontSize: "0.95rem" }}>{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => q + 1)}
                    style={{ width: "40px", height: "100%", background: "#f8fafc", border: "none", cursor: "pointer", fontSize: "1.1rem", fontWeight: "700" }}
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="pdp-add-btn"
                  style={{ flex: 1, margin: 0 }}
                >
                  Add to Bag — Rs. {(displayPrice * quantity).toLocaleString()}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setWishlistSize(null);
                  setWishlistSuccess(false);
                  setShowWishlistModal(true);
                }}
                className="pdp-add-btn"
                style={{ background: "#475569", margin: 0 }}
              >
                Notify Me When Back in Stock
              </button>
            )}

            <button
              type="button"
              onClick={() => {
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
                setIsSavedFavorite(saved);
              }}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.5rem",
                padding: "0.85rem 1.2rem",
                borderRadius: "8px",
                border: isSavedFavorite ? "1px solid #e11d48" : "1px solid #cbd5e1",
                background: isSavedFavorite ? "rgba(225, 29, 72, 0.06)" : "#ffffff",
                color: isSavedFavorite ? "#e11d48" : "#0f172a",
                fontWeight: "600",
                fontSize: "0.82rem",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                cursor: "pointer",
              }}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill={isSavedFavorite ? "#e11d48" : "none"}
                stroke={isSavedFavorite ? "#e11d48" : "currentColor"}
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
              </svg>
              <span>{isSavedFavorite ? "Saved in Wishlist" : "Save to Wishlist"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Wishlist / Restock Notification Modal */}
      {showWishlistModal && (
        <div
          onClick={() => setShowWishlistModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.6)",
            backdropFilter: "blur(5px)",
            zIndex: 10060,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#ffffff",
              color: "#0f172a",
              borderRadius: "16px",
              width: "100%",
              maxWidth: "420px",
              padding: "1.75rem",
              boxShadow: "0 24px 60px rgba(0,0,0,0.25)",
            }}
          >
            {wishlistSuccess ? (
              <div style={{ textAlign: "center", padding: "1rem 0" }}>
                <div style={{ fontSize: "2.5rem", marginBottom: "0.75rem" }}>✅</div>
                <h3 style={{ margin: "0 0 0.5rem 0", fontSize: "1.2rem" }}>You&apos;re on the list!</h3>
                <p style={{ margin: "0 0 1.5rem 0", color: "#64748b", fontSize: "0.9rem", lineHeight: 1.5 }}>
                  We&apos;ll notify <strong>{wishlistPhone}</strong> via SMS/WhatsApp as soon as <strong>{product.name}</strong> {wishlistSize ? `(${wishlistSize})` : ""} is restocked.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowWishlistModal(false);
                    setWishlistPhone("");
                  }}
                  style={{
                    width: "100%",
                    padding: "0.85rem",
                    background: "#0f172a",
                    color: "#fff",
                    border: "none",
                    borderRadius: "8px",
                    fontWeight: "700",
                    cursor: "pointer",
                  }}
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleJoinWishlist} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: "700" }}>Restock Alert</h3>
                  <button
                    type="button"
                    onClick={() => setShowWishlistModal(false)}
                    style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "#64748b" }}
                  >
                    ✕
                  </button>
                </div>
                <p style={{ margin: 0, fontSize: "0.88rem", color: "#64748b", lineHeight: 1.5 }}>
                  Enter your phone number and we&apos;ll notify you when <strong>{product.name}</strong> {wishlistSize ? `(${wishlistSize})` : ""} is back in stock.
                </p>
                <input
                  type="tel"
                  placeholder="98XXXXXXXX"
                  value={wishlistPhone}
                  onChange={(e) => setWishlistPhone(e.target.value)}
                  required
                  style={{ padding: "0.85rem 1rem", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "0.95rem" }}
                />
                <button
                  type="submit"
                  disabled={wishlistLoading}
                  style={{
                    padding: "0.9rem",
                    background: "#0f172a",
                    color: "#fff",
                    border: "none",
                    borderRadius: "8px",
                    fontWeight: "700",
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                    cursor: wishlistLoading ? "wait" : "pointer",
                  }}
                >
                  {wishlistLoading ? "Saving..." : "Notify Me"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
