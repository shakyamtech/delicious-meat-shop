"use client";

import { useState, useEffect } from "react";
import Image from "next/image";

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

export default function CartDrawer() {
  const [isOpen, setIsOpen] = useState(false);
  const [cart, setCart] = useState<any[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [showQR, setShowQR] = useState(false);
  const [paymentScreenshot, setPaymentScreenshot] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const loadCart = () => {
    try {
      const saved = localStorage.getItem("lyka_cart");
      setCart(saved ? JSON.parse(saved) : []);
    } catch {
      setCart([]);
    }
  };

  useEffect(() => {
    loadCart();

    const handleOpenCart = () => {
      loadCart();
      setShowQR(false);
      setIsOpen(true);
    };

    const handleCartUpdated = () => {
      loadCart();
    };

    window.addEventListener("open-cart", handleOpenCart);
    window.addEventListener("cart-updated", handleCartUpdated);
    window.addEventListener("storage", handleCartUpdated);

    return () => {
      window.removeEventListener("open-cart", handleOpenCart);
      window.removeEventListener("cart-updated", handleCartUpdated);
      window.removeEventListener("storage", handleCartUpdated);
    };
  }, []);

  const removeFromCart = (index: number) => {
    const updated = [...cart];
    updated.splice(index, 1);
    setCart(updated);
    localStorage.setItem("lyka_cart", JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent("cart-updated", { detail: { count: updated.length } }));
  };

  const totalBill = cart.reduce((sum, item) => sum + Number(item.price || 0), 0);

  const handleProceedToPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setShowQR(true);
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentScreenshot) {
      alert("Please upload your payment screenshot before submitting.");
      return;
    }

    setIsProcessing(true);
    const formData = new FormData();
    formData.append("items", JSON.stringify(cart));
    formData.append("total", totalBill.toString());
    formData.append("name", customerName || "Meatly Guest");
    formData.append("email", customerEmail || "guest@themeatly.com");
    formData.append("phone", customerPhone);
    formData.append("address", customerAddress);
    formData.append("screenshot", paymentScreenshot);

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();

      if (data.success) {
        setCart([]);
        localStorage.removeItem("lyka_cart");
        window.dispatchEvent(new CustomEvent("cart-updated", { detail: { count: 0 } }));
        setIsOpen(false);
        setTimeout(() => {
          window.location.href = `/success?orderId=${data.orderId}&total=${totalBill}&status=pending&nt=${data.notificationTimestamp || ""}`;
        }, 100);
      } else {
        alert(`Failed to submit order: ${data.error || "Please check your connection"}`);
        setIsProcessing(false);
      }
    } catch {
      alert("Network error.");
      setIsProcessing(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={() => setIsOpen(false)}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.55)",
        backdropFilter: "blur(5px)",
        zIndex: 10040,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "2.5rem 1rem 1rem",
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shopping Bag"
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "relative",
          width: "100%",
          maxWidth: "440px",
          maxHeight: "82vh",
          background: "#ffffff",
          color: "#0f172a",
          borderRadius: "10px 10px 36px 36px",
          border: "2px solid #cbd5e1",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 24px 60px rgba(0, 0, 0, 0.3)",
          marginTop: "18px",
        }}
      >
        {/* Shopping Bag Handle */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            top: "-34px",
            left: "50%",
            transform: "translateX(-50%)",
            width: "104px",
            height: "36px",
            border: "3.5px solid #cbd5e1",
            borderBottom: "none",
            borderRadius: "28px 28px 0 0",
            background: "transparent",
            pointerEvents: "none",
          }}
        />

        {/* Modal Header */}
        <div
          style={{
            padding: "1.2rem 1.5rem",
            borderBottom: "1px solid #e2e8f0",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
            <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "700", letterSpacing: "0.04em", textTransform: "uppercase" }}>
              Your Bag ({cart.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close bag"
            style={{
              background: "#f1f5f9",
              color: "#0f172a",
              border: "none",
              borderRadius: "50%",
              width: "32px",
              height: "32px",
              fontSize: "1rem",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            ✕
          </button>
        </div>

        {/* Drawer Body */}
        <div style={{ flex: 1, overflowY: "auto", padding: "1.25rem 1.5rem" }}>
          {cart.length === 0 ? (
            <div style={{ textAlign: "center", padding: "3rem 1rem" }}>
              <div style={{ display: "flex", justifyContent: "center", marginBottom: "0.85rem", color: "#0f172a", opacity: 0.8 }}>
                <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <path d="M16 10a4 4 0 0 1-8 0" />
                </svg>
              </div>
              <h3 style={{ margin: "0 0 0.4rem 0", fontSize: "1.1rem", fontWeight: "600" }}>Your bag is empty</h3>
              <p style={{ margin: "0 0 1.5rem 0", fontSize: "0.85rem", color: "#64748b" }}>
                Add fresh cuts, dairy, or frozen specials to see them here.
              </p>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                style={{
                  padding: "0.8rem 1.5rem",
                  background: "#0f172a",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "8px",
                  fontSize: "0.82rem",
                  fontWeight: "600",
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  cursor: "pointer",
                }}
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            <>
              <ul style={{ listStyle: "none", padding: "2px 0 8px 0", margin: "0 0 1rem 0", display: "flex", flexDirection: "row", gap: "0.65rem", overflowX: "auto" }}>
                {cart.map((item, index) => {
                  const hasValidImage = item.image && item.image.trim() !== "" && !item.image.includes("placeholder") && !item.image.includes("dummyimage.com");
                  return (
                    <li
                      key={index}
                      title={`${item.name}${item.selectedSize ? ` (${item.selectedSize})` : ""}`}
                      style={{
                        flex: "0 0 auto",
                        width: "118px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "0.45rem",
                        padding: "0.5rem",
                        border: "1px solid #e2e8f0",
                        borderRadius: "12px",
                        background: "#f8fafc",
                        position: "relative",
                      }}
                    >
                      <div
                        style={{
                          width: "100%",
                          aspectRatio: "3 / 4",
                          borderRadius: "8px",
                          overflow: "hidden",
                          background: hasValidImage ? "#f4f1ec" : getCategoryGradient(item.category),
                          border: "1px solid #e2e8f0",
                          position: "relative",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {hasValidImage ? (
                          <img
                            src={item.image}
                            alt={item.name || "Product"}
                            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                          />
                        ) : (
                          <span style={{ fontSize: "1.8rem", filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.3))" }}>
                            {item.category === "Meat" ? "🥩" : item.category === "Frozen" ? "❄️" : item.category === "Bakery" ? "🥖" : item.category === "Dairy" ? "🥛" : "✨"}
                          </span>
                        )}
                        {item.selectedSize && (
                          <span
                            style={{
                              position: "absolute",
                              bottom: "4px",
                              left: "4px",
                              background: "rgba(15, 23, 42, 0.85)",
                              color: "#ffffff",
                              fontSize: "0.62rem",
                              fontWeight: "700",
                              padding: "1px 6px",
                              borderRadius: "999px",
                            }}
                          >
                            {item.selectedSize}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => removeFromCart(index)}
                          title="Remove item"
                          style={{
                            position: "absolute",
                            top: "4px",
                            right: "4px",
                            background: "rgba(255, 255, 255, 0.92)",
                            color: "#ef4444",
                            border: "1px solid rgba(239, 68, 68, 0.25)",
                            borderRadius: "50%",
                            width: "20px",
                            height: "20px",
                            fontSize: "0.65rem",
                            fontWeight: "700",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            padding: 0,
                            boxShadow: "0 2px 6px rgba(0,0,0,0.12)",
                          }}
                        >
                          ✕
                        </button>
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ fontSize: "0.75rem", display: "block", color: "#0f172a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {item.name}
                        </strong>
                        <span style={{ fontSize: "0.72rem", fontWeight: "600", color: "#475569", marginTop: "1px", display: "block" }}>
                          NPR {Number(item.price || 0).toLocaleString()}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "0.9rem 0",
                  borderTop: "2px solid #e2e8f0",
                  borderBottom: "1px solid #e2e8f0",
                  marginBottom: "1.25rem",
                  fontSize: "1.05rem",
                  fontWeight: "700",
                }}
              >
                <span>Total</span>
                <span>NPR {totalBill.toLocaleString()}</span>
              </div>

              {!showQR ? (
                <form onSubmit={handleProceedToPayment} style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  <input
                    type="text"
                    placeholder="Full Name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    required
                    style={{ padding: "0.75rem 0.9rem", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "0.88rem" }}
                  />
                  <input
                    type="email"
                    placeholder="Email Address"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    required
                    style={{ padding: "0.75rem 0.9rem", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "0.88rem" }}
                  />
                  <input
                    type="tel"
                    placeholder="Phone Number"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    required
                    style={{ padding: "0.75rem 0.9rem", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "0.88rem" }}
                  />
                  <textarea
                    placeholder="Delivery Address (e.g., Imadole Area)"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    required
                    rows={2}
                    style={{ padding: "0.75rem 0.9rem", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "0.88rem", resize: "vertical" }}
                  />
                  <button
                    type="submit"
                    style={{
                      padding: "0.95rem",
                      background: "#0f172a",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: "8px",
                      fontSize: "0.85rem",
                      fontWeight: "700",
                      letterSpacing: "0.08em",
                      textTransform: "uppercase",
                      cursor: "pointer",
                      marginTop: "0.25rem",
                    }}
                  >
                    Proceed to Payment
                  </button>
                </form>
              ) : (
                <form onSubmit={handleFinalSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                  <div style={{ border: "1px solid #e2e8f0", borderRadius: "10px", padding: "1rem", background: "#f8fafc", textAlign: "center" }}>
                    <p style={{ fontSize: "0.75rem", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.08em", margin: "0 0 0.75rem 0", color: "#475569" }}>
                      Step 2 — Scan &amp; Pay NPR {totalBill.toLocaleString()}
                    </p>
                    <div style={{ margin: "0 auto", width: "200px", height: "200px", position: "relative" }}>
                      <Image
                        src={`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/site-assets/qr.png?v=${Date.now()}`}
                        alt="Payment QR Code"
                        fill
                        style={{ objectFit: "contain" }}
                        unoptimized={true}
                        onError={(e) => {
                          const target = e.target as HTMLElement;
                          target.style.display = "none";
                          target.parentElement!.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#999;font-size:0.85rem;text-align:center;">QR not uploaded yet.<br/>Check Admin Dashboard.</div>';
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: "0.75rem", fontWeight: "600", letterSpacing: "0.05em", textTransform: "uppercase", color: "#475569", marginBottom: "0.35rem", display: "block" }}>
                      Upload Payment Screenshot:
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setPaymentScreenshot(e.target.files?.[0] || null)}
                      required
                      style={{ fontSize: "0.85rem", width: "100%" }}
                    />
                  </div>

                  <div style={{ display: "flex", gap: "0.65rem" }}>
                    <button
                      type="button"
                      onClick={() => setShowQR(false)}
                      style={{ flex: 1, padding: "0.85rem", background: "#f1f5f9", color: "#0f172a", border: "1px solid #cbd5e1", borderRadius: "8px", cursor: "pointer", fontSize: "0.82rem", fontWeight: "600" }}
                    >
                      ← Back
                    </button>
                    <button
                      type="submit"
                      disabled={isProcessing}
                      style={{ flex: 2, padding: "0.85rem", background: "#0f172a", color: "#ffffff", border: "none", borderRadius: "8px", cursor: isProcessing ? "wait" : "pointer", fontSize: "0.82rem", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.06em" }}
                    >
                      {isProcessing ? "Uploading..." : "Submit Payment"}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
