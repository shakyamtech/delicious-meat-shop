"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import NepaliDate from "nepali-date-converter";
import "../admin.css";
import AdminProfileDropdown from "../AdminProfileDropdown";

export default function AccountDashboard({ embedded = false }: { embedded?: boolean }) {
  const [activeTab, setActiveTab] = useState("DAYBOOK");
  const hasRestoredTabRef = useRef(false);

  // Restore active accounting tab from URL query (?subtab=... when embedded, ?tab=... when standalone)
  useEffect(() => {
    const validTabs = ["DAYBOOK", "P&L", "BALANCE_SHEET", "STOCK", "RETURNS"];
    const params = new URLSearchParams(window.location.search);
    const urlTab = params.get(embedded ? "subtab" : "tab");
    if (urlTab && validTabs.includes(urlTab) && urlTab !== "DAYBOOK") {
      setActiveTab(urlTab);
      return;
    }
    hasRestoredTabRef.current = true;
  }, [embedded]);

  // Keep URL query synced with activeTab so refresh stays on the same tab
  useEffect(() => {
    const paramKey = embedded ? "subtab" : "tab";
    if (!hasRestoredTabRef.current) {
      const urlTab = new URLSearchParams(window.location.search).get(paramKey);
      if (urlTab && activeTab === urlTab) {
        hasRestoredTabRef.current = true;
      }
      return;
    }
    const params = new URLSearchParams(window.location.search);
    if (embedded) {
      params.set("tab", "accounting");
      if (activeTab === "DAYBOOK") {
        params.delete("subtab");
      } else {
        params.set("subtab", activeTab);
      }
    } else {
      if (activeTab === "DAYBOOK") {
        params.delete("tab");
      } else {
        params.set("tab", activeTab);
      }
    }
    const qs = params.toString();
    const targetUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl !== targetUrl) {
      window.history.replaceState({}, "", targetUrl);
    }
  }, [activeTab, embedded]);
  const [orders, setOrders] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [isMounted, setIsMounted] = useState(false);
  const [returnRequests, setReturnRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const router = useRouter();
  const [themeMode, setThemeMode] = useState<"light" | "dark" | "auto">("auto");
  const [effectiveTheme, setEffectiveTheme] = useState<"light" | "dark">("light");
  const [printingOrders, setPrintingOrders] = useState<any[]>([]);

  // Daybook Ledger Date & Search Filters
  const [ledgerDateFilter, setLedgerDateFilter] = useState("");
  const [ledgerSearchTerm, setLedgerSearchTerm] = useState("");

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

  const handlePrintOffline = (e: any) => {
    // Parse ALL products from description: "Item A (x1), Item B (x2) Name | Phone [PID:41] [PID:42]"
    const pidMatches = Array.from(e.description.matchAll(/\[PID:(\d+)\]/g)) as any[];
    const qtyMatches = Array.from(e.description.matchAll(/\(x(\d+)\)/g)) as any[];
    const discMatch = e.description.match(/\[DISC:(\d+)\]/);
    const discount = discMatch ? Number(discMatch[1]) : 0;
    
    let items: any[] = [];
    
    if (pidMatches.length > 0) {
      pidMatches.forEach((match: any, index: number) => {
        const pid = match[1];
        const qty = qtyMatches[index] ? Number(qtyMatches[index][1]) : 1;
        const product = products.find(p => p.id.toString() === pid);
        if (product) {
          items.push({
            name: product.name,
            quantity: qty,
            price: product.price
          });
        }
      });
    } else {
      // Fallback for single item legacy format
      const qtyMatch = e.description.match(/\(x(\d+)\)/);
      const qty = qtyMatch ? Number(qtyMatch[1]) : 1;
      const cleanDesc = e.description.replace(/^Offline Sale:\s*/i, '').split('[PID:')[0].trim();
      const legacyItemName = cleanDesc.split('|')[0].split('(x')[0].trim();
      
      items.push({
        name: legacyItemName || "Product",
        quantity: qty,
        price: (Number(e.amount) + discount) / qty
      });
    }
    
    // Improved Parsing: Extract customer name from multi-item description
    let customerName = "Walk-in Customer";
    const cleanDescForName = e.description.replace(/^Offline Sale:\s*/i, '').split('[PID:')[0].trim();
    const beforePipe = cleanDescForName.split('|')[0].trim();
    
    const lastBracketIdx = beforePipe.lastIndexOf(')');
    if (lastBracketIdx !== -1) {
        const potentialName = beforePipe.substring(lastBracketIdx + 1).trim();
        if (potentialName) customerName = potentialName;
    } else {
        // Fallback for legacy
        const firstPid = pidMatches[0] ? pidMatches[0][1] : null;
        const firstProd = firstPid ? products.find(p => p.id.toString() === firstPid) : null;
        let descPart = beforePipe.split('(x')[0].trim();
        if (firstProd && descPart.toLowerCase().startsWith(firstProd.name.toLowerCase())) {
            customerName = descPart.substring(firstProd.name.length).trim() || "Walk-in Customer";
        } else if (descPart) {
            customerName = descPart;
        }
    }
    
    const simulatedOrder = {
      id: `ACC-${e.id.toString().substring(0, 8)}`,
      name: customerName,
      address: "In-Store Purchase",
      phone: "9851180556", // Shop contact
      email: "themeatly@gmail.com",
      date: e.date,
      status: "PAID (OFFLINE)",
      total: e.amount,
      discount: discount, // Added discount field
      rawItems: items
    };

    setPrintingOrders([simulatedOrder]);
    setTimeout(() => {
      window.print();
      setPrintingOrders([]);
    }, 500);
  };

  useEffect(() => {
    const savedUser = localStorage.getItem('adminUser');
    if (savedUser) {
      const u = JSON.parse(savedUser);
      // Allow Admin, Super Admin, and Staff to enter. 
      // User role is restricted if they are not staff/admin.
      if (u.role === 'admin' || u.role === 'superadmin' || u.role === 'staff' || u.role === 'user' || u.email === 'shakya.mahes@gmail.com') {
        setCurrentUser(u);
        setIsAuthChecking(false);
      } else {
        alert("Access Denied: You do not have permission to view the Accounting Suite.");
        router.push("/admin");
      }
    } else {
      router.push("/admin");
    }

    const savedMode = localStorage.getItem('adminThemeMode') as "light" | "dark" | "auto";
    if (savedMode) setThemeMode(savedMode);
  }, [router]);

  useEffect(() => {
    if (themeMode === "auto") {
      const hour = new Date().getHours();
      setEffectiveTheme(hour >= 18 || hour < 6 ? "dark" : "light");
    } else {
      setEffectiveTheme(themeMode);
    }
  }, [themeMode]);

  const isSuperAdmin = currentUser?.email === 'shakya.mahes@gmail.com' || currentUser?.role === 'superadmin';
  const isAdmin = currentUser?.role === 'admin' || isSuperAdmin;

  const [expType, setExpType] = useState("INCOME");
  const [expCategory, setExpCategory] = useState("Offline Sale");
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expDiscount, setExpDiscount] = useState("");
  const [showAddEntryModal, setShowAddEntryModal] = useState(false);
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<"ALL" | "INCOME" | "EXPENSE">("ALL");
  const [settleSupplierName, setSettleSupplierName] = useState("");
  const [settlePayMode, setSettlePayMode] = useState<"CASH" | "BANK">("CASH");
  const [expDiscountType, setExpDiscountType] = useState<"NPR" | "%">("NPR");
  const [offlineProductId, setOfflineProductId] = useState("");
  const [offlineQty, setOfflineQty] = useState("1");
  const [offlineCustomerName, setOfflineCustomerName] = useState("");
  const [offlineCustomerPhone, setOfflineCustomerPhone] = useState("");
  const [offlineCart, setOfflineCart] = useState<any[]>([]);
  const [salesSearch, setSalesSearch] = useState("");
  const [stockSearch, setStockSearch] = useState("");
  const [salesTypeFilter, setSalesTypeFilter] = useState("ALL");
  const [shouldUpdateStock, setShouldUpdateStock] = useState(true);

  // Edit Expense State
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [editExpType, setEditExpType] = useState("EXPENSE");
  const [editExpCategory, setEditExpCategory] = useState("");
  const [editExpDesc, setEditExpDesc] = useState("");
  const [editExpAmount, setEditExpAmount] = useState("");

  // Returns Form State
  const [retProductId, setRetProductId] = useState("");
  const [retQty, setRetQty] = useState("1");
  const [retAmount, setRetAmount] = useState("");
  const [retNote, setRetNote] = useState("");
  const [retLoading, setRetLoading] = useState(false);
  const [cleanupPhone, setCleanupPhone] = useState("");
  const [approvingReqId, setApprovingReqId] = useState<string | null>(null);
  const [tempRefundAmt, setTempRefundAmt] = useState("");

  // Sync Final Amount based on Discount
  useEffect(() => {
    if (expCategory !== "Offline Sale") return;
    const cartTotal = offlineCart.reduce((sum, i) => sum + (i.price * i.quantity), 0);
    if (cartTotal === 0) return;

    if (expDiscount) {
      const discStr = expDiscount.toString().trim();
      const isPercent = discStr.endsWith("%");
      const discVal = Number(discStr.replace("%", ""));

      if (isNaN(discVal)) return;

      if (isPercent) {
        const calculatedAmount = cartTotal * (1 - discVal / 100);
        setExpAmount(Math.round(calculatedAmount).toString());
      } else {
        const calculatedAmount = cartTotal - discVal;
        setExpAmount(calculatedAmount.toString());
      }
    } else if (!expAmount || expAmount === "0") {
      setExpAmount(cartTotal.toString());
    }
  }, [expDiscount, expDiscountType, offlineCart, expCategory]);

  useEffect(() => {
    setIsMounted(true);
    fetchData();
    
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo(0, 0);
  }, []);

  const CACHE_KEY = "meatly_accounting_cache_v1";

  const fetchData = async (silent = false) => {
    let hydratedFromCache = false;
    if (!silent && typeof window !== "undefined") {
      try {
        const cached = sessionStorage.getItem(CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed.orders)) setOrders(parsed.orders);
          if (Array.isArray(parsed.products)) setProducts(parsed.products);
          if (Array.isArray(parsed.expenses)) setExpenses(parsed.expenses);
          if (Array.isArray(parsed.returns)) setReturnRequests(parsed.returns);
          hydratedFromCache = true;
          setLoading(false);
        }
      } catch {}
    }

    if (!hydratedFromCache && !silent && orders.length === 0 && products.length === 0 && expenses.length === 0) {
      setLoading(true);
    }

    try {
      const [resO, resP, resE, resR] = await Promise.all([
        fetch("/api/orders"),
        fetch("/api/products"),
        fetch("/api/expenses"),
        fetch("/api/returns"),
      ]);
      const [dataO, dataP, dataE, dataR] = await Promise.all([
        resO.ok ? resO.json() : Promise.resolve(null),
        resP.ok ? resP.json() : Promise.resolve(null),
        resE.ok ? resE.json() : Promise.resolve(null),
        resR.ok ? resR.json() : Promise.resolve(null),
      ]);

      const nextOrders = Array.isArray(dataO)
        ? dataO.filter((o: any) => o.status === "Verified" || o.status === "Paid & Verified" || !o.status)
        : null;

      if (nextOrders) setOrders(nextOrders);
      if (Array.isArray(dataP)) setProducts(dataP);
      if (Array.isArray(dataE)) setExpenses(dataE);
      if (Array.isArray(dataR)) setReturnRequests(dataR);

      if (typeof window !== "undefined") {
        try {
          sessionStorage.setItem(
            CACHE_KEY,
            JSON.stringify({
              orders: nextOrders ?? orders,
              products: Array.isArray(dataP) ? dataP : products,
              expenses: Array.isArray(dataE) ? dataE : expenses,
              returns: Array.isArray(dataR) ? dataR : returnRequests,
              ts: Date.now(),
            })
          );
        } catch {}
      }
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  const handleReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!retProductId || !retAmount) return;
    setRetLoading(true);
    try {
      const product = products.find((p: any) => p.id.toString() === retProductId);
      if (!product) { alert("Product not found"); setRetLoading(false); return; }
      const qtyNum = Number(retQty);
      if (qtyNum > 50) return alert("❌ Error: Return quantity cannot exceed 50. For larger adjustments, please use the Stock Refill tool.");
      
      const performReturn = async () => {
        setRetLoading(true);
        try {
          const newStock = Number(product.stock) + qtyNum;
          // 1. Restock the product
          const stockRes = await fetch("/api/products", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: retProductId, stock: newStock })
          });
          if (!stockRes.ok) throw new Error("Failed to restock product");

          // 2. Log refund as expense in ledger
          const ledgerRes = await fetch("/api/expenses", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type: "EXPENSE",
              category: "Refund Paid",
              description: `Customer Return: ${product.name} x${retQty}${retNote ? ` — ${retNote}` : ""}${cleanupPhone ? ` (Order Cleaned: ${cleanupPhone})` : ""}`,
              amount: Number(retAmount)
            })
          });
          if (!ledgerRes.ok) throw new Error("Failed to log refund");

          // 3. OPTIONAL CLEANUP: Delete order for this phone
          if (cleanupPhone) {
            const matchingOrder = orders.find((o: any) =>
              o.phone === cleanupPhone ||
              o.customer_phone === cleanupPhone
            );
            if (matchingOrder) {
              await fetch(`/api/orders?id=${matchingOrder.id}`, { method: "DELETE" });
            }
          }

          alert(`✅ Done! ${product.name} restocked (+${retQty} units) and Rs. ${retAmount} logged as Refund Expense.${cleanupPhone ? " Customer history cleaned." : ""}`);
          setRetProductId(""); setRetQty("1"); setRetAmount(""); setRetNote(""); setCleanupPhone("");
          fetchData();
        } catch (err: any) {
          alert("Error: " + err.message);
        }
        setRetLoading(false);
      };

      if (qtyNum > 10) {
        setModalConfig({
          show: true,
          title: "Bulk Return Warning",
          message: `⚠️ You are returning ${qtyNum} units. Are you sure this is correct?`,
          confirmLabel: "Yes, Confirm Return",
          type: 'danger',
          action: () => {
            setModalConfig(prev => ({ ...prev, show: false }));
            performReturn();
          }
        });
        return;
      }
      
      performReturn();
      return;
    } catch (err: any) {
      alert("Error: " + err.message);
      setRetLoading(false);
    }
  };

  const handleApproveReturn = async (req: any) => {
    const refundAmt = Number(tempRefundAmt);
    if (!refundAmt || isNaN(refundAmt)) {
      alert("Please enter a valid refund amount.");
      return;
    }
    if (refundAmt > 100000) return alert("❌ Error: Refund amount seems too high (limit Rs. 100,000 for safety).");
    setRetLoading(true);
    try {
      // Find the product and restock
      const product = products.find((p: any) =>
        p.id.toString() === req.product_id ||
        p.name.toLowerCase().trim() === req.product_name.toLowerCase().trim()
      );
      if (product) {
        const newStock = Number(product.stock) + Number(req.quantity);
        await fetch("/api/products", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: product.id, stock: newStock })
        });
      }
      // Log refund expense
      await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "EXPENSE", category: "Refund Paid",
          description: `Return approved: ${req.product_name} x${req.quantity} — ${req.customer_name} (${req.customer_phone})`,
          amount: refundAmt
        })
      });
      // Mark request as approved
      await fetch("/api/returns", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: req.id, status: "APPROVED" })
      });

      // UPDATE ORDER HISTORY: Mark as returned instead of deleting
      if (req.customer_phone) {
        const matchingOrder = orders.find((o: any) =>
          o.phone === req.customer_phone ||
          (o.customer_phone === req.customer_phone)
        );
        if (matchingOrder) {
          console.log("Updating order to returned:", matchingOrder.id);
          await fetch(`/api/orders`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: matchingOrder.id, status: "Returned" })
          });
        }
      }

      alert(`✅ Approved! ${product ? `Stock updated.` : `(Product not matched — check manually.)`} Rs. ${refundAmt} logged as Refund Expense and order marked as Returned.`);
      setApprovingReqId(null);
      setTempRefundAmt("");
      fetchData();
    } catch (err: any) {
      alert("Error: " + err.message);
    }
    setRetLoading(false);
  };

  const handleRejectReturn = async (id: string) => {
    setModalConfig({
      show: true,
      title: "Reject Return Request",
      message: "Are you sure you want to reject this return request?",
      confirmLabel: "Reject Request",
      type: 'danger',
      action: async () => {
        setModalConfig(prev => ({ ...prev, show: false }));
        const res = await fetch("/api/returns", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status: "REJECTED" })
        });
        if (res.ok) {
          await fetch("/api/notifications", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              timestamp: Date.now(),
              type: 'REJECT',
              message: `Return request ${id} was rejected.`
            })
          });
        }
        fetchData();
      }
    });
  };

  // Update expAmount when cart changes
  useEffect(() => {
    if (offlineCart.length > 0) {
      const total = offlineCart.reduce((sum, i) => sum + (i.price * i.quantity), 0);
      setExpAmount(total.toString());
    }
  }, [offlineCart]);

  // Auto-detect customer name from phone number
  useEffect(() => {
    if (offlineCustomerPhone.length >= 10 && !offlineCustomerName) {
      // 1. Search in Web Orders
      const existingOrder = orders.find(o => o.phone === offlineCustomerPhone || o.customer_phone === offlineCustomerPhone);
      if (existingOrder) {
        setOfflineCustomerName(existingOrder.name || existingOrder.customerName || "");
        return;
      }

      // 2. Search in Offline Sales (parsed from description)
      const existingExpense = expenses.find(e => 
        e.category === "Offline Sale" && 
        e.description.includes(`| ${offlineCustomerPhone}`)
      );
      if (existingExpense) {
        // Extract name: "Offline Sale: Product Name Name | Phone"
        const parts = existingExpense.description.split('|')[0].trim().split('(x')[0].trim();
        // This is still a bit fuzzy, but let's try to get the part after the product name
        // Better yet, just use the same parsing logic we use for the report
        const pidMatch = existingExpense.description.match(/\[PID:(.+?)\]/);
        let pName = "";
        if (pidMatch) {
          const prod = products.find(p => p.id.toString() === pidMatch[1]);
          if (prod) pName = prod.name;
        }
        
        const descPart = parts.replace(/^Offline Sale:\s*/i, '').trim();
        if (pName && descPart.startsWith(pName)) {
          const foundName = descPart.substring(pName.length).trim();
          if (foundName) setOfflineCustomerName(foundName);
        } else {
          setOfflineCustomerName(descPart);
        }
      }
    }
  }, [offlineCustomerPhone, orders, expenses, products, offlineCustomerName]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expAmount) return;
    
    // If it's an offline sale with a cart, we use the cart. 
    // If it's a single product selected, we use that.
    let itemsToProcess = [...offlineCart];
    if (itemsToProcess.length === 0 && offlineProductId) {
      const p = products.find((p: any) => p.id.toString() === offlineProductId);
      if (p) {
        itemsToProcess.push({
          id: offlineProductId,
          name: p.name,
          quantity: Number(offlineQty),
          price: Number(p.price),
          cost: Number(p.cost || 0)
        });
      }
    }

    // Supplier Credit Settlement validation
    const supplierOutstandingMap: { [name: string]: number } = {};
    if (expCategory === "Supplier Purchase Settlement") {
      expenses
        .filter(ex => ex.category === "Supplier Purchase (Credit)" || ex.description?.includes("[Mode: CREDIT]"))
        .forEach(ex => {
          const name = ex.description?.split('|')[0]?.replace('📦 Purchase from', '')?.trim() || 'Unknown Supplier';
          supplierOutstandingMap[name] = (supplierOutstandingMap[name] || 0) + Number(ex.amount);
        });
      expenses
        .filter(ex => ex.category === "Supplier Purchase Settlement")
        .forEach(ex => {
          const name = ex.description?.split('|')[0]?.replace('💵 Khata Settlement to', '')?.trim() || 'Unknown Supplier';
          if (supplierOutstandingMap[name] !== undefined) {
            supplierOutstandingMap[name] -= Number(ex.amount);
          }
        });

      if (!settleSupplierName) {
        alert("Please select a supplier / creditor to settle.");
        return;
      }
      const dueAmt = supplierOutstandingMap[settleSupplierName] || 0;
      const payAmt = Number(expAmount);
      if (isNaN(payAmt) || payAmt <= 0 || payAmt > dueAmt) {
        alert(`Please enter a valid settlement amount between 1 and ${dueAmt.toLocaleString()}.`);
        return;
      }
    }

    if ((expCategory === "Offline Sale" || expCategory === "Refund Paid" || expCategory === "Inventory Damage / Loss") && itemsToProcess.length === 0) {
       alert("Please add at least one product.");
       return;
    }

    // MANDATORY: Customer Name and Phone for Offline Sales
    if (expCategory === "Offline Sale") {
      if (!offlineCustomerName.trim() || !offlineCustomerPhone.trim()) {
        alert("⚠️ Please enter both Customer Name and Phone Number before saving.");
        return;
      }
      if (offlineCustomerPhone.trim().length < 10) {
        alert("⚠️ Please enter a valid 10-digit phone number.");
        return;
      }
    }

    try {
      // 1. Update Stock for ALL items
      for (const item of itemsToProcess) {
        const product = products.find((p: any) => p.id.toString() === item.id.toString());
        if (product) {
          let newStock = Number(product.stock);
          if (expCategory === "Offline Sale" || expCategory === "Inventory Damage / Loss") {
            if (product.stock < item.quantity) {
              alert(`⚠️ Out of Stock for ${product.name}! Only ${product.stock} units remaining.`);
              return;
            }
            newStock -= item.quantity;
          } else if (expCategory === "Refund Paid" && shouldUpdateStock) {
            newStock += item.quantity;
          }

          if (shouldUpdateStock || expCategory === "Offline Sale" || expCategory === "Inventory Damage / Loss") {
            const updateBody: any = { id: item.id, stock: newStock };
            if (expCategory === "Offline Sale") {
              updateBody.salesCount = (Number(product.salesCount) || 0) + item.quantity;
            }

            const stockRes = await fetch("/api/products", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(updateBody)
            });
            if (!stockRes.ok) throw new Error(`Failed to update stock for ${product.name}`);
          }
        }
      }

      // 2. Construct Description & Amount
      let finalDesc = expDesc;
      let totalAmount = Number(expAmount);

      if (expCategory === "Supplier Purchase Settlement") {
        const dueAmt = supplierOutstandingMap[settleSupplierName] || 0;
        const notePart = expDesc.trim() ? ` | Ref: ${expDesc.trim()}` : '';
        finalDesc = `💵 Khata Settlement to ${settleSupplierName} | Settled ${totalAmount === dueAmt ? 'full' : 'partial'} credit [Mode: ${settlePayMode}]${notePart}`;
      }

      if (itemsToProcess.length > 0) {
        // Multi-item description format: "Product A (x1), Product B (x2) Customer Name | Phone [PIDs:1,2]"
        const itemStrings = itemsToProcess.map(i => `${i.name} (x${i.quantity})`);
        const pidStrings = itemsToProcess.map(i => `[PID:${i.id}]`).join(' ');
        
        const customerPart = [offlineCustomerName, offlineCustomerPhone ? `| ${offlineCustomerPhone}` : ""].filter(Boolean).join(" ");
        finalDesc = `${itemStrings.join(", ")} ${customerPart} ${pidStrings}`.trim();
        
        const cartTotal = itemsToProcess.reduce((sum, i) => sum + (i.price * i.quantity), 0);
        
        // Priority logic for totalAmount and discount
        let finalDiscount = 0;
        const discStr = expDiscount.toString().trim();
        const isPercent = discStr.endsWith("%");
        const discVal = Number(discStr.replace("%", ""));
        
        if (!isNaN(discVal)) {
          if (isPercent) finalDiscount = Math.round(cartTotal * (discVal / 100));
          else finalDiscount = discVal;
        }

        let finalTotalAmount = Number(expAmount);

        if (finalDiscount > 0 && !expAmount) {
            // Case: User entered discount but no final amount
            finalTotalAmount = cartTotal - finalDiscount;
        } else if (expAmount && Number(expAmount) < cartTotal && finalDiscount === 0) {
            // Case: User entered final amount (bargain) but no explicit discount
            finalDiscount = cartTotal - Number(expAmount);
        }

        totalAmount = finalTotalAmount || cartTotal;
        
        // Track Discount in description
        if (finalDiscount > 0) {
            finalDesc += ` [DISC:${finalDiscount}]`;
        }
        
        // Ensure "Offline Sale: " prefix for income categories
        if (expCategory === "Offline Sale") finalDesc = `Offline Sale: ${finalDesc}`;
      } else {
        // Fallback for non-product entries
        if (expCategory === "Offline Sale" && offlineCustomerName) {
          finalDesc = `${expDesc} ${offlineCustomerName}`.trim();
        }
        if (expCategory === "Offline Sale" && offlineCustomerPhone) {
          finalDesc = `${finalDesc} | ${offlineCustomerPhone}`;
        }
      }

      // 3. Log Entry
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          type: expType, 
          category: expCategory, 
          description: finalDesc,
          amount: totalAmount 
        })
      });

      // 4. Cleanup Order History (Optional for Refunds)
      if (expCategory === "Refund Paid" && cleanupPhone) {
        try {
          const searchRes = await fetch(`/api/expenses?phone=${cleanupPhone}`);
          const matchingExpenses = await searchRes.json();
          const incomeToDel = matchingExpenses.find((ex: any) => 
            ex.type === 'INCOME' && 
            (ex.category === 'Offline Sale' || ex.category === 'Misc Income')
          );
          if (incomeToDel) {
            await fetch(`/api/expenses?id=${incomeToDel.id}`, { method: 'DELETE' });
          }
        } catch (err) {
          console.error("Cleanup failed:", err);
        }
      }

      if (res.ok) {
        const wasSettlement = expCategory === "Supplier Purchase Settlement";
        setExpDesc(""); setExpAmount(""); setExpDiscount(""); setOfflineProductId(""); setOfflineQty("1"); 
        setOfflineCustomerName(""); setOfflineCustomerPhone(""); setOfflineCart([]); setShouldUpdateStock(true);
        setCleanupPhone("");
        setSettleSupplierName(""); setSettlePayMode("CASH");
        setShowAddEntryModal(false);
        fetchData();
        alert(wasSettlement ? "Supplier credit settlement recorded!" : "Entry added & Stock updated!");
      }
    } catch (err) {
      console.error(err);
      alert("Error adding entry");
    }
  };

  const handleDeleteExpense = async (id: string) => {
    const expense = expenses.find(e => e.id === id);
    if (!expense) return;

    setModalConfig({
      show: true,
      title: "Delete Ledger Entry",
      message: `Are you sure you want to delete this ${expense.type.toLowerCase()}? This will also automatically REVERSE any stock changes associated with this entry.`,
      confirmLabel: "Delete & Reverse Stock",
      type: 'danger',
      action: async () => {
        setModalConfig(prev => ({ ...prev, show: false }));
        try {
          // 1. Check for products to reverse stock
          const pidMatches = Array.from((expense.description || "").matchAll(/\[PID:(.+?)\]/g)) as any[];
          const qtyMatches = Array.from((expense.description || "").matchAll(/\(x(\d+)\)/g)) as any[];

          if (pidMatches.length > 0) {
            for (let i = 0; i < pidMatches.length; i++) {
              const pid = pidMatches[i][1];
              const qty = qtyMatches[i] ? Number(qtyMatches[i][1]) : 1;
              const product = products.find(p => p.id.toString() === pid);
              
              if (product) {
                let newStock = Number(product.stock);
                // REVERSE the logic:
                // If it was a sale/damage (which deducted stock), we ADD it back.
                // If it was a refund (which added stock), we DEDUCT it.
                if (expense.category === "Offline Sale" || expense.category === "Inventory Damage / Loss" || expense.category?.includes("POS Store Sale")) {
                  newStock += qty;
                } else if (expense.category === "Refund Paid" || expense.category?.includes("Supplier Purchase")) {
                  newStock -= Math.min(newStock, qty);
                }

                await fetch("/api/products", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ id: pid, stock: newStock })
                });
              }
            }
          }

          // 2. Delete the expense entry
          const res = await fetch(`/api/expenses?id=${id}`, { method: "DELETE" });
          if (res.ok) {
            fetchData();
          } else {
            alert("Failed to delete expense");
          }
        } catch (err) {
          console.error(err);
          alert("Error reversing stock or deleting entry.");
        }
      }
    });
  };

  const handleUpdateExpense = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/expenses", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, type: editExpType, category: editExpCategory, description: editExpDesc, amount: Number(editExpAmount) })
      });
      if (res.ok) {
        setEditingExpenseId(null);
        fetchData();
      } else {
        alert("Failed to update expense");
      }
    } catch (err) {
      console.error(err);
    }
  };

  if (loading) return (
    <div style={{ minHeight: embedded ? "260px" : "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: embedded ? "transparent" : "#0b1120", color: "#94a3b8", fontSize: "0.95rem", fontWeight: 600 }}>
      Loading Accounting System...
    </div>
  );

  // --- CALCULATION ENGINE ---
  const calculateCOGS = (order: any) => {
    const items = order.rawItems || order.items || [];
    let cogs = 0;
    items.forEach((item: any) => {
      if (typeof item !== 'object') return;
      let cost = item.cost;
      if (cost === undefined || cost === null) {
        // Try finding by ID first, then fallback to name matching for older cart schemas
        const live = products.find(p =>
          p.id?.toString() === item.id?.toString() ||
          (p.name && item.name && p.name.toString().toLowerCase().trim() === item.name.toString().toLowerCase().trim())
        );
        cost = live?.cost || 0;
      }
      cogs += Number(cost);
    });
    return cogs;
  };

  // Helper to format dates in Nepal Time (UTC+5:45) as YYYY-MM-DD
  const toNepalDate = (value?: string | Date) => {
    const d = value ? new Date(value) : new Date();
    if (isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kathmandu",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  };

  // Daybook Math
  const today = toNepalDate();
  const todaysOrders = orders.filter(o => o.date && toNepalDate(o.date) === today);
  const todaysSales = todaysOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);
  const todaysIncomeEntries = expenses.filter(e => e.date && toNepalDate(e.date) === today && e.type === "INCOME").reduce((sum, e) => sum + Number(e.amount), 0);
  const todaysExpensesAmount = expenses.filter(e => 
    e.date && toNepalDate(e.date) === today && 
    e.type !== "INCOME" && 
    e.category !== "Supplier Purchase (Credit)" &&
    !e.description?.includes("[Mode: CREDIT]")
  ).reduce((sum, e) => sum + Number(e.amount), 0);
  const totalDailyInflow = todaysSales + todaysIncomeEntries;

  // P&L Math
  const totalSalesRevenue = orders.reduce((sum, o) => sum + Number(o.total || 0), 0);
  const totalCOGS = orders.reduce((sum, o) => sum + calculateCOGS(o), 0);
  
  // Reverse COGS for Returned Items
  const totalReturnedCOGS = returnRequests.filter(r => r.status === 'APPROVED').reduce((sum, r) => {
    const p = products.find(prod => prod.id?.toString() === r.product_id?.toString() || prod.name === r.product_name);
    return sum + ((Number(p?.cost) || 0) * (Number(r.quantity) || 1));
  }, 0);

  const grossProfit = totalSalesRevenue - totalCOGS + totalReturnedCOGS;

  const totalOtherIncome = expenses.filter(e => e.type === "INCOME").reduce((sum, e) => sum + Number(e.amount), 0);
  const totalOfflineCOGS = expenses
    .filter(e => (e.type === "INCOME" && (e.category === "Offline Sale" || e.category === "POS Store Sale" || e.category === "POS Store Sale (Credit)")) || (e.type === "EXPENSE" && e.category === "Refund Paid"))
    .reduce((sum, e) => {
      const pidMatches = Array.from((e.description || "").matchAll(/\[PID:(.+?)\]/g)) as any[];
      const qtyMatches = Array.from((e.description || "").matchAll(/\(x(\d+)\)/g)) as any[];
      
      let itemCogs = 0;
      if (pidMatches.length > 0) {
        pidMatches.forEach((match: any, index: number) => {
          const pid = match[1];
          const qty = qtyMatches[index] ? Number(qtyMatches[index][1]) : 1;
          const prod = products.find(prod => prod.id?.toString() === pid);
          if (prod) itemCogs += (Number(prod.cost) || 0) * qty;
        });
      } else {
        // Fallback for single-item legacy entries
        const productName = e.description.replace("Offline Sale: ", "").replace("Refund Paid: ", "").split(" (x")[0];
        const p = products.find(prod => prod.name === productName);
        const qtyMatch = e.description.match(/\(x(\d+)\)/);
        const qty = qtyMatch ? Number(qtyMatch[1]) : 1;
        itemCogs = p ? (Number(p.cost) || 0) * qty : 0;
      }
      
      // If it's a refund, we subtract the COGS because the item is back in stock (asset recovered)
      return e.category === "Refund Paid" ? sum - itemCogs : sum + itemCogs;
    }, 0);

  const totalDamageLoss = expenses.filter(e => e.category === "Inventory Damage / Loss").reduce((sum, e) => sum + Number(e.amount), 0);
  const totalRefundsPaid = expenses.filter(e => e.category === "Refund Paid").reduce((sum, e) => sum + Number(e.amount), 0);
  const totalOpEx = expenses.filter(e => 
    e.type !== "INCOME" && 
    e.category !== "Inventory Damage / Loss" && 
    e.category !== "Refund Paid" &&
    e.category !== "Inventory Restock" &&
    !e.category?.includes("Supplier Purchase")
  ).reduce((sum, e) => sum + Number(e.amount), 0);
  const totalOfflineSales = expenses.filter(e => e.type === "INCOME" && (e.category === "Offline Sale" || e.category === "POS Store Sale" || e.category === "POS Store Sale (Credit)")).reduce((sum, e) => sum + Number(e.amount), 0);
  const totalDiscountsProvided = expenses
    .filter(e => e.type === "INCOME" && (e.category === "Offline Sale" || e.category === "POS Store Sale" || e.category === "POS Store Sale (Credit)"))
    .reduce((sum, e) => {
      const discMatch = e.description.match(/\[DISC:(\d+)\]/);
      return sum + (discMatch ? Number(discMatch[1]) : 0);
    }, 0);
  const manualNonSaleIncome = expenses.filter(e => e.type === "INCOME" && e.category !== "Offline Sale" && e.category !== "POS Store Sale" && e.category !== "POS Store Sale (Credit)").reduce((sum, e) => sum + Number(e.amount), 0);

  // Business Profit = (Web Gross Profit) + (Offline Sale Margin) - Operating Expenses - Damage Loss - Refunds
  const salesNetProfit = (grossProfit) + (totalOfflineSales - totalOfflineCOGS) - totalOpEx - totalDamageLoss - totalRefundsPaid;
  // Overall Cash = Sales Profit + Manual Injections (Loans/Capital/Misc Income)
  const overallCashPosition = salesNetProfit + manualNonSaleIncome;

  const netProfit = salesNetProfit; // For the variable used in UI

  // Stock Summary Math
  const inventoryCostValue = products.reduce((sum, p) => sum + (Number(p.stock) * Number(p.cost || 0)), 0);
  const inventoryRetailValue = products.reduce((sum, p) => sum + (Number(p.stock) * Number(p.price || 0)), 0);
  const inventoryUnits = products.reduce((sum, p) => sum + Number(p.stock), 0);
  const totalPendingRefunds = returnRequests.filter(r => r.status === 'PENDING').reduce((sum, r) => {
    if (r.amount) return sum + Number(r.amount);
    const p = products.find(prod => prod.id?.toString() === r.product_id?.toString() || prod.name === r.product_name);
    return sum + ((Number(p?.price) || 0) * (Number(r.quantity) || 1));
  }, 0);
  const creditPurchasesAmount = expenses
    .filter(e => e.category === "Supplier Purchase (Credit)" || e.description?.includes("[Mode: CREDIT]"))
    .reduce((sum, e) => sum + Number(e.amount), 0);
  const creditSettlementsAmount = expenses
    .filter(e => e.category === "Supplier Purchase Settlement")
    .reduce((sum, e) => sum + Number(e.amount), 0);
  const totalSupplierCredit = creditPurchasesAmount - creditSettlementsAmount;
  const totalLiabilities = totalPendingRefunds + totalSupplierCredit;

  if (isAuthChecking) return (
    <div style={{ minHeight: embedded ? "260px" : "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: embedded ? "transparent" : "#0b1120", color: "#94a3b8", fontSize: "0.95rem", fontWeight: 600 }}>
      Verifying Admin Access...
    </div>
  );
  if (!currentUser) return null; // Router will redirect

  if (!isMounted) return (
    <div style={{ minHeight: embedded ? "260px" : "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: embedded ? "transparent" : "#0b1120", color: "#94a3b8", fontSize: "0.95rem", fontWeight: 600 }}>
      Loading Accounting Suite...
    </div>
  );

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
    <div className={embedded ? "accounting-embedded" : `${effectiveTheme}-theme`} style={{ background: embedded ? "transparent" : "var(--admin-bg)", color: "var(--admin-text)", minHeight: embedded ? "auto" : "100vh" }}>
      <div className={embedded ? "" : "admin-container"} style={{ padding: embedded ? "0" : "0 2rem 2rem 2rem", width: "100%", margin: 0 }}>
        {!embedded && (
        <header className="accounting-header">
          <h1 style={{ color: 'var(--admin-text)', margin: 0 }}>The Meatly Accounting Suite</h1>
          <div style={{ display: 'flex', gap: '0.8rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <button 
              onClick={() => router.push("/admin")}
              className="action-btn back-btn" 
              style={{ 
                background: "var(--admin-sidebar)", 
                color: "white", 
                fontSize: "0.8rem",
                display: "flex",
                alignItems: "center",
                gap: "0.4rem",
                position: "relative",
                zIndex: 10001
              }}
            >
              &larr; Back
            </button>
            <AdminProfileDropdown
              currentUser={currentUser}
              setCurrentUser={setCurrentUser}
              themeMode={themeMode}
              setThemeMode={setThemeMode}
              onLogout={() => {
                localStorage.removeItem("adminUser");
                setCurrentUser(null);
                router.push("/admin");
              }}
              onConfirmDeleteUser={(user, onConfirm) => {
                setModalConfig({
                  show: true,
                  title: "Remove Staff Member",
                  message: `Are you sure you want to remove ${user?.displayName || user?.email || "this user"}? They will lose all access to the admin suite.`,
                  confirmLabel: "Remove User",
                  type: "danger",
                  action: async () => {
                    setModalConfig((prev) => ({ ...prev, show: false }));
                    await onConfirm();
                  },
                });
              }}
            />
          </div>
        </header>
        )}

      <div className="accounting-tabs" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
          {["DAYBOOK", "P&L", "BALANCE_SHEET", "STOCK", "RETURNS"].filter(tab => isAdmin || tab === "DAYBOOK" || tab === "STOCK" || tab === "RETURNS").map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                padding: "0.62rem 1.05rem",
                background: activeTab === tab ? (tab === "RETURNS" ? "#dc2626" : "#6366f1") : "var(--admin-card)",
                color: activeTab === tab ? "#ffffff" : (tab === "RETURNS" ? "#f87171" : "var(--admin-text)"),
                border: `1px solid ${activeTab === tab ? (tab === "RETURNS" ? "#dc2626" : "#6366f1") : (tab === "RETURNS" ? "rgba(239, 68, 68, 0.4)" : "var(--admin-border)")}`,
                fontWeight: "700",
                cursor: "pointer",
                borderRadius: "10px",
                fontSize: "0.76rem",
                letterSpacing: "0.03em",
                flexShrink: 0,
                transition: "all 0.15s ease"
              }}
            >
              {tab === "RETURNS" ? "↩ RETURNS" : tab.replace("_", " ")}
            </button>
          ))}
        </div>
        {activeTab === "DAYBOOK" && (
          <button
            type="button"
            onClick={() => setShowAddEntryModal(true)}
            style={{
              padding: "0.65rem 1.2rem",
              background: "#6366f1",
              color: "#ffffff",
              border: "none",
              borderRadius: "10px",
              fontSize: "0.8rem",
              fontWeight: "700",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "0.4rem",
              boxShadow: "0 4px 14px rgba(99, 102, 241, 0.35)",
              whiteSpace: "nowrap",
              flexShrink: 0
            }}
          >
            + Add Entry
          </button>
        )}
      </div>

      {activeTab === "DAYBOOK" && (() => {
        const combinedLedger = [
          ...expenses.map(e => ({ ...e, source: 'expense' })),
          ...orders.map(o => {
            const items = o.rawItems || o.items || [];
            let itemDesc = "";
            if (Array.isArray(items)) {
              itemDesc = items.map((i: any) => typeof i === 'object' ? `${i.name} (x${i.quantity || 1})` : i).join(', ');
            }
            return {
              id: o.id,
              type: "INCOME",
              category: "Online Sale",
              description: `Online Order: ${o.name || 'Customer'}${itemDesc ? ` | Items: ${itemDesc}` : ""}`,
              amount: o.total,
              date: o.date,
              source: 'order'
            };
          })
        ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

        const filteredLedger = combinedLedger.filter(entry => {
          if (ledgerTypeFilter === "INCOME" && entry.type !== "INCOME") return false;
          if (ledgerTypeFilter === "EXPENSE" && entry.type === "INCOME") return false;
          if (ledgerDateFilter) {
            const entryDateStr = toNepalDate(entry.date);
            if (entryDateStr !== ledgerDateFilter) return false;
          }
          if (ledgerSearchTerm) {
            const term = ledgerSearchTerm.toLowerCase();
            const matchesDesc = (entry.description || '').toLowerCase().includes(term);
            const matchesCat = (entry.category || '').toLowerCase().includes(term);
            const matchesAmount = (entry.amount || '').toString().includes(term);
            if (!matchesDesc && !matchesCat && !matchesAmount) return false;
          }
          return true;
        });

        const filteredInflow = filteredLedger.filter(e => e.type === "INCOME").reduce((s, e) => s + Number(e.amount), 0);
        const filteredOutflow = filteredLedger
          .filter(e =>
            e.type !== "INCOME" &&
            e.category !== "Supplier Purchase (Credit)" &&
            !e.description?.includes("[Mode: CREDIT]")
          )
          .reduce((s, e) => s + Number(e.amount), 0);
        const netDaily = totalDailyInflow - todaysExpensesAmount;

        const extractModeBadge = (entry: any) => {
          const desc = entry.description || "";
          if (entry.category === "Online Sale") return { label: "ONLINE", bg: "rgba(59, 130, 246, 0.16)", color: "#60a5fa" };
          if (desc.includes("[Mode: CREDIT]") || entry.category?.includes("(Credit)")) return { label: "CREDIT", bg: "rgba(239, 68, 68, 0.16)", color: "#f87171" };
          if (desc.includes("[Mode: BANK]")) return { label: "BANK", bg: "rgba(59, 130, 246, 0.16)", color: "#60a5fa" };
          if (desc.includes("[Mode: CASH]")) return { label: "CASH", bg: "rgba(16, 185, 129, 0.16)", color: "#34d399" };
          return null;
        };

        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem", width: "100%" }}>
            {/* Top 4 KPI Summary Cards */}
            <div className="analytics-kpi-grid">
              <div className="theme-card analytics-kpi-card">
                <h3 className="analytics-kpi-label">Cash Inflow</h3>
                <div className="analytics-kpi-value" style={{ color: "#10b981" }}>Rs. {totalDailyInflow.toLocaleString()}</div>
                <div className="analytics-kpi-meta">
                  <span className="analytics-kpi-sublabel">Today</span>
                  <span className="analytics-kpi-subvalue" style={{ color: "#10b981" }}>{todaysOrders.length} Orders</span>
                </div>
              </div>

              <div className="theme-card analytics-kpi-card">
                <h3 className="analytics-kpi-label">Cash Outflow</h3>
                <div className="analytics-kpi-value" style={{ color: "#ef4444" }}>Rs. {todaysExpensesAmount.toLocaleString()}</div>
                <div className="analytics-kpi-meta">
                  <span className="analytics-kpi-sublabel">Today</span>
                  <span className="analytics-kpi-subvalue" style={{ color: "var(--admin-text-muted)", fontWeight: 600 }}>Excl. Credit</span>
                </div>
              </div>

              <div className="theme-card analytics-kpi-card">
                <h3 className="analytics-kpi-label">Net Position</h3>
                <div className="analytics-kpi-value" style={{ color: netDaily >= 0 ? "#10b981" : "#f87171" }}>
                  {netDaily >= 0 ? "+" : ""}Rs. {netDaily.toLocaleString()}
                </div>
                <div className="analytics-kpi-meta">
                  <span className="analytics-kpi-sublabel">Today</span>
                  <span className="analytics-kpi-subvalue" style={{ color: netDaily >= 0 ? "#10b981" : "#f87171" }}>
                    {netDaily >= 0 ? "Positive" : "Negative"}
                  </span>
                </div>
              </div>

              <div className="theme-card analytics-kpi-card">
                <h3 className="analytics-kpi-label">Supplier Due</h3>
                <div className="analytics-kpi-value" style={{ color: totalSupplierCredit > 0 ? "#f59e0b" : "#10b981" }}>
                  Rs. {totalSupplierCredit.toLocaleString()}
                </div>
                <div className="analytics-kpi-meta">
                  <span className="analytics-kpi-sublabel">Khata Credit</span>
                  <span className="analytics-kpi-subvalue" style={{ color: totalSupplierCredit > 0 ? "#f59e0b" : "#10b981" }}>
                    {totalSupplierCredit > 0 ? "Payable" : "Cleared"}
                  </span>
                </div>
              </div>
            </div>

            {/* Add Ledger Entry Modal */}
            {showAddEntryModal && (
              <>
                <div
                  onClick={() => setShowAddEntryModal(false)}
                  style={{
                    position: "fixed",
                    inset: 0,
                    background: "rgba(15, 23, 42, 0.65)",
                    backdropFilter: "blur(5px)",
                    zIndex: 9990,
                  }}
                />
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Add Ledger Entry"
                  className="ledger-entry-modal"
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1.1rem 1.35rem", borderBottom: "1px solid var(--admin-border)" }}>
                    <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "700" }}>Add Ledger Entry</h3>
                    <button
                      type="button"
                      onClick={() => setShowAddEntryModal(false)}
                      style={{ width: "32px", height: "32px", borderRadius: "8px", border: "1px solid var(--admin-border)", background: "var(--admin-bg)", color: "var(--admin-text)", cursor: "pointer", fontSize: "0.9rem" }}
                    >
                      ✕
                    </button>
                  </div>
                  <div style={{ padding: "1.2rem 1.35rem", overflowY: "auto", maxHeight: "calc(86vh - 68px)" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem", marginBottom: "1rem", background: "var(--admin-bg)", padding: "4px", borderRadius: "10px", border: "1px solid var(--admin-border)" }}>
                      <button
                        type="button"
                        onClick={() => { setExpType("INCOME"); setExpCategory("Offline Sale"); }}
                        style={{
                          padding: "0.65rem",
                          borderRadius: "8px",
                          border: "none",
                          background: expType === "INCOME" ? "#10b981" : "transparent",
                          color: expType === "INCOME" ? "#ffffff" : "var(--admin-text-muted)",
                          cursor: "pointer",
                          fontWeight: "700",
                          fontSize: "0.84rem"
                        }}
                      >
                        + Income
                      </button>
                      <button
                        type="button"
                        onClick={() => { setExpType("EXPENSE"); setExpCategory("Marketing"); }}
                        style={{
                          padding: "0.65rem",
                          borderRadius: "8px",
                          border: "none",
                          background: expType === "EXPENSE" ? "#ef4444" : "transparent",
                          color: expType === "EXPENSE" ? "#ffffff" : "var(--admin-text-muted)",
                          cursor: "pointer",
                          fontWeight: "700",
                          fontSize: "0.84rem"
                        }}
                      >
                        - Expense
                      </button>
                    </div>
                    <form onSubmit={handleAddExpense} style={{ display: "flex", flexDirection: "column", gap: "0.9rem", color: "var(--admin-text)" }}>
                      <select value={expCategory} onChange={(e) => setExpCategory(e.target.value)} required style={{ padding: "0.75rem", borderRadius: "8px", background: "var(--admin-bg)", color: "var(--admin-text)", border: "1px solid var(--admin-border)" }}>
                {expType === "EXPENSE" ? (
                  <>
                    <option value="Marketing">Marketing / Ads</option>
                    <option value="Delivery">Delivery / Riders</option>
                    <option value="Salary">Staff Salary</option>
                    <option value="Rent">Rent & Utilities</option>
                    <option value="Misc">Miscellaneous Expense</option>
                    <option value="Refund Paid">Refund Paid (to Customer)</option>
                    <option value="Inventory Damage / Loss">Inventory Damage / Loss</option>
                    <option value="Supplier Purchase Settlement">Supplier Credit Settlement</option>
                  </>
                ) : (
                  <>
                    <option value="Offline Sale">Offline / Physical Sale</option>
                    <option value="Loan / Capital">Outside Loan / Capital</option>
                    <option value="Refund Received">Refund Received</option>
                    <option value="Misc Income">Miscellaneous Income</option>
                  </>
                )}
              </select>

              {expCategory === "Supplier Purchase Settlement" && (() => {
                const supplierDueMap: { [name: string]: number } = {};
                expenses
                  .filter(ex => ex.category === "Supplier Purchase (Credit)" || ex.description?.includes("[Mode: CREDIT]"))
                  .forEach(ex => {
                    const name = ex.description?.split('|')[0]?.replace('📦 Purchase from', '')?.trim() || 'Unknown Supplier';
                    supplierDueMap[name] = (supplierDueMap[name] || 0) + Number(ex.amount);
                  });
                expenses
                  .filter(ex => ex.category === "Supplier Purchase Settlement")
                  .forEach(ex => {
                    const name = ex.description?.split('|')[0]?.replace('💵 Khata Settlement to', '')?.trim() || 'Unknown Supplier';
                    if (supplierDueMap[name] !== undefined) {
                      supplierDueMap[name] -= Number(ex.amount);
                    }
                  });
                const dueSuppliers = Object.entries(supplierDueMap).filter(([, due]) => due > 0);
                const selectedDue = settleSupplierName ? (supplierDueMap[settleSupplierName] || 0) : 0;
                return (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", padding: "1rem", background: "rgba(16, 185, 129, 0.06)", border: "1px solid #10b981", borderRadius: "8px" }}>
                    <p style={{ fontSize: "0.8rem", fontWeight: "bold", color: "#10b981", margin: 0 }}>
                      💵 SETTLE SUPPLIER CREDIT (KHATA)
                    </p>
                    {dueSuppliers.length === 0 ? (
                      <p style={{ fontSize: "0.8rem", color: "var(--admin-text-muted)", margin: 0, fontStyle: "italic" }}>
                        No outstanding supplier credit due right now.
                      </p>
                    ) : (
                      <>
                        <select
                          value={settleSupplierName}
                          onChange={(e) => {
                            const name = e.target.value;
                            setSettleSupplierName(name);
                            if (name && supplierDueMap[name]) {
                              setExpAmount(supplierDueMap[name].toString());
                            } else {
                              setExpAmount("");
                            }
                          }}
                          required
                          style={{ padding: "0.7rem", background: "var(--admin-card)", color: "var(--admin-text)", border: "1px solid var(--admin-border)", borderRadius: "6px" }}
                        >
                          <option value="">— Select Creditor / Supplier —</option>
                          {dueSuppliers.map(([name, due]) => (
                            <option key={name} value={name}>
                              {name} (Due: NPR {due.toLocaleString()})
                            </option>
                          ))}
                        </select>

                        {settleSupplierName && selectedDue > 0 && (
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
                            <span style={{ fontSize: "0.75rem", color: "var(--admin-text-muted)" }}>
                              Outstanding: <strong style={{ color: "#ef4444" }}>NPR {selectedDue.toLocaleString()}</strong>
                            </span>
                            <div style={{ display: "flex", gap: "0.35rem" }}>
                              <button type="button" onClick={() => setExpAmount(Math.round(selectedDue / 2).toString())} style={{ fontSize: "0.7rem", fontWeight: "700", padding: "3px 8px", borderRadius: "6px", border: "1px solid var(--admin-border)", background: "var(--admin-card)", color: "var(--admin-text)", cursor: "pointer" }}>50%</button>
                              <button type="button" onClick={() => setExpAmount(selectedDue.toString())} style={{ fontSize: "0.7rem", fontWeight: "700", padding: "3px 8px", borderRadius: "6px", border: "1px solid rgba(16, 185, 129, 0.4)", background: "rgba(16, 185, 129, 0.14)", color: "#10b981", cursor: "pointer" }}>Full</button>
                            </div>
                          </div>
                        )}

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                          {(["CASH", "BANK"] as const).map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => setSettlePayMode(mode)}
                              style={{
                                padding: "0.55rem",
                                borderRadius: "6px",
                                border: settlePayMode === mode ? "2px solid #10b981" : "1px solid var(--admin-border)",
                                background: settlePayMode === mode ? "rgba(16, 185, 129, 0.14)" : "var(--admin-card)",
                                color: settlePayMode === mode ? "#10b981" : "var(--admin-text)",
                                fontWeight: "700",
                                fontSize: "0.78rem",
                                cursor: "pointer",
                              }}
                            >
                              {mode === "CASH" ? "💵 Cash" : "🏦 Bank / Transfer"}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}

              {(expCategory === "Offline Sale" || expCategory === "Refund Paid" || expCategory === "Inventory Damage / Loss") && (
                <div style={{ display: "flex", flexDirection: "column", gap: "1rem", padding: "1rem", 
                  background: expCategory === "Offline Sale" ? "rgba(16, 185, 129, 0.05)" : "rgba(239, 68, 68, 0.05)", 
                  border: `1px solid ${expCategory === "Offline Sale" ? "#10b981" : "#ef4444"}`, borderRadius: "8px" }}>
                  <p style={{ fontSize: "0.8rem", fontWeight: "bold", color: expCategory === "Offline Sale" ? "#065f46" : "#991b1b", margin: 0 }}>
                    {expCategory === "Offline Sale" ? "📦 LINK TO PRODUCT STOCK (AUTO-DEDUCT)" : 
                     expCategory === "Refund Paid" ? "🔄 RE-ADD TO PRODUCT STOCK (RETURN)" :
                     "⚠️ RECORD DAMAGE (DEDUCT FROM STOCK)"}
                  </p>
                  <select 
                    value={offlineProductId} 
                    onChange={(e) => {
                      setOfflineProductId(e.target.value);
                      const p = products.find(prod => prod.id.toString() === e.target.value);
                      if (p) {
                        if (expCategory === "Inventory Damage / Loss") {
                          setExpAmount(p.cost.toString());
                          setExpDesc(`Damage/Loss: ${p.name}`);
                        } else {
                          setExpAmount(p.price.toString());
                          setExpDesc(expCategory === "Offline Sale" ? `Offline Sale: ${p.name}` : `Refund/Return: ${p.name}`);
                        }
                      }
                    }} 
                    style={{ padding: "0.8rem", background: "var(--admin-card)", color: "var(--admin-text)", border: "1px solid var(--admin-border)", width: "100%", boxSizing: "border-box" }}
                  >
                    <option value="">— Select Product —</option>
                    {products.map(p => (
                      <option key={p.id} value={p.id.toString()}>{p.name} (Stock: {p.stock})</option>
                    ))}
                  </select>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.8rem", width: "100%" }}>
                      <label style={{ fontSize: "0.9rem" }}>Quantity:</label>
                      <input 
                        type="number" 
                        min="1" 
                        value={offlineQty} 
                        onChange={(e) => {
                          setOfflineQty(e.target.value);
                          const p = products.find(prod => prod.id.toString() === offlineProductId);
                          if (p) setExpAmount((Number(p.price) * Number(e.target.value)).toString());
                        }} 
                        style={{ padding: "0.5rem", width: "80px", borderRadius: "4px", border: "1px solid var(--admin-border)", background: "var(--admin-bg)", color: "var(--admin-text)" }} 
                      />
                      <button 
                        type="button"
                        onClick={() => {
                          const p = products.find(prod => prod.id.toString() === offlineProductId);
                          if (!p) return alert("Select a product first");
                          const newItem = {
                            id: p.id,
                            name: p.name,
                            quantity: Number(offlineQty),
                            price: Number(p.price),
                            cost: Number(p.cost || 0)
                          };
                          setOfflineCart([...offlineCart, newItem]);
                          setOfflineProductId("");
                          setOfflineQty("1");
                        }}
                        style={{ padding: "0.5rem 1rem", background: "#3b82f6", color: "white", border: "none", borderRadius: "4px", cursor: "pointer", fontSize: "0.8rem", fontWeight: "bold" }}
                      >
                        + Add Item
                      </button>
                    </div>

                    {offlineCart.length > 0 && (
                      <div style={{ padding: "0.8rem", background: "rgba(0,0,0,0.2)", borderRadius: "6px", border: "1px dashed #666" }}>
                        <p style={{ fontSize: "0.75rem", fontWeight: "bold", marginBottom: "0.5rem", opacity: 0.8 }}>🛒 CURRENT CART:</p>
                        {offlineCart.map((item, idx) => (
                          <div key={idx} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", marginBottom: "4px", borderBottom: "1px solid rgba(255,255,255,0.05)", paddingBottom: "2px" }}>
                            <span>{item.name} (x{item.quantity})</span>
                            <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                              <span>Rs. {item.price * item.quantity}</span>
                              <button onClick={() => setOfflineCart(offlineCart.filter((_, i) => i !== idx))} style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer", fontSize: "1rem", padding: 0 }}>×</button>
                            </div>
                          </div>
                        ))}
                        <div style={{ textAlign: "right", fontWeight: "bold", marginTop: "5px", color: "#10b981", fontSize: "0.85rem" }}>
                          Total: Rs. {offlineCart.reduce((sum, i) => sum + (i.price * i.quantity), 0).toLocaleString()}
                        </div>
                      </div>
                    )}

                  <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", width: "100%", boxSizing: "border-box" }}>
                    <div style={{ flex: "1 1 100%", boxSizing: "border-box" }}>
                      <label style={{ fontSize: "0.8rem", display: "block", marginBottom: "4px" }}>Customer Name *:</label>
                      <input 
                        type="text" 
                        placeholder="Full Name" 
                        value={offlineCustomerName} 
                        onChange={(e) => setOfflineCustomerName(e.target.value)} 
                        required={expCategory === "Offline Sale"}
                        style={{ padding: "0.5rem", width: "100%", borderRadius: "4px", border: "1px solid var(--admin-border)", background: "var(--admin-bg)", color: "var(--admin-text)", boxSizing: "border-box" }} 
                      />
                    </div>
                    <div style={{ flex: "1 1 100%", boxSizing: "border-box" }}>
                      <label style={{ fontSize: "0.8rem", display: "block", marginBottom: "4px" }}>Customer Phone *:</label>
                      <input 
                        type="text" 
                        placeholder="98..." 
                        value={offlineCustomerPhone} 
                        onChange={(e) => setOfflineCustomerPhone(e.target.value)} 
                        required={expCategory === "Offline Sale"}
                        style={{ padding: "0.5rem", width: "100%", borderRadius: "4px", border: "1px solid var(--admin-border)", background: "var(--admin-bg)", color: "var(--admin-text)", boxSizing: "border-box" }} 
                      />
                    </div>
                  </div>

                  {expCategory === "Refund Paid" && (
                    <div style={{ marginTop: "1rem", display: "flex", flexDirection: "column", gap: "0.8rem" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.5rem", background: "rgba(255,255,255,0.1)", borderRadius: "4px" }}>
                        <input 
                          type="checkbox" 
                          id="update-stock-check"
                          checked={shouldUpdateStock} 
                          onChange={(e) => setShouldUpdateStock(e.target.checked)} 
                        />
                        <label htmlFor="update-stock-check" style={{ fontSize: "0.85rem", cursor: "pointer" }}>
                          {shouldUpdateStock ? "✅ Add back to sellable stock" : "❌ Damaged item (Do not add back to stock)"}
                        </label>
                      </div>
                    </div>
                  )}
                  {expCategory === "Inventory Damage / Loss" && (
                    <div style={{ fontSize: "0.8rem", color: "#991b1b", marginTop: "0.5rem", fontStyle: "italic", fontWeight: "bold" }}>
                      ⚠️ This will permanently remove units from stock and record a capital loss.
                    </div>
                  )}
                </div>
              )}
              <input 
                type="text" 
                placeholder={expType === "INCOME" ? "Description (e.g., Cash from walk-in customer)" : "Description (e.g., Staff salary, Rent, Ad spend)"} 
                value={expDesc} 
                onChange={e => setExpDesc(e.target.value)} 
                required 
                style={{ padding: "0.8rem", background: "var(--admin-card)", color: "var(--admin-text)", border: "1px solid var(--admin-border)", width: "100%", boxSizing: "border-box" }} 
              />
                 <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", width: "100%", boxSizing: "border-box" }}>
                   <div style={{ flex: "1 1 100%", position: "relative", boxSizing: "border-box" }}>
                     <label style={{ fontSize: "0.7rem", display: "block", marginBottom: "4px", opacity: 0.7 }}>Actual Cash Amount (Final Price):</label>
                     <input 
                       type="number" 
                       placeholder="Final Amount (NPR)" 
                       value={expAmount} 
                       onChange={e => {
                         setExpAmount(e.target.value);
                         if (expDiscount && e.target.value !== expAmount) setExpDiscount(""); 
                       }} 
                       required 
                       style={{ padding: "0.8rem", width: "100%", background: "var(--admin-card)", color: "#10b981", border: "1px solid var(--admin-border)", fontWeight: "bold", fontSize: "1.1rem", boxSizing: "border-box" }} 
                     />
                   </div>
                   {expCategory === "Offline Sale" && (
                     <div style={{ flex: "1 1 100%", position: "relative", boxSizing: "border-box" }}>
                       <label style={{ fontSize: "0.7rem", display: "block", marginBottom: "4px", opacity: 0.7 }}>Discount (Amount or %):</label>
                        <input 
                          type="text" 
                          placeholder="e.g. 500 or 10%" 
                          value={expDiscount} 
                          onChange={e => setExpDiscount(e.target.value)} 
                          style={{ padding: "0.8rem", width: "100%", background: "var(--admin-card)", color: "#ef4444", border: "1px solid #ef4444", fontWeight: "bold", outline: "none", boxSizing: "border-box" }} 
                        />
                     </div>
                   )}
                 </div>
                 {offlineProductId && (() => {
                    const p = products.find(prod => prod.id.toString() === offlineProductId);
                    if (!p) return null;
                    return (
                      <div style={{ fontSize: "0.75rem", color: "#666", marginTop: "4px", fontStyle: "italic", display: "flex", justifyContent: "space-between" }}>
                        <span>Retail Price: Rs. {p.price.toLocaleString()} / unit</span>
                        <span style={{ color: "#991b1b" }}>Unit Cost: Rs. {p.cost?.toLocaleString() || 0}</span>
                      </div>
                    );
                  })()}
               <button type="submit" style={{ background: "#6366f1", color: "white", padding: "0.85rem", borderRadius: "10px", fontWeight: "700", fontSize: "0.86rem", letterSpacing: "0.04em", cursor: "pointer", border: "none" }}>SAVE ENTRY</button>
                    </form>
                  </div>
                </div>
              </>
            )}

            {/* Full-Width Cash Ledger Card */}
            <div className="theme-card" style={{ background: "var(--admin-card)", border: "1px solid var(--admin-border)", borderRadius: "16px", padding: "1.35rem", width: "100%", boxSizing: "border-box" }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.9rem', marginBottom: '1rem', paddingBottom: '0.9rem', borderBottom: '1px solid var(--admin-border)' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '700' }}>Full Cash Ledger</h3>
                  <div style={{ fontSize: '0.78rem', color: 'var(--admin-text-muted)', marginTop: '4px', fontWeight: '600' }}>
                    Total: <span style={{ color: '#818cf8' }}>{filteredLedger.length}</span> {filteredLedger.length === 1 ? 'entry' : 'entries'}
                    {ledgerDateFilter && ` (${ledgerDateFilter})`}
                    {filteredLedger.length > 0 && (
                      <span style={{ marginLeft: '6px', whiteSpace: 'nowrap' }}>
                        • <span style={{ color: '#10b981' }}>+Rs.{filteredInflow.toLocaleString()}</span> / <span style={{ color: '#ef4444' }}>-Rs.{filteredOutflow.toLocaleString()}</span>
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', background: 'var(--admin-bg)', padding: '3px', borderRadius: '8px', border: '1px solid var(--admin-border)' }}>
                    {(["ALL", "INCOME", "EXPENSE"] as const).map(t => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setLedgerTypeFilter(t)}
                        style={{
                          padding: '0.35rem 0.65rem',
                          borderRadius: '6px',
                          border: 'none',
                          background: ledgerTypeFilter === t ? (t === 'INCOME' ? '#10b981' : t === 'EXPENSE' ? '#ef4444' : '#6366f1') : 'transparent',
                          color: ledgerTypeFilter === t ? '#ffffff' : 'var(--admin-text-muted)',
                          fontSize: '0.72rem',
                          fontWeight: '700',
                          cursor: 'pointer',
                        }}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <input 
                    type="search"
                    placeholder="🔍 Search entries..."
                    value={ledgerSearchTerm}
                    onChange={e => setLedgerSearchTerm(e.target.value)}
                    style={{ padding: '0.45rem 0.8rem', borderRadius: '8px', border: '1px solid var(--admin-border)', background: 'var(--admin-bg)', color: 'var(--admin-text)', fontSize: '0.8rem' }}
                  />
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'var(--admin-bg)', padding: '2px 8px', border: '1px solid var(--admin-border)', borderRadius: '8px' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--admin-text-muted)' }}>📅</span>
                    <input 
                      type="date"
                      value={ledgerDateFilter}
                      onChange={e => setLedgerDateFilter(e.target.value)}
                      style={{ padding: '0.35rem 0.35rem', border: 'none', background: 'transparent', color: 'var(--admin-text)', fontSize: '0.8rem', cursor: 'pointer', fontFamily: 'inherit' }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setLedgerDateFilter(today)}
                    style={{ padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid var(--admin-border)', background: ledgerDateFilter === today ? '#6366f1' : 'var(--admin-bg)', color: ledgerDateFilter === today ? 'white' : 'var(--admin-text)', fontSize: '0.76rem', fontWeight: '700', cursor: 'pointer' }}
                  >
                    Today
                  </button>
                  {ledgerDateFilter && (
                    <button
                      type="button"
                      onClick={() => setLedgerDateFilter("")}
                      style={{ padding: '0.45rem 0.75rem', borderRadius: '8px', border: 'none', background: '#ef4444', color: 'white', fontSize: '0.76rem', fontWeight: '700', cursor: 'pointer' }}
                    >
                      Clear ✕
                    </button>
                  )}
                </div>
              </div>

              <div className="ledger-list">
                {filteredLedger.length === 0 ? (
                  <p style={{ padding: '2.5rem 0', textAlign: 'center', color: 'var(--admin-text-muted)', fontStyle: 'italic', margin: 0 }}>
                    No transactions found {ledgerDateFilter ? `for ${ledgerDateFilter}` : ''}.
                  </p>
                ) : filteredLedger.map(e => {
                  const badge = extractModeBadge(e);
                  return (
                  <div key={e.id} className="ledger-row" style={{ background: editingExpenseId === e.id ? "rgba(99, 102, 241, 0.08)" : "transparent" }}>
                    {editingExpenseId === e.id ? (
                      <form onSubmit={(ev) => handleUpdateExpense(ev, e.id)} style={{ display: "flex", gap: "0.5rem", width: "100%", alignItems: "center", flexWrap: "wrap" }}>
                        <select value={editExpType} onChange={ev => { setEditExpType(ev.target.value); setEditExpCategory(ev.target.value === "INCOME" ? "Offline Sale" : "Marketing"); }} required style={{ padding: "0.5rem", borderRadius: "6px", background: "var(--admin-bg)", color: "var(--admin-text)", border: "1px solid var(--admin-border)" }}>
                          <option value="EXPENSE">Expense</option>
                          <option value="INCOME">Income</option>
                        </select>
                        <select value={editExpCategory} onChange={ev => setEditExpCategory(ev.target.value)} required style={{ padding: "0.5rem", borderRadius: "6px", background: "var(--admin-bg)", color: "var(--admin-text)", border: "1px solid var(--admin-border)" }}>
                          {editExpType === "EXPENSE" ? (
                            <>
                              <option value="Marketing">Marketing / Ads</option>
                              <option value="Delivery">Delivery / Riders</option>
                              <option value="Salary">Staff Salary</option>
                              <option value="Rent">Rent & Utilities</option>
                              <option value="Misc">Miscellaneous Expense</option>
                              <option value="Refund Paid">Refund Paid (to Customer)</option>
                            </>
                          ) : (
                            <>
                              <option value="Offline Sale">Offline / Physical Sale</option>
                              <option value="Loan / Capital">Outside Loan / Capital</option>
                              <option value="Refund Received">Refund Received</option>
                              <option value="Misc Income">Miscellaneous Income</option>
                            </>
                          )}
                        </select>
                        <input type="text" value={editExpDesc} onChange={ev => setEditExpDesc(ev.target.value)} required style={{ padding: "0.5rem", flex: 1, minWidth: "150px", borderRadius: "6px", background: "var(--admin-bg)", color: "var(--admin-text)", border: "1px solid var(--admin-border)" }} />
                        <input type="number" value={editExpAmount} onChange={ev => setEditExpAmount(ev.target.value)} required style={{ padding: "0.5rem", width: "110px", borderRadius: "6px", background: "var(--admin-bg)", color: "var(--admin-text)", border: "1px solid var(--admin-border)" }} />
                        <button type="submit" style={{ background: "#10b981", color: "white", padding: "0.5rem 0.9rem", borderRadius: "6px", border: "none", cursor: "pointer", fontWeight: "700", fontSize: "0.78rem" }}>Save</button>
                        <button type="button" onClick={() => setEditingExpenseId(null)} style={{ background: "var(--admin-bg)", color: "var(--admin-text)", padding: "0.5rem 0.9rem", borderRadius: "6px", border: "1px solid var(--admin-border)", cursor: "pointer", fontWeight: "600", fontSize: "0.78rem" }}>Cancel</button>
                      </form>
                    ) : (
                      <>
                        <div className="ledger-row-main">
                          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.25rem" }}>
                            <strong style={{ fontSize: "0.92rem", color: "var(--admin-text)" }}>{e.category}</strong>
                            {badge && (
                              <span style={{ fontSize: "0.62rem", fontWeight: "800", letterSpacing: "0.05em", padding: "2px 7px", borderRadius: "999px", background: badge.bg, color: badge.color, whiteSpace: "nowrap" }}>
                                {badge.label}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: "0.78rem", color: "var(--admin-text-muted)", lineHeight: 1.45, textTransform: "capitalize" }}>
                            {(e.description || "").replace(/\[PID:.+?\]/g, "").replace(/\[Mode:.+?\]/g, "").replace(/\s{2,}/g, " ").trim()}
                          </div>
                          <div style={{ fontSize: "0.7rem", color: "var(--admin-text-muted)", opacity: 0.78, marginTop: "3px" }}>
                            {new Date(e.date).toLocaleString('en-US', { hour12: true, timeZone: 'Asia/Kathmandu' })} • {new NepaliDate(new Date(e.date)).format('DD MMMM YYYY')} BS
                          </div>
                        </div>
                        <div className="ledger-row-right">
                          <div style={{ color: e.type === "INCOME" ? "#10b981" : "#f87171", fontWeight: "800", fontSize: "0.96rem", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                            {e.type === "INCOME" ? "+ " : "- "}Rs. {Number(e.amount).toLocaleString()}
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", flexShrink: 0 }}>
                            {e.category === "Offline Sale" && (
                              <button 
                                onClick={() => handlePrintOffline(e)} 
                                style={{ background: "rgba(99, 102, 241, 0.14)", color: "#818cf8", border: "1px solid rgba(99, 102, 241, 0.3)", padding: "0.3rem 0.65rem", borderRadius: "6px", cursor: "pointer", fontSize: "0.72rem", fontWeight: "700", whiteSpace: "nowrap" }}
                              >
                                🖨️ Bill
                              </button>
                            )}
                            {isAdmin && e.source === 'expense' && (
                              <>
                                <button onClick={() => { setEditingExpenseId(e.id); setEditExpType(e.type || "EXPENSE"); setEditExpCategory(e.category); setEditExpDesc(e.description); setEditExpAmount(e.amount); }} style={{ background: "rgba(99, 102, 241, 0.12)", border: "1px solid rgba(99, 102, 241, 0.28)", color: "#818cf8", borderRadius: "6px", padding: "0.3rem 0.65rem", cursor: "pointer", fontSize: "0.72rem", fontWeight: "700" }}>Edit</button>
                                <button onClick={() => handleDeleteExpense(e.id)} style={{ background: "rgba(239, 68, 68, 0.12)", border: "1px solid rgba(239, 68, 68, 0.28)", color: "#f87171", borderRadius: "6px", padding: "0.3rem 0.65rem", cursor: "pointer", fontSize: "0.72rem", fontWeight: "700" }}>Delete</button>
                              </>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {activeTab === "P&L" && (
        <div className="pl-dashboard-container" style={{ display: "flex", flexWrap: "wrap", gap: "2rem", alignItems: "flex-start", marginTop: "1rem", width: "100%", boxSizing: "border-box" }}>
          {/* LEFT COLUMN: P&L Statement */}
          <div style={{ background: "var(--admin-card)", color: "var(--admin-text)", padding: "1.5rem", border: "1px solid var(--admin-border)", width: "100%", maxWidth: "520px", flexShrink: 0, borderRadius: "12px", boxShadow: "0 4px 20px rgba(0,0,0,0.1)", boxSizing: "border-box" }}>
            <h2 style={{ margin: "0 0 1.25rem 0", fontSize: "1.25rem", fontWeight: "700" }}>Profit &amp; Loss Statement (All Time)</h2>

          <div style={{ fontSize: "0.7rem", fontWeight: "800", letterSpacing: "0.08em", color: "var(--admin-text-muted)", textTransform: "uppercase", marginBottom: "0.5rem" }}>Revenue</div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem", marginBottom: "0.35rem" }}>
            <span>Online Sales Revenue:</span>
            <span style={{ whiteSpace: "nowrap" }}>Rs. {totalSalesRevenue.toLocaleString()}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem", marginBottom: "0.5rem" }}>
            <span>Offline Sales (Shop):</span>
            <span style={{ whiteSpace: "nowrap" }}>Rs. {totalOfflineSales.toLocaleString()}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.05rem", fontWeight: "700", borderTop: "1px solid var(--admin-border)", paddingTop: "0.5rem", marginBottom: "1.1rem" }}>
            <span>Total Revenue:</span>
            <span style={{ whiteSpace: "nowrap" }}>Rs. {(totalSalesRevenue + totalOfflineSales).toLocaleString()}</span>
          </div>

          <div style={{ fontSize: "0.7rem", fontWeight: "800", letterSpacing: "0.08em", color: "var(--admin-text-muted)", textTransform: "uppercase", marginBottom: "0.5rem" }}>Cost of Goods Sold (COGS)</div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem", color: effectiveTheme === 'dark' ? "#94a3b8" : "#666", marginBottom: "0.35rem" }}>
            <span>(-) Online Item Cost:</span>
            <span style={{ whiteSpace: "nowrap" }}>- Rs. {totalCOGS.toLocaleString()}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem", color: effectiveTheme === 'dark' ? "#94a3b8" : "#666", marginBottom: "0.35rem" }}>
            <span>(-) Offline Item Cost:</span>
            <span style={{ whiteSpace: "nowrap" }}>- Rs. {totalOfflineCOGS.toLocaleString()}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem", color: "#10b981", marginBottom: "0.5rem" }}>
            <span>(+) Returned Items Reversed:</span>
            <span style={{ whiteSpace: "nowrap" }}>+ Rs. {totalReturnedCOGS.toLocaleString()}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.12rem", fontWeight: "800", borderTop: "1px solid var(--admin-border)", borderBottom: "1px solid var(--admin-border)", padding: "0.55rem 0", marginBottom: "1.1rem" }}>
            <span>Gross Profit:</span>
            <span style={{ color: "#10b981", whiteSpace: "nowrap" }}>Rs. {((totalSalesRevenue + totalOfflineSales) - (totalCOGS + totalOfflineCOGS - totalReturnedCOGS)).toLocaleString()}</span>
          </div>

          <div style={{ fontSize: "0.7rem", fontWeight: "800", letterSpacing: "0.08em", color: "var(--admin-text-muted)", textTransform: "uppercase", marginBottom: "0.5rem" }}>Operating Expenses &amp; Adjustments</div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem", color: effectiveTheme === 'dark' ? "#94a3b8" : "#666", marginBottom: "0.35rem" }}>
            <span>(-) Operating Expenses (Manual):</span>
            <span style={{ whiteSpace: "nowrap" }}>- Rs. {totalOpEx.toLocaleString()}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem", color: effectiveTheme === 'dark' ? "#94a3b8" : "#666", marginBottom: "0.35rem" }}>
            <span>(-) Refunds Paid to Customers:</span>
            <span style={{ whiteSpace: "nowrap" }}>- Rs. {totalRefundsPaid.toLocaleString()}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem", color: effectiveTheme === 'dark' ? "#94a3b8" : "#666", marginBottom: "0.35rem" }}>
            <span>(-) Loss on Damaged Products:</span>
            <span style={{ whiteSpace: "nowrap" }}>- Rs. {totalDamageLoss.toLocaleString()}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.86rem", color: "#f87171", fontStyle: "italic", marginBottom: "0.5rem" }}>
            <span>(Info) Total Discounts Provided:</span>
            <span style={{ whiteSpace: "nowrap" }}>Rs. {totalDiscountsProvided.toLocaleString()}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem", color: "#10b981", borderTop: "1px solid var(--admin-border)", paddingTop: "0.5rem", marginBottom: "1.1rem" }}>
            <span>(+) Other Income (Non-Sale):</span>
            <span style={{ whiteSpace: "nowrap" }}>+ Rs. {manualNonSaleIncome.toLocaleString()}</span>
          </div>

          <div style={{ 
            display: "flex", 
            justifyContent: "space-between", 
            alignItems: "center",
            background: effectiveTheme === 'dark' ? "#1e293b" : "#f8fafc", 
            color: effectiveTheme === 'dark' ? "#fff" : "#000", 
            padding: "1.5rem", 
            borderRadius: "12px", 
            border: `1px solid ${effectiveTheme === 'dark' ? "#334155" : "#e2e8f0"}`,
            boxShadow: "0 4px 12px rgba(0,0,0,0.05)"
          }}>
            <div>
              <div style={{ fontSize: "0.8rem", fontWeight: "600", color: effectiveTheme === 'dark' ? "#94a3b8" : "#64748b", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" }}>
                Net Business Profit
              </div>
              <div style={{ fontSize: "1.5rem", fontWeight: "800" }}>TOTAL PROFIT:</div>
            </div>
            <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
              <span style={{ fontSize: "1.15rem", fontWeight: "700", color: netProfit >= 0 ? "#10b981" : "#ef4444", marginRight: "0.35rem" }}>Rs.</span>
              <span style={{ fontSize: "2rem", fontWeight: "900", color: netProfit >= 0 ? "#10b981" : "#ef4444", lineHeight: 1 }}>
                {netProfit.toLocaleString()}
              </span>
            </div>
          </div>

            <div style={{ marginTop: "1rem", display: "flex", justifyContent: "space-between", fontSize: "1.2rem", fontWeight: "bold", background: "rgba(59, 130, 246, 0.1)", color: "#3b82f6", padding: "1rem", borderRadius: "8px", border: "1px dashed #3b82f6" }}>
              <span>OVERALL CASH POSITION:</span>
              <span>Rs. {overallCashPosition.toLocaleString()}</span>
            </div>
          </div>

          {/* RIGHT COLUMN: Unified Sales Breakdown */}
          <div style={{ flex: 1, width: "100%", minWidth: "280px", boxSizing: "border-box" }}>

          {/* Unified Sales Breakdown Calculation */}
          {(() => {
            const unifiedSales = [
              ...orders.map(o => ({
                type: 'WEB',
                customer: o.name || o.customerName || o.customer_name || "Online Customer",
                contact: o.phone || o.customer_phone || "",
                date: o.date,
                revenue: Number(o.total || 0),
                cogs: calculateCOGS(o),
                desc: o.items ? (Array.isArray(o.items) ? o.items.join(', ') : "Online Order") : "Online Order"
              })),
              ...expenses.filter(e => e.type === "INCOME" && (e.category === "Offline Sale" || e.category === "POS Store Sale" || e.category === "POS Store Sale (Credit)")).map(e => {
                // Multi-item COGS Calculation
                const pidMatches = Array.from((e.description || "").matchAll(/\[PID:(.+?)\]/g)) as any[];
                const qtyMatches = Array.from((e.description || "").matchAll(/\(x(\d+)\)/g)) as any[];
                
                let totalCogs = 0;
                if (pidMatches.length > 0) {
                  pidMatches.forEach((match: any, index: number) => {
                    const pid = match[1];
                    const qty = qtyMatches[index] ? Number(qtyMatches[index][1]) : 1;
                    const prod = products.find(prod => prod.id?.toString() === pid);
                    if (prod) totalCogs += (Number(prod.cost) || 0) * qty;
                  });
                } else {
                  // Fallback for single-item legacy entries
                  const productName = e.description.replace("Offline Sale: ", "").split(" (x")[0];
                  const p = products.find(prod => prod.name === productName);
                  const qtyMatch = e.description.match(/\(x(\d+)\)/);
                  const qty = qtyMatch ? Number(qtyMatch[1]) : 1;
                  totalCogs = p ? (Number(p.cost) || 0) * qty : 0;
                }

                // Extract real customer name & phone from POS/Offline descriptions
                let customerName = "Walk-in Customer";
                let customerContact = "(Physical Sale)";
                const custMatch = (e.description || "").match(/Customer:\s*([^|]+)/i);
                const phoneMatch = (e.description || "").match(/Phone:\s*([^|]+)/i);
                if (custMatch && custMatch[1].trim()) {
                  customerName = custMatch[1].trim();
                } else {
                  const cleanDescForName = e.description.replace(/^Offline Sale:\s*/i, '').split('[PID:')[0].trim();
                  const beforePipeForName = cleanDescForName.split('|')[0].trim();
                  const lastBracketIdx = beforePipeForName.lastIndexOf(')');
                  if (lastBracketIdx !== -1) {
                    const potentialName = beforePipeForName.substring(lastBracketIdx + 1).trim();
                    if (potentialName) customerName = potentialName;
                  } else {
                    const descPart = beforePipeForName.split('(x')[0].trim();
                    const firstPidMatch = e.description.match(/\[PID:(.+?)\]/);
                    const firstP = firstPidMatch ? products.find(prod => prod.id?.toString() === firstPidMatch[1]) : null;
                    if (firstP && descPart.toLowerCase().startsWith(firstP.name.toLowerCase())) {
                      customerName = descPart.substring(firstP.name.length).trim() || "Walk-in Customer";
                    } else if (descPart && !firstP) {
                      customerName = descPart;
                    }
                  }
                }
                if (phoneMatch && phoneMatch[1].trim()) {
                  customerContact = phoneMatch[1].trim();
                }

                const itemsMatch = (e.description || "").match(/Items:\s*([^|]+)/i);
                const modeMatch = (e.description || "").match(/Mode:\s*([^|]+)/i);
                const cleanDesc = itemsMatch
                  ? `${itemsMatch[1].trim()}${modeMatch ? ` • ${modeMatch[1].trim()}` : ""}`
                  : (e.description || "")
                      .replace(/\[PID:.+?\]/g, "")
                      .replace(/Customer:\s*[^|]+\|?\s*/i, "")
                      .replace(/Phone:\s*[^|]+\|?\s*/i, "")
                      .trim();

                return {
                  type: 'OFFLINE',
                  customer: customerName,
                  contact: customerContact,
                  date: e.date,
                  revenue: Number(e.amount),
                  cogs: totalCogs,
                  desc: cleanDesc
                };
              })
            ]
            .filter(s => {
              const matchesSearch = 
                s.customer.toLowerCase().includes(salesSearch.toLowerCase()) ||
                s.contact.toLowerCase().includes(salesSearch.toLowerCase()) ||
                s.desc.toLowerCase().includes(salesSearch.toLowerCase());
              const matchesType = salesTypeFilter === "ALL" || s.type === salesTypeFilter;
              return matchesSearch && matchesType;
            })
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

            return (
              <div style={{ marginTop: "0" }}>
                <h3 style={{ borderBottom: "1px solid var(--admin-border)", paddingBottom: "0.5rem", marginBottom: "1.5rem" }}>📋 Unified Sales & Margin Breakdown</h3>
                
                {/* Search & Filter Controls */}
                <div style={{ display: "flex", gap: "1rem", marginBottom: "1.5rem", flexWrap: "wrap", alignItems: "center" }}>
                  <input 
                    type="text" 
                    placeholder="Search by name, phone or product..." 
                    value={salesSearch}
                    onChange={(e) => setSalesSearch(e.target.value)}
                    style={{ flex: 1, padding: "0.8rem", background: "var(--admin-card)", color: "var(--admin-text)", border: "1px solid var(--admin-border)", borderRadius: "6px", minWidth: "250px" }}
                  />
                  <div style={{ display: "flex", background: "var(--admin-card)", border: "1px solid var(--admin-border)", borderRadius: "6px", overflow: "hidden" }}>
                    {["ALL", "WEB", "OFFLINE"].map(type => (
                      <button 
                        key={type}
                        onClick={() => setSalesTypeFilter(type)}
                        style={{ 
                          padding: "0.8rem 1.2rem", 
                          border: "none", 
                          background: salesTypeFilter === type ? (type === 'WEB' ? '#3b82f6' : type === 'OFFLINE' ? '#10b981' : '#6366f1') : "transparent",
                          color: salesTypeFilter === type ? "white" : "var(--admin-text-muted)",
                          cursor: "pointer",
                          fontWeight: "bold",
                          fontSize: "0.8rem",
                          transition: "0.2s"
                        }}
                      >
                        {type === 'WEB' ? 'ONLINE' : type}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="unified-sales-container" style={{ 
                  maxHeight: "450px", 
                  overflowY: "auto", 
                  overflowX: "auto", 
                  border: "1px solid var(--admin-border)",
                  borderRadius: "8px",
                  position: "relative",
                  width: "100%",
                  boxSizing: "border-box"
                }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9rem" }}>
                    <thead style={{ position: "sticky", top: 0, zIndex: 2 }}>
                      <tr style={{ background: "#111", color: "white", textAlign: "left" }}>
                        <th style={{ padding: "0.7rem 1rem" }}>Customer / Type</th>
                        <th style={{ padding: "0.7rem 1rem" }}>Date & Details</th>
                        <th style={{ padding: "0.7rem 1rem", textAlign: "right" }}>Sale Price</th>
                        <th style={{ padding: "0.7rem 1rem", textAlign: "right" }}>Cost (COGS)</th>
                        <th style={{ padding: "0.7rem 1rem", textAlign: "right" }}>Margin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {unifiedSales.map((s, i) => {
                        const margin = s.revenue - s.cogs;
                        return (
                          <tr key={i} style={{ borderBottom: "1px solid var(--admin-border)", background: i % 2 === 0 ? "rgba(255,255,255,0.02)" : "transparent" }}>
                            <td style={{ padding: "0.7rem 1rem" }}>
                              <div style={{ fontWeight: "bold", display: "flex", alignItems: "center", gap: "0.5rem", whiteSpace: "nowrap" }}>
                                <span style={{ fontSize: "0.6rem", padding: "2px 6px", borderRadius: "4px", background: s.type === 'WEB' ? "#3b82f6" : "#10b981", color: "white", flexShrink: 0 }}>
                                  {s.type === 'WEB' ? 'ONLINE' : s.type}
                                </span>
                                <span style={{ textTransform: "capitalize" }}>{s.customer}</span>
                              </div>
                              <div style={{ fontSize: "0.75rem", opacity: 0.7 }}>{s.contact}</div>
                            </td>
                            <td style={{ padding: "0.7rem 1rem", color: effectiveTheme === 'dark' ? "#94a3b8" : "#666" }}>
                              <div style={{ fontSize: "0.85rem" }}>{s.date ? `${new Date(s.date).toLocaleString('en-US', { hour12: true, timeZone: 'Asia/Kathmandu' })} (${new NepaliDate(new Date(s.date)).format('DD MMMM YYYY')} BS)` : "—"}</div>
                              <div style={{ fontSize: "0.7rem", fontStyle: "italic", textTransform: "capitalize" }}>{s.desc}</div>
                            </td>
                            <td style={{ padding: "0.7rem 1rem", textAlign: "right", whiteSpace: "nowrap" }}>Rs. {s.revenue.toLocaleString()}</td>
                            <td style={{ padding: "0.7rem 1rem", textAlign: "right", color: "#f87171", whiteSpace: "nowrap" }}>Rs. {s.cogs.toLocaleString()}</td>
                            <td style={{ padding: "0.7rem 1rem", textAlign: "right", fontWeight: "bold", color: margin >= 0 ? "#4ade80" : "#f87171", whiteSpace: "nowrap" }}>
                              {margin >= 0 ? "+" : ""}Rs. {margin.toLocaleString()}
                            </td>
                          </tr>
                        );
                      })}
                      {unifiedSales.length === 0 && (
                        <tr>
                          <td colSpan={5} style={{ padding: "3rem", textAlign: "center", color: "var(--admin-text-muted)" }}>No records found matching your search/filter.</td>
                        </tr>
                      )}
                    </tbody>
                    <tfoot style={{ position: "sticky", bottom: 0, zIndex: 2 }}>
                      <tr style={{ background: "#111", color: "white", fontWeight: "bold" }}>
                        <td colSpan={2} style={{ padding: "0.7rem 1rem" }}>TOTAL (FILTERED)</td>
                        <td style={{ padding: "0.7rem 1rem", textAlign: "right", whiteSpace: "nowrap" }}>Rs. {unifiedSales.reduce((sum,s)=>sum+s.revenue, 0).toLocaleString()}</td>
                        <td style={{ padding: "0.7rem 1rem", textAlign: "right", whiteSpace: "nowrap" }}>Rs. {unifiedSales.reduce((sum,s)=>sum+s.cogs, 0).toLocaleString()}</td>
                        <td style={{ padding: "0.7rem 1rem", textAlign: "right", color: "#4ade80", whiteSpace: "nowrap" }}>
                          Rs. {(unifiedSales.reduce((sum,s)=>sum+(s.revenue - s.cogs), 0)).toLocaleString()}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            );
          })()}
          </div>
        </div>
      )}

      {activeTab === "BALANCE_SHEET" && (() => {
        // Realized Cash vs Customer Credit (Accounts Receivable)
        const totalCustomerCreditSales = expenses
          .filter(e => e.type === "INCOME" && (e.category === "POS Store Sale (Credit)" || e.description?.includes("[Mode: CREDIT]")))
          .reduce((sum, e) => sum + Number(e.amount || 0), 0);
        const totalCustomerCreditCollected = expenses
          .filter(e => e.category === "Customer Khata Collection")
          .reduce((sum, e) => sum + Number(e.amount || 0), 0);
        const totalAccountsReceivable = Math.max(0, totalCustomerCreditSales - totalCustomerCreditCollected);

        const totalCashInflowAllTime = totalSalesRevenue + totalOtherIncome - totalAccountsReceivable;
        const totalCashOutflowAllTime = expenses
          .filter(e =>
            e.type !== "INCOME" &&
            e.category !== "Supplier Purchase (Credit)" &&
            !e.description?.includes("[Mode: CREDIT]")
          )
          .reduce((sum, e) => sum + Number(e.amount || 0), 0);
        const netCashAndBank = totalCashInflowAllTime - totalCashOutflowAllTime;

        const totalAssetsValue = netCashAndBank + totalAccountsReceivable + inventoryCostValue;
        const ownersEquity = totalAssetsValue - totalLiabilities;
        const capitalAndAdjustments = ownersEquity - netProfit;

        return (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "1.5rem", width: "100%", boxSizing: "border-box" }}>
          <div style={{ flex: "1 1 300px", border: "1px solid var(--admin-border)", padding: "1.5rem", background: "var(--admin-card)", borderRadius: "14px", boxSizing: "border-box" }}>
            <h2 style={{ borderBottom: "1px solid var(--admin-border)", paddingBottom: "0.85rem", margin: "0 0 1rem 0", color: "var(--admin-text)", fontSize: "1.2rem" }}>Assets</h2>
            <div style={{ fontSize: "0.7rem", fontWeight: "800", letterSpacing: "0.08em", color: "var(--admin-text-muted)", textTransform: "uppercase", marginBottom: "0.5rem" }}>Current Assets</div>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.65rem" }}>
              <span>Cash &amp; Bank Balance (Net)</span>
              <strong style={{ whiteSpace: "nowrap", color: netCashAndBank >= 0 ? "#10b981" : "#f87171" }}>
                {netCashAndBank >= 0 ? "" : "-"}Rs. {Math.abs(netCashAndBank).toLocaleString()}
              </strong>
            </div>
            <div style={{ fontSize: "0.72rem", color: "var(--admin-text-muted)", marginBottom: "0.85rem", marginTop: "-0.35rem" }}>
              Collected Rs. {totalCashInflowAllTime.toLocaleString()} − Cash Outflow Rs. {totalCashOutflowAllTime.toLocaleString()}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.65rem" }}>
              <span>Accounts Receivable (Customer Khata)</span>
              <strong style={{ whiteSpace: "nowrap", color: totalAccountsReceivable > 0 ? "#f59e0b" : "var(--admin-text)" }}>
                Rs. {totalAccountsReceivable.toLocaleString()}
              </strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.65rem" }}>
              <span>Current Inventory Value (At Cost)</span>
              <strong style={{ whiteSpace: "nowrap" }}>Rs. {inventoryCostValue.toLocaleString()}</strong>
            </div>
            <hr style={{ margin: "1.5rem 0 1rem", borderColor: "var(--admin-border)", opacity: 0.6 }} />
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", fontSize: "1.15rem", fontWeight: "800" }}>
              <span>Total Assets</span>
              <span style={{ whiteSpace: "nowrap" }}>Rs. {totalAssetsValue.toLocaleString()}</span>
            </div>
          </div>

          <div style={{ flex: "1 1 300px", border: "1px solid var(--admin-border)", padding: "1.5rem", background: "var(--admin-card)", borderRadius: "14px", boxSizing: "border-box" }}>
            <h2 style={{ borderBottom: "1px solid var(--admin-border)", paddingBottom: "0.85rem", margin: "0 0 1rem 0", color: "var(--admin-text)", fontSize: "1.2rem" }}>Liabilities &amp; Equity</h2>

            <div style={{ fontSize: "0.7rem", fontWeight: "800", letterSpacing: "0.08em", color: "var(--admin-text-muted)", textTransform: "uppercase", marginBottom: "0.5rem" }}>Liabilities</div>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.6rem" }}>
              <span>Pending Customer Refunds</span>
              <strong style={{ color: totalPendingRefunds > 0 ? "#ef4444" : "var(--admin-text)", whiteSpace: "nowrap" }}>Rs. {totalPendingRefunds.toLocaleString()}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.5rem" }}>
              <span>Accounts Payable (Supplier Credit)</span>
              <strong style={{ color: totalSupplierCredit > 0 ? "#ef4444" : "var(--admin-text)", whiteSpace: "nowrap" }}>Rs. {totalSupplierCredit.toLocaleString()}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", fontSize: "0.95rem", fontWeight: "700", borderTop: "1px dashed var(--admin-border)", paddingTop: "0.5rem", marginBottom: "1.2rem" }}>
              <span>Total Liabilities</span>
              <span style={{ color: totalLiabilities > 0 ? "#ef4444" : "#10b981", whiteSpace: "nowrap" }}>Rs. {totalLiabilities.toLocaleString()}</span>
            </div>

            <div style={{ fontSize: "0.7rem", fontWeight: "800", letterSpacing: "0.08em", color: "var(--admin-text-muted)", textTransform: "uppercase", marginBottom: "0.5rem" }}>Owner&apos;s Equity</div>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.5rem" }}>
              <span>Retained Profit (from P&amp;L)</span>
              <strong style={{ color: netProfit >= 0 ? "#10b981" : "#f87171", whiteSpace: "nowrap" }}>Rs. {netProfit.toLocaleString()}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.65rem" }}>
              <span>Opening Capital / Stock Equity</span>
              <strong style={{ whiteSpace: "nowrap" }}>Rs. {capitalAndAdjustments.toLocaleString()}</strong>
            </div>

            <hr style={{ margin: "1.25rem 0 1rem", borderColor: "var(--admin-border)", opacity: 0.6 }} />

            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", fontSize: "1.15rem", fontWeight: "800" }}>
              <span>Total Liabilities &amp; Equity</span>
              <span style={{ whiteSpace: "nowrap", color: "#10b981" }}>Rs. {(totalLiabilities + ownersEquity).toLocaleString()}</span>
            </div>
            <p style={{ fontSize: "0.72rem", color: "var(--admin-text-muted)", marginTop: "0.45rem", marginBottom: 0 }}>
              ✓ Balanced: Assets (Rs. {totalAssetsValue.toLocaleString()}) = Liabilities + Equity (Rs. {(totalLiabilities + ownersEquity).toLocaleString()})
            </p>
          </div>
        </div>
        );
      })()}

      {activeTab === "STOCK" && (
        <div>
          {isAdmin && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", marginBottom: "2rem", width: "100%", boxSizing: "border-box" }}>
              <div style={{ padding: "1.2rem", background: "#111", color: "white", flex: "1 1 200px", borderRadius: "8px", boxSizing: "border-box" }}>
                <p style={{ fontSize: "0.85rem", opacity: 0.8 }}>Total Items in Warehouse</p>
                <h2 style={{ fontSize: "1.4rem", marginTop: "0.3rem" }}>{inventoryUnits} Units</h2>
              </div>
              <div style={{ padding: "1.2rem", background: "var(--admin-card)", border: "1px solid var(--admin-border)", flex: "1 1 200px", borderRadius: "8px", boxSizing: "border-box" }}>
                <p style={{ color: "var(--admin-text-muted)", fontSize: "0.85rem" }}>Capital Locked (Cost Value)</p>
                <h2 style={{ color: "#ef4444", whiteSpace: "nowrap", fontSize: "1.4rem", marginTop: "0.3rem" }}>Rs. {inventoryCostValue.toLocaleString()}</h2>
              </div>
              <div style={{ padding: "1.2rem", background: "var(--admin-card)", border: "1px solid var(--admin-border)", flex: "1 1 200px", borderRadius: "8px", boxSizing: "border-box" }}>
                <p style={{ color: "var(--admin-text-muted)", fontSize: "0.85rem" }}>Potential Revenue (Retail Value)</p>
                <h2 style={{ color: "#10b981", whiteSpace: "nowrap", fontSize: "1.4rem", marginTop: "0.3rem" }}>Rs. {inventoryRetailValue.toLocaleString()}</h2>
              </div>
            </div>
          )}

          {!isAdmin && (
            <div style={{ padding: "1.5rem", background: "#111", color: "white", marginBottom: "2rem", borderRadius: "8px" }}>
              <p>Total Inventory Available</p>
              <h2>{inventoryUnits} Units Across All Products</h2>
            </div>
          )}

          {(() => {
            const term = stockSearch.trim().toLowerCase();
            const filteredStockProducts = term
              ? products.filter(p =>
                  (p.name || "").toLowerCase().includes(term) ||
                  (p.category || "").toLowerCase().includes(term) ||
                  (p.sizes || "").toLowerCase().includes(term)
                )
              : products;

            return (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "0.85rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flex: 1, minWidth: "240px" }}>
                    <input
                      type="search"
                      placeholder="🔍 Search product, category, or size..."
                      value={stockSearch}
                      onChange={(e) => setStockSearch(e.target.value)}
                      style={{
                        flex: 1,
                        maxWidth: "420px",
                        padding: "0.62rem 0.9rem",
                        borderRadius: "10px",
                        border: "1px solid var(--admin-border)",
                        background: "var(--admin-card)",
                        color: "var(--admin-text)",
                        fontSize: "0.85rem",
                        outline: "none",
                      }}
                    />
                    {stockSearch && (
                      <button
                        type="button"
                        onClick={() => setStockSearch("")}
                        style={{
                          padding: "0.58rem 0.85rem",
                          borderRadius: "9px",
                          border: "1px solid var(--admin-border)",
                          background: "var(--admin-card)",
                          color: "var(--admin-text-muted)",
                          fontSize: "0.78rem",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        Clear ✕
                      </button>
                    )}
                  </div>
                  <span style={{ fontSize: "0.76rem", fontWeight: 700, color: "var(--admin-text-muted)", whiteSpace: "nowrap" }}>
                    Showing <span style={{ color: "#818cf8" }}>{filteredStockProducts.length}</span> of {products.length} items
                  </span>
                </div>

                <div style={{ overflowX: "auto", width: "100%", border: "1px solid var(--admin-border)", borderRadius: "10px" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", background: "var(--admin-card)", color: "var(--admin-text)" }}>
              <thead style={{ background: "var(--admin-bg)" }}>
                <tr>
                  <th style={{ padding: "1rem", borderBottom: "2px solid var(--admin-border)", textAlign: "left", whiteSpace: "nowrap" }}>Product</th>
                  <th style={{ padding: "1rem", borderBottom: "2px solid var(--admin-border)", whiteSpace: "nowrap" }}>Stock Units</th>
                  {isAdmin && (
                    <>
                      <th style={{ padding: "1rem", borderBottom: "2px solid var(--admin-border)", whiteSpace: "nowrap" }}>Unit Cost</th>
                      <th style={{ padding: "1rem", borderBottom: "2px solid var(--admin-border)", whiteSpace: "nowrap" }}>Retail Price</th>
                      <th style={{ padding: "1rem", borderBottom: "2px solid var(--admin-border)", background: effectiveTheme === 'dark' ? '#450a0a' : '#fee2e2', color: effectiveTheme === 'dark' ? '#fecaca' : '#b91c1c', whiteSpace: "nowrap" }}>Total Cost Vol.</th>
                      <th style={{ padding: "1rem", borderBottom: "2px solid var(--admin-border)", background: effectiveTheme === 'dark' ? '#064e3b' : '#dcfce7', color: effectiveTheme === 'dark' ? '#a7f3d0' : '#15803d', whiteSpace: "nowrap" }}>Retail Potential</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {filteredStockProducts.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 6 : 2} style={{ padding: "2rem", textAlign: "center", color: "var(--admin-text-muted)", fontStyle: "italic" }}>
                      No products matched &quot;{stockSearch}&quot;.
                    </td>
                  </tr>
                ) : filteredStockProducts.map(p => {
                  const parsedSizes = typeof p.sizes === "string" && p.sizes.trim() !== ""
                    ? p.sizes
                        .split(",")
                        .map((entry: string) => entry.trim())
                        .filter(Boolean)
                        .map((entry: string) => {
                          const [rawSize, rawQty] = entry.split(":");
                          return {
                            size: (rawSize || "").trim(),
                            qty: rawQty !== undefined ? Number(rawQty.trim()) : null,
                          };
                        })
                        .filter((s: { size: string; qty: number | null }) => s.size)
                    : [];
                  return (
                  <tr key={p.id} style={{ borderBottom: "1px solid var(--admin-border)" }}>
                    <td style={{ padding: "0.85rem 1rem" }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, textTransform: "capitalize", whiteSpace: "nowrap" }}>{p.name}</div>
                        {parsedSizes.length > 0 && (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem", marginTop: "0.35rem" }}>
                              {parsedSizes.map((s: { size: string; qty: number | null }, sIdx: number) => {
                                const isOut = s.qty !== null && s.qty <= 0;
                                const isLow = s.qty !== null && s.qty === 1;
                                return (
                                  <span
                                    key={sIdx}
                                    style={{
                                      fontSize: "0.66rem",
                                      fontWeight: 700,
                                      padding: "2px 6px",
                                      borderRadius: "5px",
                                      whiteSpace: "nowrap",
                                      background: isOut
                                        ? "rgba(239, 68, 68, 0.14)"
                                        : isLow
                                        ? "rgba(245, 158, 11, 0.16)"
                                        : "rgba(148, 163, 184, 0.14)",
                                      color: isOut
                                        ? "#f87171"
                                        : isLow
                                        ? "#fbbf24"
                                        : "var(--admin-text-muted)",
                                      border: `1px solid ${
                                        isOut
                                          ? "rgba(239, 68, 68, 0.28)"
                                          : isLow
                                          ? "rgba(245, 158, 11, 0.3)"
                                          : "rgba(148, 163, 184, 0.2)"
                                      }`,
                                    }}
                                  >
                                    {s.size}{s.qty !== null && !isNaN(s.qty) ? `: ${s.qty}` : ""}
                                  </span>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: "1rem", textAlign: "center", fontWeight: "bold" }}>{p.stock}</td>
                    {isAdmin && (
                      <>
                        <td style={{ padding: "1rem", textAlign: "center", color: "red", whiteSpace: "nowrap" }}>Rs.{p.cost}</td>
                        <td style={{ padding: "1rem", textAlign: "center", color: "green", whiteSpace: "nowrap" }}>Rs.{p.price}</td>
                        <td style={{ padding: "1rem", textAlign: "center", whiteSpace: "nowrap" }}>Rs.{(p.stock * (p.cost || 0)).toLocaleString()}</td>
                        <td style={{ padding: "1rem", textAlign: "center", fontWeight: "bold", whiteSpace: "nowrap" }}>Rs.{(p.stock * p.price).toLocaleString()}</td>
                      </>
                    )}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
              </>
            );
          })()}

          <div style={{ marginTop: "3rem" }}>
            <h3 style={{ color: "#ef4444", borderBottom: "1px solid var(--admin-border)", paddingBottom: "0.5rem" }}>⚠️ Inventory Damage / Loss History</h3>
            <div style={{ overflowX: "auto", width: "100%", border: "1px solid var(--admin-border)", borderRadius: "8px", marginTop: "1rem" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", background: "var(--admin-card)" }}>
                <thead style={{ background: "rgba(239, 68, 68, 0.1)" }}>
                  <tr>
                    <th style={{ padding: "0.7rem", textAlign: "left", whiteSpace: "nowrap" }}>Date</th>
                    <th style={{ padding: "0.7rem", textAlign: "left", whiteSpace: "nowrap" }}>Product & Quantity</th>
                    <th style={{ padding: "0.7rem", textAlign: "right", whiteSpace: "nowrap" }}>Capital Loss (Cost Value)</th>
                  </tr>
                </thead>
                <tbody>
                  {expenses
                    .filter(e => e.category === "Inventory Damage / Loss" || e.description.includes("[DAMAGED"))
                    .map((e, i) => (
                      <tr key={i} style={{ borderBottom: "1px solid var(--admin-border)" }}>
                        <td style={{ padding: "0.7rem", fontSize: "0.85rem", whiteSpace: "nowrap" }}>{new Date(e.date).toLocaleDateString()}</td>
                        <td style={{ padding: "0.7rem", whiteSpace: "nowrap" }}>{e.description}</td>
                        <td style={{ padding: "0.7rem", textAlign: "right", color: "#ef4444", fontWeight: "bold", whiteSpace: "nowrap" }}>Rs. {e.amount.toLocaleString()}</td>
                      </tr>
                    ))}
                  {expenses.filter(e => e.category === "Inventory Damage / Loss" || e.description.includes("[DAMAGED")).length === 0 && (
                    <tr>
                      <td colSpan={3} style={{ padding: "2rem", textAlign: "center", color: "#999", fontStyle: "italic" }}>No damage records found. Stock is healthy!</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === "RETURNS" && (
        <div style={{ maxWidth: "900px" }}>
          {/* Pending Requests Section */}
          <div style={{ marginBottom: "3rem" }}>
            <h2 style={{ borderBottom: "2px solid var(--admin-text)", paddingBottom: "0.5rem", marginBottom: "1.5rem", color: "var(--admin-text)" }}>📋 Pending Customer Return Requests</h2>

            {returnRequests.filter(r => r.status === 'PENDING').length === 0 ? (
              <p style={{ color: "var(--admin-text-muted)", fontStyle: "italic", padding: "2rem", background: "var(--admin-bg)", textAlign: "center", border: "1px dashed var(--admin-border)", borderRadius: "8px" }}>
                No pending return requests from customers.
              </p>
            ) : (
              <div style={{ display: "grid", gap: "1rem" }}>
                {returnRequests.filter(r => r.status === 'PENDING').map((req) => (
                  <div key={req.id} style={{ background: "var(--admin-card)", border: "1px solid var(--admin-border)", color: "var(--admin-text)", padding: "1.5rem", display: "flex", justifyContent: "space-between", alignItems: "center", borderRadius: "8px" }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: "flex", gap: "1rem", alignItems: "baseline", marginBottom: "0.5rem" }}>
                        <span style={{ fontWeight: "800", fontSize: "1.1rem" }}>{req.customer_name}</span>
                        <span style={{ color: "var(--admin-text-muted)", fontSize: "0.85rem" }}>{req.customer_phone}</span>
                        <span style={{ color: "var(--admin-text-muted)", fontSize: "0.8rem", opacity: 0.7 }}>{new Date(req.created_at).toLocaleString('en-US', { hour12: true, timeZone: 'Asia/Kathmandu' })} ({new NepaliDate(new Date(req.created_at)).format('DD MMMM YYYY')} BS)</span>
                      </div>
                      <div style={{ marginBottom: "0.5rem" }}>
                        <strong style={{ color: "#ef4444" }}>Product: </strong>
                        <span>{req.product_name} (x{req.quantity})</span>
                        {(() => {
                          const prod = products.find(p => p.id?.toString() === req.product_id?.toString() || p.id === req.product_id);
                          if (prod) {
                            return (
                              <span style={{ marginLeft: "0.5rem", color: "#10b981", fontWeight: "bold", fontSize: "0.85rem" }}>
                                [Sold for: NPR {(prod.price * (req.quantity || 1)).toLocaleString()}]
                              </span>
                            );
                          }
                          return null;
                        })()}
                      </div>
                      <div>
                        <strong>Reason: </strong>
                        <span style={{ color: "var(--admin-text-muted)", fontSize: "0.9rem" }}>{req.reason || "No reason provided"}</span>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "0.8rem", position: "relative", zIndex: 10, alignItems: "center" }}>
                      {approvingReqId === req.id ? (
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "0.4rem" }}>
                          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", background: effectiveTheme === 'dark' ? '#064e3b' : '#f0fdf4', padding: "0.5rem", borderRadius: "4px", border: "1px solid #10b981" }}>
                            <input
                              type="number"
                              placeholder="Refund Amt"
                              value={tempRefundAmt}
                              onChange={(e) => setTempRefundAmt(e.target.value)}
                              style={{ width: "120px", padding: "0.4rem", border: "1px solid #10b981", borderRadius: "4px", background: 'var(--admin-card)', color: 'var(--admin-text)' }}
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleApproveReturn(req)}
                              disabled={retLoading}
                              style={{ background: "#10b981", color: "white", border: "none", padding: "0.4rem 0.8rem", fontWeight: "bold", cursor: "pointer", borderRadius: "4px", fontSize: "0.8rem" }}
                            >
                              {retLoading ? "..." : "CONFIRM"}
                            </button>
                            <button
                              type="button"
                              onClick={() => { setApprovingReqId(null); setTempRefundAmt(""); }}
                              style={{ background: "transparent", color: "var(--admin-text-muted)", border: "none", padding: "0.4rem", cursor: "pointer", fontSize: "1.2rem", lineHeight: 1 }}
                              title="Cancel"
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setApprovingReqId(req.id); }}
                            disabled={retLoading}
                            style={{ background: "#10b981", color: "white", border: "none", padding: "0.6rem 1.2rem", fontWeight: "bold", cursor: "pointer", borderRadius: "8px" }}
                          >
                            APPROVE
                          </button>
                          <button
                            type="button"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleRejectReturn(req.id); }}
                            disabled={retLoading}
                            style={{ background: "transparent", color: "#ef4444", border: "1px solid #ef4444", padding: "0.6rem 1.2rem", fontWeight: "bold", cursor: "pointer", borderRadius: "8px" }}
                          >
                            REJECT
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Recently Processed Requests */}
            {returnRequests.filter(r => r.status !== 'PENDING').length > 0 && (
              <div style={{ marginTop: "2rem" }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h4 style={{ color: "var(--admin-text-muted)", margin: 0 }}>History (Approved/Rejected)</h4>
                  {isAdmin && (
                    <button 
                      onClick={() => {
                        setModalConfig({
                          show: true,
                          title: "Clear Return History",
                          message: "⚠️ ARE YOU SURE? This will permanently delete ALL Approved and Rejected return records from your history. This action cannot be undone.",
                          confirmLabel: "Yes, Clear All History",
                          type: 'danger',
                          action: async () => {
                            setModalConfig(prev => ({ ...prev, show: false }));
                            const res = await fetch('/api/returns?clearHistory=true', { method: 'DELETE' });
                            if (res.ok) fetchData();
                            else alert("Failed to clear history.");
                          }
                        });
                      }}
                      style={{ 
                        background: 'none', 
                        border: '1px solid #ef4444', 
                        color: '#ef4444', 
                        padding: '0.4rem 0.8rem', 
                        borderRadius: '4px', 
                        fontSize: '0.75rem', 
                        cursor: 'pointer',
                        fontWeight: 'bold',
                        transition: 'all 0.2s'
                      }}
                      onMouseOver={(e) => { e.currentTarget.style.background = 'rgba(239, 68, 68, 0.1)'; }}
                      onMouseOut={(e) => { e.currentTarget.style.background = 'none'; }}
                    >
                      🗑️ Clear All History
                    </button>
                  )}
                </div>
                <div style={{ display: "grid", gap: "0.5rem" }}>
                  {returnRequests.filter(r => r.status !== 'PENDING').slice(0, 5).map((req) => (
                    <div key={req.id} style={{ fontSize: "0.85rem", display: "flex", justifyContent: "space-between", background: "var(--admin-card)", padding: "0.6rem 1rem", border: "1px solid var(--admin-border)", borderRadius: "4px", opacity: 0.8 }}>
                      <span style={{ color: "var(--admin-text)" }}>{req.customer_name} — {req.product_name}</span>
                      <strong style={{ color: req.status === 'APPROVED' ? '#10b981' : '#ef4444' }}>{req.status}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
        {!embedded && (
        <footer style={{ marginTop: '4rem', padding: '2rem 0', textAlign: 'center', borderTop: '1px solid var(--admin-border)', color: 'var(--admin-text-muted)', fontSize: '0.8rem', opacity: 0.6 }}>
          <p>&copy; {new Date().getFullYear()} The Meatly Admin Suite • Accounting & Finance Edition</p>
          <p style={{ marginTop: '0.5rem' }}>Secure Financial Environment</p>
        </footer>
        )}
      </div>

      <PrintableBill printingOrders={printingOrders} />
      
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
