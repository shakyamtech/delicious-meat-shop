"use client";

import { useState, useEffect, useRef } from "react";
import NepaliDate from "nepali-date-converter";
import { supabase } from "@/lib/supabase";
import "./admin.css";
import AdminProfileDropdown from "./AdminProfileDropdown";
import ImageCropModal from "./ImageCropModal";
import LogoCropModal from "./LogoCropModal";
import ProductGalleryManagerModal from "./ProductGalleryManagerModal";
import { extractGalleryFromProduct, embedGalleryInDescription } from "@/lib/productGallery";
import { getCategoryIconMeta } from "@/lib/categoryIcon";
import AccountDashboard from "./account/AccountDashboard";

function AnalyticsSection({ orders, products, expenses = [], lastSync, isSyncing }: { orders: any[], products: any[], expenses?: any[], lastSync: Date | null, isSyncing: boolean }) {
  const [filterItemId, setFilterItemId] = useState<string>("ALL");
  const [periodFilter, setPeriodFilter] = useState<"TODAY" | "7D" | "MONTH" | "YEAR" | "ALL">("MONTH");
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsClient(true);
  }, []);

  if (!isClient) return null;

  const calcMetrics = (filteredOrders: any[], filteredExpenses: any[]) => {
    let revenue = 0;
    let costTotal = 0;

    // 1. Process Online Orders
    filteredOrders.forEach(o => {
      if (!o.items || !Array.isArray(o.rawItems || o.items)) return;
      const orderItems = o.rawItems || o.items;

      orderItems.forEach((item: any) => {
        if (typeof item !== 'object') return;
        const selectedProduct = filterItemId !== "ALL" ? products.find(p => p.id?.toString() === filterItemId.toString()) : null;
        
        if (filterItemId !== "ALL") {
          const idMatch = item.id?.toString() === filterItemId.toString();
          const nameMatch = selectedProduct && item.name && selectedProduct.name && 
                            item.name.toString().toLowerCase().trim() === selectedProduct.name.toString().toLowerCase().trim();
          if (!idMatch && !nameMatch) return;
        }

        let itemCost = item.cost;
        if (itemCost === undefined || itemCost === null) {
          const liveProduct = products.find(p => 
            p.id?.toString() === item.id?.toString() || 
            (p.name && item.name && p.name.toString().toLowerCase().trim() === item.name.toString().toLowerCase().trim())
          );
          itemCost = liveProduct?.cost || 0;
        }
        let itemPrice = item.price || 0;
        let qty = Number(item.quantity || 1);

        revenue += (Number(itemPrice) * qty);
        costTotal += (Number(itemCost) * qty);
      });
    });

    // 2. Process Offline Sales (from Expenses with category 'Offline Sale' or 'POS Store Sale')
    const offlineSales = filteredExpenses.filter(e => {
      if (e.type !== 'INCOME') return false;
      const cat = e.category?.toString().toLowerCase().trim() || "";
      return cat === 'offline sale' || cat.includes('pos store sale');
    });
    offlineSales.forEach(sale => {
      // Check if it matches the filtered product if one is selected
      if (filterItemId !== "ALL") {
        const pidTag = `[PID:${filterItemId}]`;
        if (!sale.description?.includes(pidTag)) return;
      }

      const saleAmount = Number(sale.amount || 0);
      revenue += saleAmount;

      // Extract COGS for offline sale using unified regex
      const pidMatches = Array.from((sale.description || "").matchAll(/\[PID:(.+?)\]/g)) as any[];
      const qtyMatches = Array.from((sale.description || "").matchAll(/\(x(\d+)\)/g)) as any[];
      
      let saleCost = 0;
      if (pidMatches.length > 0) {
        pidMatches.forEach((match: any, index: number) => {
          const pid = match[1];
          const qty = qtyMatches[index] ? Number(qtyMatches[index][1]) : 1;
          const product = products.find(p => p.id?.toString() === pid);
          if (product) saleCost += (Number(product.cost || 0) * qty);
        });
      } else {
        // Fallback for single-item legacy entries
        const productName = sale.description.replace("Offline Sale: ", "").split(" (x")[0];
        const p = products.find(prod => prod.name === productName);
        const qtyMatch = sale.description.match(/\(x(\d+)\)/);
        const qty = qtyMatch ? Number(qtyMatch[1]) : 1;
        saleCost = p ? (Number(p.cost) || 0) * qty : 0;
      }
      costTotal += saleCost;
    });

    // 3. Process Returns (Refund Paid)
    const returns = filteredExpenses.filter(e => e.category === 'Refund Paid');
    returns.forEach(ret => {
      const retAmount = Number(ret.amount || 0);
      revenue -= retAmount;

      const pidMatches = Array.from((ret.description || "").matchAll(/\[PID:(.+?)\]/g)) as any[];
      const qtyMatches = Array.from((ret.description || "").matchAll(/\(x(\d+)\)/g)) as any[];
      
      if (pidMatches.length > 0) {
        pidMatches.forEach((match: any, index: number) => {
          const pid = match[1];
          const qty = qtyMatches[index] ? Number(qtyMatches[index][1]) : 1;
          const product = products.find(p => p.id?.toString() === pid);
          if (product) costTotal -= (Number(product.cost || 0) * qty);
        });
      }
    });

    return {
      revenue,
      profit: revenue - costTotal,
      margin: revenue > 0 ? ((revenue - costTotal) / revenue * 100).toFixed(1) : 0
    };
  };

  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOf7Days = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfYear = new Date(now.getFullYear(), 0, 1);

  const periodStart =
    periodFilter === "TODAY" ? startOfDay :
    periodFilter === "7D" ? startOf7Days :
    periodFilter === "MONTH" ? startOfMonth :
    periodFilter === "YEAR" ? startOfYear :
    null;

  const periodLabels: Record<typeof periodFilter, string> = {
    TODAY: "Today",
    "7D": "Last 7 Days",
    MONTH: "This Month",
    YEAR: "This Year",
    ALL: "All Time",
  };

  const verifiedOrders = orders.filter(o => o.status === 'Verified' || o.status === 'Paid & Verified' || !o.status);
  const pendingOrdersCount = orders.filter(o => o.status === 'Pending Verification').length;

  const inPeriod = (dateStr?: string) => {
    if (!periodStart) return true;
    if (!dateStr) return false;
    return new Date(dateStr) >= periodStart;
  };

  const periodOrders = verifiedOrders.filter(o => inPeriod(o.date));
  const periodExpenses = expenses.filter(e => inPeriod(e.date));
  const periodPosSalesCount = periodExpenses.filter(e => {
    if (e.type !== 'INCOME') return false;
    const cat = e.category?.toString().toLowerCase().trim() || "";
    return cat === 'offline sale' || cat.includes('pos store sale');
  }).length;
  const totalPeriodSalesCount = periodOrders.length + periodPosSalesCount;

  const metrics = calcMetrics(periodOrders, periodExpenses);

  const avgOrderValue = totalPeriodSalesCount > 0 ? Math.round(metrics.revenue / totalPeriodSalesCount) : 0;

  return (
    <div style={{ marginBottom: "2.25rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", flexWrap: 'wrap', gap: '0.8rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <h2 style={{ margin: 0 }}>Analytics &amp; Profit Dashboard</h2>
          {isSyncing && <span className="sync-spinner" style={{ fontSize: '0.8rem', color: '#6366f1' }}>🔄 Syncing...</span>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          {lastSync && (
            <span style={{ fontSize: '0.68rem', color: 'var(--admin-text-muted)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
              Updated: {lastSync.toLocaleTimeString()}
            </span>
          )}
          <select
            value={periodFilter}
            onChange={e => setPeriodFilter(e.target.value as any)}
            style={{ padding: "0.5rem 0.8rem", borderRadius: "10px", border: "1px solid var(--admin-border)", fontFamily: "inherit", background: 'var(--admin-card)', color: 'var(--admin-text)', fontSize: '0.82rem', fontWeight: '600', cursor: 'pointer' }}
          >
            <option value="TODAY">Today</option>
            <option value="7D">Last 7 Days</option>
            <option value="MONTH">This Month</option>
            <option value="YEAR">This Year</option>
            <option value="ALL">All Time</option>
          </select>
          <select
            value={filterItemId}
            onChange={e => setFilterItemId(e.target.value)}
            style={{ padding: "0.5rem 0.8rem", borderRadius: "10px", border: "1px solid var(--admin-border)", fontFamily: "inherit", background: 'var(--admin-card)', color: 'var(--admin-text)', fontSize: '0.82rem', fontWeight: '500', cursor: 'pointer' }}
          >
            <option value="ALL">All Products</option>
            {products.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="analytics-kpi-grid">
        <div className="theme-card analytics-kpi-card">
          <h3 className="analytics-kpi-label">Total Sales</h3>
          <div className="analytics-kpi-value">NPR {metrics.revenue.toLocaleString()}</div>
          <div className="analytics-kpi-meta">
            <span className="analytics-kpi-sublabel">{periodLabels[periodFilter]}</span>
            <span className="analytics-kpi-subvalue" style={{ color: "var(--admin-text-muted)", fontWeight: 600 }}>
              Avg. {avgOrderValue.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="theme-card analytics-kpi-card">
          <h3 className="analytics-kpi-label">Net Profit</h3>
          <div className="analytics-kpi-value" style={{ color: metrics.profit >= 0 ? "#10b981" : "#ef4444" }}>
            {metrics.profit >= 0 ? "+" : ""}NPR {metrics.profit.toLocaleString()}
          </div>
          <div className="analytics-kpi-meta">
            <span className="analytics-kpi-sublabel">Margin</span>
            <span className="analytics-kpi-subvalue" style={{ color: "#6366f1" }}>{metrics.margin}%</span>
          </div>
        </div>

        <div className="theme-card analytics-kpi-card">
          <h3 className="analytics-kpi-label">Total Orders</h3>
          <div className="analytics-kpi-value">{totalPeriodSalesCount}</div>
          <div className="analytics-kpi-meta">
            <span className="analytics-kpi-sublabel">{periodOrders.length} Online</span>
            <span className="analytics-kpi-subvalue" style={{ color: "#3b82f6" }}>{periodPosSalesCount} Shop</span>
          </div>
        </div>

        <div className="theme-card analytics-kpi-card">
          <h3 className="analytics-kpi-label">Pending Verify</h3>
          <div className="analytics-kpi-value" style={{ color: pendingOrdersCount > 0 ? "#f59e0b" : "#10b981" }}>
            {pendingOrdersCount}
          </div>
          <div className="analytics-kpi-meta">
            <span className="analytics-kpi-sublabel">Online Orders</span>
            <span className="analytics-kpi-subvalue" style={{ color: pendingOrdersCount > 0 ? "#f59e0b" : "#10b981" }}>
              {pendingOrdersCount > 0 ? "Action" : "All Clear"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function AdminHeader({ 
  currentUser, 
  setCurrentUser,
  themeMode, 
  setThemeMode,
  toggleTheme, 
  currentPass,
  setCurrentPass,
  changeNewPass,
  setChangeNewPass,
  confirmNewPass,
  setConfirmNewPass,
  handleChangePassword,
  isChangingPass,
  newDisplayName,
  setNewDisplayName,
  newEmail,
  setNewEmail,
  newPass,
  setNewPass,
  newRole,
  setNewRole,
  newKey,
  setNewKey,
  handleAddSubUser,
  handleDeleteSubUser,
  handleUpdateMyName,
  users,
  fetchUsers,
  isAdmin,
  isSuperAdmin,
  onOpenMobileMenu
}: any) {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [profileTab, setProfileTab] = useState<'profile' | 'theme' | 'security' | 'staff' | 'about'>('profile');

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('logoImage', file);
    const res = await fetch('/api/admin/logo', { method: 'POST', body: fd });
    if (res.ok) {
      alert("Site Logo updated successfully! It is now live on the site.");
    } else {
      alert("Failed to upload the site logo.");
    }
  };

  const handleUploadHero = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('heroImage', file);
    const res = await fetch('/api/admin/hero', { method: 'POST', body: fd });
    if (res.ok) {
      alert("Hero Background updated successfully! Check the storefront to see the effect.");
    } else {
      alert("Failed to upload the background.");
    }
  };

  const handleUploadQR = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('qrImage', file);
    const res = await fetch('/api/admin/qr', { method: 'POST', body: fd });
    if (res.ok) {
      alert("Payment QR Code updated successfully!");
    } else {
      alert("Failed to upload QR.");
    }
  };

  if (!currentUser) return null;
  const hour = new Date().getHours();

  const userInitials = (currentUser.displayName || currentUser.email || 'A').slice(0, 2).toUpperCase();

  return (
    <>
      {/* Mobile Admin Top Header Bar (Hamburger Menu + Logo + Profile) */}
      <div className="mobile-admin-topbar">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open menu"
          style={{
            background: 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            color: '#ffffff',
            borderRadius: '10px',
            width: '40px',
            height: '40px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>

        <a
          href="/"
          target="_blank"
          rel="noreferrer"
          className="brand-logo-link"
          style={{ fontSize: '0.82rem', padding: '0.32rem 0.7rem' }}
        >
          THE MEATLY
        </a>

        <AdminProfileDropdown
          currentUser={currentUser}
          setCurrentUser={setCurrentUser}
          themeMode={themeMode}
          setThemeMode={setThemeMode}
          onLogout={() => {
            setCurrentUser(null);
            localStorage.removeItem('adminUser');
          }}
          onConfirmDeleteUser={(user) => {
            handleDeleteSubUser(user?.id);
          }}
        />
      </div>

      <header className="admin-header-flex">
        <div style={{ flex: 1, minWidth: '220px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <h1 className="greeting-text" style={{ fontSize: '1.35rem', fontWeight: '700', letterSpacing: '-0.02em', color: 'var(--admin-text)', margin: 0 }}>
              {hour >= 18 || hour < 6 ? '🌙' : '☀️'} Good {hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening'}, {currentUser.displayName || currentUser.email.split('@')[0]}!
            </h1>
            <span style={{ fontSize: '0.68rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '2px 9px', borderRadius: '999px', background: 'rgba(99, 102, 241, 0.14)', color: '#6366f1' }}>
              {isSuperAdmin ? 'Super Admin' : isAdmin ? 'Admin' : 'Staff'}
            </span>
          </div>
          <p style={{ color: 'var(--admin-text-muted)', fontSize: '0.82rem', margin: '0.25rem 0 0 0' }}>
            {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })} • Meatly Admin Suite
          </p>
        </div>
        
        <div className="desktop-header-profile" style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <AdminProfileDropdown
            currentUser={currentUser}
            setCurrentUser={setCurrentUser}
            themeMode={themeMode}
            setThemeMode={setThemeMode}
            onLogout={() => {
              setCurrentUser(null);
              localStorage.removeItem('adminUser');
            }}
            onConfirmDeleteUser={(user, onConfirm) => {
              handleDeleteSubUser(user?.id);
            }}
          />
        </div>
      </header>
    </>
  );
}

export default function AdminPage() {
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Login State
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showForgot, setShowForgot] = useState(false);

  // Reset Password State
  const [resetEmail, setResetEmail] = useState("");
  const [resetKey, setResetKey] = useState("");
  const [resetNewPass, setResetNewPass] = useState("");

  // Change Password State
  const [currentPass, setCurrentPass] = useState("");
  const [changeNewPass, setChangeNewPass] = useState("");
  const [confirmNewPass, setConfirmNewPass] = useState("");
  const [isChangingPass, setIsChangingPass] = useState(false);

  const [products, setProducts] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [wishlist, setWishlist] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [orderSearchTerm, setOrderSearchTerm] = useState("");
  const [inventorySearch, setInventorySearch] = useState("");
  const [inventoryViewMode, setInventoryViewMode] = useState<"grid" | "list">("grid");

  // New Product Form State
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Meat");
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [galleryProduct, setGalleryProduct] = useState<any>(null);
  const [purchaseCropQueue, setPurchaseCropQueue] = useState<File[]>([]);
  const [logoCropFile, setLogoCropFile] = useState<File | null>(null);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [purchaseNewImages, setPurchaseNewImages] = useState<{ file: File; previewUrl: string }[]>([]);
  const [purchaseMainImgIdx, setPurchaseMainImgIdx] = useState<number>(0);
  const [stock, setStock] = useState("10");
  const [description, setDescription] = useState("");
  const [sizeQuantities, setSizeQuantities] = useState<{ [key: string]: string }>({});
  const [refillingProduct, setRefillingProduct] = useState<any | null>(null);
  const [refillSizes, setRefillSizes] = useState<{ [key: string]: string }>({});
  const [previousSizes, setPreviousSizes] = useState<{ [key: string]: string }>({});
  const [refillCost, setRefillCost] = useState("");
  const [refillPrice, setRefillPrice] = useState("");
  const [refillName, setRefillName] = useState("");
  const [refillCategory, setRefillCategory] = useState("");
  const [refillDescription, setRefillDescription] = useState("");
  const [refillHidden, setRefillHidden] = useState(false);
  const [originalStock, setOriginalStock] = useState(0);
  const [categories, setCategories] = useState<any[]>([]);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [activeTab, setActiveTab] = useState("dashboard");
  const hasRestoredTabRef = useRef(false);

  // Restore active tab from URL query (?tab=...) on initial client load
  useEffect(() => {
    const validTabs = ['dashboard', 'orders', 'pos', 'inventory', 'purchases', 'suppliers', 'customers', 'categories', 'settings', 'accounting'];
    const params = new URLSearchParams(window.location.search);
    const urlTab = params.get('tab');
    if (urlTab && validTabs.includes(urlTab) && urlTab !== 'dashboard') {
      setActiveTab(urlTab);
      return;
    }
    hasRestoredTabRef.current = true;
  }, []);

  // Keep URL query synced with activeTab so refresh stays on the same page
  useEffect(() => {
    if (!hasRestoredTabRef.current) {
      const urlTab = new URLSearchParams(window.location.search).get('tab');
      if (urlTab && activeTab === urlTab) {
        hasRestoredTabRef.current = true;
      }
      return;
    }
    const params = new URLSearchParams(window.location.search);
    if (activeTab === 'dashboard') {
      params.delete('tab');
      params.delete('subtab');
    } else {
      params.set('tab', activeTab);
      if (activeTab !== 'accounting') {
        params.delete('subtab');
      }
    }
    const qs = params.toString();
    const targetUrl = qs ? `/admin?${qs}` : '/admin';
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl !== targetUrl) {
      window.history.replaceState({}, '', targetUrl);
    }
  }, [activeTab]);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [topSellersRange, setTopSellersRange] = useState("ALL");
  const [isMounted, setIsMounted] = useState(false);
  const [printingOrders, setPrintingOrders] = useState<any[]>([]);
  const [isVerifying, setIsVerifying] = useState<string | null>(null); // orderId being verified
  const [themeMode, setThemeMode] = useState<"light" | "dark" | "auto">("auto");
  const [effectiveTheme, setEffectiveTheme] = useState<"light" | "dark">("light");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  // POS (Point of Sale) State
  const [posClientMode, setPosClientMode] = useState<"WALKIN" | "CUSTOMER">("CUSTOMER");
  const [posPayMode, setPosPayMode] = useState<"CASH" | "BANK" | "CREDIT">("CASH");
  const [posProductId, setPosProductId] = useState("");
  const [posProductSearch, setPosProductSearch] = useState("");
  const [isPosSearchFocused, setIsPosSearchFocused] = useState(false);
  const [posQty, setPosQty] = useState("1");
  const [posCart, setPosCart] = useState<any[]>([]);
  const [posCustomerName, setPosCustomerName] = useState("");
  const [posCustomerPhone, setPosCustomerPhone] = useState("");

  const handlePosPhoneChange = (val: string) => {
    setPosCustomerPhone(val);
    const cleanInput = val.trim().replace(/[^0-9]/g, '');
    if (cleanInput.length >= 7) {
      // 1. Search in online orders
      const matchInOrders = orders.find(o => {
        const p = (o.phone || '').trim().replace(/[^0-9]/g, '');
        return p && (p === cleanInput || p.endsWith(cleanInput) || cleanInput.endsWith(p));
      });
      if (matchInOrders && matchInOrders.name && matchInOrders.name !== 'Walk-in') {
        setPosCustomerName(matchInOrders.name);
        return;
      }

      // 2. Search in past POS ledger / expenses
      for (const e of expenses) {
        if (e.description && e.description.includes('Phone:')) {
          const matchPhone = e.description.match(/Phone:\s*([^\s|]+)/);
          const matchName = e.description.match(/Customer:\s*([^|]+)/);
          if (matchPhone && matchName) {
            const p = matchPhone[1].trim().replace(/[^0-9]/g, '');
            const n = matchName[1].trim();
            if (p && (p === cleanInput || p.endsWith(cleanInput) || cleanInput.endsWith(p))) {
              if (n && n !== 'Walk-in') {
                setPosCustomerName(n);
                return;
              }
            }
          }
        }
      }
    }
  };

  const [posDiscount, setPosDiscount] = useState("");
  const [posAmount, setPosAmount] = useState("");
  const [isPOSProcessing, setIsPOSProcessing] = useState(false);
  const [printingPOSData, setPrintingPOSData] = useState<any | null>(null);

  // Supplier Purchases State
  const [purchaseProductId, setPurchaseProductId] = useState("");
  const [purchaseProductSearch, setPurchaseProductSearch] = useState("");
  const [isPurchaseSearchFocused, setIsPurchaseSearchFocused] = useState(false);
  const [purchaseSupplier, setPurchaseSupplier] = useState("");
  const [purchasePayMode, setPurchasePayMode] = useState<"CASH" | "BANK" | "CREDIT">("CASH");
  const [purchaseCost, setPurchaseCost] = useState("");
  const [purchaseSalePrice, setPurchaseSalePrice] = useState("");
  const [purchaseQty, setPurchaseQty] = useState("1");
  const [purchaseDesc, setPurchaseDesc] = useState("");
  const [purchaseIsVisibleOnWeb, setPurchaseIsVisibleOnWeb] = useState(true);
  const [purchaseMode, setPurchaseMode] = useState<"EXISTING" | "NEW">("EXISTING");
  const [purchaseNewName, setPurchaseNewName] = useState("");
  const [purchaseNewCategory, setPurchaseNewCategory] = useState("Meat");
  const [purchaseNewImageFile, setPurchaseNewImageFile] = useState<File | null>(null);
  const [purchaseSizes, setPurchaseSizes] = useState<{ [key: string]: string }>({});
  const [isPurchaseProcessing, setIsPurchaseProcessing] = useState(false);
  
  // Custom Modal State
  const [modalConfig, setModalConfig] = useState<{
    show: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    action: () => void;
    type: 'danger' | 'primary' | 'success';
  }>({
    show: false,
    title: '',
    message: '',
    confirmLabel: 'Confirm',
    action: () => {},
    type: 'primary'
  });

  useEffect(() => {
    // Auto-login from localStorage
    const savedUser = localStorage.getItem('adminUser');
    if (savedUser) {
      const parsed = JSON.parse(savedUser);
      setCurrentUser(parsed);
      fetchProducts();
      fetchOrders();
      fetchExpenses();
      fetchCategories();
      if (parsed.role === 'admin' || parsed.email === 'shakya.mahes@gmail.com') fetchUsers();
      localStorage.setItem('lyka_notifications_cleared_at', Date.now().toString());
      window.dispatchEvent(new Event('storage'));
    }
  }, []);

  useEffect(() => {
    const savedMode = localStorage.getItem('adminThemeMode') as "light" | "dark" | "auto";
    if (savedMode) setThemeMode(savedMode);

    const savedEmail = localStorage.getItem('rememberedEmail');
    if (savedEmail) {
      setEmail(savedEmail);
      setRememberMe(true);
    }
    
    document.body.classList.add('admin-body');
    return () => {
      document.body.classList.remove('admin-body');
    };
  }, []);

  useEffect(() => {
    if (themeMode === "auto") {
      const hour = new Date().getHours();
      setEffectiveTheme(hour >= 18 || hour < 6 ? "dark" : "light");
    } else {
      setEffectiveTheme(themeMode);
    }
  }, [themeMode]);

  // --- POS Logic ---
  useEffect(() => {
    const cartTotal = posCart.reduce((sum, i) => sum + (i.price * i.quantity), 0);
    if (cartTotal === 0) {
      setPosAmount("");
      return;
    }

    if (posDiscount) {
      const discStr = posDiscount.toString().trim();
      const isPercent = discStr.endsWith("%");
      const discVal = Number(discStr.replace("%", ""));

      if (!isNaN(discVal)) {
        if (isPercent) {
          setPosAmount(Math.round(cartTotal * (1 - discVal / 100)).toString());
        } else {
          setPosAmount((cartTotal - discVal).toString());
        }
      }
    } else {
      setPosAmount(cartTotal.toString());
    }
  }, [posCart, posDiscount]);

  const handlePOSCheckout = async (e?: React.FormEvent, shouldPrint: boolean = false) => {
    if (e) e.preventDefault();
    const isNamed = posClientMode === "CUSTOMER";
    const cName = isNamed ? posCustomerName.trim() : "Walk-in";
    const cPhone = isNamed ? posCustomerPhone.trim() : "N/A";
    const payMode = isNamed ? posPayMode : "CASH";

    if (posCart.length === 0 || !posAmount) {
      alert("Please add items to cart.");
      return;
    }

    if (isNamed && (!cName || !cPhone)) {
      alert("Please enter Customer Name and Phone Number for a Named Customer checkout.");
      return;
    }

    setIsPOSProcessing(true);
    try {
      // 1. Update Stock
      for (const item of posCart) {
        const product = products.find(p => p.id.toString() === item.id.toString());
        if (product) {
          if (product.stock < item.quantity) {
            alert(`Out of stock for ${product.name}!`);
            setIsPOSProcessing(false);
            return;
          }
          await fetch("/api/products", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ 
              id: item.id, 
              stock: Number(product.stock) - item.quantity,
              salesCount: (Number(product.salesCount) || 0) + item.quantity
            })
          });
        }
      }

      // 2. Log Ledger Entry
      const itemStrings = posCart.map(i => `${i.name} (x${i.quantity})`);
      const pidStrings = posCart.map(i => `[PID:${i.id}]`).join(' ');
      const cartTotal = posCart.reduce((sum, i) => sum + (i.price * i.quantity), 0);
      const discountVal = cartTotal - Number(posAmount);
      
      let finalDesc = `Customer: ${cName} | Phone: ${cPhone} | Mode: ${payMode} | Items: ${itemStrings.join(", ")} ${pidStrings}`;
      if (discountVal > 0) finalDesc += ` [DISC:${discountVal}]`;

      const ledgerRes = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "INCOME",
          category: payMode === "CREDIT" ? "POS Store Sale (Credit)" : "POS Store Sale",
          description: finalDesc,
          amount: Number(posAmount)
        })
      });

      if (ledgerRes.ok) {
        if (shouldPrint) {
          const mockOrder = {
            id: `POS-${Date.now().toString().slice(-6)}`,
            name: cName,
            phone: cPhone,
            address: `Store POS (${payMode})`,
            email: "N/A",
            date: new Date().toISOString(),
            status: payMode === "CREDIT" ? "Credit Sale" : "Completed",
            items: posCart,
            discount: discountVal,
            total: posAmount
          };
          setPrintingOrders([mockOrder]);
          setTimeout(() => {
            window.print();
            setPrintingOrders([]);
          }, 500);
        }

        alert(`✅ POS Quick Sale recorded successfully! (${payMode} mode)`);
        setPosCart([]);
        if (isNamed) {
          setPosCustomerName("");
          setPosCustomerPhone("");
        }
        setPosDiscount("");
        setPosAmount("");
        fetchProducts();
        fetchExpenses();
      }
    } catch (err) {
      console.error(err);
      alert("Error processing sale");
    }
    setIsPOSProcessing(false);
  };

  const handlePrintIndividual = (order: any) => {
    setPrintingOrders([order]);
    setTimeout(() => {
      window.print();
      setPrintingOrders([]);
    }, 500);
  };

  const handlePrintAll = () => {
    // Filter currently showing orders that are Verified
    const verifiedOrders = orders.filter(o => o.status === 'Verified');
    if (verifiedOrders.length === 0) {
      alert("No verified orders to print.");
      return;
    }
    setPrintingOrders(verifiedOrders);
    setTimeout(() => {
      window.print();
      setPrintingOrders([]);
    }, 500);
  };

  // New User Form State
  const [newEmail, setNewEmail] = useState("");
  const [newPass, setNewPass] = useState("");
  const [newRole, setNewRole] = useState("user");
  const [newKey, setNewKey] = useState("");
  const [editingAccount, setEditingAccount] = useState<any | null>(null);
  const [editAccName, setEditAccName] = useState("");
  const [editAccEmail, setEditAccEmail] = useState("");
  const [editAccRole, setEditAccRole] = useState("user");
  const [editAccPass, setEditAccPass] = useState("");
  const [editAccKey, setEditAccKey] = useState("");
  const [isSavingAccount, setIsSavingAccount] = useState(false);
  const [settleModal, setSettleModal] = useState<{ supplierName: string; outstanding: number } | null>(null);
  const [settleAmtInput, setSettleAmtInput] = useState("");
  const [settlePayMode, setSettlePayMode] = useState<"CASH" | "BANK">("CASH");
  const [settleNoteInput, setSettleNoteInput] = useState("");
  const [isSettling, setIsSettling] = useState(false);

  const openSettleModal = (supplierName: string, outstanding: number) => {
    setSettleModal({ supplierName, outstanding });
    setSettleAmtInput(outstanding.toString());
    setSettlePayMode("CASH");
    setSettleNoteInput("");
  };
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState("");
  const [isResettingTransactions, setIsResettingTransactions] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState("");

  // Notification State
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [audioStatus, setAudioStatus] = useState<'blocked' | 'ready' | 'idle'>('idle');
  const lastCheckRef = useRef(Date.now() - (24 * 60 * 60 * 1000));
  const playedSoundsRef = useRef<Set<number>>(new Set());
  const hasFetchedHistoryRef = useRef(false);
  const activeTabRef = useRef(activeTab);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastSoundTimeRef = useRef(0);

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
      if (ctx.state === 'suspended') ctx.resume();
      playNote(523.25, now, 0.4); 
      playNote(659.25, now + 0.15, 0.4); 
      playNote(783.99, now + 0.3, 0.6); 
    } catch (e) { }
  };

  const playBlip = () => {
    try {
      const ctx = initAudio();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(2000, ctx.currentTime);
      if (ctx.state === 'suspended') ctx.resume();
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.15, ctx.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    } catch (e) {}
  };

  const playSadSound = () => {
    try {
      const ctx = initAudio();
      const playNote = (freq: number, startTime: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, startTime);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.8, startTime + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        gain.gain.setValueAtTime(0.2, startTime);
        gain.gain.linearRampToValueAtTime(0, startTime + duration);
        osc.start(startTime);
        osc.stop(startTime + duration);
      };
      const now = ctx.currentTime;
      if (ctx.state === 'suspended') ctx.resume();
      playNote(220, now, 0.4);
      playNote(164.81, now + 0.2, 0.5);
    } catch (e) {}
  };

  useEffect(() => {
    const ctx = initAudio();
    if (ctx.state === 'suspended') {
      setAudioStatus('blocked');
    } else {
      setAudioStatus('ready');
    }
  }, []);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    if (!currentUser) return;
    const isStaffOnly = currentUser.role !== 'admin' && currentUser.role !== 'superadmin' && currentUser.email !== 'shakya.mahes@gmail.com';
    if (isStaffOnly && !['orders', 'pos', 'inventory'].includes(activeTab)) {
      setActiveTab('orders');
    }
  }, [currentUser, activeTab]);

  // Admin Heartbeat to let other tabs (Navigation) know to stay silent
  useEffect(() => {
    if (!currentUser) return;
    const interval = setInterval(() => {
      localStorage.setItem('lyka_admin_active_ts', Date.now().toString());
    }, 1000);
    return () => clearInterval(interval);
  }, [currentUser]);

  useEffect(() => {
    if (activeTab === 'dashboard' && currentUser) {
      fetchAllData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, currentUser]);

  // Polling Effect (Updates list only, NO SOUND - handled by Navigation)
  useEffect(() => {
    setIsMounted(true);
    if (!currentUser) return;

    const fetchHistory = async () => {
      if (hasFetchedHistoryRef.current) return;
      hasFetchedHistoryRef.current = true;
      try {
        const since = Date.now() - (24 * 60 * 60 * 1000);
        const res = await fetch(`/api/notifications?since=${since}`);
        const data = await res.json();
        const clearedAt = Number(localStorage.getItem('lyka_notifications_cleared_at') || 0);
        const filtered = data.filter((n: any) => n.timestamp > clearedAt);
        if (filtered.length > 0) {
          setNotifications(filtered.slice(0, 10));
          setUnreadCount(filtered.length > 10 ? 10 : filtered.length);
        }
      } catch (e) {}
    };
    const processNotification = (n: any) => {
      const clearedAt = Number(localStorage.getItem('lyka_notifications_cleared_at') || 0);
      if (n.timestamp <= clearedAt) return;
      
      // UI update
      setNotifications(prev => {
        if (prev.some(existing => existing.timestamp === n.timestamp)) return prev;
        return [n, ...prev].slice(0, 10);
      });
      if (n.type === 'PURCHASE') {
        setUnreadCount(prev => prev + 1);
      }

      // Audio Logic
      const nowTime = Date.now();
      const lastPlayedTs = localStorage.getItem('lyka_last_sound_ts');
      
      if (!playedSoundsRef.current.has(n.timestamp) && 
          lastPlayedTs !== n.timestamp.toString() &&
          (nowTime - lastSoundTimeRef.current > 1000)) {
        
        // Cross-tab claim jitter
        setTimeout(() => {
          const reCheckLastPlayed = localStorage.getItem('lyka_last_sound_ts');
          const reCheckClearedAt = Number(localStorage.getItem('lyka_notifications_cleared_at') || 0);
          if (reCheckLastPlayed === n.timestamp.toString() || n.timestamp <= reCheckClearedAt) return;

          const claimKey = `lyka_sound_claim_${n.timestamp}`;
          const alreadyClaimed = localStorage.getItem(claimKey);
          if (!alreadyClaimed && n.type === 'PURCHASE') {
            localStorage.setItem(claimKey, 'claimed');
            playSweetDing();
            localStorage.setItem('lyka_last_sound_ts', n.timestamp.toString());
            lastSoundTimeRef.current = Date.now();
          }
          setTimeout(() => localStorage.removeItem(claimKey), 10000);
        }, Math.random() * 500);

        playedSoundsRef.current.add(n.timestamp);
      }
    };

    fetchHistory();

    // Supabase Realtime Subscription
    const channel = supabase?.channel('admin-notifications')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications' },
        (payload: any) => {
          console.log('Realtime notification:', payload.new);
          processNotification(payload.new);
          if (activeTabRef.current === 'dashboard') fetchAllData();
        }
      )
      .subscribe();

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'lyka_notifications_cleared_at') {
        setNotifications([]);
        setUnreadCount(0);
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      if (channel) supabase?.removeChannel(channel);
      window.removeEventListener('storage', handleStorage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);


  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/auth/login', {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();

    if (res.ok && data.success) {
      if (rememberMe) {
        localStorage.setItem('rememberedEmail', email);
      } else {
        localStorage.removeItem('rememberedEmail');
      }
      setCurrentUser(data.user);
      localStorage.setItem('adminUser', JSON.stringify(data.user));
      fetchProducts();
      fetchOrders();
      fetchExpenses();
      fetchCategories();
      if (data.user.role === 'admin' || data.user.email === 'shakya.mahes@gmail.com') fetchUsers();
    } else {
      alert("Invalid credentials!");
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/auth/reset', {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: resetEmail, recoveryKey: resetKey, newPassword: resetNewPass })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      alert("Password changed successfully! You can now log in.");
      setShowForgot(false);
      setResetEmail(""); setResetKey(""); setResetNewPass("");
    } else {
      alert("Password reset failed: " + (data.error || "Invalid details."));
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (changeNewPass !== confirmNewPass) {
      alert("New passwords do not match!");
      return;
    }
    setIsChangingPass(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminId: currentUser.id, currentPassword: currentPass, newPassword: changeNewPass })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        alert("Password changed successfully!");
        setCurrentPass("");
        setChangeNewPass("");
        setConfirmNewPass("");
      } else {
        alert("Failed to change password: " + (data.error || "Unknown error"));
      }
    } catch (err) {
      console.error(err);
      alert("An error occurred while changing password.");
    } finally {
      setIsChangingPass(false);
    }
  };

  // Content Fetchers
  const fetchAllData = async () => {
    setIsSyncing(true);
    try {
      await Promise.all([
        fetchProducts(),
        fetchOrders(),
        fetchExpenses(),
        fetchCategories(),
        fetchWishlist()
      ]);
      setLastSync(new Date());
    } catch (e) {
      console.error("Data sync failed", e);
    } finally {
      setIsSyncing(false);
    }
  };

  const fetchProducts = async () => {
    const res = await fetch(`/api/products?t=${Date.now()}`);
    const data = await res.json();
    setProducts(data);
  };
  const fetchOrders = async () => {
    const res = await fetch(`/api/orders?t=${Date.now()}`);
    const data = await res.json();
    if (Array.isArray(data)) setOrders(data.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
  };
  const fetchUsers = async () => {
    const res = await fetch(`/api/users?t=${Date.now()}`);
    const data = await res.json();
    if (Array.isArray(data)) setUsers(data);
  };
  const fetchCategories = async () => {
    const res = await fetch(`/api/categories?t=${Date.now()}`);
    const data = await res.json();
    if (Array.isArray(data)) setCategories(data);
  };
  const fetchExpenses = async () => {
    const res = await fetch(`/api/expenses?t=${Date.now()}`);
    const data = await res.json();
    if (Array.isArray(data)) setExpenses(data);
  };
  const fetchWishlist = async () => {
    const res = await fetch(`/api/wishlist?t=${Date.now()}`);
    const data = await res.json();
    if (Array.isArray(data)) setWishlist(data);
  };

  const handleClearWishlist = async (productId: number, size: string | null, phone?: string) => {
    const confirmMsg = phone 
      ? `Remove phone number ${phone} from request list?`
      : "Are you sure you want to clear all requests for this product? Only do this if you have contacted the customers or restocked the item.";
    if (!confirm(confirmMsg)) return;
    try {
      const phoneParam = phone ? `&phone=${encodeURIComponent(phone)}` : '';
      const res = await fetch(`/api/wishlist?productId=${productId}&size=${size || 'null'}${phoneParam}`, { method: 'DELETE' });
      if (res.ok) {
        fetchWishlist();
      } else {
        const data = await res.json();
        alert("Error: " + data.error);
      }
    } catch (e) {
      alert("Failed to clear wishlist");
    }
  };

  // Handlers
  const handleVerifyOrder = async (orderId: string, action: 'VERIFY' | 'REJECT') => {
    setModalConfig({
      show: true,
      title: `${action === 'VERIFY' ? 'Verify' : 'Reject'} Order`,
      message: `Are you sure you want to ${action.toLowerCase()} order ${orderId}? This will ${action === 'VERIFY' ? 'deduct stock' : 'cancel the request'}.`,
      confirmLabel: action === 'VERIFY' ? 'Verify Payment' : 'Reject Order',
      type: action === 'VERIFY' ? 'success' : 'danger',
      action: async () => {
        setIsVerifying(orderId);
        setModalConfig(prev => ({ ...prev, show: false }));
        try {
          const res = await fetch("/api/orders/verify", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ orderId, action })
          });
          const data = await res.json();
          if (res.ok && data.success) {
            alert(`Order ${orderId} has been successfully ${action.toLowerCase()}ed.`);
            if (action === 'REJECT') {
              await fetch("/api/notifications", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  timestamp: Date.now(),
                  type: 'REJECT',
                  message: `Admin rejected order ${orderId}.`
                })
              });
            }
            await fetchOrders(); 
            await fetchProducts();
          } else {
            alert("Verification failed: " + (data.error || "Unknown error"));
          }
        } catch (e) {
          alert("Network error while verifying order.");
        } finally {
          setIsVerifying(null);
        }
      }
    });
  };

  const handleDeleteOrder = async (orderId: string) => {
    setModalConfig({
      show: true,
      title: 'Delete Order Record',
      message: `Are you sure you want to permanently delete order ${orderId}? This action cannot be undone.`,
      confirmLabel: 'Permanently Delete',
      type: 'danger',
      action: async () => {
        setModalConfig(prev => ({ ...prev, show: false }));
        try {
          const res = await fetch(`/api/orders?id=${orderId}`, { method: "DELETE" });
          if (res.ok) {
            alert("Order record deleted.");
            await fetchOrders();
          } else {
            const data = await res.json();
            alert("Failed to delete order: " + (data.error || "Unknown error"));
          }
        } catch (e) {
          alert("Network error while deleting order.");
        }
      }
    });
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageFile) return alert("Please select an image file first.");
    const formData = new FormData();
    formData.append('name', name); formData.append('category', category);
    formData.append('price', price); formData.append('cost', cost);
    formData.append('description', description);

    let sizesStr = "";
    let finalStock = stock;

    if (['Meat', 'Frozen', 'Dairy', 'Bulk'].includes(category)) {
      const validSizes = Object.entries(sizeQuantities).filter(([, qty]) => Number(qty) > 0);
      sizesStr = validSizes.map(([sz, qty]) => `${sz}:${qty}`).join(', ');
      finalStock = validSizes.reduce((sum, [, qty]) => sum + Number(qty), 0).toString();
      if (validSizes.length === 0) {
        return alert("Please enter stock for at least one size.");
      }
    }

    formData.append('stock', finalStock);
    formData.append('sizes', sizesStr);
    formData.append('image', imageFile);

    await fetch("/api/products", { method: "POST", body: formData });
    
    // Automatically settle the amount in accounting
    const totalInitialCost = Number(finalStock) * (Number(cost) || 0);
    if (totalInitialCost > 0) {
      await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: totalInitialCost,
          category: "Inventory Restock",
          description: `Initial Stock: ${name} (${finalStock} units)`,
          date: new Date().toISOString()
        })
      }).catch(err => console.error("Settlement failed", err));
    }

    setName(""); setPrice(""); setCost(""); setImageFile(null); setStock("10");
    setDescription(""); setSizeQuantities({});
    fetchProducts();
    fetchExpenses();
  };

  const handleDelete = async (id: number) => {
    const product = products.find(p => p.id === id);
    setModalConfig({
      show: true,
      title: "Delete Product",
      message: `Are you sure you want to delete "${product?.name || 'this product'}"? This action cannot be undone.`,
      confirmLabel: "Delete Product",
      type: 'danger',
      action: async () => {
        setModalConfig(prev => ({ ...prev, show: false }));
        try {
          const res = await fetch(`/api/products?id=${id}`, { method: "DELETE" });
          if (res.ok) {
            alert("Product deleted successfully.");
            await fetchProducts();
          } else {
            const data = await res.json();
            alert("Failed to delete product: " + (data.error || "Unknown error"));
          }
        } catch (e) {
          alert("Network error while deleting product.");
        }
      }
    });
  };

  const handleUpdateStock = (product: any) => {
    setRefillingProduct(product);
    setOriginalStock(Number(product.stock) || 0);
    setRefillCost(product.cost?.toString() || "");
    setRefillPrice(product.price?.toString() || "");
    setRefillName(product.name || "");
    setRefillCategory(product.category || "");
    setRefillDescription(extractGalleryFromProduct(product).cleanDescription || "");
    setRefillHidden(Boolean(product.description?.includes("[HIDDEN]")));
    const sizes: { [key: string]: string } = {};
    if (product.sizes) {
      product.sizes.split(',').forEach((s: string) => {
        const [name, qty] = s.trim().split(':');
        if (name) sizes[name] = qty || "0";
      });
    }
    setRefillSizes(sizes);
    setPreviousSizes({ ...sizes });
  };

  const handleSaveRefill = async () => {
    if (!refillingProduct) return;
    
    let finalSizes = "";
    let finalStock = refillingProduct.stock;

    if (['Meat', 'Frozen', 'Dairy', 'Bulk'].includes(refillingProduct.category)) {
      finalSizes = Object.entries(refillSizes).map(([sz, qty]) => `${sz}:${qty}`).join(', ');
      finalStock = Object.values(refillSizes).reduce((sum, qty) => sum + Number(qty || 0), 0);
    } else {
      finalStock = Number(refillingProduct.stock);
    }

    if (Math.abs(Number(finalStock) - Number(refillingProduct.stock)) > 100) {
      setModalConfig({
        show: true,
        title: "Large Stock Change",
        message: `⚠️ Large stock change detected: from ${refillingProduct.stock} to ${finalStock}. Is this correct?`,
        confirmLabel: "Yes, Update Stock",
        type: 'danger',
        action: () => {
          setModalConfig(prev => ({ ...prev, show: false }));
          performRefill(finalSizes, finalStock);
        }
      });
      return;
    }

    performRefill(finalSizes, finalStock);
  };

  const performRefill = async (finalSizes: string, finalStock: number) => {
    const isHidden = refillHidden;
    const existingGallery = extractGalleryFromProduct(refillingProduct).gallery;
    const baseDesc = isHidden
      ? `${refillDescription.trim()}${refillDescription.trim() ? "\n" : ""}[HIDDEN]`
      : refillDescription.trim();
    const finalDescription = embedGalleryInDescription(baseDesc, existingGallery);

    const res = await fetch(`/api/products`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ 
        id: refillingProduct.id, 
        name: refillName.trim() || refillingProduct.name,
        category: refillCategory || refillingProduct.category,
        description: finalDescription,
        stock: finalStock,
        sizes: finalSizes,
        cost: Number(refillCost),
        price: Number(refillPrice)
      })
    });

    if (res.ok) {
      // Automatically settle the amount in accounting if stock increased
      const stockAdded = finalStock - originalStock;
      if (stockAdded > 0) {
        const costToUse = Number(refillCost) || Number(refillingProduct.cost) || 0;
        const totalRefillCost = stockAdded * costToUse;
        if (totalRefillCost > 0) {
          await fetch("/api/expenses", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              amount: Number(totalRefillCost),
              type: "EXPENSE",
              category: "Inventory Restock",
              description: `Restock: ${refillingProduct.name} (+${stockAdded} units)`,
              date: new Date().toISOString()
            })
          }).catch(err => console.error("Settlement failed", err));
        }
      }

      setRefillingProduct(null);
      fetchProducts();
      fetchExpenses();
    } else {
      alert("Failed to update stock.");
    }
  };

  const handleRecordPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsPurchaseProcessing(true);

    try {
      let finalProductId = purchaseProductId;
      let finalProductName = "";
      
      // Determine active category
      const activeCategory = purchaseMode === "NEW" ? purchaseNewCategory : products.find(p => p.id?.toString() === purchaseProductId)?.category || "";
      const isSized = ['Meat', 'Frozen', 'Dairy', 'Bulk'].includes(activeCategory);
      
      // Calculate total incoming stock
      let qtyNum = 0;
      if (isSized) {
        qtyNum = Object.values(purchaseSizes).reduce((sum, qty) => sum + Number(qty || 0), 0);
        if (qtyNum <= 0) {
          alert("Please enter incoming stock quantities for at least one size.");
          setIsPurchaseProcessing(false);
          return;
        }
      } else {
        qtyNum = Number(purchaseQty);
        if (qtyNum <= 0) {
          alert("Please enter a valid incoming batch quantity.");
          setIsPurchaseProcessing(false);
          return;
        }
      }

      const costNum = Number(purchaseCost);
      const saleNum = Number(purchaseSalePrice);
      const totalCost = qtyNum * costNum;

      if (purchaseMode === "NEW") {
        if (!purchaseNewName || !purchaseSupplier || !purchaseCost || !purchaseSalePrice) {
          alert("Please fill in all required supply fields.");
          setIsPurchaseProcessing(false);
          return;
        }

        const baseDesc = purchaseIsVisibleOnWeb ? "" : "[HIDDEN] Backroom Inventory";

        const formData = new FormData();
        formData.append('name', purchaseNewName);
        formData.append('category', purchaseNewCategory);
        formData.append('price', saleNum.toString());
        formData.append('cost', costNum.toString());
        formData.append('stock', qtyNum.toString());
        formData.append('description', baseDesc);
        
        if (isSized) {
          const sizesStr = Object.entries(purchaseSizes).filter(([_, q]) => Number(q) > 0).map(([s, q]) => `${s}:${q}`).join(', ');
          formData.append('sizes', sizesStr);
        }
        
        if (purchaseNewImages.length > 0) {
          purchaseNewImages.forEach((img) => formData.append('images', img.file));
          formData.append('mainImageIndex', purchaseMainImgIdx.toString());
        } else if (purchaseNewImageFile) {
          formData.append('image', purchaseNewImageFile);
        }

        const res = await fetch('/api/products', {
          method: 'POST',
          body: formData
        });

        if (!res.ok) throw new Error("Failed to register new product batch");
        const createdProd = await res.json();
        finalProductId = createdProd.id?.toString();
        finalProductName = createdProd.name;

      } else {
        // EXISTING item mode
        if (!purchaseProductId || !purchaseSupplier || !purchaseCost || !purchaseSalePrice) {
          alert("Please fill in all required supply fields.");
          setIsPurchaseProcessing(false);
          return;
        }

        const prod = products.find(p => p.id?.toString() === purchaseProductId.toString());
        if (!prod) {
          alert("Selected product not found.");
          setIsPurchaseProcessing(false);
          return;
        }

        finalProductId = prod.id;
        finalProductName = prod.name;
        const newStock = Number(prod.stock || 0) + qtyNum;

        let updatedSizesStr = prod.sizes || "";
        if (isSized) {
          // Parse existing sizes, add new ones
          const oldSizes: { [k: string]: number } = {};
          if (prod.sizes) {
            prod.sizes.split(',').forEach((s: string) => {
              const [name, q] = s.trim().split(':');
              if (name) oldSizes[name] = Number(q || 0);
            });
          }
          Object.entries(purchaseSizes).forEach(([s, q]) => {
            const added = Number(q || 0);
            if (added > 0) oldSizes[s] = (oldSizes[s] || 0) + added;
          });
          updatedSizesStr = Object.entries(oldSizes).map(([s, q]) => `${s}:${q}`).join(', ');
        }

        let updatedDesc = prod.description || "";
        if (!purchaseIsVisibleOnWeb && !updatedDesc.includes("[HIDDEN]")) {
          updatedDesc += " [HIDDEN]";
        } else if (purchaseIsVisibleOnWeb && updatedDesc.includes("[HIDDEN]")) {
          updatedDesc = updatedDesc.replace(/\[HIDDEN\]/g, "").trim();
        }

        const patchRes = await fetch('/api/products', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: prod.id,
            stock: newStock,
            sizes: isSized ? updatedSizesStr : undefined,
            cost: costNum,
            price: saleNum,
            description: updatedDesc
          })
        });

        if (!patchRes.ok) throw new Error("Failed to update existing inventory stock & pricing");
      }

      // Log Purchase Entry into Expenses ledger
      const expRes = await fetch('/api/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: totalCost,
          type: "EXPENSE",
          category: purchasePayMode === "CREDIT" ? "Supplier Purchase (Credit)" : "Supplier Purchase",
          description: `📦 Purchase from ${purchaseSupplier} | ${finalProductName} (x${qtyNum}) @ NPR ${costNum}/unit [Mode: ${purchasePayMode}] [PID:${finalProductId}]`,
          date: new Date().toISOString()
        })
      });

      if (!expRes.ok) throw new Error("Failed to record purchase entry in ledger");

      // Success
      alert(`✅ Successfully recorded unified batch for ${finalProductName}! Inventory units, sizes, base cost, and retail pricing have been synced natively.`);
      setPurchaseProductId("");
      setPurchaseSupplier("");
      setPurchaseCost("");
      setPurchaseSalePrice("");
      setPurchaseQty("1");
      setPurchaseSizes({});
      setPurchaseNewName("");
      setPurchaseNewImageFile(null);
      setPurchaseNewImages([]);
      setPurchaseMainImgIdx(0);
      fetchProducts();
      fetchExpenses();
    } catch (err: any) {
      alert(err.message);
      setIsPurchaseProcessing(false);
    } finally {
      setIsPurchaseProcessing(false);
    }
  };

  const handleDeleteSubUser = async (id: string) => {
    const user = users.find(u => u.id === id);
    setModalConfig({
      show: true,
      title: "Remove Staff Member",
      message: `Are you sure you want to remove ${user?.displayName || user?.email || 'this user'}? They will lose all access to the admin suite.`,
      confirmLabel: "Remove User",
      type: 'danger',
      action: async () => {
        setModalConfig(prev => ({ ...prev, show: false }));
        const res = await fetch(`/api/users?id=${id}`, { method: "DELETE" });
        const data = await res.json();
        if (res.ok) fetchUsers();
        else alert(data.error);
      }
    });
  };

  const handleAddSubUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/users', {
      method: 'POST', headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: newEmail, password: newPass, role: newRole, recoveryKey: newKey, displayName: newDisplayName })
    });
    if (res.ok) {
      alert("User added successfully!");
      setNewEmail(""); setNewPass(""); setNewRole("user"); setNewKey(""); setNewDisplayName("");
      fetchUsers();
    } else {
      const data = await res.json();
      alert("Failed: " + data.error);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName) return;
    const res = await fetch('/api/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newCategoryName })
    });
    if (res.ok) {
      setNewCategoryName("");
      fetchCategories();
    } else {
      alert("Failed to add category.");
    }
  };

  const handleUpdateMyName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDisplayName) return;
    const res = await fetch('/api/users', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: currentUser.id, displayName: newDisplayName })
    });
    if (res.ok) {
      alert("Name updated successfully!");
      setCurrentUser({ ...currentUser, displayName: newDisplayName });
      setNewDisplayName("");
      fetchUsers();
    } else {
      alert("Failed to update name.");
    }
  };

  const handleDeleteCategory = async (id: number) => {
    const cat = categories.find(c => c.id === id);
    setModalConfig({
      show: true,
      title: "Delete Category",
      message: `Delete the category "${cat?.name}"? Products in this category will still exist but won't have a linked category in filters.`,
      confirmLabel: "Delete Category",
      type: 'danger',
      action: async () => {
        setModalConfig(prev => ({ ...prev, show: false }));
        try {
          const res = await fetch(`/api/categories?id=${id}`, { method: 'DELETE' });
          if (res.ok) {
            alert("Category deleted successfully.");
            await fetchCategories();
          } else {
            const data = await res.json();
            alert("Failed to delete category: " + (data.error || "Unknown error"));
          }
        } catch (e) {
          alert("Network error while deleting category.");
        }
      }
    });
  };

  const handleUploadQR = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('qrImage', file);
    const res = await fetch('/api/admin/qr', { method: 'POST', body: fd });
    if (res.ok) {
      alert("QR Code updated successfully! It is now live on the site.");
    } else {
      alert("Failed to upload QR.");
    }
  };

  const handleUploadLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoCropFile(file);
    e.target.value = "";
  };

  const handleConfirmLogoCrop = async (croppedFile: File) => {
    setIsUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append('logoImage', croppedFile);
      const res = await fetch('/api/admin/logo', { method: 'POST', body: fd });
      if (res.ok) {
        setLogoCropFile(null);
        alert("Site Logo updated successfully! It is now live on the site.");
      } else {
        alert("Failed to upload the site logo.");
      }
    } catch {
      alert("Failed to upload the site logo.");
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleUploadHero = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('heroImage', file);
    const res = await fetch('/api/admin/hero', { method: 'POST', body: fd });
    if (res.ok) {
      alert("Hero Background updated successfully! Check the storefront to see the parallax effect.");
    } else {
      alert("Failed to upload the background.");
    }
  };

  // Render Login Layout
  if (!currentUser) {
    const toggleTheme = () => {
      let next: "light" | "dark" | "auto";
      if (themeMode === "light") next = "dark";
      else if (themeMode === "dark") next = "auto";
      else next = "light";
      setThemeMode(next);
      localStorage.setItem('adminThemeMode', next);
    };

    const themeLabel = themeMode === "light" ? "☀️ Light" : themeMode === "dark" ? "🌙 Dark" : "🕒 Auto";

    return (
      <div className={`admin-login-container ${effectiveTheme}-theme`} style={{ background: 'var(--admin-bg)', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <button 
          onClick={toggleTheme}
          style={{ position: 'absolute', top: '2rem', right: '2rem', padding: '0.6rem 1.2rem', borderRadius: '50px', background: 'var(--admin-card)', border: '1px solid var(--admin-border)', color: 'var(--admin-text)', cursor: 'pointer', zIndex: 10, fontWeight: 'bold' }}
        >
          {themeLabel} Mode
        </button>
        {!showForgot ? (
          <form className="admin-login-form" onSubmit={handleLogin} style={{ color: 'var(--admin-text)' }}>
            <div style={{ textAlign: 'center', marginBottom: '1.8rem', display: 'flex', justifyContent: 'center' }}>
              <a href="/" className="admin-login-logo-link" title="Go to Home">
                <span style={{ fontSize: "1.35rem", whiteSpace: "nowrap" }}>THE MEATLY</span>
              </a>
            </div>
            <h2 style={{ color: 'var(--admin-text)', fontSize: '1.65rem', fontWeight: '800', letterSpacing: '4px', textTransform: 'uppercase', marginBottom: '0.2rem', textAlign: 'center' }}>Welcome</h2>
            <p style={{ textAlign: 'center', color: effectiveTheme === 'dark' ? '#94a3b8' : '#64748b', fontSize: '0.92rem', marginBottom: '1.5rem', fontWeight: '500' }}>Admin Access Panel</p>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.08em', color: effectiveTheme === 'dark' ? '#cbd5e1' : '#475569', marginBottom: '0.4rem' }}>
                  Email Address
                </label>
                <input 
                  type="email" 
                  placeholder="admin@themeatly.com" 
                  value={email} 
                  onChange={(e) => setEmail(e.target.value)} 
                  required 
                  style={{ width: '100%', borderRadius: '10px', border: effectiveTheme === 'dark' ? '1.5px solid rgba(255,255,255,0.2)' : '1.5px solid #cbd5e1', background: effectiveTheme === 'dark' ? 'rgba(255,255,255,0.07)' : '#f8fafc', padding: '0.9rem 1.1rem', color: 'var(--admin-text)', fontSize: '0.95rem' }} 
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.08em', color: effectiveTheme === 'dark' ? '#cbd5e1' : '#475569', marginBottom: '0.4rem' }}>
                  Password
                </label>
                <div style={{ position: 'relative' }}>
                  <input 
                    type={showPass ? "text" : "password"} 
                    placeholder="••••••••" 
                    value={password} 
                    onChange={(e) => setPassword(e.target.value)} 
                    required 
                    style={{ width: '100%', borderRadius: '10px', border: effectiveTheme === 'dark' ? '1.5px solid rgba(255,255,255,0.2)' : '1.5px solid #cbd5e1', background: effectiveTheme === 'dark' ? 'rgba(255,255,255,0.07)' : '#f8fafc', padding: '0.9rem 1.1rem', color: 'var(--admin-text)', fontSize: '0.95rem' }} 
                  />
                  <span 
                    onClick={() => setShowPass(!showPass)} 
                    style={{ position: 'absolute', right: '1rem', top: '50%', transform: 'translateY(-50%)', cursor: 'pointer', fontSize: '1.2rem', userSelect: 'none' }}
                    title={showPass ? "Hide Password" : "Show Password"}
                  >
                    {showPass ? "👁️" : "🙈"}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.2rem', marginBottom: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} style={{ width: '18px', height: '18px', accentColor: '#f43f5e', cursor: 'pointer' }} id="remember" />
                  <label htmlFor="remember" style={{ cursor: 'pointer', color: effectiveTheme === 'dark' ? '#e2e8f0' : '#334155', fontSize: '0.88rem', fontWeight: '600' }}>Stay logged in</label>
                </div>

                <a 
                  href="#" 
                  onClick={(e) => { e.preventDefault(); setShowForgot(true); }} 
                  className="forgot-pass-link"
                >
                  Forgot Password?
                </a>
              </div>

              <button 
                type="submit" 
                style={{ background: 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)', color: '#ffffff', borderRadius: '10px', padding: '1.05rem', fontSize: '0.95rem', fontWeight: '800', letterSpacing: '0.12em', textTransform: 'uppercase', boxShadow: '0 8px 24px rgba(244, 63, 94, 0.38)', border: 'none', cursor: 'pointer', transition: 'transform 0.2s, box-shadow 0.2s' }}
              >
                Login to Suite &rarr;
              </button>
            </div>
          </form>
        ) : (
          <form className="admin-login-form" onSubmit={handleReset} style={{ color: 'var(--admin-text)' }}>
            <div style={{ textAlign: 'center', marginBottom: '1.2rem' }}>
              <div style={{ display: 'inline-flex', padding: '0.75rem', borderRadius: '50%', background: 'rgba(99, 102, 241, 0.15)', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '2rem' }}>🔑</span>
              </div>
              <h2 style={{ fontSize: "1.55rem", color: 'var(--admin-text)', fontWeight: '800', margin: '0.2rem 0' }}>Reset Password</h2>
              <p style={{ fontSize: "0.88rem", color: effectiveTheme === 'dark' ? '#94a3b8' : '#64748b', fontWeight: '500' }}>Enter your recovery secret key to reset access.</p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.08em', color: effectiveTheme === 'dark' ? '#cbd5e1' : '#475569', marginBottom: '0.3rem' }}>Account Email</label>
                <input type="email" placeholder="Your Email" value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} required style={{ width: '100%', borderRadius: '10px', border: effectiveTheme === 'dark' ? '1.5px solid rgba(255,255,255,0.2)' : '1.5px solid #cbd5e1', background: effectiveTheme === 'dark' ? 'rgba(255,255,255,0.07)' : '#f8fafc', padding: '0.85rem 1rem', color: 'var(--admin-text)', fontSize: '0.9rem' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.08em', color: effectiveTheme === 'dark' ? '#cbd5e1' : '#475569', marginBottom: '0.3rem' }}>Recovery Secret Key</label>
                <input type="text" placeholder="Secret Key" value={resetKey} onChange={(e) => setResetKey(e.target.value)} required style={{ width: '100%', borderRadius: '10px', border: effectiveTheme === 'dark' ? '1.5px solid rgba(255,255,255,0.2)' : '1.5px solid #cbd5e1', background: effectiveTheme === 'dark' ? 'rgba(255,255,255,0.07)' : '#f8fafc', padding: '0.85rem 1rem', color: 'var(--admin-text)', fontSize: '0.9rem' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.08em', color: effectiveTheme === 'dark' ? '#cbd5e1' : '#475569', marginBottom: '0.3rem' }}>New Password</label>
                <input type="password" placeholder="New Password" value={resetNewPass} onChange={(e) => setResetNewPass(e.target.value)} required style={{ width: '100%', borderRadius: '10px', border: effectiveTheme === 'dark' ? '1.5px solid rgba(255,255,255,0.2)' : '1.5px solid #cbd5e1', background: effectiveTheme === 'dark' ? 'rgba(255,255,255,0.07)' : '#f8fafc', padding: '0.85rem 1rem', color: 'var(--admin-text)', fontSize: '0.9rem' }} />
              </div>

              <button type="submit" style={{ background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)', color: '#ffffff', borderRadius: '10px', padding: '1rem', fontSize: '0.92rem', fontWeight: '800', letterSpacing: '0.1em', textTransform: 'uppercase', boxShadow: '0 8px 24px rgba(99, 102, 241, 0.35)', border: 'none', cursor: 'pointer', marginTop: '0.5rem' }}>Reset Access &rarr;</button>

              <p style={{ marginTop: "0.8rem", textAlign: "center", fontSize: "0.9rem" }}>
                <a href="#" onClick={(e) => { e.preventDefault(); setShowForgot(false); }} style={{ color: effectiveTheme === 'dark' ? '#60a5fa' : '#2563eb', fontWeight: '700', textDecoration: 'underline' }}>&larr; Back to Login</a>
              </p>
            </div>
          </form>
        )}
      </div>
    );
  }

  const toggleTheme = () => {
    let next: "light" | "dark" | "auto";
    if (themeMode === "light") next = "dark";
    else if (themeMode === "dark") next = "auto";
    else next = "light";
    setThemeMode(next);
    localStorage.setItem('adminThemeMode', next);
  };

  const themeLabel = themeMode === "light" ? "☀️ Light" : themeMode === "dark" ? "🌙 Dark" : "🕒 Auto";



  // Render Dashboard
  const lowStockItems = products.filter(p => typeof p.stock === 'number' && p.stock < 3);
  
  const getDynamicTopSellers = () => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const verifiedOrders = orders.filter(o => o.status === 'Verified' || o.status === 'Paid & Verified' || !o.status);
    
    const filteredOrders = verifiedOrders.filter(o => {
      const orderDate = new Date(o.date);
      if (topSellersRange === "TODAY") return orderDate >= startOfToday;
      if (topSellersRange === "MONTH") return orderDate >= startOfMonth;
      return true; // ALL
    });

    const itemCounts: { [key: string]: { id: string, name: string, count: number } } = {};
    
    // 1. Process Online Orders
    filteredOrders.forEach(o => {
      const orderItems = o.rawItems || o.items || [];
      if (Array.isArray(orderItems)) {
        orderItems.forEach((item: any) => {
          const id = item.id?.toString() || item.name;
          if (!itemCounts[id]) {
            itemCounts[id] = { id, name: item.name, count: 0 };
          }
          itemCounts[id].count += Number(item.quantity || 1);
        });
      }
    });

    // 2. Process Offline Sales from Expenses
    const offlineSales = expenses.filter(e => {
      const cat = e.category?.toString().toLowerCase().trim() || "";
      return cat === 'offline sale' || cat.includes('pos store sale');
    });
    offlineSales.forEach(sale => {
      const saleDate = new NepaliDate(new Date(sale.date));
      const saleDateJS = new Date(sale.date);
      
      if (topSellersRange === "TODAY" && saleDateJS < startOfToday) return;
      if (topSellersRange === "MONTH") {
        const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        if (saleDateJS < currentMonthStart) return;
      }

      const pidMatches = Array.from((sale.description || "").matchAll(/\[PID:(.+?)\]/g)) as any[];
      const qtyMatches = Array.from((sale.description || "").matchAll(/\(x(\d+)\)/g)) as any[];
      
      if (pidMatches.length > 0) {
        pidMatches.forEach((match: any, index: number) => {
          const pid = match[1];
          const qty = qtyMatches[index] ? Number(qtyMatches[index][1]) : 1;
          const product = products.find(p => p.id?.toString() === pid);
          if (product) {
            const id = product.id?.toString() || product.name;
            if (!itemCounts[id]) {
              itemCounts[id] = { id, name: product.name, count: 0 };
            }
            itemCounts[id].count += qty;
          }
        });
      } else {
        // Legacy parsing for: "Offline Sale: Product Name (x2) | Customer"
        const cleanDesc = (sale.description || "").replace(/^Offline Sale:\s*/i, "").split('|')[0].trim();
        const qtyMatch = cleanDesc.match(/\(x(\d+)\)/);
        const qty = qtyMatch ? Number(qtyMatch[1]) : 1;
        const productName = cleanDesc.split('(x')[0].trim();
        
        const product = products.find(p => p.name.toLowerCase().trim() === productName.toLowerCase().trim());
        if (product) {
          const id = product.id?.toString() || product.name;
          if (!itemCounts[id]) {
            itemCounts[id] = { id, name: product.name, count: 0 };
          }
          itemCounts[id].count += qty;
        }
      }
    });

    return Object.values(itemCounts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  };

  const dynamicTopSellers = getDynamicTopSellers();

  if (!isMounted) return <div style={{ padding: "2rem", textAlign: "center" }}>Loading Meatly Admin Suite...</div>;

  const isSuperAdmin = currentUser.email === 'shakya.mahes@gmail.com';
  const isAdmin = currentUser.role === 'admin' || currentUser.role === 'superadmin' || isSuperAdmin;

  return (
    <div className={`admin-layout ${effectiveTheme}-theme`}>
      {/* Sidebar Navigation */}
      <aside className="admin-sidebar no-print">
        <div className="sidebar-logo" style={{ padding: '0.25rem 0.5rem', textAlign: 'center' }}>
          <a 
            href="/" 
            target="_blank" 
            rel="noreferrer"
            className="brand-logo-link"
            title="Visit THE MEATLY Home Page (Storefront)"
          >
            THE MEATLY
          </a>
        </div>
        <nav className="sidebar-nav">
          {isAdmin && (
            <button 
              className={`sidebar-item ${activeTab === 'dashboard' ? 'active' : ''}`}
              onClick={() => setActiveTab('dashboard')}
            >
              <div className="sidebar-icon-wrapper">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="9"></rect><rect x="14" y="3" width="7" height="5"></rect><rect x="14" y="12" width="7" height="9"></rect><rect x="3" y="16" width="7" height="5"></rect></svg>
              </div>
              <span>Dashboard</span>
            </button>
          )}
          <button 
            className={`sidebar-item ${activeTab === 'orders' ? 'active' : ''}`}
            onClick={() => setActiveTab('orders')}
          >
            <div className="sidebar-icon-wrapper">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>
            </div>
            <span>Orders</span>
            <div className="desktop-spacer" />
            {orders.filter(o => !o.status || o.status === 'Pending Verification').length > 0 && (
              <span className="order-badge">
                {orders.filter(o => !o.status || o.status === 'Pending Verification').length}
              </span>
            )}
          </button>

          <button 
            className={`sidebar-item ${activeTab === 'pos' ? 'active' : ''}`}
            onClick={() => setActiveTab('pos')}
          >
            <div className="sidebar-icon-wrapper">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"></rect><path d="M7 15h0M2 9.5h20"></path></svg>
            </div>
            <span>POS (Quick Sale)</span>
          </button>
          <button 
            className={`sidebar-item ${activeTab === 'inventory' ? 'active' : ''}`}
            onClick={() => setActiveTab('inventory')}
          >
            <div className="sidebar-icon-wrapper">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>
            </div>
            <span>Inventory</span>
            <div className="desktop-spacer" />
            {products.length > 0 && (
              <span className="inventory-badge" style={{ background: '#10b981', boxShadow: '0 2px 4px rgba(16, 185, 129, 0.3)' }}>
                {products.length}
              </span>
            )}
          </button>
          {isAdmin && (
            <>
              <button 
                className={`sidebar-item hide-on-mobile-bar ${activeTab === 'purchases' ? 'active' : ''}`}
                onClick={() => setActiveTab('purchases')}
              >
                <div className="sidebar-icon-wrapper">
                  {/* Truck Icon for Purchases/Procurement */}
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="3" width="15" height="13"></rect><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon><circle cx="5.5" cy="18.5" r="2.5"></circle><circle cx="18.5" cy="18.5" r="2.5"></circle></svg>
                </div>
                <span>Purchases</span>
              </button>
              <button 
                className={`sidebar-item hide-on-mobile-bar ${activeTab === 'suppliers' ? 'active' : ''}`}
                onClick={() => setActiveTab('suppliers')}
              >
                <div className="sidebar-icon-wrapper">
                  {/* Factory Icon for Wholesale Suppliers */}
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"></path><path d="M17 18h1"></path><path d="M12 18h1"></path><path d="M7 18h1"></path></svg>
                </div>
                <span>Suppliers</span>
              </button>
              <button 
                className={`sidebar-item hide-on-mobile-bar ${activeTab === 'customers' ? 'active' : ''}`}
                onClick={() => setActiveTab('customers')}
              >
                <div className="sidebar-icon-wrapper">
                  {/* Users Group Icon for CRM Customers */}
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
                </div>
                <span>Customers</span>
              </button>
              <button 
                className={`sidebar-item hide-on-mobile-bar ${activeTab === 'categories' ? 'active' : ''}`}
                onClick={() => setActiveTab('categories')}
              >
                <div className="sidebar-icon-wrapper">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
                </div>
                <span>Categories</span>
              </button>
            </>
          )}
          <button 
            className={`sidebar-item hide-on-mobile-bar ${activeTab === 'accounting' ? 'active' : ''}`}
            onClick={() => setActiveTab('accounting')}
          >
            <div className="sidebar-icon-wrapper">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23"></line><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>
            </div>
            <span>Accounting</span>
          </button>
          {isAdmin && (
            <button 
              className={`sidebar-item hide-on-mobile-bar ${activeTab === 'settings' ? 'active' : ''}`}
              onClick={() => setActiveTab('settings')}
            >
              <div className="sidebar-icon-wrapper">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
              </div>
              <span>Settings</span>
            </button>
          )}
          {/* 5th Mobile Navigation Tab - Hamburger Menu Button */}
          <button 
            className={`sidebar-item mobile-hamburger-btn ${isMobileMenuOpen ? 'active' : ''}`}
            onClick={() => setIsMobileMenuOpen(true)}
          >
            <div className="sidebar-icon-wrapper">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
            </div>
            <span>Menu</span>
          </button>
        </nav>

        <div className="sidebar-footer-area hide-on-mobile-bar" style={{ marginTop: 'auto', padding: '1rem', textAlign: 'center' }}>
          <div style={{ fontSize: '0.7rem', color: '#64748b', letterSpacing: '0.05em', fontWeight: '600' }}>v1.4 Admin Build</div>
        </div>
      </aside>

      {/* Slide-In Mobile Menu Drawer */}
      {isMobileMenuOpen && (
        <div 
          className="mobile-slide-menu-overlay"
          onClick={() => setIsMobileMenuOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.6)',
            backdropFilter: 'blur(4px)',
            zIndex: 100000,
            animation: 'fadeIn 0.2s ease-out'
          }}
        >
          <div 
            className="mobile-slide-drawer"
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '280px',
              height: '100%',
              background: 'var(--admin-sidebar)',
              color: 'white',
              boxShadow: '8px 0 24px rgba(0,0,0,0.3)',
              display: 'flex',
              flexDirection: 'column',
              padding: '1.5rem',
              boxSizing: 'border-box',
              animation: 'slideFromLeft 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '1rem', marginBottom: '1rem' }}>
              <a 
                href="/" 
                target="_blank" 
                rel="noreferrer"
                className="brand-logo-link"
                title="Visit THE MEATLY Home Page (Storefront)"
                style={{ color: 'white', borderColor: 'rgba(255,255,255,0.6)' }}
              >
                THE MEATLY
              </a>
              <button 
                onClick={() => setIsMobileMenuOpen(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '1.5rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', overflowY: 'auto', flex: 1, paddingRight: '0.5rem' }}>
              {isAdmin && (
                <button 
                  style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.7rem 1rem', borderRadius: '8px', background: activeTab === 'dashboard' ? '#4f46e5' : 'transparent', color: 'white', border: 'none', textAlign: 'left', fontSize: '0.95rem', fontWeight: 'bold', cursor: 'pointer' }}
                  onClick={() => { setActiveTab('dashboard'); setIsMobileMenuOpen(false); }}
                >
                  <span style={{ fontSize: '1.1rem' }}>📊</span>
                  <span>Dashboard</span>
                </button>
              )}
              
              <button 
                style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.7rem 1rem', borderRadius: '8px', background: activeTab === 'orders' ? '#4f46e5' : 'transparent', color: 'white', border: 'none', textAlign: 'left', fontSize: '0.95rem', fontWeight: 'bold', cursor: 'pointer', justifyContent: 'space-between' }}
                onClick={() => { setActiveTab('orders'); setIsMobileMenuOpen(false); }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <span style={{ fontSize: '1.1rem' }}>🛒</span>
                  <span>Orders</span>
                </div>
                {orders.filter(o => !o.status || o.status === 'Pending Verification').length > 0 && (
                  <span style={{ background: '#ef4444', color: 'white', padding: '2px 8px', borderRadius: '50px', fontSize: '0.75rem' }}>
                    {orders.filter(o => !o.status || o.status === 'Pending Verification').length}
                  </span>
                )}
              </button>

              <button 
                style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.7rem 1rem', borderRadius: '8px', background: activeTab === 'pos' ? '#4f46e5' : 'transparent', color: 'white', border: 'none', textAlign: 'left', fontSize: '0.95rem', fontWeight: 'bold', cursor: 'pointer' }}
                onClick={() => { setActiveTab('pos'); setIsMobileMenuOpen(false); }}
              >
                <span style={{ fontSize: '1.1rem' }}>🖥️</span>
                <span>POS (Quick Sale)</span>
              </button>

              <button 
                style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.7rem 1rem', borderRadius: '8px', background: activeTab === 'inventory' ? '#4f46e5' : 'transparent', color: 'white', border: 'none', textAlign: 'left', fontSize: '0.95rem', fontWeight: 'bold', cursor: 'pointer', justifyContent: 'space-between' }}
                onClick={() => { setActiveTab('inventory'); setIsMobileMenuOpen(false); }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <span style={{ fontSize: '1.1rem' }}>📦</span>
                  <span>Inventory</span>
                </div>
                {products.length > 0 && (
                  <span style={{ background: '#10b981', color: 'white', padding: '2px 8px', borderRadius: '50px', fontSize: '0.75rem' }}>
                    {products.length}
                  </span>
                )}
              </button>

              {isAdmin && (
                <>
                  <button 
                    style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.7rem 1rem', borderRadius: '8px', background: activeTab === 'purchases' ? '#4f46e5' : 'transparent', color: 'white', border: 'none', textAlign: 'left', fontSize: '0.95rem', fontWeight: 'bold', cursor: 'pointer' }}
                    onClick={() => { setActiveTab('purchases'); setIsMobileMenuOpen(false); }}
                  >
                    <span style={{ fontSize: '1.1rem' }}>🚚</span>
                    <span>Purchases</span>
                  </button>

                  <button 
                    style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.7rem 1rem', borderRadius: '8px', background: activeTab === 'suppliers' ? '#4f46e5' : 'transparent', color: 'white', border: 'none', textAlign: 'left', fontSize: '0.95rem', fontWeight: 'bold', cursor: 'pointer' }}
                    onClick={() => { setActiveTab('suppliers'); setIsMobileMenuOpen(false); }}
                  >
                    <span style={{ fontSize: '1.1rem' }}>🏭</span>
                    <span>Suppliers</span>
                  </button>

                  <button 
                    style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.7rem 1rem', borderRadius: '8px', background: activeTab === 'customers' ? '#4f46e5' : 'transparent', color: 'white', border: 'none', textAlign: 'left', fontSize: '0.95rem', fontWeight: 'bold', cursor: 'pointer' }}
                    onClick={() => { setActiveTab('customers'); setIsMobileMenuOpen(false); }}
                  >
                    <span style={{ fontSize: '1.1rem' }}>👥</span>
                    <span>Customers</span>
                  </button>

                  <button 
                    style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.7rem 1rem', borderRadius: '8px', background: activeTab === 'categories' ? '#4f46e5' : 'transparent', color: 'white', border: 'none', textAlign: 'left', fontSize: '0.95rem', fontWeight: 'bold', cursor: 'pointer' }}
                    onClick={() => { setActiveTab('categories'); setIsMobileMenuOpen(false); }}
                  >
                    <span style={{ fontSize: '1.1rem' }}>📁</span>
                    <span>Categories</span>
                  </button>
                </>
              )}

              <button 
                style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.7rem 1rem', borderRadius: '8px', background: activeTab === 'accounting' ? '#4f46e5' : 'transparent', color: 'white', border: 'none', textAlign: 'left', fontSize: '0.95rem', fontWeight: 'bold', cursor: 'pointer' }}
                onClick={() => { setActiveTab('accounting'); setIsMobileMenuOpen(false); }}
              >
                <span style={{ fontSize: '1.1rem' }}>💼</span>
                <span>Accounting Suite</span>
              </button>

              {isAdmin && (
                <button 
                  style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.7rem 1rem', borderRadius: '8px', background: activeTab === 'settings' ? '#4f46e5' : 'transparent', color: 'white', border: 'none', textAlign: 'left', fontSize: '0.95rem', fontWeight: 'bold', cursor: 'pointer' }}
                  onClick={() => { setActiveTab('settings'); setIsMobileMenuOpen(false); }}
                >
                  <span style={{ fontSize: '1.1rem' }}>⚙️</span>
                  <span>Settings</span>
                </button>
              )}

            </div>

            <div style={{ marginTop: 'auto', paddingTop: '0.8rem', borderTop: '1px solid rgba(255,255,255,0.1)', textAlign: 'center' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', letterSpacing: '0.05em', fontWeight: '600' }}>v1.4 Admin Build</div>
            </div>
          </div>
        </div>
      )}

      <main className="admin-main-content">
        <AdminHeader 
          currentUser={currentUser} 
          setCurrentUser={setCurrentUser}
          themeMode={themeMode} 
          setThemeMode={setThemeMode}
          toggleTheme={toggleTheme}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)} 
          currentPass={currentPass}
          setCurrentPass={setCurrentPass}
          changeNewPass={changeNewPass}
          setChangeNewPass={setChangeNewPass}
          confirmNewPass={confirmNewPass}
          setConfirmNewPass={setConfirmNewPass}
          handleChangePassword={handleChangePassword}
          isChangingPass={isChangingPass}
          newDisplayName={newDisplayName}
          setNewDisplayName={setNewDisplayName}
          newEmail={newEmail}
          setNewEmail={setNewEmail}
          newPass={newPass}
          setNewPass={setNewPass}
          newRole={newRole}
          setNewRole={setNewRole}
          newKey={newKey}
          setNewKey={setNewKey}
          handleAddSubUser={handleAddSubUser}
          handleDeleteSubUser={handleDeleteSubUser}
          handleUpdateMyName={handleUpdateMyName}
          users={users}
          fetchUsers={fetchUsers}
          isAdmin={isAdmin}
          isSuperAdmin={isSuperAdmin}
        />

        <div className="tab-content">
          {activeTab === 'pos' && (
            <div className="pos-container">
              <div className="pos-grid" style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '2rem' }}>
                <section className="theme-card pos-controls" style={{ padding: '2.5rem', borderRadius: '24px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                    <div>
                      <h2 style={{ fontSize: '1.8rem', fontWeight: '900', margin: 0 }}>Quick POS</h2>
                      <p style={{ color: 'var(--admin-text-muted)', margin: '0.5rem 0 0 0' }}>Cold Store Offline Sales Terminal</p>
                    </div>
                    <button 
                      onClick={() => {
                        setPosCart([]);
                        setPosCustomerName("");
                        setPosCustomerPhone("");
                        setPosDiscount("");
                      }}
                      style={{ padding: '0.6rem 1.2rem', background: 'transparent', border: '1px solid #ef4444', color: '#ef4444', borderRadius: '8px', cursor: 'pointer', fontSize: '0.8rem' }}
                    >
                      Clear All
                    </button>
                  </div>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                    <div className="pos-input-group" style={{ background: 'rgba(0,0,0,0.02)', padding: '1.5rem', borderRadius: '16px', border: '1px solid var(--admin-border)' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '1rem', color: 'var(--admin-text-muted)' }}>Product Selection</label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px 140px', gap: '1rem' }}>
                        <div style={{ position: 'relative' }}>
                          <input
                            type="text"
                            placeholder={posProductId ? `✅ ${products.find(p => p.id.toString() === posProductId)?.name}` : "🔍 Search & select product..."}
                            value={posProductSearch}
                            onFocus={() => setIsPosSearchFocused(true)}
                            onBlur={() => setTimeout(() => setIsPosSearchFocused(false), 200)}
                            onChange={(e) => {
                              setPosProductSearch(e.target.value);
                              setIsPosSearchFocused(true);
                              if (posProductId) setPosProductId("");
                            }}
                            style={{ width: '100%', padding: '1rem', background: posProductId ? 'rgba(16, 185, 129, 0.05)' : 'var(--admin-card)', border: `1px solid ${posProductId ? '#10b981' : 'var(--admin-border)'}`, color: 'var(--admin-text)', borderRadius: '12px', fontSize: '0.95rem', fontWeight: posProductId ? 'bold' : 'normal' }}
                          />
                          {isPosSearchFocused && (
                            <div style={{
                              position: 'absolute',
                              top: '100%',
                              left: 0,
                              right: 0,
                              background: 'var(--admin-card)',
                              border: '1px solid var(--admin-border)',
                              borderRadius: '12px',
                              marginTop: '6px',
                              maxHeight: '380px',
                              overflowY: 'auto',
                              zIndex: 100,
                              boxShadow: '0 10px 30px rgba(0,0,0,0.5)'
                            }}>
                              {products.filter(p => p.name.toLowerCase().includes(posProductSearch.toLowerCase())).map(p => (
                                <div
                                  key={p.id}
                                  onClick={() => {
                                    setPosProductId(p.id.toString());
                                    setPosProductSearch(p.name);
                                    setIsPosSearchFocused(false);
                                  }}
                                  style={{
                                    padding: '0.8rem 1rem',
                                    borderBottom: '1px solid rgba(0,0,0,0.04)',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    background: posProductId === p.id.toString() ? 'rgba(99, 102, 241, 0.1)' : 'transparent'
                                  }}
                                >
                                  <span style={{ fontWeight: posProductId === p.id.toString() ? 'bold' : 'normal', fontSize: '0.9rem' }}>{p.name}</span>
                                  <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '20px', background: p.stock > 0 ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)', color: p.stock > 0 ? '#10b981' : '#ef4444', fontWeight: 'bold' }}>
                                    Stock: {p.stock}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        <input 
                          type="number" 
                          step="any"
                          min="0.01" 
                          placeholder="Qty"
                          value={posQty} 
                          onChange={(e) => setPosQty(e.target.value)} 
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              const p = products.find(prod => prod.id.toString() === posProductId);
                              if (p) {
                                if (p.stock < Number(posQty)) return alert("Not enough stock!");
                                setPosCart([...posCart, { id: p.id, name: p.name, quantity: Number(posQty), price: Number(p.price) }]);
                                setPosProductId("");
                                setPosProductSearch("");
                                setPosQty("1");
                              }
                            }
                          }}
                          style={{ width: '100%', padding: '1rem', background: 'var(--admin-card)', border: '1px solid var(--admin-border)', color: 'var(--admin-text)', borderRadius: '12px', fontSize: '1rem', textAlign: 'center' }}
                        />
                        <button 
                          onClick={() => {
                            const p = products.find(prod => prod.id.toString() === posProductId);
                            if (!p) return alert("Please search and select a product from the list first.");
                            if (p.stock < Number(posQty)) return alert("Not enough stock!");
                            setPosCart([...posCart, { id: p.id, name: p.name, quantity: Number(posQty), price: Number(p.price) }]);
                            setPosProductId("");
                            setPosProductSearch("");
                            setPosQty("1");
                          }}
                          style={{ padding: '1rem', background: '#6366f1', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 'bold', cursor: 'pointer', boxShadow: '0 4px 12px rgba(99, 102, 241, 0.3)' }}
                        >
                          Add Item
                        </button>
                      </div>
                    </div>

                    <div className="pos-input-group" style={{ background: 'rgba(0,0,0,0.02)', padding: '1.5rem', borderRadius: '16px', border: '1px solid var(--admin-border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--admin-text-muted)' }}>Checkout Type</label>
                        <div style={{ display: 'flex', background: 'var(--admin-card)', padding: '3px', borderRadius: '8px', border: '1px solid var(--admin-border)' }}>
                          <button
                            type="button"
                            onClick={() => setPosClientMode("WALKIN")}
                            style={{
                              padding: '0.3rem 0.8rem',
                              borderRadius: '6px',
                              border: 'none',
                              fontSize: '0.75rem',
                              fontWeight: 'bold',
                              background: posClientMode === "WALKIN" ? '#10b981' : 'transparent',
                              color: posClientMode === "WALKIN" ? 'white' : 'var(--admin-text-muted)',
                              cursor: 'pointer'
                            }}
                          >
                            🚶 Walk-in (Cash)
                          </button>
                          <button
                            type="button"
                            onClick={() => setPosClientMode("CUSTOMER")}
                            style={{
                              padding: '0.3rem 0.8rem',
                              borderRadius: '6px',
                              border: 'none',
                              fontSize: '0.75rem',
                              fontWeight: 'bold',
                              background: posClientMode === "CUSTOMER" ? '#6366f1' : 'transparent',
                              color: posClientMode === "CUSTOMER" ? 'white' : 'var(--admin-text-muted)',
                              cursor: 'pointer'
                            }}
                          >
                            👤 Named Customer
                          </button>
                        </div>
                      </div>

                      {posClientMode === "WALKIN" ? (
                        <div style={{ padding: '0.5rem 0', color: 'var(--admin-text-muted)', fontSize: '0.85rem' }}>
                          ⚡ Quick cash transaction. Items handed over immediately at the counter. No contact registry required.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                            <input 
                              type="tel" 
                              placeholder="Phone Number *" 
                              value={posCustomerPhone} 
                              onChange={e => handlePosPhoneChange(e.target.value)}
                              onKeyDown={(e) => { if (e.key === 'Enter' && posCart.length > 0) handlePOSCheckout(undefined, true); }}
                              style={{ padding: '0.8rem 1rem', background: 'var(--admin-card)', border: '1px solid var(--admin-border)', color: 'var(--admin-text)', borderRadius: '10px', fontSize: '0.9rem' }}
                            />
                            <input 
                              type="text" 
                              placeholder="Customer Name *" 
                              value={posCustomerName} 
                              onChange={e => setPosCustomerName(e.target.value)}
                              onKeyDown={(e) => { if (e.key === 'Enter' && posCart.length > 0) handlePOSCheckout(undefined, true); }}
                              style={{ padding: '0.8rem 1rem', background: 'var(--admin-card)', border: '1px solid var(--admin-border)', color: 'var(--admin-text)', borderRadius: '10px', fontSize: '0.9rem', textTransform: 'capitalize' }}
                            />
                          </div>
                          {posCustomerName && posCustomerPhone && posCustomerPhone.length >= 7 && (
                            <div style={{ fontSize: '0.75rem', color: '#10b981', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '-0.25rem' }}>
                              ✨ Returning Customer Recognized: <span style={{ color: 'var(--admin-text)', textTransform: 'capitalize' }}>{posCustomerName}</span>
                            </div>
                          )}
                          
                          <div>
                            <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 'bold', marginBottom: '0.3rem', color: 'var(--admin-text-muted)' }}>Payment Settlement Option</label>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                              {(["CASH", "BANK", "CREDIT"] as const).map((mode) => (
                                <button
                                  type="button"
                                  key={mode}
                                  onClick={() => setPosPayMode(mode)}
                                  style={{
                                    flex: 1,
                                    padding: '0.5rem',
                                    borderRadius: '8px',
                                    border: posPayMode === mode ? 'none' : '1px solid var(--admin-border)',
                                    background: posPayMode === mode ? (mode === 'CREDIT' ? '#ef4444' : mode === 'BANK' ? '#3b82f6' : '#10b981') : 'var(--admin-card)',
                                    color: posPayMode === mode ? 'white' : 'var(--admin-text)',
                                    fontWeight: 'bold',
                                    fontSize: '0.75rem',
                                    cursor: 'pointer'
                                  }}
                                >
                                  {mode === 'CREDIT' ? '⚠️ CREDIT (Khata)' : mode === 'BANK' ? '🏦 Bank / Transfer' : '💵 Cash'}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                <section className="theme-card pos-summary" style={{ padding: '2.5rem', borderRadius: '24px', display: 'flex', flexDirection: 'column', background: 'var(--admin-card)', boxShadow: '0 20px 50px rgba(0,0,0,0.1)' }}>
                  <div style={{ borderBottom: '1px solid var(--admin-border)', paddingBottom: '1.5rem', marginBottom: '1.5rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.4rem' }}>Checkout List</h3>
                    <span style={{ fontSize: '0.8rem', color: 'var(--admin-text-muted)' }}>{posCart.length} items in cart</span>
                  </div>
                  
                  <div style={{ flex: 1, overflowY: 'auto', marginBottom: '2rem', minHeight: '200px' }}>
                    {posCart.length === 0 ? (
                      <div style={{ textAlign: 'center', color: 'var(--admin-text-muted)', marginTop: '4rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.85rem', opacity: 0.75 }}>
                          <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                            <line x1="3" y1="6" x2="21" y2="6" />
                            <path d="M16 10a4 4 0 0 1-8 0" />
                          </svg>
                        </div>
                        <p>No items added yet</p>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
                        {posCart.map((item, idx) => (
                          <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.01)', padding: '1rem', borderRadius: '12px' }}>
                            <div>
                              <div style={{ fontWeight: 'bold', fontSize: '1rem' }}>{item.name}</div>
                              <div style={{ fontSize: '0.8rem', color: 'var(--admin-text-muted)', marginTop: '0.2rem' }}>{item.quantity} x NPR {item.price.toLocaleString()}</div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                              <strong style={{ fontSize: '1.1rem' }}>NPR {(item.quantity * item.price).toLocaleString()}</strong>
                              <button 
                                onClick={() => setPosCart(posCart.filter((_, i) => i !== idx))}
                                style={{ background: 'rgba(239, 68, 68, 0.1)', border: 'none', color: '#ef4444', cursor: 'pointer', width: '28px', height: '28px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                              >
                                &times;
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div style={{ background: 'rgba(0,0,0,0.02)', padding: '1.5rem', borderRadius: '16px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--admin-text-muted)' }}>
                      <span>Subtotal</span>
                      <span>NPR {posCart.reduce((sum, i) => sum + (i.price * i.quantity), 0).toLocaleString()}</span>
                    </div>
                    
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <label style={{ fontSize: '0.9rem' }}>Discount</label>
                      <input 
                        type="text" 
                        placeholder="e.g. 500 or 10%" 
                        value={posDiscount} 
                        onChange={e => setPosDiscount(e.target.value)}
                        style={{ width: '100px', padding: '0.4rem', textAlign: 'right', background: 'var(--admin-card)', border: '1px solid var(--admin-border)', color: 'var(--admin-text)', borderRadius: '6px' }}
                      />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '1.8rem', fontWeight: '900', borderTop: '2px solid var(--admin-border)', paddingTop: '1.5rem', marginTop: '0.5rem', color: '#10b981' }}>
                      <span>Total</span>
                      <span>NPR {Number(posAmount).toLocaleString()}</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginTop: '1rem' }}>
                      <button 
                        onClick={() => handlePOSCheckout(undefined, false)}
                        disabled={isPOSProcessing || posCart.length === 0}
                        style={{ padding: '1.2rem', background: 'var(--admin-card)', border: '2px solid var(--admin-border)', color: 'var(--admin-text)', borderRadius: '16px', fontWeight: '800', cursor: 'pointer', opacity: (isPOSProcessing || posCart.length === 0) ? 0.5 : 1 }}
                      >
                        Sale Only
                      </button>
                      <button 
                        onClick={() => handlePOSCheckout(undefined, true)}
                        disabled={isPOSProcessing || posCart.length === 0}
                        style={{ padding: '1.2rem', background: effectiveTheme === 'dark' ? '#6366f1' : '#0f172a', color: 'white', border: 'none', borderRadius: '16px', fontWeight: '800', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', boxShadow: '0 8px 25px rgba(0,0,0,0.2)', opacity: (isPOSProcessing || posCart.length === 0) ? 0.5 : 1 }}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
                        Print Bill
                      </button>
                    </div>
                    <p style={{ fontSize: '0.7rem', color: 'var(--admin-text-muted)', textAlign: 'center', margin: '0.5rem 0 0 0' }}>Tip: Press Enter in Phone field to Checkout & Print</p>
                  </div>
                </section>
              </div>
            </div>
          )}

          {isAdmin && activeTab === 'dashboard' && (
            <>
              {/* Live Notifications Ticker Hidden for cleaner UI */}


              {/* Analytics Dashboard */}
              <div id="analytics-section" style={{ scrollMarginTop: '100px' }}>
                <AnalyticsSection 
                  orders={orders} 
                  products={products} 
                  expenses={expenses} 
                  lastSync={lastSync}
                  isSyncing={isSyncing}
                />
              </div>

              {/* Dashboard Operational Widgets Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem', alignItems: 'stretch', marginBottom: '2.5rem' }}>
                {/* Low Stock Alerts Widget */}
                {lowStockItems.length > 0 && (
                  <div id="low-stock-section" className="theme-card" style={{ background: "var(--admin-card)", padding: "1.4rem", borderRadius: "16px", border: "1px solid rgba(239, 68, 68, 0.38)", boxShadow: '0 6px 20px rgba(0,0,0,0.06)', display: 'flex', flexDirection: 'column', scrollMarginTop: '100px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--admin-border)' }}>
                      <h3 style={{ color: "#f87171", fontSize: "1rem", fontWeight: "700", margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        ⚠️ Low Stock Alerts
                      </h3>
                      <span style={{ fontSize: '0.7rem', fontWeight: '700', background: 'rgba(239, 68, 68, 0.16)', color: '#f87171', padding: '3px 9px', borderRadius: '999px' }}>
                        {lowStockItems.length} {lowStockItems.length === 1 ? 'item' : 'items'}
                      </span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem", maxHeight: "280px", overflowY: "auto" }}>
                      {lowStockItems.map(p => (
                        <div key={p.id} style={{ background: "var(--admin-bg)", padding: "0.75rem 0.9rem", borderRadius: "10px", border: "1px solid var(--admin-border)", display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                          <div style={{ minWidth: 0 }}>
                            <p style={{ fontWeight: "600", margin: 0, fontSize: '0.86rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</p>
                            <p style={{ fontSize: "0.75rem", color: "#f87171", fontWeight: '600', margin: '2px 0 0 0' }}>Only {p.stock} left!</p>
                          </div>
                          <button onClick={() => { setActiveTab('inventory'); handleUpdateStock(p); }} style={{ fontSize: '0.72rem', fontWeight: '600', padding: '0.4rem 0.8rem', background: '#6366f1', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', flexShrink: 0 }}>Refill</button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Top Selling Items Widget */}
                <div id="top-sellers-section" className="theme-card" style={{ background: "var(--admin-card)", padding: "1.4rem", borderRadius: "16px", border: "1px solid var(--admin-border)", boxShadow: '0 6px 20px rgba(0,0,0,0.06)', display: 'flex', flexDirection: 'column', scrollMarginTop: '100px' }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", marginBottom: "1rem", paddingBottom: "0.75rem", borderBottom: "1px solid var(--admin-border)" }}>
                    <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: "700", display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      🏆 Top Selling Items
                    </h3>
                    <select
                      value={topSellersRange}
                      onChange={e => setTopSellersRange(e.target.value)}
                      style={{ padding: "0.35rem 0.7rem", borderRadius: "8px", border: "1px solid var(--admin-border)", fontFamily: "inherit", background: 'var(--admin-bg)', color: 'var(--admin-text)', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer' }}
                    >
                      <option value="ALL">All Time</option>
                      <option value="MONTH">This Month</option>
                      <option value="TODAY">Today</option>
                    </select>
                  </div>
                  
                  <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", minHeight: "230px", maxHeight: "280px" }}>
                    {dynamicTopSellers.length === 0 ? (
                      <p style={{ color: "var(--admin-text-muted)", fontStyle: "italic", fontSize: "0.85rem", margin: "1rem 0" }}>No sales recorded for this period.</p>
                    ) : (() => {
                      const maxSalesCount = Math.max(...dynamicTopSellers.map((s: any) => Number(s.count || 0)), 1);
                      const yMid = Math.ceil(maxSalesCount / 2);
                      const yTicks = maxSalesCount <= 1 ? [maxSalesCount, 0] : [maxSalesCount, yMid, 0];
                      const chartHeight = 150;
                      return (
                        <div style={{ width: "100%", overflowX: "auto", paddingBottom: "0.2rem" }}>
                          <div style={{ display: "flex", alignItems: "flex-end", gap: "0.5rem", minWidth: dynamicTopSellers.length > 4 ? `${dynamicTopSellers.length * 72}px` : "100%" }}>
                            {/* Y-Axis labels */}
                            <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", height: `${chartHeight - 24}px`, paddingRight: "0.25rem", textAlign: "right", flexShrink: 0, width: "22px" }}>
                              {yTicks.map((tick, tIdx) => (
                                <span key={tIdx} style={{ fontSize: "0.68rem", fontWeight: "600", color: "var(--admin-text-muted)", lineHeight: 1 }}>
                                  {tick}
                                </span>
                              ))}
                            </div>

                            {/* Plot area + bars */}
                            <div style={{ flex: 1, position: "relative", height: `${chartHeight}px`, borderLeft: "1px solid var(--admin-border)", borderBottom: "1px solid var(--admin-border)", display: "flex", alignItems: "flex-end", justifyContent: "space-around", gap: "0.75rem", padding: "0 0.75rem" }}>
                              {/* Horizontal dashed gridlines */}
                              {yTicks.map((tick, tIdx) => {
                                if (tick === 0) return null;
                                const bottomPx = Math.round((tick / maxSalesCount) * (chartHeight - 24));
                                return (
                                  <div
                                    key={tIdx}
                                    style={{
                                      position: "absolute",
                                      left: 0,
                                      right: 0,
                                      bottom: `${bottomPx}px`,
                                      borderTop: "1px dashed rgba(148, 163, 184, 0.22)",
                                      pointerEvents: "none",
                                    }}
                                  />
                                );
                              })}

                              {dynamicTopSellers.map((item, index) => {
                                const count = Number(item.count || 0);
                                const barHeight = Math.max(8, Math.round((count / maxSalesCount) * (chartHeight - 24)));
                                const barColor = index === 0
                                  ? "linear-gradient(180deg, #ec4899 0%, #6366f1 100%)"
                                  : index === 1
                                  ? "linear-gradient(180deg, #6366f1 0%, #3b82f6 100%)"
                                  : index === 2
                                  ? "linear-gradient(180deg, #3b82f6 0%, #10b981 100%)"
                                  : "linear-gradient(180deg, #94a3b8 0%, #475569 100%)";
                                return (
                                  <div
                                    key={item.id}
                                    title={`${item.name} — ${count} ${count === 1 ? 'unit' : 'units'}`}
                                    style={{ flex: 1, maxWidth: "76px", height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: "4px", position: "relative", zIndex: 1 }}
                                  >
                                    <span style={{ fontSize: "0.72rem", fontWeight: "700", color: "var(--admin-text)", lineHeight: 1 }}>
                                      {count}
                                    </span>
                                    <div
                                      style={{
                                        width: "100%",
                                        maxWidth: "44px",
                                        height: `${barHeight}px`,
                                        borderRadius: "8px 8px 0 0",
                                        background: barColor,
                                        boxShadow: index === 0 ? "0 -2px 12px rgba(236, 72, 153, 0.28)" : "none",
                                        transition: "height 0.4s ease",
                                      }}
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* X-Axis labels */}
                          <div style={{ display: "flex", alignItems: "flex-start", gap: "0.5rem", marginTop: "0.55rem", minWidth: dynamicTopSellers.length > 4 ? `${dynamicTopSellers.length * 72}px` : "100%" }}>
                            <div style={{ width: "22px", flexShrink: 0 }} />
                            <div style={{ flex: 1, display: "flex", justifyContent: "space-around", gap: "0.75rem", padding: "0 0.75rem" }}>
                              {dynamicTopSellers.map((item, index) => (
                                <div
                                  key={item.id}
                                  title={item.name}
                                  style={{ flex: 1, maxWidth: "76px", textAlign: "center", minWidth: 0 }}
                                >
                                  <div style={{
                                    fontSize: "0.7rem",
                                    fontWeight: "800",
                                    color: index === 0 ? "#fbbf24" : index === 1 ? "#94a3b8" : index === 2 ? "#b45309" : "var(--admin-text-muted)",
                                    marginBottom: "2px"
                                  }}>
                                    #{index + 1}
                                  </div>
                                  <div style={{
                                    fontSize: "0.7rem",
                                    fontWeight: "600",
                                    color: "var(--admin-text)",
                                    lineHeight: 1.25,
                                    display: "-webkit-box",
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: "vertical",
                                    overflow: "hidden",
                                    wordBreak: "break-word",
                                    textTransform: "capitalize"
                                  }}>
                                    {item.name}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Most Wanted (Restock Wishlist) Widget */}
                <div id="wishlist-section" className="theme-card" style={{ background: "var(--admin-card)", padding: "1.4rem", borderRadius: "16px", border: "1px solid var(--admin-border)", boxShadow: '0 6px 20px rgba(0,0,0,0.06)', display: 'flex', flexDirection: 'column', scrollMarginTop: '100px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--admin-border)' }}>
                    <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: "700", display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      🔥 Most Wanted
                    </h3>
                    <span style={{ fontSize: '0.7rem', background: 'rgba(239, 68, 68, 0.16)', color: '#f87171', padding: '3px 9px', borderRadius: '999px', fontWeight: '700' }}>
                      Restock Wishlist
                    </span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", maxHeight: "280px", overflowY: "auto" }}>
                    {wishlist.length === 0 ? (
                      <p style={{ color: "var(--admin-text-muted)", fontStyle: "italic", fontSize: "0.85rem", margin: "1rem 0" }}>No wishlist requests yet.</p>
                    ) : (
                      Object.values(wishlist.reduce((acc: any, item: any) => {
                        const pid = item.product_id;
                        const size = item.selected_size;
                        const key = `${pid}-${size || 'none'}`;
                        if (!acc[key]) acc[key] = { id: pid, name: item.products?.name || 'Unknown Product', size, count: 0, phones: [] };
                        acc[key].count++;
                        acc[key].phones.push(item.customer_phone);
                        return acc;
                      }, {})).sort((a: any, b: any) => b.count - a.count).map((item: any, i) => (
                        <div key={i} style={{ background: "var(--admin-bg)", padding: "0.85rem", borderRadius: "10px", border: "1px solid var(--admin-border)" }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', gap: '0.5rem' }}>
                            <div style={{ minWidth: 0 }}>
                              <h4 style={{ margin: 0, fontSize: '0.88rem', fontWeight: '600', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.name}</h4>
                              {item.size && <span style={{ fontSize: '0.72rem', color: '#6366f1', fontWeight: '700' }}>Size: {item.size}</span>}
                            </div>
                            <span style={{ background: '#4f46e5', color: 'white', padding: '2px 9px', borderRadius: '999px', fontSize: '0.7rem', fontWeight: '700', whiteSpace: 'nowrap', flexShrink: 0 }}>
                              {item.count} waiting
                            </span>
                          </div>
                          <div style={{ borderTop: '1px solid var(--admin-border)', paddingTop: '0.45rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                            {item.phones.map((phone: string, idx: number) => (
                              <div key={idx} style={{ fontSize: '0.78rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <a href={`tel:${phone}`} style={{ color: '#818cf8', fontWeight: '600', textDecoration: 'none' }}>📞 {phone}</a>
                                <button 
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleClearWishlist(item.id, item.size, phone);
                                  }}
                                  title={`Remove ${phone}`}
                                  style={{ background: 'rgba(239, 68, 68, 0.12)', color: '#ef4444', border: 'none', borderRadius: '4px', padding: '2px 6px', fontSize: '0.68rem', fontWeight: '700', cursor: 'pointer' }}
                                >
                                  ✕
                                </button>
                              </div>
                            ))}
                          </div>
                          <button 
                            onClick={() => handleClearWishlist(item.id, item.size)}
                            style={{ marginTop: '0.6rem', width: '100%', padding: '0.45rem', background: 'rgba(239, 68, 68, 0.14)', color: '#f87171', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '7px', fontSize: '0.7rem', fontWeight: '700', cursor: 'pointer' }}
                          >
                            RESTOCKED &amp; CLEAR
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'inventory' && (
            <div id="inventory-section" className="theme-card" style={{ scrollMarginTop: '100px', width: '100%', boxSizing: 'border-box', padding: '2.5rem', background: 'var(--admin-card)', borderRadius: '24px', border: '1px solid var(--admin-border)', boxShadow: '0 4px 25px rgba(0,0,0,0.03)' }}>
              <section className="manage-products" style={{ width: '100%', boxSizing: 'border-box', border: 'none', background: 'transparent', padding: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', paddingBottom: '1.5rem', borderBottom: '1px solid var(--admin-border)', flexWrap: 'wrap', gap: '1.2rem' }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1.8rem', fontWeight: '900', letterSpacing: '-0.02em', color: 'var(--admin-text)' }}>Manage Inventory</h2>
                    <p style={{ margin: '6px 0 0 0', color: 'var(--admin-text-muted)', fontSize: '0.85rem' }}>
                      Total {products.length} items • Overall Stock: <strong>{products.reduce((sum, p) => sum + (Number(p.stock) || 0), 0)}</strong> units
                    </p>
                  </div>
                  
                  <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <input 
                      type="text" 
                      placeholder="🔍 Search inventory..." 
                      value={inventorySearch}
                      onChange={e => setInventorySearch(e.target.value)}
                      style={{ height: '42px', boxSizing: 'border-box', padding: '0 1.2rem', borderRadius: '12px', border: '1px solid var(--admin-border)', background: 'var(--admin-bg)', color: 'var(--admin-text)', fontSize: '0.9rem', width: '240px', outline: 'none' }}
                    />
                    
                    <div style={{ height: '42px', boxSizing: 'border-box', display: 'flex', alignItems: 'center', background: 'var(--admin-bg)', padding: '4px', borderRadius: '12px', border: '1px solid var(--admin-border)' }}>
                      <button
                        type="button"
                        onClick={() => setInventoryViewMode('grid')}
                        style={{
                          height: '32px',
                          padding: '0 1.2rem',
                          borderRadius: '8px',
                          border: 'none',
                          fontSize: '0.85rem',
                          fontWeight: 'bold',
                          background: inventoryViewMode === 'grid' ? '#6366f1' : 'transparent',
                          color: inventoryViewMode === 'grid' ? 'white' : 'var(--admin-text-muted)',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.4rem'
                        }}
                      >
                        🔳 Cards
                      </button>
                      <button
                        type="button"
                        onClick={() => setInventoryViewMode('list')}
                        style={{
                          height: '32px',
                          padding: '0 1.2rem',
                          borderRadius: '8px',
                          border: 'none',
                          fontSize: '0.85rem',
                          fontWeight: 'bold',
                          background: inventoryViewMode === 'list' ? '#6366f1' : 'transparent',
                          color: inventoryViewMode === 'list' ? 'white' : 'var(--admin-text-muted)',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.4rem'
                        }}
                      >
                        📋 List
                      </button>
                    </div>
                  </div>
                </div>

                {(() => {
                  const filteredProducts = products.filter(p => {
                    const q = inventorySearch.toLowerCase().trim();
                    if (!q) return true;
                    return p.name?.toLowerCase().includes(q) || p.category?.toLowerCase().includes(q) || p.sizes?.toLowerCase().includes(q);
                  });

                  if (filteredProducts.length === 0) {
                    return <p style={{ color: 'var(--admin-text-muted)', fontStyle: 'italic', padding: '2rem 0' }}>No products match "{inventorySearch}"</p>;
                  }

                  if (inventoryViewMode === 'grid') {
                    return (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1.5rem', alignItems: 'stretch' }}>
                        {filteredProducts.map((p) => {
                          const isHidden = p.description?.includes('[HIDDEN]');
                          const isLowStock = typeof p.stock === 'number' && p.stock < 3;
                          const isOut = p.stock <= 0;

                          return (
                            <div 
                              key={p.id} 
                              className="theme-card" 
                              style={{ 
                                background: 'var(--admin-card)', 
                                borderRadius: '16px', 
                                border: '1px solid var(--admin-border)', 
                                overflow: 'hidden', 
                                display: 'flex', 
                                flexDirection: 'column',
                                boxShadow: '0 4px 20px rgba(0,0,0,0.04)',
                                position: 'relative',
                                opacity: isHidden ? 0.75 : 1,
                                height: '100%'
                              }}
                            >
                              {/* Top Product Image */}
                              <div style={{ position: 'relative', height: '220px', width: '100%', background: '#0f172a', overflow: 'hidden', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <img 
                                  src={p.image} 
                                  alt={p.name} 
                                  style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '0.5rem' }} 
                                />
                                
                                {/* Badges Overlaid */}
                                <div style={{ position: 'absolute', top: '10px', left: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                  <span style={{ 
                                    padding: '4px 10px', 
                                    borderRadius: '50px', 
                                    fontSize: '0.7rem', 
                                    fontWeight: 'bold', 
                                    background: isOut ? '#ef4444' : isLowStock ? '#f59e0b' : '#10b981', 
                                    color: 'white',
                                    boxShadow: '0 2px 8px rgba(0,0,0,0.3)'
                                  }}>
                                    {isOut ? 'Out of Stock' : isLowStock ? `Low Stock (${p.stock})` : `In Stock: ${p.stock}`}
                                  </span>
                                  {isHidden && (
                                    <span style={{ padding: '4px 10px', borderRadius: '50px', fontSize: '0.7rem', fontWeight: 'bold', background: '#3b82f6', color: 'white' }}>
                                      🔒 Hidden
                                    </span>
                                  )}
                                </div>

                                <div style={{ position: 'absolute', top: '10px', right: '10px' }}>
                                  <span style={{ padding: '4px 10px', borderRadius: '50px', fontSize: '0.7rem', fontWeight: 'bold', background: 'rgba(0,0,0,0.7)', color: 'white', backdropFilter: 'blur(4px)' }}>
                                    {p.category}
                                  </span>
                                </div>
                              </div>

                              {/* Card Content */}
                              <div style={{ padding: '1.2rem', display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between' }}>
                                <div>
                                  <h3 style={{ 
                                    margin: '0 0 0.5rem 0', 
                                    fontSize: '1.05rem', 
                                    fontWeight: '700', 
                                    wordBreak: 'break-word', 
                                    color: 'var(--admin-text)',
                                    minHeight: '2.8rem',
                                    display: '-webkit-box',
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                    textTransform: 'capitalize'
                                  }}>
                                    {p.name}
                                  </h3>

                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem', minHeight: '2.6rem' }}>
                                    <div>
                                      <span style={{ fontSize: '1.2rem', fontWeight: '900', color: 'var(--primary)', display: 'block', lineHeight: 1.1 }}>NPR {p.price?.toLocaleString()}</span>
                                      {isAdmin && (
                                        <span style={{ fontSize: '0.75rem', color: 'var(--admin-text-muted)', display: 'block', marginTop: '2px' }}>
                                          {p.cost > 0 ? `Cost: NPR ${p.cost}` : 'Cost: N/A'}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  <div style={{ marginBottom: '1rem', padding: '0.5rem 0.75rem', background: 'rgba(0,0,0,0.03)', borderRadius: '8px', fontSize: '0.75rem', minHeight: '48px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                                    {p.sizes ? (
                                      <>
                                        <span style={{ fontWeight: 'bold', color: 'var(--admin-text-muted)', display: 'block', marginBottom: '2px' }}>Sizes Breakdown:</span>
                                        <span style={{ color: 'var(--admin-text)', fontWeight: '600', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.sizes}</span>
                                      </>
                                    ) : (
                                      <span style={{ color: 'var(--admin-text-muted)', fontStyle: 'italic' }}>Standard Unit (No Sizes)</span>
                                    )}
                                  </div>
                                </div>

                                {/* Single Clean Edit & Manage Button */}
                                <div style={{ marginTop: 'auto', paddingTop: '0.8rem', borderTop: '1px solid var(--admin-border)' }}>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateStock(p)}
                                    style={{ 
                                      width: '100%',
                                      padding: '0.62rem 1rem',
                                      borderRadius: '10px',
                                      background: 'rgba(99, 102, 241, 0.12)',
                                      color: '#6366f1',
                                      border: '1px solid rgba(99, 102, 241, 0.3)',
                                      fontSize: '0.82rem',
                                      fontWeight: '700',
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      gap: '0.45rem'
                                    }}
                                  >
                                    ✏️ Edit &amp; Manage
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  }

                  // List View
                  return (
                    <div className="inventory-list">
                      {filteredProducts.map((p) => (
                        <div key={p.id} className="inventory-item" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.8rem', alignItems: 'center', justifyContent: 'space-between', padding: '1rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flex: '1 1 200px', minWidth: '150px' }}>
                            <div className="item-thumbnail" style={{ backgroundImage: `url(${p.image})`, flexShrink: 0, margin: 0 }}></div>
                            <div className="item-details" style={{ margin: 0 }}>
                              <h4 style={{ margin: 0, wordBreak: 'break-word' }}>{p.name}</h4>
                              <span style={{ fontSize: '0.85rem', display: 'block', marginTop: '2px' }}>NPR {p.price} | {p.category} | Stock: {p.stock}</span>
                              {p.sizes && <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "4px" }}>Sizes: {p.sizes}</p>}
                            </div>
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', justifyContent: 'flex-end', flex: '1 1 auto' }}>
                              <button 
                                onClick={() => handleUpdateStock(p)}
                                style={{ padding: '0.3rem 0.6rem', borderRadius: '4px', background: '#6366f1', color: 'white', fontSize: '0.75rem', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}
                              >
                                🔄 Refill
                              </button>
                              <button
                                type="button"
                                onClick={() => setGalleryProduct(p)}
                                style={{ 
                                  cursor: 'pointer', 
                                  padding: '0.3rem 0.6rem', 
                                  borderRadius: '4px', 
                                  background: '#ec4899', 
                                  color: 'white', 
                                  fontSize: '0.75rem', 
                                  fontWeight: 'bold',
                                  border: 'none',
                                  display: 'flex',
                                  alignItems: 'center',
                                  margin: 0
                                }}
                              >
                                📸 Photos
                              </button>
                              <button 
                                style={{ 
                                  padding: '0.3rem 0.6rem', 
                                  borderRadius: '4px', 
                                  border: 'none', 
                                  cursor: 'pointer', 
                                  fontSize: '0.75rem', 
                                  fontWeight: 'bold',
                                  background: p.description?.includes('[HIDDEN]') ? '#f59e0b' : '#64748b',
                                  color: 'white'
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const isHidden = p.description?.includes('[HIDDEN]');
                                  let newDesc = p.description || "";
                                  if (isHidden) {
                                    newDesc = newDesc.replace(/\[HIDDEN\]/g, '').trim();
                                  } else {
                                    newDesc += " [HIDDEN]";
                                  }
                                  fetch('/api/products', {
                                    method: 'PATCH',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ id: p.id, description: newDesc.trim() })
                                  }).then(() => fetchProducts());
                                }}
                              >
                                {p.description?.includes('[HIDDEN]') ? '👁️ UNHIDE' : '🔒 HIDE'}
                              </button>
                              <button className="delete-btn" onClick={(e) => { e.stopPropagation(); handleDelete(p.id); }}>X</button>
                            </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </section>
            </div>
          )}

          {isAdmin && activeTab === 'purchases' && (
            <div id="purchases-section" className="purchases-suite-container" style={{ padding: "2rem", scrollMarginTop: '100px' }}>
              <div style={{ marginBottom: "2rem" }}>
                <h2 style={{ fontSize: '1.8rem', fontWeight: '900', margin: 0, display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
                  📦 Supplier Purchases Suite
                  <span style={{ fontSize: '0.75rem', background: '#3b82f6', color: 'white', padding: '2px 10px', borderRadius: '50px' }}>Auto-Stock Update</span>
                </h2>
                <p style={{ color: 'var(--admin-text-muted)', margin: '0.5rem 0 0 0', fontSize: '0.9rem' }}>
                  Record bulk supply shipments bought from manufacturers/suppliers. Stock levels instantly increment in your real-time Supabase database and ledger liabilities sync natively.
                </p>
              </div>

              {/* Top Stats Overview */}
              {(() => {
                const pastPurchases = expenses.filter(e => e.category?.includes("Supplier Purchase"));
                const totalCash = pastPurchases.filter(e => e.description?.includes("[Mode: CASH]")).reduce((sum, e) => sum + Number(e.amount), 0);
                const totalBank = pastPurchases.filter(e => e.description?.includes("[Mode: BANK]")).reduce((sum, e) => sum + Number(e.amount), 0);
                const creditPurchases = pastPurchases.filter(e => e.category === "Supplier Purchase (Credit)" || e.description?.includes("[Mode: CREDIT]")).reduce((sum, e) => sum + Number(e.amount), 0);
                const creditSettlements = expenses.filter(e => e.category === "Supplier Purchase Settlement").reduce((sum, e) => sum + Number(e.amount), 0);
                const totalCredit = creditPurchases - creditSettlements;

                return (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.5rem', marginBottom: '2.5rem' }}>
                    <div className="theme-card" style={{ background: 'var(--admin-card)', padding: '1.5rem', borderRadius: '12px', border: '1px solid var(--admin-border)' }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--admin-text-muted)', textTransform: 'uppercase', fontWeight: 'bold' }}>Total Cash Purchases</span>
                      <div style={{ fontSize: '1.6rem', fontWeight: '900', color: '#10b981', marginTop: '0.5rem' }}>NPR {totalCash.toLocaleString()}</div>
                    </div>
                    <div className="theme-card" style={{ background: 'var(--admin-card)', padding: '1.5rem', borderRadius: '12px', border: '1px solid var(--admin-border)' }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--admin-text-muted)', textTransform: 'uppercase', fontWeight: 'bold' }}>Total Bank / Transfer</span>
                      <div style={{ fontSize: '1.6rem', fontWeight: '900', color: '#3b82f6', marginTop: '0.5rem' }}>NPR {totalBank.toLocaleString()}</div>
                    </div>
                    <div className="theme-card" style={{ background: 'var(--admin-card)', padding: '1.5rem', borderRadius: '12px', border: '1px solid #ef4444', backgroundColor: 'rgba(239, 68, 68, 0.02)' }}>
                      <span style={{ fontSize: '0.75rem', color: '#ef4444', textTransform: 'uppercase', fontWeight: 'bold' }}>Outstanding Supplier Credit</span>
                      <div style={{ fontSize: '1.6rem', fontWeight: '900', color: '#ef4444', marginTop: '0.5rem' }}>NPR {totalCredit.toLocaleString()}</div>
                    </div>
                  </div>
                );
              })()}

              <div className="purchases-layout-grid">
                {/* Left Form */}
                <div className="theme-card" style={{ background: 'var(--admin-card)', padding: '2rem', borderRadius: '16px', border: '1px solid var(--admin-border)', height: 'fit-content', width: '100%', boxSizing: 'border-box' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid var(--admin-border)', paddingBottom: '0.8rem', flexWrap: 'wrap', gap: '0.8rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.15rem' }}>📦 Master Supply Intake</h3>
                    <div style={{ display: 'flex', background: 'var(--admin-bg)', padding: '3px', borderRadius: '8px', border: '1px solid var(--admin-border)', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setPurchaseMode("EXISTING");
                          setPurchaseProductId("");
                          setPurchaseCost("");
                          setPurchaseSalePrice("");
                        }}
                        style={{
                          padding: '0.4rem 0.8rem',
                          borderRadius: '6px',
                          border: 'none',
                          fontSize: '0.75rem',
                          fontWeight: 'bold',
                          background: purchaseMode === "EXISTING" ? '#3b82f6' : 'transparent',
                          color: purchaseMode === "EXISTING" ? 'white' : 'var(--admin-text-muted)',
                          cursor: 'pointer'
                        }}
                      >
                        🔄 Restock Existing
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPurchaseMode("NEW");
                          setPurchaseProductId("");
                          setPurchaseProductSearch("");
                          setPurchaseCost("");
                          setPurchaseSalePrice("");
                        }}
                        style={{
                          padding: '0.4rem 0.8rem',
                          borderRadius: '6px',
                          border: 'none',
                          fontSize: '0.75rem',
                          fontWeight: 'bold',
                          background: purchaseMode === "NEW" ? '#10b981' : 'transparent',
                          color: purchaseMode === "NEW" ? 'white' : 'var(--admin-text-muted)',
                          cursor: 'pointer'
                        }}
                      >
                        ✨ Register New Item
                      </button>
                    </div>
                  </div>

                  <form onSubmit={handleRecordPurchase} style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
                    {purchaseMode === "EXISTING" ? (
                      <div>
                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 'bold', marginBottom: '0.4rem', color: 'var(--admin-text-muted)' }}>Target Inventory Item *</label>
                        <div style={{ position: 'relative' }}>
                          <input
                            type="text"
                            placeholder={purchaseProductId ? `✅ ${products.find(p => p.id?.toString() === purchaseProductId)?.name}` : "🔍 Search & select product to restock..."}
                            value={purchaseProductSearch}
                            onFocus={() => setIsPurchaseSearchFocused(true)}
                            onBlur={() => setTimeout(() => setIsPurchaseSearchFocused(false), 200)}
                            onChange={(e) => {
                              setPurchaseProductSearch(e.target.value);
                              setIsPurchaseSearchFocused(true);
                              if (purchaseProductId) setPurchaseProductId("");
                            }}
                            required={!purchaseProductId}
                            style={{ width: '100%', padding: '0.8rem', borderRadius: '8px', border: `1px solid ${purchaseProductId ? '#10b981' : 'var(--admin-border)'}`, background: purchaseProductId ? 'rgba(16, 185, 129, 0.05)' : 'var(--admin-bg)', color: 'var(--admin-text)', fontWeight: purchaseProductId ? 'bold' : 'normal', fontSize: '0.9rem' }}
                          />
                          {isPurchaseSearchFocused && (
                            <div style={{
                              position: 'absolute',
                              top: '100%',
                              left: 0,
                              right: 0,
                              background: 'var(--admin-card)',
                              border: '1px solid var(--admin-border)',
                              borderRadius: '8px',
                              marginTop: '4px',
                              maxHeight: '380px',
                              overflowY: 'auto',
                              zIndex: 100,
                              boxShadow: '0 8px 24px rgba(0,0,0,0.4)'
                            }}>
                              {products.filter(p => p.name.toLowerCase().includes(purchaseProductSearch.toLowerCase())).map(p => (
                                <div
                                  key={p.id}
                                  onClick={() => {
                                    setPurchaseProductId(p.id?.toString() || "");
                                    setPurchaseProductSearch(p.name);
                                    setIsPurchaseSearchFocused(false);
                                    
                                    // Populate costs & visibility state
                                    setPurchaseCost(p.cost?.toString() || "0");
                                    setPurchaseSalePrice(p.price?.toString() || "0");
                                    setPurchaseIsVisibleOnWeb(!p.description?.includes("[HIDDEN]"));

                                    // Auto-detect last supplier/creditor for this item from past purchases
                                    const matchedPurchase = expenses.find((exp: any) =>
                                      exp.category?.includes("Supplier Purchase") &&
                                      (exp.description?.includes(`[PID:${p.id}]`) || exp.description?.toLowerCase().includes(p.name.toLowerCase()))
                                    );
                                    if (matchedPurchase?.description) {
                                      const m = matchedPurchase.description.match(/Purchase from\s+([^|]+)\s*\|/i);
                                      if (m && m[1]) setPurchaseSupplier(m[1].trim());
                                    }
                                  }}
                                  style={{
                                    padding: '0.6rem 0.8rem',
                                    borderBottom: '1px solid rgba(0,0,0,0.04)',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    background: purchaseProductId === p.id?.toString() ? 'rgba(16, 185, 129, 0.1)' : 'transparent',
                                    fontSize: '0.85rem'
                                  }}
                                >
                                  <span style={{ fontWeight: purchaseProductId === p.id?.toString() ? 'bold' : 'normal' }}>{p.name}</span>
                                  <span style={{ fontSize: '0.75rem', color: 'var(--admin-text-muted)' }}>
                                    Stock: <strong>{p.stock}</strong> | Price: NPR {p.price}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', background: 'rgba(16, 185, 129, 0.02)', padding: '1rem', borderRadius: '10px', border: '1px solid rgba(16, 185, 129, 0.1)' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '0.3rem', color: '#10b981' }}>✨ Brand New Item Name *</label>
                          <input 
                            type="text" 
                            placeholder="e.g. Premium Leather Jacket" 
                            value={purchaseNewName} 
                            onChange={(e) => setPurchaseNewName(e.target.value)} 
                            required 
                            style={{ width: '100%', padding: '0.75rem', borderRadius: '6px', border: '1px solid var(--admin-border)', background: 'var(--admin-bg)', color: 'var(--admin-text)', fontWeight: 'bold' }}
                          />
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '0.3rem', color: 'var(--admin-text-muted)' }}>Category</label>
                            <select
                              value={purchaseNewCategory}
                              onChange={(e) => setPurchaseNewCategory(e.target.value)}
                              style={{ width: '100%', padding: '0.75rem', borderRadius: '6px', border: '1px solid var(--admin-border)', background: 'var(--admin-bg)', color: 'var(--admin-text)' }}
                            >
                              {categories.length > 0 ? (
                                categories.map((c: any) => (
                                  <option key={c.id} value={c.name}>{c.name}</option>
                                ))
                              ) : (
                                ["Meat", "Frozen", "Dairy", "Bulk"].map(c => (
                                  <option key={c} value={c}>{c}</option>
                                ))
                              )}
                            </select>
                          </div>
                          <div style={{ gridColumn: '1 / -1' }}>
                            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '0.35rem', color: 'var(--admin-text-muted)' }}>
                              Product Photos &amp; Views (Upload multiple — click &quot;Set Main&quot; for website cover)
                            </label>
                            <input 
                              type="file" 
                              accept="image/*"
                              multiple
                              onChange={(e) => {
                                const files = Array.from(e.target.files || []);
                                e.target.value = "";
                                if (files.length === 0) return;
                                setPurchaseCropQueue((prev) => [...prev, ...files]);
                              }}
                              style={{ width: '100%', fontSize: '0.75rem', marginBottom: purchaseNewImages.length > 0 ? '0.6rem' : 0 }}
                            />
                            {purchaseNewImages.length > 0 && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.4rem' }}>
                                {purchaseNewImages.map((img, idx) => {
                                  const isMain = idx === purchaseMainImgIdx;
                                  return (
                                    <div key={idx} style={{ width: '82px', borderRadius: '8px', border: isMain ? '2px solid #6366f1' : '1px solid var(--admin-border)', overflow: 'hidden', background: 'var(--admin-card)', position: 'relative' }}>
                                      <div style={{ width: '100%', aspectRatio: '3 / 4', position: 'relative' }}>
                                        <img src={img.previewUrl} alt={`View ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                                        {isMain && (
                                          <span style={{ position: 'absolute', top: '3px', left: '3px', background: '#6366f1', color: 'white', fontSize: '0.55rem', fontWeight: '700', padding: '1px 5px', borderRadius: '999px' }}>
                                            ⭐ MAIN
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setPurchaseNewImages((prev) => prev.filter((_, i) => i !== idx));
                                            if (purchaseMainImgIdx === idx) setPurchaseMainImgIdx(0);
                                            else if (purchaseMainImgIdx > idx) setPurchaseMainImgIdx(purchaseMainImgIdx - 1);
                                          }}
                                          style={{ position: 'absolute', top: '3px', right: '3px', background: 'rgba(239,68,68,0.9)', color: 'white', border: 'none', borderRadius: '50%', width: '16px', height: '16px', fontSize: '0.6rem', cursor: 'pointer', padding: 0 }}
                                        >
                                          ✕
                                        </button>
                                      </div>
                                      {!isMain && (
                                        <button
                                          type="button"
                                          onClick={() => setPurchaseMainImgIdx(idx)}
                                          style={{ width: '100%', padding: '2px', fontSize: '0.6rem', fontWeight: '600', background: 'transparent', border: 'none', borderTop: '1px solid var(--admin-border)', color: 'var(--admin-text)', cursor: 'pointer' }}
                                        >
                                          Set Main
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 'bold', marginBottom: '0.4rem', color: 'var(--admin-text-muted)' }}>Supplier / Vendor Name *</label>
                      <input 
                        type="text" 
                        placeholder="e.g. Kathmandu Wholesale Traders" 
                        value={purchaseSupplier} 
                        onChange={(e) => setPurchaseSupplier(e.target.value)} 
                        required 
                        style={{ width: '100%', padding: '0.8rem', borderRadius: '8px', border: '1px solid var(--admin-border)', background: 'var(--admin-bg)', color: 'var(--admin-text)' }}
                      />
                      {(() => {
                        const itemSuppliers = Array.from(new Set(
                          expenses
                            .filter((exp: any) => exp.category?.includes("Supplier Purchase") && (!purchaseProductId || exp.description?.includes(`[PID:${purchaseProductId}]`)))
                            .map((exp: any) => exp.description?.match(/Purchase from\s+([^|]+)\s*\|/i)?.[1]?.trim())
                            .filter(Boolean)
                        )) as string[];
                        if (itemSuppliers.length === 0) return null;
                        return (
                          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem', marginTop: '0.45rem' }}>
                            <span style={{ fontSize: '0.7rem', color: 'var(--admin-text-muted)' }}>
                              {purchaseProductId ? "Last Creditor for this item:" : "Past Creditors:"}
                            </span>
                            {itemSuppliers.slice(0, 5).map((sup) => (
                              <button
                                key={sup}
                                type="button"
                                onClick={() => setPurchaseSupplier(sup)}
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: '600',
                                  padding: '2px 8px',
                                  borderRadius: '999px',
                                  border: purchaseSupplier === sup ? '1px solid #6366f1' : '1px solid var(--admin-border)',
                                  background: purchaseSupplier === sup ? 'rgba(99, 102, 241, 0.14)' : 'var(--admin-card)',
                                  color: purchaseSupplier === sup ? '#6366f1' : 'var(--admin-text)',
                                  cursor: 'pointer',
                                }}
                              >
                                {sup}
                              </button>
                            ))}
                          </div>
                        );
                      })()}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', background: 'var(--admin-bg)', padding: '1rem', borderRadius: '10px', border: '1px solid var(--admin-border)' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '0.3rem', color: '#f87171' }}>Base Unit Cost (NPR) *</label>
                        <input 
                          type="number" 
                          min="0" 
                          placeholder="Cost per unit" 
                          value={purchaseCost} 
                          onChange={(e) => setPurchaseCost(e.target.value)} 
                          required 
                          style={{ width: '100%', padding: '0.75rem', borderRadius: '6px', border: '1px solid #f87171', background: 'transparent', color: '#f87171', fontWeight: 'bold' }}
                        />
                        <span style={{ fontSize: '0.65rem', color: 'gray', marginTop: '2px', display: 'block' }}>Your internal acquisition cost</span>
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '0.3rem', color: '#4ade80' }}>Retail Sale Price (NPR) *</label>
                        <input 
                          type="number" 
                          min="0" 
                          placeholder="Price for customer" 
                          value={purchaseSalePrice} 
                          onChange={(e) => setPurchaseSalePrice(e.target.value)} 
                          required 
                          style={{ width: '100%', padding: '0.75rem', borderRadius: '6px', border: '1px solid #4ade80', background: 'transparent', color: '#4ade80', fontWeight: 'bold' }}
                        />
                        <span style={{ fontSize: '0.65rem', color: 'gray', marginTop: '2px', display: 'block' }}>Customer online checkout price</span>
                      </div>
                    </div>

                    {(() => {
                      const selectedProd = products.find(p => p.id?.toString() === purchaseProductId);
                      const activeCategory = purchaseMode === "NEW" ? purchaseNewCategory : selectedProd?.category || "";
                      const isSized = ['Meat', 'Frozen', 'Dairy', 'Bulk'].includes(activeCategory);
                      
                      if (isSized) {
                        const sizesList = activeCategory === 'Meat' ? ['1kg', '1.5kg', '2kg', '500gm', '250gm', 'Whole', 'Half'] : activeCategory === 'Frozen' ? ['Packet', 'Box', 'Bulk Pack'] : activeCategory === 'Dairy' ? ['2 Litre', '1 Litre', '500ml', '1kg', '500gm'] : ['Tray', 'Box', '10kg', '20kg'];
                        const totalQty = Object.values(purchaseSizes).reduce((sum, qty) => sum + Number(qty || 0), 0);
                        
                        // Parse existing size stock counts
                        const existingSizesStock: { [k: string]: number } = {};
                        if (selectedProd?.sizes) {
                          selectedProd.sizes.split(',').forEach((str: string) => {
                            const [name, qtyVal] = str.trim().split(':');
                            if (name) existingSizesStock[name] = Number(qtyVal || 0);
                          });
                        }
                        
                        return (
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                              <label style={{ fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--admin-text-muted)' }}>Incoming Batch Sizes *</label>
                              {purchaseMode === "EXISTING" && selectedProd && (
                                <span style={{ fontSize: '0.7rem', color: '#6366f1', background: 'rgba(99, 102, 241, 0.1)', padding: '2px 8px', borderRadius: '12px', fontWeight: 'bold' }}>
                                  Current Shelf Stock: {selectedProd.stock} units
                                </span>
                              )}
                            </div>
                            <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", padding: "1.2rem 1rem", background: "var(--admin-bg)", borderRadius: "8px", border: "1px solid var(--admin-border)" }}>
                              {sizesList.map(s => {
                                const currentStockForSize = existingSizesStock[s] || 0;
                                return (
                                  <div key={s} style={{ 
                                    display: "flex", 
                                    flexDirection: "column", 
                                    gap: "0.3rem", 
                                    flex: '1 1 65px', 
                                    minWidth: '65px', 
                                    background: 'var(--admin-card)', 
                                    padding: '0.6rem', 
                                    borderRadius: '10px', 
                                    border: `1px solid ${purchaseMode === "EXISTING" && selectedProd && currentStockForSize === 0 ? 'rgba(239, 68, 68, 0.4)' : 'var(--admin-border)'}`,
                                    alignItems: 'center',
                                    boxShadow: '0 2px 4px rgba(0,0,0,0.02)'
                                  }}>
                                    <span style={{ fontSize: "0.85rem", fontWeight: "900", color: "var(--admin-text)", letterSpacing: '0.5px' }}>
                                      {s}
                                    </span>
                                    
                                    {purchaseMode === "EXISTING" && selectedProd ? (
                                      <span style={{ 
                                        fontSize: '0.65rem', 
                                        padding: '3px 0', 
                                        borderRadius: '6px',
                                        background: currentStockForSize > 0 ? '#10b981' : '#ef4444',
                                        color: 'white',
                                        fontWeight: 'bold',
                                        width: '100%',
                                        textAlign: 'center',
                                        display: 'block',
                                        boxShadow: '0 1px 2px rgba(0,0,0,0.1)'
                                      }} title={`Current stock for size ${s}`}>
                                        Stock: {currentStockForSize}
                                      </span>
                                    ) : (
                                      <span style={{ 
                                        fontSize: '0.65rem', 
                                        padding: '3px 0', 
                                        width: '100%', 
                                        display: 'block', 
                                        visibility: 'hidden' 
                                      }}>
                                        Stock: 0
                                      </span>
                                    )}

                                    <input
                                      type="number"
                                      step="any"
                                      min="0"
                                      placeholder="+0"
                                      value={purchaseSizes[s] || ""}
                                      onChange={(e) => setPurchaseSizes(prev => ({ ...prev, [s]: e.target.value }))}
                                      style={{ 
                                        width: '100%', 
                                        padding: "0.4rem", 
                                        textAlign: "center", 
                                        borderRadius: "6px", 
                                        border: "1px solid var(--admin-border)", 
                                        background: "var(--admin-bg)", 
                                        color: "var(--admin-text)", 
                                        fontWeight: "bold", 
                                        fontSize: '0.9rem', 
                                        marginTop: '2px' 
                                      }}
                                    />

                                    {purchaseMode === "EXISTING" && Number(purchaseSizes[s] || 0) > 0 && (
                                      <span style={{ fontSize: '0.65rem', color: '#10b981', textAlign: 'center', fontWeight: 'bold', marginTop: '-1px' }}>
                                        ➔ {currentStockForSize + Number(purchaseSizes[s] || 0)}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                              <div style={{ display: 'flex', alignItems: 'center', width: '100%', justifyContent: 'flex-end', marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px dashed var(--admin-border)', fontSize: '0.9rem', fontWeight: 'bold', color: '#10b981' }}>
                                Incoming Additions: +{totalQty} Units
                              </div>
                            </div>
                          </div>
                        );
                      }
                      
                      return (
                        <div>
                          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 'bold', marginBottom: '0.4rem', color: 'var(--admin-text-muted)' }}>Incoming Batch Quantity *</label>
                          <input 
                            type="number" 
                            step="any"
                            min="0.01" 
                            placeholder="Quantity added to inventory" 
                            value={purchaseQty} 
                            onChange={(e) => setPurchaseQty(e.target.value)} 
                            required={!isSized}
                            style={{ width: '100%', padding: '0.8rem', borderRadius: '8px', border: '1px solid var(--admin-border)', background: 'var(--admin-bg)', color: 'var(--admin-text)', fontWeight: 'bold', fontSize: '1.1rem' }}
                          />
                        </div>
                      );
                    })()}

                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 'bold', marginBottom: '0.4rem', color: 'var(--admin-text-muted)' }}>Payment Settlement Mode *</label>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        {(["CASH", "BANK", "CREDIT"] as const).map((mode) => (
                          <button
                            type="button"
                            key={mode}
                            onClick={() => setPurchasePayMode(mode)}
                            style={{
                              flex: 1,
                              padding: '0.7rem',
                              borderRadius: '6px',
                              border: `1px solid ${purchasePayMode === mode ? (mode === 'CREDIT' ? '#ef4444' : '#3b82f6') : 'var(--admin-border)'}`,
                              background: purchasePayMode === mode ? (mode === 'CREDIT' ? '#ef4444' : '#3b82f6') : 'transparent',
                              color: purchasePayMode === mode ? 'white' : 'var(--admin-text-muted)',
                              fontWeight: 'bold',
                              fontSize: '0.75rem',
                              cursor: 'pointer'
                            }}
                          >
                            {mode === 'CREDIT' ? '⚠️ CREDIT' : mode}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Visibility Switch */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.8rem 1rem', background: purchaseIsVisibleOnWeb ? 'rgba(59, 130, 246, 0.05)' : 'rgba(245, 158, 11, 0.05)', borderRadius: '8px', border: `1px solid ${purchaseIsVisibleOnWeb ? 'rgba(59, 130, 246, 0.2)' : 'rgba(245, 158, 11, 0.2)'}` }}>
                      <div>
                        <div style={{ fontSize: '0.8rem', fontWeight: 'bold', color: purchaseIsVisibleOnWeb ? '#3b82f6' : '#f59e0b' }}>
                          {purchaseIsVisibleOnWeb ? '🌐 Visible on Online Storefront' : '🔒 Keep as Backroom Stock Only'}
                        </div>
                        <div style={{ fontSize: '0.65rem', color: 'var(--admin-text-muted)', marginTop: '2px' }}>
                          {purchaseIsVisibleOnWeb ? 'Customers can view and order this instantly' : 'Hidden from online catalog; usable internally'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPurchaseIsVisibleOnWeb(!purchaseIsVisibleOnWeb)}
                        style={{
                          padding: '0.3rem 0.7rem',
                          borderRadius: '20px',
                          border: 'none',
                          fontSize: '0.7rem',
                          fontWeight: 'bold',
                          background: purchaseIsVisibleOnWeb ? '#3b82f6' : '#f59e0b',
                          color: 'white',
                          cursor: 'pointer'
                        }}
                      >
                        {purchaseIsVisibleOnWeb ? 'LIVE' : 'HIDDEN'}
                      </button>
                    </div>

                    {purchaseCost && purchaseQty && (
                      <div style={{ fontSize: '0.8rem', textAlign: 'right', color: 'var(--admin-text-muted)' }}>
                        Total Batch Outlay: <strong style={{ color: 'var(--admin-text)' }}>NPR {(Number(purchaseCost) * Number(purchaseQty)).toLocaleString()}</strong>
                      </div>
                    )}

                    <button 
                      type="submit" 
                      disabled={isPurchaseProcessing}
                      style={{ 
                        marginTop: '0.5rem', 
                        padding: '1rem', 
                        borderRadius: '8px', 
                        background: '#10b981', 
                        color: 'white', 
                        border: 'none', 
                        fontWeight: 'bold', 
                        cursor: isPurchaseProcessing ? 'wait' : 'pointer',
                        fontSize: '0.95rem',
                        boxShadow: '0 4px 12px rgba(16, 185, 129, 0.2)'
                      }}
                    >
                      {isPurchaseProcessing ? "Synchronizing Chain..." : "Save Unified Inventory Batch"}
                    </button>
                  </form>
                </div>

                {/* Right Table */}
                <div className="theme-card" style={{ background: 'var(--admin-card)', padding: '2rem', borderRadius: '16px', border: '1px solid var(--admin-border)', width: '100%', boxSizing: 'border-box' }}>
                  <h3 style={{ marginTop: 0, marginBottom: '1.5rem', fontSize: '1.1rem', borderBottom: '1px solid var(--admin-border)', paddingBottom: '0.8rem' }}>Purchase Ledgers History</h3>
                  {(() => {
                    const pastPurchases = expenses.filter(e => e.category?.includes("Supplier Purchase"));
                    if (pastPurchases.length === 0) {
                      return (
                        <div style={{ padding: '4rem 2rem', textAlign: 'center', color: 'var(--admin-text-muted)', fontStyle: 'italic' }}>
                          No supplier purchases logged yet. Fill out the form to instantly record a batch!
                        </div>
                      );
                    }
                    return (
                      <div style={{ overflowX: 'auto', maxHeight: '450px' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                          <thead>
                            <tr style={{ borderBottom: '2px solid var(--admin-border)', color: 'var(--admin-text-muted)' }}>
                              <th style={{ padding: '0.8rem 0.5rem' }}>Timestamp</th>
                              <th style={{ padding: '0.8rem 0.5rem' }}>Supplier & Description</th>
                              <th style={{ padding: '0.8rem 0.5rem' }}>Mode</th>
                              <th style={{ padding: '0.8rem 0.5rem', textAlign: 'right' }}>Total Paid</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pastPurchases.map((e, idx) => {
                              const isCredit = e.category === "Supplier Purchase (Credit)" || e.description?.includes("[Mode: CREDIT]");
                              const isBank = e.description?.includes("[Mode: BANK]");
                              return (
                                <tr key={idx} style={{ borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
                                  <td style={{ padding: '0.8rem 0.5rem', whiteSpace: 'nowrap' }}>
                                    {new Date(e.date).toLocaleDateString()}
                                  </td>
                                  <td style={{ padding: '0.8rem 0.5rem' }}>
                                    <div style={{ fontWeight: 'bold', textTransform: 'capitalize' }}>{e.description?.split('|')[0]?.replace('📦 Purchase from', '')?.trim() || 'Supplier'}</div>
                                    <div style={{ fontSize: '0.75rem', opacity: 0.8, color: 'var(--admin-text-muted)' }}>
                                      {e.description?.split('|').slice(1).join(' | ')?.replace(/\[Mode:.+?\]/g, '')?.replace(/\[PID:.+?\]/g, '')?.trim() || e.description}
                                    </div>
                                  </td>
                                  <td style={{ padding: '0.8rem 0.5rem' }}>
                                    <span style={{ 
                                      fontSize: '0.65rem', 
                                      padding: '2px 6px', 
                                      borderRadius: '4px', 
                                      background: isCredit ? '#dc2626' : isBank ? '#2563eb' : '#16a34a', 
                                      color: '#ffffff',
                                      fontWeight: 'bold',
                                      display: 'inline-block'
                                    }}>
                                      {isCredit ? 'CREDIT' : isBank ? 'BANK' : 'CASH'}
                                    </span>
                                  </td>
                                  <td style={{ padding: '0.8rem 0.5rem', textAlign: 'right', fontWeight: 'bold', color: isCredit ? '#dc2626' : 'var(--admin-text)' }}>
                                    NPR {Number(e.amount).toLocaleString()}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    );
                  })()}

                  {/* Supplier-specific Payables Breakdown */}
                  {(() => {
                    const creditPurchases = expenses.filter(e => e.category === "Supplier Purchase (Credit)" || e.description?.includes("[Mode: CREDIT]"));
                    const creditSettlements = expenses.filter(e => e.category === "Supplier Purchase Settlement");
                    
                    const supplierMap: { [name: string]: number } = {};
                    creditPurchases.forEach(e => {
                      const name = e.description?.split('|')[0]?.replace('📦 Purchase from', '')?.trim() || 'Unknown Supplier';
                      supplierMap[name] = (supplierMap[name] || 0) + Number(e.amount);
                    });

                    // Subtract settlements
                    creditSettlements.forEach(e => {
                      const name = e.description?.split('|')[0]?.replace('💵 Khata Settlement to', '')?.trim() || 'Unknown Supplier';
                      if (supplierMap[name] !== undefined) {
                        supplierMap[name] -= Number(e.amount);
                      }
                    });

                    const entries = Object.entries(supplierMap).filter(([_, amt]) => amt > 0);
                    if (entries.length === 0) return null;

                    return (
                      <div style={{ marginTop: '2.5rem', borderTop: '2px solid var(--admin-border)', paddingTop: '1.5rem' }}>
                        <h4 style={{ margin: '0 0 1rem 0', fontSize: '1.05rem', color: '#ef4444', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          ⚠️ Outstanding Payables by Supplier
                        </h4>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                          {entries.map(([sName, amt], idx) => (
                            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 1.2rem', background: 'rgba(239, 68, 68, 0.03)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '10px' }}>
                              <span style={{ fontWeight: 'bold', fontSize: '0.9rem', color: 'var(--admin-text)' }}>{sName}</span>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '1.2rem' }}>
                                <span style={{ fontWeight: '900', color: '#ef4444', fontSize: '1.1rem' }}>NPR {amt.toLocaleString()}</span>
                                <button
                                  type="button"
                                  onClick={() => openSettleModal(sName, amt)}
                                  style={{ padding: '0.5rem 1rem', borderRadius: '6px', background: '#10b981', color: 'white', border: 'none', fontWeight: 'bold', fontSize: '0.8rem', cursor: 'pointer', boxShadow: '0 2px 8px rgba(16, 185, 129, 0.2)' }}
                                >
                                  💵 Settle Khata
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {isAdmin && activeTab === 'suppliers' && (
            <div id="suppliers-section" className="suppliers-suite-container" style={{ padding: "2rem", scrollMarginTop: '100px' }}>
              <div style={{ marginBottom: "2rem" }}>
                <h2 style={{ fontSize: '1.8rem', fontWeight: '900', margin: 0, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
                  <span>🤝 Suppliers &amp; Vendor Accounts</span>
                  <span style={{ fontSize: '0.7rem', fontWeight: '700', background: 'rgba(236, 72, 153, 0.16)', color: '#f472b6', border: '1px solid rgba(236, 72, 153, 0.35)', padding: '4px 10px', borderRadius: '999px', whiteSpace: 'nowrap', flexShrink: 0, lineHeight: 1 }}>Khata Sync</span>
                </h2>
                <p style={{ color: 'var(--admin-text-muted)', margin: '0.5rem 0 0 0', fontSize: '0.9rem' }}>
                  Track outstanding khata balances, settlement ledgers, and net outlays for your manufacturing suppliers and wholesale traders.
                </p>
              </div>

              {(() => {
                const pastPurchases = expenses.filter(e => e.category?.includes("Supplier Purchase"));
                const settlements = expenses.filter(e => e.category === "Supplier Purchase Settlement");
                
                // Group by supplier name
                const supplierMap: { [name: string]: { totalPurchases: number; creditPurchases: number; settled: number; history: any[] } } = {};
                
                pastPurchases.forEach(e => {
                  const name = e.description?.split('|')[0]?.replace('📦 Purchase from', '')?.trim() || 'Unknown Supplier';
                  if (!supplierMap[name]) {
                    supplierMap[name] = { totalPurchases: 0, creditPurchases: 0, settled: 0, history: [] };
                  }
                  supplierMap[name].totalPurchases += Number(e.amount);
                  const isCredit = e.category === "Supplier Purchase (Credit)" || e.description?.includes("[Mode: CREDIT]");
                  if (isCredit) {
                    supplierMap[name].creditPurchases += Number(e.amount);
                  }
                  supplierMap[name].history.push(e);
                });

                settlements.forEach(e => {
                  const name = e.description?.split('|')[0]?.replace('💵 Khata Settlement to', '')?.trim() || 'Unknown Supplier';
                  if (!supplierMap[name]) {
                    supplierMap[name] = { totalPurchases: 0, creditPurchases: 0, settled: 0, history: [] };
                  }
                  supplierMap[name].settled += Number(e.amount);
                  supplierMap[name].history.push(e);
                });

                const entries = Object.entries(supplierMap);

                if (entries.length === 0) {
                  return (
                    <div className="theme-card" style={{ background: 'var(--admin-card)', padding: '4rem 2rem', textAlign: 'center', borderRadius: '16px', border: '1px solid var(--admin-border)', color: 'var(--admin-text-muted)' }}>
                      No suppliers mapped yet. Record your first shipment in the <strong>Purchases</strong> tab to auto-create vendor ledger accounts!
                    </div>
                  );
                }

                return (
                  <div style={{ display: 'grid', gap: '1.5rem' }}>
                    {entries.map(([sName, data], idx) => {
                      const outstanding = data.creditPurchases - data.settled;
                      // Sort history descending by date
                      const sortedHistory = [...data.history].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
                      
                      return (
                        <div key={idx} className="theme-card" style={{ background: 'var(--admin-card)', borderRadius: '16px', border: '1px solid var(--admin-border)', overflow: 'hidden' }}>
                          <div style={{ padding: '1.5rem 2rem', background: outstanding > 0 ? 'rgba(239, 68, 68, 0.03)' : 'rgba(16, 185, 129, 0.03)', borderBottom: '1px solid var(--admin-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                            <div>
                              <h3 style={{ margin: 0, fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem', textTransform: 'capitalize' }}>
                                🏭 {sName}
                              </h3>
                              <div style={{ fontSize: '0.8rem', color: 'var(--admin-text-muted)', marginTop: '4px' }}>
                                Lifetime Volume: NPR {data.totalPurchases.toLocaleString()} | Total Credit Logged: NPR {data.creditPurchases.toLocaleString()}
                              </div>
                            </div>
                            
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                              <div style={{ textAlign: 'right' }}>
                                <span style={{ fontSize: '0.75rem', color: outstanding > 0 ? '#ef4444' : 'var(--admin-text-muted)', fontWeight: 'bold', display: 'block' }}>
                                  {outstanding > 0 ? '⚠️ UNPAID KHATA BALANCE' : '✅ KHATA CLEARED'}
                                </span>
                                <span style={{ fontSize: '1.4rem', fontWeight: '900', color: outstanding > 0 ? '#ef4444' : '#10b981' }}>
                                  NPR {outstanding.toLocaleString()}
                                </span>
                              </div>
                              
                              {outstanding > 0 && (
                                <button
                                  type="button"
                                  onClick={() => openSettleModal(sName, outstanding)}
                                  style={{ padding: '0.7rem 1.2rem', borderRadius: '8px', background: '#10b981', color: 'white', border: 'none', fontWeight: 'bold', fontSize: '0.85rem', cursor: 'pointer', boxShadow: '0 4px 12px rgba(16, 185, 129, 0.2)' }}
                                >
                                  💵 Settle Khata
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Individual History records preview */}
                          <div style={{ padding: '1.5rem 2rem' }}>
                            <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.9rem', color: 'var(--admin-text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Ledger Activity Log</h4>
                            <div style={{ overflowX: 'auto' }}>
                              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                                <thead>
                                  <tr style={{ borderBottom: '1px solid var(--admin-border)', color: 'var(--admin-text-muted)' }}>
                                    <th style={{ padding: '0.6rem 0.5rem' }}>Date</th>
                                    <th style={{ padding: '0.6rem 0.5rem' }}>Type & Details</th>
                                    <th style={{ padding: '0.6rem 0.5rem', textAlign: 'right' }}>Amount</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {sortedHistory.map((h, hIdx) => {
                                    const isSettlement = h.category === "Supplier Purchase Settlement";
                                    return (
                                      <tr key={hIdx} style={{ borderBottom: '1px solid rgba(0,0,0,0.03)' }}>
                                        <td style={{ padding: '0.6rem 0.5rem', whiteSpace: 'nowrap', color: 'var(--admin-text-muted)' }}>
                                          {new Date(h.date).toLocaleDateString()}
                                        </td>
                                        <td style={{ padding: '0.6rem 0.5rem' }}>
                                          <span style={{ 
                                            fontSize: '0.65rem', 
                                            padding: '2px 6px', 
                                            borderRadius: '4px', 
                                            background: isSettlement ? '#16a34a' : '#dc2626', 
                                            color: '#ffffff', 
                                            fontWeight: 'bold', 
                                            marginRight: '8px',
                                            display: 'inline-block'
                                          }}>
                                            {isSettlement ? 'SETTLEMENT PAID' : 'SHIPMENT INTAKE'}
                                          </span>
                                          <span>{h.description?.replace(/\[Mode:.+?\]/g, '')?.replace(/\[PID:.+?\]/g, '')?.replace(`📦 Purchase from ${sName} |`, '')?.replace(`💵 Khata Settlement to ${sName} |`, '')?.trim()}</span>
                                        </td>
                                        <td style={{ padding: '0.6rem 0.5rem', textAlign: 'right', fontWeight: 'bold', color: isSettlement ? '#10b981' : 'var(--admin-text)' }}>
                                          {isSettlement ? '-' : ''}NPR {Number(h.amount).toLocaleString()}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {isAdmin && activeTab === 'customers' && (
            <div id="customers-section" className="customers-suite-container" style={{ padding: "2rem", scrollMarginTop: '100px' }}>
              <div style={{ marginBottom: "2rem" }}>
                <h2 style={{ fontSize: '1.8rem', fontWeight: '900', margin: 0, display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
                  👥 Customers CRM & Order Records
                  <span style={{ fontSize: '0.75rem', background: '#3b82f6', color: 'white', padding: '2px 10px', borderRadius: '50px' }}>Auto Indexing</span>
                </h2>
                <p style={{ color: 'var(--admin-text-muted)', margin: '0.5rem 0 0 0', fontSize: '0.9rem' }}>
                  Automatically consolidated list of verified online customers and registered store shoppers. Review aggregate lifetime spending and contact info.
                </p>
              </div>

              {(() => {
                // Deduplicate customers by email or phone
                const customerMap: { [key: string]: { name: string; email: string; phone: string; address: string; orderCount: number; totalSpent: number; creditOwed: number; orders: any[] } } = {};

                // Process orders
                orders.forEach(o => {
                  const key = o.email?.toLowerCase() || o.phone || o.name;
                  if (!key) return;
                  if (!customerMap[key]) {
                    customerMap[key] = {
                      name: o.name || 'Anonymous',
                      email: o.email || '',
                      phone: o.phone || '',
                      address: o.address || '',
                      orderCount: 0,
                      totalSpent: 0,
                      creditOwed: 0,
                      orders: []
                    };
                  }
                  // Override empty info if newer order has it
                  if (o.phone && !customerMap[key].phone) customerMap[key].phone = o.phone;
                  if (o.address && !customerMap[key].address) customerMap[key].address = o.address;
                  
                  if (o.status === 'Verified') {
                    customerMap[key].orderCount += 1;
                    customerMap[key].totalSpent += Number(o.total || 0);
                  }
                  customerMap[key].orders.push(o);
                });

                // Process POS Sales as walk-in customers if named
                expenses.filter(e => (e.category?.includes("POS Store Sale") || e.category?.includes("Offline Sale")) && e.description?.includes("Customer:")).forEach(e => {
                  const match = e.description?.match(/Customer:\s*(.+?)(?:\s*\||$)/);
                  const name = match ? match[1].trim() : "";
                  if (name && name !== "Walk-in") {
                    const phoneMatch = e.description?.match(/Phone:\s*(\d+)/);
                    const phone = phoneMatch ? phoneMatch[1] : "";
                    const isCredit = e.category?.includes("Credit") || e.description?.includes("Mode: CREDIT");
                    const key = name.toLowerCase();
                    
                    if (!customerMap[key]) {
                      customerMap[key] = {
                        name: name,
                        email: isCredit ? '⚠️ Khata / Credit Customer' : 'Walk-in POS Customer',
                        phone: phone,
                        address: 'Store Front',
                        orderCount: 0,
                        totalSpent: 0,
                        creditOwed: 0,
                        orders: []
                      };
                    }
                    if (phone && !customerMap[key].phone) customerMap[key].phone = phone;
                    if (isCredit) {
                      customerMap[key].email = '⚠️ Khata / Credit Customer';
                      customerMap[key].creditOwed += Number(e.amount || 0);
                    }
                    
                    customerMap[key].orderCount += 1;
                    customerMap[key].totalSpent += Number(e.amount || 0);
                  }
                });

                // Process Khata Collections to reduce creditOwed
                expenses.filter(e => e.category === "Customer Khata Collection").forEach(e => {
                  const match = e.description?.match(/Collection from\s*(.+?)(?:\s*\||$)/);
                  const name = match ? match[1].trim() : "";
                  if (name) {
                    const key = name.toLowerCase();
                    if (customerMap[key]) {
                      customerMap[key].creditOwed -= Number(e.amount || 0);
                    }
                  }
                });

                const list = Object.values(customerMap).sort((a, b) => b.totalSpent - a.totalSpent);

                if (list.length === 0) {
                  return (
                    <div className="theme-card" style={{ background: 'var(--admin-card)', padding: '4rem 2rem', textAlign: 'center', borderRadius: '16px', border: '1px solid var(--admin-border)', color: 'var(--admin-text-muted)' }}>
                      No named customers indexed yet. Once shoppers checkout online or via Quick Sale POS, they will automatically map here!
                    </div>
                  );
                }

                return (
                  <div className="theme-card" style={{ background: 'var(--admin-card)', borderRadius: '16px', border: '1px solid var(--admin-border)', padding: '1.5rem 2rem' }}>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
                        <thead>
                          <tr style={{ borderBottom: '2px solid var(--admin-border)', color: 'var(--admin-text-muted)' }}>
                            <th style={{ padding: '1rem 0.5rem' }}>Customer Name</th>
                            <th style={{ padding: '1rem 0.5rem' }}>Contact Info</th>
                            <th style={{ padding: '1rem 0.5rem', textAlign: 'center' }}>Total Orders</th>
                            <th style={{ padding: '1rem 0.5rem', textAlign: 'right' }}>Total LTV (Spent)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {list.map((c, idx) => (
                            <tr key={idx} style={{ borderBottom: '1px solid rgba(0,0,0,0.04)' }}>
                              <td style={{ padding: '1rem 0.5rem' }}>
                                <div style={{ fontWeight: 'bold', fontSize: '1rem', color: 'var(--admin-text)', textTransform: 'capitalize' }}>{c.name}</div>
                                {c.address && <div style={{ fontSize: '0.75rem', color: 'var(--admin-text-muted)', marginTop: '2px', textTransform: 'capitalize' }}>📍 {c.address}</div>}
                              </td>
                              <td style={{ padding: '1rem 0.5rem' }}>
                                {c.phone && <div style={{ marginBottom: '2px' }}>📞 <a href={`tel:${c.phone}`} style={{ color: '#3b82f6', textDecoration: 'none', fontWeight: '600' }}>{c.phone}</a></div>}
                                {c.email && <div style={{ fontSize: '0.8rem', color: c.creditOwed > 0 ? '#ef4444' : 'var(--admin-text-muted)', fontWeight: c.creditOwed > 0 ? 'bold' : 'normal' }}>{c.email}</div>}
                              </td>
                              <td style={{ padding: '1rem 0.5rem', textAlign: 'center' }}>
                                <span style={{ background: 'var(--admin-bg)', padding: '3px 10px', borderRadius: '20px', fontWeight: 'bold', border: '1px solid var(--admin-border)' }}>
                                  {c.orderCount}
                                </span>
                              </td>
                              <td style={{ padding: '1rem 0.5rem', textAlign: 'right' }}>
                                <div style={{ fontWeight: '900', color: '#10b981', fontSize: '1.05rem' }}>
                                  NPR {c.totalSpent.toLocaleString()}
                                </div>
                                {c.creditOwed > 0 && (
                                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.4rem', marginTop: '6px' }}>
                                    <div style={{ fontSize: '0.75rem', background: '#fee2e2', color: '#dc2626', padding: '2px 8px', borderRadius: '4px', fontWeight: 'bold' }}>
                                      ⚠️ Unpaid Khata: NPR {c.creditOwed.toLocaleString()}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const inputAmt = prompt(`Receive outstanding khata repayment from ${c.name}.\nTotal Unpaid: NPR ${c.creditOwed.toLocaleString()}.\n\nEnter payment received:`, c.creditOwed.toString());
                                        if (inputAmt !== null) {
                                          const rcvAmt = parseFloat(inputAmt);
                                          if (isNaN(rcvAmt) || rcvAmt <= 0) {
                                            alert("Invalid amount entered. Please enter a positive number.");
                                            return;
                                          }
                                          if (rcvAmt > c.creditOwed) {
                                            alert(`Cannot collect more than outstanding balance (NPR ${c.creditOwed.toLocaleString()}).`);
                                            return;
                                          }
                                          
                                          const inputNote = prompt(`(Optional) Reference/Receipt note for this collection:`, "");
                                          if (inputNote === null) return;
                                          
                                          try {
                                            const res = await fetch('/api/expenses', {
                                              method: 'POST',
                                              headers: { 'Content-Type': 'application/json' },
                                              body: JSON.stringify({
                                                amount: rcvAmt,
                                                type: "INCOME",
                                                category: "Customer Khata Collection",
                                                description: `💵 Khata Collection from ${c.name} | Collected ${rcvAmt === c.creditOwed ? 'full' : 'partial'} outstanding pos credit${inputNote.trim() ? ` | Note: ${inputNote.trim()}` : ''}`,
                                                date: new Date().toISOString()
                                              })
                                            });
                                            if (!res.ok) throw new Error("Collection logging failed");
                                            alert(`✅ Successfully recorded cash receipt of NPR ${rcvAmt.toLocaleString()} from ${c.name}!`);
                                            fetchExpenses();
                                          } catch (err: any) {
                                            alert(err.message);
                                          }
                                        }
                                      }}
                                      style={{ padding: '0.4rem 0.8rem', borderRadius: '6px', background: '#10b981', color: 'white', border: 'none', fontWeight: 'bold', fontSize: '0.75rem', cursor: 'pointer', boxShadow: '0 2px 6px rgba(16, 185, 129, 0.2)' }}
                                    >
                                      💵 Receive Payment
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {isAdmin && activeTab === 'categories' && (
            <section id="categories-section" className="theme-card manage-categories-section" style={{ padding: "1.75rem", borderRadius: "16px", background: "var(--admin-card)", border: "1px solid var(--admin-border)", width: "100%", boxSizing: "border-box", scrollMarginTop: '100px' }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1.25rem" }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: "700" }}>Manage Product Categories</h2>
                  <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.84rem", color: "var(--admin-text-muted)" }}>
                    Organize your storefront navigation and product filters.
                  </p>
                </div>
                <span style={{ fontSize: "0.72rem", fontWeight: "700", background: "rgba(99, 102, 241, 0.14)", color: "#818cf8", padding: "4px 11px", borderRadius: "999px", whiteSpace: "nowrap" }}>
                  {categories.length} {categories.length === 1 ? "Category" : "Categories"}
                </span>
              </div>

              <form className="order-controls" onSubmit={handleAddCategory} style={{ display: "flex", gap: "0.65rem", marginBottom: "1.5rem" }}>
                <input 
                  type="text" 
                  placeholder="New Category Name (e.g. Perfume)" 
                  value={newCategoryName} 
                  onChange={e => setNewCategoryName(e.target.value)}
                  style={{ flex: 1, minWidth: 0, padding: "0.78rem 1rem", border: "1px solid var(--admin-border)", borderRadius: "10px", background: "var(--admin-bg)", color: "var(--admin-text)", fontSize: "0.88rem" }}
                />
                <button type="submit" style={{ padding: "0.78rem 1.5rem", borderRadius: "10px", background: "#6366f1", color: "white", border: "none", fontWeight: "700", fontSize: "0.86rem", cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
                  + Add Category
                </button>
              </form>

              <div className="categories-grid">
                {categories.map(cat => {
                  const iconMeta = getCategoryIconMeta(cat.name);
                  return (
                  <div key={cat.id} className="category-card">
                    <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", minWidth: 0, flex: 1 }}>
                      <span
                        style={{
                          width: "32px",
                          height: "32px",
                          borderRadius: "9px",
                          background: iconMeta.bg,
                          color: iconMeta.fg,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        {iconMeta.svg}
                      </span>
                      <span style={{ fontWeight: "600", fontSize: "0.9rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{cat.name}</span>
                    </div>
                    <button 
                      type="button"
                      onClick={() => handleDeleteCategory(cat.id)}
                      title={`Delete ${cat.name}`}
                      style={{ background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.28)", color: "#ef4444", cursor: "pointer", fontSize: "0.72rem", fontWeight: "700", padding: "4px 10px", borderRadius: "7px", flexShrink: 0 }}
                    >
                      Delete
                    </button>
                  </div>
                  );
                })}
              </div>
            </section>
          )}

          {activeTab === 'orders' && (
            <section id="orders-section" className="admin-orders" style={{ padding: "2rem", background: "white", borderRadius: "8px", border: "1px solid #e2e8f0", scrollMarginTop: '100px' }}>
              <h2>Customer Orders & Payments</h2>
              <p style={{ marginBottom: "1.5rem", color: "var(--text-muted)", fontSize: "0.9rem" }}>Review uploaded payment screenshots and verify orders to deduct inventory stock.</p>

              <div className="order-controls" style={{ marginBottom: "2rem", display: "flex", gap: "1rem", alignItems: "center" }}>
                <div style={{ flex: 1, display: "flex", gap: "1rem" }}>
                  <input
                    type="text"
                    placeholder="Search by ID, Name, or Email..."
                    value={orderSearchTerm}
                    onChange={(e) => setOrderSearchTerm(e.target.value)}
                    style={{ flex: 1, padding: "0.8rem 1rem", border: "1px solid var(--admin-border)", borderRadius: "10px", background: "var(--admin-bg)", color: "var(--admin-text)" }}
                  />
                  {orderSearchTerm && (
                    <button
                      onClick={() => setOrderSearchTerm("")}
                      style={{ padding: "0.8rem 1.5rem", background: "#e5e7eb", border: "none", borderRadius: "8px", cursor: "pointer" }}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <button 
                  className="print-all-btn"
                  onClick={handlePrintAll}
                  style={{ padding: "0.8rem 1.5rem", background: "#6366f1", color: "white", border: "none", borderRadius: "8px", cursor: "pointer", fontWeight: "bold", whiteSpace: "nowrap" }}
                >
                  🖨️ Print All Verified
                </button>
              </div>

              {orders.length === 0 ? (
                <p>No orders yet.</p>
              ) : (
                <div className="order-queue">
                  <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                    {orders
                      .filter(order => {
                        const s = orderSearchTerm.toLowerCase();
                        return order.id.toLowerCase().includes(s) ||
                          order.name.toLowerCase().includes(s) ||
                          order.email.toLowerCase().includes(s);
                      })
                      .map(order => (
                        <div key={order.id} className="theme-card order-card">
                          <div style={{ flex: "1 1 300px", minWidth: 0 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.6rem", flexWrap: "wrap", marginBottom: "0.9rem" }}>
                              <h3 className="order-card-id" style={{ margin: 0 }}>{order.id}</h3>
                              <span className={`status-badge ${
                                order.status === 'Verified' ? 'verified' : 
                                order.status === 'Rejected' ? 'rejected' : 'pending'
                              }`}>
                                {order.status || 'Pending Verification'}
                              </span>
                            </div>
                            <p><strong>Customer:</strong> {order.name} ({order.email})</p>
                            <p><strong>Phone:</strong> <a href={`tel:${order.phone}`} className="admin-phone-link" style={{ fontWeight: "bold", textDecoration: "underline" }}><span style={{ color: "white" }}>{order.phone || "N/A"}</span></a></p>
                            <p><strong>Address:</strong> {order.address || "N/A"}</p>
                            <p><strong>Date:</strong> {new Date(order.date).toLocaleString('en-US', { hour12: true, timeZone: 'Asia/Kathmandu' })} ({new NepaliDate(new Date(order.date)).format('DD MMMM YYYY')} BS)</p>
                            <p><strong>Total:</strong> NPR {order.total}</p>
                            
                            {order.items && (
                              <div style={{ marginTop: '0.8rem', padding: '0.8rem', background: 'rgba(255,255,255,0.05)', borderRadius: '12px', border: '1px solid var(--admin-border)' }}>
                                <p style={{ fontSize: '0.7rem', fontWeight: 'bold', marginBottom: '6px', opacity: 0.6, textTransform: 'uppercase', letterSpacing: '1px' }}>🛒 Ordered Items:</p>
                                <div style={{ fontSize: '0.85rem' }}>
                                  {order.rawItems ? (
                                    order.rawItems.map((item: any, idx: number) => (
                                      <div key={idx} style={{ marginBottom: '4px', display: 'flex', justifyContent: 'space-between' }}>
                                        <span>• {item.name} {item.selectedSize ? `(Size: ${item.selectedSize})` : ''}</span>
                                        <span style={{ fontWeight: 'bold', color: 'var(--primary)' }}>x{item.quantity || 1}</span>
                                      </div>
                                    ))
                                  ) : (
                                    (Array.isArray(order.items) ? order.items : []).map((name: string, idx: number) => (
                                      <div key={idx} style={{ marginBottom: '4px' }}>• {name}</div>
                                    ))
                                  )}
                                </div>
                              </div>
                            )}

                            <div style={{ marginTop: "1.5rem", display: "flex", gap: "1rem", flexWrap: "wrap" }}>
                              {order.status === 'Verified' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handlePrintIndividual(order);
                                  }}
                                  style={{ padding: "0.5rem 1rem", background: "#4f46e5", color: "white", border: "none", borderRadius: "4px", cursor: "pointer", fontWeight: "bold" }}
                                >
                                  🖨️ Print Bill
                                </button>
                              )}
                                {(!order.status || order.status === 'Pending Verification') && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isVerifying === order.id}
                                      onClick={(e) => { e.stopPropagation(); handleVerifyOrder(order.id, 'VERIFY'); }}
                                      style={{ padding: "0.5rem 1rem", background: "#10b981", color: "white", border: "none", borderRadius: "4px", cursor: isVerifying === order.id ? "not-allowed" : "pointer", fontWeight: "bold", opacity: isVerifying === order.id ? 0.7 : 1 }}
                                    >
                                      {isVerifying === order.id ? "⌛ Verifying..." : "☑ Verify Payment"}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isVerifying === order.id}
                                      onClick={(e) => { e.stopPropagation(); handleVerifyOrder(order.id, 'REJECT'); }}
                                      style={{ padding: "0.5rem 1rem", background: "#ef4444", color: "white", border: "none", borderRadius: "4px", cursor: isVerifying === order.id ? "not-allowed" : "pointer", fontWeight: "bold", opacity: isVerifying === order.id ? 0.7 : 1 }}
                                    >
                                      {isVerifying === order.id ? "..." : "✕ Reject"}
                                    </button>
                                  </>
                                )}
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); handleDeleteOrder(order.id); }}
                                style={{ padding: "0.5rem 1rem", background: "rgba(239, 68, 68, 0.1)", color: "#ef4444", border: "1px solid rgba(239, 68, 68, 0.35)", borderRadius: "6px", cursor: "pointer", fontSize: "0.85rem", fontWeight: "600" }}
                              >
                                🗑 Delete Record
                              </button>
                            </div>
                          </div>

                          {order.screenshotUrl && (
                            <div className="order-screenshot-panel">
                              <strong style={{ marginBottom: '1rem', display: 'block', fontSize: '1rem', letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--admin-text-muted)' }}>Payment Screenshot</strong>
                              <a href={order.screenshotUrl} target="_blank" rel="noreferrer" style={{ display: "block" }}>
                                <img src={order.screenshotUrl} alt="Payment" style={{ width: "100%", maxHeight: "350px", objectFit: "contain", border: "1px solid var(--admin-border)", borderRadius: "12px", boxShadow: '0 10px 30px rgba(0,0,0,0.1)' }} />
                              </a>
                            </div>
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {activeTab === 'accounting' && (
            <div id="accounting-section" style={{ width: '100%', scrollMarginTop: '100px' }}>
              <AccountDashboard embedded />
            </div>
          )}

          {isAdmin && activeTab === 'settings' && (
            <div id="settings-section">
              <div className="settings-col">
              {/* My Profile */}
              <section className="theme-card" style={{ padding: "1.4rem 1.5rem", borderRadius: "16px", border: "1px solid var(--admin-border)", background: "var(--admin-card)", display: "flex", flexDirection: "column", gap: "1rem" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
                    <div style={{ width: "44px", height: "44px", borderRadius: "50%", background: "linear-gradient(135deg, #6366f1 0%, #ec4899 100%)", color: "white", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "800", fontSize: "1rem", flexShrink: 0 }}>
                      {(currentUser.displayName || currentUser.email || "A").slice(0, 2).toUpperCase()}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <h2 style={{ margin: 0, fontSize: "1.08rem", fontWeight: "700", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{currentUser.displayName || "No Name Set"}</h2>
                      <p style={{ margin: "2px 0 0 0", fontSize: "0.8rem", color: "var(--admin-text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{currentUser.email}</p>
                    </div>
                    <span style={{ marginLeft: "auto", fontSize: "0.68rem", fontWeight: "700", background: "rgba(99, 102, 241, 0.14)", color: "#818cf8", padding: "4px 10px", borderRadius: "999px", whiteSpace: "nowrap", flexShrink: 0 }}>
                      {isSuperAdmin ? "Super Admin" : "Admin"}
                    </span>
                  </div>
                </div>
                {isAdmin && (
                  <form onSubmit={handleUpdateMyName} style={{ display: 'flex', gap: '0.6rem' }}>
                    <input 
                      type="text" 
                      placeholder="Enter new display name" 
                      value={newDisplayName} 
                      onChange={(e) => setNewDisplayName(e.target.value)} 
                      style={{ flex: 1, padding: '0.72rem 0.9rem', border: '1px solid var(--admin-border)', borderRadius: '10px', background: 'var(--admin-bg)', color: 'var(--admin-text)', fontSize: '0.88rem' }} 
                    />
                    <button type="submit" style={{ padding: '0 1.25rem', borderRadius: '10px', background: '#6366f1', color: 'white', border: 'none', cursor: 'pointer', fontWeight: '600', fontSize: '0.85rem', whiteSpace: 'nowrap', flexShrink: 0 }}>
                      Save Name
                    </button>
                  </form>
                )}
              </section>

              {/* Interface Theme */}
              <section className="theme-card" style={{ padding: "1.6rem", borderRadius: "16px", border: "1px solid var(--admin-border)", background: "var(--admin-card)", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <div>
                  <h2 style={{ margin: "0 0 0.3rem 0", fontSize: "1.1rem", fontWeight: "700" }}>Interface Theme</h2>
                  <p style={{ color: 'var(--admin-text-muted)', fontSize: '0.84rem', margin: '0 0 1.2rem 0' }}>
                    Personalize how your Meatly Admin Suite looks.
                  </p>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
                  {[
                    { mode: 'light', icon: '☀️', label: 'Light' },
                    { mode: 'dark', icon: '🌙', label: 'Dark' },
                    { mode: 'auto', icon: '🕒', label: 'Auto' }
                  ].map((item) => (
                    <button 
                      key={item.mode}
                      type="button"
                      onClick={() => {
                        const mode = item.mode as any;
                        setThemeMode(mode);
                        localStorage.setItem('adminThemeMode', mode);
                      }}
                      style={{ 
                        padding: '1rem 0.5rem', 
                        borderRadius: '12px', 
                        border: themeMode === item.mode ? '2px solid #6366f1' : '1px solid var(--admin-border)', 
                        background: themeMode === item.mode ? 'rgba(99, 102, 241, 0.1)' : 'var(--admin-bg)', 
                        color: 'var(--admin-text)',
                        cursor: 'pointer', 
                        textAlign: 'center',
                        transition: 'all 0.2s'
                      }}
                    >
                      <div style={{ fontSize: '1.4rem', marginBottom: '0.3rem' }}>{item.icon}</div>
                      <div style={{ fontWeight: '600', fontSize: '0.82rem' }}>{item.label}</div>
                    </button>
                  ))}
                </div>
              </section>

              {/* Account Security Box */}
              <section className="theme-card" style={{ padding: "1.6rem", borderRadius: "16px", border: "1px solid var(--admin-border)", background: "var(--admin-card)" }}>
                <h2 style={{ margin: "0 0 0.3rem 0", fontSize: "1.1rem", fontWeight: "700" }}>Account Security</h2>
                <p style={{ color: 'var(--admin-text-muted)', fontSize: '0.84rem', margin: '0 0 1.1rem 0' }}>
                  Update your login password securely.
                </p>
                <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <input 
                    type="password" 
                    placeholder="Current Password" 
                    value={currentPass} 
                    onChange={(e) => setCurrentPass(e.target.value)} 
                    required 
                    style={{ padding: '0.72rem 0.9rem', border: '1px solid var(--admin-border)', borderRadius: '10px', background: 'var(--admin-bg)', color: 'var(--admin-text)', fontSize: '0.86rem' }} 
                  />
                  <input 
                    type="password" 
                    placeholder="New Password" 
                    value={changeNewPass} 
                    onChange={(e) => setChangeNewPass(e.target.value)} 
                    required 
                    style={{ padding: '0.72rem 0.9rem', border: '1px solid var(--admin-border)', borderRadius: '10px', background: 'var(--admin-bg)', color: 'var(--admin-text)', fontSize: '0.86rem' }} 
                  />
                  <input 
                    type="password" 
                    placeholder="Confirm New Password" 
                    value={confirmNewPass} 
                    onChange={(e) => setConfirmNewPass(e.target.value)} 
                    required 
                    style={{ padding: '0.72rem 0.9rem', border: '1px solid var(--admin-border)', borderRadius: '10px', background: 'var(--admin-bg)', color: 'var(--admin-text)', fontSize: '0.86rem' }} 
                  />
                  <button 
                    type="submit" 
                    disabled={isChangingPass}
                    style={{ 
                      padding: '0.8rem', 
                      borderRadius: '10px', 
                      background: '#6366f1', 
                      color: 'white', 
                      border: 'none', 
                      cursor: isChangingPass ? 'not-allowed' : 'pointer',
                      fontWeight: '600',
                      fontSize: '0.86rem',
                      opacity: isChangingPass ? 0.7 : 1
                    }}
                  >
                    {isChangingPass ? 'Updating...' : 'Update Password'}
                  </button>
                </form>
              </section>

              </div>

              <div className="settings-col">
              {/* Team Management */}
              {isAdmin && (
                <section className="theme-card" style={{ padding: "1.4rem 1.5rem", borderRadius: "16px", border: "1px solid var(--admin-border)", background: "var(--admin-card)" }}>
                  <h2 style={{ margin: "0 0 0.3rem 0", fontSize: "1.1rem", fontWeight: "700" }}>Staff &amp; User Management</h2>
                  <p style={{ margin: "0 0 1.1rem 0", color: "var(--admin-text-muted)", fontSize: "0.84rem" }}>Add staff accounts to help manage orders.</p>
                  <form onSubmit={handleAddSubUser} style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "0.65rem", marginBottom: "1.25rem" }}>
                    <input type="text" placeholder="Full Name" value={newDisplayName} onChange={e => setNewDisplayName(e.target.value)} required style={{ padding: "0.7rem 0.85rem", border: "1px solid var(--admin-border)", borderRadius: "10px", background: "var(--admin-bg)", color: "var(--admin-text)", fontSize: "0.84rem" }} />
                    <input type="email" placeholder="Email" value={newEmail} onChange={e => setNewEmail(e.target.value)} required style={{ padding: "0.7rem 0.85rem", border: "1px solid var(--admin-border)", borderRadius: "10px", background: "var(--admin-bg)", color: "var(--admin-text)", fontSize: "0.84rem" }} />
                    <input type="text" placeholder="Password" value={newPass} onChange={e => setNewPass(e.target.value)} required style={{ padding: "0.7rem 0.85rem", border: "1px solid var(--admin-border)", borderRadius: "10px", background: "var(--admin-bg)", color: "var(--admin-text)", fontSize: "0.84rem" }} />
                    <input type="text" placeholder="Recovery Key" value={newKey} onChange={e => setNewKey(e.target.value)} required style={{ padding: "0.7rem 0.85rem", border: "1px solid var(--admin-border)", borderRadius: "10px", background: "var(--admin-bg)", color: "var(--admin-text)", fontSize: "0.84rem" }} />
                    <select value={newRole} onChange={e => setNewRole(e.target.value)} style={{ gridColumn: "1 / -1", padding: "0.7rem 0.85rem", border: "1px solid var(--admin-border)", borderRadius: "10px", background: 'var(--admin-bg)', color: 'var(--admin-text)', fontSize: "0.84rem" }}>
                      <option value="admin">Administrator (Full Control)</option>
                      <option value="user">Staff (Restricted)</option>
                    </select>
                    <button type="submit" style={{ gridColumn: "1 / -1", padding: "0.8rem", background: "#10b981", color: "white", border: "none", borderRadius: "10px", fontWeight: "600", fontSize: "0.86rem", cursor: "pointer" }}>
                      ➕ Create Staff Account
                    </button>
                  </form>
                  <div>
                    <h3 style={{ fontSize: "0.78rem", color: "var(--admin-text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", margin: "0 0 0.7rem 0" }}>Active Accounts</h3>
                    <div className="settings-team-grid">
                    {users
                      .filter(u => u.email !== 'shakya.mahes@gmail.com' || isSuperAdmin)
                      .map(u => {
                        const isStaffRole = u.role === 'user' || u.role === 'staff';
                        const initials = (u.displayName || u.email || 'A').slice(0, 2).toUpperCase();
                        return (
                      <div key={u.id} title={u.email} className="settings-team-card">
                        <div className="settings-team-info">
                          <div style={{ width: "30px", height: "30px", borderRadius: "50%", background: isStaffRole ? "rgba(16, 185, 129, 0.16)" : "rgba(99, 102, 241, 0.18)", color: isStaffRole ? "#10b981" : "#818cf8", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.7rem", fontWeight: "700", flexShrink: 0 }}>
                            {initials}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <strong style={{ display: 'block', fontSize: '0.82rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.displayName || "No Name"}</strong>
                            <span style={{ fontSize: '0.64rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em', color: isStaffRole ? '#10b981' : '#818cf8' }}>
                              {isStaffRole ? 'Staff' : 'Admin'}
                            </span>
                          </div>
                        </div>
                        <div className="settings-team-actions">
                          {isAdmin && (
                            <button 
                              type="button"
                              onClick={() => {
                                setEditingAccount(u);
                                setEditAccName(u.displayName || "");
                                setEditAccEmail(u.email || "");
                                setEditAccRole(u.role || "user");
                                setEditAccPass("");
                                setEditAccKey(u.recoveryKey || "");
                              }} 
                              style={{ color: "#818cf8", border: "1px solid rgba(99, 102, 241, 0.3)", background: "rgba(99, 102, 241, 0.1)", borderRadius: "6px", padding: "3px 8px", cursor: "pointer", fontSize: '0.7rem', fontWeight: '600' }}
                            >
                              Edit
                            </button>
                          )}
                          {u.id !== currentUser.id && isAdmin && (
                            <button onClick={() => handleDeleteSubUser(u.id)} title="Remove account" style={{ color: "#ef4444", border: "none", background: "rgba(239, 68, 68, 0.12)", borderRadius: "50%", width: "22px", height: "22px", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: '0.68rem', fontWeight: '700', padding: 0 }}>✕</button>
                          )}
                        </div>
                      </div>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}

              {/* Branding Assets - Only Admins can update branding */}
              {isAdmin && (
                <section className="theme-card" style={{ padding: "1.6rem", borderRadius: "16px", border: "1px solid var(--admin-border)", background: "var(--admin-card)" }}>
                  <h2 style={{ margin: "0 0 0.3rem 0", fontSize: "1.1rem", fontWeight: "700" }}>Site Branding</h2>
                  <p style={{ margin: "0 0 1.1rem 0", fontSize: "0.84rem", color: "var(--admin-text-muted)" }}>Update storefront logo, payment QR, and hero banner.</p>
                  <div className="settings-branding-grid">
                    <div className="settings-upload-tile">
                      <label>Update Logo</label>
                      <input type="file" onChange={handleUploadLogo} accept="image/*" />
                    </div>
                    <div className="settings-upload-tile">
                      <label>Update Payment QR</label>
                      <input type="file" onChange={handleUploadQR} accept="image/*" />
                    </div>
                    <div className="settings-upload-tile settings-upload-wide">
                      <label>Update Hero Image</label>
                      <input type="file" onChange={handleUploadHero} accept="image/*" />
                    </div>
                  </div>
                </section>
              )}

              </div>

              {/* Danger Zone (Red Zone) - Super Admin Only */}
              {(isSuperAdmin || currentUser?.role === 'superadmin') && (
                <section
                  style={{
                    gridColumn: "1 / -1",
                    padding: "1.6rem",
                    borderRadius: "16px",
                    border: "1px solid rgba(239, 68, 68, 0.45)",
                    background: "rgba(239, 68, 68, 0.06)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "1.25rem",
                  }}
                >
                  <div style={{ maxWidth: "640px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.45rem", flexWrap: "wrap" }}>
                      <span style={{ fontSize: "0.68rem", fontWeight: "800", letterSpacing: "0.08em", textTransform: "uppercase", padding: "2px 8px", borderRadius: "999px", background: "rgba(239, 68, 68, 0.18)", color: "#ef4444" }}>
                        Danger Zone
                      </span>
                      <h2 style={{ margin: 0, fontSize: "1.08rem", fontWeight: "700", color: "#ef4444" }}>
                        Clear All Transactions
                      </h2>
                    </div>
                    <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--admin-text-muted)", lineHeight: 1.55 }}>
                      सबै <strong>Orders, Receipts, Daybook/Expenses, Returns, र Notifications</strong> स्थायी रूपमा delete गरेर हिसाब <strong>NPR 0</strong> बाट सुरु गर्छ। वेबसाइटका <strong>Products, Photos, Categories, र Stock</strong> सुरक्षित रहन्छन्।
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setResetConfirmText("");
                      setShowResetModal(true);
                    }}
                    disabled={isResettingTransactions}
                    style={{
                      padding: "0.78rem 1.35rem",
                      borderRadius: "10px",
                      background: "#ef4444",
                      color: "white",
                      border: "none",
                      fontSize: "0.85rem",
                      fontWeight: "700",
                      cursor: isResettingTransactions ? "wait" : "pointer",
                      boxShadow: "0 6px 18px rgba(239, 68, 68, 0.28)",
                      opacity: isResettingTransactions ? 0.65 : 1,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {isResettingTransactions ? "Clearing..." : "Reset All Transactions"}
                  </button>
                </section>
              )}
            </div>
          )}
        </div>

        <footer style={{ marginTop: '4rem', padding: '2rem 0', textAlign: 'center', borderTop: '1px solid var(--admin-border)', color: 'var(--admin-text-muted)', fontSize: '0.8rem', opacity: 0.6 }}>
          <p>&copy; {new Date().getFullYear()} THE MEATLY • Cold Store Edition</p>
          <p style={{ marginTop: '0.5rem' }}>Premium Women's Fashion Admin</p>
        </footer>
      </main>

      <PrintableBill printingOrders={printingOrders} />

      {/* Refill Stock Modal */}
      {refillingProduct && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.8)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ background: 'var(--admin-card)', padding: '2rem', borderRadius: '16px', maxWidth: '520px', width: '100%', maxHeight: '90vh', overflowY: 'auto', border: '1px solid var(--admin-border)', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)' }}>
            <h2 style={{ marginBottom: '0.35rem', color: 'var(--admin-text)' }}>Edit &amp; Refill Product</h2>
            <p style={{ color: 'var(--admin-text-muted)', marginBottom: '1.25rem', fontSize: '0.9rem' }}>Update details &amp; stock levels for <strong>{refillingProduct.name}</strong></p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', marginBottom: '1.25rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 'bold', marginBottom: '0.35rem', color: 'var(--admin-text-muted)' }}>Product Name</label>
                  <input
                    type="text"
                    value={refillName}
                    onChange={(e) => setRefillName(e.target.value)}
                    style={{ width: '100%', padding: '0.7rem 0.85rem', background: 'var(--admin-bg)', color: 'var(--admin-text)', border: '1px solid var(--admin-border)', borderRadius: '8px', fontSize: '0.88rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 'bold', marginBottom: '0.35rem', color: 'var(--admin-text-muted)' }}>Category</label>
                  <select
                    value={refillCategory}
                    onChange={(e) => setRefillCategory(e.target.value)}
                    style={{ width: '100%', padding: '0.7rem 0.6rem', background: 'var(--admin-bg)', color: 'var(--admin-text)', border: '1px solid var(--admin-border)', borderRadius: '8px', fontSize: '0.85rem' }}
                  >
                    {categories.length === 0 ? (
                      <>
                        <option value="Meat">Meat</option>
                        <option value="Frozen">Frozen</option>
                        <option value="Dairy">Dairy</option>
                        <option value="Bakery">Bakery</option>
                        <option value="Bulk">Bulk</option>
                      </>
                    ) : (
                      categories.map((c: any) => (
                        <option key={c.id} value={c.name}>{c.name}</option>
                      ))
                    )}
                  </select>
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 'bold', marginBottom: '0.35rem', color: 'var(--admin-text-muted)' }}>Description</label>
                <textarea
                  rows={3}
                  placeholder="Write cut type, weight, freshness, or storage details..."
                  value={refillDescription}
                  onChange={(e) => setRefillDescription(e.target.value)}
                  style={{ width: '100%', padding: '0.7rem 0.85rem', background: 'var(--admin-bg)', color: 'var(--admin-text)', border: '1px solid var(--admin-border)', borderRadius: '8px', fontSize: '0.86rem', resize: 'vertical' }}
                />
              </div>
            </div>

            {['Meat', 'Frozen', 'Dairy', 'Bulk'].includes(refillingProduct.category) ? (
              <>
                <p style={{ fontSize: '0.8rem', color: 'var(--admin-text-muted)', marginBottom: '1rem', textAlign: 'center' }}>
                   Prev Total: <strong>{originalStock}</strong> → New Total: <strong>{Object.values(refillSizes).reduce((sum, qty) => sum + Number(qty || 0), 0)}</strong>
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
                  {Object.keys(refillSizes).sort().map(size => (
                    <div key={size} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <label style={{ fontSize: '0.8rem', fontWeight: 'bold', textAlign: 'center', color: 'var(--admin-text-muted)' }}>{size}</label>
                      <span style={{ fontSize: '0.65rem', color: '#ff9a9e', textAlign: 'center', marginTop: '-0.3rem' }}>Prev: {previousSizes[size] || 0}</span>
                      <input 
                        type="number" 
                        step="any"
                        value={refillSizes[size]} 
                        onChange={(e) => setRefillSizes(prev => ({ ...prev, [size]: e.target.value }))}
                        style={{ padding: '0.8rem', textAlign: 'center', background: 'var(--admin-bg)', color: 'var(--admin-text)', border: '1px solid var(--admin-border)', borderRadius: '8px' }}
                      />
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div style={{ marginBottom: '2rem' }}>
                <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 'bold', marginBottom: '0.5rem', color: 'var(--admin-text-muted)' }}>
                  General Stock Quantity (Prev: {originalStock})
                </label>
                <input 
                  type="number" 
                  step="any"
                  value={refillingProduct.stock} 
                  onChange={(e) => setRefillingProduct({ ...refillingProduct, stock: Number(e.target.value) })}
                  style={{ width: '100%', padding: '1rem', background: 'var(--admin-bg)', color: 'var(--admin-text)', border: '1px solid var(--admin-border)', borderRadius: '8px', fontSize: '1.2rem', fontWeight: 'bold' }}
                />
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: isAdmin ? '1fr 1fr' : '1fr', gap: '1.5rem', marginBottom: '2rem' }}>
              {isAdmin && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 'bold', marginBottom: '0.5rem', color: 'var(--admin-text-muted)' }}>New Unit Cost (NPR)</label>
                  <input 
                    type="number" 
                    value={refillCost} 
                    onChange={(e) => setRefillCost(e.target.value)}
                    style={{ width: '100%', padding: '0.8rem', background: 'var(--admin-bg)', color: 'var(--admin-text)', border: '1px solid var(--admin-border)', borderRadius: '8px' }}
                  />
                </div>
              )}
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 'bold', marginBottom: '0.5rem', color: 'var(--admin-text-muted)' }}>New Selling Price (NPR)</label>
                <input 
                  type="number" 
                  value={refillPrice} 
                  onChange={(e) => setRefillPrice(e.target.value)}
                  style={{ width: '100%', padding: '0.8rem', background: 'var(--admin-bg)', color: 'var(--admin-text)', border: '1px solid var(--admin-border)', borderRadius: '8px' }}
                />
              </div>
            </div>

            {/* Photos & Visibility Quick Controls */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1.5rem' }}>
              <button
                type="button"
                onClick={() => setGalleryProduct(refillingProduct)}
                style={{
                  padding: '0.75rem',
                  borderRadius: '10px',
                  background: 'rgba(236, 72, 153, 0.12)',
                  color: '#ec4899',
                  border: '1px solid rgba(236, 72, 153, 0.35)',
                  fontWeight: '700',
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                }}
              >
                📸 Manage Photos
              </button>
              <button
                type="button"
                onClick={() => setRefillHidden((prev) => !prev)}
                style={{
                  padding: '0.75rem',
                  borderRadius: '10px',
                  background: refillHidden ? 'rgba(245, 158, 11, 0.16)' : 'rgba(16, 185, 129, 0.12)',
                  color: refillHidden ? '#f59e0b' : '#10b981',
                  border: `1px solid ${refillHidden ? 'rgba(245, 158, 11, 0.4)' : 'rgba(16, 185, 129, 0.35)'}`,
                  fontWeight: '700',
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                }}
              >
                {refillHidden ? '🔒 Hidden on Site' : '👁️ Live on Site'}
              </button>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    const idToDelete = refillingProduct.id;
                    setRefillingProduct(null);
                    handleDelete(idToDelete);
                  }}
                  style={{ padding: '0.9rem 1rem', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#ef4444', cursor: 'pointer', fontWeight: '700', fontSize: '0.82rem' }}
                  title="Delete Product"
                >
                  🗑️ Delete
                </button>
              )}
              <button 
                onClick={() => setRefillingProduct(null)}
                style={{ flex: 1, padding: '0.9rem', borderRadius: '10px', background: 'transparent', border: '1px solid var(--admin-border)', color: 'var(--admin-text)', cursor: 'pointer', fontWeight: 'bold' }}
              >
                Cancel
              </button>
              <button 
                onClick={handleSaveRefill}
                style={{ flex: 2, padding: '0.9rem', borderRadius: '10px', background: '#6366f1', border: 'none', color: 'white', cursor: 'pointer', fontWeight: 'bold' }}
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Danger Zone: Reset All Transactions Confirmation Modal */}
      {showResetModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.8)', backdropFilter: 'blur(5px)', zIndex: 10080, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ background: 'var(--admin-card)', color: 'var(--admin-text)', border: '1px solid rgba(239, 68, 68, 0.5)', borderRadius: '18px', width: '100%', maxWidth: '430px', padding: '1.6rem', boxShadow: '0 24px 60px rgba(0,0,0,0.45)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.85rem' }}>
              <div>
                <span style={{ fontSize: '0.68rem', fontWeight: '800', letterSpacing: '0.08em', textTransform: 'uppercase', color: '#ef4444' }}>Danger Zone</span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '1.15rem', fontWeight: '700' }}>Reset All Transactions?</h3>
              </div>
              <button type="button" onClick={() => setShowResetModal(false)} style={{ background: 'transparent', border: 'none', color: 'var(--admin-text-muted)', fontSize: '1.15rem', cursor: 'pointer' }}>✕</button>
            </div>

            <div style={{ padding: '0.85rem 1rem', borderRadius: '12px', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.25)', fontSize: '0.83rem', color: 'var(--admin-text)', lineHeight: 1.55, marginBottom: '1.1rem' }}>
              यो action फिर्ता गर्न मिल्दैन। यसले सबै <strong>Orders, Receipts, Expenses/Daybook, Returns, र Notifications</strong> delete गर्नेछ।<br />
              <span style={{ color: '#10b981', fontWeight: '600' }}>Products, Photos, Categories, र Stock सुरक्षित रहन्छन्।</span>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (resetConfirmText.trim() !== 'RESET') return;
                setIsResettingTransactions(true);
                try {
                  const res = await fetch('/api/admin/reset-transactions', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email: currentUser?.email, confirmText: 'RESET' }),
                  });
                  const data = await res.json();
                  if (res.ok && data.success) {
                    setShowResetModal(false);
                    setResetConfirmText('');
                    const receiptInfo = typeof data.clearedReceipts === 'number'
                      ? ` (${data.clearedReceipts} receipt${data.clearedReceipts === 1 ? '' : 's'} removed)`
                      : '';
                    alert(`All transactions cleared${receiptInfo}! Starting fresh from NPR 0.`);
                    await fetchAllData();
                  } else {
                    alert('Failed to clear transactions: ' + (data.error || 'Unknown error'));
                  }
                } catch {
                  alert('Error clearing transactions.');
                } finally {
                  setIsResettingTransactions(false);
                }
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}
            >
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '600', color: 'var(--admin-text-muted)', marginBottom: '0.35rem' }}>
                  Confirm गर्न तल <strong style={{ color: '#ef4444' }}>RESET</strong> टाइप गर्नुहोस्:
                </label>
                <input
                  type="text"
                  placeholder="RESET"
                  value={resetConfirmText}
                  onChange={(e) => setResetConfirmText(e.target.value)}
                  autoFocus
                  style={{ width: '100%', padding: '0.75rem 0.9rem', borderRadius: '10px', border: '1px solid rgba(239, 68, 68, 0.45)', background: 'var(--admin-bg)', color: 'var(--admin-text)', fontSize: '0.92rem', fontWeight: '700', letterSpacing: '0.08em' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button type="button" onClick={() => setShowResetModal(false)} style={{ flex: 1, padding: '0.8rem', borderRadius: '10px', border: '1px solid var(--admin-border)', background: 'transparent', color: 'var(--admin-text)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                <button
                  type="submit"
                  disabled={resetConfirmText.trim() !== 'RESET' || isResettingTransactions}
                  style={{
                    flex: 2,
                    padding: '0.8rem',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#ef4444',
                    color: 'white',
                    fontWeight: '700',
                    cursor: (resetConfirmText.trim() !== 'RESET' || isResettingTransactions) ? 'not-allowed' : 'pointer',
                    opacity: (resetConfirmText.trim() !== 'RESET' || isResettingTransactions) ? 0.45 : 1,
                  }}
                >
                  {isResettingTransactions ? 'Clearing...' : 'Permanently Reset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Standard Supplier Payment / Settlement Modal */}
      {settleModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.78)', backdropFilter: 'blur(5px)', zIndex: 10075, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ background: 'var(--admin-card)', color: 'var(--admin-text)', border: '1px solid var(--admin-border)', borderRadius: '18px', width: '100%', maxWidth: '430px', padding: '1.6rem', boxShadow: '0 24px 60px rgba(0,0,0,0.45)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.12rem', fontWeight: '700' }}>Supplier Payment Settlement</h3>
                <p style={{ margin: '3px 0 0 0', fontSize: '0.82rem', color: 'var(--admin-text-muted)' }}>
                  Creditor: <strong style={{ color: 'var(--admin-text)' }}>{settleModal.supplierName}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setSettleModal(null)} style={{ background: 'transparent', border: 'none', color: 'var(--admin-text-muted)', fontSize: '1.15rem', cursor: 'pointer' }}>✕</button>
            </div>

            <div style={{ padding: '0.85rem 1rem', borderRadius: '12px', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.28)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.15rem' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: '600', color: '#f87171', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Outstanding Balance</span>
              <strong style={{ fontSize: '1.1rem', fontWeight: '800', color: '#ef4444' }}>NPR {settleModal.outstanding.toLocaleString()}</strong>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const settleAmt = parseFloat(settleAmtInput);
                if (isNaN(settleAmt) || settleAmt <= 0) {
                  alert("Please enter a valid positive amount.");
                  return;
                }
                if (settleAmt > settleModal.outstanding) {
                  alert(`Cannot settle more than outstanding balance (NPR ${settleModal.outstanding.toLocaleString()}).`);
                  return;
                }
                setIsSettling(true);
                try {
                  const res = await fetch('/api/expenses', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      amount: settleAmt,
                      type: "EXPENSE",
                      category: "Supplier Purchase Settlement",
                      description: `💵 Khata Settlement to ${settleModal.supplierName} | Settled ${settleAmt === settleModal.outstanding ? 'full' : 'partial'} credit [Mode: ${settlePayMode}]${settleNoteInput.trim() ? ` | Ref: ${settleNoteInput.trim()}` : ''}`,
                      date: new Date().toISOString()
                    })
                  });
                  if (!res.ok) throw new Error("Settlement failed");
                  setSettleModal(null);
                  fetchExpenses();
                } catch (err: any) {
                  alert(err.message || "Settlement failed.");
                } finally {
                  setIsSettling(false);
                }
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                  <label style={{ fontSize: '0.76rem', fontWeight: '600', color: 'var(--admin-text-muted)' }}>Settlement Amount (NPR) *</label>
                  <div style={{ display: 'flex', gap: '0.35rem' }}>
                    <button type="button" onClick={() => setSettleAmtInput(Math.round(settleModal.outstanding / 2).toString())} style={{ fontSize: '0.68rem', fontWeight: '600', padding: '2px 7px', borderRadius: '6px', border: '1px solid var(--admin-border)', background: 'var(--admin-bg)', color: 'var(--admin-text)', cursor: 'pointer' }}>50%</button>
                    <button type="button" onClick={() => setSettleAmtInput(settleModal.outstanding.toString())} style={{ fontSize: '0.68rem', fontWeight: '600', padding: '2px 7px', borderRadius: '6px', border: '1px solid rgba(16, 185, 129, 0.4)', background: 'rgba(16, 185, 129, 0.12)', color: '#10b981', cursor: 'pointer' }}>Full</button>
                  </div>
                </div>
                <input
                  type="number"
                  step="any"
                  min="1"
                  max={settleModal.outstanding}
                  value={settleAmtInput}
                  onChange={(e) => setSettleAmtInput(e.target.value)}
                  required
                  style={{ width: '100%', padding: '0.75rem 0.9rem', borderRadius: '10px', border: '1px solid var(--admin-border)', background: 'var(--admin-bg)', color: 'var(--admin-text)', fontSize: '1rem', fontWeight: '700' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '600', color: 'var(--admin-text-muted)', marginBottom: '0.35rem' }}>Payment Mode</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                  {(["CASH", "BANK"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setSettlePayMode(mode)}
                      style={{
                        padding: '0.65rem',
                        borderRadius: '10px',
                        border: settlePayMode === mode ? '2px solid #10b981' : '1px solid var(--admin-border)',
                        background: settlePayMode === mode ? 'rgba(16, 185, 129, 0.12)' : 'var(--admin-bg)',
                        color: settlePayMode === mode ? '#10b981' : 'var(--admin-text)',
                        fontWeight: '700',
                        fontSize: '0.82rem',
                        cursor: 'pointer',
                      }}
                    >
                      {mode === "CASH" ? "💵 Cash" : "🏦 Bank / Transfer"}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '600', color: 'var(--admin-text-muted)', marginBottom: '0.35rem' }}>Reference / Note (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Fonepay Ref #1234, Cheque #09..."
                  value={settleNoteInput}
                  onChange={(e) => setSettleNoteInput(e.target.value)}
                  style={{ width: '100%', padding: '0.7rem 0.9rem', borderRadius: '10px', border: '1px solid var(--admin-border)', background: 'var(--admin-bg)', color: 'var(--admin-text)', fontSize: '0.85rem' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.3rem' }}>
                <button type="button" onClick={() => setSettleModal(null)} style={{ flex: 1, padding: '0.8rem', borderRadius: '10px', border: '1px solid var(--admin-border)', background: 'transparent', color: 'var(--admin-text)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                <button type="submit" disabled={isSettling} style={{ flex: 2, padding: '0.8rem', borderRadius: '10px', border: 'none', background: '#10b981', color: 'white', fontWeight: '700', cursor: isSettling ? 'wait' : 'pointer' }}>
                  {isSettling ? 'Recording...' : 'Confirm Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Active Account Settings Modal */}
      {editingAccount && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.78)', backdropFilter: 'blur(5px)', zIndex: 10070, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ background: 'var(--admin-card)', color: 'var(--admin-text)', border: '1px solid var(--admin-border)', borderRadius: '18px', width: '100%', maxWidth: '440px', padding: '1.6rem', boxShadow: '0 24px 60px rgba(0,0,0,0.45)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '700' }}>Edit Account Settings</h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '0.78rem', color: 'var(--admin-text-muted)' }}>
                  Update role, name, email or password for <strong>{editingAccount.displayName || editingAccount.email}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setEditingAccount(null)} style={{ background: 'transparent', border: 'none', color: 'var(--admin-text-muted)', fontSize: '1.15rem', cursor: 'pointer' }}>✕</button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setIsSavingAccount(true);
                try {
                  const res = await fetch('/api/users', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      id: editingAccount.id,
                      displayName: editAccName.trim(),
                      email: editAccEmail.trim(),
                      role: editAccRole,
                      password: editAccPass.trim() || undefined,
                      recoveryKey: editAccKey.trim() || undefined,
                    }),
                  });
                  const data = await res.json();
                  if (res.ok && data.success) {
                    if (editingAccount.id === currentUser.id) {
                      const updated = { ...currentUser, displayName: editAccName.trim(), email: editAccEmail.trim(), role: editAccRole };
                      setCurrentUser(updated);
                      localStorage.setItem('adminUser', JSON.stringify(updated));
                    }
                    setEditingAccount(null);
                    fetchUsers();
                  } else {
                    alert("Failed to update account: " + (data.error || "Unknown error"));
                  }
                } catch {
                  alert("Error updating account.");
                } finally {
                  setIsSavingAccount(false);
                }
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
            >
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '600', color: 'var(--admin-text-muted)', marginBottom: '0.3rem' }}>Full Name</label>
                <input type="text" value={editAccName} onChange={(e) => setEditAccName(e.target.value)} required style={{ width: '100%', padding: '0.7rem 0.85rem', borderRadius: '10px', border: '1px solid var(--admin-border)', background: 'var(--admin-bg)', color: 'var(--admin-text)', fontSize: '0.86rem' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '600', color: 'var(--admin-text-muted)', marginBottom: '0.3rem' }}>Email Address</label>
                <input type="email" value={editAccEmail} onChange={(e) => setEditAccEmail(e.target.value)} required style={{ width: '100%', padding: '0.7rem 0.85rem', borderRadius: '10px', border: '1px solid var(--admin-border)', background: 'var(--admin-bg)', color: 'var(--admin-text)', fontSize: '0.86rem' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '600', color: 'var(--admin-text-muted)', marginBottom: '0.3rem' }}>Access Role</label>
                <select value={editAccRole} onChange={(e) => setEditAccRole(e.target.value)} style={{ width: '100%', padding: '0.7rem 0.85rem', borderRadius: '10px', border: '1px solid var(--admin-border)', background: 'var(--admin-bg)', color: 'var(--admin-text)', fontSize: '0.86rem' }}>
                  <option value="admin">Administrator (Full Control)</option>
                  <option value="user">Staff (Restricted)</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '600', color: 'var(--admin-text-muted)', marginBottom: '0.3rem' }}>New Password (Optional — leave blank to keep current)</label>
                <input type="password" placeholder="Enter new password" value={editAccPass} onChange={(e) => setEditAccPass(e.target.value)} style={{ width: '100%', padding: '0.7rem 0.85rem', borderRadius: '10px', border: '1px solid var(--admin-border)', background: 'var(--admin-bg)', color: 'var(--admin-text)', fontSize: '0.86rem' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '600', color: 'var(--admin-text-muted)', marginBottom: '0.3rem' }}>Recovery Key</label>
                <input type="text" value={editAccKey} onChange={(e) => setEditAccKey(e.target.value)} style={{ width: '100%', padding: '0.7rem 0.85rem', borderRadius: '10px', border: '1px solid var(--admin-border)', background: 'var(--admin-bg)', color: 'var(--admin-text)', fontSize: '0.86rem' }} />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.4rem' }}>
                <button type="button" onClick={() => setEditingAccount(null)} style={{ flex: 1, padding: '0.75rem', borderRadius: '10px', border: '1px solid var(--admin-border)', background: 'transparent', color: 'var(--admin-text)', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                <button type="submit" disabled={isSavingAccount} style={{ flex: 2, padding: '0.75rem', borderRadius: '10px', border: 'none', background: '#6366f1', color: 'white', fontWeight: '700', cursor: isSavingAccount ? 'wait' : 'pointer' }}>
                  {isSavingAccount ? 'Saving...' : 'Save Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Multi-Image Product Gallery Manager Modal */}
      {galleryProduct && (
        <ProductGalleryManagerModal
          product={galleryProduct}
          onClose={() => setGalleryProduct(null)}
          onSaved={() => fetchProducts()}
        />
      )}

      {/* Site Logo 3:1 Cropper & Header Preview */}
      {logoCropFile && (
        <LogoCropModal
          file={logoCropFile}
          isUploading={isUploadingLogo}
          onCancel={() => {
            if (!isUploadingLogo) setLogoCropFile(null);
          }}
          onConfirm={handleConfirmLogoCrop}
        />
      )}

      {/* Purchases New Product 3:4 Cropper Queue */}
      {purchaseCropQueue.length > 0 && (
        <ImageCropModal
          file={purchaseCropQueue[0]}
          productName={purchaseNewName || "New Product"}
          onCancel={() => setPurchaseCropQueue((prev) => prev.slice(1))}
          onConfirm={(croppedFile) => {
            const previewUrl = URL.createObjectURL(croppedFile);
            setPurchaseNewImages((prev) => [...prev, { file: croppedFile, previewUrl }]);
            setPurchaseCropQueue((prev) => prev.slice(1));
          }}
        />
      )}

      {/* Custom Confirmation Modal */}
      {modalConfig.show && (
        <div className="admin-modal-overlay">
          <div className="admin-modal-content">
            <div className={`modal-icon ${modalConfig.type}`}>
              {modalConfig.type === 'danger' ? '⚠️' : modalConfig.type === 'success' ? '✅' : 'ℹ️'}
            </div>
            <h2>{modalConfig.title}</h2>
            <p>{modalConfig.message}</p>
            <div className="modal-actions">
              <button 
                className="modal-btn-cancel" 
                onClick={() => setModalConfig(prev => ({ ...prev, show: false }))}
              >
                Cancel
              </button>
              <button 
                className={`modal-btn-confirm ${modalConfig.type}`} 
                onClick={modalConfig.action}
              >
                {modalConfig.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
      <PrintableBill printingOrders={printingOrders} />
    </div>
  );
}

const PrintableBill = ({ printingOrders }: { printingOrders: any[] }) => {
  if (printingOrders.length === 0) return null;
  
  return (
    <div className="printable-bill light-theme" style={{ color: '#000000', background: '#ffffff' }}>
      {printingOrders.map((order) => (
        <div key={order.id} className="bill-page" style={{ color: '#000000', background: '#ffffff', padding: '20px', border: 'none' }}>
          <div className="bill-header" style={{ borderBottom: '2px solid black', paddingBottom: '0.6rem', marginBottom: '1rem', textAlign: 'center' }}>
            <h1 style={{ fontSize: '1.8rem', fontWeight: '900', letterSpacing: '0.2em', textTransform: 'uppercase', margin: '0 0 0.1rem 0', color: 'black' }}>THE MEATLY</h1>
            <p style={{ color: 'black', margin: 0, fontSize: '0.8rem' }}>Invoice for Order #{order.id}</p>
          </div>
          <div className="bill-section" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', color: 'black', marginBottom: '1rem' }}>
            <div style={{ color: 'black' }}>
              <p style={{ color: 'black', fontWeight: 'bold', marginBottom: '0.2rem', fontSize: '0.8rem' }}>Bill To:</p>
              <p style={{ fontSize: '1rem', fontWeight: 'bold', color: 'black', margin: '0' }}>{order.name}</p>
              <p style={{ color: 'black', margin: '0.1rem 0', fontSize: '0.8rem' }}>{order.address || "No Address Provided"}</p>
              <p style={{ color: 'black', margin: '0.1rem 0', fontSize: '0.8rem' }}>Phone: {order.phone || "N/A"}</p>
              <p style={{ color: 'black', margin: '0.1rem 0', fontSize: '0.8rem' }}>Email: {order.email || "N/A"}</p>
            </div>
            <div style={{ textAlign: 'right', color: 'black' }}>
              <p style={{ color: 'black', fontWeight: 'bold', marginBottom: '0.2rem', fontSize: '0.8rem' }}>Order Reference:</p>
              <p style={{ fontWeight: 'bold', color: 'black', margin: '0', fontSize: '0.9rem' }}>#{order.id}</p>
              <p style={{ color: 'black', fontWeight: 'bold', marginTop: '0.6rem', marginBottom: '0.2rem', fontSize: '0.8rem' }}>Order Date:</p>
              <p style={{ color: 'black', margin: '0', fontSize: '0.8rem' }}>{new Date(order.date).toLocaleString('en-US', { hour12: true, timeZone: 'Asia/Kathmandu' })} ({new NepaliDate(new Date(order.date)).format('DD MMMM YYYY')} BS)</p>
              <p style={{ color: 'black', marginTop: '0.3rem', fontSize: '0.8rem' }}><strong>Status:</strong> {order.status || 'Verified'}</p>
            </div>
          </div>
          <table className="bill-table" style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid black', color: 'black' }}>
            <thead>
              <tr style={{ background: '#f0f0f0' }}>
                <th style={{ border: '1px solid black', padding: '6px', textAlign: 'left', color: 'black', fontSize: '0.75rem' }}>Description</th>
                <th style={{ border: '1px solid black', padding: '6px', textAlign: 'left', color: 'black', fontSize: '0.75rem' }}>Qty</th>
                <th style={{ border: '1px solid black', padding: '6px', textAlign: 'left', color: 'black', fontSize: '0.75rem' }}>Unit Price</th>
                <th style={{ border: '1px solid black', padding: '6px', textAlign: 'left', color: 'black', fontSize: '0.75rem' }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {(order.rawItems || order.items || []).map((item: any, i: number) => (
                <tr key={i}>
                  <td style={{ border: '1px solid black', padding: '6px', color: 'black', fontSize: '0.75rem' }}>{item.name}</td>
                  <td style={{ border: '1px solid black', padding: '6px', color: 'black', fontSize: '0.75rem' }}>{item.quantity || 1}</td>
                  <td style={{ border: '1px solid black', padding: '6px', color: 'black', fontSize: '0.75rem' }}>NPR {item.price}</td>
                  <td style={{ border: '1px solid black', padding: '6px', color: 'black', fontSize: '0.75rem' }}>NPR {Number(item.price) * Number(item.quantity || 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="bill-total" style={{ marginTop: '1rem', paddingTop: '0.8rem', borderTop: '1px solid black' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 'normal', color: '#666', marginBottom: '8px' }}>
              Thank you for choosing THE MEATLY. We appreciate your business!
            </div>
            <div style={{ fontSize: '0.8rem', color: '#000', textAlign: 'right' }}>
              Total Items: {(order.rawItems || order.items || []).reduce((acc: number, item: any) => acc + (item.quantity || 1), 0)}
            </div>

            {order.discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '2rem', marginTop: '4px', fontSize: '0.85rem' }}>
                <span style={{ color: '#666' }}>Standard Subtotal:</span>
                <span style={{ color: '#000' }}>NPR {Number(order.total) + Number(order.discount)}</span>
              </div>
            )}
            
            {order.discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '2rem', marginTop: '2px', fontSize: '0.85rem', color: '#dc2626', fontWeight: 'bold' }}>
                <span>Discount:</span>
                <span>- NPR {order.discount}</span>
              </div>
            )}

            <div className="bill-total-amount" style={{ fontSize: '1.3rem', fontWeight: '900', color: 'black', textAlign: 'right', marginTop: '0.4rem', borderTop: order.discount > 0 ? '1px solid #eee' : 'none', paddingTop: order.discount > 0 ? '4px' : '0' }}>
              GRAND TOTAL: NPR {order.total}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
