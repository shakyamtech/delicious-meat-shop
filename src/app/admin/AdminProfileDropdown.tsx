"use client";

import { useState } from "react";

interface AdminProfileDropdownProps {
  currentUser: any;
  setCurrentUser: (user: any) => void;
  themeMode: "light" | "dark" | "auto";
  setThemeMode: (mode: "light" | "dark" | "auto") => void;
  onLogout: () => void;
  onConfirmDeleteUser?: (user: any, onConfirm: () => Promise<void>) => void;
}

export default function AdminProfileDropdown({
  currentUser,
  setCurrentUser,
  themeMode,
  setThemeMode,
  onLogout,
}: AdminProfileDropdownProps) {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [openSection, setOpenSection] = useState<"profile" | "theme" | null>(null);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState("");

  const isSuperAdmin = currentUser?.email === "shakya.mahes@gmail.com";

  const toggleSection = (section: "profile" | "theme") => {
    setOpenSection((prev) => (prev === section ? null : section));
  };

  const handleUpdateMyName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDisplayName.trim()) return;
    try {
      const res = await fetch("/api/users", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: currentUser.id, displayName: newDisplayName.trim() }),
      });
      if (res.ok) {
        const updated = { ...currentUser, displayName: newDisplayName.trim() };
        setCurrentUser(updated);
        localStorage.setItem("adminUser", JSON.stringify(updated));
        setNewDisplayName("");
        alert("Name updated successfully!");
      } else {
        alert("Failed to update name.");
      }
    } catch (err) {
      console.error(err);
      alert("Failed to update name.");
    }
  };

  const userInitials = (currentUser?.displayName || currentUser?.email || "A").slice(0, 2).toUpperCase();

  if (!currentUser) return null;

  return (
    <div style={{ position: "relative" }}>
      <button
        onClick={() => setIsProfileOpen(!isProfileOpen)}
        title={`${currentUser.displayName || currentUser.email} (${isSuperAdmin ? "Super Admin" : currentUser.role || "Admin"})`}
        style={{
          width: "44px",
          height: "44px",
          padding: 0,
          borderRadius: "50%",
          background: "linear-gradient(135deg, #6366f1 0%, #ec4899 100%)",
          color: "white",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: "800",
          fontSize: "0.95rem",
          border: isProfileOpen ? "2px solid #818cf8" : "2px solid var(--admin-border)",
          cursor: "pointer",
          boxShadow: isProfileOpen ? "0 0 0 4px rgba(99, 102, 241, 0.25)" : "0 4px 14px rgba(99, 102, 241, 0.3)",
          transition: "all 0.2s ease",
        }}
      >
        {userInitials}
      </button>

      {isProfileOpen && (
        <>
          <div
            onClick={() => setIsProfileOpen(false)}
            style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", zIndex: 9999 }}
          />

          <div
            style={{
              position: "absolute",
              top: "calc(100% + 12px)",
              right: 0,
              width: "400px",
              maxWidth: "calc(100vw - 2rem)",
              background: "var(--admin-card)",
              borderRadius: "20px",
              border: "1px solid var(--admin-border)",
              boxShadow: "0 20px 60px -10px rgba(0, 0, 0, 0.4), 0 10px 20px -5px rgba(0, 0, 0, 0.2)",
              zIndex: 10000,
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              maxHeight: "80vh",
            }}
          >
            {/* User Profile Banner Header */}
            <div
              style={{
                padding: "1.2rem 1.5rem",
                background: "linear-gradient(135deg, rgba(99, 102, 241, 0.12) 0%, rgba(236, 72, 153, 0.12) 100%)",
                borderBottom: "1px solid var(--admin-border)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                <div
                  style={{
                    width: "46px",
                    height: "46px",
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #6366f1 0%, #ec4899 100%)",
                    color: "white",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: "900",
                    fontSize: "1.2rem",
                    boxShadow: "0 4px 12px rgba(99, 102, 241, 0.4)",
                  }}
                >
                  {userInitials}
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "800", color: "var(--admin-text)" }}>
                    {currentUser.displayName || "No Name Set"}
                  </h3>
                  <span style={{ fontSize: "0.75rem", color: "var(--admin-text-muted)", display: "block", marginTop: "2px" }}>
                    {currentUser.email}
                  </span>
                </div>
              </div>
              <span
                style={{
                  fontSize: "0.65rem",
                  fontWeight: "bold",
                  background: "#6366f1",
                  color: "white",
                  padding: "2px 8px",
                  borderRadius: "50px",
                }}
              >
                {isSuperAdmin ? "Super Admin" : currentUser.role || "Admin"}
              </span>
            </div>

            {/* Dropdown Accordion Content */}
            <div style={{ padding: "0.75rem", overflowY: "auto", flex: 1, maxHeight: "420px", display: "flex", flexDirection: "column", gap: "0.35rem" }}>
              {/* Profile */}
              <div style={{ borderRadius: "12px", border: openSection === "profile" ? "1px solid rgba(99, 102, 241, 0.45)" : "1px solid transparent", background: openSection === "profile" ? "rgba(99, 102, 241, 0.06)" : "transparent", transition: "all 0.2s" }}>
                <button
                  type="button"
                  onClick={() => toggleSection("profile")}
                  style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0.7rem 0.85rem", background: "transparent", border: "none", cursor: "pointer", color: "var(--admin-text)", textAlign: "left" }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                    <span style={{ fontSize: "1.05rem" }}>👤</span>
                    <div>
                      <div style={{ fontSize: "0.86rem", fontWeight: "600", color: "var(--admin-text)" }}>Profile</div>
                      <div style={{ fontSize: "0.72rem", color: "var(--admin-text-muted)" }}>Update display name</div>
                    </div>
                  </div>
                  <span style={{ fontSize: "0.75rem", color: "var(--admin-text-muted)", transform: openSection === "profile" ? "rotate(90deg)" : "rotate(0deg)", transition: "transform 0.2s" }}>❯</span>
                </button>
                {openSection === "profile" && (
                  <div style={{ padding: "0.25rem 0.85rem 0.85rem" }}>
                    <form onSubmit={handleUpdateMyName} style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                      <input
                        type="text"
                        placeholder="Enter new display name"
                        value={newDisplayName}
                        onChange={(e) => setNewDisplayName(e.target.value)}
                        style={{
                          padding: "0.65rem 0.85rem",
                          borderRadius: "8px",
                          border: "1px solid var(--admin-border)",
                          background: "var(--admin-bg)",
                          color: "var(--admin-text)",
                          fontSize: "0.83rem",
                        }}
                      />
                      <button
                        type="submit"
                        style={{
                          padding: "0.65rem",
                          borderRadius: "8px",
                          background: "#6366f1",
                          color: "white",
                          border: "none",
                          fontWeight: "600",
                          fontSize: "0.82rem",
                          cursor: "pointer",
                        }}
                      >
                        Save Display Name
                      </button>
                    </form>
                  </div>
                )}
              </div>

              {/* Theme */}
              <div style={{ borderRadius: "12px", border: openSection === "theme" ? "1px solid rgba(99, 102, 241, 0.45)" : "1px solid transparent", background: openSection === "theme" ? "rgba(99, 102, 241, 0.06)" : "transparent", transition: "all 0.2s" }}>
                <button
                  type="button"
                  onClick={() => toggleSection("theme")}
                  style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0.7rem 0.85rem", background: "transparent", border: "none", cursor: "pointer", color: "var(--admin-text)", textAlign: "left" }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                    <span style={{ fontSize: "1.05rem" }}>🎨</span>
                    <div>
                      <div style={{ fontSize: "0.86rem", fontWeight: "600", color: "var(--admin-text)" }}>Interface Theme</div>
                      <div style={{ fontSize: "0.72rem", color: "var(--admin-text-muted)", textTransform: "capitalize" }}>Current: {themeMode}</div>
                    </div>
                  </div>
                  <span style={{ fontSize: "0.75rem", color: "var(--admin-text-muted)", transform: openSection === "theme" ? "rotate(90deg)" : "rotate(0deg)", transition: "transform 0.2s" }}>❯</span>
                </button>
                {openSection === "theme" && (
                  <div style={{ padding: "0.25rem 0.85rem 0.85rem" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.65rem" }}>
                      {[
                        { mode: "light", icon: "☀️", label: "Light" },
                        { mode: "dark", icon: "🌙", label: "Dark" },
                        { mode: "auto", icon: "🕒", label: "Auto" },
                      ].map((item) => (
                        <button
                          key={item.mode}
                          type="button"
                          onClick={() => {
                            const mode = item.mode as "light" | "dark" | "auto";
                            setThemeMode(mode);
                            localStorage.setItem("adminThemeMode", mode);
                          }}
                          style={{
                            padding: "0.7rem 0.4rem",
                            borderRadius: "10px",
                            border: themeMode === item.mode ? "2px solid #6366f1" : "1px solid var(--admin-border)",
                            background: themeMode === item.mode ? "rgba(99, 102, 241, 0.12)" : "var(--admin-bg)",
                            color: "var(--admin-text)",
                            cursor: "pointer",
                            textAlign: "center",
                          }}
                        >
                          <div style={{ fontSize: "1.1rem", marginBottom: "0.15rem" }}>{item.icon}</div>
                          <div style={{ fontWeight: "600", fontSize: "0.75rem" }}>{item.label}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* About Modal Trigger */}
              <div style={{ borderRadius: "12px", border: "1px solid transparent", transition: "all 0.2s" }}>
                <button
                  type="button"
                  onClick={() => {
                    setIsProfileOpen(false);
                    setShowAboutModal(true);
                  }}
                  style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0.7rem 0.85rem", background: "transparent", border: "none", cursor: "pointer", color: "var(--admin-text)", textAlign: "left" }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                    <span style={{ fontSize: "1.05rem" }}>ℹ️</span>
                    <div>
                      <div style={{ fontSize: "0.86rem", fontWeight: "600", color: "var(--admin-text)" }}>About Meatly Suite</div>
                      <div style={{ fontSize: "0.72rem", color: "var(--admin-text-muted)" }}>v2.0 Cold Store Edition • Changelog</div>
                    </div>
                  </div>
                  <span style={{ fontSize: "0.75rem", color: "var(--admin-text-muted)" }}>❯</span>
                </button>
              </div>
            </div>

            {/* Footer Logout */}
            <div style={{ padding: "0.8rem 1.2rem", borderTop: "1px solid var(--admin-border)", background: "rgba(0,0,0,0.02)" }}>
              <button
                onClick={onLogout}
                style={{
                  width: "100%",
                  padding: "0.7rem",
                  background: "#ef4444",
                  color: "white",
                  border: "none",
                  borderRadius: "10px",
                  fontWeight: "bold",
                  cursor: "pointer",
                  fontSize: "0.85rem",
                  boxShadow: "0 4px 12px rgba(239, 68, 68, 0.2)",
                }}
              >
                🚪 Logout Account
              </button>
            </div>
          </div>
        </>
      )}

      {/* About & Changelog Modal */}
      {showAboutModal && (
        <div
          onClick={() => setShowAboutModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.78)",
            backdropFilter: "blur(6px)",
            zIndex: 10090,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "var(--admin-card)",
              color: "var(--admin-text)",
              border: "1px solid var(--admin-border)",
              borderRadius: "20px",
              width: "100%",
              maxWidth: "560px",
              maxHeight: "86vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.45)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "1.35rem 1.5rem",
                background: "linear-gradient(135deg, rgba(99, 102, 241, 0.14) 0%, rgba(236, 72, 153, 0.12) 100%)",
                borderBottom: "1px solid var(--admin-border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "1rem",
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", flexWrap: "wrap" }}>
                  <h2 style={{ margin: 0, fontSize: "1.18rem", fontWeight: "800" }}>The Meatly Admin Suite</h2>
                  <span style={{ fontSize: "0.68rem", fontWeight: "700", background: "#6366f1", color: "white", padding: "2px 9px", borderRadius: "999px" }}>
                    v2.0 Cold Store
                  </span>
                </div>
                <p style={{ margin: "4px 0 0 0", fontSize: "0.78rem", color: "var(--admin-text-muted)" }}>
                  System Overview &amp; Update Changelog History
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAboutModal(false)}
                style={{
                  background: "var(--admin-bg)",
                  border: "1px solid var(--admin-border)",
                  color: "var(--admin-text)",
                  borderRadius: "50%",
                  width: "32px",
                  height: "32px",
                  cursor: "pointer",
                  fontSize: "0.9rem",
                  flexShrink: 0,
                }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: "1rem 1.5rem 0", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
              <div style={{ background: "var(--admin-bg)", padding: "0.75rem 0.9rem", borderRadius: "10px", border: "1px solid var(--admin-border)" }}>
                <div style={{ fontSize: "0.68rem", color: "var(--admin-text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Database Engine</div>
                <div style={{ fontSize: "0.84rem", fontWeight: "700", color: "#10b981", marginTop: "2px" }}>🟢 Supabase Realtime DB</div>
              </div>
              <div style={{ background: "var(--admin-bg)", padding: "0.75rem 0.9rem", borderRadius: "10px", border: "1px solid var(--admin-border)" }}>
                <div style={{ fontSize: "0.68rem", color: "var(--admin-text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Build Environment</div>
                <div style={{ fontSize: "0.84rem", fontWeight: "700", color: "var(--admin-text)", marginTop: "2px" }}>Next.js 16 • Vercel Cloud</div>
              </div>
            </div>

            <div style={{ padding: "1.2rem 1.5rem", overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: "1rem" }}>
              {[
                {
                  version: "v2.0 — Full LYKA-Grade Upgrade",
                  date: "Dec 22, 2026",
                  badge: "Current",
                  items: [
                    "Embedded Accounting Suite inside persistent Admin sidebar (Daybook, P&L, Balance Sheet, Stock Valuation)",
                    "Shopify-style Analytics Dashboard with period filter and 4 KPI cards (2x2 mobile)",
                    "Global bottom-right Toast Notification system across Storefront & Admin",
                    "Multi-image Product Gallery Manager, 3:4 Image Cropper & 3:1 Logo Cropper",
                    "Dedicated /category/[slug] pages, centered Bag modal, and localStorage Wishlist Drawer",
                    "Settings 2-column Bento layout with Danger Zone Reset Transactions modal",
                    "POS Phone-first returning customer auto-fill & Named Customer default",
                  ],
                },
                {
                  version: "v1.0 — Cold Store Foundation",
                  date: "Earlier",
                  items: [
                    "Weight/portion variants (kg/gm/Litre/ml/Packet) with decimal quantity support",
                    "Quick POS sale with Nepali Date (BS) bill printing",
                    "Supabase keep-alive cron & ping endpoints",
                  ],
                },
              ].map((release) => (
                <div
                  key={release.version}
                  style={{
                    background: "var(--admin-bg)",
                    border: "1px solid var(--admin-border)",
                    borderRadius: "12px",
                    padding: "1rem 1.1rem",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", marginBottom: "0.6rem", flexWrap: "wrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                      <strong style={{ fontSize: "0.88rem", color: "var(--admin-text)" }}>{release.version}</strong>
                      {release.badge && (
                        <span style={{ fontSize: "0.64rem", fontWeight: "700", background: "rgba(16, 185, 129, 0.16)", color: "#10b981", padding: "2px 7px", borderRadius: "999px" }}>
                          {release.badge}
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: "0.72rem", color: "var(--admin-text-muted)" }}>{release.date}</span>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: "1.15rem", display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.79rem", color: "var(--admin-text-muted)", lineHeight: 1.45 }}>
                    {release.items.map((entry, idx) => (
                      <li key={idx}>{entry}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div style={{ padding: "0.9rem 1.5rem", borderTop: "1px solid var(--admin-border)", display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => setShowAboutModal(false)}
                style={{
                  padding: "0.65rem 1.4rem",
                  borderRadius: "10px",
                  border: "none",
                  background: "#6366f1",
                  color: "white",
                  fontWeight: "700",
                  fontSize: "0.84rem",
                  cursor: "pointer",
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
