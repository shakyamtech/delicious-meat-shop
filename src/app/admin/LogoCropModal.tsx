"use client";

import { useState, useEffect, useRef } from "react";

interface LogoCropModalProps {
  file: File | null;
  isUploading?: boolean;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void;
}

const CROP_W = 360;
const CROP_H = 120; // 3:1 ratio matching SiteLogo (120px x 40px)
const OUT_W = 900;
const OUT_H = 300; // crisp 3:1 transparent PNG

export default function LogoCropModal({
  file,
  isUploading = false,
  onCancel,
  onConfirm,
}: LogoCropModalProps) {
  const [imgSrc, setImgSrc] = useState<string>("");
  const [natSize, setNatSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [previewBg, setPreviewBg] = useState<"light" | "dark">("light");
  const [isExporting, setIsExporting] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setImgSrc(url);
    setNatSize({ w: 0, h: 0 });
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!file || !imgSrc) return null;

  // Use Math.min (contain) as base scale so the full logo is visible by default.
  // Users can zoom in to crop margins/excess parts or zoom out for more padding.
  const baseScale =
    natSize.w && natSize.h ? Math.min(CROP_W / natSize.w, CROP_H / natSize.h) : 1;
  const effectiveScale = baseScale * zoom;
  const dispW = natSize.w * effectiveScale;
  const dispH = natSize.h * effectiveScale;

  // Allow free positioning within generous bounds so users can align any part of the logo
  const clampOffset = (nx: number, ny: number, w = dispW, h = dispH) => {
    const maxX = Math.max(CROP_W * 0.45, Math.abs(w - CROP_W) / 2 + 20);
    const maxY = Math.max(CROP_H * 0.45, Math.abs(h - CROP_H) / 2 + 20);
    return {
      x: Math.min(maxX, Math.max(-maxX, nx)),
      y: Math.min(maxY, Math.max(-maxY, ny)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    setDragging(true);
    setDragStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    setOffset(clampOffset(e.clientX - dragStart.x, e.clientY - dragStart.y));
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const handleZoomChange = (newZoom: number) => {
    setZoom(newZoom);
    const nextScale = baseScale * newZoom;
    setOffset((prev) =>
      clampOffset(prev.x, prev.y, natSize.w * nextScale, natSize.h * nextScale)
    );
  };

  const handleFillFrame = () => {
    if (!natSize.w || !natSize.h) return;
    const coverScale = Math.max(CROP_W / natSize.w, CROP_H / natSize.h);
    const targetZoom = Math.min(4, Math.max(0.4, coverScale / baseScale));
    setZoom(targetZoom);
    setOffset({ x: 0, y: 0 });
  };

  const handleResetFit = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleExport = () => {
    if (!imgRef.current || !natSize.w) return;
    setIsExporting(true);

    const canvas = document.createElement("canvas");
    canvas.width = OUT_W;
    canvas.height = OUT_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setIsExporting(false);
      return;
    }

    // Keep transparent background for clean logo rendering
    ctx.clearRect(0, 0, OUT_W, OUT_H);

    const scaleToOut = OUT_W / CROP_W;
    const drawW = dispW * scaleToOut;
    const drawH = dispH * scaleToOut;
    const drawX = (OUT_W - drawW) / 2 + offset.x * scaleToOut;
    const drawY = (OUT_H - drawH) / 2 + offset.y * scaleToOut;

    ctx.drawImage(imgRef.current, drawX, drawY, drawW, drawH);

    canvas.toBlob(
      (blob) => {
        setIsExporting(false);
        if (!blob) return;
        const croppedFile = new File([blob], "logo.png", { type: "image/png" });
        onConfirm(croppedFile);
      },
      "image/png"
    );
  };

  const previewScale = 120 / CROP_W; // SiteLogo renders at 120x40
  const busy = isExporting || isUploading;

  return (
    <div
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
        style={{
          background: "var(--admin-card, #1e293b)",
          color: "var(--admin-text, #f8fafc)",
          border: "1px solid var(--admin-border, #334155)",
          borderRadius: "20px",
          width: "100%",
          maxWidth: "560px",
          padding: "1.5rem",
          boxShadow: "0 24px 60px rgba(0,0,0,0.45)",
          maxHeight: "92vh",
          overflowY: "auto",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            marginBottom: "1rem",
            gap: "1rem",
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: "700" }}>
              Crop &amp; Preview Site Logo (3:1)
            </h3>
            <p
              style={{
                margin: "4px 0 0 0",
                fontSize: "0.8rem",
                color: "var(--admin-text-muted, #94a3b8)",
              }}
            >
              Drag ra zoom garera header ma logo ko kati bhag dekhincha bhanera milaunuhos.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--admin-text-muted, #94a3b8)",
              fontSize: "1.2rem",
              cursor: busy ? "not-allowed" : "pointer",
            }}
          >
            ✕
          </button>
        </div>

        {/* Crop Area */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "0.85rem",
          }}
        >
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            style={{
              width: "100%",
              maxWidth: `${CROP_W}px`,
              aspectRatio: "3 / 1",
              borderRadius: "12px",
              overflow: "hidden",
              position: "relative",
              backgroundImage:
                previewBg === "light"
                  ? "linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)"
                  : "linear-gradient(45deg, #1e293b 25%, transparent 25%), linear-gradient(-45deg, #1e293b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1e293b 75%), linear-gradient(-45deg, transparent 75%, #1e293b 75%)",
              backgroundSize: "16px 16px",
              backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
              backgroundColor: previewBg === "light" ? "#f8fafc" : "#0f172a",
              border: "2px solid #6366f1",
              cursor: dragging ? "grabbing" : "grab",
              touchAction: "none",
              userSelect: "none",
            }}
          >
            <img
              ref={imgRef}
              src={imgSrc}
              alt="Logo crop preview"
              onLoad={(e) => {
                const target = e.currentTarget;
                setNatSize({ w: target.naturalWidth, h: target.naturalHeight });
              }}
              draggable={false}
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: `${dispW}px`,
                height: `${dispH}px`,
                maxWidth: "none",
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                pointerEvents: "none",
              }}
            />
          </div>

          {/* Zoom + Quick Buttons */}
          <div
            style={{
              width: "100%",
              maxWidth: `${CROP_W}px`,
              display: "flex",
              alignItems: "center",
              gap: "0.6rem",
            }}
          >
            <span
              style={{
                fontSize: "0.75rem",
                color: "var(--admin-text-muted, #94a3b8)",
              }}
            >
              Zoom
            </span>
            <input
              type="range"
              min={0.4}
              max={4}
              step={0.05}
              value={zoom}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              style={{ flex: 1, accentColor: "#6366f1", cursor: "pointer" }}
            />
            <span
              style={{
                fontSize: "0.75rem",
                fontWeight: "600",
                minWidth: "38px",
                textAlign: "right",
              }}
            >
              {zoom.toFixed(2)}x
            </span>
          </div>

          <div
            style={{
              display: "flex",
              gap: "0.5rem",
              flexWrap: "wrap",
              justifyContent: "center",
            }}
          >
            <button
              type="button"
              onClick={handleResetFit}
              style={{
                padding: "0.35rem 0.75rem",
                borderRadius: "8px",
                border: "1px solid var(--admin-border, #334155)",
                background: "transparent",
                color: "var(--admin-text, #f8fafc)",
                fontSize: "0.75rem",
                fontWeight: "600",
                cursor: "pointer",
              }}
            >
              Fit Whole Logo
            </button>
            <button
              type="button"
              onClick={handleFillFrame}
              style={{
                padding: "0.35rem 0.75rem",
                borderRadius: "8px",
                border: "1px solid var(--admin-border, #334155)",
                background: "transparent",
                color: "var(--admin-text, #f8fafc)",
                fontSize: "0.75rem",
                fontWeight: "600",
                cursor: "pointer",
              }}
            >
              Fill Box
            </button>
            <button
              type="button"
              onClick={() =>
                setPreviewBg((prev) => (prev === "light" ? "dark" : "light"))
              }
              style={{
                padding: "0.35rem 0.75rem",
                borderRadius: "8px",
                border: "1px solid var(--admin-border, #334155)",
                background: "transparent",
                color: "var(--admin-text, #f8fafc)",
                fontSize: "0.75rem",
                fontWeight: "600",
                cursor: "pointer",
              }}
            >
              BG: {previewBg === "light" ? "Light" : "Dark"}
            </button>
          </div>
        </div>

        {/* Live Storefront Header Preview */}
        <div style={{ marginTop: "1.25rem" }}>
          <div
            style={{
              fontSize: "0.72rem",
              fontWeight: "700",
              color: "var(--admin-text-muted, #94a3b8)",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              marginBottom: "0.45rem",
              textAlign: "center",
            }}
          >
            Website Header ma yesto dekhincha (120×40)
          </div>
          <div
            style={{
              background: "#ffffff",
              color: "#111111",
              borderRadius: "12px",
              padding: "0.75rem 1rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              border: "1px solid #e2e8f0",
              boxShadow: "0 6px 18px rgba(0,0,0,0.08)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.7rem", opacity: 0.75 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                <span style={{ width: "16px", height: "1.5px", background: "#000", display: "block" }} />
                <span style={{ width: "12px", height: "1.5px", background: "#000", display: "block" }} />
                <span style={{ width: "16px", height: "1.5px", background: "#000", display: "block" }} />
              </div>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="1.8">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </div>

            {/* Exact 120x40 Logo Slot */}
            <div
              style={{
                width: "120px",
                height: "40px",
                overflow: "hidden",
                position: "relative",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <img
                src={imgSrc}
                alt="Navbar logo preview"
                style={{
                  position: "absolute",
                  left: "50%",
                  top: "50%",
                  width: `${dispW * previewScale}px`,
                  height: `${dispH * previewScale}px`,
                  maxWidth: "none",
                  transform: `translate(calc(-50% + ${offset.x * previewScale}px), calc(-50% + ${offset.y * previewScale}px))`,
                  pointerEvents: "none",
                }}
              />
            </div>

            <div style={{ opacity: 0.75, display: "flex", alignItems: "center" }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="1.8">
                <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
            </div>
          </div>
          {natSize.w > 0 && (
            <p
              style={{
                margin: "0.45rem 0 0 0",
                fontSize: "0.72rem",
                color: "var(--admin-text-muted, #94a3b8)",
                textAlign: "center",
              }}
            >
              Original: {natSize.w}×{natSize.h}px • Output: {OUT_W}×{OUT_H}px transparent PNG
            </p>
          )}
        </div>

        {/* Actions */}
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "0.75rem",
            marginTop: "1.25rem",
            paddingTop: "1rem",
            borderTop: "1px solid var(--admin-border, #334155)",
          }}
        >
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            style={{
              padding: "0.65rem 1.2rem",
              borderRadius: "10px",
              border: "1px solid var(--admin-border, #334155)",
              background: "transparent",
              color: "var(--admin-text, #f8fafc)",
              fontWeight: "600",
              fontSize: "0.85rem",
              cursor: busy ? "not-allowed" : "pointer",
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={busy || !natSize.w}
            style={{
              padding: "0.65rem 1.35rem",
              borderRadius: "10px",
              border: "none",
              background: "#6366f1",
              color: "white",
              fontWeight: "700",
              fontSize: "0.85rem",
              cursor: busy ? "wait" : "pointer",
              opacity: busy || !natSize.w ? 0.7 : 1,
            }}
          >
            {busy ? "Uploading..." : "Crop & Upload Logo"}
          </button>
        </div>
      </div>
    </div>
  );
}
