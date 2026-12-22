"use client";

import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import SiteLogo from "./SiteLogo";
import CartDrawer from "../components/CartDrawer";
import WishlistDrawer from "../components/WishlistDrawer";
import { getWishlist } from "@/lib/wishlist";

export default function Navigation() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [wishlistCount, setWishlistCount] = useState(0);
  const [isMounted, setIsMounted] = useState(false);
  const [adminUnreadCount, setAdminUnreadCount] = useState(0);
  const [categories, setCategories] = useState<any[]>([]);
  const playedSoundsRef = useRef<Set<number>>(new Set());
  const lastSoundTimeRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const handleClearAdminUnread = () => {
    setAdminUnreadCount(0);
    localStorage.setItem("lyka_notifications_cleared_at", Date.now().toString());
    window.dispatchEvent(new Event("storage"));
  };

  const handleSearchClick = (e: React.MouseEvent) => {
    const searchInput = document.getElementById("product-search");
    if (searchInput) {
      e.preventDefault();
      const yOffset = -120;
      const y = searchInput.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior: "smooth" });
      setTimeout(() => {
        searchInput.focus();
        searchInput.classList.add("search-highlight-blink");
        setTimeout(() => {
          searchInput.classList.remove("search-highlight-blink");
        }, 2200);
      }, 350);
    }
  };

  useEffect(() => {
    if (pathname?.startsWith("/admin")) {
      handleClearAdminUnread();
    }
  }, [pathname]);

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
    const admin = localStorage.getItem("adminUser");
    if (!admin) return;

    const pageLoadTime = Date.now();
    let lastCheck = pageLoadTime - 24 * 60 * 60 * 1000;
    const interval = setInterval(async () => {
      try {
        const clearedAt = Number(localStorage.getItem("lyka_notifications_cleared_at") || 0);
        const res = await fetch(`/api/notifications?since=${Math.max(lastCheck, clearedAt)}`);
        const data = await res.json();
        if (data.length > 0) {
          const purchaseNotifications = data.filter((n: any) => n.timestamp > clearedAt && n.type === "PURCHASE");
          setAdminUnreadCount((prev) => prev + purchaseNotifications.length);

          data.forEach((n: any) => {
            const nowTime = Date.now();
            const lastPlayedTs = localStorage.getItem("lyka_last_sound_ts");

            if (
              n.timestamp > pageLoadTime &&
              !playedSoundsRef.current.has(n.timestamp) &&
              lastPlayedTs !== n.timestamp.toString() &&
              nowTime - lastSoundTimeRef.current > 1000
            ) {
              setTimeout(() => {
                const reCheckLastPlayed = localStorage.getItem("lyka_last_sound_ts");
                const reCheckClearedAt = Number(localStorage.getItem("lyka_notifications_cleared_at") || 0);
                if (reCheckLastPlayed === n.timestamp.toString() || n.timestamp <= reCheckClearedAt) return;

                const claimKey = `lyka_sound_claim_${n.timestamp}`;
                const alreadyClaimed = localStorage.getItem(claimKey);
                if (!alreadyClaimed && n.type === "PURCHASE") {
                  localStorage.setItem(claimKey, "claimed");
                  const isSuccessPage = window.location.pathname.includes("/success");
                  if (!isSuccessPage) playSweetDing();

                  localStorage.setItem("lyka_last_sound_ts", n.timestamp.toString());
                  lastSoundTimeRef.current = Date.now();
                  setTimeout(() => localStorage.removeItem(claimKey), 10000);
                }
              }, Math.random() * 500);

              playedSoundsRef.current.add(n.timestamp);
            }
          });
          const maxTs = Math.max(...data.map((n: any) => n.timestamp));
          lastCheck = maxTs + 1;
        }
      } catch {}
    }, 5000);

    const handleStorage = (e: StorageEvent) => {
      if (e.key === "lyka_notifications_cleared_at") {
        setAdminUnreadCount(0);
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => {
      clearInterval(interval);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  useEffect(() => {
    setIsMounted(true);
    const handleCartUpdate = (e: any) => {
      setCartCount(e.detail?.count || 0);
    };
    const handleWishlistUpdate = (e: any) => {
      setWishlistCount(typeof e.detail?.count === "number" ? e.detail.count : getWishlist().length);
    };
    const handleStorageSync = () => {
      setWishlistCount(getWishlist().length);
    };
    window.addEventListener("cart-updated", handleCartUpdate);
    window.addEventListener("wishlist-updated", handleWishlistUpdate);
    window.addEventListener("storage", handleStorageSync);
    const saved = localStorage.getItem("lyka_cart");
    if (saved) {
      try {
        setCartCount(JSON.parse(saved).length);
      } catch {}
    }
    setWishlistCount(getWishlist().length);
    return () => {
      window.removeEventListener("cart-updated", handleCartUpdate);
      window.removeEventListener("wishlist-updated", handleWishlistUpdate);
      window.removeEventListener("storage", handleStorageSync);
    };
  }, []);

  useEffect(() => {
    fetch("/api/categories")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setCategories(data);
      });
  }, []);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const toggleMenu = () => setIsOpen(!isOpen);
  const closeMenu = () => setIsOpen(false);

  const VISIBLE_COUNT = 5;
  const visibleCategories = categories.slice(0, VISIBLE_COUNT);
  const extraCategories = categories.slice(VISIBLE_COUNT);

  return (
    <>
      <div className="sticky-nav-wrapper">
        {/* Announcement Bar */}
        <div className="announcement-bar">
          <div className="announcement-content">
            ✦ Free delivery on orders above NPR 3,000 &nbsp;&nbsp;&nbsp; ✦ Fresh Poultry, Buff &amp; Pork available daily &nbsp;&nbsp;&nbsp; ✦ Premium Cold Store in Imadole, Lalitpur &nbsp;&nbsp;&nbsp;
          </div>
        </div>

        <header className={`main-header ${isScrolled ? "scrolled" : ""}`}>
          <div className="container header-content">
            {/* Mobile Toggle & Search (Left) */}
            <div className="mobile-only" style={{ display: "flex", alignItems: "center", gap: "1.25rem", flex: 1, height: "100%" }}>
              <button
                className={`menu-toggle ${isOpen ? "open" : ""}`}
                onClick={toggleMenu}
                aria-label="Toggle Menu"
                style={{ width: "24px", background: "none", border: "none", cursor: "pointer", display: "flex", flexDirection: "column", gap: "5px", padding: 0, justifyContent: "center" }}
              >
                <span style={{ width: "20px", height: "1.5px", background: "#000", transition: "0.3s", transform: isOpen ? "rotate(45deg) translate(5px, 5px)" : "" }}></span>
                <span style={{ width: "16px", height: "1.5px", background: "#000", transition: "0.3s", opacity: isOpen ? 0 : 1 }}></span>
                <span style={{ width: "20px", height: "1.5px", background: "#000", transition: "0.3s", transform: isOpen ? "rotate(-45deg) translate(5px, -5px)" : "" }}></span>
              </button>
              <Link href="/#collection" title="Search" onClick={handleSearchClick} className="header-icon-link nav-icon-search" style={{ display: "flex", alignItems: "center", height: "100%" }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
              </Link>
            </div>

            {/* Logo (Center) */}
            <div className="logo-container">
              <SiteLogo />
            </div>

            {/* Desktop Nav */}
            <nav className="main-nav desktop-only">
              {visibleCategories.map((cat) => (
                <Link key={cat.id} href={`/category/${encodeURIComponent(cat.name)}`}>
                  {cat.name}
                </Link>
              ))}
              {extraCategories.length > 0 && (
                <div className="nav-dropdown-container">
                  <button className="nav-dropdown-btn" type="button" aria-label="More categories">
                    <span>MORE</span>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ transition: "transform 0.25s" }}>
                      <polyline points="6 9 12 15 18 9"></polyline>
                    </svg>
                  </button>
                  <div className="nav-dropdown-menu">
                    {extraCategories.map((cat) => (
                      <Link key={cat.id} href={`/category/${encodeURIComponent(cat.name)}`} className="nav-dropdown-item">
                        {cat.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </nav>

            <div className="desktop-only" style={{ display: "flex", alignItems: "center", gap: "1.25rem", width: "200px", justifyContent: "flex-end" }}>
              <Link href="/admin" title="Admin Login" onClick={handleClearAdminUnread} className="header-icon-link nav-icon-profile">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                {isMounted && adminUnreadCount > 0 && (
                  <span
                    style={{
                      position: "absolute", top: "-5px", right: "-8px",
                      background: "#ef4444", color: "#fff",
                      fontSize: "0.55rem", width: "14px", height: "14px",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      borderRadius: "50%", fontWeight: "bold", border: "1px solid #fff",
                      zIndex: 20,
                    }}
                  >
                    {adminUnreadCount}
                  </span>
                )}
              </Link>
              <Link href="/#collection" title="Search" onClick={handleSearchClick} className="header-icon-link nav-icon-search">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
              </Link>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("open-wishlist"))}
                title="Wishlist"
                aria-label="Open Wishlist"
                className="header-icon-link nav-icon-wishlist"
                style={{ position: "relative", background: "none", border: "none", cursor: "pointer", padding: 0, display: "flex", alignItems: "center" }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill={wishlistCount > 0 ? "#e11d48" : "none"} stroke={wishlistCount > 0 ? "#e11d48" : "currentColor"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                {wishlistCount > 0 && (
                  <span
                    style={{
                      position: "absolute", top: "-6px", right: "-8px",
                      background: "#e11d48", color: "#fff",
                      fontSize: "0.55rem", width: "15px", height: "15px",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      borderRadius: "50%", fontWeight: "bold",
                      border: "1.5px solid #faf8f5",
                      boxSizing: "border-box",
                      lineHeight: 1,
                    }}
                  >
                    {wishlistCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("open-cart"))}
                className="cart-link"
                style={{ background: "none", border: "none", cursor: "pointer", padding: 0 }}
                aria-label="Open Bag"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>
                <span>{cartCount}</span>
              </button>
            </div>

            {/* Mobile Cart / Icons (Right) */}
            <div className="mobile-only" style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: "1.25rem", flex: 1 }}>
              <Link href="/admin" title="Admin Login" onClick={handleClearAdminUnread} style={{ display: "flex", position: "relative" }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                {adminUnreadCount > 0 && (
                  <span
                    style={{
                      position: "absolute", top: "-5px", right: "-8px",
                      background: "#ef4444", color: "#fff",
                      fontSize: "0.55rem", width: "14px", height: "14px",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      borderRadius: "50%", fontWeight: "bold",
                    }}
                  >
                    {adminUnreadCount}
                  </span>
                )}
              </Link>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("open-wishlist"))}
                title="Wishlist"
                aria-label="Open Wishlist"
                className="hide-on-xs"
                style={{ position: "relative", display: "flex", alignItems: "center", background: "none", border: "none", cursor: "pointer", padding: 0 }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill={wishlistCount > 0 ? "#e11d48" : "none"} stroke={wishlistCount > 0 ? "#e11d48" : "#000"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                {wishlistCount > 0 && (
                  <span
                    style={{
                      position: "absolute", top: "-6px", right: "-8px",
                      background: "#e11d48", color: "#fff",
                      fontSize: "0.55rem", width: "15px", height: "15px",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      borderRadius: "50%", fontWeight: "bold",
                      border: "1.5px solid #faf8f5",
                      boxSizing: "border-box",
                      lineHeight: 1,
                    }}
                  >
                    {wishlistCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("open-cart"))}
                style={{ position: "relative", display: "flex", alignItems: "center", background: "none", border: "none", cursor: "pointer", padding: 0 }}
                aria-label="Open Bag"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>
                {cartCount > 0 && (
                  <span style={{ position: "absolute", top: "-5px", right: "-8px", background: "#000", color: "#fff", fontSize: "0.55rem", width: "14px", height: "14px", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "50%", fontWeight: "bold" }}>
                    {cartCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </header>
      </div>

      {/* Mobile Side Menu */}
      <div className={`side-menu-overlay ${isOpen ? "active" : ""}`} onClick={closeMenu}></div>
      <aside className={`side-menu ${isOpen ? "active" : ""}`}>
        <div className="side-menu-header">
          <SiteLogo />
          <button className="close-menu" onClick={closeMenu}>&times;</button>
        </div>
        <nav className="side-nav">
          {categories.map((cat) => (
            <Link key={cat.id} href={`/category/${encodeURIComponent(cat.name)}`} onClick={closeMenu}>
              {cat.name}
            </Link>
          ))}
          <div className="side-nav-footer" style={{ display: "flex", justifyContent: "center" }}>
            <button
              type="button"
              onClick={() => {
                closeMenu();
                window.dispatchEvent(new CustomEvent("open-cart"));
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.55rem",
                width: "100%",
                padding: "0.8rem 1.2rem",
                background: "#0f172a",
                color: "#ffffff",
                border: "none",
                borderRadius: "10px",
                fontSize: "0.8rem",
                fontWeight: "700",
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                cursor: "pointer",
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
              <span>Your Bag ({cartCount})</span>
            </button>
          </div>
        </nav>
      </aside>
      <CartDrawer />
      <WishlistDrawer />
    </>
  );
}
