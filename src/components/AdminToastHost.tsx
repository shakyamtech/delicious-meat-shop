"use client";

import { useState, useEffect, useCallback } from "react";

type ToastType = "success" | "error" | "warning" | "info";

interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

function detectToastType(message: string): ToastType {
  const lower = message.toLowerCase();
  if (
    lower.includes("fail") ||
    lower.includes("error") ||
    lower.includes("invalid") ||
    lower.includes("denied") ||
    lower.includes("cannot") ||
    lower.includes("not match") ||
    lower.includes("missing") ||
    lower.includes("unable") ||
    lower.includes("unauthorized")
  ) {
    return "error";
  }
  if (
    lower.includes("warning") ||
    lower.includes("cancelled") ||
    lower.includes("canceled") ||
    lower.includes("please ")
  ) {
    return "warning";
  }
  if (
    lower.includes("success") ||
    lower.includes("cleared") ||
    lower.includes("updated") ||
    lower.includes("saved") ||
    lower.includes("added") ||
    lower.includes("created") ||
    lower.includes("deleted") ||
    lower.includes("recorded") ||
    lower.includes("verified") ||
    lower.includes("changed") ||
    lower.includes("completed")
  ) {
    return "success";
  }
  return "info";
}

function stripLeadingEmoji(text: string): string {
  return text.replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u200D]+\s*/gu, "").trim();
}

const TOAST_STYLES: Record<ToastType, { border: string; accent: string; bgIcon: string; label: string }> = {
  success: {
    border: "rgba(16, 185, 129, 0.45)",
    accent: "#10b981",
    bgIcon: "rgba(16, 185, 129, 0.16)",
    label: "Success",
  },
  error: {
    border: "rgba(239, 68, 68, 0.45)",
    accent: "#ef4444",
    bgIcon: "rgba(239, 68, 68, 0.16)",
    label: "Error",
  },
  warning: {
    border: "rgba(245, 158, 11, 0.45)",
    accent: "#f59e0b",
    bgIcon: "rgba(245, 158, 11, 0.16)",
    label: "Notice",
  },
  info: {
    border: "rgba(99, 102, 241, 0.45)",
    accent: "#818cf8",
    bgIcon: "rgba(99, 102, 241, 0.16)",
    label: "Info",
  },
};

export default function AdminToastHost() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((rawMessage: unknown, explicitType?: ToastType) => {
    const text = stripLeadingEmoji(String(rawMessage ?? ""));
    if (!text) return;
    const type = explicitType || detectToastType(text);
    const id = Date.now() + Math.floor(Math.random() * 10000);

    setToasts((prev) => [...prev.slice(-4), { id, message: text, type }]);

    window.setTimeout(() => {
      dismissToast(id);
    }, 4500);
  }, [dismissToast]);

  useEffect(() => {
    const originalAlert = window.alert;

    window.alert = (msg?: unknown) => {
      pushToast(msg);
    };

    const handleCustomToast = (e: Event) => {
      const detail = (e as CustomEvent<{ message?: string; type?: ToastType }>).detail;
      if (detail?.message) pushToast(detail.message, detail.type);
    };

    window.addEventListener("admin-toast", handleCustomToast);

    return () => {
      window.alert = originalAlert;
      window.removeEventListener("admin-toast", handleCustomToast);
    };
  }, [pushToast]);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="no-print"
      style={{
        position: "fixed",
        bottom: "88px",
        right: "24px",
        zIndex: 20000,
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        width: "min(380px, calc(100vw - 32px))",
        pointerEvents: "none",
      }}
    >
      {toasts.map((toast) => {
        const meta = TOAST_STYLES[toast.type];
        return (
          <div
            key={toast.id}
            role="status"
            style={{
              pointerEvents: "auto",
              position: "relative",
              overflow: "hidden",
              display: "flex",
              alignItems: "flex-start",
              gap: "12px",
              padding: "13px 14px 15px",
              borderRadius: "14px",
              background: "rgba(15, 23, 42, 0.94)",
              backdropFilter: "blur(12px)",
              border: `1px solid ${meta.border}`,
              boxShadow: "0 16px 40px rgba(0, 0, 0, 0.35), 0 0 0 1px rgba(255,255,255,0.04) inset",
              color: "#f8fafc",
              animation: "meatlyToastIn 0.28s cubic-bezier(0.16, 1, 0.3, 1)",
            }}
          >
            <div
              style={{
                width: "28px",
                height: "28px",
                borderRadius: "8px",
                background: meta.bgIcon,
                color: meta.accent,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                marginTop: "1px",
              }}
            >
              {toast.type === "success" && (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              )}
              {toast.type === "error" && (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              )}
              {toast.type === "warning" && (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
              )}
              {toast.type === "info" && (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="16" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12.01" y2="8" />
                </svg>
              )}
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: "0.7rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: meta.accent, marginBottom: "2px" }}>
                {meta.label}
              </div>
              <div style={{ fontSize: "0.84rem", lineHeight: 1.45, color: "#e2e8f0", wordBreak: "break-word" }}>
                {toast.message}
              </div>
            </div>

            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              style={{
                background: "transparent",
                border: "none",
                color: "#94a3b8",
                cursor: "pointer",
                padding: "2px 4px",
                fontSize: "0.85rem",
                lineHeight: 1,
                flexShrink: 0,
              }}
            >
              ✕
            </button>

            <div
              style={{
                position: "absolute",
                left: 0,
                bottom: 0,
                height: "3px",
                width: "100%",
                background: meta.accent,
                opacity: 0.85,
                transformOrigin: "left",
                animation: "meatlyToastProgress 4.5s linear forwards",
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
