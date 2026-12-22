"use client";

import Link from "next/link";

interface EmptyToteStateProps {
  title?: string;
  subtitle?: string;
  primaryHref?: string;
  primaryLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  onPrimaryClick?: () => void;
}

export default function EmptyToteState({
  title = "Fresh Stock Arriving Soon",
  subtitle = "Our cold store is restocking fresh cuts and specials for this section. Explore our other available items in the meantime!",
  primaryHref = "/category/All",
  primaryLabel = "Explore All Items",
  secondaryHref = "/",
  secondaryLabel = "Back to Home",
  onPrimaryClick,
}: EmptyToteStateProps) {
  return (
    <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "center", padding: "3.5rem 1rem 2rem" }}>
      <div
        style={{
          position: "relative",
          width: "100%",
          maxWidth: "380px",
          background: "#ffffff",
          border: "2px solid #e2e8f0",
          borderRadius: "12px 12px 40px 40px",
          padding: "2.4rem 1.8rem 2rem",
          textAlign: "center",
          boxShadow: "0 18px 45px rgba(15, 23, 42, 0.08)",
        }}
      >
        {/* Bag Handle */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            top: "-34px",
            left: "50%",
            transform: "translateX(-50%)",
            width: "104px",
            height: "36px",
            border: "3.5px solid #e2e8f0",
            borderBottom: "none",
            borderRadius: "28px 28px 0 0",
            background: "transparent",
            pointerEvents: "none",
          }}
        />

        <div
          style={{
            display: "inline-block",
            fontSize: "0.66rem",
            fontWeight: "700",
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: "#64748b",
            border: "1px solid #cbd5e1",
            borderRadius: "4px",
            padding: "0.25rem 0.7rem",
            marginBottom: "1rem",
          }}
        >
          THE MEATLY
        </div>

        <div style={{ display: "flex", justifyContent: "center", marginBottom: "0.75rem", color: "#0f172a" }}>
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
            <line x1="3" y1="6" x2="21" y2="6" />
            <path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
        </div>

        <h3 style={{ margin: "0 0 0.5rem 0", fontSize: "1.15rem", fontWeight: "700", color: "#0f172a" }}>
          {title}
        </h3>

        <p style={{ margin: "0 0 1.5rem 0", fontSize: "0.85rem", color: "#64748b", lineHeight: 1.55 }}>
          {subtitle}
        </p>

        <div style={{ display: "flex", gap: "0.6rem", justifyContent: "center", flexWrap: "wrap" }}>
          {onPrimaryClick ? (
            <button
              type="button"
              onClick={onPrimaryClick}
              style={{
                padding: "0.72rem 1.25rem",
                background: "#0f172a",
                color: "#ffffff",
                border: "none",
                borderRadius: "8px",
                fontSize: "0.78rem",
                fontWeight: "700",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                cursor: "pointer",
              }}
            >
              {primaryLabel}
            </button>
          ) : (
            <Link
              href={primaryHref}
              style={{
                padding: "0.72rem 1.25rem",
                background: "#0f172a",
                color: "#ffffff",
                borderRadius: "8px",
                textDecoration: "none",
                fontSize: "0.78rem",
                fontWeight: "700",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
              }}
            >
              {primaryLabel}
            </Link>
          )}

          {secondaryHref && (
            <Link
              href={secondaryHref}
              style={{
                padding: "0.72rem 1.15rem",
                background: "#f1f5f9",
                color: "#0f172a",
                border: "1px solid #cbd5e1",
                borderRadius: "8px",
                textDecoration: "none",
                fontSize: "0.78rem",
                fontWeight: "600",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
              }}
            >
              {secondaryLabel}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
