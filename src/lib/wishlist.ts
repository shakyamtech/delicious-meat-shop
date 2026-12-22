export interface WishlistItem {
  id: string;
  name: string;
  price: number;
  image: string;
  category?: string;
  stock?: number;
  sizes?: string;
  cost?: number;
}

const STORAGE_KEY = "meatly_saved_wishlist";

export function getWishlist(): WishlistItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function isInWishlist(id: string | number): boolean {
  const target = String(id);
  return getWishlist().some((item) => String(item.id) === target);
}

function saveWishlist(items: WishlistItem[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(
    new CustomEvent("wishlist-updated", { detail: { count: items.length, items } })
  );
}

export function toggleWishlistItem(item: WishlistItem): {
  saved: boolean;
  items: WishlistItem[];
} {
  const current = getWishlist();
  const target = String(item.id);
  const exists = current.some((w) => String(w.id) === target);

  let updated: WishlistItem[];
  if (exists) {
    updated = current.filter((w) => String(w.id) !== target);
  } else {
    updated = [
      {
        id: target,
        name: item.name,
        price: Number(item.price || 0),
        image: item.image || "",
        category: item.category || "",
        stock: item.stock,
        sizes: item.sizes || "",
        cost: item.cost,
      },
      ...current,
    ];
  }

  saveWishlist(updated);
  return { saved: !exists, items: updated };
}

export function removeWishlistItem(id: string | number): WishlistItem[] {
  const target = String(id);
  const updated = getWishlist().filter((w) => String(w.id) !== target);
  saveWishlist(updated);
  return updated;
}

export function clearWishlist(): void {
  saveWishlist([]);
}
