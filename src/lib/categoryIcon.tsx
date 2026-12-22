import React from "react";

const FALLBACK_COLORS = [
  { fg: "#ef4444", bg: "rgba(239, 68, 68, 0.14)" },
  { fg: "#38bdf8", bg: "rgba(14, 165, 233, 0.14)" },
  { fg: "#34d399", bg: "rgba(16, 185, 129, 0.14)" },
  { fg: "#fbbf24", bg: "rgba(245, 158, 11, 0.14)" },
  { fg: "#a78bfa", bg: "rgba(139, 92, 246, 0.14)" },
  { fg: "#fb7185", bg: "rgba(244, 63, 94, 0.14)" },
  { fg: "#2dd4bf", bg: "rgba(20, 184, 166, 0.14)" },
  { fg: "#818cf8", bg: "rgba(99, 102, 241, 0.14)" },
];

function hashString(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function getCategoryIconMeta(name: string): {
  fg: string;
  bg: string;
  svg: React.ReactNode;
} {
  const n = (name || "").toLowerCase().trim();

  // Meat / Poultry / Chicken / Buff / Pork / Mutton
  if (/meat|poultry|chicken|buff|pork|mutton|beef|lamb|keema|steak|sausage/.test(n)) {
    return {
      fg: "#fb7185",
      bg: "rgba(244, 63, 94, 0.14)",
      svg: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z" />
          <path d="M2 9v1c0 1.1.9 2 2 2h1" />
        </svg>
      ),
    };
  }

  // Frozen / Cold / Ice / Momo / Nuggets
  if (/frozen|cold|ice|momo|nugget|fries|pack|chilled|seafood|fish|prawn/.test(n)) {
    return {
      fg: "#38bdf8",
      bg: "rgba(14, 165, 233, 0.14)",
      svg: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="2" x2="12" y2="22" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <path d="m20 16-4-4 4-4" />
          <path d="m4 8 4 4-4 4" />
          <path d="m16 4-4 4-4-4" />
          <path d="m8 20 4-4 4 4" />
        </svg>
      ),
    };
  }

  // Dairy / Milk / Paneer / Cheese / Ghee / Curd / Butter
  if (/dairy|milk|paneer|cheese|ghee|curd|yogurt|butter|cream|dahi/.test(n)) {
    return {
      fg: "#a78bfa",
      bg: "rgba(139, 92, 246, 0.14)",
      svg: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 2h8" />
          <path d="M9 2v2.789a4 4 0 0 1-.672 2.219l-.656.984A4 4 0 0 0 7 10.212V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-9.789a4 4 0 0 0-.672-2.219l-.656-.984A4 4 0 0 1 15 4.788V2" />
          <path d="M7 15a6.472 6.472 0 0 1 5 0 6.47 6.47 0 0 0 5 0" />
        </svg>
      ),
    };
  }

  // Bakery / Bread / Cake / Bun
  if (/bakery|bread|bun|cake|pastry|toast|cookie|biscuit/.test(n)) {
    return {
      fg: "#fbbf24",
      bg: "rgba(245, 158, 11, 0.14)",
      svg: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2C6.5 2 2 5.5 2 9.5c0 2 1.2 3.8 3 5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4.5c1.8-1.2 3-3 3-5C22 5.5 17.5 2 12 2z" />
          <line x1="8" y1="8" x2="8" y2="12" />
          <line x1="12" y1="7" x2="12" y2="12" />
          <line x1="16" y1="8" x2="16" y2="12" />
        </svg>
      ),
    };
  }

  // Bulk / Wholesale / Crate / Box
  if (/bulk|wholesale|crate|box|combo|family|party|bbq|grill/.test(n)) {
    return {
      fg: "#34d399",
      bg: "rgba(16, 185, 129, 0.14)",
      svg: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <path d="m3.3 7 8.7 5 8.7-5" />
          <path d="M12 22V12" />
        </svg>
      ),
    };
  }

  // Spices / Masala / Sauce / Marinade / Grocery
  if (/spice|masala|sauce|oil|marinade|pickle|achar|grocery|egg/.test(n)) {
    return {
      fg: "#2dd4bf",
      bg: "rgba(20, 184, 166, 0.14)",
      svg: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z" />
        </svg>
      ),
    };
  }

  // Fallback Tag icon
  const palette = FALLBACK_COLORS[hashString(n) % FALLBACK_COLORS.length];
  return {
    fg: palette.fg,
    bg: palette.bg,
    svg: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
        <line x1="7" y1="7" x2="7.01" y2="7" />
      </svg>
    ),
  };
}
