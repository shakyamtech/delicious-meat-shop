"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  getWishlist,
  removeWishlistItem,
  clearWishlist,
  type WishlistItem,
} from "@/lib/wishlist";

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

export default function WishlistDrawer() {
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<WishlistItem[]>([]);

  const loadWishlist = () => {
    setItems(getWishlist());
  };

  useEffect(() => {
    loadWishlist();

    const handleOpen = () => {
      loadWishlist();
      setIsOpen(true);
    };
    const handleUpdated = () => {
      loadWishlist();
    };

    window.addEventListener("open-wishlist", handleOpen);
    window.addEventListener("wishlist-updated", handleUpdated);
    window.addEventListener("storage", handleUpdated);

    return () => {
      window.removeEventListener("open-wishlist", handleOpen);
      window.removeEventListener("wishlist-updated", handleUpdated);
      window.removeEventListener("storage", handleUpdated);
    };
  }, []);

  const handleRemove = (id: string) => {
    setItems(removeWishlistItem(id));
  };

  const handleAddToBag = (item: WishlistItem) => {
    try {
      const savedCart = localStorage.getItem("lyka_cart");
      const cart = savedCart ? JSON.parse(savedCart) : [];
      cart.push({
        id: item.id,
        name: item.name,
        price: Number(item.price || 0),
        image: item.image,
        category: item.category || "",
        cost: item.cost,
        quantity: 1,
      });
      localStorage.setItem("lyka_cart", JSON.stringify(cart));
      window.dispatchEvent(
        new CustomEvent("cart-updated", { detail: { count: cart.length } })
      );
      setIsOpen(false);
      window.dispatchEvent(new CustomEvent("open-cart"));
    } catch {
      alert("Could not add item to bag.");
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div
        onClick={() => setIsOpen(false)}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(15, 23, 42, 0.55)",
          backdropFilter: "blur(5px)",
          zIndex: 10040,
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Saved Wishlist"
        style={{
          position: "fixed",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: "min(92vw, 480px)",
          maxHeight: "84vh",
          background: "#ffffff",
          borderRadius: "16px",
          boxShadow: "0 24px 60px rgba(15, 23, 42, 0.28)",
          zIndex: 10050,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "1.15rem 1.4rem",
            borderBottom: "1px solid #f1f5f9",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.55rem" }}>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="#e11d48"
              stroke="#e11d48"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
            </svg>
            <h2
              style={{
                margin: 0,
                fontSize: "1.05rem",
                fontWeight: "700",
                color: "#0f172a",
                letterSpacing: "0.02em",
              }}
            >
              Saved Wishlist ({items.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close Wishlist"
            style={{
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              borderRadius: "8px",
              width: "32px",
              height: "32px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "#334155",
              fontSize: "0.95rem",
            }}
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "1.1rem 1.4rem",
            display: "flex",
            flexDirection: "column",
            gap: "0.85rem",
          }}
        >
          {items.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "3rem 1rem",
                color: "#64748b",
              }}
            >
              <svg
                width="44"
                height="44"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#cbd5e1"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ marginBottom: "0.9rem" }}
              >
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
              </svg>
              <p
                style={{
                  margin: "0 0 0.35rem",
                  fontSize: "0.95rem",
                  fontWeight: "600",
                  color: "#0f172a",
                }}
              >
                Your wishlist is empty
              </p>
              <p style={{ margin: 0, fontSize: "0.82rem", lineHeight: 1.5 }}>
                Tap the heart icon on any product to save it here on this device.
              </p>
            </div>
          ) : (
            items.map((item) => {
              const needsSize =
                ["Meat", "Frozen", "Bulk", "Dairy"].includes(item.category || "") &&
                Boolean(item.sizes && item.sizes.trim() !== "");
              const isOutOfStock = item.stock === 0;
              const hasValidImage =
                item.image &&
                item.image.trim() !== "" &&
                !item.image.includes("placeholder") &&
                !item.image.includes("dummyimage.com");

              return (
                <div
                  key={item.id}
                  style={{
                    display: "flex",
                    gap: "0.85rem",
                    alignItems: "center",
                    padding: "0.7rem",
                    borderRadius: "12px",
                    border: "1px solid #e2e8f0",
                    background: "#ffffff",
                  }}
                >
                  <Link
                    href={`/product/${item.id}`}
                    onClick={() => setIsOpen(false)}
                    style={{
                      position: "relative",
                      width: "70px",
                      height: "84px",
                      borderRadius: "8px",
                      overflow: "hidden",
                      flexShrink: 0,
                      background: hasValidImage ? "#f1f5f9" : getCategoryGradient(item.category),
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      textDecoration: "none",
                    }}
                  >
                    {hasValidImage ? (
                      <Image
                        src={item.image}
                        alt={item.name}
                        fill
                        sizes="70px"
                        style={{ objectFit: "cover" }}
                      />
                    ) : (
                      <span style={{ fontSize: "1.6rem" }}>
                        {item.category === "Meat" ? "🥩" : item.category === "Frozen" ? "❄️" : item.category === "Bakery" ? "🥖" : item.category === "Dairy" ? "🥛" : "✨"}
                      </span>
                    )}
                  </Link>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Link
                      href={`/product/${item.id}`}
                      onClick={() => setIsOpen(false)}
                      style={{
                        textDecoration: "none",
                        color: "#0f172a",
                        fontWeight: "600",
                        fontSize: "0.88rem",
                        display: "block",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {item.name}
                    </Link>
                    <p
                      style={{
                        margin: "0.2rem 0 0.55rem",
                        fontSize: "0.82rem",
                        fontWeight: "700",
                        color: "#334155",
                      }}
                    >
                      Rs.{Number(item.price || 0).toLocaleString()}
                      {isOutOfStock && (
                        <span
                          style={{
                            marginLeft: "0.45rem",
                            fontSize: "0.66rem",
                            padding: "2px 6px",
                            borderRadius: "999px",
                            background: "#fee2e2",
                            color: "#b91c1c",
                            fontWeight: "700",
                            textTransform: "uppercase",
                          }}
                        >
                          Sold Out
                        </span>
                      )}
                    </p>

                    <div style={{ display: "flex", gap: "0.45rem" }}>
                      {isOutOfStock || needsSize ? (
                        <Link
                          href={`/product/${item.id}`}
                          onClick={() => setIsOpen(false)}
                          style={{
                            flex: 1,
                            textAlign: "center",
                            textDecoration: "none",
                            background: "#0f172a",
                            color: "#ffffff",
                            fontSize: "0.72rem",
                            fontWeight: "700",
                            letterSpacing: "0.06em",
                            textTransform: "uppercase",
                            padding: "0.45rem 0.7rem",
                            borderRadius: "7px",
                          }}
                        >
                          {isOutOfStock ? "View / Notify" : "Select Weight"}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAddToBag(item)}
                          style={{
                            flex: 1,
                            background: "#0f172a",
                            color: "#ffffff",
                            border: "none",
                            fontSize: "0.72rem",
                            fontWeight: "700",
                            letterSpacing: "0.06em",
                            textTransform: "uppercase",
                            padding: "0.45rem 0.7rem",
                            borderRadius: "7px",
                            cursor: "pointer",
                          }}
                        >
                          Add to Bag
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemove(item.id)}
                        aria-label={`Remove ${item.name} from wishlist`}
                        title="Remove"
                        style={{
                          background: "#f8fafc",
                          color: "#64748b",
                          border: "1px solid #e2e8f0",
                          fontSize: "0.74rem",
                          fontWeight: "600",
                          padding: "0.45rem 0.65rem",
                          borderRadius: "7px",
                          cursor: "pointer",
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div
            style={{
              padding: "0.85rem 1.4rem",
              borderTop: "1px solid #f1f5f9",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              background: "#f8fafc",
            }}
          >
            <span style={{ fontSize: "0.74rem", color: "#64748b" }}>
              Saved locally on this device
            </span>
            <button
              type="button"
              onClick={() => {
                clearWishlist();
                setItems([]);
              }}
              style={{
                background: "none",
                border: "none",
                color: "#e11d48",
                fontSize: "0.76rem",
                fontWeight: "700",
                cursor: "pointer",
                padding: 0,
              }}
            >
              Clear All
            </button>
          </div>
        )}
      </div>
    </>
  );
}
